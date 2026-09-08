import CloseIcon from "@mui/icons-material/Close";
import SaveIcon from "@mui/icons-material/Save";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import type { DisplayMediaPlaylistSummary } from "../display-media/types";
import type {
  DisplayPlaylistAssignment,
  DisplayPlaylistScheduleInput,
  DisplayPlaylistScheduleType,
} from "./types";

const SCHEDULE_TYPE_OPTIONS: Array<{
  value: DisplayPlaylistScheduleType;
  label: string;
}> = [
  { value: "SPECIFIC_PERIOD", label: "Período específico" },
  { value: "WEEKLY", label: "Recorrente por dia da semana" },
  {
    value: "WEEKLY_WITH_DATE_RANGE",
    label: "Recorrente por dia da semana com período",
  },
];

const WEEKDAYS = [
  { value: 1, label: "Segunda" },
  { value: 2, label: "Terça" },
  { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" },
  { value: 5, label: "Sexta" },
  { value: 6, label: "Sábado" },
  { value: 7, label: "Domingo" },
];

type FormState = {
  playlistId: string;
  active: boolean;
  type: DisplayPlaylistScheduleType;
  specificStartLocal: string;
  specificEndLocal: string;
  weekdays: number[];
  dailyStartTime: string;
  dailyEndTime: string;
  validFromLocalDate: string;
  validUntilLocalDate: string;
};

type Props = {
  open: boolean;
  assignment: DisplayPlaylistAssignment | null;
  playlists: DisplayMediaPlaylistSummary[];
  timeZone: string;
  locationLabel: string;
  saving: boolean;
  onClose: () => void;
  onSave: (input: {
    playlistId: string;
    active: boolean;
    schedule: DisplayPlaylistScheduleInput;
  }) => Promise<void>;
};

function initialForm(assignment: DisplayPlaylistAssignment | null): FormState {
  return assignment
    ? {
        playlistId: assignment.playlist.id,
        active: assignment.active,
        type: assignment.schedule.type,
        specificStartLocal: assignment.schedule.specificStartLocal ?? "",
        specificEndLocal: assignment.schedule.specificEndLocal ?? "",
        weekdays: assignment.schedule.weekdays,
        dailyStartTime: assignment.schedule.dailyStartTime ?? "",
        dailyEndTime: assignment.schedule.dailyEndTime ?? "",
        validFromLocalDate: assignment.schedule.validFromLocalDate ?? "",
        validUntilLocalDate: assignment.schedule.validUntilLocalDate ?? "",
      }
    : {
        playlistId: "",
        active: true,
        type: "WEEKLY",
        specificStartLocal: "",
        specificEndLocal: "",
        weekdays: [1, 2, 3, 4, 5],
        dailyStartTime: "",
        dailyEndTime: "",
        validFromLocalDate: "",
        validUntilLocalDate: "",
      };
}

export default function DisplayPlaylistScheduleModal({
  open,
  assignment,
  playlists,
  timeZone,
  locationLabel,
  saving,
  onClose,
  onSave,
}: Props) {
  const [form, setForm] = useState<FormState>(() => initialForm(assignment));

  useEffect(() => {
    if (open) setForm(initialForm(assignment));
  }, [assignment, open]);

  if (!open) return null;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleWeekday(day: number) {
    set(
      "weekdays",
      form.weekdays.includes(day)
        ? form.weekdays.filter((value) => value !== day)
        : [...form.weekdays, day].sort((left, right) => left - right),
    );
  }

  async function submit() {
    try {
      if (!form.playlistId) throw new Error("Selecione uma playlist.");
      let schedule: DisplayPlaylistScheduleInput;

      if (form.type === "SPECIFIC_PERIOD") {
        if (!form.specificStartLocal || !form.specificEndLocal) {
          throw new Error("Informe as datas e horários inicial e final.");
        }
        if (form.specificEndLocal <= form.specificStartLocal) {
          throw new Error("A data/hora final deve ser posterior à inicial.");
        }
        schedule = {
          type: form.type,
          specificStartLocal: form.specificStartLocal,
          specificEndLocal: form.specificEndLocal,
        };
      } else {
        if (form.weekdays.length === 0) {
          throw new Error("Selecione ao menos um dia da semana.");
        }
        if (Boolean(form.dailyStartTime) !== Boolean(form.dailyEndTime)) {
          throw new Error(
            "Informe os horários inicial e final, ou deixe ambos vazios.",
          );
        }
        if (form.dailyStartTime && form.dailyStartTime === form.dailyEndTime) {
          throw new Error("Os horários inicial e final devem ser diferentes.");
        }
        schedule = {
          type: form.type,
          weekdays: form.weekdays,
          ...(form.dailyStartTime
            ? {
                dailyStartTime: form.dailyStartTime,
                dailyEndTime: form.dailyEndTime,
              }
            : {}),
        };
        if (form.type === "WEEKLY_WITH_DATE_RANGE") {
          if (!form.validFromLocalDate || !form.validUntilLocalDate) {
            throw new Error("Informe as datas inicial e final da validade.");
          }
          if (form.validUntilLocalDate < form.validFromLocalDate) {
            throw new Error(
              "A data final da validade não pode ser anterior à inicial.",
            );
          }
          schedule.validFromLocalDate = form.validFromLocalDate;
          schedule.validUntilLocalDate = form.validUntilLocalDate;
        }
      }
      await onSave({
        playlistId: form.playlistId,
        active: form.active,
        schedule,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível validar o agendamento.",
      );
    }
  }

  const isWeekly = form.type !== "SPECIFIC_PERIOD";

  return createPortal(
    <div
      aria-modal="true"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      role="dialog"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-800 shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
        <header className="flex items-start justify-between gap-4 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div>
            <h2 className="text-lg font-semibold">
              {assignment ? "Editar agendamento" : "Adicionar playlist"}
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Horário local de {locationLabel}: {timeZone}
            </p>
          </div>
          <button
            aria-label="Fechar"
            className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto p-4">
          <DefaultSelect
            disabled={Boolean(assignment) || saving}
            label="Playlist *"
            onChangeValue={(value) => set("playlistId", String(value))}
            options={[
              { value: "", label: "Selecione uma playlist" },
              ...playlists.map((playlist) => ({
                value: playlist.id,
                label: `${playlist.title} (${playlist.itemCount} mídias)`,
              })),
            ]}
            syncUrl={false}
            value={form.playlistId}
          />

          {!assignment ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                checked={form.active}
                className="h-4 w-4 accent-pilar-green"
                disabled={saving}
                onChange={(event) => set("active", event.target.checked)}
                type="checkbox"
              />
              Associação ativa ao adicionar
            </label>
          ) : null}

          <DefaultSelect
            disabled={saving}
            label="Tipo de agendamento *"
            onChangeValue={(value) =>
              set("type", String(value) as DisplayPlaylistScheduleType)
            }
            options={SCHEDULE_TYPE_OPTIONS}
            syncUrl={false}
            value={form.type}
          />

          {form.type === "SPECIFIC_PERIOD" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <DefaultInput
                disabled={saving}
                label="Data/hora inicial *"
                onChange={(event) =>
                  set("specificStartLocal", event.target.value)
                }
                type="datetime-local"
                value={form.specificStartLocal}
              />
              <DefaultInput
                disabled={saving}
                label="Data/hora final *"
                min={form.specificStartLocal || undefined}
                onChange={(event) =>
                  set("specificEndLocal", event.target.value)
                }
                type="datetime-local"
                value={form.specificEndLocal}
              />
            </div>
          ) : null}

          {isWeekly ? (
            <>
              <div>
                <p className="mb-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Dias da semana *
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {WEEKDAYS.map((day) => {
                    const selected = form.weekdays.includes(day.value);
                    return (
                      <button
                        aria-pressed={selected}
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                          selected
                            ? "border-pilar-green bg-pilar-green text-white"
                            : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
                        }`}
                        disabled={saving}
                        key={day.value}
                        onClick={() => toggleWeekday(day.value)}
                        type="button"
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="grid gap-4 md:grid-cols-2">
                  <DefaultInput
                    disabled={saving}
                    label="Horário inicial"
                    onChange={(event) =>
                      set("dailyStartTime", event.target.value)
                    }
                    type="time"
                    value={form.dailyStartTime}
                  />
                  <DefaultInput
                    disabled={saving}
                    label="Horário final"
                    onChange={(event) =>
                      set("dailyEndTime", event.target.value)
                    }
                    type="time"
                    value={form.dailyEndTime}
                  />
                </div>
                <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                  Deixe ambos vazios para o dia inteiro. O final pode ser menor
                  que o início para atravessar a meia-noite.
                </p>
              </div>
            </>
          ) : null}

          {form.type === "WEEKLY_WITH_DATE_RANGE" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <DefaultInput
                disabled={saving}
                label="Data inicial da validade *"
                onChange={(event) =>
                  set("validFromLocalDate", event.target.value)
                }
                type="date"
                value={form.validFromLocalDate}
              />
              <DefaultInput
                disabled={saving}
                label="Data final da validade *"
                min={form.validFromLocalDate || undefined}
                onChange={(event) =>
                  set("validUntilLocalDate", event.target.value)
                }
                type="date"
                value={form.validUntilLocalDate}
              />
            </div>
          ) : null}
        </div>

        <footer className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-neutral-700">
          <DefaultButton
            className="border border-neutral-300 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            disabled={saving}
            onClick={onClose}
            type="button"
            variant="secondary"
          >
            Cancelar
          </DefaultButton>
          <DefaultButton
            disabled={saving}
            iconLeft={<SaveIcon fontSize="small" />}
            onClick={() => void submit()}
            type="button"
          >
            {saving
              ? "Salvando..."
              : assignment
                ? "Salvar agendamento"
                : "Adicionar playlist"}
          </DefaultButton>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
