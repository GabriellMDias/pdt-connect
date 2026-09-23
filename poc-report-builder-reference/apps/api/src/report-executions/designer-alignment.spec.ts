import { describe, expect, it } from "vitest";
import {
  alignReportComponents,
  type ReportBandDefinition,
  type ReportComponentDefinition,
  type ReportPageConfig
} from "@poc-report-builder/shared";

const pageConfig: ReportPageConfig = {
  size: "CUSTOM",
  orientation: "portrait",
  widthPx: 500,
  heightPx: 700,
  unit: "px",
  marginTop: 0,
  marginRight: 0,
  marginBottom: 0,
  marginLeft: 0,
  gridSize: 8
};

function component(id: string, x: number, y: number, width: number, height: number, locked = false): ReportComponentDefinition {
  return {
    id,
    type: "staticText",
    x,
    y,
    width,
    height,
    locked,
    visible: true,
    style: {},
    props: {}
  };
}

function layout(components: ReportComponentDefinition[], extraBands: ReportBandDefinition[] = []) {
  return {
    pageConfig,
    bands: [
      {
        id: "detail",
        type: "detail" as const,
        height: 200,
        enabled: true,
        components
      },
      ...extraBands
    ]
  };
}

const selection = ["a", "b", "c"].map((componentId) => ({ bandId: "detail", componentId }));

describe("designer alignment", () => {
  it("aligns multiple components to the left", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20), component("b", 100, 80, 40, 30), component("c", 200, 40, 60, 40)]),
      selection,
      "left"
    );

    expect(result.layout.bands[0].components.map((item) => item.x)).toEqual([10, 10, 10]);
  });

  it("aligns multiple components to the right", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20), component("b", 100, 80, 40, 30), component("c", 200, 40, 60, 40)]),
      selection,
      "right"
    );

    expect(result.layout.bands[0].components.map((item) => item.x)).toEqual([210, 220, 200]);
  });

  it("centers one component horizontally inside its Band", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20)]),
      [{ bandId: "detail", componentId: "a" }],
      "centerH"
    );

    expect(result.layout.bands[0].components[0].x).toBe(225);
  });

  it("aligns one component to the bottom inside its Band", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20)]),
      [{ bandId: "detail", componentId: "a" }],
      "bottom"
    );

    expect(result.layout.bands[0].components[0].y).toBe(180);
  });

  it("distributes components horizontally", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20), component("b", 100, 80, 40, 30), component("c", 200, 40, 60, 40)]),
      selection,
      "distributeH"
    );

    expect(result.layout.bands[0].components.map((item) => item.x)).toEqual([10, 110, 200]);
  });

  it("distributes components vertically", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 10, 50, 10), component("b", 100, 100, 40, 20), component("c", 200, 180, 60, 10)]),
      selection,
      "distributeV"
    );

    expect(result.layout.bands[0].components.map((item) => item.y)).toEqual([10, 90, 180]);
  });

  it("ignores locked components", () => {
    const result = alignReportComponents(
      layout([component("a", 10, 20, 50, 20), component("b", 100, 80, 40, 30, true), component("c", 200, 40, 60, 40)]),
      selection,
      "left"
    );

    expect(result.skippedLockedCount).toBe(1);
    expect(result.layout.bands[0].components.map((item) => item.x)).toEqual([10, 100, 10]);
  });

  it("blocks alignment across different Bands", () => {
    const base = layout(
      [component("a", 10, 20, 50, 20)],
      [
        {
          id: "summary",
          type: "summary",
          height: 120,
          enabled: true,
          components: [component("d", 90, 10, 40, 20)]
        }
      ]
    );

    const result = alignReportComponents(
      base,
      [
        { bandId: "detail", componentId: "a" },
        { bandId: "summary", componentId: "d" }
      ],
      "left"
    );

    expect(result.blockedReason).toBe("differentBands");
    expect(result.layout).toBe(base);
  });
});
