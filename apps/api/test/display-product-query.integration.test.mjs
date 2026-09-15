import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  buildFilteredProductIdsQuery,
  buildProductSearchQueries,
} from "../src/display-product-listing/display-product-query.ts";

// Runs the production SQL in an isolated PostgreSQL engine, with no connection
// to VRMaster and no mocked SQL results. Data disappears when the engine closes.
let db;
before(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE TABLE produto (
      id integer PRIMARY KEY, descricaocompleta text,
      mercadologico1 integer, mercadologico2 integer, mercadologico3 integer,
      mercadologico4 integer, mercadologico5 integer, id_familiaproduto integer
    );
    CREATE TABLE produtocomplemento (
      id integer PRIMARY KEY, id_produto integer, id_loja integer,
      id_situacaocadastro integer, precovenda numeric(16, 2)
    );
    CREATE TABLE produtoautomacao (
      id integer PRIMARY KEY, id_produto integer,
      codigobarras numeric(14), lojavirtual boolean
    );
    CREATE TABLE produtolojavirtual (
      id integer PRIMARY KEY, id_produto integer, descricao text
    );
    CREATE TABLE oferta (
      id integer PRIMARY KEY, id_produto integer, id_loja integer,
      datainicio date, datatermino date, id_situacaooferta integer,
      preconormal numeric(16, 2), precooferta numeric(16, 2), controle integer
    );
    CREATE SCHEMA connect;
    CREATE TABLE connect.oferta (
      id integer PRIMARY KEY, id_oferta integer,
      precoconnect numeric(16, 2), prioridade boolean
    );
    CREATE TABLE mercadologico (
      id integer PRIMARY KEY, nivel integer, descricao text,
      mercadologico1 integer, mercadologico2 integer, mercadologico3 integer,
      mercadologico4 integer, mercadologico5 integer
    );

    INSERT INTO produto (id, descricaocompleta, mercadologico1, mercadologico2)
    VALUES (1001, 'Ativo sem automação', 1, 2),
           (1002, 'Ativo com código comum', 1, 2),
           (1003, 'Inativo loja 1', 1, 3),
           (1004, 'Somente loja 2', 1, 3),
           (1005, 'Preço sem oferta', 2, 2),
           (21967, 'Produto com ofertas simultâneas', 1, 2),
           (21968, 'Connect zero', 2, 2),
           (21969, 'Connect null', 2, 2),
           (21970, 'Sem oferta vigente', 2, 2),
           (21971, 'Oferta começa e termina hoje', 2, 2);
    INSERT INTO produtocomplemento VALUES
      (1, 1001, 1, 1, 10.00), (2, 1002, 1, 1, 11.00),
      (3, 1003, 1, 0, 12.00), (4, 1003, 2, 1, 13.00),
      (5, 1004, 2, 1, 14.00), (6, 1005, 1, 1, 123456789.99),
      (7, 21967, 1, 1, 60.00), (8, 21967, 2, 1, 99.00),
      (9, 21968, 1, 1, 60.00), (10, 21969, 1, 1, 60.00),
      (11, 21970, 1, 1, 60.00), (12, 21971, 1, 1, 60.00);
    INSERT INTO produtoautomacao VALUES
      (1, 1002, 70847033301, false),
      (2, 21967, 1, false), (3, 21967, 7898215157434, true),
      (4, 21967, 7898215157435, true);
    INSERT INTO produtolojavirtual VALUES
      (1, 21967, 'Carne seleção especial'), (2, 21967, '  ');

    INSERT INTO oferta (id, id_produto, id_loja, datainicio, datatermino,
      id_situacaooferta, preconormal, precooferta) VALUES
      (10, 21967, 1, CURRENT_DATE - 2, CURRENT_DATE + 2, 1, 30.00, 25.00),
      (11, 21967, 1, CURRENT_DATE - 1, CURRENT_DATE + 2, 1, 50.00, 40.00),
      (12, 21967, 2, CURRENT_DATE, CURRENT_DATE + 2, 1, 99.00, 90.00),
      (20, 21968, 1, CURRENT_DATE - 2, CURRENT_DATE + 2, 1, 30.00, 25.00),
      (21, 21968, 1, CURRENT_DATE - 1, CURRENT_DATE + 2, 1, 50.00, 40.00),
      (22, 21969, 1, CURRENT_DATE - 1, CURRENT_DATE + 2, 1, 50.00, 40.00),
      (30, 21970, 1, CURRENT_DATE - 2, CURRENT_DATE - 1, 1, 30.00, 25.00),
      (31, 21970, 1, CURRENT_DATE + 1, CURRENT_DATE + 2, 1, 30.00, 25.00),
      (32, 21970, 1, CURRENT_DATE - 1, CURRENT_DATE + 2, 0, 30.00, 25.00),
      (33, 21970, 2, CURRENT_DATE - 1, CURRENT_DATE + 2, 1, 30.00, 25.00),
      (40, 21971, 1, CURRENT_DATE, CURRENT_DATE, 1, 30.00, 25.00);
    INSERT INTO connect.oferta VALUES
      (1, 10, 0, true), (2, 10, NULL, true),
      (3, 10, 22.00, false), (4, 10, 20.00, true), (5, 10, 19.90, true),
      (6, 12, 80.00, true), (7, 20, 0, false), (8, 22, NULL, false),
      (9, 30, 19.90, false), (10, 31, 19.90, false),
      (11, 32, 19.90, false), (12, 33, 19.90, false), (13, 40, 19.90, false);
  `);
});
after(async () => {
  await db?.close();
});

async function search(filters = {}, page = 1, pageSize = 100) {
  const query = buildProductSearchQueries(
    { storeId: 1, ...filters },
    page,
    pageSize,
  );
  const count = await db.query(query.countSql, query.filterParameters);
  const data = await db.query(query.dataSql, query.dataParameters);
  return { total: count.rows[0].total, rows: data.rows };
}
async function product(productId, storeId = 1) {
  const result = await search({ productId, storeId });
  assert.equal(result.rows.length, 1);
  return result.rows[0];
}
function prices(row) {
  return [row.precoNormal, row.precoOferta, row.precoConnect];
}

test("inclui todos os ativos da loja, inclusive sem automação ou loja virtual", async () => {
  const result = await search();
  assert.equal(result.total, 8);
  assert.equal(result.rows.length, 8);
  assert.equal(new Set(result.rows.map((row) => row.idProduto)).size, 8);
  assert.equal((await product(1001)).codigoBarras, "");
  assert.equal((await product(1002)).codigoBarras, "70847033301");
  assert.equal((await search({ productId: 1003 })).total, 0);
  assert.equal((await search({ productId: 1004 })).total, 0);
  assert.equal((await product(1003, 2)).idProduto, 1003);
});

test("mantém preço de venda decimal quando não existe oferta", async () => {
  assert.deepEqual(prices(await product(1005)), ["123456789.99", null, null]);
});

test("21967: prioriza Connect vigente e mantém os três preços da mesma oferta", async () => {
  const row = await product(21967);
  assert.deepEqual(prices(row), ["30.00", "25.00", "19.90"]);
  assert.equal(row.codigoBarras, "7898215157434");
  assert.equal(row.descricaoLojaVirtual, "Carne seleção especial");
  assert.deepEqual(prices(await product(21967, 2)), [
    "99.00",
    "90.00",
    "80.00",
  ]);
});

test("Connect zero não prevalece e vira ausência; oferta mais recente vence", async () => {
  assert.deepEqual(prices(await product(21968)), ["50.00", "40.00", null]);
});

test("Connect null mantém preço normal e oferta", async () => {
  assert.deepEqual(prices(await product(21969)), ["50.00", "40.00", null]);
});

test("oferta escolhida com Connect zero retorna null e preserva os demais preços", async () => {
  await db.exec("BEGIN");
  try {
    await db.exec("DELETE FROM oferta WHERE id = 21");
    assert.deepEqual(prices(await product(21968)), ["30.00", "25.00", null]);
  } finally {
    await db.exec("ROLLBACK");
  }
});

test("ignora ofertas encerradas, futuras, inativas e de outra loja", async () => {
  assert.deepEqual(prices(await product(21970)), ["60.00", null, null]);
});

test("inclui ofertas nos limites exatos de início e término de hoje", async () => {
  assert.deepEqual(prices(await product(21971)), ["30.00", "25.00", "19.90"]);
});

test("desempata ofertas com Connect pelo início e ID antes da prioridade do Connect", async () => {
  await db.exec("BEGIN");
  try {
    await db.exec(`
      INSERT INTO oferta (id, id_produto, id_loja, datainicio, datatermino,
        id_situacaooferta, preconormal, precooferta) VALUES
        (50, 21967, 1, CURRENT_DATE, CURRENT_DATE + 1, 1, 70.00, 60.00),
        (51, 21967, 1, CURRENT_DATE, CURRENT_DATE + 1, 1, 80.00, 70.00);
      INSERT INTO connect.oferta VALUES (50, 50, 55.00, true), (51, 51, 65.00, false);
    `);
    assert.deepEqual(prices(await product(21967)), ["80.00", "70.00", "65.00"]);
  } finally {
    await db.exec("ROLLBACK");
  }
});

// Minimal reproduction from the user's ofertas.csv, exported on 2026-09-14.
// All 11 members have offers in control 50876/store 1/family 61, but only
// product 21966 (offer 79101) owns Connect 41344. Dates shift to CURRENT_DATE
// so the regression keeps exercising a currently valid offer on future runs.
const familyOfferProducts = [
  [79102, 21967], [79096, 26039], [79098, 21969], [79104, 21968],
  [79101, 21966], [79100, 14213], [79097, 24659], [79105, 14214],
  [79095, 1313], [79103, 21965], [79099, 1079],
];

async function withFamilyOffers(run) {
  await db.exec("BEGIN");
  try {
    await db.exec(`TRUNCATE produto, produtocomplemento, produtoautomacao,
      produtolojavirtual, oferta, connect.oferta`);
    for (const [offerId, productId] of familyOfferProducts) {
      await db.query(`INSERT INTO produto (id, descricaocompleta, id_familiaproduto)
        VALUES ($1::int, 'Condicionador Elseve 200ml ' || ($1::int)::text, 61)`, [productId]);
      await db.query(`INSERT INTO produtocomplemento VALUES ($1, $1, 1, 1, 18.99)`, [productId]);
      await db.query(`INSERT INTO oferta VALUES
        ($1, $2, 1, CURRENT_DATE, CURRENT_DATE, 1, 18.99, 16.99, 50876)`, [offerId, productId]);
    }
    await db.exec(`INSERT INTO connect.oferta VALUES (41344, 79101, 15.99, false)`);
    await run();
  } finally {
    await db.exec("ROLLBACK");
  }
}

test("CSV: 21967 herda Connect da mesma oferta família e mantém seus preços", async () => {
  await withFamilyOffers(async () => {
    assert.deepEqual(prices(await product(21967)), ["18.99", "16.99", "15.99"]);
    // A consulta filtrada não precisa incluir o produto detentor do Connect.
    const selected = await search({ productIds: [21967] });
    assert.equal(selected.rows[0].precoConnect, "15.99");
    const all = await search();
    assert.equal(all.total, 11);
    assert.equal(all.rows.length, 11);
    assert.equal(new Set(all.rows.map((row) => row.idProduto)).size, 11);
    for (const row of all.rows) {
      assert.deepEqual(prices(row), ["18.99", "16.99", "15.99"]);
    }
  });
});

for (const [scenario, change] of [
  ["outro controle", "UPDATE oferta SET controle = 50877 WHERE id = 79101"],
  ["outra família", "UPDATE produto SET id_familiaproduto = 65 WHERE id = 21966"],
  ["outra loja", "UPDATE oferta SET id_loja = 2 WHERE id = 79101"],
  ["oferta doadora inativa", "UPDATE oferta SET id_situacaooferta = 0 WHERE id = 79101"],
  ["oferta doadora encerrada", "UPDATE oferta SET datainicio = CURRENT_DATE - 2, datatermino = CURRENT_DATE - 1 WHERE id = 79101"],
  ["oferta doadora futura", "UPDATE oferta SET datainicio = CURRENT_DATE + 1, datatermino = CURRENT_DATE + 2 WHERE id = 79101"],
  ["mesmo controle com outro início", "UPDATE oferta SET datainicio = CURRENT_DATE - 1 WHERE id = 79101"],
  ["mesmo controle com outro término", "UPDATE oferta SET datatermino = CURRENT_DATE + 1 WHERE id = 79101"],
  ["controle ausente", "UPDATE oferta SET controle = NULL"],
  ["controle zero", "UPDATE oferta SET controle = 0"],
  ["família ausente", "UPDATE produto SET id_familiaproduto = NULL"],
  ["família zero", "UPDATE produto SET id_familiaproduto = 0"],
  ["Connect familiar zero", "UPDATE connect.oferta SET precoconnect = 0"],
  ["Connect familiar null", "UPDATE connect.oferta SET precoconnect = NULL"],
]) {
  test(`oferta família não herda Connect de ${scenario}`, async () => {
    await withFamilyOffers(async () => {
      await db.exec(change);
      assert.deepEqual(prices(await product(21967)), ["18.99", "16.99", null]);
    });
  });
}

test("pertencer à família não cria oferta para produto sem oferta própria", async () => {
  await withFamilyOffers(async () => {
    await db.exec("DELETE FROM oferta WHERE id = 79102");
    assert.deepEqual(prices(await product(21967)), ["18.99", null, null]);
  });
});

test("Connect próprio prevalece sobre familiar sem trocar normal/oferta do produto", async () => {
  await withFamilyOffers(async () => {
    await db.exec(`
      UPDATE oferta SET preconormal = 20.99, precooferta = 17.99 WHERE id = 79102;
      UPDATE connect.oferta SET prioridade = true;
      INSERT INTO connect.oferta VALUES (41345, 79102, 16.49, false);
    `);
    assert.deepEqual(prices(await product(21967)), ["20.99", "17.99", "16.49"]);
    assert.deepEqual(prices(await product(21966)), ["18.99", "16.99", "15.99"]);
    await db.exec("DELETE FROM connect.oferta WHERE id = 41345");
    assert.deepEqual(prices(await product(21967)), ["20.99", "17.99", "15.99"]);
  });
});

test("Connect próprio zero/null permite usar Connect válido da mesma campanha", async () => {
  await withFamilyOffers(async () => {
    await db.exec(`INSERT INTO connect.oferta VALUES
      (41345, 79102, 0, true), (41346, 79102, NULL, true)`);
    assert.deepEqual(prices(await product(21967)), ["18.99", "16.99", "15.99"]);
  });
});

test("Connect familiar participa da prioridade entre ofertas sem misturar campanhas", async () => {
  await withFamilyOffers(async () => {
    await db.exec(`INSERT INTO oferta VALUES
      (80000, 21967, 1, CURRENT_DATE, CURRENT_DATE, 1, 30.00, 25.00, 60000)`);
    assert.deepEqual(prices(await product(21967)), ["18.99", "16.99", "15.99"]);
    await db.exec("INSERT INTO connect.oferta VALUES (42000, 80000, 22.99, false)");
    assert.deepEqual(prices(await product(21967)), ["30.00", "25.00", "22.99"]);
  });
});

test("vários Connect familiares são desempatados sem duplicar produtos", async () => {
  await withFamilyOffers(async () => {
    await db.exec(`INSERT INTO connect.oferta VALUES
      (41345, 79096, 14.99, true), (41346, 79098, 14.49, true)`);
    const result = await search();
    assert.equal(result.total, 11);
    assert.equal(new Set(result.rows.map((row) => row.idProduto)).size, 11);
    assert.deepEqual(prices(await product(21967)), ["18.99", "16.99", "14.49"]);
  });
});

test("pesquisa código comum com zeros à esquerda, descrição e caminho combinados", async () => {
  const result = await search({
    productId: 1002,
    barcode: "0070847033301",
    description: "CÓDIGO",
    merchandisingPaths: ["1.2"],
  });
  assert.equal(result.total, 1);
  assert.equal(result.rows[0].idProduto, 1002);
  assert.equal(
    (await search({ barcode: "0070847033301", merchandisingPaths: ["2.2"] }))
      .total,
    0,
  );
  assert.equal(
    (await search({ description: "SELEÇÃO" })).rows[0].idProduto,
    21967,
  );
});

test("paginação e seleção por filtros usam a mesma elegibilidade sem duplicar", async () => {
  const filters = { storeId: 1, merchandisingPaths: ["1.2", "2.2"] };
  const query = buildFilteredProductIdsQuery(filters);
  const ids = (await db.query(query.sql, query.parameters)).rows.map(
    (row) => row.idProduto,
  );
  const pages = [];
  for (let page = 1; page <= 4; page++) {
    const result = await search(filters, page, 2);
    assert.equal(result.total, ids.length);
    pages.push(...result.rows.map((row) => row.idProduto));
  }
  assert.equal(new Set(pages).size, ids.length);
  assert.deepEqual(
    pages.sort((a, b) => a - b),
    ids,
  );
  const selected = await search({ productIds: [1001, 1002, 1003] });
  assert.deepEqual(
    selected.rows.map((row) => row.idProduto).sort(),
    [1001, 1002],
  );
});
