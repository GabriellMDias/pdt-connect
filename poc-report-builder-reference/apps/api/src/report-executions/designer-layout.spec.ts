import { describe, expect, it } from "vitest";
import {
  REPORT_POSITION_BOTTOM,
  REPORT_STRETCH_BAND_HEIGHT,
  resizeReportBand,
  type ReportBandDefinition,
  type ReportComponentDefinition
} from "@poc-report-builder/shared";

function component(props: Record<string, unknown> = {}): ReportComponentDefinition {
  return {
    id: "component",
    type: "staticText",
    x: 10,
    y: 40,
    width: 100,
    height: 30,
    zIndex: 1,
    locked: false,
    visible: true,
    style: {},
    props
  };
}

function band(item: ReportComponentDefinition): ReportBandDefinition {
  return {
    id: "detail",
    type: "detail",
    height: 100,
    components: [item]
  };
}

describe("resizeReportBand", () => {
  it("keeps a top-relative component at its absolute position", () => {
    const resized = resizeReportBand(band(component()), 140);

    expect(resized.components[0]).toMatchObject({ y: 40, height: 30 });
  });

  it("keeps the bottom distance for Fix Relative to Bottom", () => {
    const resized = resizeReportBand(band(component({ positionType: REPORT_POSITION_BOTTOM })), 140);

    expect(resized.components[0]).toMatchObject({ y: 80, height: 30 });
  });

  it("stretches the component with Relative to Band Height", () => {
    const resized = resizeReportBand(band(component({ stretchType: REPORT_STRETCH_BAND_HEIGHT })), 140);

    expect(resized.components[0]).toMatchObject({ y: 40, height: 70 });
  });

  it("preserves non-negative geometry when shrinking a Band", () => {
    const resized = resizeReportBand(band(component({ positionType: REPORT_POSITION_BOTTOM })), 16, 8);

    expect(resized.height).toBe(16);
    expect(resized.components[0].y).toBe(0);
  });
});
