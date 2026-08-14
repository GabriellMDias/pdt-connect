import { DailyResultLineSourceType } from "@prisma/client";
import { DailyResultConsolidationService } from "./daily-result-consolidation.service";

describe("DailyResultConsolidationService", () => {
  const service = new DailyResultConsolidationService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  const buildLineConfig = (
    lineId: "devolucao" | "recBruta",
    vrDreId: number,
  ) => ({
    lineId,
    label:
      lineId === "devolucao"
        ? "DEVOLUCAO DE VENDAS"
        : "RECEITA BRUTA DE VENDAS",
    active: true,
    sourceType: DailyResultLineSourceType.DIRECT_FIELD,
    sourceConfig: {
      sourceField: lineId,
      distributionStrategy: "PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT",
      vrDreTerms: [{ vrDreId, multiplier: 1 }],
    },
    vrDreId,
  });

  it("consolida devolucao zerada no PDT Connect com o valor do VRMaster", () => {
    const preview = (service as any).buildLinePreview({
      lineId: "devolucao",
      storeId: 1,
      lineConfig: buildLineConfig("devolucao", 45),
      pdtConnectRows: [
        {
          storeId: 1,
          costCenterId: 10,
          data: { devolucao: 0, recBruta: 600 },
        },
        {
          storeId: 1,
          costCenterId: 20,
          data: { devolucao: 0, recBruta: 400 },
        },
      ],
      vrMasterDetails: [
        {
          vrDreId: 45,
          lineDescription: "DEVOLUCAO DE VENDAS",
          sourceStoreId: 1,
          destinationStoreId: 1,
          costCenterId: null,
          debitValue: 100,
          creditValue: 0,
          value: -100,
        },
      ],
    });

    expect(preview.blockedReason).toBeUndefined();
    expect(preview.pdtConnectTotal).toBe(0);
    expect(preview.vrMasterTotal).toBe(-100);
    expect(preview.finalTotal).toBe(-100);
    expect(preview.distributionStrategy).toBe(
      "VRMASTER_COST_CENTER_BASE_WITH_FALLBACK_APPORTIONMENT",
    );
    expect(preview.costCenters).toEqual([
      expect.objectContaining({
        costCenterId: 10,
        currentValue: 0,
        participation: 0.6,
        consolidatedValue: -60,
      }),
      expect.objectContaining({
        costCenterId: 20,
        currentValue: 0,
        participation: 0.4,
        consolidatedValue: -40,
      }),
    ]);
    expect(preview.warnings).toContain(
      "Linha devolucao com total atual zero no PDT Connect; usando os valores do VRMaster como base da consolidacao.",
    );
  });

  it("mantem o bloqueio de total zero para as demais linhas", () => {
    const preview = (service as any).buildLinePreview({
      lineId: "recBruta",
      storeId: 1,
      lineConfig: buildLineConfig("recBruta", 1),
      pdtConnectRows: [
        {
          storeId: 1,
          costCenterId: 10,
          data: { recBruta: 0 },
        },
      ],
      vrMasterDetails: [
        {
          vrDreId: 1,
          lineDescription: "RECEITA BRUTA DE VENDAS",
          sourceStoreId: 1,
          destinationStoreId: 1,
          costCenterId: 10,
          debitValue: 0,
          creditValue: 100,
          value: 100,
        },
      ],
    });

    expect(preview.blockedReason).toBe(
      "Nao e possivel simular recBruta: total atual da linha no PDT Connect e zero.",
    );
  });
});
