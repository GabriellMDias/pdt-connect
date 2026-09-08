import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import { fieldControlBaseClass } from "../../../components/inputs/styles";
import { displayMediaApi } from "./api";
import MediaThumbnail from "./MediaThumbnail";
import { formatBytes } from "./presentation";
import type { DisplayMedia } from "./types";

type Props = {
  open: boolean;
  token?: string | null;
  onClose: () => void;
  onAdd: (media: DisplayMedia) => Promise<void>;
};

export default function MediaLibraryModal({
  open,
  token,
  onClose,
  onAdd,
}: Props) {
  const [media, setMedia] = useState<DisplayMedia[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    void displayMediaApi
      .listMedia(token, page, 24)
      .then((response) => {
        if (!active) return;
        setMedia(response.items);
        setTotal(response.total);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível consultar as mídias.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, page, token]);

  useEffect(() => {
    if (open) {
      setPage(1);
      setSearch("");
    }
  }, [open]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    if (!term) return media;
    return media.filter((item) =>
      item.originalName.toLocaleLowerCase("pt-BR").includes(term),
    );
  }, [media, search]);

  if (!open) return null;

  async function handleAdd(item: DisplayMedia) {
    setAddingId(item.id);
    try {
      await onAdd(item);
      toast.success(`${item.originalName} adicionado à sequência.`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível adicionar a mídia.",
      );
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !addingId) onClose();
      }}
      role="dialog"
    >
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-800 shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
        <header className="flex items-start justify-between gap-4 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div>
            <h2 className="text-lg font-semibold">
              Reutilizar mídia cadastrada
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Adicione um arquivo já armazenado sem fazer um novo upload.
            </p>
          </div>
          <button
            aria-label="Fechar"
            className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            disabled={Boolean(addingId)}
            onClick={onClose}
            type="button"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              fontSize="small"
            />
            <input
              autoFocus
              className={`${fieldControlBaseClass} pl-10`}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar pelo nome do arquivo"
              value={search}
            />
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            A busca considera os arquivos exibidos nesta página.
          </p>
        </div>

        <div className="min-h-52 flex-1 overflow-y-auto p-4">
          {loading ? (
            <p className="py-12 text-center text-sm text-neutral-500">
              Carregando mídias...
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-neutral-500">
              Nenhuma mídia encontrada.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <article
                  className="flex min-w-0 gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-700"
                  key={item.id}
                >
                  <MediaThumbnail className="h-20 w-28 shrink-0" media={item} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p
                      className="truncate text-sm font-semibold"
                      title={item.originalName}
                    >
                      {item.originalName}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {item.type === "IMAGE" ? "Imagem" : "Vídeo"} ·{" "}
                      {formatBytes(item.sizeBytes)}
                    </p>
                    <DefaultButton
                      className="mt-auto self-start px-3 py-1.5 text-xs"
                      disabled={Boolean(addingId)}
                      iconLeft={<AddIcon fontSize="small" />}
                      onClick={() => void handleAdd(item)}
                      type="button"
                    >
                      {addingId === item.id ? "Adicionando..." : "Adicionar"}
                    </DefaultButton>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm dark:border-neutral-700">
          <span>
            {total} mídia{total === 1 ? "" : "s"} cadastrada
            {total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2">
            <button
              className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-600"
              disabled={page <= 1 || loading || Boolean(addingId)}
              onClick={() => setPage((current) => current - 1)}
              type="button"
            >
              Anterior
            </button>
            <span>
              Página {page} de {Math.max(1, Math.ceil(total / 24))}
            </span>
            <button
              className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-600"
              disabled={
                page >= Math.ceil(total / 24) || loading || Boolean(addingId)
              }
              onClick={() => setPage((current) => current + 1)}
              type="button"
            >
              Próxima
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
