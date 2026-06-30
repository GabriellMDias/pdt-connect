/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CloseIcon from "@mui/icons-material/Close";
import Layout from "../../../../components/Layout";
import { GridForm, type Column } from "../../../../components/crud/GridForm";
import PermissionGate from "../../../../components/PermissionGate";
import { useAuth } from "../../../../hooks/useAuth";

import { useJobsCrud } from "./hooks/useJobsCrud";
import type { Job, JobParameterDefinition, UpdateJobDto } from "./types";
import JobsForm from "./components/JobsForm";
import { scheduleToText } from "./helpers";
import {
  hasPermission,
  type PermissionBag,
} from "../../../../services/permission";
import { jobsApi } from "./api";
import { toast } from "react-toastify";
import DefaultButton from "../../../../components/inputs/DefaultButton";
import DefaultInput from "../../../../components/inputs/DefaultInput";
import Tag from "../../../../components/Tag";

type JobParameterValue = string | string[];

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function scheduleTypeLabel(type: Job["scheduleType"]) {
  switch (type) {
    case "CRON":
      return "CRON";
    case "INTERVAL":
      return "Intervalo";
    case "DAILY_AT":
      return "Diario";
    case "WEEKLY_AT":
      return "Semanal";
    default:
      return type;
  }
}

function tagClassName(
  tone: "success" | "danger" | "neutral" | "info" | "warning",
) {
  switch (tone) {
    case "success":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "danger":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    case "info":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "warning":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function statusTone(
  status?: string | null,
): "success" | "danger" | "neutral" | "info" | "warning" {
  switch ((status ?? "").toUpperCase()) {
    case "SUCCESS":
      return "success";
    case "FAILED":
      return "danger";
    case "RUNNING":
      return "info";
    case "SKIPPED":
      return "warning";
    default:
      return "neutral";
  }
}

function BooleanTag({ value }: { value?: boolean | null }) {
  return (
    <Tag className={tagClassName(value ? "success" : "neutral")}>
      {value ? "Sim" : "Nao"}
    </Tag>
  );
}

export default function JobsPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const isAdmin = userId === 0;
  const navigate = useNavigate();

  const { fetchAll, updateItem } = useJobsCrud(token);
  const [runningJobId, setRunningJobId] = useState<number | null>(null);
  const [paramsJob, setParamsJob] = useState<Job | null>(null);
  const [paramValues, setParamValues] = useState<
    Record<string, JobParameterValue>
  >({});

  const columns: Column<Job>[] = useMemo(
    () => [
      {
        key: "id",
        header: "ID",
        width: "78px",
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.id,
      },
      {
        key: "name",
        header: "Job",
        width: "300px",
        sortable: true,
        sortAccessor: (row) => row.name,
        render: (row) => (
          <div className="min-w-0 leading-tight">
            <div className="font-semibold text-neutral-800 dark:text-neutral-100">
              {row.name}
            </div>
            {row.description ? (
              <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {row.description}
              </div>
            ) : null}
          </div>
        ),
        overflow: "wrap",
      },
      {
        key: "enabled",
        header: "Ativo",
        width: "105px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.enabled ? 1 : 0),
        render: (row) => <BooleanTag value={row.enabled} />,
      },
      {
        key: "notificarSucesso",
        header: "Notif. sucesso",
        width: "145px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.notificarSucesso ? 1 : 0),
        render: (row) => <BooleanTag value={row.notificarSucesso} />,
      },
      {
        key: "notificarFalha",
        header: "Notif. falha",
        width: "135px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.notificarFalha ? 1 : 0),
        render: (row) => <BooleanTag value={row.notificarFalha} />,
      },
      {
        key: "scheduleType",
        header: "Tipo",
        width: "125px",
        sortable: true,
        sortAccessor: (row) => scheduleTypeLabel(row.scheduleType),
        render: (row) => (
          <Tag className={tagClassName("info")}>
            {scheduleTypeLabel(row.scheduleType)}
          </Tag>
        ),
      },
      {
        key: "schedule",
        header: "Agendamento",
        width: "360px",
        sortable: true,
        sortAccessor: (row) => scheduleToText(row),
        render: (row) => (
          <span className="text-sm text-neutral-700 dark:text-neutral-200">
            {scheduleToText(row)}
          </span>
        ),
        overflow: "wrap",
      },
      {
        key: "lastStatus",
        header: "Ultimo status",
        width: "145px",
        sortable: true,
        sortAccessor: (row) => row.lastStatus ?? "",
        render: (row) => (
          <Tag className={tagClassName(statusTone(row.lastStatus))}>
            {row.lastStatus ?? "-"}
          </Tag>
        ),
      },
      {
        key: "latestRunAt",
        header: "Ultima execucao",
        width: "180px",
        sortable: true,
        sortAccessor: (row) => row.latestRunAt ?? "",
        render: (row) => formatDateTime(row.latestRunAt),
      },
    ],
    [],
  );

  const canEdit = isAdmin
    ? () => true
    : () => hasPermission(perms, "codeJobs:editar");
  const canViewLogs = isAdmin || hasPermission(perms, "codeJobs:consultar");
  const canRunNow = isAdmin || hasPermission(perms, "codeJobs:executar");

  const runJob = async (job: Job, params?: Record<string, unknown>) => {
    if (runningJobId === job.id) return;

    setRunningJobId(job.id);
    try {
      await jobsApi.runNow(job.id, token, params);
      toast.success("Execucao manual enviada.", {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
      setParamsJob(null);
      setParamValues({});
    } catch (e: any) {
      toast.error(`Falha ao executar: ${e?.message ?? e}`, {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
    } finally {
      setRunningJobId(null);
    }
  };

  const openRunParams = (job: Job) => {
    setParamValues(
      Object.fromEntries(
        (job.parameters ?? []).map((param) => [
          param.name,
          param.type === "multi-select" ? [] : "",
        ]),
      ),
    );
    setParamsJob(job);
  };

  const submitRunParams = async () => {
    if (!paramsJob) return;
    const params = Object.fromEntries(
      Object.entries(paramValues).filter(([, value]) =>
        Array.isArray(value)
          ? value.length > 0
          : String(value ?? "").trim() !== "",
      ),
    );
    await runJob(paramsJob, Object.keys(params).length ? params : undefined);
  };

  const Grid = (
    <GridForm<Job, UpdateJobDto>
      title="Jobs configurados"
      idOf={(row) => row.id}
      columns={columns}
      fetchAll={async () => fetchAll()}
      createItem={async () => console.log("")}
      updateItem={updateItem}
      deleteItem={async () => console.log("")}
      renderForm={(props: any) => {
        const initial = props.initial
          ? {
              ...props.initial,
              description: props.initial.description ?? undefined,
            }
          : undefined;
        return <JobsForm {...props} initial={initial} />;
      }}
      canCreate={false}
      canEdit={canEdit}
      canDelete={false}
      defaultSort={{ key: "name", direction: "asc" }}
      searchPlaceholder="Buscar por nome, descricao, status ou agendamento..."
      actionsForRow={(row) => {
        if (!row) return [];
        const items = [];
        if (canViewLogs) {
          items.push({
            key: "logs",
            label: "Visualizar Logs",
            onClick: () =>
              navigate(`/configuracoes/acoesagendadas/jobs/${row.id}/runs`),
          });
        }
        if (canRunNow) {
          items.push({
            key: "run",
            label: runningJobId === row.id ? "Executando..." : "Executar agora",
            disabled: runningJobId === row.id,
            onClick: async () => {
              if ((row.parameters?.length ?? 0) > 0) {
                openRunParams(row);
                return;
              }
              await runJob(row);
            },
          });
        }
        return items;
      }}
    />
  );

  return (
    <Layout title="Acoes agendadas">
      {isAdmin ? (
        Grid
      ) : (
        <PermissionGate required="codeJobs:consultar">{Grid}</PermissionGate>
      )}
      <RunJobParamsModal
        job={paramsJob}
        values={paramValues}
        loading={runningJobId === paramsJob?.id}
        onChange={(name, value) =>
          setParamValues((current) => ({ ...current, [name]: value }))
        }
        onClose={() => {
          if (runningJobId !== null) return;
          setParamsJob(null);
          setParamValues({});
        }}
        onSubmit={submitRunParams}
      />
    </Layout>
  );
}

function RunJobParamsModal({
  job,
  values,
  loading,
  onChange,
  onClose,
  onSubmit,
}: {
  job: Job | null;
  values: Record<string, JobParameterValue>;
  loading: boolean;
  onChange: (name: string, value: JobParameterValue) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!job) return null;

  const parameters = job.parameters ?? [];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-neutral-900/45 px-4 backdrop-blur-sm dark:bg-black/60"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-white/10">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-800 dark:text-white">
              Executar job
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-white/70">
              {job.name}
            </p>
          </div>
          <button
            type="button"
            className="text-neutral-500 transition-colors hover:text-neutral-700 disabled:opacity-50 dark:text-white/70 dark:hover:text-white"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {parameters.map((parameter) => (
            <JobParameterField
              key={parameter.name}
              parameter={parameter}
              value={values[parameter.name] ?? ""}
              disabled={loading}
              onChange={(value) => onChange(parameter.name, value)}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 p-4 dark:border-white/10">
          <DefaultButton
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={loading}
          >
            Cancelar
          </DefaultButton>
          <DefaultButton type="button" onClick={onSubmit} disabled={loading}>
            {loading ? "Executando..." : "Executar agora"}
          </DefaultButton>
        </div>
      </div>
    </div>
  );
}

function JobParameterField({
  parameter,
  value,
  disabled,
  onChange,
}: {
  parameter: JobParameterDefinition;
  value: JobParameterValue;
  disabled: boolean;
  onChange: (value: JobParameterValue) => void;
}) {
  const label = `${parameter.label ?? parameter.name}${parameter.required ? " *" : ""}`;

  if (parameter.type === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-neutral-300 text-pilar-green focus:ring-pilar-green"
          checked={value === "true"}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked ? "true" : "")}
        />
        <span>{label}</span>
      </label>
    );
  }

  if (parameter.type === "multi-select") {
    const selectedValues = Array.isArray(value)
      ? value
      : String(value ?? "")
          .split(",")
          .filter(Boolean);

    return (
      <div className="space-y-2">
        <div className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
          {label}
        </div>
        <div className="space-y-2 rounded-lg border border-neutral-200 p-3 dark:border-white/10">
          {(parameter.options ?? []).map((option) => {
            const checked = selectedValues.includes(option.value);
            return (
              <label
                key={option.value}
                className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-neutral-300 text-pilar-green focus:ring-pilar-green"
                  checked={checked}
                  disabled={disabled}
                  onChange={(event) => {
                    const nextValues = event.target.checked
                      ? [...selectedValues, option.value]
                      : selectedValues.filter((item) => item !== option.value);
                    onChange(nextValues);
                  }}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
        {parameter.description ? (
          <p className="text-xs text-neutral-500 dark:text-white/60">
            {parameter.description}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <DefaultInput
        label={label}
        type={
          parameter.type === "number"
            ? "number"
            : parameter.type === "date"
              ? "date"
              : "text"
        }
        value={String(value ?? "")}
        placeholder={parameter.placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {parameter.description ? (
        <p className="text-xs text-neutral-500 dark:text-white/60">
          {parameter.description}
        </p>
      ) : null}
    </div>
  );
}
