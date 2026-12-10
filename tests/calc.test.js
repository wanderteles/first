// Testes das funções puras de cálculo. Rode com: node --test tests/
// O módulo é lido direto do <script id="fpt-calc"> do index.html (fonte única).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script id="fpt-calc">([\s\S]*?)<\/script>/)[1];
const ctx = { globalThis: {} };
ctx.globalThis = ctx;
vm.runInNewContext(src, ctx);
const C = ctx.FPTCalc;

const faixasPadrao = [
  { deJogadores: 2, ateJogadores: 20, pctPagos: 15 },
  { deJogadores: 21, ateJogadores: 50, pctPagos: 12 },
  { deJogadores: 51, ateJogadores: '', pctPagos: 10 }
];
const premiacao = { rakePct: 10, rakeSobre: 'tudo', arredondamento: 5, expoenteK: 1, faixasITM: faixasPadrao };
function estrutura(extra) {
  return Object.assign({
    nome: 'Teste', stackInicial: 20000,
    niveis: Array.from({ length: 8 }, (_, i) => ({ tempoMin: 20, small: 100 * (i + 1), big: 200 * (i + 1), ante: 0 })),
    breaks: { modo: 'aCadaN', aCadaNiveis: 4, aposNiveis: [], duracaoMin: 10 },
    rebuy: { permitido: true, fichasModo: 'stack', valorModo: 'buyin', limiteModo: 'n', limiteN: 2, duploPermitido: true, condicao: 'zeradas', ateNivel: 4 },
    addon: { permitido: true, fichas: 20000, valorModo: 'buyin', modo: 'breakAposRebuy' },
    inscricaoTardiaModo: 'padrao'
  }, extra || {});
}
function jogadores(n) { return Array.from({ length: n }, (_, i) => ({ id: i + 1, nome: 'J' + i, buyins: 1, rebuys: 0, addons: 0, eliminado: false })); }

test('Aceite 1: 20 jogadores, R$ 100, rake 10%, ITM 15% → 900/540/360', () => {
  const t = { buyin: 100, garantido: { ativo: false }, estrutura: estrutura() };
  const r = C.resumoPremiacao(t, premiacao, jogadores(20));
  assert.strictEqual(r.premiados, 3);
  assert.strictEqual(r.arr.totalC, 180000);
  assert.deepStrictEqual(Array.from(r.premiosC), [90000, 54000, 36000]);
});

test('Aceite 2: garantido R$ 5.000 com 10 jogadores a R$ 100 → R$ 5.000', () => {
  const t = { buyin: 100, garantido: { ativo: true, valor: 5000 }, estrutura: estrutura() };
  const r = C.resumoPremiacao(t, premiacao, jogadores(10));
  assert.strictEqual(r.arr.liquidoC, 90000);
  assert.strictEqual(r.arr.totalC, 500000);
  assert.strictEqual(r.premiosC.reduce((a, b) => a + b, 0), 500000);
});

test('Aceite 3: 40 premiados → 1º ≤ 50%, estritamente decrescente, soma exata', () => {
  for (const totalC of [3600000, 3600050, 1234567, 400000, 99999]) {
    for (const k of [0.5, 1, 2, 4]) {
      const p = C.distribuirPremios(totalC, 40, { k, arredC: 500, buyinC: 10000 });
      assert.strictEqual(p.length, 40);
      assert.strictEqual(p.reduce((a, b) => a + b, 0), totalC, 'soma ' + totalC);
      assert.ok(p[0] * 2 <= totalC, '1º ≤ 50%');
      for (let i = 1; i < 40; i++) assert.ok(p[i - 1] > p[i], 'decrescente em ' + i);
    }
  }
  // Com 400 jogadores (10% → 40 premiados) o último leva pelo menos 1 buy-in.
  const t = { buyin: 100, garantido: { ativo: false }, estrutura: estrutura() };
  const r = C.resumoPremiacao(t, premiacao, jogadores(400));
  assert.strictEqual(r.premiados, 40);
  assert.ok(r.premiosC[39] >= 10000);
  assert.ok(r.premiosC.every(c => c % 500 === 0), 'múltiplos de R$ 5');
});

