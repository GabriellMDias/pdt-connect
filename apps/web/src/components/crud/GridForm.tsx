/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { IconButton, ConfirmDialog, EmptyState } from "./primitives";
import ContentLoader from "../loading/ContentLoader";
import PaginationBar from "../table/PaginationBar";
import ExportButtons from "../table/ExportButtons";
import type { Column as ExportColumn } from "../table/SimpleTable";
import { exportToPDF, exportToXLSX } from "../../services/tableExport";

// Ícones
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import TableRowsIcon from "@mui/icons-material/TableRows";
import EditNoteIcon from "@mui/icons-material/EditNote";
import BoltIcon from "@mui/icons-material/Bolt";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";

export type Id = string | number;

export type Column<T> = {
  key: keyof T | string;
  header: string;
  width?: string;
  render?: (row: T, index: number) => React.ReactNode;
  align?: "left" | "center" | "right";
  thClassName?: string;
  tdClassName?: string;
  overflow?: "ellipsis" | "wrap";
  sortable?: boolean;
  sortAccessor?: (row: T) => unknown;
  sortCompare?: (a: unknown, b: unknown, dir: SortDirection) => number;
};

export type SortDirection = "asc" | "desc";
export type SortState = { key: string; direction: SortDirection };

export type FetchParams = { search?: string };

type RowAction<T> = {
  key: string;
  label: string;
  disabled?: boolean;
  allowWithoutSelection?: boolean;
  onClick: (row: T) => void | Promise<void>;
};

export type GridFormProps<T, TCreate, TUpdate> = {
  title: string;
  idOf: (row: T) => Id;
  columns: Column<T>[];
  fetchAll: (params: FetchParams) => Promise<T[]>;
  createItem: (data: TCreate) => Promise<void>;
  updateItem: (id: Id, data: TUpdate) => Promise<void>;
  deleteItem: (id: Id) => Promise<void>;
  renderForm: (args: {
    initial?: Partial<T>;
    onCancel: () => void;
    onSubmit: (payload: TCreate | TUpdate, id?: Id) => Promise<void>;
    submitting: boolean;
    isEdit: boolean;
    maySubmit: boolean;
  }) => React.ReactNode;
  searchPlaceholder?: string;
  initialMode?: "grid" | "form";
  exportFileName?: string;
  exportTitle?: string;
  canCreate?: boolean;
  canEdit?: boolean | ((row: T | undefined) => boolean);
  canDelete?: boolean | ((row: T | undefined) => boolean);
  /** NOVO: ações de linha exibidas no botão “Ações”. Retorne vazio para ocultar o botão. */
  actionsForRow?: (row?: T) => RowAction<T>[];
  defaultSort?: SortState | null;
};

