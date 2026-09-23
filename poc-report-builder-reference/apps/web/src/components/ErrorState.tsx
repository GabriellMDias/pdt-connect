import { CircleAlert } from "lucide-react";

export function ErrorState({
  error,
  title = "Não foi possível concluir esta ação"
}: {
  error: unknown;
  title?: string;
}) {
  const message = friendlyErrorMessage(error);

  return (
    <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
      <CircleAlert size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <div className="font-semibold">{title}</div>
        <div className="mt-1 leading-5">{message}</div>
      </div>
    </div>
  );
}

function friendlyErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return "Não foi possível conectar à API. Confirme se o backend está em execução.";
  }
  return message || "Tente novamente. Se o problema continuar, consulte os logs da API.";
}
