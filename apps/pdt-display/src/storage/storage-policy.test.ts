import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateStorageCapacity,
  evaluateStorageAllocation,
} from "./storage-policy.ts";

const base = {
  totalBytes: 1_000,
  availableBytes: 700,
  appStorageBytes: 100,
  temporaryBytes: 0,
};

describe("storage allocation policy", () => {
  it("permite uma alocação quando há espaço suficiente", () => {
    const result = evaluateStorageAllocation(base, 100);

    assert.equal(result.allowed, true);
    assert.equal(result.reason, null);
    assert.equal(result.capacity?.minimumReserveBytes, 150);
    assert.equal(result.safetyMarginBytes, 5);
  });

  it("permite uma alocação exatamente no limite seguro", () => {
    const result = evaluateStorageAllocation(
      { ...base, availableBytes: 570 },
      400,
    );

    assert.equal(result.capacity?.usableBytes, 420);
    assert.equal(result.requiredWithSafetyMarginBytes, 420);
    assert.equal(result.allowed, true);
  });

  it("bloqueia qualquer alocação quando o livre está abaixo da reserva", () => {
    const result = evaluateStorageAllocation(
      { ...base, availableBytes: 149 },
      1,
    );

    assert.equal(result.capacity?.usableBytes, 0);
    assert.equal(result.allowed, false);
    assert.equal(result.reason, "INSUFFICIENT_SPACE");
  });

  it("bloqueia um download maior que o espaço utilizável", () => {
    const result = evaluateStorageAllocation(
      { ...base, availableBytes: 600 },
      500,
    );

    assert.equal(result.capacity?.usableBytes, 450);
    assert.equal(result.requiredWithSafetyMarginBytes, 525);
    assert.equal(result.allowed, false);
  });

  it("considera temporários na leitura real sem descontá-los duas vezes", () => {
    const beforeTemporary = calculateStorageCapacity({
      ...base,
      availableBytes: 570,
    });
    const withTemporary = calculateStorageCapacity({
      ...base,
      availableBytes: 470,
      appStorageBytes: 200,
      temporaryBytes: 100,
    });

    assert.equal(beforeTemporary?.usableBytes, 420);
    assert.equal(withTemporary?.usableBytes, 320);
    assert.equal(withTemporary?.temporaryBytes, 100);
    assert.equal(
      evaluateStorageAllocation(
        {
          ...base,
          availableBytes: 470,
          appStorageBytes: 200,
          temporaryBytes: 100,
        },
        304,
      ).allowed,
      true,
    );
    assert.equal(
      evaluateStorageAllocation(
        {
          ...base,
          availableBytes: 470,
          appStorageBytes: 200,
          temporaryBytes: 100,
        },
        305,
      ).allowed,
      false,
    );
  });

  it("rejeita métricas indisponíveis, incoerentes e bytes inválidos", () => {
    assert.equal(
      evaluateStorageAllocation({ ...base, totalBytes: null }, 100).reason,
      "STORAGE_UNAVAILABLE",
    );
    assert.equal(
      evaluateStorageAllocation(
        { ...base, temporaryBytes: 101 },
        100,
      ).reason,
      "STORAGE_UNAVAILABLE",
    );
    assert.equal(
      evaluateStorageAllocation(base, Number.NaN).reason,
      "INVALID_BYTES_REQUIRED",
    );
    assert.equal(
      evaluateStorageAllocation(base, -1).reason,
      "INVALID_BYTES_REQUIRED",
    );
    assert.equal(
      evaluateStorageAllocation(base, 1.5).reason,
      "INVALID_BYTES_REQUIRED",
    );
  });
});

