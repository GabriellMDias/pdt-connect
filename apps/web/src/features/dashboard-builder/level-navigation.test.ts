import assert from "node:assert/strict";
import { test } from "node:test";
import { levelArgumentSample, levelArgumentsFromRow } from "./level-navigation";

test("maps only declared Level Arguments from the selected row", () => {
  assert.deepEqual(
    levelArgumentsFromRow(
      [
        { name: "id_loja", type: "integer", required: true },
        { name: "referencia", type: "text", required: false },
      ],
      { id_loja: 3, referencia: "A", valor: 150 },
    ),
    { ok: true, values: { id_loja: 3, referencia: "A" } },
  );
});

test("blocks navigation when a required row value is absent", () => {
  assert.deepEqual(
    levelArgumentsFromRow(
      [{ name: "id_loja", type: "integer", required: true }],
      { valor: 150 },
    ),
    { ok: false, missing: ["id_loja"], invalid: [] },
  );
});

test("maps a selected row Field to a differently named destination argument", () => {
  assert.deepEqual(
    levelArgumentsFromRow(
      [{ name: "id_loja", type: "integer", required: true }],
      { loja_codigo: 3, id_loja: 99 },
      [
        {
          argumentName: "id_loja",
          value: { source: "ROW_FIELD", fieldName: "loja_codigo" },
        },
      ],
    ),
    { ok: true, values: { id_loja: 3 } },
  );
  assert.deepEqual(
    levelArgumentsFromRow(
      [{ name: "id_loja", type: "integer", required: true }],
      { loja_codigo: "not-an-integer" },
      [
        {
          argumentName: "id_loja",
          value: { source: "ROW_FIELD", fieldName: "loja_codigo" },
        },
      ],
    ),
    { ok: false, missing: [], invalid: ["id_loja"] },
  );
});

test("provides typed values for Designer query samples", () => {
  assert.equal(levelArgumentSample("integer"), 1);
  assert.equal(levelArgumentSample("boolean"), true);
  assert.equal(levelArgumentSample("date"), "2026-01-01");
  assert.match(String(levelArgumentSample("uuid")), /^[0-9a-f-]{36}$/);
});
