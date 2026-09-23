import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import { useAuth } from "../../hooks/useAuth";
import { reportRuntimeApi } from "./api";
import ReportPreviewPanel from "./components/ReportPreviewPanel";
import type { RuntimeReportDefinition } from "./types";

export default function ReportLauncherPage() {
  const { launcherId = "" } = useParams();
  const { token } = useAuth();
  const [definition, setDefinition] = useState<RuntimeReportDefinition | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDefinition(null);
    setError(null);
    void reportRuntimeApi
      .launcherDefinition(token, launcherId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setDefinition(result);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        const message =
          reason instanceof Error
            ? reason.message
            : "Não foi possível abrir o relatório.";
        setError(message);
      });
    return () => controller.abort();
  }, [launcherId, token, retry]);

  const loadOptions = useCallback(
    (
      parameter: RuntimeReportDefinition["parameters"][number],
      signal?: AbortSignal,
    ) =>
      reportRuntimeApi.launcherOptions(
        token,
        launcherId,
        parameter.name,
        "",
        signal,
      ),
    [launcherId, token],
  );

  return (
    <Layout
      title={
        definition?.launcher?.label ?? definition?.report.name ?? "Relatório"
      }
    >
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-2 text-neutral-900 dark:text-neutral-100">
        {error ? (
          <div
            role="alert"
            className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
          >
            <p>{error}</p>
            <DefaultButton
              variant="secondary"
              onClick={() => setRetry((value) => value + 1)}
            >
              Tentar novamente
            </DefaultButton>
          </div>
        ) : definition ? (
          <ReportPreviewPanel
            key={`${launcherId}:${definition.version.id}`}
            parameters={definition.parameters}
            initialValues={definition.launcher?.parameterPreset}
            lockedParameters={Object.keys(
              definition.launcher?.parameterPreset ?? {},
            )}
            loadOptions={loadOptions}
            onPreview={(parameters, signal) =>
              reportRuntimeApi.launcherPreview(
                token,
                launcherId,
                parameters,
                signal,
              )
            }
            onPdf={(parameters, signal) =>
              reportRuntimeApi.launcherPdf(
                token,
                launcherId,
                parameters,
                signal,
              )
            }
          />
        ) : (
          <div
            role="status"
            className="grid h-full place-items-center text-neutral-500"
          >
            Carregando...
          </div>
        )}
      </div>
    </Layout>
  );
}
