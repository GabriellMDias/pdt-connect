import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Download, Play } from "lucide-react";
import { useParams } from "react-router-dom";
import type { PrimitiveValue, ReportLayout, ReportParameter, ReportParameterOption, ReportParameterValue } from "@poc-report-builder/shared";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { Button, ButtonLink, Field, Input, Panel, Select } from "../components/ui";
import { api } from "../lib/api";

export function PreviewPage() {
  const { id } = useParams();
  const reportId = id ?? "";
  const [parameterValues, setParameterValues] = useState<Record<string, ReportParameterValue>>({});
  const [parameterErrors, setParameterErrors] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(500);
  const [showOverflowWarning, setShowOverflowWarning] = useState(false);

  const reportQuery = useQuery({
    queryKey: ["reports", reportId],
    queryFn: () => api.reports.get(reportId),
    enabled: Boolean(reportId)
  });

  useEffect(() => {
    if (!reportQuery.data) return;
    setParameterValues(
      Object.fromEntries(reportQuery.data.parameters.map((parameter) => [parameter.name, initialParameterValue(parameter)]))
    );
    setParameterErrors({});
  }, [reportQuery.data]);

  const previewReport = useMutation({
    mutationFn: () =>
      api.reports.preview(reportId, {
        parameters: parameterValues,
        limit
      })
  });

  const exportPdf = useMutation({
    mutationFn: () =>
      api.reports.exportPdf(reportId, {
        parameters: parameterValues,
        limit
      }),
    onSuccess: ({ blob, fileName }) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName ?? `report-${reportQuery.data?.name ?? "relatorio"}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    }
  });

  if (reportQuery.isLoading) {
    return <LoadingState label="Carregando preview" />;
  }

  if (reportQuery.error || !reportQuery.data) {
    return <ErrorState error={reportQuery.error} title="Não foi possível carregar o preview" />;
  }

  const report = reportQuery.data;
  const result = previewReport.data;
  const hasLayoutOverflow = reportLayoutHasOverflow(report.layout);
  const validateAndRun = (action: () => void) => {
    const errors = validateParameterValues(report.parameters, parameterValues);
    setParameterErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    if (hasLayoutOverflow) {
      setShowOverflowWarning(true);
    }
    action();
  };

  return (
    <div>
      <PageHeader
        title={`Preview - ${report.name}`}
        description="Informe os parâmetros, execute a consulta e visualize o relatório com dados reais."
        actions={
          <>
            <ButtonLink to={`/reports/${reportId}/edit`} variant="secondary">
              Editar
            </ButtonLink>
            <ButtonLink to={`/reports/${reportId}/designer`} variant="secondary">
              Designer
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
        <Panel className="h-max p-5">
          <h2 className="font-semibold text-ink">Parâmetros</h2>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              validateAndRun(() => previewReport.mutate());
            }}
          >
            {report.parameters.map((parameter) => (
              <ParameterInput
                key={parameter.id}
                reportId={reportId}
                parameter={parameter}
                value={parameterValues[parameter.name]}
                allValues={parameterValues}
                error={parameterErrors[parameter.name]}
                onChange={(value) => {
                  setParameterValues((current) => ({ ...current, [parameter.name]: value }));
                  setParameterErrors((current) => {
                    const next = { ...current };
                    delete next[parameter.name];
                    return next;
                  });
                }}
              />
            ))}
            {report.parameters.length === 0 ? (
              <div className="rounded-md bg-slate-50 p-4 text-sm text-muted">
                Este relatório não possui parâmetros. Você pode gerar o preview diretamente.
              </div>
            ) : null}
            <Field label="Limite">
              <Input
                type="number"
                min={1}
                max={5000}
                value={limit}
                onChange={(event) => setLimit(Math.min(5000, Math.max(1, Number(event.target.value))))}
              />
            </Field>

            <div className="mt-2 grid gap-2">
              <Button type="submit" disabled={previewReport.isPending}>
                <Play size={17} />
                {previewReport.isPending ? "Gerando..." : "Gerar preview"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => validateAndRun(() => exportPdf.mutate())} disabled={exportPdf.isPending}>
                <Download size={17} />
                {exportPdf.isPending ? "Gerando PDF..." : "Exportar PDF"}
              </Button>
            </div>
          </form>
          {showOverflowWarning && hasLayoutOverflow ? (
            <div className="mt-4 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>Há componentes ultrapassando o limite de uma ou mais Bands. O relatório será gerado mesmo assim.</span>
            </div>
          ) : null}
          {previewReport.error ? (
            <div className="mt-4">
              <ErrorState error={previewReport.error} title="Não foi possível gerar o preview" />
            </div>
          ) : null}
          {exportPdf.error ? (
            <div className="mt-4">
              <ErrorState error={exportPdf.error} title="Não foi possível exportar o PDF" />
            </div>
          ) : null}
        </Panel>

        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-5">
            <div>
              <h2 className="font-semibold text-ink">Resultado</h2>
              {result ? (
                <p className="mt-1 text-sm text-muted">
                  {result.rowCount} linhas retornadas em {result.elapsedMs}ms.
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted">Gere o preview para visualizar o HTML paginado.</p>
              )}
            </div>
            {result ? (
              <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-muted">
                  {Object.keys(result.variables).length} variáveis calculadas
              </div>
            ) : null}
          </div>

          {result ? (
            <iframe
              title={`Preview ${report.name}`}
              className="h-[760px] w-full bg-slate-100"
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={result.html}
            />
          ) : (
            <div className="grid h-[520px] place-items-center bg-slate-50 p-8 text-center text-sm text-muted">
              Preencha os parâmetros e clique em <strong className="font-semibold text-ink">Gerar preview</strong>.
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function reportLayoutHasOverflow(layout: ReportLayout): boolean {
  return layout.bands.some(
    (band) =>
      band.enabled !== false &&
      band.components.some((component) => component.y + component.height > band.height)
  );
}

function ParameterInput({
  reportId,
  parameter,
  value,
  allValues,
  error,
  onChange
}: {
  reportId: string;
  parameter: ReportParameter;
  value: ReportParameterValue | undefined;
  allValues: Record<string, ReportParameterValue>;
  error?: string;
  onChange: (value: ReportParameterValue) => void;
}) {
  if (parameter.type === "select" || parameter.type === "multiSelect") {
    return (
      <ParameterSelectInput
        reportId={reportId}
        parameter={parameter}
        value={value}
        allValues={allValues}
        error={error}
        onChange={onChange}
      />
    );
  }

  if (parameter.type === "boolean") {
    return (
      <div className="grid gap-1.5">
        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
          {parameter.label || parameter.name}
        </label>
        {parameter.helpText ? <span className="text-xs text-muted">{parameter.helpText}</span> : null}
        <FieldError message={error} />
      </div>
    );
  }

  const inputType = inputTypeForParameter(parameter.type);

  return (
    <Field label={parameter.label || parameter.name} hint={parameter.helpText}>
      <Input
        type={inputType}
        value={value === null || value === undefined ? "" : String(value)}
        onChange={(event) => onChange(coerceParameterValue(parameter, event.target.value))}
        required={parameter.required}
        placeholder={parameter.placeholder}
      />
      <FieldError message={error} />
    </Field>
  );
}

function ParameterSelectInput({
  reportId,
  parameter,
  value,
  allValues,
  error,
  onChange
}: {
  reportId: string;
  parameter: ReportParameter;
  value: ReportParameterValue | undefined;
  allValues: Record<string, ReportParameterValue>;
  error?: string;
  onChange: (value: ReportParameterValue) => void;
}) {
  const optionsQuery = useQuery({
    queryKey: ["reports", reportId, "parameters", parameter.name, "options", allValues],
    queryFn: () => api.reports.parameterOptions(reportId, parameter.name, { parameters: allValues, limit: 500 }),
    enabled: Boolean(reportId),
    staleTime: 30_000
  });
  const options = optionsQuery.data ?? parameter.options ?? [];
  const valueByKey = useMemo(() => new Map(options.map((option) => [optionKey(option.value), option.value])), [options]);

  if (parameter.type === "multiSelect") {
    const selectedKeys = Array.isArray(value) ? value.map((item) => optionKey(item)) : [];

    return (
      <Field label={parameter.label || parameter.name} hint={parameter.helpText}>
        <Select
          multiple
          className="h-32"
          value={selectedKeys}
          onChange={(event) => {
            const selectedValues = Array.from(event.target.selectedOptions).map((option) => valueByKey.get(option.value) ?? option.value);
            onChange(selectedValues);
          }}
        >
          {options.map((option, index) => (
            <option key={`${optionKey(option.value)}-${index}`} value={optionKey(option.value)}>
              {optionLabel(option)}
            </option>
          ))}
        </Select>
        {optionsQuery.isLoading ? <span className="text-xs text-muted">Carregando opções...</span> : null}
        <FieldError message={error || friendlyOptionsError(optionsQuery.error)} />
      </Field>
    );
  }

  const selectedKey = value === null || value === undefined || value === "" ? "" : optionKey(value as PrimitiveValue);

  return (
    <Field label={parameter.label || parameter.name} hint={parameter.helpText}>
      <Select
        value={selectedKey}
        required={parameter.required}
        onChange={(event) => onChange(event.target.value === "" ? "" : valueByKey.get(event.target.value) ?? event.target.value)}
      >
        <option value="">{parameter.placeholder || "Selecione"}</option>
        {options.map((option, index) => (
          <option key={`${optionKey(option.value)}-${index}`} value={optionKey(option.value)}>
            {optionLabel(option)}
          </option>
        ))}
      </Select>
      {optionsQuery.isLoading ? <span className="text-xs text-muted">Carregando opções...</span> : null}
      <FieldError message={error || friendlyOptionsError(optionsQuery.error)} />
    </Field>
  );
}

function inputTypeForParameter(type: ReportParameter["type"]): string {
  if (type === "date") return "date";
  if (type === "datetime") return "datetime-local";
  if (type === "time") return "time";
  if (type === "integer" || type === "decimal" || type === "number") return "number";
  return "text";
}

function coerceParameterValue(parameter: ReportParameter, value: string): ReportParameterValue {
  if (value === "") {
    return "";
  }

  if (parameter.type === "integer") {
    const parsed = Number.parseInt(value, 10);
    return Number.isNaN(parsed) ? "" : parsed;
  }

  if (parameter.type === "decimal" || parameter.type === "number") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? "" : parsed;
  }

  return value;
}

function initialParameterValue(parameter: ReportParameter): ReportParameterValue {
  const value = parameter.defaultValue;
  if (value !== undefined) {
    if (parameter.type === "multiSelect") {
      return Array.isArray(value) ? value : value === null || value === "" ? [] : [value];
    }

    return value;
  }

  if (parameter.type === "multiSelect") return [];
  if (parameter.type === "boolean") return false;
  return "";
}

function validateParameterValues(parameters: ReportParameter[], values: Record<string, ReportParameterValue>) {
  const errors: Record<string, string> = {};

  for (const parameter of parameters) {
    if (parameter.required && isMissingParameterValue(values[parameter.name])) {
      errors[parameter.name] = `${parameter.label || parameter.name} é obrigatório.`;
    }
  }

  return errors;
}

function isMissingParameterValue(value: ReportParameterValue | undefined): boolean {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

function optionKey(value: PrimitiveValue): string {
  if (value === null) return "__null__";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function optionLabel(option: ReportParameterOption): string {
  return option.label || optionKey(option.value);
}

function friendlyOptionsError(error: unknown): string | undefined {
  if (!error) return undefined;
  return error instanceof Error ? error.message : "Não foi possível carregar as opções.";
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="text-xs font-normal text-red-600">{message}</span>;
}
