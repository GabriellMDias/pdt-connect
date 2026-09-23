import Editor, { type OnMount } from "@monaco-editor/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { editor } from "monaco-editor";
import DefaultButton from "../../../components/inputs/DefaultButton";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import ReportDialog from "./ReportDialog";
import type { DesignerDocument, ReportField } from "../types";
import { reportBuilderApi } from "../api";

export default function ReportQueryModal({
  open,
  reportId,
  token,
  document,
  onSave,
  onClose,
}: {
  open: boolean;
  reportId: string;
  token?: string | null;
  document: DesignerDocument;
  onSave: (sqlText: string, fields?: ReportField[]) => void;
  onClose: () => void;
}) {
  const [sql, setSql] = useState(document.sqlText);
  const [fields, setFields] = useState(document.fields);
  const [detectedSql, setDetectedSql] = useState(document.sqlText);
  const [sample, setSample] = useState<{
    fields: Array<{ name: string }>;
    rows: Record<string, unknown>[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"parameters" | "fields" | "variables">(
    "parameters",
  );
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) request.current?.abort();
  }, [open]);
  const columns = useMemo<Column<Record<string, unknown>>[]>(
    () =>
      (sample?.fields ?? []).map(({ name }) => ({
        key: name,
        header: name,
        cell: (row) =>
          typeof row[name] === "object" && row[name] !== null
            ? JSON.stringify(row[name])
            : String(row[name] ?? ""),
      })),
    [sample],
  );
  if (!open) return null;
  const changeSql = (next: string) => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setSql(next);
    setSample(null);
    setMessage("");
    setError("");
  };
  const run = async (action: "validate" | "fields" | "sample") => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setMessage("");
    const body = { sqlText: sql, parameters: document.parameters, limit: 20 };
    try {
      if (action === "validate") {
        const result = await reportBuilderApi.validateQuery(
          token,
          reportId,
          body,
          controller.signal,
        );
        if (!controller.signal.aborted)
          setMessage(
            "SQL válida" +
              (result.parameterNames.length
                ? " · " + result.parameterNames.join(", ")
                : "") +
              ".",
          );
      } else if (action === "fields") {
        const result = await reportBuilderApi.detectFields(
          token,
          reportId,
          body,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          const previous = new Map(fields.map((field) => [field.name, field]));
          setFields(
            result.fields.map((field) => {
              const old = previous.get(field.name);
              return old
                ? {
                    ...field,
                    label: old.label,
                    visible: old.visible,
                    format: old.format,
                  }
                : field;
            }),
          );
          setDetectedSql(sql);
          setTab("fields");
          setMessage(result.fields.length + " campos detectados.");
        }
      } else {
        const result = await reportBuilderApi.sample(
          token,
          reportId,
          body,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSample(result);
          setMessage(result.rows.length + " linhas na amostra.");
        }
      }
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err instanceof Error ? err.message : "Falha ao processar SQL.",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };
  const insert = (text: string) => {
    const instance = editorRef.current;
    if (!instance) return changeSql(sql + text);
    const selection = instance.getSelection();
    if (selection)
      instance.executeEdits("report-parameter", [
        { range: selection, text, forceMoveMarkers: true },
      ]);
    instance.focus();
  };
  const mount: OnMount = (instance) => {
    editorRef.current = instance;
  };
  const fieldsStale = sql !== detectedSql;
  return (
    <ReportDialog title="Report Query" onClose={onClose} fullHeight>
      <div className="flex h-full min-h-0 flex-col gap-3 p-3 text-neutral-900 dark:text-neutral-100">
        <div className="grid min-h-[200px] flex-1 grid-cols-[minmax(0,1fr)_220px] gap-3 max-sm:grid-cols-1">
          <div
            className="min-h-[200px] min-w-0 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const text = event.dataTransfer.getData("text/plain");
              if (/^:[A-Za-z_][A-Za-z0-9_]*$/.test(text)) insert(text);
            }}
          >
            <Editor
              height="100%"
              language="sql"
              theme={
                globalThis.document?.documentElement.classList.contains("dark")
                  ? "vs-dark"
                  : "vs"
              }
              value={sql}
              onChange={(value) => changeSql(value ?? "")}
              onMount={mount}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                automaticLayout: true,
                scrollBeyondLastLine: false,
              }}
            />
          </div>
          <aside className="min-h-0 overflow-y-auto max-sm:max-h-36">
            <div
              className="grid grid-cols-3 gap-1"
              role="tablist"
              aria-label="Metadados da consulta"
            >
              {(["parameters", "fields", "variables"] as const).map((item) => (
                <button
                  key={item}
                  role="tab"
                  aria-selected={tab === item}
                  onClick={() => setTab(item)}
                  className={
                    "rounded-lg px-1 py-2 text-xs " +
                    (tab === item
                      ? "bg-pilar-green text-white"
                      : "bg-neutral-100 dark:bg-neutral-800")
                  }
                >
                  {
                    {
                      parameters: "Parâmetros",
                      fields: "Campos",
                      variables: "Variáveis",
                    }[item]
                  }
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-2" role="tabpanel">
              {tab === "parameters" &&
                document.parameters.flatMap((parameter) =>
                  (parameter.type === "dateRange"
                    ? [
                        ":" + parameter.name + "_start",
                        ":" + parameter.name + "_end",
                      ]
                    : [":" + parameter.name]
                  ).map((name) => (
                    <button
                      key={name}
                      draggable
                      onDragStart={(event) =>
                        event.dataTransfer.setData("text/plain", name)
                      }
                      onDoubleClick={() => insert(name)}
                      className="w-full truncate rounded-lg border border-neutral-200 p-2 text-left text-sm hover:border-pilar-green dark:border-neutral-700"
                      title={parameter.label + " · Duplo clique para inserir"}
                    >
                      <b>{name}</b>
                      <span className="block text-xs text-neutral-500">
                        {parameter.type}
                        {parameter.required ? " · obrigatório" : ""}
                      </span>
                    </button>
                  )),
                )}
              {tab === "fields" &&
                fields.map((field) => (
                  <div
                    key={field.name}
                    className="truncate rounded-lg border border-neutral-200 p-2 text-sm dark:border-neutral-700"
                    title={field.label || field.name}
                  >
                    <b>{field.name}</b>
                    <span className="block text-xs text-neutral-500">
                      {field.type}
                    </span>
                  </div>
                ))}
              {tab === "variables" &&
                document.variables.map((variable) => (
                  <div
                    key={variable.id}
                    className="truncate rounded-lg border border-neutral-200 p-2 text-sm dark:border-neutral-700"
                    title={variable.label || variable.name}
                  >
                    <b>{variable.name}</b>
                    <span className="block text-xs text-neutral-500">
                      {variable.calculation}
                    </span>
                  </div>
                ))}
              {(tab === "parameters"
                ? document.parameters
                : tab === "fields"
                  ? fields
                  : document.variables
              ).length === 0 && (
                <p className="p-2 text-sm text-neutral-500">Nenhum item.</p>
              )}
            </div>
          </aside>
        </div>
        {sample && (
          <SimpleTable
            columns={columns}
            data={sample.rows}
            stickyHeader
            wrapperClassName="max-h-48 shrink-0 overflow-auto rounded-lg border border-neutral-200 dark:border-neutral-700"
            emptyMessage="A consulta não retornou registros."
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm text-neutral-500">
            {message}
          </p>
        )}
        {fieldsStale && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Detecte os campos antes de salvar a consulta alterada.
          </p>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <DefaultButton
              disabled={busy || !sql.trim()}
              variant="secondary"
              onClick={() => void run("validate")}
            >
              Validar SQL
            </DefaultButton>
            <DefaultButton
              disabled={busy || !sql.trim()}
              variant="secondary"
              onClick={() => void run("fields")}
            >
              Detectar Fields
            </DefaultButton>
            <DefaultButton
              disabled={busy || !sql.trim()}
              variant="secondary"
              onClick={() => void run("sample")}
            >
              Executar amostra
            </DefaultButton>
          </div>
          <div className="flex gap-2">
            <DefaultButton variant="secondary" onClick={onClose}>
              Cancelar
            </DefaultButton>
            <DefaultButton
              disabled={busy || fieldsStale || !sql.trim()}
              onClick={() => {
                onSave(sql, fields);
                onClose();
              }}
            >
              Salvar Query
            </DefaultButton>
          </div>
        </footer>
      </div>
    </ReportDialog>
  );
}
