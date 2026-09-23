import * as ExcelJS from "exceljs";
import { streamDashboardXlsx, EXCEL_DATA_ROWS } from "./dashboard-table-export";
import { once } from "node:events";
import { access } from "node:fs/promises";
const columns = Array.from({ length: 22 }, (_, i) => ({
  field: `c${i}`,
  label: `Coluna ${i}`,
  visible: true,
  order: i,
  width: 160,
  alignment: "left" as const,
  format: "" as const,
  sortable: true,
}));

describe("Streaming Dashboard XLSX", () => {
  it("exports DATE fields as editable Excel dates with day/month/year formatting", async () => {
    const dateColumns = [
      { ...columns[0], field: "data", label: "Data" },
      { ...columns[1], field: "descricao", label: "Descrição" },
      { ...columns[2], field: "criadoEm", label: "Criado em" },
    ];
    const result = await streamDashboardXlsx(
      dateColumns,
      [
        { name: "data", type: "DATE" },
        { name: "descricao", type: "TEXT" },
        { name: "criadoEm", type: "DATETIME" },
      ],
      { format: "XLSX" },
      async (consume) =>
        consume({
          fields: [],
          rows: [
            {
              data: new Date("2026-08-01T03:00:00.000Z"),
              descricao: "2026-08-01T03:00:00.000Z",
              criadoEm: new Date("2026-08-01T03:00:00.000Z"),
            },
            { data: "2026-08-02", descricao: "Outro", criadoEm: null },
          ],
        }),
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.read(result.stream);
    const sheet = workbook.getWorksheet("Tabela")!;
    expect(sheet.getCell("A2").type).toBe(ExcelJS.ValueType.Date);
    expect(sheet.getCell("A2").value).toEqual(
      new Date("2026-08-01T00:00:00.000Z"),
    );
    expect(sheet.getCell("A2").numFmt).toBe("dd/mm/yyyy");
    expect(sheet.getCell("A3").value).toEqual(
      new Date("2026-08-02T00:00:00.000Z"),
    );
    expect(sheet.getCell("A3").numFmt).toBe("dd/mm/yyyy");
    expect(sheet.getCell("B2").value).toBe("2026-08-01T03:00:00.000Z");
    expect(sheet.getCell("C2").value).toBe("2026-08-01T03:00:00.000Z");
  });
  it("exports over 10000 rows, 200000 cells and 20 MiB without retaining the dataset", async () => {
    let batches = 0;
    const result = await streamDashboardXlsx(
      columns,
      [],
      { format: "XLSX" },
      async (consume) => {
        for (let offset = 0; offset < 11000; offset += 1000) {
          batches++;
          await consume({
            fields: [],
            rows: Array.from({ length: 1000 }, (_, i) =>
              Object.fromEntries(
                columns.map((c) => [
                  c.field,
                  `${offset + i} ${c.field} ${"x".repeat(100)}`,
                ]),
              ),
            ),
          });
        }
      },
    );
    expect(batches).toBe(11);
    expect(EXCEL_DATA_ROWS).toBe(1048575);
    let count = 0;
    const path = result.stream.path;
    const closed = once(result.stream, "close");
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(result.stream, {
      worksheets: "emit",
      sharedStrings: "cache",
      hyperlinks: "ignore",
      styles: "ignore",
    });
    for await (const sheet of reader)
      for await (const row of sheet) {
        count++;
        if (count === 11001) expect(row.getCell(1).text).toContain("10999");
      }
    await closed;
    expect(count).toBe(11001);
    // Cleanup is asynchronous after the file descriptor has closed (also on disconnect).
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(access(String(path))).rejects.toThrow();
  }, 60000);
  it("rejects overlong cells and consumer failures without sending a partial workbook", async () => {
    await expect(
      streamDashboardXlsx(columns, [], { format: "XLSX" }, async (consume) =>
        consume({ fields: [], rows: [{ c0: "x".repeat(32768) }] }),
      ),
    ).rejects.toThrow("32.767");
    await expect(
      streamDashboardXlsx(columns, [], { format: "XLSX" }, async () => {
        throw new Error("SQL failed");
      }),
    ).rejects.toThrow("SQL failed");
    const controller = new AbortController();
    controller.abort();
    await expect(
      streamDashboardXlsx(
        columns,
        [],
        { format: "XLSX" },
        async (consume) => consume({ fields: [], rows: [] }),
        controller.signal,
      ),
    ).rejects.toThrow("cancelada");
  });
});
