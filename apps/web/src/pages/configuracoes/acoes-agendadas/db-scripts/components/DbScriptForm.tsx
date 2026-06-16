import React from "react";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import { IconButton } from "../../../../../components/crud/primitives";
import DefaultButton from "../../../../../components/inputs/DefaultButton";
import DefaultCheckbox from "../../../../../components/inputs/DefaultCheckbox";
import DefaultInput from "../../../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../../../components/inputs/DefaultSelect";
import DefaultTextarea from "../../../../../components/inputs/DefaultTextarea";
import TimezoneSelect from "../../../../../components/inputs/TimezoneSelect";

type ScheduleType = "CRON" | "INTERVAL" | "DAILY_AT" | "WEEKLY_AT";

type Initial = {
  id?: number;
  name?: string;
  description?: string | null;
  sqlText?: string;
  wrapInTransaction?: boolean;
  searchPath?: string | null;
  timeoutSec?: number | null;
  enabled?: boolean;
  notificarSucesso?: boolean;
  notificarFalha?: boolean;

  scheduleType?: ScheduleType;
  cronExpression?: string | null;
  intervalSeconds?: number | null;
  dailyTime?: string | null;
  weeklyWeekday?: number | null;
  weeklyTime?: string | null;
  timezone?: string | null;
};

type Props = {
  initial?: Initial;
  onCancel: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSubmit: (payload: any, id?: number) => Promise<void> | void;
  submitting?: boolean;
  isEdit?: boolean;
  maySubmit?: boolean;
};

