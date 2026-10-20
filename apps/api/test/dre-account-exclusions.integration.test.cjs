const { test } = require('node:test');
const assert = require('node:assert/strict');
require('ts-node').register({ transpileOnly: true });
require('tsconfig-paths/register');
const { PGlite } = require('@electric-sql/pglite');
const { DailyResultConfigService } = require('../src/adm/dre/daily-result-config/daily-result-config.service');
const { DailyResultConsolidationService } = require('../src/adm/dre/daily-result-consolidation/daily-result-consolidation.service');
const { ResultLinesService } = require('../src/adm/dre/result-lines/result-lines.service');

test('DRE exceptions filter real accounting SQL before totals, allocation and details', async (t) => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE SCHEMA contabilidade;
      CREATE TABLE contabilidade.dre (id INT PRIMARY KEY, descricao TEXT, tipo INT, titulo BOOLEAN, ordem INT, tipototalizacao INT);
      CREATE TABLE contabilidade.dreitem (id INT PRIMARY KEY, id_dre INT, id_contacontabilfiscal INT, id_dregrupo INT);
      CREATE TABLE contacontabilfiscal (id INT PRIMARY KEY, descricao TEXT);
      CREATE TABLE tipoorigemcontabilidade (id INT PRIMARY KEY, descricao TEXT);
      CREATE TABLE contabilidade (id INT PRIMARY KEY, id_loja INT, "data" DATE, id_tipoorigemcontabilidade INT);
      CREATE TABLE contabilidadelancamento (id INT PRIMARY KEY, id_contabilidade INT, id_contacontabilfiscal INT, valordebito NUMERIC, valorcredito NUMERIC, historico TEXT);
      CREATE TABLE contabilidadelancamentocentrocusto (id_contabilidadelancamento INT, id_centrocusto INT, id_loja INT, percentual NUMERIC);
      INSERT INTO contabilidade.dre VALUES (6,'OUTRAS RECEITAS OPERACIONAIS',1,false,6,2),(7,'OUTRA LINHA',1,false,7,2),(8,'SEM CONTAS',2,true,8,1);
      INSERT INTO contacontabilfiscal VALUES (3400,'Receita permitida'),(3435,'Conta excluida A'),(3430,'Conta excluida B'),(3300,'Outro DRE');
      INSERT INTO contabilidade.dreitem VALUES (1,6,3400,null),(2,6,3435,null),(3,6,3430,null),(4,7,3300,null),(5,8,null,1);
      INSERT INTO tipoorigemcontabilidade VALUES (1,'Lancamento');
      INSERT INTO contabilidade VALUES (1,1,'2026-10-01',1),(2,2,'2026-10-02',1),(3,2,'2026-10-03',1),(4,1,'2026-09-30',1);
      INSERT INTO contabilidadelancamento VALUES
        (101,1,3400,0,100,'Permitido'),(102,1,3435,0,30,'Excluido'),(103,1,3430,20,0,'Excluido sem centro'),
        (104,1,3300,0,10,'Outro termo'),(105,2,3400,0,8,'Rateio entre lojas'),(106,2,3435,0,50,'Excluido entre lojas'),
        (107,3,3400,0,1000,'Outra loja'),(108,4,3400,0,1000,'Outro mes');
      INSERT INTO contabilidadelancamentocentrocusto VALUES
        (101,10,0,60),(101,20,0,40),(102,10,0,100),(105,20,1,100),(106,20,1,100);
    `);
    const queries = [];
    const pg = { query: async (sql, params) => {
      queries.push(params);
      return db.query(sql, params);
    } };
    const configs = new Map();
    const directFields = ['recBruta','devolucao','imposto','custo','embalagem','quebra','recCom','despesaPessoal','despesaPessoalRat','despesaOperacional'];
    const config = (lineId, excluded = [], strategy = 'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT', terms = [{ vrDreId: 6, multiplier: 1 }]) => ({
      id: directFields.indexOf(lineId) + 1, lineId, label: lineId, order: 1,
      active: true, format: 'money', sourceType: 'DIRECT_FIELD', vrDreId: 6,
      sourceConfig: { sourceField: lineId, distributionStrategy: strategy, vrDreTerms: terms, vrExcludedAccountIds: excluded },
    });
    configs.set('recCom', config('recCom', [3435, 3430]));
    configs.set('recBruta', config('recBruta'));
    const currentRows = [
      { costCenterId: 10, data: Object.fromEntries(directFields.map(field => [field, 60])) },
      { costCenterId: 20, data: Object.fromEntries(directFields.map(field => [field, 40])) },
    ];
    const dre = { getNotConsolidatedDre: async () => structuredClone(currentRows) };
    const prisma = { dailyResultLineConfig: {
      findMany: async ({ where }) => where.lineId.in.map(id => configs.get(id)).filter(Boolean),
      findUnique: async ({ where }) => configs.get(where.lineId),
    }, monthlyResultConsolidation: { findMany: async () => [{ storeId: 1, month: new Date('2026-10-01'), status: 'CONSOLIDATED' }] },
    monthlyResult: { groupBy: async () => [] } };
    const fiscal = { validateFiscalIntegrationFinalizedForDateRange: async () => ({ status: 'SUCCESS' }) };
    const service = new DailyResultConsolidationService(dre, pg, prisma, fiscal);
    const preview = lineIds => service.dryRun({ storeId: 1, month: '2026-10', lineIds });

    await t.test('lookup supplies account codes and descriptions for the existing selector', async () => {
      const options = await new DailyResultConfigService(prisma, pg).findVrMasterDreOptions();
      assert.deepEqual(options[0].accounts.map(account => account.id), [3400,3430,3435]);
      assert.equal(options[0].accounts[1].description, 'Conta excluida B');
      assert.deepEqual(options[2].accounts, []);
    });

    await t.test('one DRE can have different exceptions for different Connect lines', async () => {
      const { lines } = await preview(['recCom','recBruta']);
      assert.equal(lines[0].vrMasterTotal, 108);
      assert.equal(lines[0].vrMasterDebitTotal, 0);
      assert.equal(lines[0].vrMasterCreditTotal, 108);
      assert.equal(lines[0].finalTotal, 108);
      assert.deepEqual(lines[0].costCenters.map(row => row.consolidatedValue), [64.8,43.2]);
      assert.equal(lines[1].vrMasterTotal, 168);
      assert.equal(lines[1].vrMasterDebitTotal, 20);
      assert.ok(lines[0].warnings.some(warning => warning.includes('3430, 3435')));
      assert.equal(lines[1].warnings.some(warning => warning.includes('desconsideradas')), false);
    });

    await t.test('identical rules share one aggregate query and empty rules preserve totals', async () => {
      configs.set('imposto', config('imposto'));
      const before = queries.length;
      const { lines } = await preview(['recBruta','imposto']);
      assert.equal(queries.length - before, 1);
      assert.deepEqual(lines.map(line => line.finalTotal), [168,168]);
    });

    await t.test('multiple DRE links retain sum/subtract operations', async () => {
      configs.set('recCom', config('recCom', [3435,3430], undefined, [{ vrDreId: 6, multiplier: 1 },{ vrDreId: 7, multiplier: -1 }]));
      const { lines } = await preview(['recCom']);
      assert.equal(lines[0].finalTotal, 98);
      assert.deepEqual(lines[0].vrDreTerms.map(term => term.value), [108,-10]);
    });

    await t.test('VRMaster base filters allocated values and the unallocated pool before apportionment', async () => {
      configs.set('recCom', config('recCom', [3435,3430], 'VRMASTER_COST_CENTER_BASE_WITH_FALLBACK_APPORTIONMENT', [{ vrDreId: 6, multiplier: 1 },{ vrDreId: 7, multiplier: -1 }]));
      const { lines } = await preview(['recCom']);
      assert.equal(lines[0].blockedReason, undefined);
      assert.equal(lines[0].finalTotal, 98);
      assert.equal(lines[0].unallocatedValue, -10);
      assert.deepEqual(lines[0].costCenters.map(row => row.consolidatedValue), [54,44]);
    });

    await t.test('exact cost-center strategy uses only the remaining accounts', async () => {
      configs.set('recCom', config('recCom', [3435,3430], 'VRMASTER_COST_CENTER_EXACT'));
      const { lines } = await preview(['recCom']);
      assert.equal(lines[0].blockedReason, undefined);
      assert.equal(lines[0].finalTotal, 108);
      assert.deepEqual(lines[0].costCenters.map(row => row.consolidatedValue), [60,48]);
    });

    await t.test('excluding every account yields zero without reintroducing excluded amounts', async () => {
      configs.set('recCom', config('recCom', [3400,3435,3430]));
      const { lines } = await preview(['recCom']);
      assert.equal(lines[0].finalTotal, 0);
      assert.equal(lines[0].vrMasterTotal, 0);
      assert.deepEqual(lines[0].costCenters.map(row => row.consolidatedValue), [0,0]);
    });

    await t.test('accounting detail uses the same exceptions and destination-store filter', async () => {
      configs.set('recCom', config('recCom', [3435,3430]));
      const details = await new ResultLinesService(dre, pg, prisma).getLineDetails('recCom', {
        initialDate: '2026-10-01', finalDate: '2026-10-31', storeIds: [1],
      });
      assert.equal(details.totals.value, 108);
      assert.deepEqual([...new Set(details.items.map(item => item.accountId))], [3400]);
      assert.ok(details.items.some(item => item.sourceStoreId === 2 && item.storeId === 1));
    });

    await t.test('reconciliation-group fallback applies the same line-level exceptions', async () => {
      const line = config('recCom', [3435,3430], undefined, []);
      line.vrDreId = null;
      line.sourceConfig.dreReconciliationGroups = [{
        groupId: 'receitas', localLineIds: ['recCom'], vrDreTerms: [{ vrDreId: 6, multiplier: 1 }],
      }];
      configs.set('recCom', line);
      assert.equal((await preview(['recCom'])).lines[0].finalTotal, 108);
    });

    await t.test('confirmation rebuilds the preview and persists only the filtered result', async () => {
      for (const field of directFields) configs.set(field, config(field));
      configs.set('recCom', config('recCom', [3435,3430]));
      const saved = [];
      prisma.$transaction = async (fn) => fn({
        store: { findUnique: async () => ({ id: 1 }) },
        costCenter: { findMany: async () => [{ id: 10 },{ id: 20 }] },
        monthlyResult: { findMany: async () => [], create: async ({ data }) => saved.push(data) },
        monthlyResultConsolidation: { findUnique: async () => null, upsert: async ({ create }) => create },
      });
      const result = await service.confirm({ storeId: 1, month: '2026-10' }, 9);
      assert.equal(result.totals.recCom, 108);
      assert.equal(result.totals.recBruta, 168);
      assert.equal(saved.length, 2);
      assert.deepEqual(saved.map(row => row.recCom), [64.8,43.2]);
      assert.ok(result.warnings.some(warning => warning.includes('3430, 3435')));
    });

    await t.test('rounding still occurs after the SQL aggregate', async () => {
      await db.exec(`
        INSERT INTO contabilidadelancamento VALUES (109,1,3400,0,0.006,'Fracao A'),(110,1,3400,0,0.006,'Fracao B');
        INSERT INTO contabilidadelancamentocentrocusto VALUES (109,10,0,100),(110,10,0,100);
      `);
      const { lines } = await preview(['recCom']);
      assert.equal(lines[0].vrMasterTotal, 108.01);
      assert.equal(lines[0].finalTotal, 108.01);
    });
  } finally {
    await db.close();
  }
});
