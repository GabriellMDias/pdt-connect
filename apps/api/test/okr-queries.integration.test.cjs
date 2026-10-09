const { test } = require('node:test');
const assert = require('node:assert/strict');
require('ts-node').register({ transpileOnly: true });
require('tsconfig-paths/register');
const { PGlite } = require('@electric-sql/pglite');
const { OkrCompradoresService } = require('../src/adm/okr-compradores/okr-compradores.service');

test('OKR executes sales, stock, coverage and drill-down SQL against isolated PostgreSQL', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE TABLE produto (id INT PRIMARY KEY, mercadologico1 INT, mercadologico2 INT, descricaocompleta TEXT);
      CREATE TABLE mercadologico (nivel INT, mercadologico1 INT, mercadologico2 INT, descricao TEXT);
      CREATE TABLE loja (id INT PRIMARY KEY, descricao TEXT, id_fornecedor INT);
      CREATE TABLE fornecedor (id INT PRIMARY KEY, id_estado INT);
      CREATE TABLE produtoaliquota (id_produto INT, id_estado INT, id_aliquotaconsumidor INT);
      CREATE TABLE aliquota (id INT PRIMARY KEY, situacaotributaria INT);
      CREATE TABLE venda (id_produto INT,id_loja INT,data DATE,quantidade NUMERIC,valortotal NUMERIC,customediosemimposto NUMERIC,icmsdebito NUMERIC,piscofins NUMERIC,operacional NUMERIC,id_comprador INT);
      CREATE TABLE produtocomplemento (id_produto INT,id_loja INT,estoque NUMERIC,customediocomimposto NUMERIC,dataultimavenda DATE,id_situacaocadastro INT);
      CREATE TABLE vendamedia (id_loja INT,id_produto INT,quantidade NUMERIC);
      INSERT INTO fornecedor VALUES (1,35);
      INSERT INTO loja VALUES (1,'Loja 1',1),(2,'Loja 2',1);
      INSERT INTO aliquota VALUES (1,0);
      INSERT INTO mercadologico VALUES (1,10,0,'Mercearia'),(2,10,1,'Alimentos'),(1,4,0,'Bebidas');
      INSERT INTO produto VALUES (100,10,1,'Produto A'),(200,10,1,'Produto B'),(300,4,1,'Produto C');
      INSERT INTO produtoaliquota VALUES (100,35,1),(200,35,1),(300,35,1);
      INSERT INTO venda VALUES
        (100,1,'2026-10-01',1,100,50,10,5,2,8),
        (200,1,'2026-10-01',1,50,20,0,0,0,7),
        (300,1,'2026-10-01',1,100,50,0,0,0,99),
        (100,2,'2026-10-01',1,900,50,0,0,0,8);
      INSERT INTO produtocomplemento VALUES
        (100,1,10,5,'2026-08-01',1),(200,1,0,5,'2026-10-01',1),(300,1,100,5,'2026-10-01',1),(100,2,100,5,'2026-10-01',1);
      INSERT INTO vendamedia VALUES (1,100,1),(1,200,1),(1,300,1),(2,100,1);
    `);
    const prisma = {
      userPermission: { findMany: async () => [{ storeId: 1 }], findFirst: async () => null },
      okrBuyerResponsibility: { findMany: async () => [{ mercadologico1: 10 }] },
      okrBuyerTarget: { findMany: async () => [{ mercadologico1: 10, periodType: 'WEEKLY', marginOnSale: 40 }, { mercadologico1: 10, periodType: 'MONTHLY', marginOnSale: 45 }] },
    };
    const service = new OkrCompradoresService({ query: (sql, values) => db.query(sql, values) }, prisma);
    const rows = await service.resumo(9, [1], '2026-09-28', '2026-10-04', 8, 'WEEKLY');
    assert.equal(rows.length, 1);
    assert.equal(Number(rows[0].faturamento), 150); // VR buyers 8 and 7, only the granted store.
    assert.equal(Number(rows[0].lucro), 63.5); // ICMS, PIS/COFINS and operational costs retained.
    assert.equal(Number(rows[0].margemSobreVenda), 42.33);
    assert.equal(rows[0].status, 'ATINGIDA');
    const monthly = await service.resumo(9, [1], '2026-10-01', '2026-10-04', 8, 'MONTHLY');
    assert.equal(monthly[0].status, 'ABAIXO');
    const coverage = await service.coberturaEstoque(9, [1], '2026-10-04', 8);
    assert.equal(coverage[0].skuCount, 1);
    assert.equal(Number(coverage[0].stockValue), 50);
    assert.equal(coverage[3].skuCount, 0); // Market 4 belongs outside the selected responsibility.
    const rupture = await service.estoque(9, [1], 'ruptura', '2026-10-04', 30, 8);
    assert.equal(rupture[0].skuCount, 1);
    const oldStock = await service.estoque(9, [1], 'sem-venda', '2026-10-04', 30, 8);
    assert.equal(Number(oldStock[0].stockValue), 50);
    const products = await service.estoqueDetalhe(9, [1], 'ruptura', '2026-10-04', 30, 'products', 1, 10, 8);
    assert.equal(products[0].productId, 200);
    assert.ok(['A', 'B', 'C'].includes(products[0].curvaAbc));
    const detail = await service.coberturaDetalhe(9, [1], '2026-10-04', 'ATE_30', 'products', 1, 10, 8);
    assert.equal(detail[0].productId, 100);
    assert.equal(Number(detail[0].stockValue), 50);
    const salesDetail = await service.detalhe(9, [1], '2026-09-28', '2026-10-04', 10, 1, 8);
    assert.equal(salesDetail.length, 2);
    await assert.rejects(service.coberturaEstoque(9, [2], '2026-10-04', 8), /permissão/);
    await assert.rejects(service.detalhe(9, [1], '2026-09-28', '2026-10-04', 4, null, 8), /permissão/);
  } finally { await db.close(); }
});
