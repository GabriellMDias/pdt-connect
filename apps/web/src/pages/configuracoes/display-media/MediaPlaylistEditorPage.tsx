import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ImageIcon from "@mui/icons-material/Image";
import LibraryAddIcon from "@mui/icons-material/LibraryAdd";
import MovieIcon from "@mui/icons-material/Movie";
import SaveIcon from "@mui/icons-material/Save";
import StorageIcon from "@mui/icons-material/Storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import ContentLoader from "../../../components/loading/ContentLoader";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { displayMediaApi } from "./api";
import MediaLibraryModal from "./MediaLibraryModal";
import MediaThumbnail from "./MediaThumbnail";
import { formatBytes, summarizeItems } from "./presentation";
import type {
  DisplayMedia,
  DisplayMediaPlaylist,
  DisplayMediaPlaylistItem,
} from "./types";

const VIEW_PERMISSION = "display-media:consultar";
const MANAGE_PERMISSION = "display-media:gerenciar";
const MAX_SECONDS = 86_400;
const SUPPORTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

type UploadStatus = "waiting" | "uploading" | "completed" | "error";
type UploadJob = {
  id: string;
  file: File;
  progress: number;
  status: UploadStatus;
  error?: string;
};

function uploadStatusLabel(job: UploadJob) {
  if (job.status === "waiting") return "Aguardando";
  if (job.status === "uploading") return `Enviando ${job.progress}%`;
  if (job.status === "completed") return "Concluído";
  return job.error ?? "Falha no upload";
}

