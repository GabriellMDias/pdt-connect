import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import DateRange from "../../components/inputs/DateRange";
import TimezoneSelect from "../../components/inputs/TimezoneSelect";
import PermissionGate from "../../components/PermissionGate";
import SimpleTable from "../../components/table/SimpleTable";
import { useAuth } from "../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../services/permission";
import { reportEmailSchedulesApi } from "./api";
import ReportDialog from "./components/ReportDialog";
import type {
  ReportEmailDefinition,
  ReportEmailSchedule,
  ReportParameter,
  ReportParameterOption,
  ReportScheduleParameterMode,
  ReportScheduleParameterValue,
} from "./types";

type ReportOption = { id: string; key: string; name: string };
type Recipient = { id: number; name: string; email: string };
type ScheduleType = "CRON" | "INTERVAL" | "DAILY_AT" | "WEEKLY_AT";

type FormState = {
  name: string;
  description: string;
  reportId: string;
  enabled: boolean;
  notificarSucesso: boolean;
  notificarFalha: boolean;
  scheduleType: ScheduleType;
  cron: string;
  intervalSeconds: number;
  dailyTime: string;
  weeklyWeekday: number;
  weeklyTime: string;
  timezone: string;
  maxAttempts: number;
  retryDelaySeconds: number;
  recipientUserIds: number[];
  parameterValues: Record<string, ReportScheduleParameterValue>;
  subjectTemplate: string;
  bodyTemplate: string;
};

const emptyForm = (): FormState => ({
  name: "",
  description: "",
  reportId: "",
  enabled: true,
  notificarSucesso: false,
  notificarFalha: true,
  scheduleType: "DAILY_AT",
  cron: "0 0 9 * * *",
  intervalSeconds: 3600,
  dailyTime: "09:00",
  weeklyWeekday: 1,
  weeklyTime: "09:00",
  timezone: "America/Sao_Paulo",
  maxAttempts: 3,
  retryDelaySeconds: 60,
  recipientUserIds: [],
  parameterValues: {},
  subjectTemplate: "{{report.name}} - {{execution.date}}",
  bodyTemplate:
    "Olá,\n\nSegue em anexo o relatório {{report.name}}, gerado em {{execution.date}}.",
});

