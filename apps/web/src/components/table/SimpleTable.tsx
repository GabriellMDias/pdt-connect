/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  exportToPDF,
  exportToXLSX,
  type ExportPDFOptions,
  type ExportXLSXOptions,
} from "../../services/tableExport"; // <-- ajuste o path se precisar
import ExportButtons from "./ExportButtons";
import { tableStyles, tableRowAppearance } from "./table-appearance";

export type Align = "left" | "center" | "right";
export type SortDirection = "asc" | "desc";
export type SortState = { key: string; direction: SortDirection };

export type Column<T> = {
  key: string;
  header: React.ReactNode;
  /** Independent header controls, outside the sorting target. */
  headerAction?: React.ReactNode;
  groupHeader?: React.ReactNode;
  groupHeaderKey?: string;
  groupHeaderClassName?: string;
  field?: keyof T;
  cell?: (row: T, rowIndex: number) => React.ReactNode;
  align?: Align;
  thClassName?: string;
  tdClassName?: string | ((row: T, rowIndex: number) => string);
  width?: string | number;
  /** Pinned columns require a pixel width (160px by default). */
  sticky?: "left";

  /** ---- Ordenação ---- */
  sortable?: boolean;
  sortAccessor?: (row: T) => unknown;
  sortCompare?: (a: unknown, b: unknown, dir: SortDirection) => number;

  /** ---- Redimensionamento ---- */
  resizable?: boolean;
  minWidth?: number; // px
  maxWidth?: number; // px

  /** ---- Estouro de conteúdo ---- */
  /** 'ellipsis' (default) => corta com … em uma linha; 'wrap' => quebra de linha */
  overflow?: "ellipsis" | "wrap";

  /** ---- popup no duplo clique ---- */
  expandOnDblClick?: boolean;
  fullFormatter?: (value: any, row: T, rowIndex: number) => string;
  fullTitle?: (row: T, rowIndex: number) => string;
};

/** ===== Export options para o SimpleTable ===== */
export type TableExportOptions<T> = {
  /** Habilita exportação e escolhe quais botões mostrar */
  enabled?: boolean; // default: false
  excel?: boolean; // default: true se enabled
  pdf?: boolean; // default: true se enabled
  /** Nome base do arquivo (sem extensão) */
  filename?: string; // default: "export"
  /** Nome da planilha (Excel) */
  sheetName?: string; // default: "Dados"
  /** Cabeçalhos de override (para headers JSX complexos) */
  headersOverride?: (string | undefined)[];
  /** Normalizador de célula (para converter JSX/objetos) */
  mapCell?: (
    value: unknown,
    row: T,
    col: Column<T>,
    rowIndex: number,
  ) => string | number | null | undefined;
  /** Opções específicas de PDF (orientação, margem, título, etc.) */
  pdfOptions?: ExportPDFOptions<T>["pdf"];
  /**
   * Render customizado do toolbar. Recebe handlers prontos.
   * Use para trocar os botões padrão pelo seu componente.
   */
  renderControls?: (ctx: {
    onExcel: () => void;
    onPDF: () => void;
  }) => React.ReactNode;
};

export type TableFooterRow = {
  cells: Record<string, React.ReactNode>;
  sticky?: boolean;
  rowClassName?: string;
  cellClassName?: string;
};

