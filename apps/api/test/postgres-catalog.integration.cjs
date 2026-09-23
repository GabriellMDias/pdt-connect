const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const {
  PostgresCatalogAdapter,
} = require("../src/report-data-sources/postgres-catalog.adapter");

(async () => {
  const db = new PGlite();
  class Adapter extends PostgresCatalogAdapter {
    source = "VRMASTER";
    allowedSchemas = ["public"];
    withClient(callback) {
      return callback(db);
    }
  }
  try {
    await db.exec(`CREATE TABLE parent (tenant_id integer, id integer, PRIMARY KEY (tenant_id, id));
      CREATE TABLE child (tenant_id integer, parent_id integer, CONSTRAINT child_parent_fk FOREIGN KEY (tenant_id, parent_id) REFERENCES parent(tenant_id, id));
      CREATE SCHEMA private;
      CREATE TABLE private.hidden (tenant_id integer, parent_id integer, FOREIGN KEY (tenant_id, parent_id) REFERENCES parent(tenant_id, id));`);
    const adapter = new Adapter();
    const incoming = await adapter.introspectObject("public", "parent");
    const outgoing = await adapter.introspectObject("public", "child");
    assert.deepEqual(incoming.relations, outgoing.relations);
    assert.deepEqual(incoming.relations, [
      {
        name: "child_parent_fk",
        sourceSchemaName: "public",
        sourceObjectName: "child",
        targetSchemaName: "public",
        targetObjectName: "parent",
        relationType: "MANY_TO_ONE",
        fieldPairs: [
          { sourceColumnName: "tenant_id", targetColumnName: "tenant_id" },
          { sourceColumnName: "parent_id", targetColumnName: "id" },
        ],
      },
    ]);
    await db.exec(
      "CREATE ROLE reader; GRANT USAGE ON SCHEMA public TO reader; GRANT SELECT ON parent TO reader; SET ROLE reader;",
    );
    assert.deepEqual(
      (await adapter.introspectObject("public", "parent")).relations,
      [],
    );
    await db.exec(
      "RESET ROLE; ALTER TABLE child ADD UNIQUE (tenant_id, parent_id);",
    );
    assert.equal(
      (await adapter.introspectObject("public", "child")).relations[0]
        .relationType,
      "ONE_TO_ONE",
    );
    await db.exec("ALTER TABLE child DROP CONSTRAINT child_tenant_id_parent_id_key; CREATE UNIQUE INDEX child_parent_unique ON child(tenant_id, parent_id);");
    assert.equal((await adapter.introspectObject("public", "child")).relations[0].relationType, "ONE_TO_ONE");
    await db.exec("DROP INDEX child_parent_unique; CREATE UNIQUE INDEX child_partial ON child(tenant_id, parent_id) WHERE parent_id > 0;");
    assert.equal((await adapter.introspectObject("public", "child")).relations[0].relationType, "MANY_TO_ONE");
  } finally {
    await db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
