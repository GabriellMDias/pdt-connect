import type { PoolClient } from "pg";
import { BalancoService } from "src/adm/balanco/balanco.service";
import { ConsumoService } from "src/adm/consumo/consumo.service";
import { ProducaoService } from "src/adm/producao/producao.service";
import { RupturaService } from "src/adm/ruptura/ruptura.service";
import { TrocaService } from "src/adm/troca/troca.service";
import type { MobileSyncProcessorContext } from "../mobile-sync.types";
import { BalanceItemRecordedProcessor } from "./balance-item-recorded.processor";
import { ConsumptionItemRecordedProcessor } from "./consumption-item-recorded.processor";
import { ExchangeItemRecordedProcessor } from "./exchange-item-recorded.processor";
import { ProductionItemRecordedProcessor } from "./production-item-recorded.processor";
import { RuptureItemReportedProcessor } from "./rupture-item-reported.processor";

const client = { query: jest.fn() } as unknown as PoolClient;
const user = {
  id: 10,
  email: "user@test.com",
  permissions: [],
  codigoUsuarioVrMaster: 501,
};

function context(
  eventType: string,
  payload: Record<string, unknown>,
): MobileSyncProcessorContext {
  return {
    event: {
      eventId: "6d35fc53-c87e-4766-b3f6-70d43f112f8c",
      eventType,
      storeId: 1,
      schemaVersion: 1,
      payload,
    },
    user,
    client,
    receiptId: "receipt-1",
    receivedAt: "2026-08-03T03:00:00.000Z",
  };
}

describe("processors mobile usam o PoolClient do receipt", () => {
  it("Balanço encaminha o mesmo client até BalancoService", async () => {
    const registerMobileEntry = jest.fn().mockResolvedValue({
      signedQuantity: 2,
      description: "Produto",
    });
    const processor = new BalanceItemRecordedProcessor({
      registerMobileEntry,
    } as unknown as BalancoService);
    const current = context("balance.item.recorded", {
      balanceId: 77,
      productId: 191,
      quantityInput: 2,
      packageCount: 1,
      totalQuantity: 2,
      signedQuantity: 2,
    });

    await processor.process(current);

    expect(registerMobileEntry).toHaveBeenCalledTimes(1);
    expect(registerMobileEntry.mock.calls[0][1]).toBe(client);
  });

  it("Ruptura encaminha o mesmo client até RupturaService", async () => {
    const registerCollectorItem = jest.fn().mockResolvedValue({
      productId: 191,
      description: "Produto",
    });
    const processor = new RuptureItemReportedProcessor({
      registerCollectorItem,
    } as unknown as RupturaService);

    await processor.process(
      context("rupture.item.reported", {
        shelfCode: "A-01",
        productId: 191,
      }),
    );

    expect(registerCollectorItem.mock.calls[0][1]).toBe(client);
  });

  it("Troca encaminha o mesmo client até TrocaService", async () => {
    const registerMobileEntry = jest.fn().mockResolvedValue({
      signedQuantity: 2,
      description: "Produto",
    });
    const processor = new ExchangeItemRecordedProcessor({
      registerMobileEntry,
    } as unknown as TrocaService);

    await processor.process(
      context("exchange.item.recorded", {
        reasonId: 3,
        productId: 191,
        quantityInput: 2,
        packageCount: 1,
        totalQuantity: 2,
        signedQuantity: 2,
      }),
    );

    expect(registerMobileEntry.mock.calls[0][1]).toBe(client);
  });

  it("Consumo encaminha o mesmo client até ConsumoService", async () => {
    const registerMobileEntry = jest.fn().mockResolvedValue({
      signedQuantity: -2,
      description: "Produto",
    });
    const processor = new ConsumptionItemRecordedProcessor({
      registerMobileEntry,
    } as unknown as ConsumoService);

    await processor.process(
      context("consumption.item.recorded", {
        reasonId: 3,
        productId: 191,
        quantityInput: 2,
        packageCount: 1,
        totalQuantity: 2,
        signedQuantity: -2,
      }),
    );

    expect(registerMobileEntry.mock.calls[0][1]).toBe(client);
  });

  it("Produção encaminha o mesmo client até ProducaoService", async () => {
    const registerMobileEntry = jest.fn().mockResolvedValue({
      quantityInput: 2,
      description: "Produto",
    });
    const processor = new ProductionItemRecordedProcessor({
      registerMobileEntry,
    } as unknown as ProducaoService);

    await processor.process(
      context("production.item.recorded", {
        recipeId: 5,
        productId: 191,
        quantityInput: 2,
      }),
    );

    expect(registerMobileEntry.mock.calls[0][1]).toBe(client);
  });
});
