import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import PlaylistPlayIcon from "@mui/icons-material/PlaylistPlay";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import { useAuth } from "../../../hooks/useAuth";
import { displayMediaApi } from "../display-media/api";
import type { DisplayMediaPlaylistSummary } from "../display-media/types";
import { displaysApi } from "./api";
import { formatScheduleSummary } from "./display-playlists-presentation";
import { formatBytes } from "./diagnostics-presentation";
import DisplayPlaylistScheduleModal from "./DisplayPlaylistScheduleModal";
import type {
  DisplayPlaylistAssignment,
  DisplayPlaylistsResponse,
} from "./types";

type Props = {
  displayId: string;
  canEdit: boolean;
  canAdd: boolean;
  timeZone: string | null;
  locationState: string | null;
  locationCityName: string | null;
  onRevisions: (configurationRevision: number, contentRevision: number) => void;
};

export default function DisplayPlaylistsSection({
  displayId,
  canEdit,
  canAdd,
  timeZone,
  locationState,
  locationCityName,
  onRevisions,
}: Props) {
  const { token } = useAuth();
  const [response, setResponse] = useState<DisplayPlaylistsResponse | null>(
    null,
  );
  const [playlists, setPlaylists] = useState<DisplayMediaPlaylistSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DisplayPlaylistAssignment | null>(
    null,
  );
  const [removing, setRemoving] = useState<DisplayPlaylistAssignment | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const assignments = await displaysApi.listPlaylists(token, displayId);
      setResponse(assignments);
      onRevisions(
        assignments.configurationRevision,
        assignments.contentRevision,
      );
      if (canAdd) {
        try {
          setPlaylists(await displayMediaApi.listAllPlaylists(token));
        } catch (error) {
          setPlaylists([]);
          toast.error(
            error instanceof Error
              ? error.message
              : "Não foi possível consultar as playlists disponíveis.",
          );
        }
      } else {
        setPlaylists([]);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar as playlists do Display.",
      );
    } finally {
      setLoading(false);
    }
  }, [canAdd, displayId, onRevisions, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const assignedPlaylistIds = useMemo(
    () => new Set(response?.items.map((item) => item.playlist.id) ?? []),
    [response?.items],
  );
  const availablePlaylists = useMemo(
    () => playlists.filter((playlist) => !assignedPlaylistIds.has(playlist.id)),
    [assignedPlaylistIds, playlists],
  );
  const modalPlaylists = useMemo(() => {
    if (!editing || playlists.some((item) => item.id === editing.playlist.id)) {
      return editing ? playlists : availablePlaylists;
    }
    return [
      ...playlists,
      {
        id: editing.playlist.id,
        title: editing.playlist.title,
        defaultDisplaySeconds: editing.playlist.defaultDisplaySeconds,
        itemCount: editing.playlist.mediaCount,
        createdAt: editing.createdAt,
        updatedAt: editing.updatedAt,
      },
    ];
  }, [availablePlaylists, editing, playlists]);

  function apply(next: DisplayPlaylistsResponse) {
    setResponse(next);
    onRevisions(next.configurationRevision, next.contentRevision);
  }

  async function save(input: Parameters<typeof displaysApi.addPlaylist>[2]) {
    setBusy(true);
    try {
      const next = editing
        ? await displaysApi.updatePlaylistSchedule(
            token,
            displayId,
            editing.id,
            input.schedule,
          )
        : await displaysApi.addPlaylist(token, displayId, input);
      apply(next);
      setModalOpen(false);
      setEditing(null);
      toast.success(
        editing ? "Agendamento atualizado." : "Playlist associada ao Display.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: DisplayPlaylistAssignment) {
    setBusy(true);
    try {
      apply(
        await displaysApi.togglePlaylist(
          token,
          displayId,
          item.id,
          !item.active,
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível alterar o status da associação.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    if (!response) return;
    const target = index + direction;
    if (target < 0 || target >= response.items.length) return;
    const reordered = [...response.items];
    [reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ];
    setBusy(true);
    try {
      apply(
        await displaysApi.reorderPlaylists(
          token,
          displayId,
          reordered.map((item) => item.id),
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível reordenar as playlists.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      apply(await displaysApi.removePlaylist(token, displayId, removing.id));
      toast.success("Playlist removida do Display.");
      setRemoving(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível remover a playlist.",
      );
    } finally {
      setBusy(false);
    }
  }

  const locationLabel =
    locationCityName && locationState
      ? `${locationCityName}/${locationState}`
      : "localização do Display";

  if (loading) {
    return (
      <p className="py-6 text-sm text-neutral-500">Carregando playlists...</p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-neutral-900/35">
        <div>
          <p className="text-sm font-semibold">Horário local do agendamento</p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {timeZone
              ? `${locationLabel} · ${timeZone}`
              : "Configure Estado e Cidade para determinar o timezone."}
          </p>
        </div>
        {canAdd ? (
          <DefaultButton
            disabled={busy || !timeZone || availablePlaylists.length === 0}
            iconLeft={<AddIcon fontSize="small" />}
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            type="button"
          >
            Adicionar playlist
          </DefaultButton>
        ) : null}
      </div>

      {canAdd && timeZone && availablePlaylists.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          Todas as playlists disponíveis já estão associadas a este Display, ou
          ainda não existe uma playlist cadastrada.
        </p>
      ) : null}

      {!response || response.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-600 dark:text-neutral-400">
          Nenhuma playlist associada a este Display.
        </div>
      ) : (
        <ol className="space-y-3">
          {response.items.map((item, index) => (
            <li
              className="grid gap-3 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 lg:grid-cols-[48px_minmax(0,1fr)_auto] lg:items-center dark:border-neutral-700 dark:bg-neutral-900/25"
              key={item.id}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pilar-green font-bold text-white">
                {index + 1}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <PlaylistPlayIcon className="text-pilar-green dark:text-emerald-300" />
                  <p className="truncate font-semibold">
                    {item.playlist.title}
                  </p>
                  <Tag
                    className={
                      item.active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                        : "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                    }
                  >
                    {item.active ? "Ativa" : "Inativa"}
                  </Tag>
                </div>
                <p className="mt-2 text-sm font-medium text-neutral-700 dark:text-neutral-200">
                  {formatScheduleSummary(item.schedule)}
                </p>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {item.playlist.mediaCount}{" "}
                  {item.playlist.mediaCount === 1 ? "mídia" : "mídias"} ·{" "}
                  {formatBytes(item.playlist.totalSizeBytes)} ·{" "}
                  {item.playlist.defaultDisplaySeconds}s por item
                </p>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-center gap-1 lg:justify-end">
                  <ActionButton
                    disabled={busy || index === 0}
                    label="Mover para cima"
                    onClick={() => void move(index, -1)}
                  >
                    <ArrowUpwardIcon fontSize="small" />
                  </ActionButton>
                  <ActionButton
                    disabled={busy || index === response.items.length - 1}
                    label="Mover para baixo"
                    onClick={() => void move(index, 1)}
                  >
                    <ArrowDownwardIcon fontSize="small" />
                  </ActionButton>
                  <button
                    className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-600 dark:hover:bg-neutral-800"
                    disabled={busy}
                    onClick={() => void toggle(item)}
                    type="button"
                  >
                    {item.active ? "Desativar" : "Ativar"}
                  </button>
                  <ActionButton
                    disabled={busy}
                    label="Editar agendamento"
                    onClick={() => {
                      setEditing(item);
                      setModalOpen(true);
                    }}
                  >
                    <EditIcon fontSize="small" />
                  </ActionButton>
                  <ActionButton
                    danger
                    disabled={busy}
                    label="Remover playlist"
                    onClick={() => setRemoving(item)}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </ActionButton>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      {timeZone ? (
        <DisplayPlaylistScheduleModal
          assignment={editing}
          locationLabel={locationLabel}
          onClose={() => {
            if (!busy) {
              setModalOpen(false);
              setEditing(null);
            }
          }}
          onSave={save}
          open={modalOpen}
          playlists={modalPlaylists}
          saving={busy}
          timeZone={timeZone}
        />
      ) : null}

      <ConfirmModal
        confirmLabel="Remover playlist"
        confirmTone="danger"
        loading={busy}
        message={`A playlist “${removing?.playlist.title ?? ""}” será removida deste Display. A playlist e suas mídias continuarão cadastradas no sistema.`}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
        open={Boolean(removing)}
        title="Remover playlist do Display?"
      />
    </div>
  );
}

function ActionButton({
  children,
  danger = false,
  disabled,
  label,
  onClick,
}: {
  children: React.ReactNode;
  danger?: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "border-red-300 text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
          : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
      }`}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}
