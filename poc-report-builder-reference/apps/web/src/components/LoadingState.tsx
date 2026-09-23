import { LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Carregando" }: { label?: string }) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg border border-line bg-white p-5 text-sm text-muted"
      role="status"
      aria-live="polite"
    >
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-blue-50 text-accent">
        <LoaderCircle size={19} className="animate-spin" aria-hidden="true" />
      </div>
      <div>
        <div className="font-medium text-ink">{label}</div>
        <div className="mt-0.5 text-xs">Aguarde um instante.</div>
      </div>
    </div>
  );
}