test('Premiação: invariantes em varredura ampla', () => {
  let casos = 0;
  for (let n = 3; n <= 150; n += 1) {
    for (const totalC of [50000, 173500, 1000000, 12345678]) {
      for (const arredC of [1, 500, 1000]) {
        const p = C.distribuirPremios(totalC, n, { k: 1, arredC, buyinC: 5000 });
        if (totalC < n * (n + 1) / 2) continue;
        assert.ok(C.premiosValidos(p, totalC), `n=${n} total=${totalC} arred=${arredC}`);
        casos++;
      }
    }
  }
  assert.ok(casos > 1000);
});

test('Premiados: bordas e faixas', () => {
  assert.strictEqual(C.qtdPremiados(2, faixasPadrao), 1);
  assert.strictEqual(C.qtdPremiados(3, faixasPadrao), 2);
  assert.strictEqual(C.qtdPremiados(4, faixasPadrao), 3);
  assert.strictEqual(C.qtdPremiados(21, faixasPadrao), 3);
  assert.strictEqual(C.qtdPremiados(50, faixasPadrao), 6);
  assert.strictEqual(C.qtdPremiados(51, faixasPadrao), 6);
  assert.strictEqual(C.qtdPremiados(400, faixasPadrao), 40);
  assert.deepStrictEqual(Array.from(C.distribuirPremios(100000, 2, { arredC: 500 })), [65000, 35000]);
  assert.deepStrictEqual(Array.from(C.distribuirPremios(100000, 1, {})), [100000]);
});

test('Curva 1/i^k: k alto é limitado para o 1º ficar ≤ 50%', () => {
  const p = C.percentuais(5, 6);
  assert.ok(p[0] <= 0.5 + 1e-9);
  const q = C.percentuais(5, 1);
  assert.ok(Math.abs(q.reduce((a, b) => a + b, 0) - 1) < 1e-12);
});

test('Rake só sobre buy-ins', () => {
  const vals = { buyin: 100, rebuyValor: 100, addonValor: 50 };
  const a = C.arrecadacao({ buyins: 10, rebuys: 5, addons: 4 }, vals, { rakePct: 10, rakeSobre: 'somenteBuyin' }, null);
  assert.strictEqual(a.brutoC, 170000);
  assert.strictEqual(a.rakeC, 10000);
  assert.strictEqual(a.liquidoC, 160000);
});

test('Aceite 4: rebuy acima do limite ou após o nível é bloqueado com motivo', () => {
  const e = estrutura();
  const et = C.montarEtapas(e);
  const ctxN = (nivel) => ({ iniciado: true, finalizado: false, nivelEf: nivel });
  const j = { nome: 'Ana', rebuys: 2, eliminado: false };
  let r = C.regraRebuy(e, ctxN(2), j, 1);
  assert.strictEqual(r.ok, false);
  assert.match(r.motivo, /Limite de 2/);
  r = C.regraRebuy(e, ctxN(5), { nome: 'Bia', rebuys: 0 }, 1);
  assert.strictEqual(r.ok, false);
  assert.match(r.motivo, /até o nível 4/);
  r = C.regraRebuy(e, ctxN(4), { nome: 'Bia', rebuys: 1 }, 2);
  assert.strictEqual(r.ok, false); // 1 + 2 > 2
  assert.ok(C.regraRebuy(e, ctxN(4), { nome: 'Bia', rebuys: 1 }, 1).ok);
  // break logo após o nível 4 ainda vale como nível 4
  const idxBreak = et.findIndex(x => x.tipo === 'break');
  assert.strictEqual(C.nivelEfetivo(et, idxBreak), 4);
  // duplo não permitido
  const e2 = estrutura({ rebuy: Object.assign({}, e.rebuy, { duploPermitido: false }) });
  assert.match(C.regraRebuy(e2, ctxN(1), { rebuys: 0 }, 2).motivo, /duplo/);
});

