# FreePokerTournament

Gerenciador de torneio de poker **100% grátis e offline**, em um único arquivo `index.html`.
Não precisa de instalação, servidor nem internet.

## Como usar

1. Baixe o `index.html` e abra com dois cliques (Chrome, Edge ou Firefox).
2. Confira as estruturas padrão (aba *Estruturas de torneio* e *Estruturas de premiação*) ou crie as suas.
3. Cadastre o torneio, abra o painel ao vivo, inscreva jogadores (**B**), sorteie as mesas (**T**) e clique em **Iniciar torneio**.

Atalhos no painel: **P** pausa · **B** jogadores · **R** rebuy · **A** add-on · **X** eliminação · **T** mesas · **L** log ·
**Shift+←/→** volta/avança nível · **Shift+↑/↓** ±1 minuto · **Esc** fecha janelas.

## Onde ficam os dados

Tudo fica no `localStorage` do navegador, ligado ao caminho do arquivo. Se você mover o `index.html`,
trocar de navegador ou limpar os dados de navegação, os torneios não aparecem. **Use “Exportar dados (.json)”
na tela inicial antes e depois de cada torneio.**

## Especificação e decisões

- [SPEC.md](SPEC.md): especificação completa da v1, com os ajustes aprovados.
- O comentário no topo do `index.html` lista as decisões tomadas nos pontos ambíguos.

## Testes

```bash
node --test tests/calc.test.js      # funções de cálculo (Node 18+), lidas direto do index.html
node tests/e2e.js                   # opcional: ponta a ponta no navegador (requer Playwright)
```

## Fora da v1

- Desfazer (Ctrl+Z) de entrada, rebuy, add-on e eliminação.
