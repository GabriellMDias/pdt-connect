type Props = {
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;

  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;

  pageSizeOptions?: PageSizeOption[];
  className?: string;
};

type PageSizeOption =
  | number
  | {
      value: number;
      label: string;
    };

function normalizePageSizeOption(option: PageSizeOption) {
  if (typeof option === "number") {
    return {
      value: option,
      label: option === 0 ? "Tudo" : String(option),
    };
  }

  return option;
}

export default function PaginationBar({
  total,
  page,
  pageSize,
  loading = false,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  className,
}: Props) {
  const showAll = pageSize === 0;
  const totalPages = showAll
    ? 1
    : Math.max(1, Math.ceil((total || 0) / (pageSize || 1)));
  const showingStart =
    total === 0 ? 0 : showAll ? 1 : (page - 1) * pageSize + 1;
  const showingEnd = showAll ? total : Math.min(page * pageSize, total);

  return (
    <div
      className={`flex flex-col gap-2 p-2 sm:flex-row sm:items-center sm:justify-between ${
        className || ""
      }`}
    >
      <span className="min-w-0 text-sm text-gray-600 dark:text-neutral-300">
        {loading ? "Carregando..." : `${total} resultados`}
        {total > 0 && (
          <span className="ml-2 text-gray-400 dark:text-neutral-500">(mostrando {showingStart}–{showingEnd})</span>
        )}
      </span>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onPageSizeChange && (
          <>
            <label className="text-sm text-gray-500 dark:text-neutral-400">Itens por página</label>
            <select
              className="cursor-pointer rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((option) => {
                const normalized = normalizePageSizeOption(option);
                return (
                  <option key={normalized.value} value={normalized.value}>
                    {normalized.label}
                  </option>
                );
              })}
            </select>
          </>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            className="cursor-pointer rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            onClick={() => onPageChange(page - 1)}
            disabled={showAll || page <= 1 || loading}
          >
            Anterior
          </button>
          <span className="text-sm text-gray-600 dark:text-neutral-300">
            Página {page} de {totalPages}
          </span>
          <button
            className="cursor-pointer rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            onClick={() => onPageChange(page + 1)}
            disabled={showAll || page >= totalPages || loading}
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}

