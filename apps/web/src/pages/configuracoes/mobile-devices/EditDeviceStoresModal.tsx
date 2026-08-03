import CloseIcon from "@mui/icons-material/Close";
import { useEffect, useState } from "react";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import type { MobileDeviceDetail } from "./types";

const ADMIN_PERMISSION = "mobile-devices:administrar";

type Props = {
  open: boolean;
  device: MobileDeviceDetail | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: (storeIds: number[], reason: string) => void;
};

export default function EditDeviceStoresModal({
  open,
  device,
  loading,
  onCancel,
  onConfirm,
}: Props) {
  const [storeIds, setStoreIds] = useState<Array<number | string>>([]);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open || !device) return;
    setStoreIds(device.authorizedStores.map((store) => store.id));
    setReason("");
  }, [device, open]);

  if (!open || !device) return null;

  const normalizedStoreIds = Array.from(
    new Set(
      storeIds
        .map((storeId) => Number(storeId))
        .filter((storeId) => Number.isInteger(storeId) && storeId > 0),
    ),
  ).sort((left, right) => left - right);
  const normalizedReason = reason.trim();
  const canConfirm =
    normalizedStoreIds.length > 0 && normalizedReason.length >= 3;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div>
            <h2 className="text-base font-semibold">
              Alterar lojas autorizadas
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {device.name} • revisão {device.authorizationRevision}
            </p>
          </div>
          <button
            type="button"
            className="cursor-pointer rounded p-1 text-neutral-500 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-neutral-800"
            onClick={onCancel}
            disabled={loading}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
              Lojas autorizadas
            </div>
            <StoreMultiSelect
              permissionCode={ADMIN_PERMISSION}
              value={storeIds}
              onChange={setStoreIds}
              placeholder="Selecione uma ou mais lojas..."
              onlyActive
              autoSelectIfSingle={false}
              syncUrl={false}
            />
            {normalizedStoreIds.length === 0 && (
              <p className="mt-1 text-xs text-red-600">
                O dispositivo deve permanecer associado a pelo menos uma loja.
              </p>
            )}
          </div>

          <DefaultTextarea
            label="Justificativa"
            hint="Obrigatória, entre 3 e 300 caracteres."
            value={reason}
            maxLength={300}
            rows={3}
            disabled={loading}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-neutral-700">
          <button
            type="button"
            className="cursor-pointer rounded-md border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600 dark:hover:bg-neutral-800"
            onClick={onCancel}
            disabled={loading}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="cursor-pointer rounded-md bg-pilar-green px-3 py-2 text-sm font-semibold text-white hover:bg-pilar-green/90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canConfirm || loading}
            onClick={() => onConfirm(normalizedStoreIds, normalizedReason)}
          >
            {loading ? "Salvando..." : "Salvar alteração"}
          </button>
        </div>
      </div>
    </div>
  );
}