/** The owner fetches/cache-evicts blocks; this table only reads visible indices. */
export type VirtualRows<T> = {
  count: number;
  getRow: (index: number) => T | undefined;
  estimateSize?: number;
  overscan?: number;
  onRangeChange?: (start: number, end: number) => void;
  resetKey?: string;
  /** Enable for wrapped/custom cells; fixed-height mode defaults to 40px. */
  measureRows?: boolean;
};

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  emptyMessage?: React.ReactNode;

  wrapperClassName?: string;
  tableClassName?: string;
  ariaLabel?: string;

  headerWrapperClassName?: string;
  headerRowClassName?: string;
  headerCellClassName?: string;

  bodyClassName?: string;
  rowBaseClassName?: string;
  cellBaseClassName?: string;

  stickyHeader?: boolean;

  getRowKey?: (row: T, idx: number) => React.Key;
  onRowClick?: (row: T, idx: number) => void;
  onRowDoubleClick?: (row: T, idx: number) => void;
  onRowKeyDown?: (
    row: T,
    idx: number,
    event: React.KeyboardEvent<HTMLTableRowElement>,
  ) => void;
  rowClassName?: (row: T, idx: number) => string;
  rowTabIndex?: (row: T, idx: number) => number | undefined;
  rowAriaSelected?: (row: T, idx: number) => boolean | undefined;
  /** Return null to collapse. The owner controls which records are expanded. */
  rowDetail?: (row: T, index: number) => React.ReactNode;

  defaultSort?: SortState;
  sortState?: SortState | null;
  onSortChange?: (next: SortState | null) => void;
  disableLocalSort?: boolean;
  /** Optional local page, applied after sorting the complete bounded dataset. */
  pagination?: { page: number; pageSize: number };
  /** Supply a bounded-height wrapperClassName. Sorting is always remote. */
  virtualRows?: VirtualRows<T>;
  /** Virtualize the complete local dataset instead of paging; retain sorting and exports. */
  virtualizeLocalRows?: Pick<VirtualRows<T>, "estimateSize" | "overscan" | "measureRows">;
  /** Optional lightweight scroll restoration for callers that remount remote data. */
  initialScrollTop?: number;
  onScrollTopChange?: (scrollTop: number) => void;
  scrollRestoreKey?: string | number;

  onColumnResize?: (key: string, widthPx: number) => void;
  columnWidths?: Record<string, number>;
  /** Keep each pixel width; never redistribute it to fit the viewport. */
  freeColumnWidths?: boolean;

  footerRow?: TableFooterRow;

  /** ===== Export integrado ===== */
  exportOptions?: TableExportOptions<T>;
};

