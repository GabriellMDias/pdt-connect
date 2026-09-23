import assert from "node:assert/strict";
import test from "node:test";
import {
  metadataValueText,
  normalizeMetadata,
  parseMetadataOptions,
  parseMetadataValue,
} from "./metadata-values.ts";

const context = {
  fields: [{ name: "total", label: "Total", type: "DECIMAL", visible: true }],
  groups: [],
};

test("SQL parameter source is opt-in and clears incompatible dictionary/static configuration", () => {
  const form = {
    name: "center",
    type: "multiSelect",
    source: "SQL",
    sqlOptions: {
      dataSource: "VRMASTER",
      sqlText: " SELECT id AS VALUE, name AS LABEL FROM centers ",
    },
    optionsJson: "[]",
    options: [{ value: 1, label: "One" }],
    dictionaryEntityId: 3,
    valueFieldId: 4,
    displayFieldId: 5,
  };
  assert.throws(() => normalizeMetadata("parameter", form, context));
  const result = normalizeMetadata("parameter", form, {
    ...context,
    allowSqlSource: true,
  });
  assert.deepEqual(result.sqlOptions, {
    dataSource: "VRMASTER",
    sqlText: "SELECT id AS VALUE, name AS LABEL FROM centers",
  });
  assert.equal(result.options, undefined);
  assert.equal(result.dictionaryEntityId, undefined);
  const scoped = normalizeMetadata("parameter", { ...form, sqlOptions: {...form.sqlOptions, valueSemantic: "STORE_ID"} }, {...context, allowSqlSource: true});
  assert.equal((scoped.sqlOptions as {valueSemantic: string}).valueSemantic, "STORE_ID");
  assert.throws(() =>
    normalizeMetadata(
      "parameter",
      { ...form, type: "text" },
      { ...context, allowSqlSource: true },
    ),
  );
  assert.equal(
    normalizeMetadata("parameter", { ...form, source: "MANUAL" }, context)
      .sqlOptions,
    undefined,
  );
});

test("keeps false and zero typed when metadata is saved", () => {
  assert.equal(parseMetadataValue("boolean", "false", "Teste"), false);
  assert.equal(parseMetadataValue("boolean", false, "Teste"), false);
  assert.equal(parseMetadataValue("integer", "0", "Teste"), 0);
  assert.equal(parseMetadataValue("decimal", "1,25", "Teste"), 1.25);
  assert.equal(parseMetadataValue("integer", "", "Teste"), undefined);
  assert.throws(() => parseMetadataValue("integer", "1.2", "Teste"));
  assert.throws(() => parseMetadataValue("integer", true, "Teste"));
});

test("preserves comma-bearing and mixed primitive values in multiple selection", () => {
  const values = ["A,B", 7, false, "01"];
  assert.equal(metadataValueText(values), '["A,B",7,false,"01"]');
  assert.deepEqual(
    parseMetadataValue("multiSelect", metadataValueText(values), "Teste"),
    values,
  );
  assert.deepEqual(parseMetadataValue("multiSelect", values, "Teste"), values);
  assert.throws(() => parseMetadataValue("multiSelect", "A,B", "Teste"));
  assert.throws(() =>
    parseMetadataValue("multiSelect", '[{"value":1}]', "Teste"),
  );
});

test("validates both range endpoints and real calendar dates", () => {
  assert.equal(
    parseMetadataValue("dateRange", { start: "", end: "" }, "Teste"),
    undefined,
  );
  assert.deepEqual(
    parseMetadataValue(
      "dateRange",
      { start: "2026-09-01", end: "2026-09-30" },
      "Teste",
    ),
    { start: "2026-09-01", end: "2026-09-30" },
  );
  for (const range of [
    { start: "2026-09-01", end: "" },
    { start: "2026-09-30", end: "2026-09-01" },
    { start: "2026-02-30", end: "2026-03-01" },
  ])
    assert.throws(() => parseMetadataValue("dateRange", range, "Teste"));
  assert.throws(() => parseMetadataValue("date", "2026-02-29", "Teste"));
});

test("validates static option identities and scalar values", () => {
  assert.deepEqual(parseMetadataOptions('[{"value":false,"label":"Não"}]'), [
    { value: false, label: "Não" },
  ]);
  assert.throws(() =>
    parseMetadataOptions('[{"value":{},"label":"Inválido"}]'),
  );
  assert.throws(() => parseMetadataOptions('[{"value":1,"label":""}]'));
  assert.throws(() =>
    parseMetadataOptions('[{"value":1,"label":"A"},{"value":"1","label":"B"}]'),
  );
});

