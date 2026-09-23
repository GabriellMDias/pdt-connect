import { BadRequestException } from "@nestjs/common";
import {
  dashboardComponentEvents,
  validateDashboardComponentEvents,
} from "./dashboard-component-events";

const levels = [
  { key: "main", sortOrder: 0, arguments: [] },
  {
    key: "detail",
    sortOrder: 1,
    arguments: [{ name: "id_loja", type: "integer" as const, required: true }],
  },
  { key: "other", sortOrder: 2, arguments: [] },
];
const event = {
  eventType: "DOUBLE_CLICK_ROW",
  action: {
    type: "OPEN_DASHBOARD_LEVEL",
    targetLevelKey: "detail",
    argumentMappings: [
      {
        argumentName: "id_loja",
        value: { source: "ROW_FIELD", fieldName: "loja_codigo" },
      },
    ],
  },
};
const fields = [{ name: "loja_codigo", type: "INTEGER", pgTypeId: 23 }];

describe("Dashboard TABLE events", () => {
  it("accepts an explicit typed mapping and preserves legacy/disabled states", () => {
    expect(
      validateDashboardComponentEvents(
        [event],
        "TABLE",
        fields,
        levels[0],
        levels,
      ),
    ).toEqual([event]);
    expect(dashboardComponentEvents(null)).toBeNull();
    expect(dashboardComponentEvents([])).toEqual([]);
  });

  it("rejects missing required mappings, missing Fields and incompatible types", () => {
    const validate = (candidate: unknown, metadata = fields) =>
      validateDashboardComponentEvents(
        candidate,
        "TABLE",
        metadata,
        levels[0],
        levels,
      );
    expect(() =>
      validate([
        { ...event, action: { ...event.action, argumentMappings: [] } },
      ]),
    ).toThrow("Mapeie os argumentos obrigatórios");
    expect(() => validate([event], [])).toThrow("não existe na tabela");
    expect(() =>
      validate([event], [{ name: "loja_codigo", type: "TEXT", pgTypeId: 25 }]),
    ).toThrow("incompatível");
  });

  it("rejects unsupported action, nonexistent or backward destination and duplicate mappings", () => {
    expect(() =>
      dashboardComponentEvents([
        { ...event, action: { ...event.action, type: "OPEN_URL" } },
      ]),
    ).toThrow(BadRequestException);
    expect(() =>
      validateDashboardComponentEvents(
        [{ ...event, action: { ...event.action, targetLevelKey: "missing" } }],
        "TABLE",
        fields,
        levels[0],
        levels,
      ),
    ).toThrow("nível posterior");
    expect(() =>
      validateDashboardComponentEvents(
        [{ ...event, action: { ...event.action, targetLevelKey: "main" } }],
        "TABLE",
        fields,
        levels[0],
        levels,
      ),
    ).toThrow("nível posterior");
    expect(() =>
      dashboardComponentEvents([
        {
          ...event,
          action: {
            ...event.action,
            argumentMappings: [
              event.action.argumentMappings[0],
              event.action.argumentMappings[0],
            ],
          },
        },
      ]),
    ).toThrow("Mapeamento de argumento inválido");
  });
});