export default function MediaPlaylistEditorPage() {
  const { id: routeId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [playlist, setPlaylist] = useState<DisplayMediaPlaylist | null>(null);
  const [title, setTitle] = useState("");
  const [seconds, setSeconds] = useState("10");
  const [loading, setLoading] = useState(Boolean(routeId));
  const [saving, setSaving] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canManage =
    userId === 0 || hasPermission(permissionBag, MANAGE_PERMISSION);

  const load = useCallback(async () => {
    if (!routeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await displayMediaApi.getPlaylist(routeId, token);
      setPlaylist(response);
      setTitle(response.title);
      setSeconds(String(response.defaultDisplaySeconds));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar a playlist.",
      );
      navigate("/configuracoes/display-media/playlists", { replace: true });
    } finally {
      setLoading(false);
    }
  }, [navigate, routeId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(
    () => summarizeItems(playlist?.items ?? []),
    [playlist?.items],
  );

  function validatedInput() {
    const normalizedTitle = title.trim();
    const parsedSeconds = Number(seconds);
    if (!normalizedTitle) {
      toast.error("Informe o título da playlist.");
      return null;
    }
    if (
      !Number.isInteger(parsedSeconds) ||
      parsedSeconds <= 0 ||
      parsedSeconds > MAX_SECONDS
    ) {
      toast.error("O tempo deve ser um número inteiro positivo em segundos.");
      return null;
    }
    return {
      title: normalizedTitle,
      defaultDisplaySeconds: parsedSeconds,
    };
  }

  async function saveBasics(showSuccess = true) {
    if (!canManage) return playlist;
    const payload = validatedInput();
    if (!payload) return null;

    setSaving(true);
    try {
      const activeId = playlist?.id ?? routeId;
      const response = activeId
        ? await displayMediaApi.updatePlaylist(activeId, payload, token)
        : await displayMediaApi.createPlaylist(payload, token);
      setPlaylist(response);
      setTitle(response.title);
      setSeconds(String(response.defaultDisplaySeconds));
      if (!activeId) {
        navigate(`/configuracoes/display-media/playlists/${response.id}`, {
          replace: true,
        });
      }
      if (showSuccess) toast.success("Playlist salva com sucesso.");
      return response;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a playlist.",
      );
      return null;
    } finally {
      setSaving(false);
    }
  }

  function updateUploadJob(id: string, patch: Partial<UploadJob>) {
    setUploadJobs((current) =>
      current.map((job) => (job.id === id ? { ...job, ...patch } : job)),
    );
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0 || mediaBusy) return;
    const jobs = files.map((file, index) => ({
      id: `${Date.now()}-${index}-${file.name}`,
      file,
      progress: 0,
      status: "waiting" as const,
    }));
    setUploadJobs(jobs);
    setMediaBusy(true);

    const activePlaylist = await saveBasics(false);
    if (!activePlaylist) {
      setUploadJobs((current) =>
        current.map((job) => ({
          ...job,
          status: "error",
          error: "Salve os dados válidos da playlist antes do upload.",
        })),
      );
      setMediaBusy(false);
      return;
    }

    let completed = 0;
    let currentPlaylist = activePlaylist;
    for (const job of jobs) {
      if (!SUPPORTED_MIME_TYPES.has(job.file.type)) {
        updateUploadJob(job.id, {
          status: "error",
          error: "Formato não suportado.",
        });
        continue;
      }

      updateUploadJob(job.id, { status: "uploading", progress: 0 });
      try {
        const media = await displayMediaApi.upload(
          job.file,
          token,
          (progress) => updateUploadJob(job.id, { progress }),
        );
        currentPlaylist = await displayMediaApi.addItem(
          currentPlaylist.id,
          media.id,
          token,
        );
        setPlaylist(currentPlaylist);
        updateUploadJob(job.id, { status: "completed", progress: 100 });
        completed += 1;
      } catch (error) {
        updateUploadJob(job.id, {
          status: "error",
          error:
            error instanceof Error
              ? error.message
              : "Falha ao enviar o arquivo.",
        });
      }
    }

    if (completed > 0) {
      toast.success(
        `${completed} ${completed === 1 ? "arquivo adicionado" : "arquivos adicionados"} à playlist.`,
      );
    }
    setMediaBusy(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function addExistingMedia(media: DisplayMedia) {
    const activePlaylist = await saveBasics(false);
    if (!activePlaylist)
      throw new Error(
        "Preencha os dados da playlist antes de adicionar mídias.",
      );
    const response = await displayMediaApi.addItem(
      activePlaylist.id,
      media.id,
      token,
    );
    setPlaylist(response);
  }

  async function removeItem(item: DisplayMediaPlaylistItem) {
    if (!playlist || mediaBusy) return;
    setMediaBusy(true);
    try {
      const response = await displayMediaApi.removeItem(
        playlist.id,
        item.id,
        token,
      );
      setPlaylist(response);
      toast.success("Item removido da playlist. O arquivo foi preservado.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível remover o item.",
      );
    } finally {
      setMediaBusy(false);
    }
  }

  async function moveItem(index: number, direction: -1 | 1) {
    if (!playlist || mediaBusy) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= playlist.items.length) return;
    const reordered = [...playlist.items];
    [reordered[index], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[index],
    ];
    setMediaBusy(true);
    try {
      const response = await displayMediaApi.reorderItems(
        playlist.id,
        reordered.map((item) => item.id),
        token,
      );
      setPlaylist(response);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível alterar a ordem.",
      );
    } finally {
      setMediaBusy(false);
    }
  }

  const content = (
    <div className="relative mx-auto h-full w-full max-w-[1500px] overflow-y-auto p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <ContentLoader label="Carregando playlist..." open={loading} />
      <div className="space-y-4">
        <header className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <div className="flex items-center gap-3">
            <button
              aria-label="Voltar para playlists"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
              onClick={() => navigate("/configuracoes/display-media/playlists")}
              type="button"
            >
              <ArrowBackIcon />
            </button>
            <div>
              <h2 className="text-lg font-semibold">
                {playlist ? playlist.title : "Nova playlist"}
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Defina os dados gerais e monte a sequência de imagens e vídeos.
              </p>
            </div>
          </div>
          {canManage ? (
            <DefaultButton
              disabled={saving || mediaBusy}
              iconLeft={<SaveIcon fontSize="small" />}
              onClick={() => void saveBasics()}
              type="button"
            >
              {saving ? "Salvando..." : "Salvar playlist"}
            </DefaultButton>
          ) : null}
        </header>

        {!canManage ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
            Visualização somente leitura. Sua conta não possui permissão para
            gerenciar mídias.
          </div>
        ) : null}

        <section className="grid gap-4 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_280px] dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <DefaultInput
            disabled={!canManage || saving || mediaBusy}
            label="Título *"
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: Ofertas da semana"
            value={title}
          />
          <div>
            <DefaultInput
              disabled={!canManage || saving || mediaBusy}
              inputMode="numeric"
              label="Tempo de exibição por item *"
              max={MAX_SECONDS}
              min={1}
              onChange={(event) => setSeconds(event.target.value)}
              step={1}
              type="number"
              value={seconds}
            />
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Unidade: segundos
            </p>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <SummaryCard
            icon={<StorageIcon />}
            label="Tamanho aproximado (arquivos únicos)"
            value={formatBytes(summary.totalBytes)}
          />
          <SummaryCard
            icon={<ImageIcon />}
            label="Imagens"
            value={String(summary.images)}
          />
          <SummaryCard
            icon={<MovieIcon />}
            label="Vídeos"
            value={String(summary.videos)}
          />
        </section>

        {canManage ? (
          <section className="rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="font-semibold">Adicionar mídias</h3>
                <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                  Selecione várias imagens ou vídeos; cada arquivo será enviado
                  e incluído ao final da sequência.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-pilar-green px-4 py-2 font-semibold text-white transition-opacity hover:opacity-90 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                  <CloudUploadIcon fontSize="small" />
                  Selecionar arquivos
                  <input
                    accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,image/jpeg,image/png,image/webp,video/mp4,video/webm"
                    className="sr-only"
                    disabled={saving || mediaBusy}
                    multiple
                    onChange={(event) =>
                      void handleFiles(Array.from(event.target.files ?? []))
                    }
                    ref={fileInputRef}
                    type="file"
                  />
                </label>
                <DefaultButton
                  className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                  disabled={saving || mediaBusy}
                  iconLeft={<LibraryAddIcon fontSize="small" />}
                  onClick={() => setLibraryOpen(true)}
                  type="button"
                  variant="secondary"
                >
                  Reutilizar mídia
                </DefaultButton>
              </div>
            </div>

            {uploadJobs.length > 0 ? (
              <div className="mt-4 grid gap-2 md:grid-cols-2">
                {uploadJobs.map((job) => (
                  <div
                    className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700"
                    key={job.id}
                  >
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span
                        className="truncate font-medium"
                        title={job.file.name}
                      >
                        {job.file.name}
                      </span>
                      <span
                        className={
                          job.status === "error"
                            ? "shrink-0 text-xs text-red-600 dark:text-red-300"
                            : "shrink-0 text-xs text-neutral-500"
                        }
                      >
                        {uploadStatusLabel(job)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
                      <div
                        className={
                          job.status === "error"
                            ? "h-full bg-red-500"
                            : "h-full bg-pilar-green transition-[width]"
                        }
                        style={{
                          width: `${job.status === "error" ? 100 : job.progress}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <div className="border-b border-neutral-200 p-4 dark:border-neutral-700">
            <h3 className="font-semibold">Sequência da playlist</h3>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              {playlist?.items.length ?? 0}{" "}
              {(playlist?.items.length ?? 0) === 1 ? "item" : "itens"}. A ordem
              abaixo é persistida no backend.
            </p>
          </div>
          {!playlist || playlist.items.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Nenhuma mídia adicionada. Envie novos arquivos ou reutilize uma
              mídia cadastrada.
            </p>
          ) : (
            <ol className="divide-y divide-neutral-200 dark:divide-neutral-700">
              {playlist.items.map((item, index) => (
                <li
                  className="grid gap-3 p-4 sm:grid-cols-[56px_144px_minmax(0,1fr)_auto] sm:items-center"
                  key={item.id}
                >
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-pilar-green text-lg font-bold text-white"
                    title={`Posição ${index + 1}`}
                  >
                    {index + 1}
                  </div>
                  <MediaThumbnail className="h-24 w-36" media={item.media} />
                  <div className="min-w-0">
                    <p
                      className="truncate font-semibold"
                      title={item.media.originalName}
                    >
                      {item.media.originalName}
                    </p>
                    <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                      {item.media.type === "IMAGE" ? "Imagem" : "Vídeo"} ·{" "}
                      {formatBytes(item.media.sizeBytes)} · ordem {index + 1}
                    </p>
                    <p
                      className="mt-1 truncate font-mono text-xs text-neutral-400"
                      title={item.media.sha256}
                    >
                      SHA-256 {item.media.sha256.slice(0, 16)}…
                    </p>
                  </div>
                  {canManage ? (
                    <div className="flex items-center gap-1 sm:justify-end">
                      <IconAction
                        label="Mover para cima"
                        disabled={mediaBusy || index === 0}
                        onClick={() => void moveItem(index, -1)}
                      >
                        <ArrowUpwardIcon fontSize="small" />
                      </IconAction>
                      <IconAction
                        label="Mover para baixo"
                        disabled={
                          mediaBusy || index === playlist.items.length - 1
                        }
                        onClick={() => void moveItem(index, 1)}
                      >
                        <ArrowDownwardIcon fontSize="small" />
                      </IconAction>
                      <IconAction
                        danger
                        label="Remover da playlist"
                        disabled={mediaBusy}
                        onClick={() => void removeItem(item)}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconAction>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <MediaLibraryModal
        onAdd={addExistingMedia}
        onClose={() => setLibraryOpen(false)}
        open={libraryOpen}
        token={token}
      />
    </div>
  );

  return (
    <Layout
      title={routeId ? "Editar Playlist de Mídia" : "Criar Playlist de Mídia"}
    >
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pilar-green/10 text-pilar-green dark:text-emerald-300">
        {icon}
      </span>
      <div>
        <p className="text-xs uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
          {label}
        </p>
        <p className="mt-0.5 text-lg font-semibold">{value}</p>
      </div>
    </div>
  );
}

function IconAction({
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
      className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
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