test('Add-on: padrão no break após o último nível de rebuy', () => {
  const e = estrutura();
  const et = C.montarEtapas(e);
  const idxBreak = et.findIndex(x => x.tipo === 'break' && x.aposNivel === 4);
  assert.ok(C.janelaAddon(e, et, idxBreak, true).ok);
  assert.strictEqual(C.janelaAddon(e, et, idxBreak - 1, true).ok, false);
  assert.strictEqual(C.regraAddon(e, et, { iniciado: true, idx: idxBreak }, { addons: 1 }).ok, false);
  const e2 = estrutura({ addon: { permitido: true, fichas: 1, modo: 'ateNivel', ateNivel: 2 } });
  const et2 = C.montarEtapas(e2);
  assert.ok(C.janelaAddon(e2, et2, 1, true).ok);
  assert.strictEqual(C.janelaAddon(e2, et2, 2, true).ok, false);
});

test('Inscrição tardia: padrão = último nível de rebuy; sem rebuy, nível 3', () => {
  assert.strictEqual(C.limiteInscricaoTardia(estrutura()), 4);
  assert.strictEqual(C.limiteInscricaoTardia(estrutura({ rebuy: { permitido: false } })), 3);
  assert.strictEqual(C.regraInscricao(estrutura(), true, 5).ok, false);
  assert.ok(C.regraInscricao(estrutura(), false, 99).ok);
});

test('Ajuste 5: rebuys e add-ons não aumentam y; média de fichas', () => {
  const js = jogadores(4);
  js[0].rebuys = 2; js[1].addons = 1; js[3].eliminado = true;
  const c = C.contagens(js);
  assert.strictEqual(c.entradas, 4);
  assert.strictEqual(c.restantes, 3);
  const vals = C.valoresTorneio({ buyin: 100, estrutura: estrutura() });
  assert.strictEqual(C.fichasEmJogo(c, vals), 4 * 20000 + 2 * 20000 + 20000);
  assert.strictEqual(C.mediaFichas(c, vals), Math.round(140000 / 3));
  assert.strictEqual(C.mediaFichas(C.contagens([]), vals), null);
});

test('Gasto do jogador: buy-in + rebuys + add-on', () => {
  const vals = C.valoresTorneio({ buyin: 100, estrutura: estrutura() });
  assert.strictEqual(C.gastoJogadorC({ buyins: 1, rebuys: 2, addons: 1 }, vals), 40000);
  assert.strictEqual(C.gastoJogadorC({ buyins: 1, rebuys: 0, addons: 0 }, vals), 10000);
});

test('Classificação segue a hora real das eliminações (inscrição tardia depois de eliminar)', () => {
  // 4 jogadores; A sai em "4º" (4 restantes). Depois entram E e F. B sai com 5 restantes ("5º").
  // Pelas posições gravadas, B ficaria atrás de A, mas A saiu antes: A tem de ser o último.
  const js = [
    { id: 1, nome: 'A', eliminado: true, posicaoFinal: 4, horaEliminacao: 1000 },
    { id: 2, nome: 'B', eliminado: true, posicaoFinal: 5, horaEliminacao: 2000 },
    { id: 3, nome: 'C', eliminado: true, posicaoFinal: 3, horaEliminacao: 3000 },
    { id: 4, nome: 'D', eliminado: true, posicaoFinal: 3, horaEliminacao: 4000 },
    { id: 5, nome: 'E', eliminado: true, posicaoFinal: 2, horaEliminacao: 5000 },
    { id: 6, nome: 'F', eliminado: false }
  ];
  const cl = C.classificacao(js);
  assert.deepStrictEqual(cl.map(x => x.jogador.nome), ['F', 'E', 'D', 'C', 'B', 'A']);
  assert.deepStrictEqual(cl.map(x => x.posicao), [1, 2, 3, 4, 5, 6]);
  // mesma hora: desempata pela sequência de eliminação
  const mesma = C.classificacao([
    { nome: 'X', eliminado: true, horaEliminacao: 1, ordemEliminacao: 1 },
    { nome: 'Y', eliminado: true, horaEliminacao: 1, ordemEliminacao: 2 },
    { nome: 'Z', eliminado: false }, { nome: 'W', eliminado: false }
  ]);
  assert.deepStrictEqual(mesma.map(x => x.jogador.nome + ':' + x.posicao), ['Z:null', 'W:null', 'Y:3', 'X:4']);
});

