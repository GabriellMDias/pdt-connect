import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import { useCallback, useEffect, useRef, useState } from "react";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import PaginationBar from "../../../components/table/PaginationBar";
import { useAuth } from "../../../hooks/useAuth";
import { displaysApi } from "./api";
import type { AvailableDisplayProductListingsResponse } from "./types";

type Props = {
  displayId: string;
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onSelect: (listingId: string) => void;
};

const PAGE_SIZE = 10;

function storeName(store: {
  id: number;
  storeName: string | null;
  description: string | null;
}) {
  return store.storeName || store.description || `Loja ${store.id}`;
}

export default function DisplayProductListingPickerModal({
  displayId,
  open,
  saving,
  onClose,
  onSelect,
}: Props) {
  const { token } = useAuth();
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [response, setResponse] =
    useState<AvailableDisplayProductListingsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!open) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const next = await displaysApi.listAvailableProductListings(
        token,
        displayId,
        { description: search || undefined, page, pageSize: PAGE_SIZE },
        controller.signal,
      );
      setResponse(next);
      const totalPages = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (page > totalPages) setPage(totalPages);
    } catch (loadError) {
      const current = loadError as { name?: string; message?: string };
      if (current.name !== "AbortError") {
        setResponse(null);
        setError(current.message ?? "Não foi possível consultar as Listagens.");
      }
    } finally {
      if (controllerRef.current === controller) setLoading(false);
    }
  }, [displayId, open, page, search, token]);

  useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load]);

  if (!open) return null;

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      role="dialog"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-pilar-default-bg-light shadow-2xl dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div>
            <h2 className="font-semibold">Vincular Listagem</h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Somente Listagens ativas e ainda não vinculadas são exibidas.
            </p>
          </div>
          <button
            aria-label="Fechar"
            className="cursor-pointer text-neutral-500 hover:text-neutral-800 disabled:opacity-50 dark:hover:text-white"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(draftSearch.trim());
              setPage(1);
            }}
          >
            <div className="flex-1">
              <DefaultInput
                label="Pesquisar pela descrição"
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
              />
            </div>
            <DefaultButton
              disabled={loading}
              iconLeft={<SearchIcon fontSize="small" />}
              type="submit"
            >
              Pesquisar
            </DefaultButton>
          </form>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              {error}
              <button
                className="ml-2 cursor-pointer font-semibold underline"
                onClick={() => void load()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : null}

          <div className="space-y-2">
            {loading && !response ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                Consultando Listagens...
              </p>
            ) : response?.items.length ? (
              response.items.map((listing) => {
                const storeMismatch =
                  response.displayStoreId !== null &&
                  response.displayStoreId !== listing.storeId;
                return (
                  <div
                    className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-neutral-900/35"
                    key={listing.id}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {listing.description}
                      </p>
                      <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                        {storeName(listing.store)} · {listing.productCount}{" "}
                        {listing.productCount === 1 ? "produto" : "produtos"}
                      </p>
                      {storeMismatch ? (
                        <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                          Loja diferente da configurada no Display.
                        </p>
                      ) : null}
                    </div>
                    <DefaultButton
                      disabled={saving}
                      onClick={() => onSelect(listing.id)}
                      type="button"
                    >
                      Vincular
                    </DefaultButton>
                  </div>
                );
              })
            ) : !loading && !error ? (
              <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-600 dark:text-neutral-400">
                Nenhuma Listagem ativa disponível para vinculação.
              </div>
            ) : null}
          </div>
        </div>

        {response ? (
          <div className="border-t border-neutral-200 px-4 pb-3 dark:border-neutral-700">
            <PaginationBar
              loading={loading}
              onPageChange={setPage}
              onPageSizeChange={() => undefined}
              page={response.page}
              pageSize={response.pageSize}
              pageSizeOptions={[PAGE_SIZE]}
              total={response.total}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
