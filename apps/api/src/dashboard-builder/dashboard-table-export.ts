import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { ReadOnlyQueryResult } from "src/report-data-sources/report-data-source.types";
import type { ReportPdfService } from "src/report-builder/report-pdf.service";
import type { ReportFieldDefinition } from "src/report-builder/report-layout.types";
import type { DashboardExportDto } from "./dashboard.dto";
import type { DashboardTableColumn } from "./dashboard-table.config";

const MAX_BYTES = 20 * 1024 * 1024;
export const EXCEL_DATA_ROWS = 1048575;
export const DASHBOARD_PDF_MAX_ROWS = 1_000_000;
const DASHBOARD_PDF_MAX_CELLS = DASHBOARD_PDF_MAX_ROWS * 100;

export async function streamDashboardXlsx(
  configured: DashboardTableColumn[],
  fields: ReportFieldDefinition[],
  request: DashboardExportDto,
  produce: (
    consume: (batch: ReadOnlyQueryResult) => Promise<void>,
  ) => Promise<void>,
  signal?: AbortSignal,
) {
  const columns = selectExportColumns(configured, request);
  const dateFields = new Set(
    fields.filter((field) => field.type === "DATE").map((field) => field.name),
  );
  const directory = await mkdtemp(join(tmpdir(), "pdt-dashboard-xlsx-"));
  const filename = join(directory, "tabela.xlsx");
  const output = createWriteStream(filename, { mode: 0o600 });
  let outputError: Error | undefined;
  output.on("error", (error) => {
    outputError = error;
  });
  const cleanup = () => rm(directory, { recursive: true, force: true });
  let abortArchive: (() => void) | undefined;
  try {
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
      stream: output,
      useSharedStrings: false,
      useStyles: true,
    });
    // ExcelJS wraps Archiver; abort its unfinished entries when SQL/disk/cancellation fails.
    const archive = (
      workbook as unknown as {
        zip: {
          abort(): void;
          on(event: string, listener: (error: Error) => void): void;
        };
      }
    ).zip;
    abortArchive = () => archive.abort();
    archive.on("error", (error) => {
      outputError = error;
    });
    const sheet = workbook.addWorksheet("Tabela", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.columns = columns.map((column) => ({
      key: column.field,
      header: column.label,
      width: Math.min(255, Math.max(6, column.width / 7)),
    }));
    sheet.getRow(1).commit();
    let count = 0;
    await produce(async (batch) => {
      if (signal?.aborted)
        throw new BadRequestException("Exportação cancelada.");
      for (const row of batch.rows) {
        if (++count > EXCEL_DATA_ROWS)
          throw new BadRequestException(
            "A consulta excede o limite do Excel: 1.048.575 registros mais o cabeçalho. Restrinja os filtros.",
          );
        const excelRow = sheet.addRow(
          columns.map((column) => {
            const raw = row[column.field];
            if (dateFields.has(column.field) && raw != null && raw !== "") {
              const date = excelCalendarDate(raw);
              if (date) return date;
            }
            const value =
              raw == null
                ? ""
                : typeof raw === "boolean" ||
                    (typeof raw === "number" && Number.isFinite(raw))
                  ? raw
                  : raw instanceof Date
                    ? raw.toISOString()
                    : typeof raw === "object"
                      ? JSON.stringify(raw)
                      : String(raw);
            if (String(value).length > 32767)
              throw new BadRequestException(
                "Uma célula excede o limite de 32.767 caracteres do Excel.",
              );
            return value;
          }),
        );
        columns.forEach((column, index) => {
          if (
            dateFields.has(column.field) &&
            excelRow.getCell(index + 1).value instanceof Date
          )
            excelRow.getCell(index + 1).numFmt = "dd/mm/yyyy";
        });
        excelRow.commit();
      }
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (outputError) throw outputError;
      if (output.writableNeedDrain) await once(output, "drain");
    });
    sheet.commit();
    await workbook.commit();
    if (outputError) throw outputError;
    if (signal?.aborted) throw new BadRequestException("Exportação cancelada.");
    const size = (await stat(filename)).size;
    const stream = createReadStream(filename);
    stream.once("close", () => {
      void cleanup().catch(() => undefined);
    });
    return {
      stream,
      size,
      fileName: "tabela.xlsx",
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  } catch (error) {
    abortArchive?.();
    if (!output.closed) {
      const closed = new Promise<void>((resolve) =>
        output.once("close", resolve),
      );
      output.destroy();
      await closed;
    }
    await cleanup();
    throw error;
  }
}

function excelCalendarDate(value: unknown): Date | null {
  let year: number;
  let month: number;
  let day: number;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // PostgreSQL DATE is parsed at local midnight; local parts preserve its calendar day.
    year = value.getFullYear();
    month = value.getMonth() + 1;
    day = value.getDate();
  } else if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(value);
    if (!match) return null;
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
    ? date
    : null;
}

