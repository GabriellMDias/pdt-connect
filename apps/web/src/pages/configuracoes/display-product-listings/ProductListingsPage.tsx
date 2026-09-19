import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import ContentLoader from "../../../components/loading/ContentLoader";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { displayProductListingsApi } from "./api";
import type { ProductListingSummary } from "./types";

const VIEW_PERMISSIONS = ["display-product-listings:consultar", "displays:consultar"];
const MANAGE_PERMISSIONS = ["display-product-listings:gerenciar", "displays:editar"];
const PAGE_SIZE = 20;

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("pt-BR");
}

export default function ProductListingsPage() {
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const [rows, setRows] = useState<ProductListingSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toDelete, setToDelete] = useState<ProductListingSummary | null>(null);
  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canManage =
    userId === 0 || MANAGE_PERMISSIONS.some((code) => hasPermission(permissionBag, code));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await displayProductListingsApi.list(token, {
        page,
        pageSize: PAGE_SIZE,
      });
      setRows(response.items);
      setTotal(response.total);
    } catch (loadError) {
      setRows([]);
      const message =
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível consultar as listagens.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [page, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await displayProductListingsApi.remove(toDelete.id, token);
      toast.success("Listagem excluída.");
      setToDelete(null);
      if (rows.length === 1 && page > 1) setPage((current) => current - 1);
      else await load();
    } catch (deleteError) {
      toast.error(
        deleteError instanceof Error
          ? deleteError.message
          : "Não foi possível excluir a listagem.",
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<Column<ProductListingSummary>[]>(
    () => [
      {
        key: "description",
        header: "Descrição",
        sortable: true,
        field: "description",
        width: 330,
        cell: (row) => (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pilar-green/10 text-pilar-green dark:bg-emerald-400/10 dark:text-emerald-300">
              <FormatListBulletedIcon fontSize="small" />
            </span>
            <span className="font-semibold">{row.description}</span>
          </div>
        ),
      },
      {
        key: "store",
        header: "Loja",
        width: 250,
        cell: (row) => (
          <div>
            <p className="font-medium">
              {row.store.storeName ||
                row.store.description ||
                `Loja ${row.storeId}`}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              ID {row.storeId}
            </p>
          </div>
        ),
      },
      {
        key: "status",
        header: "Situação",
        width: 130,
        cell: (row) => (
          <Tag
            className={
              row.status === "ACTIVE"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                : "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
            }
          >
            {row.status === "ACTIVE" ? "Ativo" : "Inativo"}
          </Tag>
        ),
      },
      {
        key: "productCount",
        header: "Produtos",
        width: 140,
        field: "productCount",
        sortable: true,
        cell: (row) =>
          `${row.productCount} produto${row.productCount === 1 ? "" : "s"}`,
      },
      {
        key: "updatedAt",
        header: "Última alteração",
        width: 210,
        field: "updatedAt",
        sortable: true,
        cell: (row) => formatDateTime(row.updatedAt),
      },
      {
        key: "actions",
        header: "Ações",
        width: canManage ? 230 : 140,
        cell: (row) => (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
              onClick={(event) => {
                event.stopPropagation();
                navigate(`/configuracoes/display-product-listings/${row.id}`);
              }}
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
                type="button"
                aria-label={`Excluir ${row.description}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
                onClick={(event) => {
                  event.stopPropagation();
                  setToDelete(row);
                }}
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

  const content = (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col gap-4 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <section className="flex flex-none flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div>
          <h2 className="text-lg font-semibold">Listagens cadastradas</h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Organize os produtos e destaques que serão associados aos Displays
            futuramente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DefaultButton
            type="button"
            variant="secondary"
            className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            iconLeft={<RefreshIcon fontSize="small" />}
            disabled={loading}
            onClick={() => void load()}
          >
            Atualizar
          </DefaultButton>
          {canManage ? (
            <DefaultButton
              type="button"
              className="text-sm"
              iconLeft={<AddIcon fontSize="small" />}
              onClick={() =>
                navigate("/configuracoes/display-product-listings/nova")
              }
            >
              Criar listagem
            </DefaultButton>
          ) : null}
        </div>
      </section>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <ContentLoader open={loading} label="Consultando listagens..." />
        <SimpleTable
          columns={columns}
          data={rows}
          loading={false}
          emptyMessage={error ?? "Nenhuma listagem de produtos cadastrada."}
          getRowKey={(row) => row.id}
          stickyHeader
          onRowClick={(row) =>
            navigate(`/configuracoes/display-product-listings/${row.id}`)
          }
          onRowKeyDown={(row, _index, event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              navigate(`/configuracoes/display-product-listings/${row.id}`);
            }
          }}
          rowTabIndex={() => 0}
          wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
          tableClassName="min-w-[1200px] w-full border-collapse text-left text-sm"
          headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
          rowClassName={() =>
            "cursor-pointer text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
          }
        />
      </div>

      <PaginationBar
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />

      <ConfirmModal
        open={Boolean(toDelete)}
        title="Excluir listagem?"
        message={`A listagem “${toDelete?.description ?? ""}” e suas seleções serão excluídas. Os produtos do VRMaster não serão alterados.`}
        confirmLabel="Excluir listagem"
        confirmTone="danger"
        loading={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );

  return (
    <Layout title="Listagens de Produtos">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSIONS}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
