import React from "react";
import FolderIcon from "@mui/icons-material/Folder";
import Layout from "../../../components/Layout";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import StorageUsagePanel from "../acoes-agendadas/backup-google-drive/StorageUsagePanel";
import { storageBytes } from "../acoes-agendadas/backup-google-drive/storage-bytes";
import {
  fileAreas,
  previewType,
  storageFilesApi,
  type FileArea,
  type FileConfig,
  type StorageEntry,
  type StorageListing,
} from "./api";

export default function StorageFilesPage() {
  const { token, userId, permissions } = useAuth();
  const may = (permission: string) =>
    userId === 0 ||
    hasPermission((permissions ?? []) as PermissionBag, permission);
  const canView = may("storage:consultar");
  const canUpload = may("storage:enviar");
  const canDownload = may("storage:baixar");
  const canRename = may("storage:editar");
  const canDelete = may("storage:excluir");
  const [area, setArea] = React.useState<FileArea>("managed");
  const [path, setPath] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [revision, setRevision] = React.useState(0);
  const [listing, setListing] = React.useState<StorageListing | null>(null);
  const [config, setConfig] = React.useState<FileConfig | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [selected, setSelected] = React.useState<File | null>(null);
  const [removing, setRemoving] = React.useState<StorageEntry | null>(null);
  const [editing, setEditing] = React.useState<StorageEntry | null>(null);
  const [newName, setNewName] = React.useState("");
  const [preview, setPreview] = React.useState<{
    name: string;
    mime: string;
    url: string | null;
    text: string | null;
  } | null>(null);
  const uploadInput = React.useRef<HTMLInputElement>(null);
  const previewScope = React.useRef({ active: true });
  React.useEffect(() => {
    const scope = { active: true };
    previewScope.current = scope;
    setPreview(null);
    return () => {
      scope.active = false;
    };
  }, [token, canView]);
  React.useEffect(() => {
    if (canView)
      storageFilesApi
        .config(token)
        .then(setConfig)
        .catch(() =>
          setError("Não foi possível carregar as opções de armazenamento."),
        );
  }, [token, canView]);
  React.useEffect(() => {
    if (!canView) return;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    setListing(null);
    storageFilesApi
      .list(area, path, search, page, token, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setListing(value);
      })
      .catch((cause) => {
        if (!abort.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível listar os arquivos.",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [canView, area, path, search, page, token, revision]);
  React.useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  React.useEffect(() => {
    if (!preview) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [preview]);

  function navigate(nextArea: FileArea, nextPath = "") {
    setArea(nextArea);
    setPath(nextPath);
    setPage(1);
    setQuery("");
    setSearch("");
    setEditing(null);
    setRemoving(null);
  }
  async function action(work: () => Promise<unknown>, message?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      if (message) {
        setNotice(message);
        setRevision((value) => value + 1);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível concluir a operação.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function upload() {
    if (!selected || !config?.centralized) return;
    if (selected.size === 0 || selected.size > config.maxUploadBytes) {
      setError("Selecione um arquivo não vazio dentro do limite de envio.");
      return;
    }
    await action(async () => {
      await storageFilesApi.upload(selected, token);
      setSelected(null);
      if (uploadInput.current) uploadInput.current.value = "";
      navigate("managed");
    }, "Arquivo enviado. Ele será incluído no próximo backup completo.");
  }
  async function openPreview(entry: StorageEntry) {
    const scope = previewScope.current;
    const result = await storageFilesApi.preview(area, entry, token);
    if (!scope.active) {
      if (result.url) URL.revokeObjectURL(result.url);
      return;
    }
    setPreview({ ...result, name: entry.name });
  }
  const columns: Column<StorageEntry>[] = [
    {
      key: "name",
      header: "Nome",
      cell: (entry) =>
        entry.kind === "directory" ? (
          <button
            className="flex items-center gap-2 underline"
            onClick={() => navigate(area, entry.key)}
            disabled={busy}
          >
            <FolderIcon fontSize="small" />
            {entry.name}
          </button>
        ) : (
          <span title={entry.name}>{entry.name}</span>
        ),
      overflow: "wrap",
    },
    {
      key: "size",
      header: "Tamanho",
      width: 140,
      cell: (entry) =>
        entry.kind === "directory" ? "Pasta" : storageBytes(entry.sizeBytes),
    },
    {
      key: "modified",
      header: "Modificado em",
      width: 185,
      cell: (entry) => new Date(entry.modifiedAt).toLocaleString("pt-BR"),
    },
    {
      key: "actions",
      header: "Ações",
      width: 320,
      cell: (entry) =>
        entry.kind === "file" ? (
          <div className="flex flex-wrap gap-2">
            {canDownload && previewType(entry) ? (
              <button
                className="underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void action(() => openPreview(entry))}
              >
                Visualizar
              </button>
            ) : null}
            {canDownload ? (
              <button
                className="underline disabled:opacity-50"
                disabled={busy}
                onClick={() =>
                  void action(() =>
                    storageFilesApi.download(area, entry, token),
                  )
                }
              >
                Baixar
              </button>
            ) : null}
            {entry.canManage && config?.centralized && canRename ? (
              <button
                className="underline disabled:opacity-50"
                disabled={busy}
                onClick={() => {
                  setEditing(entry);
                  setNewName(entry.name);
                }}
              >
                Renomear
              </button>
            ) : null}
            {entry.canManage && config?.centralized && canDelete ? (
              <button
                className="text-red-600 underline disabled:opacity-50"
                disabled={busy}
                onClick={() => setRemoving(entry)}
              >
                Excluir
              </button>
            ) : null}
            {!entry.canManage ? (
              <span className="text-xs text-neutral-500">
                Gerenciado no cadastro de origem
              </span>
            ) : null}
          </div>
        ) : null,
    },
  ];
  if (!canView)
    return (
      <Layout title="Arquivos">
        <p className="p-6">
          Você não tem permissão para consultar o armazenamento.
        </p>
      </Layout>
    );
  return (
    <Layout title="Arquivos">
      <div className="space-y-5 p-6 text-neutral-800 dark:text-neutral-100">
        <header>
          <h1 className="text-xl font-semibold">Arquivos</h1>
          <p className="mt-2 text-sm">
            Consulte os arquivos do PDT Connect e acompanhe o espaço ocupado.
            Novos envios ficam em Arquivos gerais; análises SPED, mídias e
            versões dos aplicativos continuam nos respectivos cadastros.
          </p>
        </header>
        <StorageUsagePanel key={revision} token={token} />
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
          >
            {error}
          </p>
        ) : null}
        {notice ? (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
          >
            {notice}
          </p>
        ) : null}
        {config && !config.centralized ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Armazenamento legado: consultas e downloads disponíveis. Conclua a
            migração para enviar, renomear ou excluir arquivos gerais.
          </p>
        ) : null}
        {canUpload ? (
          <section
            aria-label="Enviar arquivo"
            className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700"
          >
            <h2 className="font-semibold">Enviar para Arquivos gerais</h2>
            <p className="text-xs">
              Limite por arquivo:{" "}
              {config
                ? storageBytes(String(config.maxUploadBytes))
                : "carregando..."}
              . Nomes repetidos são permitidos e não sobrescrevem envios
              anteriores.
            </p>
            <input
              ref={uploadInput}
              type="file"
              aria-label="Selecionar arquivo"
              disabled={busy || !config?.centralized}
              onChange={(event) => setSelected(event.target.files?.[0] ?? null)}
            />
            <DefaultButton
              onClick={() => void upload()}
              disabled={busy || !selected || !config?.centralized}
            >
              {busy ? "Processando..." : "Enviar arquivo"}
            </DefaultButton>
          </section>
        ) : null}
        <section
          aria-label="Navegação de arquivos"
          className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700"
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-sm">
              Área
              <select
                aria-label="Área de arquivos"
                className="block rounded-md border border-neutral-300 bg-white p-2 dark:border-neutral-600 dark:bg-neutral-900"
                value={area}
                disabled={busy}
                onChange={(event) => navigate(event.target.value as FileArea)}
              >
                {Object.entries(fileAreas).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(query);
                setPage(1);
              }}
            >
              <DefaultInput
                aria-label="Pesquisar nesta pasta"
                placeholder="Pesquisar nesta pasta"
                value={query}
                maxLength={160}
                disabled={busy}
                onChange={(event) => setQuery(event.target.value)}
              />
              <DefaultButton type="submit" disabled={busy || loading}>
                Pesquisar
              </DefaultButton>
            </form>
            <DefaultButton
              variant="secondary"
              disabled={loading || busy}
              onClick={() => setRevision((value) => value + 1)}
            >
              Atualizar arquivos
            </DefaultButton>
          </div>
          <nav
            aria-label="Caminho da pasta"
            className="flex flex-wrap gap-2 text-sm"
          >
            <button
              className="underline"
              disabled={busy}
              onClick={() => navigate(area)}
            >
              {fileAreas[area]}
            </button>
            {path
              .split("/")
              .filter(Boolean)
              .map((part, index, all) => (
                <React.Fragment key={index}>
                  <span>/</span>
                  <button
                    className="underline"
                    disabled={busy}
                    onClick={() =>
                      navigate(area, all.slice(0, index + 1).join("/"))
                    }
                  >
                    {part}
                  </button>
                </React.Fragment>
              ))}
          </nav>
          <SimpleTable
            columns={columns}
            data={listing?.items ?? []}
            loading={loading}
            emptyMessage="Nenhum arquivo nesta pasta para a pesquisa atual."
            getRowKey={(entry) => entry.key}
            disableLocalSort
            wrapperClassName="h-[420px] overflow-auto"
            stickyHeader
          />
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>
              {listing
                ? `${listing.total} item(ns) · Página ${listing.page} de ${listing.pages}`
                : loading
                  ? "Carregando arquivos..."
                  : "Não foi possível carregar os arquivos."}
            </span>
            <div className="flex gap-2">
              <DefaultButton
                variant="secondary"
                disabled={busy || loading || !listing || listing.page <= 1}
                onClick={() => setPage((listing?.page ?? 1) - 1)}
              >
                Anterior
              </DefaultButton>
              <DefaultButton
                variant="secondary"
                disabled={
                  busy || loading || !listing || listing.page >= listing.pages
                }
                onClick={() => setPage((listing?.page ?? 1) + 1)}
              >
                Próxima
              </DefaultButton>
            </div>
          </div>
          <p className="text-xs text-neutral-500">
            Pastas aparecem primeiro. Prévia de imagens e vídeos até 25 MiB;
            textos até 512 KiB. Outros arquivos ficam disponíveis para download.
            Arquivos vinculados ao sistema não podem ser renomeados ou excluídos
            aqui.
          </p>
        </section>
        {editing ? (
          <form
            aria-label="Renomear arquivo"
            className="space-y-3 rounded-xl border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void action(async () => {
                await storageFilesApi.rename(editing.key, newName, token);
                setEditing(null);
              }, "Arquivo renomeado.");
            }}
          >
            <h2 className="font-semibold">Renomear {editing.name}</h2>
            <DefaultInput
              aria-label="Novo nome"
              value={newName}
              maxLength={160}
              disabled={busy}
              onChange={(event) => setNewName(event.target.value)}
            />
            <div className="flex gap-2">
              <DefaultButton type="submit" disabled={busy || !newName.trim()}>
                Salvar nome
              </DefaultButton>
              <DefaultButton
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Cancelar
              </DefaultButton>
            </div>
          </form>
        ) : null}
        <ConfirmModal
          open={!!removing}
          title="Excluir arquivo geral"
          message={`Excluir permanentemente "${removing?.name ?? ""}" do servidor? Backups já existentes no Google Drive não serão alterados.`}
          confirmLabel="Excluir arquivo"
          confirmTone="danger"
          loading={busy}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            if (removing)
              void action(async () => {
                await storageFilesApi.delete(removing.key, token);
                setRemoving(null);
              }, "Arquivo excluído.");
          }}
        />
        {preview ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Prévia de ${preview.name}`}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-5"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreview(null);
            }}
          >
            <div className="max-h-[90vh] w-full max-w-4xl overflow-auto rounded-xl bg-white p-4 text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="break-all font-semibold">{preview.name}</h2>
                <DefaultButton onClick={() => setPreview(null)}>
                  Fechar prévia
                </DefaultButton>
              </div>
              {preview.mime === "text/plain" ? (
                <pre className="whitespace-pre-wrap break-words text-sm">
                  {preview.text}
                </pre>
              ) : preview.mime.startsWith("image/") ? (
                <img
                  className="max-h-[70vh] max-w-full object-contain"
                  src={preview.url!}
                  alt={preview.name}
                />
              ) : (
                <video
                  className="max-h-[70vh] w-full"
                  controls
                  src={preview.url!}
                />
              )}
            </div>
          </div>
        ) : null}
      </div>
    </Layout>
  );
}
