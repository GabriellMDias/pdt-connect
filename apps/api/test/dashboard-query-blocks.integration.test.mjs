import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { compileReportBlock, compileReportDistinct, compileReportExport } from "../src/report-builder/report-sql-blocks.ts";

// Runs production query composition against an isolated PostgreSQL engine.
// No real datasource or persistent database is accessed by these tests.
let db;
before(async () => {
  db = new PGlite();
  await db.waitReady;
});
after(async () => {
  await db.close();
});

test("distinct pages honor other column filters, literal search and NULL selection complements", async () => {
  const compiled = { text: "SELECT * FROM (VALUES (1, 'A'), (2, 'A'), (3, NULL), (4, 'B'), (5, '20%_off')) AS v(id, name)", values: [], parameterNames: [] };
  const options = {fields: ["id", "name"], field: "name", offset: 0, limit: 1, filters: [{field: "name", operator: "in", values: ["B"]}, {field: "id", operator: "gte", value: 2}]};
  const first = compileReportDistinct(compiled, options);
  assert.deepEqual((await db.query(first.text, first.values)).rows, [{value: "20%_off"}, {value: "A"}]);
  const second = compileReportDistinct(compiled, {...options, offset: 2});
  assert.deepEqual((await db.query(second.text, second.values)).rows, [{value: "B"}, {value: null}]);
  const search = compileReportDistinct(compiled, {...options, search: "%_"});
  assert.deepEqual((await db.query(search.text, search.values)).rows, [{value: "20%_off"}]);
  for (const [operator, values, expected] of [["in", [], []], ["notIn", [], [1, 2, 3, 4, 5]], ["in", ["A", null], [1, 2, 3]], ["notIn", ["A"], [3, 4, 5]], ["notIn", ["A", null], [4, 5]]]) {
    const query = compileReportExport(compiled, {fields: options.fields, stableSort: {field:"id",direction:"asc"}, filters: [{field: "name", operator, values}]}, 100);
    assert.deepEqual((await db.query(query.text, query.values)).rows.map((row) => row.id), expected);
  }
});

for (const size of [100, 1000, 10000, 50000, 100000]) {
  test(`server pagination/filter/sort returns at most 51 rows from ${size}`, async () => {
    const query = compileReportBlock(
      {
        text: `SELECT n AS id, (n % 7)::int AS amount FROM generate_series(1, $1::int) AS n`,
        values: [size],
        parameterNames: ["size"],
      },
      {
        fields: ["id", "amount"],
        offset: 20,
        limit: 50,
        count: true,
        stableSort: { field: "id", direction: "asc" },
        filters: [{ field: "id", operator: "gte", value: 10 }],
        aggregates: [{ field: "amount", operation: "sum" }],
      },
    );
    const result = await db.query(query.text, query.values);
    assert.equal(result.rows.length, 51);
    assert.equal(result.rows[0].id, 30);
    const stats = await db.query(query.stats.text, query.stats.values);
    assert.equal(stats.rows[0].total, String(size - 9));
    assert.ok(Number(stats.rows[0].aggregate_0) > 0);
  });
}

test("literal LIKE wildcards and authored LIMIT semantics survive wrapping", async () => {
  const query = compileReportBlock(
    {
      text: "SELECT * FROM (VALUES (1, '20%_off'), (2, '200off'), (3, '20%_off')) AS v(id, name) ORDER BY id LIMIT 2 -- trailing comment",
      values: [],
      parameterNames: [],
    },
    {
      fields: ["id", "name"],
      offset: 0,
      limit: 20,
      count: false,
      stableSort: { field: "id", direction: "asc" },
      filters: [{ field: "name", operator: "contains", value: "%_" }],
    },
  );
  const result = await db.query(query.text, query.values);
  assert.deepEqual(result.rows, [{ id: 1, name: "20%_off" }]);
});
