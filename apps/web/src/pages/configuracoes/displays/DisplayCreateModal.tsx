import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import { displaysApi } from "./api";
import type { DisplayDetail } from "./types";

type Props = {
  open: boolean;
  token: string | null;
  onClose: () => void;
  onCreated: (display: DisplayDetail) => void;
};

export default function DisplayCreateModal({
  open,
  token,
  onClose,
  onCreated,
}: Props) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setSaving(false);
  }, [open]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const normalizedName = name.trim();
    if (!normalizedName) return;
    setSaving(true);
    try {
      const display = await displaysApi.create(token, normalizedName);
      toast.success(
        "Display criado. Você já pode configurá-lo antes de vincular uma TV.",
      );
      onCreated(display);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Não foi possível criar o Display.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="display-create-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark"
      >
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-white/10">
          <div>
            <h2 id="display-create-title" className="text-lg font-semibold">
              Novo Display
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Crie a posição lógica agora e vincule uma televisão quando estiver
              disponível.
            </p>
          </div>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>
        <div className="space-y-5 p-5">
          <DefaultInput
            label="Nome do Display *"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: TV Açougue 01"
            maxLength={120}
            autoFocus
            required
          />
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Loja, localização, tema, playlists e produtos poderão ser
            configurados mesmo sem uma TV vinculada.
          </p>
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-white/10">
            <DefaultButton
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </DefaultButton>
            <DefaultButton
              type="submit"
              disabled={saving || !name.trim()}
              iconLeft={<AddIcon fontSize="small" />}
            >
              {saving ? "Criando..." : "Criar Display"}
            </DefaultButton>
          </div>
        </div>
      </form>
    </div>
  );
}
