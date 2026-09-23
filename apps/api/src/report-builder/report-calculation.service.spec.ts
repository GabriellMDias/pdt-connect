import { ReportCalculationService } from "./report-calculation.service";

const band = (id: string, type: string) => ({
  id,
  type,
  height: 20,
  components: [],
});

describe("ReportCalculationService", () => {
  const service = new ReportCalculationService();

  it("keeps distinct natural-sort keys in separate groups and aggregates", () => {
    const result = service.calculate(
      ["a", "A", "á", "01", "1", "a", "01"].map((key) => ({ key })),
      [
        {
          name: "count",
          calculation: "count",
          resetType: "group",
          resetGroupName: "Key",
        },
      ],
      [
        {
          id: "key",
          name: "Key",
          fieldName: "key",
          sortDirection: "asc",
          headerBand: band("kh", "groupHeader:key"),
          footerBand: band("kf", "groupFooter:key"),
        },
      ],
      band("detail", "detail"),
    );
    const headers = result.blocks.filter(
      (block) => block.band.type === "groupHeader:key",
    );
    expect(headers).toHaveLength(5);
    expect(
      Object.fromEntries(
        headers.map((block) => [block.row!.key, block.variables.count]),
      ),
    ).toEqual({ a: 2, A: 1, á: 1, "01": 2, "1": 1 });
  });

  it("sorts multiple groups, emits headers/footers and resets variables per group", () => {
    const result = service.calculate(
      [
        { region: "Sul", store: "B", value: 5 },
        { region: "Norte", store: "A", value: 10 },
        { region: "Sul", store: "B", value: 15 },
      ],
      [
        {
          id: "total",
          name: "total",
          calculation: "sum",
          fieldName: "value",
          resetType: "report",
        },
        {
          id: "count-store",
          name: "countStore",
          calculation: "count",
          resetType: "group",
          resetGroupName: "Store",
        },
      ],
      [
        {
          id: "region",
          name: "Region",
          fieldName: "region",
          sortDirection: "asc",
          enabled: true,
          headerBand: band("rh", "groupHeader:region"),
          footerBand: band("rf", "groupFooter:region"),
        },
        {
          id: "store",
          name: "Store",
          fieldName: "store",
          sortDirection: "asc",
          enabled: true,
          headerBand: band("sh", "groupHeader:store"),
          footerBand: band("sf", "groupFooter:store"),
        },
      ],
      band("detail", "detail"),
    );

    expect(result.rows.map((row) => row.region)).toEqual([
      "Norte",
      "Sul",
      "Sul",
    ]);
    expect(result.reportVariables.total).toBe(30);
    expect(
      result.blocks.filter((block) => block.band.type === "detail"),
    ).toHaveLength(3);
    const storeHeaders = result.blocks.filter((block) =>
      block.band.type.startsWith("groupHeader:store"),
    );
    expect(storeHeaders).toHaveLength(2);
    expect(storeHeaders.map((block) => block.variables.countStore)).toEqual([
      1, 2,
    ]);
  });

  it("calculates avg, min and max", () => {
    const result = service.calculate(
      [{ value: 2 }, { value: 8 }],
      [
        {
          id: "avg",
          name: "avg",
          calculation: "avg",
          fieldName: "value",
          resetType: "report",
        },
        {
          id: "min",
          name: "min",
          calculation: "min",
          fieldName: "value",
          resetType: "report",
        },
        {
          id: "max",
          name: "max",
          calculation: "max",
          fieldName: "value",
          resetType: "report",
        },
      ],
      [],
      band("detail", "detail"),
    );
    expect(result.reportVariables).toEqual({ avg: 5, min: 2, max: 8 });
  });
});
