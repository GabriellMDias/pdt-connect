import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PushMobileSyncEventsDto } from "./push-mobile-sync-events.dto";

function event(index: number) {
  return {
    eventId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    eventType: "balance.item.recorded",
    schemaVersion: 1,
    payload: { index },
  };
}

describe("PushMobileSyncEventsDto", () => {
  it.each([1, 25])("aceita lote com %i eventos", async (size) => {
    const dto = plainToInstance(PushMobileSyncEventsDto, {
      events: Array.from({ length: size }, (_, index) => event(index)),
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each([26, 50, 100, 1_000])("rejeita lote com %i eventos", async (size) => {
    const dto = plainToInstance(PushMobileSyncEventsDto, {
      events: Array.from({ length: size }, (_, index) => event(index)),
    });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === "events")).toBe(true);
  });

  it.each([
    { label: "array vazio", body: { events: [] } },
    { label: "body sem events", body: {} },
    { label: "events que nao e array", body: { events: "invalid" } },
  ])("rejeita $label", async ({ body }) => {
    const dto = plainToInstance(PushMobileSyncEventsDto, body);
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === "events")).toBe(true);
  });

  it.each([
    { ...event(1), eventId: "" },
    { ...event(1), eventId: "not-a-uuid" },
    { eventType: "balance.item.recorded", schemaVersion: 1, payload: {} },
  ])("rejeita evento sem eventId UUID valido", async (invalidEvent) => {
    const dto = plainToInstance(PushMobileSyncEventsDto, {
      events: [invalidEvent],
    });
    const errors = await validate(dto);
    expect(errors[0]?.children?.[0]?.children?.some(
      (error) => error.property === "eventId",
    )).toBe(true);
  });

  it("rejeita eventId repetido dentro do mesmo request", async () => {
    const repeated = event(1);
    const dto = plainToInstance(PushMobileSyncEventsDto, {
      events: [repeated, { ...repeated, payload: { index: 2 } }],
    });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === "events")).toBe(true);
  });
});