export function GridForm<T, TCreate = any, TUpdate = any>({
  title,
  idOf,
  columns,
  fetchAll,
  createItem,
  updateItem,
  deleteItem,
  renderForm,
  searchPlaceholder = "Buscar...",
  initialMode = "grid",
  exportFileName,
  exportTitle,
  canCreate,
  canEdit,
  canDelete,
  actionsForRow,
  defaultSort = null,
}: GridFormProps<T, TCreate, TUpdate>) {
  const [mode, setMode] = useState<"grid" | "form">(initialMode);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(initialMode === "grid");
  const [hasInitialLoad, setHasInitialLoad] = useState(initialMode !== "grid");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<T | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmMsg, setConfirmMsg] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ row: T; id: Id } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);
  const rowKeyboardHelpId = useId();
  const formTitleId = useId();
  const formRegionRef = useRef<HTMLElement | null>(null);
  const gridRegionRef = useRef<HTMLElement | null>(null);
  const pendingFormFocus = useRef<Element | null>(null);
  const pendingGridFocus = useRef<Element | null>(null);
  const [sortState, setSortState] = useState<SortState | null>(defaultSort);

  useEffect(() => {
    const origin = mode === "form" ? pendingFormFocus.current : pendingGridFocus.current;
    pendingFormFocus.current = null;
    pendingGridFocus.current = null;
    if (!origin) return;
    const region = mode === "form" ? formRegionRef.current : gridRegionRef.current;
    const active = document.activeElement;
    if (!region || region.contains(active)) return;
    if (active === origin || active === document.body || !active?.isConnected) region.focus();
  }, [mode]);

  // menu Ações
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRootRef = useRef<HTMLDivElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [actionsMenuPosition, setActionsMenuPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);

  // ====== RESOLUÇÃO DOS GATES ======
  const _canCreate = canCreate ?? true;
  const _canEdit   = (row?: T) =>
    typeof canEdit === "function" ? canEdit(row) : (canEdit ?? true);
  const _canDelete = (row?: T) =>
    typeof canDelete === "function" ? canDelete(row) : (canDelete ?? true);

  // Evita race condition em buscas rápidas
  const abortRef = useRef<AbortController | null>(null);

  const filtered = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rows, search]);

  const visibleRows = useMemo(() => {
    if (!sortState) return filtered;

    const col = columns.find((item) => String(item.key) === sortState.key);
    if (!col) return filtered;

    const direction = sortState.direction === "asc" ? 1 : -1;

    return filtered
      .map((row, index) => ({ row, index }))
      .sort((current, next) => {
        const currentValue = col.sortAccessor
          ? col.sortAccessor(current.row)
          : (current.row as any)[col.key as string];
        const nextValue = col.sortAccessor
          ? col.sortAccessor(next.row)
          : (next.row as any)[col.key as string];

        if (col.sortCompare) {
          return (
            col.sortCompare(currentValue, nextValue, sortState.direction) ||
            current.index - next.index
          );
        }

        return (
          defaultCompare(currentValue, nextValue) * direction ||
          current.index - next.index
        );
      })
      .map((item) => item.row);
  }, [columns, filtered, sortState]);

  const pagedRows = useMemo(() => {
    if (pageSize === 0) return visibleRows;
    const start = (page - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [page, pageSize, visibleRows]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, search, sortState]);

  useEffect(() => {
    if (pageSize === 0) {
      if (page !== 1) setPage(1);
      return;
    }

    const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
    if (page > totalPages) setPage(totalPages);
  }, [page, pageSize, visibleRows.length]);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;

    try {
      setLoading(true);
      setError(null);
      const data = await fetchAll({ search });
      if (!ctl.signal.aborted) {
        setRows(data);
        setHasInitialLoad(true);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(String(e?.message ?? e));
    } finally {
      if (abortRef.current === ctl) setLoading(false);
    }
  }, [fetchAll, search]);

  useEffect(() => {
    const t = setTimeout(() => load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  // mantém seleção válida ao filtrar
  useEffect(() => {
    if (selected) {
      const id = idOf(selected);
      if (!visibleRows.some((r) => idOf(r) === id)) setSelected(visibleRows[0]);
    }
  }, [visibleRows, selected, idOf]);

  function toggleMode() {
    const mayToggle = _canCreate || (selected ? _canEdit(selected) : false);
    if (!mayToggle) return;
    if (mode === "grid") {
      pendingFormFocus.current = document.activeElement;
      setMode("form");
    } else returnToGrid();
  }

  function openCreate() {
    if (!_canCreate) return;
    pendingFormFocus.current = document.activeElement;
    setSelected(undefined);
    setMode("form");
  }
  function openEdit(row: T) {
    if (!_canEdit(row)) return;
    pendingFormFocus.current = document.activeElement;
    setSelected(row);
    setMode("form");
  }
  function rowKeyDown(event: React.KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (
      event.defaultPrevented || event.target !== event.currentTarget ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.nativeEvent.isComposing || loading || confirmOpen || deleteInFlight.current
    ) return;
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (event.repeat) return;
    setSelected(row);
    if (event.key === "Enter") openEdit(row);
  }
  function returnToGrid() {
    const active = document.activeElement;
    pendingGridFocus.current = formRegionRef.current?.contains(active) ||
      active === document.body || !active?.isConnected ? active ?? document.body : null;
    setMode("grid");
  }
  function cancelForm() {
    setSelected(undefined);
    returnToGrid();
  }

  async function submitForm(payload: any, id?: Id) {
    try {
      setSubmitting(true);
      setError(null);
      if (id !== undefined && id !== null) {
        if (!_canEdit(selected)) throw new Error("Sem permissão para editar.");
        await updateItem(id, payload as TUpdate);
      } else {
        if (!_canCreate) throw new Error("Sem permissão para incluir.");
        await createItem(payload as TCreate);
      }
      await load();
      returnToGrid();
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDeleteRow(row: T) {
    if (deleteInFlight.current || !_canDelete(row)) return;
    const id = idOf(row);
    setConfirmMsg(`Excluir registro ${String(id)}? Esta ação não poderá ser desfeita.`);
    setDeleteTarget({ row, id });
    setConfirmOpen(true);
  }

  async function confirmDelete() {
    if (!confirmOpen || !deleteTarget || deleteInFlight.current) return;
    if (!_canDelete(deleteTarget.row)) {
      setError("Sem permissão para excluir.");
      setConfirmOpen(false);
      setDeleteTarget(null);
      return;
    }
    deleteInFlight.current = true;
    setDeleting(true);
    try {
      setError(null);
      await deleteItem(deleteTarget.id);
      await load();
      setConfirmOpen(false);
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setConfirmOpen(false);
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function cancelDelete() {
    if (!deleteInFlight.current) {
      setConfirmOpen(false);
      setDeleteTarget(null);
    }
  }

  function moveSelection(step: number) {
    if (!selected || visibleRows.length === 0) return;
    const idx = visibleRows.findIndex((r) => idOf(r) === idOf(selected));
    const nextIdx = Math.min(Math.max(idx + step, 0), visibleRows.length - 1);
    const next = visibleRows[nextIdx];
    if (next && idOf(next) !== idOf(selected)) {
      setSelected(next);
      const el = document.getElementById(`row-${String(idOf(next))}`);
      el?.scrollIntoView({ block: "nearest" });
    }
  }

  function toggleSort(col: Column<T>) {
    if (!col.sortable) return;

    const key = String(col.key);
    setSortState((current) => {
      if (current?.key !== key) return { key, direction: "asc" };
      if (current.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  }

  const mayToggleButton = _canCreate || (selected ? _canEdit(selected) : false);

  // === Ações (menu) ===
  const actions = useMemo(
    () => (actionsForRow ? actionsForRow(selected) : []),
    [actionsForRow, selected]
  );

  const screenTitle = exportTitle || title || "Cadastro";
  const fileName = exportFileName || slugFileName(screenTitle);

  const exportColumns = useMemo<ExportColumn<T>[]>(
    () =>
      columns.map((column) => ({
        key: String(column.key),
        header: column.header,
        field: column.render ? undefined : (column.key as keyof T),
        cell: column.render
          ? (row: T, rowIndex: number) => column.render?.(row, rowIndex)
          : undefined,
        align: column.align,
        thClassName: column.thClassName,
        tdClassName: column.tdClassName,
        width: column.width,
        overflow: column.overflow,
      })),
    [columns],
  );

  const exportOptions = useMemo(
    () => ({
      filename: fileName,
      mapCell: (value: unknown) => exportCellToText(value),
    }),
    [fileName],
  );

  const handleExportExcel = useCallback(() => {
    exportToXLSX(exportColumns, visibleRows, {
      ...exportOptions,
      sheetName: screenTitle,
    });
  }, [exportColumns, exportOptions, screenTitle, visibleRows]);

  const handleExportPdf = useCallback(() => {
    exportToPDF(exportColumns, visibleRows, {
      ...exportOptions,
      pdf: {
        title: screenTitle,
        orientation: "landscape",
        fontSize: 8,
      },
    });
  }, [exportColumns, exportOptions, screenTitle, visibleRows]);

  const updateActionsMenuPosition = useCallback(() => {
    const anchor = actionsRootRef.current;
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const menuWidth = 224;
    const margin = 8;
    const estimatedHeight = Math.min(280, Math.max(44, actions.length * 40));
    const topBelow = rect.bottom + margin;
    const top =
      topBelow + estimatedHeight > window.innerHeight - margin
        ? Math.max(margin, rect.top - estimatedHeight - margin)
        : topBelow;
    const left = Math.max(
      margin,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - margin),
    );

    setActionsMenuPosition({ left, top });
  }, [actions.length]);

  useEffect(() => {
    if (!actionsOpen) return;
    updateActionsMenuPosition();

    window.addEventListener("resize", updateActionsMenuPosition);
    window.addEventListener("scroll", updateActionsMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateActionsMenuPosition);
      window.removeEventListener("scroll", updateActionsMenuPosition, true);
    };
  }, [actionsOpen, updateActionsMenuPosition]);

  // fecha menu ao clicar fora
  useEffect(() => {
    if (!actionsOpen) return;
    const onDocClick = (ev: MouseEvent) => {
      const el = ev.target as Node;
      if (
        actionsMenuRef.current?.contains(el) ||
        actionsRootRef.current?.contains(el)
      ) return;
      setActionsOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [actionsOpen]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-neutral-800 dark:text-neutral-100">
      {title && <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>}

      {error && hasInitialLoad && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/30 dark:text-red-200">
          {error}
        </div>
      )}

      {mode === "grid" && (
        <section ref={gridRegionRef} tabIndex={-1} aria-label={`Grade: ${title || "Registros"}`}
          className="flex min-h-[420px] flex-1 flex-col gap-3 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pilar-green">
          {!hasInitialLoad && loading ? (
            <div className="relative min-h-[420px] flex-1 rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900/35">
              <ContentLoader open label={`Carregando ${screenTitle.toLowerCase()}...`} />
            </div>
          ) : !hasInitialLoad && error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 shadow-sm dark:border-red-900/50 dark:bg-red-900/30 dark:text-red-200">
              <p className="font-semibold">Nao foi possivel carregar os dados.</p>
              <p className="mt-1">{error}</p>
              <button
                type="button"
                onClick={load}
                className="mt-4 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm transition-colors hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100 dark:hover:bg-red-900/40"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
          <div className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/25 sm:flex-row sm:items-center sm:justify-between">
            <input
              className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none transition-colors duration-150 placeholder:text-neutral-400 focus:border-pilar-green focus:ring-2 focus:ring-pilar-green/35 dark:border-neutral-600 dark:bg-pilar-default-bg-dark dark:text-neutral-100 dark:placeholder:text-neutral-500 sm:max-w-lg"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar"
            />
            <div className="text-sm text-neutral-500 dark:text-neutral-400">
              {visibleRows.length} registro(s)
            </div>
          </div>

          {/* toolbar */}
          <div
            className="relative flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-2 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/25 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-wrap gap-2">
              {mayToggleButton && (
                <IconButton onClick={toggleMode} title={mode === "grid" ? "Ir para formulário" : "Ir para grade"}>
                  {mode === "grid" ? <EditNoteIcon/> : <TableRowsIcon/>}
                </IconButton>
              )}

              <IconButton onClick={openCreate} title="Incluir" variant="green" disabled={!_canCreate}>
                <AddIcon/>
              </IconButton>

              <IconButton
                onClick={() => selected && confirmDeleteRow(selected)}
                disabled={!selected || !_canDelete(selected)}
                title="Excluir"
                variant="danger"
              >
                <DeleteIcon/>
              </IconButton>

              <IconButton onClick={() => moveSelection(-1)} disabled={!selected || visibleRows.length <= 1} title="Anterior">
                <ChevronLeftIcon/>
              </IconButton>
              <IconButton onClick={() => moveSelection(1)} disabled={!selected || visibleRows.length <= 1} title="Próximo">
                <ChevronRightIcon/>
              </IconButton>
            </div>

            {/* ===== Botão AÇÕES + dropdown ===== */}
            {actions.length > 0 && (
              <div ref={actionsRootRef} className="relative">
            <IconButton
              onClick={() => {
                updateActionsMenuPosition();
                setActionsOpen((v) => !v);
              }}
              variant="primary"
              title="Ações"
              disabled={
                actions.length === 0 ||
                (!selected && actions.every((action) => !action.allowWithoutSelection))
              }
            >
              <BoltIcon />
            </IconButton>
              </div>
            )}

            <ExportButtons
              onExcel={handleExportExcel}
              onPDF={handleExportPdf}
              disabled={visibleRows.length === 0 || loading}
              className="sm:ml-auto"
              excelTitle="Exportar Excel"
              pdfTitle="Exportar PDF"
            />

            {actionsOpen && actions.length > 0 && (
              <div
                ref={actionsMenuRef}
                className="fixed z-50 w-56 rounded-xl border border-neutral-200 bg-white text-neutral-700 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                style={actionsMenuPosition ?? undefined}
              >
                {actions.map((a) => (
                  <button
                    key={a.key}
                    className={[
                      "w-full px-3 py-2 text-left text-sm transition-colors",
                      a.disabled
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    ].join(" ")}
                    onClick={async () => {
                      if ((!selected && !a.allowWithoutSelection) || a.disabled) return;
                      await a.onClick(selected as T);
                      setActionsOpen(false);
                    }}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900/20">
            <ContentLoader open={loading} label="Atualizando dados..." />
          {visibleRows.length === 0 ? (
            <div className="min-h-0 flex-1 overflow-auto p-4">
              <EmptyState
                action={
                  _canCreate ? (
                    <IconButton onClick={openCreate} variant="primary">
                      Novo
                    </IconButton>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <p id={rowKeyboardHelpId} className="sr-only">Use Tab para percorrer as linhas, Espaço para selecionar e Enter para editar quando permitido.</p>
              <table aria-label={title || "Registros"} aria-describedby={rowKeyboardHelpId}
                className="min-w-full text-sm text-neutral-700 dark:text-neutral-200">
                <thead className="sticky top-0 z-10 bg-neutral-100 text-left text-neutral-700 dark:bg-neutral-800/95 dark:text-neutral-200">
                  <tr>
                    {columns.map((c) => {
                      const key = String(c.key);
                      const active = sortState?.key === key;
                      return (
                        <th
                          key={key}
                          className={`resize-x overflow-hidden border-b border-neutral-200 p-3 dark:border-neutral-700 ${alignToClass(c.align)} ${c.thClassName ?? ""}`}
                          style={{ width: c.width }}
                        >
                          <button
                            type="button"
                            disabled={!c.sortable}
                            onClick={() => toggleSort(c)}
                            className={`inline-flex min-w-0 items-center gap-1 text-left font-semibold ${
                              c.sortable ? "cursor-pointer hover:text-pilar-green" : "cursor-default"
                            } ${c.align === "right" ? "ml-auto" : c.align === "center" ? "mx-auto" : ""}`}
                            title={c.sortable ? "Clique para ordenar" : undefined}
                          >
                            <span className="truncate">{c.header}</span>
                            {c.sortable && (
                              <span className="grid place-items-center text-neutral-500 dark:text-neutral-400">
                                {active ? (
                                  sortState.direction === "asc" ? (
                                    <ArrowUpwardIcon sx={{ fontSize: 15 }} />
                                  ) : (
                                    <ArrowDownwardIcon sx={{ fontSize: 15 }} />
                                  )
                                ) : (
                                  <UnfoldMoreIcon sx={{ fontSize: 16 }} />
                                )}
                              </span>
                            )}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((row, idx) => {
                    const rowIndex = pageSize === 0 ? idx : (page - 1) * pageSize + idx;
                    const id = idOf(row);
                    const isSelected = selected ? idOf(selected) === id : false;
                    return (
                      <tr
                        id={`row-${String(id)}`}
                        key={String(id)}
                        tabIndex={0}
                        aria-selected={isSelected}
                        aria-describedby={rowKeyboardHelpId}
                        className={[
                          "cursor-pointer border-t border-neutral-200 dark:border-neutral-700",
                          "hover:bg-neutral-50 dark:hover:bg-neutral-800/70",
                          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pilar-green",
                          isSelected ? "bg-pilar-green/10 ring-1 ring-pilar-green/40 dark:bg-pilar-green/20 dark:ring-pilar-green/50" : "",
                        ].join(" ")}
                        onClick={() => setSelected(row)}
                        onKeyDown={(event) => rowKeyDown(event, row)}
                        onDoubleClick={() => (_canEdit(row) ? openEdit(row) : undefined)}
                      >
                        {columns.map((c) => {
                          const content = c.render ? c.render(row, rowIndex) : (row as any)[c.key];
                          const overflowClass =
                            c.overflow === "wrap" ? "whitespace-normal break-words" : "truncate";
                          return (
                            <td
                              key={String(c.key)}
                              className={`p-3 align-middle ${alignToClass(c.align)} ${c.tdClassName ?? ""}`}
                            >
                              <div className={`block max-w-full ${overflowClass}`}>
                                {content}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
            <PaginationBar
              total={visibleRows.length}
              page={page}
              pageSize={pageSize}
              loading={loading}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[10, 20, 50, 100, { value: 0, label: "Tudo" }]}
              className="border-t border-neutral-200 bg-neutral-50/90 dark:border-neutral-700 dark:bg-neutral-900/45"
            />
          </div>
            </>
          )}
        </section>
      )}

      {mode === "form" && (
        <section ref={formRegionRef} tabIndex={-1} aria-labelledby={formTitleId}
          className="min-h-0 overflow-auto rounded-xl border border-neutral-200 bg-white p-4 shadow-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pilar-green dark:border-neutral-700 dark:bg-neutral-900/35">
          <h2 id={formTitleId} className="mb-4 text-lg font-semibold">
            {selected ? `Editar: ${String(idOf(selected))}` : "Novo registro"}
          </h2>
          {renderForm({
            initial: selected,
            onCancel: cancelForm,
            onSubmit: submitForm,
            submitting,
            isEdit: Boolean(selected),
            maySubmit: selected ? _canEdit(selected) : _canCreate,
          })}
        </section>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar exclusão"
        message={confirmMsg}
        confirmText="Excluir"
        cancelText="Cancelar"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}

function alignToClass(align?: "left" | "center" | "right") {
  switch (align) {
    case "center":
      return "text-center";
    case "right":
      return "text-right";
    default:
      return "text-left";
  }
}

function defaultCompare(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return a - b;

  const aDate = toTime(a);
  const bDate = toTime(b);
  if (aDate != null && bDate != null) return aDate - bDate;

  const aString = a == null ? "" : String(a);
  const bString = b == null ? "" : String(b);
  return aString.localeCompare(bString, "pt-BR", {
    numeric: true,
    sensitivity: "base",
  });
}

function toTime(value: unknown): number | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.getTime();
  }

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
}

function slugFileName(value: string) {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "cadastro"
  );
}

function exportCellToText(value: unknown): string | number | null | undefined {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "Sim" : "Nao";
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (Array.isArray(value)) {
    return value
      .map((item) => exportCellToText(item))
      .filter((item) => item !== null && item !== undefined && item !== "")
      .join(" ");
  }
  if (React.isValidElement(value)) {
    const element = value as React.ReactElement<{ children?: React.ReactNode }>;
    return exportCellToText(element.props.children);
  }

  try {
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  } catch {
    return String(value);
  }
}
