import assert from "node:assert/strict";
import { test } from "node:test";
import {
  componentParameterValues,
  defaultDashboardParameterValue,
  parameterValuesKey,
} from "./parameter-values";

test("each Dashboard component receives only the Parameters it declares", () => {
  const all = {
    store: 1,
    period: { start: "2026-09-01", end: "2026-09-30" },
    unused: "value",
  };
  assert.deepEqual(componentParameterValues(all, ["store"]), { store: 1 });
  assert.deepEqual(componentParameterValues(all, ["period"]), {
    period: { start: "2026-09-01", end: "2026-09-30" },
  });
  assert.deepEqual(componentParameterValues(all, []), {});
});

test("unrelated Parameter changes preserve a component dataset key", () => {
  const before = componentParameterValues({ store: 1, category: "A" }, [
    "store",
  ]);
  const after = componentParameterValues({ store: 1, category: "B" }, [
    "store",
  ]);
  assert.equal(parameterValuesKey(before), parameterValuesKey(after));
  assert.notEqual(
    parameterValuesKey(before),
    parameterValuesKey(
      componentParameterValues({ store: 2, category: "B" }, ["store"]),
    ),
  );
});

test("date range gets a structured empty default", () => {
  assert.deepEqual(
    defaultDashboardParameterValue({
      id: "period",
      name: "period",
      label: "Período",
      type: "dateRange",
      required: false,
    }),
    { start: "", end: "" },
  );
});
