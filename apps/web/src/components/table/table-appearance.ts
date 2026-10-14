// Shared PDT Connect table appearance, based on the Dashboard renderer.
export const tableStyles = {
  wrapper: "min-h-0 min-w-0 flex-1 overflow-auto border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900",
  table: "text-sm text-neutral-700 dark:text-neutral-200",
  header: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  headerCell: "border-b border-neutral-200 dark:border-neutral-700",
  row: "border-b border-neutral-100 dark:border-neutral-800",
  footerCell: "bg-gray-100 font-medium dark:bg-neutral-800",
  toolbar: "flex shrink-0 items-center justify-end gap-2",
} as const;

export function tableRowAppearance(_row: unknown, index: number) {
  return `${index % 2 ? "bg-neutral-50/60 dark:bg-neutral-800/25" : "bg-white dark:bg-neutral-900"} hover:bg-neutral-50 dark:hover:bg-neutral-800/70`;
}

/** Use with a flex parent and explicit column widths for Dashboard-style grids. */
export const pdtTableAppearance = {
  freeColumnWidths: true,
  wrapperClassName: tableStyles.wrapper,
  tableClassName: tableStyles.table,
  headerWrapperClassName: tableStyles.header,
  headerCellClassName: tableStyles.headerCell,
  rowBaseClassName: tableStyles.row,
  rowClassName: tableRowAppearance,
} as const;