function FormSection({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/30 ${className}`}
    >
      <h3 className="mb-3 text-sm font-semibold text-neutral-800 dark:text-neutral-100">
        {title}
      </h3>
      {children}
    </section>
  );
}

function CheckboxTile({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors ${
        checked
          ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-100"
          : "border-neutral-200 bg-neutral-50 text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900/35 dark:text-neutral-200 dark:hover:bg-neutral-800/60"
      }`}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-neutral-400 bg-white text-pilar-green accent-pilar-green focus:ring-pilar-green dark:border-neutral-600 dark:bg-pilar-default-bg-dark"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}

export default function DbScriptForm({
  initial,
  onCancel,
  onSubmit,
  submitting = false,
  isEdit = false,
  maySubmit = true,
}: Props) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [description, setDescription] = React.useState(initial?.description ?? "");
  const [sqlText, setSqlText] = React.useState(initial?.sqlText ?? "");
  const [wrapInTransaction, setWrapInTransaction] = React.useState(
    Boolean(initial?.wrapInTransaction),
  );
  const [searchPath, setSearchPath] = React.useState(initial?.searchPath ?? "");
  const [timeoutSec, setTimeoutSec] = React.useState<number>(
    initial?.timeoutSec ?? 600,
  );
  const [enabled, setEnabled] = React.useState<boolean>(initial?.enabled ?? true);
  const [notificarSucesso, setNotificarSucesso] = React.useState<boolean>(
    initial?.notificarSucesso ?? false,
  );
  const [notificarFalha, setNotificarFalha] = React.useState<boolean>(
    initial?.notificarFalha ?? false,
  );

  const [scheduleType, setScheduleType] = React.useState<ScheduleType>(
    initial?.scheduleType ?? "CRON",
  );
  const [cron, setCron] = React.useState(initial?.cronExpression ?? "0 0 * * * *");
  const [intervalSec, setIntervalSec] = React.useState<number>(
    initial?.intervalSeconds ?? 3600,
  );
  const [dailyTime, setDailyTime] = React.useState(initial?.dailyTime ?? "09:00");
  const [weeklyWeekday, setWeeklyWeekday] = React.useState<number>(
    initial?.weeklyWeekday ?? 1,
  );
  const [weeklyTime, setWeeklyTime] = React.useState(initial?.weeklyTime ?? "09:00");
  const [timezone, setTimezone] = React.useState(
    initial?.timezone ?? "America/Sao_Paulo",
  );

  const canSubmitLocal = () => {
    if (!name.trim() || !sqlText.trim()) return false;

    switch (scheduleType) {
      case "CRON":
        return Boolean(cron.trim());
      case "INTERVAL":
        return Number(intervalSec) > 0;
      case "DAILY_AT":
        return Boolean(dailyTime.trim());
      case "WEEKLY_AT":
        return Number(weeklyWeekday) >= 0 && Boolean(weeklyTime.trim());
    }
  };

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmitLocal() || !maySubmit) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const payload: any = {
      name,
      description,
      sqlText,
      enabled,
      notificarSucesso,
      notificarFalha,
      wrapInTransaction,
      searchPath: searchPath || undefined,
      timeoutSec,
      scheduleType,
    };

    switch (scheduleType) {
      case "CRON":
        payload.cron = { cron, timezone };
        break;
      case "INTERVAL":
        payload.interval = { everySeconds: Number(intervalSec) || 0 };
        break;
      case "DAILY_AT":
        payload.dailyAt = { time: dailyTime, timezone };
        break;
      case "WEEKLY_AT":
        payload.weeklyAt = {
          weekday: Number(weeklyWeekday) || 0,
          time: weeklyTime,
          timezone,
        };
        break;
    }

    await onSubmit(payload, initial?.id);
  }

  return (
    <form className="space-y-4 text-neutral-800 dark:text-neutral-100" onSubmit={handleSubmit}>
      <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/80">
        <div className="flex items-center gap-2">
          <IconButton onClick={onCancel} title="Voltar">
            <ChevronLeftIcon />
          </IconButton>
          <div>
            <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
              {isEdit ? "Editar script BD" : "Criar script BD"}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {name || "Novo db-script"}
            </p>
          </div>
        </div>

        <DefaultButton type="submit" disabled={submitting || !maySubmit || !canSubmitLocal()}>
          {submitting ? "Salvando..." : isEdit ? "Salvar" : "Criar"}
        </DefaultButton>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)]">
        <div className="space-y-4">
          <FormSection title="Informacoes gerais">
            <div className="grid gap-4 lg:grid-cols-2">
              <DefaultInput
                label="Nome"
                placeholder="Nome do script"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <DefaultInput
                label="search_path"
                placeholder="ex.: public,ext"
                value={searchPath}
                onChange={(event) => setSearchPath(event.target.value)}
              />
            </div>

            <div className="mt-4">
              <DefaultTextarea
                label="Descricao"
                placeholder="Descreva quando e por que este script roda"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="min-h-[86px]"
              />
            </div>
          </FormSection>

          <FormSection title="Agendamento">
            <div className="grid gap-4 lg:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]">
              <DefaultSelect
                label="Tipo de agendamento"
                value={scheduleType}
                onChange={(event) => setScheduleType(event.target.value as ScheduleType)}
                options={[
                  { value: "CRON", label: "CRON" },
                  { value: "INTERVAL", label: "Intervalo" },
                  { value: "DAILY_AT", label: "Diario as" },
                  { value: "WEEKLY_AT", label: "Semanal as" },
                ]}
              />

              <div>
                {scheduleType === "CRON" && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <DefaultInput
                      label="Expressao CRON (5 ou 6 campos)"
                      placeholder="0 0 * * * *"
                      value={cron}
                      onChange={(event) => setCron(event.target.value)}
                    />
                    <TimezoneSelect
                      label="Time zone"
                      value={timezone}
                      onChange={(event) => setTimezone(event.target.value)}
                      preferred={["America/Sao_Paulo", "UTC"]}
                      showOffset
                      includeUTC
                    />
                  </div>
                )}

                {scheduleType === "INTERVAL" && (
                  <DefaultInput
                    type="number"
                    min={1}
                    label="A cada (segundos)"
                    value={intervalSec}
                    onChange={(event) => setIntervalSec(Number(event.target.value))}
                  />
                )}

                {scheduleType === "DAILY_AT" && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <DefaultInput
                      type="time"
                      label="Horario (HH:mm)"
                      value={dailyTime}
                      onChange={(event) => setDailyTime(event.target.value)}
                    />
                    <TimezoneSelect
                      label="Time zone"
                      value={timezone}
                      onChange={(event) => setTimezone(event.target.value)}
                      preferred={["America/Sao_Paulo", "UTC"]}
                      showOffset
                      includeUTC
                    />
                  </div>
                )}

                {scheduleType === "WEEKLY_AT" && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <DefaultSelect
                      label="Dia da semana"
                      value={weeklyWeekday}
                      onChange={(event) => setWeeklyWeekday(Number(event.target.value))}
                      options={[
                        { value: 0, label: "Domingo" },
                        { value: 1, label: "Segunda" },
                        { value: 2, label: "Terca" },
                        { value: 3, label: "Quarta" },
                        { value: 4, label: "Quinta" },
                        { value: 5, label: "Sexta" },
                        { value: 6, label: "Sabado" },
                      ]}
                    />
                    <DefaultInput
                      type="time"
                      label="Horario (HH:mm)"
                      value={weeklyTime}
                      onChange={(event) => setWeeklyTime(event.target.value)}
                    />
                    <TimezoneSelect
                      label="Time zone"
                      value={timezone}
                      onChange={(event) => setTimezone(event.target.value)}
                      preferred={["America/Sao_Paulo", "UTC"]}
                      showOffset
                      includeUTC
                    />
                  </div>
                )}
              </div>
            </div>
          </FormSection>

          <FormSection title="Execucao">
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3 dark:border-neutral-700 dark:bg-neutral-900/35">
                <DefaultCheckbox
                  label="Habilitado"
                  checked={enabled}
                  onChange={(event) =>
                    setEnabled((event.target as HTMLInputElement).checked)
                  }
                />
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3 dark:border-neutral-700 dark:bg-neutral-900/35">
                <DefaultCheckbox
                  label="Executar em transacao"
                  checked={wrapInTransaction}
                  onChange={(event) =>
                    setWrapInTransaction((event.target as HTMLInputElement).checked)
                  }
                />
              </div>

              <DefaultInput
                type="number"
                min={0}
                label="Timeout (s)"
                value={timeoutSec}
                onChange={(event) => setTimeoutSec(Number(event.target.value))}
              />
            </div>
          </FormSection>
        </div>

        <div className="space-y-4">
          <FormSection title="SQL / script" className="xl:sticky xl:top-16">
            <DefaultTextarea
              label="Comando SQL"
              placeholder="Escreva o SQL a ser executado..."
              value={sqlText}
              onChange={(event) => setSqlText(event.target.value)}
              className="min-h-[420px] font-mono text-sm"
            />
          </FormSection>

          <FormSection title="Notificacoes">
            <div className="space-y-3">
              <CheckboxTile
                label="Envia notificacao se executado com sucesso"
                checked={notificarSucesso}
                onChange={setNotificarSucesso}
              />
              <CheckboxTile
                label="Envia notificacao se falha"
                checked={notificarFalha}
                onChange={setNotificarFalha}
              />
            </div>
          </FormSection>
        </div>
      </div>
    </form>
  );
}