test('Breaks: a cada N e manual; tempo até o próximo break', () => {
  const e = estrutura();
  assert.deepStrictEqual(Array.from(C.breaksAposNiveis(e)), [4]);
  const em = estrutura({ breaks: { modo: 'manual', aposNiveis: [2, 6, 8], duracaoMin: 5 } });
  assert.deepStrictEqual(Array.from(C.breaksAposNiveis(em)), [2, 6]); // depois do último nível não conta
  const et = C.montarEtapas(e);
  assert.strictEqual(C.tempoAteProximoBreak(et, 0, 5 * 60000), (5 + 60) * 60000);
  assert.strictEqual(C.tempoAteProximoBreak(et, 5, 60000), null);
});

test('Velocidade: multiplicador arredondado para minutos inteiros', () => {
  assert.strictEqual(C.tempoComVelocidade(20, 'Longo'), 30);
  assert.strictEqual(C.tempoComVelocidade(20, 'Normal'), 20);
  assert.strictEqual(C.tempoComVelocidade(20, 'Rápido'), 13);
  assert.strictEqual(C.tempoComVelocidade(15, 'Extra rápido'), 8);
  assert.strictEqual(C.tempoComVelocidade(1, 'Extra rápido'), 1);
});

test('Aceite 8: 23 jogadores, máx 9 → 3 mesas 8/8/7, sem assento repetido', () => {
  const ids = Array.from({ length: 23 }, (_, i) => i + 1);
  const r = C.sortearMesas(ids, 9, Math.random);
  assert.deepStrictEqual(Array.from(r.tamanhos), [8, 8, 7]);
  const vistos = new Set();
  for (const id of ids) {
    const a = r.assentos[id];
    assert.ok(a.assento >= 1 && a.assento <= 9);
    const k = a.mesa + '-' + a.assento;
    assert.ok(!vistos.has(k));
    vistos.add(k);
  }
});

test('Fechar mesa: redistribui mantendo equilíbrio', () => {
  const oc = { 1: [1, 2, 3, 4, 5, 6], 2: [1, 2, 3, 4, 5, 6, 7], 3: [1, 2, 3, 4] };
  const r = C.fecharMesa(3, [101, 102, 103, 104], oc, [1, 2, 3], 9, Math.random);
  assert.ok(r.ok);
  const nova = { 1: oc[1].slice(), 2: oc[2].slice() };
  r.movimentos.forEach(m => { assert.ok(!nova[m.mesa].includes(m.assento)); nova[m.mesa].push(m.assento); });
  assert.ok(C.desequilibrio(nova, [1, 2]) <= 1);
  const cheio = C.fecharMesa(1, [1, 2, 3], { 1: [1, 2, 3], 2: [1, 2] }, [1, 2], 3, Math.random);
  assert.strictEqual(cheio.ok, false);
});

test('Rebalancear: move para assentos livres da mesa destino', () => {
  const r = C.moverParaMesa([1, 2], 3, { 3: [1, 2, 3] }, 5, Math.random);
  assert.ok(r.ok);
  const a = r.movimentos.map(m => m.assento).sort();
  assert.deepStrictEqual(a, [4, 5]);
  assert.strictEqual(C.moverParaMesa([1, 2, 3], 3, { 3: [1, 2, 3] }, 5, Math.random).ok, false);
  assert.strictEqual(C.moverParaMesa([], 3, {}, 5, Math.random).ok, false);
});

test('Esquema: migração e validação de importação', () => {
  const d = C.migrar({ torneios: [] });
  assert.strictEqual(d.schemaVersion, 1);
  assert.ok(C.validarDados(d).ok);
  assert.strictEqual(C.validarDados({ schemaVersion: 1, torneios: 'x', estruturasTorneio: [], estruturasPremiacao: [] }).ok, false);
  assert.throws(() => C.migrar({ schemaVersion: 99 }));
});

test('Validação: big < small é erro; blinds decrescentes é aviso', () => {
  const e = estrutura();
  e.niveis[1].big = 50;
  let v = C.validarEstrutura(e);
  assert.ok(v.erros.some(x => /big blind/.test(x)));
  const e2 = estrutura();
  e2.niveis[2] = { tempoMin: 20, small: 100, big: 200, ante: 0 };
  v = C.validarEstrutura(e2);
  assert.strictEqual(v.erros.length, 0);
  assert.ok(v.avisos.length > 0);
});
