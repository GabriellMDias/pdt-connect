import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CloseIcon from "@mui/icons-material/Close";
import LinkIcon from "@mui/icons-material/Link";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import { displaysApi } from "./api";
import type { DisplayListItem, DisplayPairingLookup } from "./types";

type DisplayPairingModalProps = {
  open: boolean;
  token: string | null;
  onClose: () => void;
  onLinked: (display: DisplayListItem) => void;
};

function formatCodeInput(value: string) {
  const normalized = value
    .toUpperCase()
    .replace(/[^A-HJ-NP-Z2-9]/g, "")
    .slice(0, 6);
  return normalized.length > 3
    ? `${normalized.slice(0, 3)}-${normalized.slice(3)}`
    : normalized;
}

export default function DisplayPairingModal({
  open,
  token,
  onClose,
  onLinked,
}: DisplayPairingModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [found, setFound] = useState<DisplayPairingLookup | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode("");
    setName("");
    setFound(null);
    setLoading(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [loading, onClose, open]);

  if (!open) return null;

  async function handleLookup(event: React.FormEvent) {
    event.preventDefault();
    if (code.replace("-", "").length !== 6) {
      toast.error("Informe os seis caracteres exibidos na televisão.");
      return;
    }
    setLoading(true);
    try {
      const result = await displaysApi.lookupPairing(token, code);
      setFound(result);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível localizar o código informado.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleLink(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("Informe o nome do Display.");
      return;
    }
    setLoading(true);
    try {
      const display = await displaysApi.link(token, {
        code,
        name: name.trim(),
      });
      toast.success("Display vinculado com sucesso.");
      onLinked(display);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível vincular o Display.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
      aria-modal="true"
      role="dialog"
      aria-labelledby="display-pairing-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-white/10">
          <div>
            <h2
              id="display-pairing-title"
              className="text-lg font-semibold text-neutral-900 dark:text-white"
            >
              Vincular Display
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              {found
                ? "Dê um nome ao equipamento e confirme o vínculo."
                : "Digite o código exibido na televisão."}
            </p>
          </div>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-1 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        {!found ? (
          <form onSubmit={handleLookup} className="space-y-5 p-5">
            <DefaultInput
              label="Código de vinculação"
              value={code}
              onChange={(event) => setCode(formatCodeInput(event.target.value))}
              placeholder="ABC-234"
              autoFocus
              autoComplete="off"
              inputMode="text"
              className="text-center font-mono text-2xl font-bold uppercase tracking-[0.22em]"
              aria-describedby="display-code-help"
            />
            <p
              id="display-code-help"
              className="text-sm text-neutral-500 dark:text-neutral-400"
            >
              O código é temporário. Se ele tiver expirado, solicite um novo no
              Display.
            </p>
            <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-white/10">
              <DefaultButton
                type="button"
                variant="secondary"
                className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                onClick={onClose}
                disabled={loading}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton
                type="submit"
                className="text-sm"
                disabled={loading || code.replace("-", "").length !== 6}
                iconLeft={<LinkIcon fontSize="small" />}
              >
                {loading ? "Localizando..." : "Continuar"}
              </DefaultButton>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLink} className="space-y-5 p-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircleOutlineIcon fontSize="small" />
                Código válido
              </div>
              <p className="mt-2 text-sm">
                Dispositivo: {found.deviceIdentifierMasked}
              </p>
              <p className="mt-1 text-xs opacity-80">
                Código {code} · expira em{" "}
                {new Date(found.expiresAt).toLocaleString("pt-BR")}
              </p>
            </div>

            <DefaultInput
              label="Nome do Display"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: TV Padaria"
              maxLength={120}
              required
              autoFocus
            />

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-neutral-200 pt-4 sm:flex-row dark:border-white/10">
              <DefaultButton
                type="button"
                variant="secondary"
                className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                onClick={() => setFound(null)}
                disabled={loading}
                iconLeft={<ArrowBackIcon fontSize="small" />}
              >
                Alterar código
              </DefaultButton>
              <DefaultButton
                type="submit"
                className="text-sm"
                disabled={loading || !name.trim()}
                iconLeft={<LinkIcon fontSize="small" />}
              >
                {loading ? "Vinculando..." : "Confirmar vínculo"}
              </DefaultButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
