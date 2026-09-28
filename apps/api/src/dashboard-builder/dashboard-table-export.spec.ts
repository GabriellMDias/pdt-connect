import * as ExcelJS from "exceljs";
import { renderDashboardTableExport } from "./dashboard-table-export";
import type { DashboardTableColumn } from "./dashboard-table.config";

const columns: DashboardTableColumn[] = [
  {
    field: "value",
    label: "Valor",
    visible: true,
    order: 0,
    width: 200,
    alignment: "left",
    format: "",
    sortable: true,
  },
];
describe("Dashboard complete table exports", () => {
  it("writes spreadsheet content as literal strings rather than formulas or links", async () => {
    const result = await renderDashboardTableExport(
      [
        { value: '=HYPERLINK("https://evil.invalid")' },
        { value: "+cmd" },
        { value: 12 },
      ],
      columns,
      { format: "XLSX" },
      "Table",
      {} as never,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(result.buffer as never);
    const sheet = workbook.worksheets[0];
    expect(sheet.getCell("A2").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell("A2").value).toBe(
      '=HYPERLINK("https://evil.invalid")',
    );
    expect(sheet.getCell("A4").value).toBe(12);
  });
  it("escapes HTML and renders all column groups via the secured PDF service", async () => {
    const pdf = {
      renderTable: jest.fn().mockResolvedValue(Buffer.from("%PDF")),
    };
    await renderDashboardTableExport(
      [{ value: "<script>alert(1)</script>", other: "next" }],
      [...columns, { ...columns[0], field: "other", width: 1000 }],
      { format: "PDF" },
      '<img src="https://evil.invalid">',
      pdf as never,
    );
    const html = pdf.renderTable.mock.calls[0][0] as string;
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html.match(/<section>/g)).toHaveLength(2);
    expect(html).toContain("next");
  });
  it("allows PDF exports above the former 10000-row ceiling", async () => {
    const pdf = {
      renderTable: jest.fn().mockResolvedValue(Buffer.from("%PDF")),
    };
    const rows = Array.from({ length: 10001 }, (_, value) => ({ value }));

    await expect(
      renderDashboardTableExport(
        rows,
        columns,
        { format: "PDF" },
        "Table",
        pdf as never,
      ),
    ).resolves.toMatchObject({ contentType: "application/pdf" });
    expect(pdf.renderTable).toHaveBeenCalledTimes(1);
  });
  it("explicitly fails over limits and rejects forged or duplicate columns", async () => {
    await expect(
      renderDashboardTableExport(
        [{ value: "x".repeat(32768) }],
        columns,
        { format: "XLSX" },
        "Table",
        {} as never,
      ),
    ).rejects.toThrow("limite");
    await expect(
      renderDashboardTableExport(
        Array.from({ length: 10001 }, () => ({ value: 1 })),
        columns,
        { format: "XLSX" },
        "Table",
        {} as never,
      ),
    ).rejects.toThrow("limite");
    await expect(
      renderDashboardTableExport(
        [],
        columns,
        { format: "XLSX", columns: [{ field: "forged" }] },
        "Table",
        {} as never,
      ),
    ).rejects.toThrow("inválida");
    await expect(
      renderDashboardTableExport(
        [],
        columns,
        { format: "XLSX", columns: [{ field: "value" }, { field: "value" }] },
        "Table",
        {} as never,
      ),
    ).rejects.toThrow("inválida");
  });
});
