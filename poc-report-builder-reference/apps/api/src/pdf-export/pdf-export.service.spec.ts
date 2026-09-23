import { REPORT_PAGE_PRESETS, reportPageDimensions, type ReportPageConfig, type ReportPageSize } from "@poc-report-builder/shared";
import { describe, expect, it } from "vitest";
import { pdfPageOptions, prepareReportHtmlForPdf } from "./pdf-export.service";

const pageConfig = (
  size: ReportPageSize,
  orientation: ReportPageConfig["orientation"],
  widthPx: number,
  heightPx: number
): ReportPageConfig => ({
  size,
  orientation,
  unit: "px",
  widthPx,
  heightPx,
  marginTop: 11,
  marginRight: 12,
  marginBottom: 13,
  marginLeft: 14,
  gridSize: 8
});

describe("PDF page layout", () => {
  it.each(["A3", "A4", "A5", "LETTER", "LEGAL"] as const)(
    "uses the %s preset dimensions in portrait and landscape",
    (size) => {
      for (const orientation of ["portrait", "landscape"] as const) {
        const dimensions = reportPageDimensions(size, orientation);
        const config = pageConfig(size, orientation, dimensions.widthPx, dimensions.heightPx);

        expect(pdfPageOptions(config)).toMatchObject({
          width: `${dimensions.widthPx}px`,
          height: `${dimensions.heightPx}px`,
          margin: { top: "11px", right: "12px", bottom: "13px", left: "14px" }
        });
      }

      expect(REPORT_PAGE_PRESETS[size].widthPx).toBeGreaterThan(0);
    }
  );

  it("preserves custom dimensions and clamps negative PDF margins", () => {
    const config = { ...pageConfig("CUSTOM", "landscape", 930, 510), marginTop: -1, marginLeft: -5 };

    expect(pdfPageOptions(config)).toEqual({
      width: "930px",
      height: "510px",
      margin: { top: "0px", right: "12px", bottom: "13px", left: "0px" }
    });
  });

  it("maps the preview content box to the printable PDF area", () => {
    const config = pageConfig("A4", "portrait", 794, 1123);
    const html = prepareReportHtmlForPdf("<!doctype html><html><head></head><body></body></html>", config);

    expect(html).toContain('id="pdf-export-style"');
    expect(html).toContain("width: 768px");
    expect(html).toContain("height: 1099px");
    expect(html).toContain(".report-content");
    expect(html).toContain("left: 0 !important");
    expect(html).toContain(".report-page-footer");
  });
});