test("normalizes selection values using the types of configured options", () => {
  const result = normalizeMetadata(
    "parameter",
    {
      name: "stores",
      type: "multiSelect",
      source: "STATIC",
      defaultValue: '["1", false]',
      sampleValue: [1],
      optionsJson: '[{"value":1,"label":"Um"},{"value":false,"label":"Não"}]',
      dictionaryEntityId: 10,
      valueFieldId: 11,
      displayFieldId: 12,
    },
    context,
  );
  assert.deepEqual(result.defaultValue, [1, false]);
  assert.deepEqual(result.sampleValue, [1]);
  assert.equal(result.dictionaryEntityId, undefined);
  assert.equal(result.optionsJson, undefined);
});

test("rejects default values outside the configured options", () => {
  assert.throws(
    () =>
      normalizeMetadata(
        "parameter",
        {
          name: "choice",
          type: "select",
          source: "STATIC",
          defaultValue: "unknown",
          optionsJson: '[{"value":"known","label":"Conhecido"}]',
        },
        context,
      ),
    /cadastrados/,
  );
});

test("validates identifier syntax and reserved names without rejecting the edited name", () => {
  for (const name of ["", "1name", "with space", "with-dash"])
    assert.throws(
      () => normalizeMetadata("parameter", { name }, context),
      /nome/,
    );
  assert.throws(
    () =>
      normalizeMetadata(
        "parameter",
        { name: "taken" },
        { ...context, reservedNames: ["taken"] },
      ),
    /Já existe/,
  );
  assert.equal(
    normalizeMetadata(
      "parameter",
      { name: "taken", type: "text" },
      { ...context, reservedNames: ["taken"], originalName: "taken" },
    ).name,
    "taken",
  );
});

test("requires valid fields for groups and calculations, allowing Count of all records", () => {
  assert.throws(
    () =>
      normalizeMetadata(
        "group",
        { name: "Group", fieldName: "missing" },
        context,
      ),
    /campo válido/,
  );
  assert.throws(
    () =>
      normalizeMetadata(
        "variable",
        { name: "Sum", calculation: "sum" },
        context,
      ),
    /campo válido/,
  );
  assert.throws(
    () =>
      normalizeMetadata(
        "variable",
        { name: "Count", calculation: "count", fieldName: "missing" },
        context,
      ),
    /campo válido/,
  );
  assert.equal(
    normalizeMetadata(
      "variable",
      { name: "Count", calculation: "count", resetType: "report" },
      context,
    ).name,
    "Count",
  );
  assert.throws(
    () =>
      normalizeMetadata(
        "variable",
        { name: "Count", calculation: "count", resetType: "group" },
        context,
      ),
    /grupo ativo/,
  );
});

test("requires dictionary fields from the currently selected available entity", () => {
  const form = {
    name: "store",
    type: "select",
    source: "DATA_DICTIONARY",
    dictionaryEntityId: 10,
    valueFieldId: "11",
    displayFieldId: "12",
  };
  const entity = {
    id: 10,
    active: true,
    fields: [
      { id: 11, visible: true },
      { id: 12, visible: true },
    ],
  };
  const result = normalizeMetadata("parameter", form, { ...context, entity });
  assert.equal(result.valueFieldId, 11);
  assert.equal(result.displayFieldId, 12);
  assert.throws(
    () =>
      normalizeMetadata("parameter", form, {
        ...context,
        entity: { ...entity, id: 20 },
      }),
    /entidade disponível/,
  );
  assert.throws(
    () =>
      normalizeMetadata("parameter", form, {
        ...context,
        entity: { ...entity, active: false },
      }),
    /entidade disponível/,
  );
  assert.throws(
    () =>
      normalizeMetadata("parameter", form, {
        ...context,
        entity: {
          ...entity,
          fields: [
            { id: 11, visible: true, sensitive: true },
            { id: 12, visible: true },
          ],
        },
      }),
    /campo de valor/,
  );
  assert.throws(
    () =>
      normalizeMetadata(
        "parameter",
        { ...form, displayFieldId: 99 },
        { ...context, entity },
      ),
    /campo de exibição/,
  );
});
