// Teste de ponta a ponta no navegador (opcional). Requer Playwright:
//   npm i -D playwright && npx playwright install chromium && node tests/e2e.js
// Abre o index.html via file:// e verifica os critérios de aceite 5, 6, 7, 8 e 9.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const URL = 'file://' + path.join(__dirname, '..', 'index.html');
const SHOTS = process.env.SHOTS || '';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const rede = [], erros = [];
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) rede.push(r.url()); });
  page.on('pageerror', e => erros.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await shot('01-inicio');

  // Cadastro de torneio, ajustando um nível (aceite 5)
  await page.click('[data-action=novo-torneio]');
  await page.fill('[data-path=nome]', 'Torneio de Quinta');
  await page.fill('[data-path="estrutura.niveis.0.small"]', '25');
  await page.fill('[data-path="estrutura.niveis.0.big"]', '50');
  await page.selectOption('[data-path=velocidade]', 'Rápido');
  await shot('02-cadastro');
  await page.click('[data-action=salvar-torneio]');
  const db = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')));
  const est = db.estruturasTorneio[0], tor = db.torneios[0];
  assert.strictEqual(est.niveis[0].small, 100, 'estrutura original intacta');
  assert.strictEqual(est.niveis[0].tempoMin, 20);
  assert.strictEqual(tor.estrutura.niveis[0].small, 25);
  assert.strictEqual(tor.estrutura.niveis[0].tempoMin, 13, 'Rápido 0,67× de 20 = 13');
  console.log('✓ aceite 5: ajuste no torneio não altera a estrutura original');
  await shot('03-resumo');

  // Abrir e inscrever 23 jogadores com B
  await page.click('[data-action=abrir-torneio]');
  await page.waitForSelector('#painel');
  await page.keyboard.press('b');
  for (let i = 1; i <= 23; i++) {
    const campo = page.locator('.modal input[data-campo=nome]').last();
    await campo.fill('Jogador ' + i);
    const doc = page.locator('.modal input[data-campo=documento]').last();
    await doc.fill('DOC' + i);
    if (i < 23) await doc.press('Enter'); // Enter depois do documento abre nova linha
  }
  assert.strictEqual(await page.locator('.modal input[data-campo=nome]').count(), 23);
  console.log('✓ Enter após nome e documento abre nova linha');
  await page.click('[data-m=confirmar]');
  await page.waitForSelector('.modal .ok');
  await page.keyboard.press('Escape');

  // Sorteio (aceite 8)
  await page.keyboard.press('t');
  await page.click('[data-m=sortear]');
  const tamanhos = await page.$$eval('.mesa-card ol', ols => ols.map(o => o.children.length));
  assert.deepStrictEqual(tamanhos, [8, 8, 7]);
  console.log('✓ aceite 8: 23 jogadores / máx 9 → 8/8/7');
  await shot('04-mesas');
  await page.keyboard.press('Escape');

  // Remover jogador do torneio (correção de cadastro) pelo modal B
  await page.keyboard.press('b');
  await page.click('[data-m="remover-jogadores"]');
  await page.fill('.modal input[data-campo=busca]', 'Jogador 23');
  await page.locator('.modal input[type=checkbox][data-id]').first().check();
  await page.click('[data-m=remover]');
  await page.click('[data-m=sim]');
  let av = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo);
  assert.strictEqual(av.jogadores.length, 22);
  assert.ok(av.log.some(l => /removido do torneio/.test(l.msg)));
  console.log('✓ remover jogador do torneio (22 inscritos)');
  await page.keyboard.press('Escape');

  // Rebalanceamento: destino = mesa com menos jogadores; move 1 da mesa mais cheia
  await page.keyboard.press('t');
  const conta = m => av.jogadores.filter(j => j.mesa === m).length;
  const destino = [1, 2, 3].sort((x, y) => conta(x) - conta(y))[0];
  await page.selectOption('.modal select[data-campo=destino]', String(destino));
  const antesM3 = conta(destino);
  const qtd = 1;
  await page.locator('.modal input[data-rb]').first().check();
  await page.click('[data-m=mover]');
  av = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo);
  assert.strictEqual(av.jogadores.filter(j => j.mesa === destino).length, antesM3 + qtd);
  const seats = av.jogadores.filter(j => j.mesa).map(j => j.mesa + '-' + j.assento);
  assert.strictEqual(new Set(seats).size, seats.length, 'sem assento repetido');
  assert.ok(av.log.some(l => /Rebalanceamento/.test(l.msg)));
  await shot('04b-rebalancear');
  console.log('✓ rebalanceamento moveu ' + qtd + ' jogador para a mesa ' + destino);
  await page.keyboard.press('Escape');

  // Início
  await page.click('[data-action=iniciar-torneio]');
  await page.click('[data-m=sim]');
  await page.waitForTimeout(300);
  await shot('05-painel');
  assert.strictEqual(await page.$eval('#painel', el => el.classList.contains('pausado')), false);

  // Aceite 7: digitar P no nome do modal B não pausa
  await page.keyboard.press('b');
  await page.locator('.modal input[data-campo=nome]').first().type('Pedro P');
  const pausado = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo.pausado);
  assert.strictEqual(pausado, false);
  assert.strictEqual(await page.$eval('#painel', el => el.classList.contains('pausado')), false);
  console.log('✓ aceite 7: "P" no campo nome não pausa');
  await page.keyboard.press('Escape');

  // Rebuy acima do limite (aceite 4, via UI): limite ilimitado no padrão, então testamos após o nível
  // Avança até o nível 5 com Shift+→ (níveis 1-4 + break = 5 passos)
  // Rebuy e add-on entram na premiação total e nos pagamentos
  const totalDe = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo.jogadores.reduce((s, j) => s + j.rebuys + j.addons, 0)));
  const premTxt = async () => (await page.textContent('.av-esq .av-stat.bloco b'));
  const p0 = await premTxt();
  await page.keyboard.press('r');
  assert.match(await page.textContent('.modal .ok'), /Valor do rebuy: R\$\s*100,00/);
  console.log('✓ tela de rebuy mostra o valor configurado');
  await page.locator('.modal [data-m=sel]').first().click();
  await page.check('.modal input[data-campo=conf]');
  await page.click('[data-m=confirmar]');
  const logRb = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo.log.map(l => l.msg).filter(m => m.startsWith('Rebuy:')).pop());
  assert.match(logRb, /^Rebuy: .+ \| Qtd 1 \| Total Rebuys 1$/);
  console.log('✓ log do rebuy: "' + logRb + '"');
  const p1 = await premTxt();
  assert.notStrictEqual(p0, p1);
  assert.strictEqual(await totalDe(), 1);
  console.log('✓ rebuy reflete na premiação: ' + p0.trim() + ' → ' + p1.trim());
  // Avançar exige confirmação: cancelar não muda o nível
  await page.keyboard.press('Shift+ArrowRight');
  await page.click('[data-m=nao]');
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo.idx), 0);
  console.log('✓ avançar nível pede confirmação (cancelar mantém o nível)');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+ArrowRight'); await page.click('[data-m=sim]'); }
  await page.keyboard.press('a');
  const caixas = page.locator('.modal input[type=checkbox][data-id]');
  for (let i = 0; i < 3; i++) await caixas.nth(i).check();
  assert.match(await page.textContent('.modal [data-m=confirmar]'), /\(3 /);
  assert.strictEqual(await page.locator('.modal input[type=checkbox][data-id]:checked').count(), 3);
  console.log('✓ add-on: vários jogadores marcados de uma vez');
  await page.click('[data-m=todos]');
  await page.click('[data-m=confirmar]');
  const p2 = await premTxt();
  assert.notStrictEqual(p1, p2);
  console.log('✓ add-on reflete na premiação: ' + p1.trim() + ' → ' + p2.trim());
  await page.keyboard.press('Shift+ArrowRight'); await page.click('[data-m=sim]');
  await page.keyboard.press('r');
  const msg = await page.textContent('.modal .erro');
  assert.match(msg, /até o nível 4/);
  console.log('✓ aceite 4: rebuy após o nível permitido bloqueado → "' + msg.trim() + '"');
  await page.keyboard.press('Escape');
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Shift+ArrowLeft'); await page.click('[data-m=sim]'); }

  // Pausa com P
  await page.keyboard.press('p');
  assert.strictEqual(await page.$eval('#painel', el => el.classList.contains('pausado')), true);
  await shot('06-pausado');
  await page.keyboard.press('p');

  // Aceite 6: F5 no meio do nível → volta pausado com o tempo salvo
  await page.waitForTimeout(1500);
  const antes = await page.evaluate(() => { const t = JSON.parse(localStorage.getItem('fpt:v1')).torneios[0]; return t.aoVivo; });
  await page.reload();
  await page.waitForSelector('#painel');
  const depois = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].aoVivo);
  assert.strictEqual(depois.pausado, true);
  assert.strictEqual(depois.fimEtapaEm, null);
  assert.ok(depois.msRestantes > 0 && depois.msRestantes <= antes.msRestantes);
  assert.ok(depois.log.some(l => /retomado após interrupção/.test(l.msg)));
  const relogio = await page.textContent('#av-relogio');
  await shot('07-retomado');
  console.log('✓ aceite 6: F5 restaura pausado em ' + relogio);
  await page.keyboard.press('Escape');

  // Eliminações até o campeão
  await page.keyboard.press('p');
  for (let i = 0; i < 21; i++) {
    await page.keyboard.press('x');
    await page.locator('.modal [data-m=sel]').first().click();
    await page.click('[data-m=confirmar]');
    if (i < 20) {
      await page.waitForSelector('.toast.grande');
      assert.strictEqual(await page.locator('.modal').count(), 0, 'modal fecha após eliminar');
    }
    if (i === 19) { // 3º lugar: ITM com prêmio e líquido
      const txt = await page.locator('.toast.grande').last().textContent();
      assert.match(txt, /3º lugar — prêmio R\$.*líquido/);
      console.log('✓ mensagem temporária na eliminação ITM: "' + txt + '"');
    }
  }
  await page.waitForSelector('.campeao');
  assert.match(await page.textContent('.modal'), /Parabéns aos premiados/);
  assert.strictEqual(await page.locator('.modal tbody tr').count(), 3);
  console.log('✓ tela de parabéns com os 3 premiados');
  await shot('08b-parabens');
  await page.click('.modal [data-m=resumo]');
  const resumo = await page.locator('.modal').last().textContent();
  assert.match(resumo, /Duração/); assert.match(resumo, /Níveis jogados/);
  assert.strictEqual(await page.locator('.modal').last().locator('tbody tr').count(), 22);
  await shot('08c-resumo');
  console.log('✓ resumo do torneio com duração, níveis e 22 jogadores por posição');
  await page.keyboard.press('Escape');
  await shot('08-campeao');
  const status = await page.evaluate(() => JSON.parse(localStorage.getItem('fpt:v1')).torneios[0].status);
  assert.strictEqual(status, 'finalizado');
  console.log('✓ eliminações até o campeão; torneio finalizado');
  await page.keyboard.press('Escape');
  await page.keyboard.press('l');
  const todas = await page.locator('.modal tbody tr').count();
  await page.click('.modal [data-m=cat][data-cat="Rebuy"]');
  const linhasRebuy = await page.$$eval('.modal tbody tr td:last-child', tds => tds.map(td => td.textContent));
  assert.ok(linhasRebuy.length >= 1 && linhasRebuy.length < todas);
  assert.ok(linhasRebuy.every(t => t.startsWith('Rebuy:')));
  await page.click('.modal [data-m=cat][data-cat="Eliminação"]');
  const combinadas = await page.locator('.modal tbody tr').count();
  assert.ok(combinadas > linhasRebuy.length);
  await page.click('.modal [data-m=todas]');
  await page.click('.modal [data-m=cat][data-cat="Diretor"]');
  const dir = await page.$$eval('.modal tbody tr td:last-child', tds => tds.map(td => td.textContent));
  assert.ok(dir.some(t => /removido do torneio/.test(t)), 'remoção aparece em Diretor');
  await page.click('.modal [data-m=todas]');
  console.log('✓ log filtra por categoria (' + todas + ' → ' + linhasRebuy.length + ' só rebuy → ' + combinadas + ' rebuy + eliminação)');
  await shot('09-log');

  // Relatório final x log: eliminação, depois inscrição tardia, depois mais eliminações
  await page.keyboard.press('Escape');
  await page.click('[data-action=sair-painel]');
  await page.click('[data-action=novo-torneio]');
  await page.fill('[data-path=nome]', 'Ordem de saída');
  await page.click('[data-action=salvar-torneio]');
  await page.click('[data-action=abrir-torneio]');
  const inscrever = async nomes => {
    await page.keyboard.press('b');
    for (let i = 0; i < nomes.length; i++) {
      const c = page.locator('.modal input[data-campo=nome]').last();
      await c.fill(nomes[i]);
      if (i < nomes.length - 1) await c.press('Enter');
    }
    await page.click('[data-m=confirmar]');
    await page.keyboard.press('Escape');
  };
  const eliminar = async nome => {
    await page.keyboard.press('x');
    await page.fill('.modal input[data-campo=busca]', nome);
    await page.locator('.modal [data-m=sel]').first().click();
    await page.click('[data-m=confirmar]');
    await page.waitForTimeout(20);
  };
  await inscrever(['Ana', 'Beto', 'Caio', 'Duda']);
  await page.click('[data-action=iniciar-torneio]'); await page.click('[data-m=sim]');
  await eliminar('Ana');
  await inscrever(['Eva', 'Fabio']);
  for (const n of ['Beto', 'Caio', 'Duda', 'Eva']) await eliminar(n);
  await page.waitForSelector('.campeao');
  await page.click('.modal [data-m=resumo]');
  const ordem = await page.locator('.modal').last().locator('tbody tr').evaluateAll(trs => trs.map(tr => tr.children[0].textContent + ' ' + tr.children[1].textContent));
  assert.deepStrictEqual(ordem, ['1º Fabio', '2º Eva', '3º Duda', '4º Caio', '5º Beto', '6º Ana']);
  console.log('✓ relatório final segue a ordem do log mesmo com inscrição tardia: ' + ordem.join(', '));

  assert.deepStrictEqual(rede, [], 'nenhuma requisição de rede');
  console.log('✓ aceite 9: nenhuma requisição de rede');
  assert.deepStrictEqual(erros, [], 'sem erros de JS');
  console.log('✓ sem erros no console');
  await browser.close();
})().catch(e => { console.error('✗', e.message); process.exit(1); });
