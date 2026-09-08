import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import { useAuth } from "../../../hooks/useAuth";
import { displaysApi } from "./api";
import DisplayProductListingPickerModal from "./DisplayProductListingPickerModal";
import type {
  DisplayProductListingAssignment,
  DisplayProductListingsResponse,
} from "./types";

type Props = {
  displayId: string;
  canEdit: boolean;
  canAdd: boolean;
};

function storeName(item: DisplayProductListingAssignment) {
  return (
    item.listing.store.storeName ||
    item.listing.store.description ||
    `Loja ${item.listing.storeId}`
  );
}

export default function DisplayProductListingsSection({
  displayId,
  canEdit,
  canAdd,
}: Props) {
  const { token } = useAuth();
  const [response, setResponse] =
    useState<DisplayProductListingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [removing, setRemoving] =
    useState<DisplayProductListingAssignment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setResponse(await displaysApi.listProductListings(token, displayId));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar as Listagens do Display.",
      );
    } finally {
      setLoading(false);
    }
  }, [displayId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function link(listingId: string) {
    setBusy(true);
    try {
      setResponse(
        await displaysApi.addProductListing(token, displayId, listingId),
      );
      setPickerOpen(false);
      toast.success("Listagem vinculada ao Display.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível vincular a Listagem.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: DisplayProductListingAssignment) {
    setBusy(true);
    try {
      setResponse(
        await displaysApi.toggleProductListing(
          token,
          displayId,
          item.id,
          !item.active,
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível alterar o status do vínculo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    if (!response) return;
    const target = index + direction;
    if (target < 0 || target >= response.items.length) return;
    const reordered = [...response.items];
    [reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ];
    setBusy(true);
    try {
      setResponse(
        await displaysApi.reorderProductListings(
          token,
          displayId,
          reordered.map((item) => item.id),
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível reordenar as Listagens.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      setResponse(
        await displaysApi.removeProductListing(token, displayId, removing.id),
      );
      toast.success("Vínculo removido do Display.");
      setRemoving(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível remover o vínculo.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <p className="py-6 text-sm text-neutral-500">Carregando Listagens...</p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-neutral-900/35">
        <div>
          <p className="text-sm font-semibold">Sequência de Listagens</p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            A ordem será utilizada futuramente pelo PDT Display.
          </p>
        </div>
        {canAdd ? (
          <DefaultButton
            disabled={busy}
            iconLeft={<AddIcon fontSize="small" />}
            onClick={() => setPickerOpen(true)}
            type="button"
          >
            Vincular Listagem
          </DefaultButton>
        ) : null}
      </div>

      {!response || response.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-600 dark:text-neutral-400">
          Nenhuma Listagem de Produtos vinculada a este Display.
        </div>
      ) : (
        <ol className="space-y-3">
          {response.items.map((item, index) => {
            const storeMismatch =
              response.displayStoreId !== null &&
              response.displayStoreId !== item.listing.storeId;
            return (
              <li
                className="grid gap-3 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 lg:grid-cols-[48px_minmax(0,1fr)_auto] lg:items-center dark:border-neutral-700 dark:bg-neutral-900/25"
                key={item.id}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pilar-green font-bold text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FormatListBulletedIcon className="text-pilar-green dark:text-emerald-300" />
                    <p className="truncate font-semibold">
                      {item.listing.description}
                    </p>
                    <Tag
                      className={
                        item.listing.status === "ACTIVE"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                          : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                      }
                    >
                      Listagem{" "}
                      {item.listing.status === "ACTIVE" ? "Ativa" : "Inativa"}
                    </Tag>
                    <Tag
                      className={
                        item.active
                          ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200"
                          : "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                      }
                    >
                      Vínculo {item.active ? "ativo" : "inativo"}
                    </Tag>
                  </div>
                  <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-200">
                    {storeName(item)} · {item.listing.productCount}{" "}
                    {item.listing.productCount === 1 ? "produto" : "produtos"} ·{" "}
                    {item.listing.highlightCount} em Destaque
                  </p>
                  {item.listing.status === "INACTIVE" ? (
                    <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      Esta Listagem foi inativada, mas o vínculo foi preservado.
                    </p>
                  ) : null}
                  {storeMismatch ? (
                    <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      A Loja desta Listagem é diferente da Loja configurada no
                      Display.
                    </p>
                  ) : null}
                </div>
                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-1 lg:justify-end">
                    <ActionButton
                      disabled={busy || index === 0}
                      label="Mover para cima"
                      onClick={() => void move(index, -1)}
                    >
                      <ArrowUpwardIcon fontSize="small" />
                    </ActionButton>
                    <ActionButton
                      disabled={busy || index === response.items.length - 1}
                      label="Mover para baixo"
                      onClick={() => void move(index, 1)}
                    >
                      <ArrowDownwardIcon fontSize="small" />
                    </ActionButton>
                    <button
                      className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-600 dark:hover:bg-neutral-800"
                      disabled={busy}
                      onClick={() => void toggle(item)}
                      type="button"
                    >
                      {item.active ? "Desativar" : "Ativar"}
                    </button>
                    <ActionButton
                      danger
                      disabled={busy}
                      label="Remover vínculo"
                      onClick={() => setRemoving(item)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </ActionButton>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      {pickerOpen ? (
        <DisplayProductListingPickerModal
          displayId={displayId}
          onClose={() => {
            if (!busy) setPickerOpen(false);
          }}
          onSelect={(listingId) => void link(listingId)}
          open
          saving={busy}
        />
      ) : null}

      <ConfirmModal
        confirmLabel="Remover vínculo"
        confirmTone="danger"
        loading={busy}
        message={`A Listagem “${removing?.listing.description ?? ""}” será removida somente deste Display. A Listagem, seus produtos e vínculos com outros Displays serão preservados.`}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
        open={Boolean(removing)}
        title="Remover Listagem do Display?"
      />
    </div>
  );
}

function ActionButton({
  children,
  danger = false,
  disabled,
  label,
  onClick,
}: {
  children: React.ReactNode;
  danger?: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "border-red-300 text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
          : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
      }`}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}
