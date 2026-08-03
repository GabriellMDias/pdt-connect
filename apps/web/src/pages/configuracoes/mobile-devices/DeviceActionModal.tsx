import CloseIcon from "@mui/icons-material/Close";
import { useEffect, useMemo, useState } from "react";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import type { MobileDeviceDetail } from "./types";

export type DeviceActionKind = "revoke" | "authorize" | "revoke-sessions";

type Props = {
  open: boolean;
  action: DeviceActionKind;
  device: MobileDeviceDetail | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
};

export default function DeviceActionModal({
  open,
  action,
  device,
  loading,
  onCancel,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState("");
  const [blockedConfirmation, setBlockedConfirmation] = useState("");

  useEffect(() => {
    if (!open) return;
    setReason("");
    setBlockedConfirmation("");
  }, [open, action]);

  const blockedAuthorization =
    action === "authorize" && device?.status === "BLOCKED";
  const content = useMemo(() => {
    if (action === "revoke") {
      return {
        title: "Revogar dispositivo",
        button: "Revogar dispositivo",
        danger: true,
        message:
          "As sincronizações serão interrompidas e todas as credenciais atuais serão invalidadas. O binding e as lojas serão preservados.",
      };
    }
    if (action === "revoke-sessions") {
      return {
        title: "Encerrar sessões do dispositivo",
        button: "Encerrar credenciais",
      };
    }
    return {
      title: blockedAuthorization
        ? "Autorizar dispositivo bloqueado"
        : "Autorizar dispositivo",
      button: blockedAuthorization
        ? "Autorizar dispositivo bloqueado"
        : "Autorizar dispositivo",
      danger: blockedAuthorization,
      message: blockedAuthorization
        ? "Este dispositivo foi bloqueado após um incidente de credencial. O incidente permanecerá no histórico e a família comprometida não será reutilizada."
        : "O dispositivo voltará a poder reemitir uma nova família de credenciais usando o binding já existente.",
    };
  }, [action, blockedAuthorization]);

  if (!open || !device) return null;

  const normalizedReason = reason.trim();
  const canConfirm =
    normalizedReason.length >= 3 &&
    (!blockedAuthorization || blockedConfirmation.trim() === "AUTORIZAR");

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div>
            <h2 className="text-base font-semibold">{content.title}</h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {device.name} • {device.installationIdMasked}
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
          {action === "revoke" && (
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800/50 dark:text-neutral-300">
              Lojas preservadas:{" "}
              {device.authorizedStores.map((store) => store.name).join(", ") ||
                "nenhuma"}
              .
            </div>
          )}

          <DefaultTextarea
            label="Justificativa"
            hint="Obrigatória, entre 3 e 300 caracteres."
            value={reason}
            maxLength={300}
            rows={3}
            disabled={loading}
            onChange={(event) => setReason(event.target.value)}
          />

          {blockedAuthorization && (
            <DefaultInput
              label='Confirmação: digite "AUTORIZAR"'
              value={blockedConfirmation}
              autoComplete="off"
              disabled={loading}
              onChange={(event) => setBlockedConfirmation(event.target.value)}
            />
          )}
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
            className={[
              "rounded-md px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50",
              content.danger
                ? "bg-red-600 hover:bg-red-500"
                : "bg-pilar-green hover:bg-pilar-green/90",
              canConfirm && !loading ? "cursor-pointer" : "cursor-not-allowed",
            ].join(" ")}
            disabled={!canConfirm || loading}
            onClick={() => onConfirm(normalizedReason)}
          >
            {loading ? "Processando..." : content.button}
          </button>
        </div>
      </div>
    </div>
  );
}
