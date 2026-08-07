import assert from "node:assert/strict";
import test from "node:test";
import { isNotaFiscalEntradaRetransmittable } from "./transmission";

test("habilita transmissão para NF Entrada pendente com itens", () => {
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "pending",
      pendingItemCount: 1,
    }),
    true,
  );
});

test("erro mantém a NF Entrada pendente de retry", () => {
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "error_temporary",
      pendingItemCount: 0,
    }),
    true,
  );
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "error_permanent",
      pendingItemCount: 0,
    }),
    true,
  );
});

test("não transmite NF sem itens, em envio ou já transmitida", () => {
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "pending",
      pendingItemCount: 0,
    }),
    false,
  );
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "sending",
      pendingItemCount: 1,
    }),
    false,
  );
  assert.equal(
    isNotaFiscalEntradaRetransmittable({
      syncStatus: "sent",
      pendingItemCount: 0,
    }),
    false,
  );
});
