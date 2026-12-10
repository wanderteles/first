# FreePokerTournament — Sistema de controle de torneio de poker (offline, HTML)

> Especificação ajustada (v1). Baseada no prompt original do Gustavo, com 6 ajustes
> aprovados em 10/12/2026. Os trechos alterados estão marcados com **[Ajuste N]**.

## Papel e objetivo
Construir um sistema completo de controle de torneio de poker que roda em um navegador, sem servidor e sem internet. Se algo estiver ambíguo, escolher a opção mais simples e coerente com as regras abaixo e registrar a decisão em um comentário no topo do código.

## Restrições técnicas (obrigatórias)
- UM único arquivo `index.html`, com HTML, CSS e JavaScript puro (vanilla) embutidos. Nada de frameworks, CDNs, fontes externas, imagens remotas ou build.
- Deve funcionar abrindo o arquivo direto do disco (`file://`) no Chrome/Edge/Firefox atuais.
- Zero acesso à rede: nenhum fetch/XHR/WebSocket. Meta CSP que bloqueia a rede:
  `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:`
- Persistência em `localStorage` (gravação síncrona), com chave versionada (`fpt:v1`) e função de migração de esquema.
- **[Ajuste 1] Dados presos ao navegador e ao arquivo.** No `file://`, o `localStorage` depende do navegador e do caminho do arquivo. Se o arquivo for movido/renomeado ou se outro navegador for usado, os dados não aparecem. A tela inicial deve mostrar esse aviso de forma clara e incentivar o backup em `.json` (mostrando a data do último backup exportado).
- Interface inteira em português do Brasil. Valores em R$ no formato pt-BR (`Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`). Horários em 24h.
- O cronômetro se baseia em timestamps (`Date.now()`), não em contagem de ticks do `setInterval`.
- Código organizado em módulos lógicos dentro do arquivo (store/persistência, regras/cálculos, telas de cadastro, painel ao vivo, atalhos, modais), com funções puras para todos os cálculos.

## Modelo de dados (sugestão mínima)
- `estruturasTorneio[]`: id, nome, stackInicial, niveis[] {numero, tempoMin, small, big, ante}, breaks {modo: 'aCadaN' | 'manual', aCadaNiveis, aposNiveis[], duracaoMin}, rebuy {...}, addon {...}, inscricaoTardiaAteNivel
- `estruturasPremiacao[]`: id, nome, rakePct, rakeSobre ('tudo' | 'somenteBuyin'), faixasITM[] {deJogadores, ateJogadores, pctPagos}, arredondamento (ex.: múltiplos de R$ 5), **expoenteK** (ver Ajuste 3)
- `torneios[]`: id, nome, buyin, inicioPrevisto, garantido {ativo, valor}, modalidade, tipo, velocidade, maxPorMesa, estruturaPremiacaoId, **estrutura (cópia completa, ajustável)**, status ('cadastrado' | 'aberto' | 'em andamento' | 'finalizado')
- `estadoAoVivo`: torneioId, iniciado, pausado, emBreak, indiceEtapaAtual, msRestantes, ultimoSalvamento, jogadores[] {id, nome, documento, mesa, assento, buyins, rebuys, addons, eliminado, posicaoFinal, horaEntrada}, mesas[], log[]

## Módulo 1 — Estruturas de torneio (CRUD)
- Stack inicial.
- Níveis: tabela editável (adicionar, remover, duplicar, reordenar) com tempo (min), small, big e ante.
- Breaks com duração (min): modo "a cada N níveis" ou "manual" (o usuário marca depois de quais níveis há break).
- Rebuy (sim/não). Se sim: fichas (igual ao stack ou outro valor); valor (padrão = buy-in); limite (ilimitado ou N por jogador); rebuy duplo (custa 2×, dá 2× fichas, conta como 2 rebuys); condição ("somente com fichas zeradas", "stack ≤ limite (padrão: stack inicial)" ou "a qualquer momento"); permitido até o nível X (inclusive).
- **[Ajuste 4] Add-on** (sim/não). Se sim: fichas, valor (padrão = buy-in), 1 por jogador.
  - **Padrão:** disponível no break logo após o último nível de rebuy. Se não houver break nessa posição, fica disponível durante o nível seguinte ao último nível de rebuy. Se não houver rebuy, fica disponível no primeiro break.
  - **Alternativa configurável:** "até o nível X" (do início do torneio até o fim do nível X, incluindo o break logo após ele).
- Inscrição tardia (tecla B) até o nível X (padrão: último nível de rebuy; sem rebuy, nível 3).

## Módulo 2 — Estruturas de premiação (CRUD)
- Rake (%) e base (tudo ou só buy-ins).
- Faixas ITM: de X a Y participantes → % premiados. Padrão: 2–20 → 15%; 21–50 → 12%; 51+ → 10%.
- Premiados = max(3, ⌈participantes × %⌉), nunca maior que participantes − 1. Com 2 participantes paga só o 1º (100%); com 3 paga 1º e 2º (65% / 35%).
- Distribuição:
  - exatamente 3 premiados → 50% / 30% / 20%;
  - **[Ajuste 3]** mais de 3 → pesos wᵢ = 1/iᵏ normalizados, com **k ajustável por estrutura (padrão 1)**. O 1º nunca passa de 50%; se passar, reduzir k até ficar ≤ 50%.
  - arredondar cada prêmio ao múltiplo configurado; a sobra/falta vai para o 1º, respeitando o teto de 50% (se não couber, ajustar no 2º).
  - **[Ajuste 2] Prioridade das regras** quando elas conflitarem (muitos premiados e prêmio baixo):
    1. a soma fecha exatamente com a premiação total (centavo a centavo);
    2. os prêmios são estritamente decrescentes;
    3. o último premiado recebe pelo menos 1 buy-in, quando possível.
    Se o arredondamento ao múltiplo impedir 1 ou 2, o sistema abandona o arredondamento (usa centavos) para aquele cálculo.
