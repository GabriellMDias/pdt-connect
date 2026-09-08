import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import PermMediaIcon from "@mui/icons-material/PermMedia";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import DefaultButton from "../../../components/inputs/DefaultButton";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { displayMediaApi } from "./api";
import { formatDateTime } from "./presentation";
import type { DisplayMediaPlaylistSummary } from "./types";

const VIEW_PERMISSION = "display-media:consultar";
const MANAGE_PERMISSION = "display-media:gerenciar";
const PAGE_SIZE = 20;

export default function MediaPlaylistsPage() {
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const [rows, setRows] = useState<DisplayMediaPlaylistSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [playlistToDelete, setPlaylistToDelete] =
    useState<DisplayMediaPlaylistSummary | null>(null);
  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canManage =
    userId === 0 || hasPermission(permissionBag, MANAGE_PERMISSION);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await displayMediaApi.listPlaylists(
        token,
        page,
        PAGE_SIZE,
      );
      setRows(response.items);
      setTotal(response.total);
    } catch (error) {
      setRows([]);
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível consultar as playlists.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = useMemo<Column<DisplayMediaPlaylistSummary>[]>(
    () => [
      {
        key: "title",
        header: "Título",
        sortable: true,
        cell: (row) => (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pilar-green/10 text-pilar-green dark:bg-emerald-400/10 dark:text-emerald-300">
              <PermMediaIcon fontSize="small" />
            </span>
            <span className="font-semibold">{row.title}</span>
          </div>
        ),
      },
      {
        key: "itemCount",
        header: "Mídias",
        width: 130,
        sortable: true,
        field: "itemCount",
        cell: (row) =>
          `${row.itemCount} ${row.itemCount === 1 ? "item" : "itens"}`,
      },
      {
        key: "defaultDisplaySeconds",
        header: "Tempo de exibição",
        width: 190,
        sortable: true,
        field: "defaultDisplaySeconds",
        cell: (row) => `${row.defaultDisplaySeconds} s por item`,
      },
      {
        key: "updatedAt",
        header: "Última alteração",
        width: 220,
        sortable: true,
        field: "updatedAt",
        cell: (row) => formatDateTime(row.updatedAt),
      },
      {
        key: "actions",
        header: "Ações",
        width: canManage ? 230 : 140,
        cell: (row) => (
          <div className="flex items-center gap-2">
            <button
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
              onClick={(event) => {
                event.stopPropagation();
                navigate(`/configuracoes/display-media/playlists/${row.id}`);
              }}
              type="button"
            >
              {canManage ? (
                <EditIcon fontSize="small" />
              ) : (
                <VisibilityIcon fontSize="small" />
              )}
              {canManage ? "Editar" : "Visualizar"}
            </button>
            {canManage ? (
              <button
                aria-label={`Excluir ${row.title}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
                onClick={(event) => {
                  event.stopPropagation();
                  setPlaylistToDelete(row);
                }}
                type="button"
              >
                <DeleteOutlineIcon fontSize="small" />
                Excluir
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage, navigate],
  );

  async function confirmDelete() {
    if (!playlistToDelete) return;
    setDeleting(true);
    try {
      await displayMediaApi.deletePlaylist(playlistToDelete.id, token);
      toast.success(
        "Playlist excluída. As mídias armazenadas foram preservadas.",
      );
      setPlaylistToDelete(null);
      if (rows.length === 1 && page > 1) setPage((current) => current - 1);
      else await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir a playlist.",
      );
    } finally {
      setDeleting(false);
    }
  }

  const content = (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col gap-4 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <section className="flex flex-none flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div>
          <h2 className="text-lg font-semibold">Playlists cadastradas</h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Organize imagens e vídeos na sequência que será usada futuramente
            pelos Displays.
          </p>
        </div>
        <div className="flex gap-2">
          <DefaultButton
            className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            disabled={loading}
            iconLeft={<RefreshIcon fontSize="small" />}
            onClick={() => void load()}
            type="button"
            variant="secondary"
          >
            Atualizar
          </DefaultButton>
          {canManage ? (
            <DefaultButton
              className="text-sm"
              iconLeft={<AddIcon fontSize="small" />}
              onClick={() =>
                navigate("/configuracoes/display-media/playlists/nova")
              }
              type="button"
            >
              Criar playlist
            </DefaultButton>
          ) : null}
        </div>
      </section>

      <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <SimpleTable
          columns={columns}
          data={rows}
          emptyMessage="Nenhuma playlist cadastrada."
          getRowKey={(row) => row.id}
          loading={loading}
          onRowClick={(row) =>
            navigate(`/configuracoes/display-media/playlists/${row.id}`)
          }
          onRowKeyDown={(row, _index, event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              navigate(`/configuracoes/display-media/playlists/${row.id}`);
            }
          }}
          rowClassName={() =>
            "cursor-pointer text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
          }
          rowTabIndex={() => 0}
          stickyHeader
          tableClassName="min-w-[950px] w-full border-collapse text-left text-sm"
          wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
          headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
        />
      </div>

      <footer className="flex flex-none items-center justify-between text-sm text-neutral-600 dark:text-neutral-300">
        <span>
          {total} playlist{total === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-2">
          <button
            className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
            type="button"
          >
            Anterior
          </button>
          <span>
            Página {page} de {totalPages}
          </span>
          <button
            className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((current) => current + 1)}
            type="button"
          >
            Próxima
          </button>
        </div>
      </footer>

      <ConfirmModal
        confirmLabel="Excluir playlist"
        confirmTone="danger"
        loading={deleting}
        message={`A playlist “${playlistToDelete?.title ?? ""}” será excluída. Os arquivos de mídia continuarão disponíveis para reutilização.`}
        onCancel={() => setPlaylistToDelete(null)}
        onConfirm={() => void confirmDelete()}
        open={Boolean(playlistToDelete)}
        title="Excluir playlist?"
      />
    </div>
  );

  return (
    <Layout title="Playlists de Mídia">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
