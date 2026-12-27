const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { withFluxoReal } = require('./support/fluxo-real-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { fluxoRealOpenApi } = require('../scripts/fluxo-real-openapi.cjs');

test('Fluxo de Caixa Real com autorização e dois PostgreSQL descartáveis', { timeout: 180000 }, async (t) => {
  await withFluxoReal(async (system, erp) => {
    const http = request(system.app.getHttpServer());
    const validate = responseContract(await fluxoRealOpenApi());
    const route = '/api/financeiro/fluxo-real';
    const tokens = {};
    for (const [role, { email }] of Object.entries(system.users)) {
      const login = await http.post('/api/auth/login').send({ email, password: system.password }).expect(201);
      tokens[role] = login.body.accessToken;
    }
    const query = { storeIds: '1', initialDate: '2025-05-10', finalDate: '2025-05-13' };
    async function call(params = {}, role = 'reader', status = 200) {
      const req = http.get(route).query({ ...query, ...params });
      if (tokens[role]) req.auth(tokens[role], { type: 'bearer' });
      const response = await req.expect(status);
      validate('get', route, response);
      if (status === 200) assert.match(response.headers['cache-control'], /no-store/);
      return response.body;
    }
    const day = date => ({ initialDate: date, finalDate: date });
    await t.test('valida todas as lojas, permissão ativa e período antes de ler o ERP', async () => {
      await erp.query('REVOKE SELECT ON banco FROM pdt_catalog');
      try {
        await call({}, 'anonymous', 401);
        await call({}, 'denied', 403);
        await call({ storeIds: '1,2' }, 'reader', 403);
        for (const storeIds of [undefined, '', '1,,2', '-1', '1.2', '0', '1;select', '1e3', '2147483648']) {
          await call({ storeIds }, 'reader', 400);
        }
        for (const invalid of [{ initialDate: '2025-02-29' }, { initialDate: '2025-05-14' },
          { finalDate: '2025-05-13T00:00Z' }, { initialDate: '2024-05-01' }, day('2999-01-01')]) {
          await call(invalid, 'reader', 400);
        }
        await call({ storeIds: '4' }, 'global', 400);
        await call({ storeIds: '9999' }, 'global', 400);
        const failed = await call({}, 'reader', 500);
        assert.doesNotMatch(JSON.stringify(failed), /banco|SELECT|postgres/i);
      } finally { await erp.query('GRANT SELECT ON banco TO pdt_catalog'); }
      const where = { code: 'fluxo-real:consultar' };
      await system.prisma.permission.update({ where, data: { active: false } });
      try { await call({}, 'reader', 403); }
      finally { await system.prisma.permission.update({ where, data: { active: true } }); }
    });

    await t.test('transporta o fechamento sem somar saldos ou perder centavos nos dias sem movimento', async () => {
      const r = await call({ storeIds: ['1','1'] });
      assert.deepEqual(r.filters.storeIds, [1]);
      assert.deepEqual(r.stores, [{ id: 1, name: 'Loja 01' }]);
      assert.deepEqual(r.accounts.map(a => [a.date, a.balance, a.finalized]), [
        ['2025-05-09',110025,false], ['2025-05-08',-10025,true],
      ]);
      assert.match(r.warnings.join(' '), /provisório/);
      assert.deepEqual(r.totals, {
        initial: 100000, receipts: 106955, suppliers: 20000, advances: 15000,
        paid: 35000, change: 71955, closing: 171955,
      });
      assert.deepEqual(r.daily.map(d => [d.initial, d.change, d.closing]), [
        [100000,-15000,85000],[85000,0,85000],[85000,14455,99455],[99455,72500,171955],
      ]);
      for (const d of r.daily) {
        const items = r.receipts.filter(item => item.date === d.date);
        assert.equal(d.receipts, items.reduce((sum, item) => sum + item.net, 0));
      }
      for (const item of r.receipts) {
        assert.equal(item.net, item.vrAmount - item.fees - item.viaCash - item.offset);
      }
      assert.doesNotMatch(JSON.stringify(r), /RESTRITO|Empresa restrita/);
      const combined = await call({ storeIds: '2,1,2' }, 'global');
      assert.deepEqual(combined.filters.storeIds, [1,2]);
      assert.equal(combined.totals.initial, 120000);
      assert.equal(combined.totals.receipts, r.totals.receipts + 69900);
      assert.equal(combined.totals.paid, r.totals.paid + 79500);
    });

    await t.test('deduz compensações inclusive fora do período e preserva a data do adiantamento', async () => {
      const { payments } = await call();
      assert.equal(payments.length, 3);
      const [advance, supplier, fullyApplied] = payments;
      assert.equal(advance.document, '700');
      assert.deepEqual([advance.net, advance.applied, advance.unused, advance.remaining], [15000,10500,1000,3500]);
      assert.match(advance.description, /1234-1/);
      assert.deepEqual([supplier.amount, supplier.increase, supplier.deductions, supplier.net], [40000,1000,21000,20000]);
      assert.match(supplier.description, /700/);
      assert.equal(fullyApplied.net, 0);
      const first = await call(day('2025-05-10'));
      assert.equal(first.payments[0].remaining, 15000);
      assert.equal(first.payments[0].applied, 0);
      assert.equal((await call(day('2025-05-12'))).totals.paid, 20000);
      assert.equal((await call(day('2025-05-16'))).totals.paid, 17500);
    });

    await t.test('deduz todo vínculo da parcela e só exibe adiantamentos finalizados e pagos até o corte', async () => {
      await erp.query(`
        INSERT INTO pagarfornecedorparcela VALUES (15,1,5,'2025-05-21',1,1,200,0,1,'2025-05-21');
        INSERT INTO pagaradiantamento VALUES
          (74,1,1,'DOC-74','2025-05-22',1,1,80),
          (75,1,1,'PENDENTE','2025-05-21',0,1,15),
          (76,1,1,'SEM-DATA',NULL,1,1,5);
        INSERT INTO pagarfornecedorparcelaadiantamento VALUES (15,74,80),(15,75,15),(15,76,5);
      `);
      const single = await call(day('2025-05-21'));
      assert.equal(single.totals.paid, 10000);
      assert.equal(single.totals.advances, 0);
      assert.equal(single.payments[0].deductions, 10000);
      assert.doesNotMatch(JSON.stringify(single.payments), /DOC-74|PENDENTE|SEM-DATA/);
      assert.match(single.payments[0].description, /100,00/);
      const both = await call({ initialDate: '2025-05-21', finalDate: '2025-05-22' });
      assert.deepEqual(both.daily.map(row => row.paid), [10000,8000]);
      assert.equal(both.totals.paid, 18000);
      assert.doesNotMatch(JSON.stringify(both.payments), /PENDENTE|SEM-DATA/);
      assert.match(both.payments[0].description, /DOC-74/);
      assert.equal(both.payments[1].remaining, 0);
    });

    await t.test('aplica os tipos E, D e O do VR aos pagamentos e às compensações dos recebimentos', async () => {
      await erp.query(`
        INSERT INTO pagarfornecedor VALUES (3,1,1,'TIPO-D',2),(4,1,1,'TIPO-O',3),(5,1,1,'EXCLUIDO',4);
        INSERT INTO pagarfornecedorparcela VALUES
          (16,3,1,'2025-05-24',1,1,30,0,1,'2025-05-24'),
          (17,4,1,'2025-05-24',1,1,20,0,1,'2025-05-24'),
          (18,5,1,'2025-05-24',1,1,100,0,1,'2025-05-24');
        INSERT INTO pagaradiantamento VALUES (77,1,1,'DOC-77','2025-05-24',1,1,10);
        INSERT INTO pagarfornecedorparcelaadiantamento VALUES (18,77,10);
        INSERT INTO receberdevolucao(id) VALUES (32);
        INSERT INTO receberdevolucaoitem(id,id_receberdevolucao,databaixa,valor,id_tiporecebimento,id_pagarfornecedorparcela)
          VALUES (3,32,'2025-05-24',40,3,18);
        INSERT INTO pagarfornecedorparceladevolucao VALUES (18,32,40);
      `);
      const r = await call(day('2025-05-24'));
      assert.deepEqual(r.payments.map(p => p.document), ['TIPO-D-1','TIPO-O-1','DOC-77']);
      assert.deepEqual([r.totals.suppliers, r.totals.advances, r.totals.paid], [5000,1000,6000]);
      assert.equal(r.payments[2].remaining, 0);
      assert.doesNotMatch(JSON.stringify(r), /EXCLUIDO/);
      assert.deepEqual(r.receipts.map(row => [row.offset, row.net, row.review]), [[0,4000,true]]);
    });

    await t.test('nove origens, taxas, baixa parcial, compensação e um único recebimento via caixa', async () => {
      const { receipts } = await call();
      assert.equal(new Set(receipts.map(r => r.source)).size, 9);
      assert.equal(new Set(receipts.map(r => r.id)).size, receipts.length);
      assert.equal(receipts.some(r => r.review), false);
      const byId = Object.fromEntries(receipts.map(r => [r.id, r]));
      assert.equal(byId['creditorotativo:1'].viaCash, 30000);
      assert.equal(byId['creditorotativo:1'].net, 0);
      assert.equal(byId['caixa:1'].fees, 350);
      assert.equal(byId['caixa:4'].net, 29500);
      assert.equal(byId['devolucao:1'].offset, 5000);
      assert.equal(byId['contrato:1'].net, 4800);
      assert.equal(byId['conveniado:1'].net, 10005);
      assert.equal((await call(day('2025-05-10'))).totals.receipts, 0);
      assert.equal((await call(day('2025-05-13'))).totals.receipts, 72500);
      const shared = await call(day('2025-05-15'));
      assert.ok(shared.receipts.every(r => r.review));
      assert.equal(shared.totals.receipts, 10200);
      assert.match(shared.warnings.join(' '), /conferir/);
    });

    await t.test('vínculo parcial só desconta a parte rastreada e não expõe título de outra loja', async () => {
      await erp.query(`
        INSERT INTO recebercaixa VALUES (5,1,30,1),(789456,1,100,2);
        INSERT INTO recebercaixaitem(id,id_recebercaixa,databaixa,valor)
          VALUES (50,1,'2025-05-20',100),(51,1,'2025-05-20',100),(52,789456,'2025-05-20',100);
        INSERT INTO recebercaixaitemrecebercaixa VALUES (50,5),(51,789456);
      `);
      const r = await call(day('2025-05-20'));
      assert.deepEqual(r.receipts.map(row => [row.viaCash, row.net, row.review]), [[3000,7000,false],[0,10000,true]]);
      assert.doesNotMatch(JSON.stringify(r), /789456/);
      const both = await call({ ...day('2025-05-20'), storeIds: '1,2' }, 'global');
      assert.deepEqual(both.receipts.map(row => row.net), [7000,0,10000]);
      assert.equal(both.totals.receipts, 17000);
    });

    await t.test('distingue falta de saldo, falta de movimentos e abertura parcial', async () => {
      const r = await call({ storeIds: '3' }, 'global');
      assert.equal(r.totals.initial, null);
      assert.equal(r.totals.closing, null);
      assert.ok(r.daily.every(d => d.initial === null && d.closing === null && !d.change));
      assert.equal(r.accounts[0].balance, null);
      const partial = await call({ storeIds: '1,3' }, 'global');
      assert.match(partial.warnings.join(' '), /parcial/);
      const early = await call(day('2025-05-01'));
      assert.equal(early.totals.closing, null);
      const noActivity = await call(day('2025-05-11'));
      assert.equal(noActivity.totals.closing, noActivity.totals.initial);
      assert.equal(noActivity.totals.initial, 989875);
    });

    await t.test('não elimina baixa por vínculo cancelado, ajuste excessivo ou título renegociado', async () => {
      await erp.query(`
        INSERT INTO recebercaixa VALUES (6,2,20,1),(7,1,101,1);
        INSERT INTO receberoutrasreceitas VALUES (81,3,10,1);
        INSERT INTO receberoutrasreceitasitem(id,id_receberoutrasreceitas,databaixa,valor,valorjuros)
          VALUES (3,80,'2025-05-23',20,NULL),(4,80,'2025-05-23',100,0),(5,81,'2025-05-23',10,0);
        INSERT INTO receberoutrasreceitasitemrecebercaixa VALUES (3,6),(4,7);
      `);
      const result = await call(day('2025-05-23'));
      assert.deepEqual(result.receipts.map(r => [r.net, r.review]), [[2000,true],[10000,true],[1000,true]]);
      assert.equal(result.totals.receipts, 13000);
    });
  });
});
