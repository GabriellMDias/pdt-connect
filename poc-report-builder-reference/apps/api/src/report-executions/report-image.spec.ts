import { describe, expect, it } from "vitest";
import { sanitizeReportImageUrl } from "@poc-report-builder/shared";

describe("sanitizeReportImageUrl", () => {
  it.each([
    "https://example.com/logo.png",
    "http://example.com/logo.jpg",
    "data:image/png;base64,iVBORw0KGgo="
  ])("allows a safe image URL: %s", (source) => {
    expect(sanitizeReportImageUrl(source)).toBe(source);
  });

  it.each([
    "javascript:alert(1)",
    "file:///etc/passwd",
    "vbscript:msgbox(1)",
    "data:text/html;base64,PHNjcmlwdD4="
  ])("blocks an unsafe image URL: %s", (source) => {
    expect(sanitizeReportImageUrl(source)).toBe("");
  });
});