export default function SimpleTable<T>({
  columns,
  data,
  loading = false,
  emptyMessage = "Sem resultados",

  wrapperClassName,
  tableClassName = `w-full text-left ${tableStyles.table}`,
  ariaLabel,

  headerWrapperClassName = tableStyles.header,
  headerRowClassName,
  headerCellClassName = tableStyles.headerCell,

  bodyClassName,
  rowBaseClassName = tableStyles.row,
  cellBaseClassName,

  stickyHeader = false,
  getRowKey = (_r, i) => i,
  onRowClick,
  onRowDoubleClick,
  onRowKeyDown,
  rowClassName = tableRowAppearance,
  rowTabIndex,
  rowAriaSelected,
  rowDetail,

  // sorting
  defaultSort,
  sortState,
  onSortChange,
  disableLocalSort = false,
  pagination,
  virtualRows,
  virtualizeLocalRows,
  initialScrollTop = 0,
  onScrollTopChange,
  scrollRestoreKey,

  // resize
  onColumnResize,
  columnWidths,
  freeColumnWidths = false,

  footerRow,

  // export
  exportOptions,
}: Props<T>) {
  const hasData = (virtualRows?.count ?? data?.length ?? 0) > 0;
  const scrollRef = useRef<HTMLDivElement>(null);
  const initialScrollTopRef = useRef(initialScrollTop);
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const exportToolbarRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(40);
  const localVirtualEnabled = !!virtualizeLocalRows && !virtualRows;
  const virtualEnabled = !!virtualRows || localVirtualEnabled;
  const virtualCount = virtualRows?.count ?? (localVirtualEnabled ? data.length : 0);
  const estimateSize =
    virtualRows?.estimateSize ?? virtualizeLocalRows?.estimateSize ?? 40;
  const measureRows = !!rowDetail ||
    (virtualRows?.measureRows ?? (localVirtualEnabled && virtualizeLocalRows?.measureRows));
  const toolbarOutside = localVirtualEnabled;
  const fixedCellPadding = Math.min(8, Math.max(0, (estimateSize - 21) / 2));
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement | HTMLTableSectionElement>({
    count: virtualCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateSize,
    overscan: virtualRows?.overscan ?? virtualizeLocalRows?.overscan ?? 6,
    enabled: virtualEnabled,
    scrollMargin: headerHeight,
    initialRect: { width: 0, height: 400 },
  });
  const virtualItems = virtualizer.getVirtualItems();
  const rangeStart = virtualItems[0]?.index;
  const rangeEnd = virtualItems[virtualItems.length - 1]?.index;
  const onRangeChange = virtualRows?.onRangeChange;
  const resetKey = virtualRows?.resetKey;
  const reportedResetKey = useRef(resetKey);
  useEffect(() => {
    if (reportedResetKey.current !== resetKey) {
      reportedResetKey.current = resetKey;
      if (virtualRows?.count)
        onRangeChange?.(0, Math.min(virtualRows.count - 1, 15));
      return;
    }
    if (rangeStart !== undefined && rangeEnd !== undefined) {
      onRangeChange?.(rangeStart, rangeEnd);
    }
  }, [rangeStart, rangeEnd, onRangeChange, resetKey, virtualRows?.count]);
  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = initialScrollTopRef.current;
    virtualizer.measure();
  }, [resetKey, scrollRestoreKey, virtualizer]);
  useEffect(() => {
    if (!virtualEnabled || !headerRef.current) return;
    const header = headerRef.current;
    const toolbar = toolbarOutside ? null : exportToolbarRef.current;
    const update = () => {
      const toolbarHeight = toolbar
        ? toolbar.getBoundingClientRect().height +
          (parseFloat(getComputedStyle(toolbar).marginBottom) || 0)
        : 0;
      setHeaderHeight(header.getBoundingClientRect().height + toolbarHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    if (toolbar) observer.observe(toolbar);
    return () => observer.disconnect();
  }, [virtualEnabled, exportOptions?.enabled, toolbarOutside]);

  // ===== PREVIEW MODAL =====
  const [preview, setPreview] = useState<{
    title: string;
    content: string;
  } | null>(null);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  /** ====== Ordenação (controlada x não controlada) ====== */
  const [internalSort, setInternalSort] = useState<SortState | null>(
    defaultSort ?? null,
  );
  const effectiveSort = sortState === undefined ? internalSort : sortState;

  function toRenderable(v: unknown): React.ReactNode {
    if (v == null) return "";
    if (React.isValidElement(v)) return v;
    const t = typeof v;
    if (t === "string" || t === "number" || t === "boolean") return String(v);
    try {
      // stringify “seguro”
      const json = JSON.stringify(v);
      // one-liner (respeita a classe "truncate" do SimpleTable)
      return <span className="font-mono">{json}</span>;
    } catch {
      return String(v as any);
    }
  }

  // pretty printer p/ o popup
  function defaultFullFormatter(v: any): string {
    if (v == null) return "";
    if (typeof v === "string") return v;
    try {
      return JSON.stringify(v, null, 2);
    } catch {
      return String(v);
    }
  }

  function toggleSort(col: Column<T>) {
    if (!col.sortable) return;

    const currentSort = sortState === undefined ? internalSort : sortState;
    const next = getNextSortState(currentSort, col.key);

    if (sortState === undefined) {
      setInternalSort(next);
    }

    onSortChange?.(next);
  }

  const hasGroupedHeaders = columns.some((col) => col.groupHeader);
  const headerSections = useMemo(() => {
    const sections: Array<
      | {
          type: "column";
          key: string;
          column: Column<T>;
        }
      | {
          type: "group";
          key: string;
          header: React.ReactNode;
          className?: string;
          columns: Column<T>[];
        }
    > = [];

    for (const column of columns) {
      if (!column.groupHeader) {
        sections.push({
          type: "column",
          key: `column:${column.key}`,
          column,
        });
        continue;
      }

      const groupKey =
        column.groupHeaderKey ??
        (typeof column.groupHeader === "string"
          ? column.groupHeader
          : `group:${column.key}`);
      const lastSection = sections[sections.length - 1];

      if (lastSection?.type === "group" && lastSection.key === groupKey) {
        lastSection.columns.push(column);
        continue;
      }

      sections.push({
        type: "group",
        key: groupKey,
        header: column.groupHeader,
        className: column.groupHeaderClassName,
        columns: [column],
      });
    }

    return sections;
  }, [columns]);

  const sortedData: T[] = useMemo(() => {
    if (virtualRows || disableLocalSort || !effectiveSort) return data;
    const col = columns.find((c) => c.key === effectiveSort.key);
    if (!col) return data;

    const accessor = (row: T) => {
      if (col.sortAccessor) return col.sortAccessor(row);
      if (col.field) return (row as any)[col.field as string];
      return undefined;
    };

    const dir = effectiveSort.direction === "asc" ? 1 : -1;
    const arr = data.map((v, i) => ({ v, i })); // cópia estável

    arr.sort((a, b) => {
      const av = accessor(a.v);
      const bv = accessor(b.v);
      if (col.sortCompare)
        return col.sortCompare(av, bv, effectiveSort.direction);
      return defaultCompare(av, bv) * dir || a.i - b.i;
    });

    return arr.map((x) => x.v);
  }, [data, columns, effectiveSort, disableLocalSort, virtualRows]);

  useEffect(() => {
    if (!localVirtualEnabled) return;
    // Filtering/sorting changes which row occupies each index, including its height.
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    virtualizer.measure();
  }, [localVirtualEnabled, sortedData, virtualizer]);

  /** ====== Redimensionamento ====== */
  const [internalColWidths, setColWidths] = useState<
    Record<string, number | undefined>
  >(() => {
    const init: Record<string, number | undefined> = {};
    columns.forEach((c) => {
      const w = typeof c.width === "number" ? c.width : pxFromAny(c.width);
      if (w) init[c.key] = w;
    });
    return init;
  });
  const colWidths = columnWidths ?? internalColWidths;
  const totalColumnWidth = freeColumnWidths
    ? columns.reduce(
        (total, column) =>
          total + (colWidths[column.key] ?? pxFromAny(column.width) ?? 160),
        0,
      )
    : undefined;

  const dragRef = useRef<{
    key: string;
    startX: number;
    startWidth: number;
    minWidth: number;
    maxWidth: number;
  } | null>(null);

  const resizeCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => resizeCleanup.current?.(), []);

  const stickyOffsets = useMemo(() => {
    const offsets = new Map<string, number>();
    let left = 0;
    for (const column of columns) {
      if (column.sticky !== "left") continue;
      offsets.set(column.key, left);
      left += colWidths[column.key] ?? pxFromAny(column.width) ?? 160;
    }
    return offsets;
  }, [columns, colWidths]);

  function startResize(
    e: React.MouseEvent,
    col: Column<T>,
    thEl: HTMLTableCellElement | null,
  ) {
    if (!col.resizable) return;
    e.preventDefault();
    e.stopPropagation();
    resizeCleanup.current?.();

    const rectW =
      thEl?.getBoundingClientRect().width ??
      (typeof col.width === "number" ? col.width : 0);

    const minW = col.minWidth ?? 60;
    const maxW = col.maxWidth ?? (freeColumnWidths ? Infinity : 1200);

    dragRef.current = {
      key: col.key,
      startX: e.clientX,
      startWidth: colWidths[col.key] ?? pxFromAny(col.width) ?? rectW,
      minWidth: minW,
      maxWidth: maxW,
    };

    let frame: number | null = null;
    let pending: { key: string; width: number } | null = null;
    const flush = () => {
      frame = null;
      if (!pending) return;
      const { key, width } = pending;
      pending = null;
      if (!columnWidths) setColWidths((prev) => ({ ...prev, [key]: width }));
      onColumnResize?.(key, width);
    };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const { key, startX, startWidth, minWidth, maxWidth } = dragRef.current;
      const dx = ev.clientX - startX;
      const next = clamp(startWidth + dx, minWidth, maxWidth);
      pending = { key, width: next };
      if (frame === null) frame = requestAnimationFrame(flush);
      document.body.style.cursor = "col-resize";
      ev.preventDefault();
    };

    const onUp = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      flush();
      cleanup();
    };
    const cleanup = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      pending = null;
      dragRef.current = null;
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      resizeCleanup.current = null;
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    resizeCleanup.current = cleanup;
  }

  /** ====== Larguras atuais para export (respeita resize) ====== */
  const widthsPxForExport = useMemo(() => {
    const out: Record<string, number> = {};
    columns.forEach((c) => {
      const px =
        colWidths[c.key] ??
        (typeof c.width === "number" ? c.width : pxFromAny(c.width));
      if (px) out[c.key] = px;
    });
    return out;
  }, [columns, colWidths]);

  /** ====== Handlers de export ====== */
  const expEnabled = !!exportOptions?.enabled && !virtualRows;
  const expExcel = exportOptions?.excel ?? true;
  const expPDF = exportOptions?.pdf ?? true;
  const baseFilename = exportOptions?.filename || "export";

  const handleExcel = () => {
    exportToXLSX<T>(columns, sortedData, {
      filename: baseFilename,
      sheetName: exportOptions?.sheetName || "Dados",
      widthsPx: widthsPxForExport,
      headersOverride: exportOptions?.headersOverride,
      mapCell: exportOptions?.mapCell,
    } as ExportXLSXOptions<T>);
  };

  const handlePDF = () => {
    exportToPDF<T>(columns, sortedData, {
      filename: baseFilename,
      widthsPx: widthsPxForExport,
      headersOverride: exportOptions?.headersOverride,
      mapCell: exportOptions?.mapCell,
      pdf: exportOptions?.pdfOptions,
    } as any as ExportPDFOptions<T>);
  };

  // One cell/row renderer for both existing local tables and remote virtual rows.
  const renderedRows = virtualEnabled
    ? virtualItems.map((item) => ({
        row: virtualRows ? virtualRows.getRow(item.index) : sortedData[item.index],
        index: item.index,
        virtualItem: item,
      }))
    : (pagination
        ? sortedData.slice(
            (pagination.page - 1) * pagination.pageSize,
            pagination.page * pagination.pageSize,
          )
        : sortedData
      ).map((row, index) => ({
        row,
        index:
          index +
          (pagination ? (pagination.page - 1) * pagination.pageSize : 0),
        virtualItem: undefined,
      }));
  const paddingTop = virtualItems.length
    ? Math.max(0, virtualItems[0].start - headerHeight)
    : 0;
  const paddingBottom = virtualItems.length
    ? Math.max(
        0,
        virtualizer.getTotalSize() -
          (virtualItems[virtualItems.length - 1].end - headerHeight),
      )
    : 0;

  // Expandable records have their own tbody so ResizeObserver measures the
  // row and its detail together, including changes after the first render.
  const Body = rowDetail ? React.Fragment : "tbody";
  function auxiliaryRow(row: React.ReactElement) {
    return rowDetail ? <tbody key={row.key} className={bodyClassName}>{row}</tbody> : row;
  }

  /** ====== Render ====== */
  return (
    <>
      {toolbarOutside && expEnabled && (
        <div className={tableStyles.toolbar}>
          {exportOptions?.renderControls
            ? exportOptions.renderControls({ onExcel: handleExcel, onPDF: handlePDF })
            : <ExportButtons onExcel={expExcel ? handleExcel : undefined} onPDF={expPDF ? handlePDF : undefined} />}
        </div>
      )}
    <div
      ref={scrollRef}
      onScroll={
        onScrollTopChange
          ? (event) => onScrollTopChange(event.currentTarget.scrollTop)
          : undefined
      }
      className={`${virtualEnabled ? "overflow-auto" : "overflow-x-auto"} rounded-lg ${wrapperClassName || ""}`}
    >
      {/* Toolbar de Export (opcional) */}
      {expEnabled && !toolbarOutside && (
        <div ref={exportToolbarRef} className="mb-2">
          {exportOptions?.renderControls ? (
            exportOptions.renderControls({
              onExcel: handleExcel,
              onPDF: handlePDF,
            })
          ) : (
            <ExportButtons
              onExcel={expExcel ? handleExcel : undefined}
              onPDF={expPDF ? handlePDF : undefined}
            />
          )}
        </div>
      )}

      <table
        className={tableClassName}
        aria-label={ariaLabel}
        style={{
          tableLayout: "fixed",
          ...(freeColumnWidths
            ? { width: totalColumnWidth, minWidth: totalColumnWidth }
            : {}),
        }}
        aria-rowcount={virtualEnabled ? virtualCount : undefined}
      >
        <colgroup>
          {columns.map((c) => {
            const w =
              colWidths[c.key] ??
              (typeof c.width === "number" ? c.width : pxFromAny(c.width)) ??
              (c.sticky || freeColumnWidths ? 160 : undefined);
            return (
              <col key={c.key} style={w ? { width: `${w}px` } : undefined} />
            );
          })}
        </colgroup>

        <thead
          ref={headerRef}
          className={headerWrapperClassName}
          style={
            stickyHeader || virtualEnabled
              ? { position: "sticky", top: 0, zIndex: 20 }
              : undefined
          }
        >
          {hasGroupedHeaders ? (
            <>
              <tr className={headerRowClassName}>
                {headerSections.map((section) =>
                  section.type === "column" ? (
                    <HeaderCell<T>
                      key={section.column.key}
                      col={section.column}
                      sort={effectiveSort}
                      onToggleSort={() => toggleSort(section.column)}
                      className={`px-4 py-2 ${section.column.sticky ? headerWrapperClassName : ""} ${headerCellClassName || ""} ${section.column.thClassName || ""} ${alignToClass(section.column.align)}`}
                      stickyHeader={stickyHeader}
                      currentWidthPx={colWidths[section.column.key]}
                      stickyLeft={stickyOffsets.get(section.column.key)}
                      onStartResize={startResize}
                      rowSpan={2}
                    />
                  ) : (
                    <th
                      key={section.key}
                      colSpan={section.columns.length}
                      className={`px-4 py-2 text-center align-middle ${headerCellClassName || ""} ${section.className || ""}`}
                    >
                      <div className="truncate">{section.header}</div>
                    </th>
                  ),
                )}
              </tr>

              <tr className={headerRowClassName}>
                {columns
                  .filter((column) => column.groupHeader)
                  .map((column) => (
                    <HeaderCell<T>
                      key={column.key}
                      col={column}
                      sort={effectiveSort}
                      onToggleSort={() => toggleSort(column)}
                      className={`px-4 py-2 ${column.sticky ? headerWrapperClassName : ""} ${headerCellClassName || ""} ${column.thClassName || ""} ${alignToClass(column.align)}`}
                      stickyHeader={stickyHeader}
                      currentWidthPx={colWidths[column.key]}
                      stickyLeft={stickyOffsets.get(column.key)}
                      onStartResize={startResize}
                    />
                  ))}
              </tr>
            </>
          ) : (
            <tr className={headerRowClassName}>
              {columns.map((c) => (
                <HeaderCell<T>
                  key={c.key}
                  col={c}
                  sort={effectiveSort}
                  onToggleSort={() => toggleSort(c)}
                  className={`px-4 py-2 ${c.sticky ? headerWrapperClassName : ""} ${headerCellClassName || ""} ${c.thClassName || ""} ${alignToClass(c.align)}`}
                  stickyHeader={stickyHeader}
                  currentWidthPx={colWidths[c.key]}
                  stickyLeft={stickyOffsets.get(c.key)}
                  onStartResize={startResize}
                />
              ))}
            </tr>
          )}
        </thead>

        <Body {...(rowDetail ? {} : { className: bodyClassName })}>
          {!loading && hasData && virtualEnabled && paddingTop > 0 && auxiliaryRow(
            <tr aria-hidden="true">
              <td
                colSpan={columns.length}
                style={{ height: paddingTop, padding: 0, border: 0 }}
              />
            </tr>
          )}
          {loading && auxiliaryRow(
            <tr>
              <td colSpan={columns.length} className="px-4 py-4 text-center">
                Carregando...
              </td>
            </tr>
          )}

          {!loading && !hasData && auxiliaryRow(
            <tr>
              <td colSpan={columns.length} className="px-4 py-4 text-center">
                {emptyMessage}
              </td>
            </tr>
          )}

          {!loading &&
            hasData &&
            renderedRows.map(({ row, index: i, virtualItem }) => {
              if (row === undefined)
                return auxiliaryRow(
                  <tr
                    key={`pending:${i}`}
                    data-index={i}
                    aria-rowindex={i + 2}
                    aria-busy="true"
                    className={rowBaseClassName}
                    style={{ height: estimateSize }}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`px-4 py-2 ${cellBaseClassName || ""}`}
                        style={{
                          paddingTop: fixedCellPadding,
                          paddingBottom: fixedCellPadding,
                        }}
                      >
                        <div className="h-3 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
                      </td>
                    ))}
                  </tr>
                );
              const cls =
                `${rowBaseClassName} ` +
                (rowClassName ? rowClassName(row, i) : "");
              const key = getRowKey(row, i);
              const mainRow = (
                <tr
                  key={key}
                  data-index={virtualItem && !rowDetail ? i : undefined}
                  aria-rowindex={virtualItem ? i + 2 : undefined}
                  ref={
                    virtualItem && measureRows && !rowDetail
                      ? virtualizer.measureElement
                      : undefined
                  }
                  style={
                    virtualItem && !measureRows
                      ? { height: estimateSize }
                      : undefined
                  }
                  className={cls}
                  tabIndex={rowTabIndex?.(row, i)}
                  aria-selected={rowAriaSelected?.(row, i)}
                  onClick={onRowClick ? () => onRowClick(row, i) : undefined}
                  onDoubleClick={
                    onRowDoubleClick
                      ? () => onRowDoubleClick(row, i)
                      : undefined
                  }
                  onKeyDown={
                    onRowKeyDown
                      ? (event) => onRowKeyDown(row, i, event)
                      : undefined
                  }
                >
                  {columns.map((c) => {
                    const raw = c.cell
                      ? c.cell(row, i)
                      : (row as any)[c.field as string];
                    const content = toRenderable(raw);

                    const overflowMode = c.overflow ?? "ellipsis";
                    const overflowClass =
                      overflowMode === "wrap"
                        ? "whitespace-normal break-words"
                        : "truncate";
                    const tdClassName =
                      typeof c.tdClassName === "function"
                        ? c.tdClassName(row, i)
                        : c.tdClassName;

                    return (
                      <td
                        key={c.key}
                        className={`px-4 py-2 ${c.sticky ? "bg-white dark:bg-neutral-900" : ""} ${cellBaseClassName || ""} ${tdClassName || ""} ${alignToClass(c.align)}`}
                        style={{
                          ...(c.sticky
                            ? ({
                                position: "sticky",
                                left: stickyOffsets.get(c.key),
                                zIndex: 10,
                              } as const)
                            : {}),
                          ...(virtualItem && !measureRows
                            ? {
                                paddingTop: fixedCellPadding,
                                paddingBottom: fixedCellPadding,
                              }
                            : {}),
                        }}
                        onDoubleClick={(e) => {
                          if (!c.expandOnDblClick) return;
                          e.stopPropagation(); // não propaga para onRowDoubleClick
                          const title =
                            typeof c.fullTitle === "function"
                              ? c.fullTitle(row, i)
                              : typeof c.header === "string"
                                ? c.header
                                : String(c.key);
                          const formatter =
                            c.fullFormatter ?? defaultFullFormatter;
                          setPreview({
                            title,
                            content: formatter(raw, row, i),
                          });
                        }}
                        title={titleForContent(content)}
                      >
                        <div
                          className={`block max-w-full ${overflowClass}`}
                          style={
                            virtualItem && !measureRows
                              ? {
                                  maxHeight: Math.max(
                                    1,
                                    estimateSize - 2 * fixedCellPadding - 1,
                                  ),
                                  overflow: "hidden",
                                }
                              : undefined
                          }
                        >
                          {content}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
              if (!rowDetail) return mainRow;
              const detail = rowDetail(row, i);
              return (
                <tbody
                  key={key}
                  className={bodyClassName}
                  data-index={virtualItem ? i : undefined}
                  ref={virtualItem ? virtualizer.measureElement : undefined}
                >
                  {mainRow}
                  {detail != null && detail !== false && (
                    <tr>
                      <td colSpan={columns.length} className="p-0">{detail}</td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          {!loading && hasData && virtualEnabled && paddingBottom > 0 && auxiliaryRow(
            <tr aria-hidden="true">
              <td
                colSpan={columns.length}
                style={{ height: paddingBottom, padding: 0, border: 0 }}
              />
            </tr>
          )}
        </Body>

        {footerRow && hasData && (
          <tfoot>
            <tr className={footerRow.rowClassName}>
              {columns.map((c) => {
                const content = toRenderable(footerRow.cells[c.key] ?? "");
                const footerStickyClass = footerRow.sticky
                  ? "sticky bottom-0 z-20"
                  : "";
                const tdClassName =
                  typeof c.tdClassName === "string" ? c.tdClassName : "";

                return (
                  <td
                    key={c.key}
                    className={`px-4 py-2 ${cellBaseClassName || ""} ${tdClassName} ${alignToClass(c.align)} ${footerStickyClass} ${footerRow.cellClassName || ""}`}
                    title={titleForContent(content)}
                  >
                    <div className="block max-w-full truncate">{content}</div>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>

      {/* ===== MODAL DE PREVIEW ===== */}
      {preview && (
        <div
          data-table-preview
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/45 p-4 dark:bg-black/60"
          onClick={() => setPreview(null)}
        >
          <div
            role="dialog"
            aria-label={preview.title}
            className="max-h-[85vh] w-full max-w-5xl overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-2 dark:border-neutral-700">
              <h3 className="text-base font-semibold text-neutral-800 dark:text-neutral-100">
                {preview.title}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="cursor-pointer rounded border border-neutral-300 bg-neutral-100 px-2 py-1 text-xs text-neutral-700 transition-colors hover:bg-neutral-200 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-600"
                  onClick={() => navigator.clipboard.writeText(preview.content)}
                  title="Copiar"
                >
                  Copiar
                </button>
                <button
                  type="button"
                  className="cursor-pointer rounded border border-neutral-300 bg-neutral-100 px-2 py-1 text-xs text-neutral-700 transition-colors hover:bg-neutral-200 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-600"
                  onClick={() => setPreview(null)}
                  title="Fechar (Esc)"
                >
                  Fechar
                </button>
              </div>
            </div>
            <div className="max-h-[75vh] overflow-auto bg-neutral-50/80 p-4 dark:bg-neutral-900/30">
              <pre className="whitespace-pre-wrap break-words font-mono text-sm text-neutral-800 dark:text-neutral-100">
                {preview.content}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}

function HeaderCell<T>({
  col,
  sort,
  onToggleSort,
  className,
  stickyHeader,
  currentWidthPx,
  stickyLeft,
  onStartResize,
  rowSpan,
}: {
  col: Column<T>;
  sort: SortState | null | undefined;
  onToggleSort: () => void;
  className?: string;
  stickyHeader?: boolean;
  currentWidthPx?: number;
  stickyLeft?: number;
  onStartResize: (
    e: React.MouseEvent,
    col: Column<T>,
    thEl: HTMLTableCellElement | null,
  ) => void;
  rowSpan?: number;
}) {
  const thRef = useRef<HTMLTableCellElement | null>(null);
  const active = sort?.key === col.key;
  const dir = sort?.direction;

  const clickable = col.sortable;
  const showResize = col.resizable;

  return (
    <th
      ref={thRef}
      rowSpan={rowSpan}
      className={`${className || ""} relative select-none ${clickable ? "cursor-pointer" : ""}`}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target?.dataset?.resizeHandle === "1") return;
        if (clickable) onToggleSort();
      }}
      style={{
        width: currentWidthPx ? `${currentWidthPx}px` : undefined,
        backgroundClip: stickyHeader ? "padding-box" : undefined,
        ...(stickyLeft === undefined
          ? {}
          : { position: "sticky", left: stickyLeft, zIndex: 30 }),
      }}
      title={clickable ? "Clique para ordenar" : undefined}
    >
      <div className="flex min-w-0 items-center gap-1">
        <div
          className={
            typeof col.header === "string" || typeof col.header === "number"
              ? "truncate"
              : "min-w-0"
          }
        >
          {col.header}
        </div>
        {clickable && (
          <span className="text-xs opacity-70">
            {active ? (dir === "asc" ? "▲" : "▼") : "⇅"}
          </span>
        )}
        {col.headerAction && (
          <span
            className="ml-auto shrink-0"
            onClick={(event) => event.stopPropagation()}
          >
            {col.headerAction}
          </span>
        )}
      </div>

      {showResize && (
        <span
          data-resize-handle="1"
          onMouseDown={(e) => onStartResize(e, col, thRef.current)}
          className="absolute right-0 top-0 h-full w-2.5 cursor-col-resize"
          style={{ zIndex: 1 }}
          title="Arraste para ajustar a largura"
        />
      )}
    </th>
  );
}

function getNextSortState(
  current: SortState | null | undefined,
  key: string,
): SortState | null {
  if (current?.key !== key) {
    return { key, direction: "asc" };
  }

  if (current.direction === "asc") {
    return { key, direction: "desc" };
  }

  if (current.direction === "desc") {
    return null;
  }

  return { key, direction: "asc" };
}

/** ========= Utils ========= */
function alignToClass(a?: Align) {
  switch (a) {
    case "center":
      return "text-center";
    case "right":
      return "text-right";
    default:
      return "text-left";
  }
}

function defaultCompare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const aDate = toTime(a);
  const bDate = toTime(b);
  if (aDate != null && bDate != null) return aDate - bDate;
  const sa = toStr(a);
  const sb = toStr(b);
  return sa.localeCompare(sb, "pt-BR", { numeric: true, sensitivity: "base" });
}

function toTime(v: unknown): number | null {
  if (v instanceof Date && !isNaN(v.getTime())) return v.getTime();
  if (typeof v === "string") {
    const t = Date.parse(v);
    if (!isNaN(t)) return t;
  }
  return null;
}

function toStr(v: unknown) {
  if (v == null) return "";
  return String(v);
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function pxFromAny(w?: string | number): number | undefined {
  if (typeof w === "number") return w;
  if (typeof w === "string") {
    const m = w.trim().match(/^(\d+(?:\.\d+)?)px$/i);
    if (m) return Number(m[1]);
  }
  return undefined;
}

function titleForContent(x: React.ReactNode): string | undefined {
  if (typeof x === "string" || typeof x === "number") return String(x);
  return undefined;
}