function selectExportColumns(
  configured: DashboardTableColumn[],
  request: DashboardExportDto,
) {
  const visible = configured
    .filter((column) => column.visible)
    .sort((a, b) => a.order - b.order);
  const columns = request.columns
    ? request.columns.map((item) => {
        const column = visible.find((c) => c.field === item.field);
        if (
          !column ||
          (item.width !== undefined &&
            (!Number.isFinite(item.width) ||
              item.width < 40 ||
              item.width > 10000))
        )
          throw new BadRequestException("Coluna de exportação inválida.");
        return { ...column, width: item.width ?? column.width };
      })
    : visible;
  if (
    !columns.length ||
    columns.length > 16384 ||
    new Set(columns.map((c) => c.field)).size !== columns.length
  )
    throw new BadRequestException("Seleção de colunas inválida.");
  return columns;
}
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );

export async function renderDashboardTableExport(
  rows: Record<string, unknown>[],
  configured: DashboardTableColumn[],
  request: DashboardExportDto,
  title: string,
  pdf: ReportPdfService,
) {
  const started = Date.now();
  if (!["XLSX", "PDF"].includes(request.format))
    throw new BadRequestException("Formato de exportação inválido.");
  const visible = configured
    .filter((column) => column.visible)
    .sort((a, b) => a.order - b.order);
  const columns = request.columns
    ? request.columns.map((requested) => {
        const column = visible.find(
          (candidate) => candidate.field === requested.field,
        );
        if (
          !column ||
          (requested.width !== undefined &&
            (!Number.isFinite(requested.width) ||
              requested.width < 40 ||
              requested.width > 10000))
        )
          throw new BadRequestException("Coluna de exportação inválida.");
        return { ...column, width: requested.width ?? column.width };
      })
    : visible;
  if (
    !columns.length ||
    columns.length > 100 ||
    new Set(columns.map((column) => column.field)).size !== columns.length
  )
    throw new BadRequestException("Seleção de colunas inválida.");
  const maxRows = request.format === "PDF" ? DASHBOARD_PDF_MAX_ROWS : 10_000;
  const maxCells = request.format === "PDF" ? DASHBOARD_PDF_MAX_CELLS : 200_000;
  if (rows.length > maxRows || rows.length * columns.length > maxCells)
    throw new BadRequestException(
      `A exportação excede o limite de ${maxRows} linhas ou ${maxCells} células. Restrinja os filtros.`,
    );
  let bytes = 0;
  const data = rows.map((row) =>
    columns.map((column) => {
      const value = row[column.field];
      const cell =
        value == null
          ? ""
          : typeof value === "boolean" ||
              (typeof value === "number" && Number.isFinite(value))
            ? value
            : value instanceof Date
              ? value.toISOString()
              : typeof value === "object"
                ? JSON.stringify(value)
                : String(value);
      const text = String(cell);
      bytes += Buffer.byteLength(text, "utf8");
      if (text.length > 32767 || bytes > MAX_BYTES)
        throw new BadRequestException(
          "Os dados excedem o limite de tamanho da exportação. Restrinja os filtros.",
        );
      return cell;
    }),
  );
  let buffer: Buffer;
  if (request.format === "XLSX") {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tabela");
    sheet.columns = columns.map((column) => ({
      header: column.label,
      width: Math.min(255, Math.max(6, column.width / 7)),
    }));
    // ExcelJS stores plain strings as strings, never as formulas or hyperlinks.
    sheet.addRows(data);
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  } else {
    // Wide tables are split into column groups, so no columns are clipped in PDF.
    const groups: number[][] = [];
    let group: number[] = [];
    let width = 0;
    columns.forEach((column, index) => {
      const nextWidth = Math.min(1000, column.width);
      if (group.length && width + nextWidth > 1000) {
        groups.push(group);
        group = [];
        width = 0;
      }
      group.push(index);
      width += nextWidth;
    });
    if (group.length) groups.push(group);
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font:10px Arial,sans-serif;color:#111;margin:24px}section+section{break-before:page}table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}th,td{padding:5px;border-bottom:1px solid #ddd;overflow-wrap:anywhere;text-align:left}th{background:#f1f3f5}tbody tr:nth-child(even){background:#fafafa}h1{font-size:16px}</style></head><body>${groups.map((indices) => `<section><h1>${escapeHtml(title)}</h1><table><thead><tr>${indices.map((i) => `<th>${escapeHtml(columns[i].label)}</th>`).join("")}</tr></thead><tbody>${data.map((row) => `<tr>${indices.map((i) => `<td>${escapeHtml(String(row[i]))}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`).join("")}</body></html>`;
    if (Buffer.byteLength(html, "utf8") > MAX_BYTES)
      throw new BadRequestException(
        "O PDF excede o limite de tamanho. Restrinja os filtros.",
      );
    buffer = await pdf.renderTable(html);
  }
  if (buffer.length > MAX_BYTES || Date.now() - started > 180000)
    throw new BadRequestException(
      "A exportação excedeu os limites de tamanho ou tempo. Restrinja os filtros.",
    );
  return {
    buffer,
    fileName: `tabela.${request.format.toLowerCase()}`,
    contentType:
      request.format === "PDF"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}