export default function ReportEmailSchedulesPage() {
  const { token, permissions, userId } = useAuth();
  const [items, setItems] = useState<ReportEmailSchedule[]>([]);
  const [reports, setReports] = useState<ReportOption[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [editing, setEditing] = useState<ReportEmailSchedule | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [definition, setDefinition] = useState<ReportEmailDefinition | null>(
    null,
  );
  const [options, setOptions] = useState<
    Record<string, ReportParameterOption[]>
  >({});
  const [preview, setPreview] = useState<Awaited<
    ReturnType<typeof reportEmailSchedulesApi.preview>
  > | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(false);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [definitionLoading, setDefinitionLoading] = useState(false);
  const [definitionError, setDefinitionError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [deleting, setDeleting] = useState<ReportEmailSchedule | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  const metadataRequest = useRef<AbortController | null>(null);
  const definitionRequest = useRef<AbortController | null>(null);
  const previewRequest = useRef<AbortController | null>(null);
  const mutationInProgress = useRef(false);
  const canEdit =
    userId === 0 ||
    (hasPermission((permissions ?? []) as PermissionBag, "codeJobs:editar") &&
      hasPermission((permissions ?? []) as PermissionBag, "reports:consultar"));
  const canRun =
    userId === 0 ||
    (hasPermission((permissions ?? []) as PermissionBag, "codeJobs:executar") &&
      hasPermission((permissions ?? []) as PermissionBag, "reports:consultar"));

  const load = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const schedules = await reportEmailSchedulesApi.list(
        token,
        controller.signal,
      );
      if (!controller.signal.aborted) setItems(schedules);
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
    return () => {
      listRequest.current?.abort();
      metadataRequest.current?.abort();
      definitionRequest.current?.abort();
      previewRequest.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    previewRequest.current?.abort();
    setPreview(null);
    setPreviewing(false);
  }, [form]);

  const loadMetadata = async () => {
    metadataRequest.current?.abort();
    const controller = new AbortController();
    metadataRequest.current = controller;
    setMetadataLoading(true);
    setMetadataError(null);
    try {
      const [reportItems, recipientItems] = await Promise.all([
        reportEmailSchedulesApi.reports(token, controller.signal),
        reportEmailSchedulesApi.recipients(token, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setReports(reportItems);
      setRecipients(recipientItems);
    } catch (error) {
      if (!controller.signal.aborted) setMetadataError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setMetadataLoading(false);
    }
  };

  const openEditor = (item?: ReportEmailSchedule) => {
    if (mutationInProgress.current) return;
    const next = item ? formFromSchedule(item) : emptyForm();
    definitionRequest.current?.abort();
    setDefinition(null);
    setDefinitionError(null);
    setDefinitionLoading(false);
    setOptions({});
    setReports([]);
    setRecipients([]);
    setEditing(item ?? null);
    setForm(next);
    void loadMetadata();
    if (next.reportId) void loadDefinition(next.reportId, next.parameterValues);
  };

  const closeEditor = () => {
    if (mutationInProgress.current) return;
    metadataRequest.current?.abort();
    definitionRequest.current?.abort();
    previewRequest.current?.abort();
    setForm(null);
    setEditing(null);
  };

  const loadDefinition = async (
    reportId: string,
    currentValues: Record<string, ReportScheduleParameterValue> = {},
  ) => {
    definitionRequest.current?.abort();
    const controller = new AbortController();
    definitionRequest.current = controller;
    setDefinition(null);
    setOptions({});
    setDefinitionError(null);
    setDefinitionLoading(Boolean(reportId));
    if (!reportId) return;
    try {
      const loaded = await reportEmailSchedulesApi.definition(
        token,
        reportId,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const selectable = loaded.parameters.filter(
        (parameter) =>
          parameter.type === "select" || parameter.type === "multiSelect",
      );
      const optionEntries = await Promise.all(
        selectable.map(
          async (parameter) =>
            [
              parameter.name,
              parameter.source === "DATA_DICTIONARY"
                ? await reportEmailSchedulesApi.options(
                    token,
                    reportId,
                    parameter.name,
                    controller.signal,
                  )
                : (parameter.options ?? []),
            ] as const,
        ),
      );
      if (controller.signal.aborted) return;
      setDefinition(loaded);
      setOptions(Object.fromEntries(optionEntries));
      setForm((current) =>
        current?.reportId === reportId
          ? {
              ...current,
              reportId,
              parameterValues: Object.fromEntries(
                loaded.parameters.map((parameter) => [
                  parameter.name,
                  currentValues[parameter.name] ?? {
                    mode: "STATIC",
                    value:
                      parameter.defaultValue ??
                      defaultParameterValue(parameter),
                  },
                ]),
              ),
            }
          : current,
      );
    } catch (error) {
      if (!controller.signal.aborted) setDefinitionError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setDefinitionLoading(false);
    }
  };

  const payload = () => {
    if (!form) return null;
    return {
      name: form.name,
      description: form.description || null,
      reportId: form.reportId,
      format: "PDF",
      parameterValues: form.parameterValues,
      recipientUserIds: form.recipientUserIds,
      subjectTemplate: form.subjectTemplate,
      bodyTemplate: form.bodyTemplate,
      enabled: form.enabled,
      notificarSucesso: form.notificarSucesso,
      notificarFalha: form.notificarFalha,
      scheduleType: form.scheduleType,
      ...(form.scheduleType === "CRON"
        ? { cron: { cron: form.cron, timezone: form.timezone } }
        : form.scheduleType === "INTERVAL"
          ? { interval: { everySeconds: form.intervalSeconds } }
          : form.scheduleType === "DAILY_AT"
            ? { dailyAt: { time: form.dailyTime, timezone: form.timezone } }
            : {
                weeklyAt: {
                  weekday: form.weeklyWeekday,
                  time: form.weeklyTime,
                  timezone: form.timezone,
                },
              }),
      maxAttempts: form.maxAttempts,
      retryDelaySeconds: form.retryDelaySeconds,
    };
  };

  const save = async () => {
    if (
      mutationInProgress.current ||
      !canEdit ||
      metadataLoading ||
      metadataError ||
      definitionLoading ||
      !definition
    )
      return;
    const body = payload();
    if (
      !body ||
      !form?.name.trim() ||
      !form.reportId ||
      !form.recipientUserIds.length
    )
      return;
    mutationInProgress.current = true;
    setSaving(true);
    try {
      if (editing)
        await reportEmailSchedulesApi.update(token, editing.id, body);
      else await reportEmailSchedulesApi.create(token, body);
      toast.success("Agendamento salvo.");
      setForm(null);
      setEditing(null);
      await load();
    } catch (error) {
      showError(error);
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  };

  const previewEmail = async () => {
    if (
      !form ||
      previewing ||
      !definition ||
      definitionLoading ||
      metadataLoading ||
      metadataError
    )
      return;
    previewRequest.current?.abort();
    const controller = new AbortController();
    previewRequest.current = controller;
    setPreviewing(true);
    setPreview(null);
    try {
      const next = await reportEmailSchedulesApi.preview(
        token,
        {
          reportId: form.reportId,
          parameterValues: form.parameterValues,
          recipientUserIds: form.recipientUserIds,
          subjectTemplate: form.subjectTemplate,
          bodyTemplate: form.bodyTemplate,
          timezone: form.timezone,
        },
        controller.signal,
      );
      if (!controller.signal.aborted) setPreview(next);
    } catch (error) {
      if (!controller.signal.aborted) showError(error);
    } finally {
      if (!controller.signal.aborted) setPreviewing(false);
    }
  };

  const remove = async (item: ReportEmailSchedule) => {
    if (mutationInProgress.current || !canEdit) return;
    mutationInProgress.current = true;
    setSaving(true);
    try {
      await reportEmailSchedulesApi.remove(token, item.id);
      toast.success("Agendamento excluído.");
      setDeleting(null);
      await load();
    } catch (error) {
      showError(error);
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  };

  const runNow = async (item: ReportEmailSchedule) => {
    if (mutationInProgress.current || !canRun) return;
    mutationInProgress.current = true;
    setRunningId(item.id);
    try {
      await reportEmailSchedulesApi.runNow(token, item.id);
      toast.success("Relatório gerado e envio processado.");
      await load();
    } catch (error) {
      showError(error);
    } finally {
      mutationInProgress.current = false;
      setRunningId(null);
    }
  };

  return (
    <Layout title="Relatórios por e-mail">
      <PermissionGate required="codeJobs:consultar">
        <div className="space-y-4">
          <header className="flex justify-end gap-3">
            {canEdit && (
              <DefaultButton
                iconLeft={<AddIcon />}
                disabled={saving || Boolean(runningId)}
                onClick={() => openEditor()}
              >
                Novo agendamento
              </DefaultButton>
            )}
          </header>

          {loadError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300"
            >
              {loadError}
              <DefaultButton
                variant="secondary"
                disabled={loading}
                onClick={() => void load()}
              >
                Tentar novamente
              </DefaultButton>
            </div>
          )}
          {loading && items.length > 0 && (
            <p role="status" className="text-sm text-neutral-500">
              Atualizando...
            </p>
          )}
          <SimpleTable<ReportEmailSchedule>
            data={items}
            loading={loading && items.length === 0}
            emptyMessage={
              loadError
                ? "Não foi possível carregar os agendamentos."
                : "Nenhum relatório agendado."
            }
            getRowKey={(item) => item.id}
            wrapperClassName="max-h-[70vh] overflow-auto rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900"
            stickyHeader
            columns={[
              {
                key: "name",
                header: "Agendamento",
                sortable: true,
                sortAccessor: (item) => item.codeJob.name,
                cell: (item) => (
                  <div>
                    <div className="font-medium">{item.codeJob.name}</div>
                    <div className="text-xs text-neutral-500">
                      {item.report.name}
                    </div>
                  </div>
                ),
                overflow: "wrap",
              },
              {
                key: "schedule",
                header: "Recorrência",
                cell: scheduleText,
                overflow: "wrap",
              },
              {
                key: "recipients",
                header: "Destinatários",
                cell: (item) =>
                  item.recipients
                    .map((recipient) => recipient.user.name)
                    .join(", "),
                overflow: "wrap",
              },
              {
                key: "status",
                header: "Status",
                cell: (item) => (item.codeJob.enabled ? "Ativo" : "Inativo"),
              },
              {
                key: "actions",
                header: "Ações",
                cell: (item) => (
                  <div className="flex gap-2">
                    {canRun && (
                      <DefaultButton
                        variant="secondary"
                        iconLeft={<PlayArrowIcon />}
                        disabled={saving || Boolean(runningId)}
                        onClick={() => void runNow(item)}
                      >
                        {runningId === item.id ? "Executando..." : "Executar"}
                      </DefaultButton>
                    )}
                    {canEdit && (
                      <DefaultButton
                        variant="secondary"
                        iconLeft={<EditIcon />}
                        disabled={saving || Boolean(runningId)}
                        onClick={() => openEditor(item)}
                      >
                        Editar
                      </DefaultButton>
                    )}
                    {canEdit && (
                      <DefaultButton
                        variant="secondary"
                        iconLeft={<DeleteIcon />}
                        disabled={saving || Boolean(runningId)}
                        onClick={() => setDeleting(item)}
                      >
                        Excluir
                      </DefaultButton>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </PermissionGate>

      {form && (
        <ReportDialog
          title={`${editing ? "Editar" : "Novo"} agendamento`}
          onClose={closeEditor}
          busy={saving}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            {metadataLoading && (
              <p role="status" className="px-5 pt-5 text-sm text-neutral-500">
                Carregando relatórios e destinatários...
              </p>
            )}
            {metadataError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 p-5 text-sm text-red-700 dark:text-red-300"
              >
                {metadataError}
                <DefaultButton
                  type="button"
                  variant="secondary"
                  onClick={() => void loadMetadata()}
                >
                  Tentar novamente
                </DefaultButton>
              </div>
            )}
            <fieldset
              disabled={saving || metadataLoading || Boolean(metadataError)}
              className="grid gap-5 p-5 lg:grid-cols-2"
            >
              <section className="space-y-4">
                <h3 className="font-semibold">Relatório e recorrência</h3>
                <DefaultInput
                  label="Nome do agendamento"
                  aria-label="Nome do agendamento"
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                />
                <DefaultInput
                  label="Descrição"
                  aria-label="Descrição"
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                />
                <DefaultSelect
                  label="Relatório publicado"
                  aria-label="Relatório publicado"
                  value={form.reportId}
                  syncUrl={false}
                  options={[
                    { value: "", label: "Selecione" },
                    ...reports.map((report) => ({
                      value: report.id,
                      label: report.name,
                    })),
                  ]}
                  onChangeValue={(value) => {
                    const reportId = String(value);
                    setForm({ ...form, reportId, parameterValues: {} });
                    void loadDefinition(reportId);
                  }}
                />
                <div className="grid grid-cols-2 gap-3">
                  <DefaultSelect
                    label="Recorrência"
                    aria-label="Recorrência"
                    value={form.scheduleType}
                    syncUrl={false}
                    options={[
                      { value: "DAILY_AT", label: "Diariamente" },
                      { value: "WEEKLY_AT", label: "Semanalmente" },
                      { value: "CRON", label: "CRON" },
                      { value: "INTERVAL", label: "Intervalo" },
                    ]}
                    onChangeValue={(value) =>
                      setForm({ ...form, scheduleType: value as ScheduleType })
                    }
                  />
                  {form.scheduleType === "DAILY_AT" && (
                    <DefaultInput
                      type="time"
                      label="Horário"
                      aria-label="Horário"
                      value={form.dailyTime}
                      onChange={(event) =>
                        setForm({ ...form, dailyTime: event.target.value })
                      }
                    />
                  )}
                  {form.scheduleType === "WEEKLY_AT" && (
                    <DefaultInput
                      type="time"
                      label="Horário"
                      aria-label="Horário"
                      value={form.weeklyTime}
                      onChange={(event) =>
                        setForm({ ...form, weeklyTime: event.target.value })
                      }
                    />
                  )}
                  {form.scheduleType === "CRON" && (
                    <DefaultInput
                      label="CRON"
                      aria-label="CRON"
                      value={form.cron}
                      onChange={(event) =>
                        setForm({ ...form, cron: event.target.value })
                      }
                    />
                  )}
                  {form.scheduleType === "INTERVAL" && (
                    <DefaultInput
                      type="number"
                      min={60}
                      label="Intervalo (segundos)"
                      aria-label="Intervalo (segundos)"
                      value={form.intervalSeconds}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          intervalSeconds: Number(event.target.value),
                        })
                      }
                    />
                  )}
                </div>
                {form.scheduleType === "WEEKLY_AT" && (
                  <DefaultSelect
                    label="Dia da semana"
                    aria-label="Dia da semana"
                    value={form.weeklyWeekday}
                    syncUrl={false}
                    options={[
                      "Domingo",
                      "Segunda",
                      "Terça",
                      "Quarta",
                      "Quinta",
                      "Sexta",
                      "Sábado",
                    ].map((label, value) => ({ value, label }))}
                    onChangeValue={(value) =>
                      setForm({ ...form, weeklyWeekday: Number(value) })
                    }
                  />
                )}
                {form.scheduleType !== "INTERVAL" && (
                  <TimezoneSelect
                    label="Fuso horário"
                    value={form.timezone}
                    onChange={(event) =>
                      setForm({ ...form, timezone: event.target.value })
                    }
                    preferred={["America/Sao_Paulo", "UTC"]}
                    showOffset
                    includeUTC
                  />
                )}
                <div className="grid grid-cols-2 gap-3">
                  <DefaultInput
                    type="number"
                    min={1}
                    max={5}
                    label="Tentativas"
                    aria-label="Tentativas"
                    value={form.maxAttempts}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        maxAttempts: Number(event.target.value),
                      })
                    }
                  />
                  <DefaultInput
                    type="number"
                    min={1}
                    max={3600}
                    label="Intervalo entre tentativas (s)"
                    aria-label="Intervalo entre tentativas (s)"
                    value={form.retryDelaySeconds}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        retryDelaySeconds: Number(event.target.value),
                      })
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                  <Check
                    label="Ativo"
                    checked={form.enabled}
                    onChange={(enabled) => setForm({ ...form, enabled })}
                  />
                  <Check
                    label="Notificar sucesso"
                    checked={form.notificarSucesso}
                    onChange={(notificarSucesso) =>
                      setForm({ ...form, notificarSucesso })
                    }
                  />
                  <Check
                    label="Notificar falha"
                    checked={form.notificarFalha}
                    onChange={(notificarFalha) =>
                      setForm({ ...form, notificarFalha })
                    }
                  />
                </div>
              </section>

              <section className="space-y-4">
                <h3 className="font-semibold">Parâmetros</h3>
                {definitionLoading && (
                  <p role="status" className="text-sm text-neutral-500">
                    Carregando parâmetros...
                  </p>
                )}
                {definitionError && (
                  <div
                    role="alert"
                    className="space-y-2 text-sm text-red-700 dark:text-red-300"
                  >
                    <p>{definitionError}</p>
                    <DefaultButton
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        void loadDefinition(form.reportId, form.parameterValues)
                      }
                    >
                      Tentar novamente
                    </DefaultButton>
                  </div>
                )}
                {!form.reportId && (
                  <p className="text-sm text-neutral-500">
                    Selecione um relatório.
                  </p>
                )}
                {definition && !definition.parameters.length && (
                  <p className="text-sm text-neutral-500">
                    O relatório não possui parâmetros.
                  </p>
                )}
                {definition?.parameters.map((parameter) => (
                  <ScheduledParameterField
                    key={parameter.name}
                    parameter={parameter}
                    configured={
                      form.parameterValues[parameter.name] ?? {
                        mode: "STATIC",
                        value: "",
                      }
                    }
                    options={options[parameter.name] ?? []}
                    onChange={(configured) =>
                      setForm({
                        ...form,
                        parameterValues: {
                          ...form.parameterValues,
                          [parameter.name]: configured,
                        },
                      })
                    }
                  />
                ))}
              </section>

              <section className="space-y-4">
                <h3 className="font-semibold">Destinatários</h3>
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
                  {!metadataLoading &&
                    !metadataError &&
                    recipients.length === 0 && (
                      <p className="text-sm text-neutral-500">
                        Nenhum destinatário disponível.
                      </p>
                    )}
                  {recipients.map((recipient) => (
                    <Check
                      key={recipient.id}
                      label={`${recipient.name} · ${recipient.email}`}
                      checked={form.recipientUserIds.includes(recipient.id)}
                      onChange={(checked) =>
                        setForm({
                          ...form,
                          recipientUserIds: checked
                            ? [...form.recipientUserIds, recipient.id]
                            : form.recipientUserIds.filter(
                                (id) => id !== recipient.id,
                              ),
                        })
                      }
                    />
                  ))}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">E-mail</h3>
                  <DefaultButton
                    type="button"
                    variant="secondary"
                    iconLeft={<VisibilityIcon />}
                    disabled={
                      previewing ||
                      !definition ||
                      definitionLoading ||
                      !form.recipientUserIds.length
                    }
                    onClick={() => void previewEmail()}
                  >
                    {previewing ? "Carregando..." : "Prévia"}
                  </DefaultButton>
                </div>
                <DefaultInput
                  label="Assunto"
                  aria-label="Assunto"
                  value={form.subjectTemplate}
                  onChange={(event) =>
                    setForm({ ...form, subjectTemplate: event.target.value })
                  }
                />
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">Corpo</span>
                  <textarea
                    rows={6}
                    className="w-full rounded-xl border border-neutral-300 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-950"
                    value={form.bodyTemplate}
                    onChange={(event) =>
                      setForm({ ...form, bodyTemplate: event.target.value })
                    }
                  />
                </label>
                <p className="text-xs text-neutral-500">
                  Variáveis: {"{{report.name}}"}, {"{{execution.date}}"} e{" "}
                  {"{{parameters.nome}}"}.
                </p>
                {preview && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-800 dark:bg-emerald-950/30">
                    <div>
                      <strong>Para:</strong>{" "}
                      {preview.recipients.map((item) => item.email).join(", ")}
                    </div>
                    <div>
                      <strong>Assunto:</strong> {preview.subject}
                    </div>
                    <div className="mt-2 whitespace-pre-wrap">
                      {preview.body}
                    </div>
                    <div className="mt-2 text-xs">
                      <strong>Anexo:</strong> {preview.attachmentName}
                    </div>
                  </div>
                )}
              </section>
            </fieldset>
            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-neutral-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900">
              <DefaultButton
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={closeEditor}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton
                type="submit"
                disabled={
                  saving ||
                  metadataLoading ||
                  Boolean(metadataError) ||
                  definitionLoading ||
                  !definition ||
                  !form.name.trim() ||
                  !form.recipientUserIds.length
                }
              >
                {saving ? "Salvando..." : "Salvar"}
              </DefaultButton>
            </div>
          </form>
        </ReportDialog>
      )}
      {deleting && (
        <ReportDialog
          title="Excluir agendamento"
          onClose={() => setDeleting(null)}
          busy={saving}
        >
          <div className="space-y-4 p-5">
            <p>Excluir o agendamento “{deleting.codeJob.name}”?</p>
            <div className="flex justify-end gap-2">
              <DefaultButton
                variant="secondary"
                disabled={saving}
                onClick={() => setDeleting(null)}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton
                disabled={saving}
                onClick={() => void remove(deleting)}
              >
                {saving ? "Excluindo..." : "Excluir"}
              </DefaultButton>
            </div>
          </div>
        </ReportDialog>
      )}
    </Layout>
  );
}

function ScheduledParameterField({
  parameter,
  configured,
  options,
  onChange,
}: {
  parameter: ReportParameter;
  configured: ReportScheduleParameterValue;
  options: ReportParameterOption[];
  onChange: (value: ReportScheduleParameterValue) => void;
}) {
  const date = parameter.type === "date" || parameter.type === "datetime";
  const modes: Array<{ value: ReportScheduleParameterMode; label: string }> = [
    { value: "STATIC", label: "Valor fixo" },
    ...(date
      ? [
          { value: "TODAY" as const, label: "Hoje" },
          { value: "YESTERDAY" as const, label: "Ontem" },
          { value: "START_OF_MONTH" as const, label: "Início do mês" },
          { value: "END_OF_MONTH" as const, label: "Fim do mês" },
          { value: "DAYS_AGO" as const, label: "Há N dias" },
        ]
      : []),
  ];
  return (
    <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
      <div className="mb-2 text-sm font-medium">
        {parameter.label || parameter.name}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <DefaultSelect
          label="Tipo de valor"
          value={configured.mode}
          syncUrl={false}
          options={modes}
          onChangeValue={(value) =>
            onChange({
              mode: value as ReportScheduleParameterMode,
              ...(value === "STATIC"
                ? { value: defaultParameterValue(parameter) }
                : {}),
            })
          }
        />
        {configured.mode === "STATIC" ? (
          <ParameterStaticInput
            parameter={parameter}
            value={configured.value}
            options={options}
            onChange={(value) => onChange({ mode: "STATIC", value })}
          />
        ) : configured.mode === "DAYS_AGO" ? (
          <DefaultInput
            type="number"
            min={0}
            max={3650}
            label="Dias"
            aria-label="Dias"
            value={configured.days ?? 1}
            onChange={(event) =>
              onChange({ mode: "DAYS_AGO", days: Number(event.target.value) })
            }
          />
        ) : (
          <div className="self-end rounded-lg bg-neutral-100 px-3 py-2 text-sm text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
            Resolvido no horário da execução
          </div>
        )}
      </div>
    </div>
  );
}

function ParameterStaticInput({
  parameter,
  value,
  options,
  onChange,
}: {
  parameter: ReportParameter;
  value: unknown;
  options: ReportParameterOption[];
  onChange: (value: unknown) => void;
}) {
  if (parameter.type === "dateRange") {
    const range = dateRangeValue(value);
    return (
      <DateRange
        start={range.start}
        end={range.end}
        startLabel="Data inicial"
        endLabel="Data final"
        syncUrl={false}
        autoOrder
        onChange={onChange}
      />
    );
  }
  if (parameter.type === "boolean")
    return <Check label="Ativo" checked={Boolean(value)} onChange={onChange} />;
  if (parameter.type === "select" || parameter.type === "multiSelect")
    return (
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Valor</span>
        <select
          multiple={parameter.type === "multiSelect"}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950"
          value={
            parameter.type === "multiSelect"
              ? (Array.isArray(value) ? value : []).map(String)
              : String(value ?? "")
          }
          onChange={(event) =>
            onChange(
              parameter.type === "multiSelect"
                ? Array.from(event.currentTarget.selectedOptions).map(
                    (option) => option.value,
                  )
                : event.target.value,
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
      </label>
    );
  return (
    <DefaultInput
      label="Valor"
      aria-label="Valor"
      type={
        parameter.type === "date"
          ? "date"
          : parameter.type === "datetime"
            ? "datetime-local"
            : ["integer", "decimal"].includes(parameter.type)
              ? "number"
              : "text"
      }
      value={String(value ?? "")}
      onChange={(event) =>
        onChange(
          ["integer", "decimal"].includes(parameter.type) &&
            event.target.value !== ""
            ? Number(event.target.value)
            : event.target.value,
        )
      }
    />
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

function defaultParameterValue(parameter: ReportParameter) {
  return parameter.type === "multiSelect"
    ? []
    : parameter.type === "dateRange"
      ? { start: "", end: "" }
      : parameter.type === "boolean"
        ? false
        : "";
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

function formFromSchedule(item: ReportEmailSchedule): FormState {
  const scheduleType: ScheduleType = item.codeJob.dailyAtTime
    ? "DAILY_AT"
    : item.codeJob.weeklyTime && item.codeJob.weeklyWeekday != null
      ? "WEEKLY_AT"
      : item.codeJob.scheduleType === "INTERVAL"
        ? "INTERVAL"
        : "CRON";
  return {
    ...emptyForm(),
    name: item.codeJob.name,
    description: item.codeJob.description ?? "",
    reportId: item.reportId,
    enabled: item.codeJob.enabled,
    notificarSucesso: item.codeJob.notificarSucesso,
    notificarFalha: item.codeJob.notificarFalha,
    scheduleType,
    cron: item.codeJob.cronExpression ?? "0 0 9 * * *",
    intervalSeconds: item.codeJob.intervalSeconds ?? 3600,
    dailyTime: item.codeJob.dailyAtTime ?? "09:00",
    weeklyWeekday: item.codeJob.weeklyWeekday ?? 1,
    weeklyTime: item.codeJob.weeklyTime ?? "09:00",
    timezone: item.codeJob.timezone ?? "America/Sao_Paulo",
    maxAttempts: item.codeJob.maxAttempts,
    retryDelaySeconds: item.codeJob.retryDelaySeconds,
    recipientUserIds: item.recipients.map((recipient) => recipient.userId),
    parameterValues: item.parameterValues ?? {},
    subjectTemplate: item.subjectTemplate,
    bodyTemplate: item.bodyTemplate,
  };
}

function scheduleText(item: ReportEmailSchedule) {
  if (item.codeJob.scheduleType === "INTERVAL")
    return `a cada ${item.codeJob.intervalSeconds}s`;
  if (item.codeJob.dailyAtTime)
    return `diariamente às ${item.codeJob.dailyAtTime} · ${item.codeJob.timezone ?? "America/Sao_Paulo"}`;
  if (item.codeJob.weeklyTime && item.codeJob.weeklyWeekday != null)
    return `${["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][item.codeJob.weeklyWeekday]} às ${item.codeJob.weeklyTime} · ${item.codeJob.timezone ?? "America/Sao_Paulo"}`;
  return `${item.codeJob.cronExpression ?? "sem recorrência"} · ${item.codeJob.timezone ?? "America/Sao_Paulo"}`;
}
function showError(error: unknown) {
  toast.error(errorMessage(error));
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Não foi possível concluir a operação.";
}
