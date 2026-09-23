import { useEffect, useMemo, useState } from "react";
import Editor from "@monaco-editor/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Braces, CheckCircle2, CircleDashed, Copy, Play, Plus, Save, ScanSearch, Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import {
  DEFAULT_REPORT_LAYOUT,
  DEFAULT_REPORT_BANDS,
  DEFAULT_REPORT_PAGE_CONFIG,
  extractNamedParameters,
  type Report,
  type ReportBandDefinition,
  type ReportField,
  type ReportFieldType,
  type ReportGroup,
  type ReportLayout,
  type ReportParameter,
  type ReportParameterOption,
  type ReportParameterType,
  type ReportParameterValue,
  type ReportSqlSampleResult,
  type ReportVariable
} from "@poc-report-builder/shared";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { Button, ButtonLink, Field, Input, Panel, Select, Textarea } from "../components/ui";
import { api } from "../lib/api";
import { cn } from "../lib/cn";

type TabKey = "general" | "sql" | "parameters" | "fields" | "variables";
type FieldFormat = NonNullable<ReportField["format"]>;
type Calculation = NonNullable<ReportVariable["calculation"]>;
type ResetType = NonNullable<ReportVariable["resetType"]>;

interface ReportFormState {
  name: string;
  description: string;
  connectionId: string;
  isActive: boolean;
  sqlText: string;
  parameters: ReportParameter[];
  fields: ReportField[];
  variables: ReportVariable[];
  groups: ReportGroup[];
  pageConfig: typeof DEFAULT_REPORT_PAGE_CONFIG;
  layout: ReportLayout;
}

interface MessageState {
  type: "success" | "error" | "info";
  text: string;
}

interface SqlParameterAnalysis {
  registered: string[];
  missing: string[];
  unused: string[];
}

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: "general", label: "Dados gerais" },
  { key: "sql", label: "SQL" },
  { key: "parameters", label: "Parâmetros" },
  { key: "fields", label: "Campos detectados" },
  { key: "variables", label: "Variáveis" }
];

const parameterTypes: ReportParameterType[] = [
  "text",
  "integer",
  "decimal",
  "boolean",
  "date",
  "datetime",
  "time",
  "uuid",
  "select",
  "multiSelect"
];
const fieldFormats: FieldFormat[] = ["text", "number", "currency", "percent", "date", "datetime"];
const variableTypes: ReportFieldType[] = ["integer", "decimal", "number", "text", "boolean", "date", "datetime", "time", "uuid"];
const calculations: Calculation[] = ["count", "sum", "avg", "min", "max"];
const resetTypes: ResetType[] = ["report", "page", "group"];

const makeId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);

const emptyForm: ReportFormState = {
  name: "",
  description: "",
  connectionId: "",
  isActive: true,
  sqlText: "select now() as generated_at",
  parameters: [],
  fields: [],
  variables: [],
  groups: [],
  pageConfig: DEFAULT_REPORT_PAGE_CONFIG,
  layout: DEFAULT_REPORT_LAYOUT
};

export function NewReportPage() {
  return <ReportFormPage mode="create" />;
}

export function ReportEditPage() {
  return <ReportFormPage mode="edit" />;
}

function ReportFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams();
  const reportId = id ?? "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("general");
  const [form, setForm] = useState<ReportFormState>(emptyForm);
  const [message, setMessage] = useState<MessageState | null>(null);
  const [sample, setSample] = useState<ReportSqlSampleResult | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showParameterAnalysis, setShowParameterAnalysis] = useState(false);

  const connectionsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.connections.list
  });

  const reportQuery = useQuery({
    queryKey: ["reports", reportId],
    queryFn: () => api.reports.get(reportId),
    enabled: mode === "edit" && Boolean(reportId)
  });

  useEffect(() => {
    if (mode === "edit" && reportQuery.data) {
      setForm(reportToForm(reportQuery.data));
    }
  }, [mode, reportQuery.data]);

  const sqlPayload = useMemo(
    () => ({
      connectionId: form.connectionId,
      sqlText: form.sqlText,
      parameters: form.parameters.map((parameter) => ({
        name: parameter.name,
        type: parameter.type,
        required: parameter.required,
        sampleValue: parameter.sampleValue,
        defaultValue: parameter.defaultValue
      })),
      limit: 50
    }),
    [form.connectionId, form.parameters, form.sqlText]
  );

  const sqlParameterAnalysis = useMemo<SqlParameterAnalysis>(() => {
    const placeholders = extractNamedParameters(form.sqlText);
    const placeholderSet = new Set(placeholders);
    const registeredNames = new Set(form.parameters.map((parameter) => parameter.name));

    return {
      registered: placeholders.filter((name) => registeredNames.has(name)),
      missing: placeholders.filter((name) => !registeredNames.has(name)),
      unused: form.parameters
        .map((parameter) => parameter.name)
        .filter((name) => name && !placeholderSet.has(name))
    };
  }, [form.parameters, form.sqlText]);

  const validateSql = useMutation({
    mutationFn: () => {
      assertSqlReady(form);
      return api.reports.validateSql(sqlPayload);
    },
    onSuccess: (result) => {
      setMessage({
        type: "success",
        text: `SQL validada com sucesso em ${result.elapsedMs}ms. Parâmetros usados: ${result.parameterNames.join(", ") || "nenhum"}.`
      });
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const discoverFields = useMutation({
    mutationFn: () => {
      assertSqlReady(form);
      return api.reports.discoverFields(sqlPayload);
    },
    onSuccess: (result) => {
      setForm((current) => ({
        ...current,
        fields: mergeDiscoveredFields(current.fields, result.fields)
      }));
      setMessage({ type: "success", text: `${result.fields.length} campos detectados.` });
      setActiveTab("fields");
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const runSample = useMutation({
    mutationFn: () => {
      assertSqlReady(form);
      return api.reports.sampleSql(sqlPayload);
    },
    onSuccess: (result) => {
      setSample(result);
      setForm((current) => ({
        ...current,
        fields: current.fields.length > 0 ? current.fields : mergeDiscoveredFields(current.fields, result.fields)
      }));
      setMessage({ type: "success", text: `Amostra executada com ${result.rowCount} linhas.` });
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const saveReport = useMutation({
    mutationFn: async () => {
      const errors = validateReportForm(form);
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        throw new Error("Revise os campos obrigatórios antes de salvar.");
      }

      const syncedLayout = syncLayoutWithGroups(form.layout, form.groups);
      const syncedGroups = syncGroupsWithLayout(form.groups, syncedLayout);
      const versionPayload = {
        sqlText: form.sqlText,
        pageConfig: form.pageConfig,
        layout: syncedLayout,
        parameters: form.parameters,
        fields: form.fields,
        variables: form.variables,
        groups: syncedGroups
      };

      if (mode === "create") {
        const created = await api.reports.create({
          name: form.name,
          description: form.description,
          connectionId: form.connectionId,
          sql: form.sqlText
        });
        if (!form.isActive) {
          await api.reports.update(created.id, { isActive: form.isActive });
        }
        await api.reports.updateCurrentVersion(created.id, versionPayload);
        return created.id;
      }

      await api.reports.update(reportId, {
        name: form.name,
        description: form.description,
        connectionId: form.connectionId,
        isActive: form.isActive
      });
      await api.reports.updateCurrentVersion(reportId, versionPayload);
      return reportId;
    },
    onSuccess: async (savedId) => {
      setMessage({ type: "success", text: "Relatório salvo com sucesso." });
      await queryClient.invalidateQueries({ queryKey: ["reports"] });
      await queryClient.invalidateQueries({ queryKey: ["reports", savedId] });
      if (mode === "create") {
        navigate(`/reports/${savedId}/edit`, { replace: true });
      }
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  if (mode === "edit" && reportQuery.isLoading) {
    return <LoadingState label="Carregando relatório" />;
  }

  if (mode === "edit" && reportQuery.error) {
    return <ErrorState error={reportQuery.error} title="Não foi possível carregar o relatório" />;
  }

  const updateForm = (patch: Partial<ReportFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };

  return (
    <div>
      <PageHeader
        title={mode === "create" ? "Novo relatório" : form.name || "Editar relatório"}
        description="Configure dados gerais, SQL, parâmetros, campos detectados e variáveis. Grupos são gerenciados no Designer."
        actions={
          mode === "edit" ? (
            <>
              <ButtonLink to={`/reports/${reportId}/designer`} variant="secondary">
                Designer
              </ButtonLink>
              <ButtonLink to={`/reports/${reportId}/preview`} variant="secondary">
                Preview
              </ButtonLink>
            </>
          ) : null
        }
      />

      <Panel className="overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-line bg-slate-50 p-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "min-w-max rounded-md px-3 py-2 text-sm font-semibold text-muted transition",
                activeTab === tab.key ? "bg-white text-accent shadow-sm" : "hover:bg-white hover:text-ink"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {message ? <MessageBox message={message} /> : null}
          {saveReport.error ? <div className="mb-4"><ErrorState error={saveReport.error} /></div> : null}
          {activeTab === "general" ? (
            <GeneralTab
              form={form}
              connections={connectionsQuery.data ?? []}
              isLoadingConnections={connectionsQuery.isLoading}
              errors={fieldErrors}
              onChange={updateForm}
            />
          ) : null}
          {activeTab === "sql" ? (
            <SqlTab
              form={form}
              sample={sample}
              isValidating={validateSql.isPending}
              isDiscovering={discoverFields.isPending}
              isSampling={runSample.isPending}
              onSqlChange={(sqlText) => updateForm({ sqlText })}
              onValidate={() => validateSql.mutate()}
              onDiscover={() => discoverFields.mutate()}
              onSample={() => runSample.mutate()}
              parameterAnalysis={showParameterAnalysis ? sqlParameterAnalysis : null}
              onDetectParameters={() => setShowParameterAnalysis(true)}
              onCreateParameter={(name) => {
                if (form.parameters.some((parameter) => parameter.name === name)) return;
                updateForm({
                  parameters: [
                    ...form.parameters,
                    {
                      id: makeId(),
                      name,
                      label: name,
                      type: "text",
                      required: true
                    }
                  ]
                });
                setShowParameterAnalysis(true);
              }}
            />
          ) : null}
          {activeTab === "parameters" ? (
            <ParametersTab
              parameters={form.parameters}
              onChange={(parameters) => updateForm({ parameters })}
            />
          ) : null}
          {activeTab === "fields" ? (
            <FieldsTab
              fields={form.fields}
              onChange={(fields) => updateForm({ fields })}
              onCopied={(text) => setMessage({ type: "success", text })}
            />
          ) : null}
          {activeTab === "variables" ? (
            <VariablesTab
              variables={form.variables}
              fields={form.fields}
              groups={form.groups}
              onChange={(variables) => updateForm({ variables })}
            />
          ) : null}
        </div>
      </Panel>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button onClick={() => saveReport.mutate()} disabled={saveReport.isPending}>
          <Save size={17} />
          {saveReport.isPending ? "Salvando..." : "Salvar relatório"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => navigate("/reports")}>
          Voltar
        </Button>
      </div>
    </div>
  );
}

function GeneralTab({
  form,
  connections,
  isLoadingConnections,
  errors,
  onChange
}: {
  form: ReportFormState;
  connections: Array<{ id: string; name: string }>;
  isLoadingConnections: boolean;
  errors: Record<string, string>;
  onChange: (patch: Partial<ReportFormState>) => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Nome">
          <Input value={form.name} onChange={(event) => onChange({ name: event.target.value })} />
          <FieldError message={errors.name} />
        </Field>
        <Field label="Conexão PostgreSQL">
          <Select value={form.connectionId} onChange={(event) => onChange({ connectionId: event.target.value })}>
            <option value="">{isLoadingConnections ? "Carregando..." : "Selecione"}</option>
            {connections.map((connection) => (
              <option key={connection.id} value={connection.id}>
                {connection.name}
              </option>
            ))}
          </Select>
          <FieldError message={errors.connectionId} />
        </Field>
      </div>
      <Field label="Descrição">
        <Textarea value={form.description} onChange={(event) => onChange({ description: event.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm font-medium text-ink">
        <input type="checkbox" checked={form.isActive} onChange={(event) => onChange({ isActive: event.target.checked })} />
        Relatório ativo
      </label>
    </div>
  );
}

function SqlTab({
  form,
  sample,
  isValidating,
  isDiscovering,
  isSampling,
  onSqlChange,
  onValidate,
  onDiscover,
  onSample,
  parameterAnalysis,
  onDetectParameters,
  onCreateParameter
}: {
  form: ReportFormState;
  sample: ReportSqlSampleResult | null;
  isValidating: boolean;
  isDiscovering: boolean;
  isSampling: boolean;
  onSqlChange: (value: string) => void;
  onValidate: () => void;
  onDiscover: () => void;
  onSample: () => void;
  parameterAnalysis: SqlParameterAnalysis | null;
  onDetectParameters: () => void;
  onCreateParameter: (name: string) => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="overflow-hidden rounded-lg border border-line">
        <Editor
          height="360px"
          defaultLanguage="sql"
          theme="vs-light"
          value={form.sqlText}
          onChange={(value) => onSqlChange(value ?? "")}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            wordWrap: "on",
            scrollBeyondLastLine: false
          }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={onValidate} disabled={isValidating}>
          <CheckCircle2 size={16} />
          {isValidating ? "Validando..." : "Validar SQL"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDiscover} disabled={isDiscovering}>
          <ScanSearch size={16} />
          {isDiscovering ? "Detectando..." : "Detectar campos"}
        </Button>
        <Button type="button" variant="secondary" onClick={onSample} disabled={isSampling}>
          <Play size={16} />
          {isSampling ? "Executando..." : "Executar amostra"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDetectParameters}>
          <Braces size={16} />
          Detectar parâmetros da SQL
        </Button>
      </div>
      {parameterAnalysis ? (
        <SqlParameterAnalysisPanel analysis={parameterAnalysis} onCreateParameter={onCreateParameter} />
      ) : null}
      <SampleTable sample={sample} />
    </div>
  );
}

function SqlParameterAnalysisPanel({
  analysis,
  onCreateParameter
}: {
  analysis: SqlParameterAnalysis;
  onCreateParameter: (name: string) => void;
}) {
  const total = analysis.registered.length + analysis.missing.length;

  return (
    <div className="grid gap-3 rounded-md border border-line bg-slate-50 p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">Parâmetros identificados na SQL</h3>
        <p className="mt-1 text-xs text-muted">
          {total === 0
            ? "Nenhum placeholder no formato :nome_parametro foi encontrado."
            : `${total} placeholder${total === 1 ? "" : "s"} encontrado${total === 1 ? "" : "s"}.`}
        </p>
      </div>
      <ParameterAnalysisGroup
        title="Encontrados e cadastrados"
        names={analysis.registered}
        emptyText="Nenhum parâmetro encontrado já está cadastrado."
      />
      <ParameterAnalysisGroup
        title="Encontrados e não cadastrados"
        names={analysis.missing}
        emptyText="Não há parâmetros pendentes de cadastro."
        action={onCreateParameter}
      />
      <ParameterAnalysisGroup
        title="Cadastrados, mas não usados"
        names={analysis.unused}
        emptyText="Todos os parâmetros cadastrados são usados na SQL."
      />
    </div>
  );
}

function ParameterAnalysisGroup({
  title,
  names,
  emptyText,
  action
}: {
  title: string;
  names: string[];
  emptyText: string;
  action?: (name: string) => void;
}) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase text-muted">{title}</div>
      {names.length === 0 ? <p className="mt-1 text-xs text-muted">{emptyText}</p> : null}
      {names.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {names.map((name) => (
            <div key={name} className="flex items-center gap-2 rounded-md border border-line bg-white px-2.5 py-1.5 text-sm">
              <code className="text-accent">:{name}</code>
              {action ? (
                <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => action(name)}>
                  Criar parâmetro
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ParametersTab({
  parameters,
  onChange
}: {
  parameters: ReportParameter[];
  onChange: (parameters: ReportParameter[]) => void;
}) {
  const update = (index: number, patch: Partial<ReportParameter>) => {
    onChange(
      parameters.map((parameter, currentIndex) => {
        if (currentIndex !== index) return parameter;
        const next = { ...parameter, ...patch };

        if (patch.type && !isOptionsParameterType(patch.type)) {
          delete next.options;
          delete next.queryOptions;
        }

        return next;
      })
    );
  };

  return (
    <div className="grid gap-4">
      <div className="rounded-md bg-blue-50 p-3 text-sm text-blue-800">
        Use parâmetros na SQL como <strong>$P{"{nome_parametro}"}</strong> no designer e <strong>:nome_parametro</strong> na consulta.
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            onChange([
              ...parameters,
              {
                id: makeId(),
                name: `param_${parameters.length + 1}`,
                label: "Novo parâmetro",
                type: "text",
                required: false,
                defaultValue: "",
                sampleValue: ""
              }
            ])
          }
        >
          <Plus size={16} />
          Adicionar parâmetro
        </Button>
      </div>
      <div className="grid gap-3">
        {parameters.map((parameter, index) => {
          const nameError = isValidParameterName(parameter.name) ? "" : "Use snake_case ou camelCase simples, sem espaços.";
          return (
            <div key={parameter.id} className="grid gap-4 rounded-md border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-ink">{parameter.label || parameter.name || "Parâmetro"}</h3>
                  <p className="mt-1 text-xs text-muted">Use na SQL como :{parameter.name || "nome_parametro"} e no layout como $P{"{"}{parameter.name || "nome_parametro"}{"}"}.</p>
                </div>
                <Button type="button" variant="ghost" onClick={() => onChange(parameters.filter((_, currentIndex) => currentIndex !== index))}>
                  <Trash2 size={16} />
                  Remover
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_160px_140px]">
                <Field label="Nome">
                  <Input value={parameter.name} onChange={(event) => update(index, { name: event.target.value })} placeholder="data_inicio" />
                  <FieldError message={nameError} />
                </Field>
                <Field label="Label">
                  <Input value={parameter.label} onChange={(event) => update(index, { label: event.target.value })} placeholder="Data inicial" />
                </Field>
                <Field label="Tipo">
                  <Select value={parameter.type} onChange={(event) => update(index, { type: event.target.value as ReportParameterType })}>
                    {parameterTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </Select>
                </Field>
                <label className="mt-7 flex items-center gap-2 text-sm font-medium text-ink">
                  <input type="checkbox" checked={parameter.required} onChange={(event) => update(index, { required: event.target.checked })} />
                  Obrigatório
                </label>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Valor padrão" hint={parameter.type === "multiSelect" ? "Separe múltiplos valores por vírgula." : undefined}>
                  <Input
                    value={valueToInput(parameter.defaultValue)}
                    onChange={(event) => update(index, { defaultValue: inputToValue(event.target.value, parameter.type) })}
                    placeholder="defaultValue"
                  />
                </Field>
                <Field label="Valor de amostra" hint={parameter.type === "multiSelect" ? "Usado para validar SQL e executar amostras." : undefined}>
                  <Input
                    value={valueToInput(parameter.sampleValue)}
                    onChange={(event) => update(index, { sampleValue: inputToValue(event.target.value, parameter.type) })}
                    placeholder="sampleValue"
                  />
                </Field>
                <Field label="Placeholder">
                  <Input
                    value={parameter.placeholder ?? ""}
                    onChange={(event) => update(index, { placeholder: event.target.value })}
                    placeholder="Texto de apoio no preview"
                  />
                </Field>
              </div>

              <Field label="Texto de ajuda">
                <Textarea
                  className="min-h-16"
                  value={parameter.helpText ?? ""}
                  onChange={(event) => update(index, { helpText: event.target.value })}
                  placeholder="Explique quando ou como preencher este parâmetro."
                />
              </Field>

              {isOptionsParameterType(parameter.type) ? (
                <ParameterOptionsEditor parameter={parameter} onChange={(patch) => update(index, patch)} />
              ) : null}
            </div>
          );
        })}
        {parameters.length === 0 ? (
          <EditorEmptyState
            title="Nenhum parâmetro configurado"
            description="Adicione parâmetros quando a consulta precisar receber valores do usuário."
          />
        ) : null}
      </div>
    </div>
  );
}

function ParameterOptionsEditor({
  parameter,
  onChange
}: {
  parameter: ReportParameter;
  onChange: (patch: Partial<ReportParameter>) => void;
}) {
  const options = parameter.options ?? [];
  const queryOptions = parameter.queryOptions ?? { sql: "", valueField: "id", labelField: "label" };

  const updateOption = (index: number, patch: Partial<ReportParameterOption>) => {
    onChange({
      options: options.map((option, currentIndex) => (currentIndex === index ? { ...option, ...patch } : option))
    });
  };

  return (
    <div className="grid gap-4 rounded-md bg-slate-50 p-3">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-ink">Opções estáticas</h4>
            <p className="mt-1 text-xs text-muted">Use para listas pequenas ou valores fixos.</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onChange({ options: [...options, { label: "Nova opção", value: "" }] })}
          >
            <Plus size={15} />
            Adicionar opção
          </Button>
        </div>

        {options.map((option, optionIndex) => (
          <div key={optionIndex} className="grid gap-2 md:grid-cols-[1fr_1fr_44px]">
            <Input value={option.label} onChange={(event) => updateOption(optionIndex, { label: event.target.value })} placeholder="Label" />
            <Input
              value={valueToInput(option.value)}
              onChange={(event) => updateOption(optionIndex, { value: event.target.value })}
              placeholder="Valor"
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange({ options: options.filter((_, currentIndex) => currentIndex !== optionIndex) })}
            >
              <Trash2 size={15} />
            </Button>
          </div>
        ))}

        {options.length === 0 ? <div className="py-3 text-xs text-muted">Nenhuma opção estática configurada.</div> : null}
      </div>

      <div className="grid gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-ink">Opções por SQL</h4>
            <p className="mt-1 text-xs text-muted">A SQL deve retornar as colunas configuradas em valor e label.</p>
          </div>
          <Button type="button" variant="ghost" onClick={() => onChange({ queryOptions: undefined })}>
            Limpar SQL
          </Button>
        </div>

        <Field label="SQL de opções">
          <Textarea
            value={queryOptions.sql}
            onChange={(event) => onChange({ queryOptions: { ...queryOptions, sql: event.target.value } })}
            placeholder="SELECT id, descricao AS label FROM loja ORDER BY descricao"
          />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Campo de valor">
            <Input
              value={queryOptions.valueField}
              onChange={(event) => onChange({ queryOptions: { ...queryOptions, valueField: event.target.value } })}
              placeholder="id"
            />
          </Field>
          <Field label="Campo de label">
            <Input
              value={queryOptions.labelField}
              onChange={(event) => onChange({ queryOptions: { ...queryOptions, labelField: event.target.value } })}
              placeholder="label"
            />
          </Field>
        </div>
      </div>
    </div>
  );
}

function FieldsTab({
  fields,
  onChange,
  onCopied
}: {
  fields: ReportField[];
  onChange: (fields: ReportField[]) => void;
  onCopied: (text: string) => void;
}) {
  const update = (index: number, patch: Partial<ReportField>) => {
    onChange(fields.map((field, currentIndex) => (currentIndex === index ? { ...field, ...patch } : field)));
  };

  return (
    <div className="grid gap-4">
      {fields.length === 0 ? (
        <EditorEmptyState
          title="Nenhum campo detectado"
          description="Volte à aba SQL e use Detectar campos para preencher esta lista."
        />
      ) : null}
      {fields.length > 0 ? (
        <div className="overflow-auto rounded-md border border-line">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-muted">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">Tipo interno</th>
                <th className="px-3 py-2">Tipo PostgreSQL</th>
                <th className="px-3 py-2">Visível</th>
                <th className="px-3 py-2">Formato</th>
                <th className="px-3 py-2">Expressão</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field, index) => (
                <tr key={field.name} className="border-t border-line">
                  <td className="px-3 py-2 font-medium text-ink">{field.name}</td>
                  <td className="px-3 py-2">
                    <Input value={field.label ?? field.name} onChange={(event) => update(index, { label: event.target.value })} />
                  </td>
                  <td className="px-3 py-2 text-muted">{field.type}</td>
                  <td className="px-3 py-2 text-muted">{field.pgTypeName ?? field.databaseType}</td>
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={field.visible ?? true} onChange={(event) => update(index, { visible: event.target.checked })} />
                  </td>
                  <td className="px-3 py-2">
                    <Select value={field.format ?? defaultFieldFormat(field.type)} onChange={(event) => update(index, { format: event.target.value as FieldFormat })}>
                      {fieldFormats.map((format) => (
                        <option key={format} value={format}>
                          {format}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-3 py-2">
                    <Button type="button" variant="secondary" onClick={() => copyFieldExpression(field.name, onCopied)}>
                      <Copy size={15} />
                      $F{"{"}{field.name}{"}"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function VariablesTab({
  variables,
  fields,
  groups,
  onChange
}: {
  variables: ReportVariable[];
  fields: ReportField[];
  groups: ReportGroup[];
  onChange: (variables: ReportVariable[]) => void;
}) {
  const update = (index: number, patch: Partial<ReportVariable>) => {
    onChange(
      variables.map((variable, currentIndex) => {
        if (currentIndex !== index) return variable;
        const next = { ...variable, ...patch };
        if (patch.resetType === "group" && !next.resetGroupName) {
          next.resetGroupName = groups[0]?.name ?? "";
        }
        if (patch.resetType && patch.resetType !== "group") {
          delete next.resetGroupName;
        }
        return { ...next, expression: variableExpression(next) };
      })
    );
  };

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            const fieldName = fields[0]?.name ?? "";
            onChange([
              ...variables,
              {
                id: makeId(),
                name: `total_${fieldName || variables.length + 1}`,
                label: "Nova variável",
                type: "decimal",
                calculation: "sum",
                fieldName,
                resetType: "report",
                resetGroupName: undefined,
                expression: fieldName ? `sum(${fieldName})` : "sum(campo)"
              }
            ]);
          }}
        >
          <Plus size={16} />
          Adicionar variável
        </Button>
      </div>
      <div className="grid gap-3">
        {variables.map((variable, index) => {
          const nameError = isValidParameterName(variable.name) ? "" : "Use snake_case ou camelCase simples, sem espaços.";
          return (
            <div key={variable.id} className="grid gap-3 rounded-md border border-line p-3">
              <div className="grid gap-3 xl:grid-cols-[1fr_1fr_130px_120px_1fr_44px]">
                <div>
                  <Input value={variable.name} onChange={(event) => update(index, { name: event.target.value })} placeholder="name" />
                  <FieldError message={nameError} />
                </div>
                <Input value={variable.label ?? ""} onChange={(event) => update(index, { label: event.target.value })} placeholder="label" />
                <Select value={variable.type} onChange={(event) => update(index, { type: event.target.value as ReportFieldType })}>
                  {variableTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
                <Select value={variable.calculation ?? "sum"} onChange={(event) => update(index, { calculation: event.target.value as Calculation })}>
                  {calculations.map((calculation) => (
                    <option key={calculation} value={calculation}>
                      {calculation}
                    </option>
                  ))}
                </Select>
                <Select value={variable.fieldName ?? ""} onChange={(event) => update(index, { fieldName: event.target.value })}>
                  <option value="">Campo</option>
                  {fields.map((field) => (
                    <option key={field.name} value={field.name}>
                      {field.name}
                    </option>
                  ))}
                </Select>
                <Button type="button" variant="ghost" onClick={() => onChange(variables.filter((_, currentIndex) => currentIndex !== index))}>
                  <Trash2 size={16} />
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-[160px_1fr_1fr]">
                <Select value={variable.resetType ?? "report"} onChange={(event) => update(index, { resetType: event.target.value as ResetType })}>
                  {resetTypes.map((resetType) => (
                    <option key={resetType} value={resetType}>
                      reset: {resetType}
                    </option>
                  ))}
                </Select>
                <Select
                  value={variable.resetGroupName ?? ""}
                  disabled={(variable.resetType ?? "report") !== "group"}
                  onChange={(event) => update(index, { resetGroupName: event.target.value })}
                >
                  <option value="">Grupo</option>
                  {groups.map((group) => (
                    <option key={group.id} value={group.name}>
                      {group.name}
                    </option>
                  ))}
                </Select>
                <Input value={variableExpression(variable)} readOnly />
              </div>
            </div>
          );
        })}
        {variables.length === 0 ? (
          <EditorEmptyState
            title="Nenhuma variável configurada"
            description="Adicione totalizadores como soma, média, mínimo, máximo ou contagem."
          />
        ) : null}
      </div>
    </div>
  );
}

function SampleTable({ sample }: { sample: ReportSqlSampleResult | null }) {
  if (!sample) {
    return <div className="rounded-md bg-slate-50 p-4 text-sm text-muted">Execute uma amostra para visualizar até 50 linhas.</div>;
  }

  return (
    <div className="overflow-auto rounded-md border border-line">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-muted">
          <tr>
            {sample.fields.map((field) => (
              <th key={field.name} className="border-b border-line px-3 py-2">
                {field.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sample.rows.map((row, index) => (
            <tr key={index} className="border-b border-line">
              {sample.fields.map((field) => (
                <td key={field.name} className="px-3 py-2 text-muted">
                  {formatCell(row[field.name])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MessageBox({ message }: { message: MessageState }) {
  return (
    <div
      className={cn(
        "mb-4 rounded-md border p-3 text-sm",
        message.type === "success" && "border-teal-200 bg-teal-50 text-teal-800",
        message.type === "error" && "border-red-200 bg-red-50 text-red-700",
        message.type === "info" && "border-blue-200 bg-blue-50 text-blue-800"
      )}
    >
      {message.text}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="text-xs font-normal text-red-600">{message}</span>;
}

function EditorEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="grid justify-items-center py-8 text-center">
      <CircleDashed size={24} className="text-slate-400" aria-hidden="true" />
      <div className="mt-3 text-sm font-semibold text-ink">{title}</div>
      <div className="mt-1 max-w-lg text-sm leading-6 text-muted">{description}</div>
    </div>
  );
}

function reportToForm(report: Report): ReportFormState {
  const version = report.currentVersion;
  const layout = version?.layout ?? report.layout ?? DEFAULT_REPORT_LAYOUT;
  const groups = normalizeGroups(version?.groups ?? report.groups ?? [], layout);

  return {
    name: report.name,
    description: report.description ?? "",
    connectionId: report.connectionId,
    isActive: report.isActive,
    sqlText: version?.sqlText ?? report.sql ?? "",
    parameters: normalizeParameters(version?.parameters ?? report.parameters),
    fields: normalizeFields(version?.fields ?? report.fields),
    variables: normalizeVariables(version?.variables ?? report.variables),
    groups,
    pageConfig: version?.pageConfig ?? report.layout?.pageConfig ?? DEFAULT_REPORT_PAGE_CONFIG,
    layout: syncLayoutWithGroups(layout, groups)
  };
}

function normalizeParameters(parameters: ReportParameter[]): ReportParameter[] {
  return parameters.map((parameter) => ({
    ...parameter,
    type: normalizeParameterType(parameter.type),
    label: parameter.label ?? parameter.name,
    required: Boolean(parameter.required),
    options: Array.isArray(parameter.options) ? parameter.options : undefined,
    queryOptions: normalizeQueryOptions(parameter.queryOptions)
  }));
}

function normalizeFields(fields: ReportField[]): ReportField[] {
  return fields.map((field) => ({
    ...field,
    label: field.label ?? field.name,
    visible: field.visible ?? true,
    format: field.format ?? defaultFieldFormat(field.type)
  }));
}

function normalizeVariables(variables: ReportVariable[]): ReportVariable[] {
  return variables.map((variable) => ({
    ...variable,
    label: variable.label ?? variable.name,
    calculation: variable.calculation ?? "sum",
    resetType: variable.resetType ?? "report",
    expression: variableExpression(variable)
  }));
}

function normalizeGroups(groups: ReportGroup[], layout: ReportLayout): ReportGroup[] {
  return groups.map((group) => {
    const name = group.name || `grupo_${group.fieldName || "campo"}`;
    return {
      ...group,
      id: group.id || makeId(),
      name,
      fieldName: group.fieldName ?? "",
      sortDirection: group.sortDirection ?? "asc",
      enabled: group.enabled !== false,
      headerBand: normalizeGroupBand(findBand(layout, groupHeaderBandId(name)) ?? group.headerBand, groupHeaderBandId(name), 40),
      footerBand: normalizeGroupBand(findBand(layout, groupFooterBandId(name)) ?? group.footerBand, groupFooterBandId(name), 40)
    };
  });
}

function syncLayoutWithGroups(layout: ReportLayout, groups: ReportGroup[]): ReportLayout {
  const allowedGroupBandIds = new Set(groups.flatMap((group) => [groupHeaderBandId(group.name), groupFooterBandId(group.name)]));
  const existingBands = (layout.bands ?? []).filter((band) => !isGroupBandId(band.id) || allowedGroupBandIds.has(band.id));
  const byId = new Map(existingBands.map((band) => [band.id || band.type, band]));

  const detailBand = DEFAULT_REPORT_BANDS.find((band) => band.id === "detail");
  if (!byId.has("detail") && detailBand) {
    byId.set("detail", { ...detailBand, components: [] });
  }

  for (const group of groups) {
    const headerId = groupHeaderBandId(group.name);
    const footerId = groupFooterBandId(group.name);
    byId.set(headerId, normalizeGroupBand(byId.get(headerId) ?? group.headerBand, headerId, group.headerBand?.height ?? 40));
    byId.set(footerId, normalizeGroupBand(byId.get(footerId) ?? group.footerBand, footerId, group.footerBand?.height ?? 40));
  }

  return {
    ...layout,
    pageConfig: layout.pageConfig ?? DEFAULT_REPORT_PAGE_CONFIG,
    bands: orderBandsWithGroups(Array.from(byId.values()), groups),
    page: layout.page ?? {
      width: layout.pageConfig?.widthPx ?? DEFAULT_REPORT_PAGE_CONFIG.widthPx,
      height: layout.pageConfig?.heightPx ?? DEFAULT_REPORT_PAGE_CONFIG.heightPx,
      margin: layout.pageConfig?.marginTop ?? DEFAULT_REPORT_PAGE_CONFIG.marginTop
    },
    elements: layout.elements ?? []
  };
}

function syncGroupsWithLayout(groups: ReportGroup[], layout: ReportLayout): ReportGroup[] {
  return groups.map((group) => ({
    ...group,
    headerBand: normalizeGroupBand(findBand(layout, groupHeaderBandId(group.name)) ?? group.headerBand, groupHeaderBandId(group.name), 40),
    footerBand: normalizeGroupBand(findBand(layout, groupFooterBandId(group.name)) ?? group.footerBand, groupFooterBandId(group.name), 40)
  }));
}

function orderBandsWithGroups(bands: ReportBandDefinition[], groups: ReportGroup[]): ReportBandDefinition[] {
  const order = [
    "title",
    "pageHeader",
    "columnHeader",
    ...groups.map((group) => groupHeaderBandId(group.name)),
    "detail",
    ...groups.map((group) => groupFooterBandId(group.name)).reverse(),
    "columnFooter",
    "pageFooter",
    "summary"
  ];
  return [...bands].sort((left, right) => {
    const leftIndex = order.indexOf(left.id);
    const rightIndex = order.indexOf(right.id);
    return (leftIndex === -1 ? order.length : leftIndex) - (rightIndex === -1 ? order.length : rightIndex);
  });
}

function normalizeGroupBand(
  band: ReportBandDefinition | undefined,
  id: string,
  fallbackHeight: number
): ReportBandDefinition {
  return {
    id,
    type: id as ReportBandDefinition["type"],
    height: Math.max(24, Number(band?.height ?? fallbackHeight)),
    enabled: band?.enabled !== false,
    components: band?.components ?? []
  };
}

function findBand(layout: ReportLayout, bandId: string): ReportBandDefinition | undefined {
  return layout.bands?.find((band) => band.id === bandId);
}

function groupHeaderBandId(groupName: string): string {
  return `groupHeader:${groupName}`;
}

function groupFooterBandId(groupName: string): string {
  return `groupFooter:${groupName}`;
}

function isGroupBandId(bandId: string): boolean {
  return bandId.startsWith("groupHeader:") || bandId.startsWith("groupFooter:");
}

function mergeDiscoveredFields(currentFields: ReportField[], discovered: Array<{ name: string; label: string; pgTypeName: string; type: ReportFieldType }>): ReportField[] {
  return discovered.map((field) => {
    const current = currentFields.find((candidate) => candidate.name === field.name);
    return {
      ...current,
      name: field.name,
      label: current?.label ?? field.label ?? field.name,
      type: field.type,
      pgTypeName: field.pgTypeName,
      databaseType: field.pgTypeName,
      visible: current?.visible ?? true,
      format: current?.format ?? defaultFieldFormat(field.type)
    };
  });
}

function validateReportForm(form: ReportFormState) {
  const errors: Record<string, string> = {};
  if (form.name.trim().length < 2) errors.name = "Informe um nome com pelo menos 2 caracteres.";
  if (!form.connectionId) errors.connectionId = "Selecione uma conexão PostgreSQL.";
  if (!form.sqlText.trim()) errors.sqlText = "Informe a SQL do relatório.";
  if (form.parameters.some((parameter) => !isValidParameterName(parameter.name))) {
    errors.parameters = "Revise os nomes dos parâmetros.";
  }
  if (form.variables.some((variable) => variable.resetType === "group" && !variable.resetGroupName)) {
    errors.variables = "Variáveis com reset por grupo precisam informar o grupo.";
  }
  return errors;
}

function assertSqlReady(form: ReportFormState) {
  const errors = validateReportForm(form);
  if (errors.connectionId) throw new Error(errors.connectionId);
  if (errors.sqlText) throw new Error(errors.sqlText);
  const invalidParameter = form.parameters.find((parameter) => !isValidParameterName(parameter.name));
  if (invalidParameter) throw new Error(`Parâmetro inválido: ${invalidParameter.name}`);
}

function isValidParameterName(value: string) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

function normalizeParameterType(type: ReportParameterType): ReportParameterType {
  if (type === "string") return "text";
  if (type === "number") return "decimal";
  return type;
}

function normalizeQueryOptions(queryOptions: ReportParameter["queryOptions"]): ReportParameter["queryOptions"] {
  if (!queryOptions) return undefined;
  return {
    sql: queryOptions.sql ?? "",
    valueField: queryOptions.valueField ?? "id",
    labelField: queryOptions.labelField ?? "label"
  };
}

function isOptionsParameterType(type: ReportParameterType) {
  return type === "select" || type === "multiSelect";
}

function defaultFieldFormat(type: ReportFieldType): FieldFormat {
  if (type === "integer" || type === "decimal" || type === "number") return "number";
  if (type === "date") return "date";
  if (type === "datetime") return "datetime";
  return "text";
}

function variableExpression(variable: Partial<ReportVariable>) {
  const calculation = variable.calculation ?? "sum";
  const fieldName = variable.fieldName || "campo";
  return `${calculation}(${fieldName})`;
}

function copyFieldExpression(fieldName: string, onCopied: (text: string) => void) {
  const expression = `$F{${fieldName}}`;
  void navigator.clipboard?.writeText(expression);
  onCopied(`Expressão copiada: ${expression}`);
}

function valueToInput(value: ReportParameterValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((item) => valueToInput(item)).join(", ");
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function inputToValue(value: string, type: ReportParameterType): ReportParameterValue {
  if (type === "multiSelect") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (value === "") return "";
  if (type === "boolean") {
    if (value === "true" || value === "1") return true;
    if (value === "false" || value === "0") return false;
  }
  return value;
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function friendlyError(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível completar a operação.";
}
