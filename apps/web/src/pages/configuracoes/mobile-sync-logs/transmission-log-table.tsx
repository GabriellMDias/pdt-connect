import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import Tag from "../../../components/Tag";
import type { Column } from "../../../components/table/SimpleTable";
import type { MobileTransmissionLog } from "./types";

export function formatTransmissionDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

export function formatTransmissionDuration(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return "-";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

export function transmissionStatusClassName(
  status: MobileTransmissionLog["status"],
) {
  switch (status) {
    case "processed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "processing":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "temporary_error":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    case "permanent_error":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

export function transmissionRoutineClassName(
  routineType: MobileTransmissionLog["routineType"],
) {
  switch (routineType) {
    case "balanco":
      return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200";
    case "consumo":
    case "quebra":
    case "perda":
      return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200";
    case "troca":
      return "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200";
    case "ruptura":
      return "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/30 dark:bg-fuchsia-500/10 dark:text-fuchsia-200";
    case "producao":
      return "border-lime-200 bg-lime-50 text-lime-700 dark:border-lime-500/30 dark:bg-lime-500/10 dark:text-lime-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

export function buildTransmissionLogColumns(
  onDetails: (item: MobileTransmissionLog) => void,
): Column<MobileTransmissionLog>[] {
  return [
    {
      key: "createdAt",
      header: "Data/Hora",
      width: 180,
      cell: (row) => (
        <div className="leading-tight">
          <div>{formatTransmissionDateTime(row.createdAt)}</div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            {formatTransmissionDuration(row.durationMs)}
          </div>
        </div>
      ),
    },
    {
      key: "user",
      header: "Usuário",
      width: 220,
      cell: (row) => (
        <div className="leading-tight">
          <div className="font-medium">
            {row.userName ?? `Usuário #${row.userId}`}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            {row.userEmail ?? "-"}
          </div>
        </div>
      ),
    },
    {
      key: "routine",
      header: "Tipo",
      width: 120,
      cell: (row) => (
        <Tag className={transmissionRoutineClassName(row.routineType)}>
          {row.routineLabel}
        </Tag>
      ),
    },
    {
      key: "store",
      header: "Loja",
      width: 180,
      cell: (row) => row.storeLabel ?? "-",
    },
    {
      key: "status",
      header: "Status",
      width: 150,
      cell: (row) => (
        <Tag className={transmissionStatusClassName(row.status)}>
          {row.statusLabel}
        </Tag>
      ),
    },
    {
      key: "summary",
      header: "Resumo da transmissão",
      width: 380,
      overflow: "wrap",
      cell: (row) => (
        <div className="max-w-[380px] leading-tight">
          <div>{row.summary}</div>
          <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {row.aggregateKey ?? row.eventId}
          </div>
        </div>
      ),
    },
    {
      key: "details",
      header: "Detalhes",
      width: 110,
      align: "center",
      cell: (row) => (
        <button
          type="button"
          className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-100 dark:hover:bg-neutral-800"
          onClick={(event) => {
            event.stopPropagation();
            onDetails(row);
          }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 16 }} />
          Ver
        </button>
      ),
    },
  ];
}
