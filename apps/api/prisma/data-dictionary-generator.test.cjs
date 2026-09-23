const { test } = require("node:test");
const assert = require("node:assert/strict");
const { annotations, createManifest } = require("./data-dictionary-generator.cjs");

const scalar = (name, extra = {}) => ({ name, kind: "scalar", type: "Int", isList: false, ...extra });
const relation = (from, extra = {}) => ({ name: "parent", kind: "object", type: "Parent", relationFromFields: from, relationToFields: ["id"], ...extra });
const manifest = (model) => createManifest({ datamodel: { models: [model] } });

test("reads annotations while retaining ordinary documentation independently", () => {
  assert.deepEqual(annotations("Ordinary prose\r\n@dictionary.label Lojas\r\n@dictionary.description Cadastro de lojas\r\n@dictionary.sensitive false", "Store"), {
    label: "Lojas", description: "Cadastro de lojas", sensitive: false,
  });
  assert.deepEqual(annotations(undefined, "Store"), {});
});

test("rejects unknown, empty, duplicate and malformed annotation values", () => {
  for (const text of [
    "@dictionary.unknown value", "@dictionary.label", "@dictionary.label   ",
    "@dictionary.sensitive yes", "@dictionary.sensitive False",
    "@dictionary.label First\n@dictionary.label Second",
    `@dictionary.label ${"x".repeat(201)}`,
    `@dictionary.description ${"x".repeat(2001)}`,
  ]) assert.throws(() => annotations(text, "Store"), /Store/);
});

test("preserves logical names separately from physical schema, table and column mappings", () => {
  const result = manifest({ name: "Store", dbName: "branches", schema: "erp", documentation: "@dictionary.label Lojas", fields: [
    scalar("id", { dbName: "branch_id", isId: true }),
    scalar("status", { kind: "enum", type: "State" }),
    scalar("tags", { type: "String", isList: true, documentation: "@dictionary.label Marcadores" }),
    relation([], { name: "children", isList: true }),
  ] });
  const model = result.models[0];
  assert.equal(model.name, "Store");
  assert.equal(model.objectName, "branches");
  assert.equal(model.schemaName, "erp");
  assert.equal(model.fields[0].name, "id");
  assert.equal(model.fields[0].columnName, "branch_id");
  assert.equal(model.fields[1].type, "State");
  assert.equal(model.fields[2].isList, true);
  assert.deepEqual(model.fields[2].metadata, { label: "Marcadores" });
  assert.equal(model.fields.length, 3);
  assert.deepEqual(model.relations, []);
  assert.equal(manifest({ name: "Plain", fields: [] }).models[0].schemaName, null);
});

test("preserves composite foreign key pairs atomically and skips implicit many-to-many/backrelations", () => {
  const result = manifest({ name: "Child", fields: [
    scalar("tenantId"), scalar("parentId"),
    relation(["tenantId", "parentId"], { relationName: "CompositeParent", relationToFields: ["tenantId", "id"] }),
    relation([], { name: "tags", isList: true }),
    relation(undefined, { name: "backrelation", isList: true }),
  ] }).models[0];
  assert.deepEqual(result.relations, [{ name: "CompositeParent", targetModel: "Parent", from: ["tenantId", "parentId"], to: ["tenantId", "id"], oneToOne: false }]);
});

test("detects individual and composite uniqueness for relation cardinality", () => {
  for (const extra of [{ uniqueFields: [["parentId"]] }, { primaryKey: { fields: ["parentId"] } }]) {
    assert.equal(manifest({ name: "Child", ...extra, fields: [scalar("parentId"), relation(["parentId"])] }).models[0].relations[0].oneToOne, true);
  }
  for (const extra of [{ isId: true }, { isUnique: true }]) {
    assert.equal(manifest({ name: "Child", fields: [scalar("parentId", extra), relation(["parentId"])] }).models[0].relations[0].oneToOne, true);
  }
  for (const extra of [{ uniqueFields: [["parentId", "tenantId"]] }, { primaryKey: { fields: ["parentId", "tenantId"] } }]) {
    assert.equal(manifest({ name: "Child", ...extra, fields: [scalar("tenantId"), scalar("parentId"), relation(["tenantId", "parentId"], { relationToFields: ["tenantId", "id"] })] }).models[0].relations[0].oneToOne, true);
  }
});

test("manifest fingerprint is deterministic and responds to mapping/annotation changes", () => {
  const model = { name: "Store", fields: [scalar("id")] };
  const first = manifest(model);
  assert.deepEqual(manifest(model), first);
  assert.notEqual(manifest({ ...model, dbName: "branches" }).hash, first.hash);
  assert.notEqual(manifest({ ...model, documentation: "@dictionary.label Lojas" }).hash, first.hash);
});