- Pré-visualização: nº de participantes + buy-in → tabela de prêmios.

## Módulo 3 — Cadastro e edição de torneio
- Nome, buy-in, horário de início, garantido (não/sim + valor).
- Estrutura de torneio copiada para dentro do torneio e editável. **Ajustes afetam só o torneio, nunca a estrutura original.**
- Modalidade (Hold'em/Omaha), tipo (No Limit/Pot Limit/Limit), velocidade (Longo 1,5×, Normal 1×, Rápido 0,67×, Extra rápido 0,5× sobre o tempo dos níveis, arredondado para minutos inteiros; tabela continua editável).
- Máximo de jogadores por mesa (2 a 10). Estrutura de premiação.
- Validações: obrigatórios, blinds crescentes (avisar, não bloquear), big ≥ small.

## Módulo 4 — Seleção e abertura
- Lista de torneios com status; resumo completo para confirmar.
- "Abrir torneio": painel ao vivo em tela cheia (com fallback), estado "aguardando início", relógio parado no nível 1; B e T já funcionam.
- Se existir torneio "em andamento", a tela inicial mostra "Retomar torneio" em destaque.

## Módulo 5 — Painel ao vivo (TV 1920×1080)
Tema escuro, alto contraste, fontes grandes. Cabeçalho (nome, garantido, modalidade · tipo · velocidade, hora), lateral esquerda (jogadores x/y, buy-ins, rebuys, add-ons, premiação total, premiação por posição), lateral direita (estrutura com breaks, nível atual em destaque e rolagem automática), centro (nível ou BREAK, cronômetro, blinds/ante, média de fichas, próximo nível, tempo até o próximo break), rodapé (Iniciar torneio, legenda de atalhos, último salvamento).

- **[Ajuste 5] Jogadores x/y:** y conta **entradas** (cada jogador inscrito, inclusive inscrição tardia). Rebuys e add-ons **não** aumentam y. x = jogadores não eliminados. O nº de premiados usa y.
- Relógio: ao zerar avança com bipe (Web Audio), bipe a 1 minuto do fim; no break mostra BREAK e o nível seguinte; no fim da estrutura o último nível fica em 00:00 com aviso até o diretor avançar.

## Módulo 6 — Teclas de atalho
Sem distinção de maiúsculas. Não disparam com foco em campo de texto. Esc fecha modal. Toda ação confirmada grava log e salva.
- **P** pausar/retomar (tela laranja pulsando suavemente, "PAUSADO").
- **B** novos jogadores (várias linhas; rebuy/add-on só se as regras permitirem; bloqueia após inscrição tardia; assento automático se as mesas já foram sorteadas).
- **R** rebuy (por mesa ou nome; 1 ou 2 se duplo; valida nível e limite; checkbox de confirmação da condição de fichas).
- **A** add-on em massa (checkboxes por mesa, "todos"; valida janela e 1 por jogador).
- **X** eliminação (posição final = restantes antes; mostra prêmio; libera assento; tela de campeão no fim).
- **T** mesas (sorteio equilibrado antes do início; fechar mesa durante o jogo; aviso de desequilíbrio ≥ 2).
- **L** log (do mais recente ao mais antigo).
- Extras do diretor: Shift+→ / Shift+← avançar/voltar etapa, Shift+↑ / Shift+↓ ±1 minuto, todos no log.

## Módulo 7 — Persistência e recuperação
- Salvar em toda ação, mudança de nível/break, a cada 1 minuto de nível em andamento, ao pausar e retomar.
- Ao reabrir com torneio em andamento: restaurar tudo, relógio **pausado** com o tempo do último salvamento, log "Sistema retomado após interrupção" e aviso para o diretor conferir e apertar P.
- Exportar/Importar `.json` com validação de esquema antes de substituir.

## Regras de cálculo (funções puras)
- Bruto = buy-ins × buy-in + rebuys × valor do rebuy + add-ons × valor do add-on.
- Rake = base × rake%. Líquido = bruto − rake.
- Premiação total = max(líquido, garantido) se houver garantia; senão, líquido.
- Recalcular a cada entrada, rebuy e add-on; nº de premiados conforme y.

## Fora do escopo da v1
- **[Ajuste 6]** Desfazer (Ctrl+Z) de entrada, rebuy, add-on e eliminação fica para a v2. Na v1, toda ação pede confirmação e fica no log.

## Critérios de aceite
1. 20 jogadores, buy-in R$ 100, rake 10%, ITM 15% → 3 premiados, total R$ 1.800 → R$ 900 / R$ 540 / R$ 360.
2. Garantido R$ 5.000 com 10 jogadores a R$ 100 → premiação total = R$ 5.000.
3. Com 40 premiados, 1º ≤ 50%, prêmios estritamente decrescentes e soma exata.
4. Rebuy acima do limite ou após o nível permitido é bloqueado com mensagem.
5. Ajustar níveis dentro de um torneio não altera a estrutura original.
6. F5 no meio de um nível restaura o torneio pausado com o tempo do último salvamento.
7. Digitar "P" no campo nome do modal B não pausa o torneio.
8. Sorteio com 23 jogadores e máximo 9 por mesa gera 3 mesas de 8/8/7.
9. Nenhuma requisição de rede no DevTools.
