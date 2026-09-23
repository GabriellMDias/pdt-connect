import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultOpenLevelEvent,
  doubleClickTransition,
  eventValidationErrors,
} from "./dashboard-events";
import type { Component, Level } from "./api";

const main: Level = {
  key: "main",
  name: "Principal",
  sortOrder: 0,
  arguments: [],
  components: [],
};
const detail: Level = {
  key: "detail",
  name: "Detalhe",
  sortOrder: 1,
  arguments: [{ name: "id_loja", type: "integer", required: true }],
  components: [],
};
const component: Component = {
  key: "sales",
  title: "Sales",
  type: "TABLE",
  sortOrder: 0,
  x: 0,
  y: 0,
  width: 12,
  height: 300,
  sqlText: "",
  text: "",
  fields: [
    { name: "loja_codigo", label: "Loja", type: "INTEGER", visible: true },
  ],
};

test("explicit event selects destination and requires compatible mapped Fields", () => {
  const event = defaultOpenLevelEvent(detail, component.fields);
  assert.equal(event.action.argumentMappings.length, 0);
  assert.deepEqual(
    eventValidationErrors(event, component, main, [main, detail]),
    ["Mapeie o argumento obrigatório id_loja."],
  );
  event.action.argumentMappings = [
    {
      argumentName: "id_loja",
      value: { source: "ROW_FIELD", fieldName: "loja_codigo" },
    },
  ];
  assert.deepEqual(
    eventValidationErrors(event, component, main, [main, detail]),
    [],
  );
  assert.deepEqual(
    doubleClickTransition({ ...component, events: [event] }, main, [
      main,
      detail,
    ]),
    { target: detail, event },
  );
  assert.deepEqual(
    eventValidationErrors(event, { ...component, fields: [] }, main, [
      main,
      detail,
    ]),
    ["Field loja_codigo não existe na tabela."],
  );
  assert.deepEqual(
    eventValidationErrors(
      event,
      {
        ...component,
        fields: [
          { name: "loja_codigo", label: "Loja", type: "TEXT", visible: true },
        ],
      },
      main,
      [main, detail],
    ),
    ["Field loja_codigo é incompatível com id_loja (integer)."],
  );
});

test("legacy action remains implicit, while explicit empty events disable it", () => {
  assert.deepEqual(doubleClickTransition(component, main, [main, detail]), {
    target: detail,
    event: null,
  });
  assert.equal(
    doubleClickTransition({ ...component, events: [] }, main, [main, detail]),
    null,
  );
});
