import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import FilterListIcon from "@mui/icons-material/FilterList";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DateRange from "../../../components/inputs/DateRange";
import type {
  ReportExecutionResult,
  ReportParameter,
  ReportParameterOption,
} from "../types";

export default function ReportPreviewPanel({
  parameters,
  onPreview,
  onPdf,
  loadOptions,
  initialValues,
  lockedParameters = [],
}: {
  parameters: ReportParameter[];
  onPreview: (
    values: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<ReportExecutionResult>;
  onPdf: (
    values: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<{
    blob: Blob;
    fileName: string;
    executionId?: string | null;
  }>;
  loadOptions?: (
    parameter: ReportParameter,
    signal?: AbortSignal,
  ) => Promise<ReportParameterOption[]>;
  initialValues?: Record<string, unknown>;
  lockedParameters?: string[];
}) {
  const defaultsKey = JSON.stringify({
    ...Object.fromEntries(
      parameters.map((parameter) => [
        parameter.name,
        parameter.defaultValue ??
          (parameter.type === "multiSelect"
            ? []
            : parameter.type === "dateRange"
              ? { start: "", end: "" }
              : parameter.type === "boolean"
                ? false
                : ""),
      ]),
    ),
    ...(initialValues ?? {}),
  });
  const defaults = useMemo<Record<string, unknown>>(
    () => JSON.parse(defaultsKey),
    [defaultsKey],
  );
  const [values, setValues] = useState<Record<string, unknown>>(defaults);
  const [options, setOptions] = useState<
    Record<string, ReportParameterOption[]>
  >({});
  const [result, setResult] = useState<ReportExecutionResult | null>(null);
  const [busy, setBusy] = useState<"preview" | "pdf" | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [optionsRevision, setOptionsRevision] = useState(0);
  const [optionErrors, setOptionErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const execution = useRef<AbortController | null>(null);
  const filtersId = useId();

  useEffect(() => {
    execution.current?.abort();
    execution.current = null;
    setValues(defaults);
    setResult(null);
    setError("");
    setBusy(null);
    return () => execution.current?.abort();
  }, [defaults]);
  useEffect(() => {
    const controller = new AbortController();
    setOptions({});
    setOptionErrors({});
    const selectable = parameters.filter(
      (parameter) =>
        parameter.type === "select" || parameter.type === "multiSelect",
    );
    for (const parameter of selectable) {
      const request =
        parameter.source === "DATA_DICTIONARY" && loadOptions
          ? loadOptions(parameter, controller.signal)
          : Promise.resolve(parameter.options ?? []);
      void request
        .then((items) => {
          if (!controller.signal.aborted)
            setOptions((current) => ({ ...current, [parameter.name]: items }));
        })
        .catch((failure: unknown) => {
          if (!controller.signal.aborted)
            setOptionErrors((current) => ({
              ...current,
              [parameter.name]:
                failure instanceof Error
                  ? failure.message
                  : "Falha ao carregar opções.",
            }));
        });
    }
    return () => {
      controller.abort();
    };
  }, [loadOptions, parameters, optionsRevision]);

  const preview = async () => {
    if (execution.current && !execution.current.signal.aborted) return;
    const controller = new AbortController();
    execution.current = controller;
    setError("");
    setResult(null);
    setBusy("preview");
    try {
      const next = await onPreview(values, controller.signal);
      if (!controller.signal.aborted) setResult(next);
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error ? failure.message : "Falha ao gerar prévia.",
        );
    } finally {
      if (execution.current === controller) {
        execution.current = null;
        setBusy(null);
      }
    }
  };
  const pdf = async () => {
    if (execution.current && !execution.current.signal.aborted) return;
    const controller = new AbortController();
    execution.current = controller;
    setError("");
    setBusy("pdf");
    try {
      const file = await onPdf(values, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      toast.success("PDF gerado.");
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error ? failure.message : "Falha ao gerar PDF.",
        );
    } finally {
      if (execution.current === controller) {
        execution.current = null;
        setBusy(null);
      }
    }
  };

  return (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-2 text-neutral-900 dark:text-neutral-100"
      data-testid="report-preview"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {parameters.length > 0 && (
          <DefaultButton
            variant="secondary"
            iconLeft={<FilterListIcon />}
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen((value) => !value)}
          >
            Parâmetros
          </DefaultButton>
        )}
        <DefaultButton
          iconLeft={<PlayArrowIcon />}
          disabled={Boolean(busy)}
          onClick={() => void preview()}
        >
          {busy === "preview" ? "Gerando..." : "Gerar prévia"}
        </DefaultButton>
        <DefaultButton
          variant="secondary"
          iconLeft={<PictureAsPdfIcon />}
          disabled={Boolean(busy)}
          onClick={() => void pdf()}
        >
          {busy === "pdf" ? "Gerando..." : "PDF"}
        </DefaultButton>
        {result && (
          <span className="ml-auto text-xs text-neutral-500">
            {result.rowCount} linhas · {result.rendered.pageCount} páginas · v
            {result.version.version}
          </span>
        )}
      </div>
      {parameters.length > 0 && filtersOpen && (
        <section
          id={filtersId}
          aria-label="Parâmetros do relatório"
          className="max-h-[40%] shrink-0 overflow-auto rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {parameters.map((parameter) => (
              <div key={parameter.name} className="min-w-0">
                <ParameterInput
                  parameter={parameter}
                  value={values[parameter.name]}
                  options={options[parameter.name] ?? []}
                  disabled={
                    Boolean(busy) || lockedParameters.includes(parameter.name)
                  }
                  onChange={(value) => {
                    setResult(null);
                    setError("");
                    setValues((current) => ({
                      ...current,
                      [parameter.name]: value,
                    }));
                  }}
                />
                {optionErrors[parameter.name] && (
                  <p
                    role="alert"
                    className="mt-1 text-xs text-red-700 dark:text-red-300"
                  >
                    {optionErrors[parameter.name]}{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => setOptionsRevision((value) => value + 1)}
                    >
                      Tentar novamente
                    </button>
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200"
        >
          {error}
        </p>
      )}
      <section
        className="min-h-[240px] min-w-0 flex-1 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-950"
        aria-busy={busy === "preview"}
      >
        {result ? (
          <iframe
            title="Preview do relatório"
            sandbox=""
            srcDoc={result.rendered.html}
            className="h-full w-full border-0"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            className="grid h-full place-items-center text-sm text-neutral-500"
            role="status"
          >
            {busy === "preview" ? "Gerando prévia..." : "Prévia não gerada."}
          </div>
        )}
      </section>
    </div>
  );
}

export function ParameterInput({
  parameter,
  value,
  options,
  onChange,
  disabled = false,
}: {
  parameter: ReportParameter;
  value: unknown;
  options: ReportParameterOption[];
  onChange: (value: unknown) => void;
  disabled?: boolean;
}) {
  const label = `${parameter.label || parameter.name}${parameter.required ? " *" : ""}`;
  const inputClass =
    "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950";
  if (parameter.type === "dateRange") {
    const range = dateRangeValue(value);
    return (
      <div className="space-y-1">
        <span className="block text-sm">{label}</span>
        <DateRange
          start={range.start}
          end={range.end}
          startLabel="Data inicial"
          endLabel="Data final"
          syncUrl={false}
          autoOrder
          required={parameter.required}
          disabled={disabled}
          onChange={onChange}
        />
        {parameter.helpText && (
          <span className="block text-xs text-neutral-500">
            {parameter.helpText}
          </span>
        )}
      </div>
    );
  }
  if (parameter.type === "boolean")
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={
            value === true || value === "true" || value === 1 || value === "1"
          }
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
    );
  if (parameter.type === "select" || parameter.type === "multiSelect")
    return (
      <label className="block text-sm">
        <span className="mb-1 block">{label}</span>
        <select
          className={inputClass}
          multiple={parameter.type === "multiSelect"}
          disabled={disabled}
          value={
            parameter.type === "multiSelect"
              ? (Array.isArray(value) ? value : []).map(String)
              : String(value ?? "")
          }
          onChange={(event) =>
            onChange(
              parameter.type === "multiSelect"
                ? Array.from(event.currentTarget.selectedOptions).map(
                    (option) =>
                      options.find(
                        (item) => String(item.value) === option.value,
                      )?.value ?? option.value,
                  )
                : (options.find(
                    (item) => String(item.value) === event.target.value,
                  )?.value ?? event.target.value),
            )
          }
        >
          {parameter.type === "select" && <option value="">Selecione</option>}
          {options.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
        {parameter.helpText && (
          <span className="mt-1 block text-xs text-neutral-500">
            {parameter.helpText}
          </span>
        )}
      </label>
    );
  const type =
    parameter.type === "date"
      ? "date"
      : parameter.type === "datetime"
        ? "datetime-local"
        : parameter.type === "time"
          ? "time"
          : ["integer", "decimal"].includes(parameter.type)
            ? "number"
            : "text";
  return (
    <label className="block text-sm">
      <span className="mb-1 block">{label}</span>
      <input
        className={inputClass}
        type={type}
        step={parameter.type === "decimal" ? "any" : undefined}
        value={String(value ?? "")}
        placeholder={parameter.placeholder}
        required={parameter.required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {parameter.helpText && (
        <span className="mt-1 block text-xs text-neutral-500">
          {parameter.helpText}
        </span>
      )}
    </label>
  );
}

function dateRangeValue(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { start: "", end: "" };
  const range = value as Record<string, unknown>;
  return {
    start: typeof range.start === "string" ? range.start : "",
    end: typeof range.end === "string" ? range.end : "",
  };
}
