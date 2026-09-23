import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Database,
  Edit3,
  Loader2,
  Plus,
  PlugZap,
  ShieldCheck,
  Trash2,
  XCircle
} from "lucide-react";
import type {
  CreateDatabaseConnectionInput,
  DatabaseConnection,
  DatabaseSslMode
} from "@poc-report-builder/shared";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { Button, Field, Input, Panel, Select } from "../components/ui";
import { api } from "../lib/api";
import { cn } from "../lib/cn";

type SslMode = DatabaseSslMode;
type ModalMode = "create" | "edit";

interface ConnectionFormState {
  name: string;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  sslMode: SslMode;
}

interface TestResult {
  type: "success" | "error";
  message: string;
  elapsedMs: number;
}

const emptyForm: ConnectionFormState = {
  name: "",
  host: "localhost",
  port: "5432",
  database: "",
  username: "",
  password: "",
  sslMode: "disable"
};

const sslModeOptions: SslMode[] = ["disable", "prefer", "require"];

export function ConnectionsPage() {
  const queryClient = useQueryClient();
  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [editingConnection, setEditingConnection] = useState<DatabaseConnection | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DatabaseConnection | null>(null);
  const [form, setForm] = useState<ConnectionFormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formTestResult, setFormTestResult] = useState<TestResult | null>(null);
  const [pageFeedback, setPageFeedback] = useState<TestResult | null>(null);

  const connectionsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.connections.list
  });

  const isModalOpen = modalMode !== null;
  const isEditing = modalMode === "edit";

  const modalTitle = useMemo(() => {
    if (modalMode === "edit") return "Editar conexão";
    return "Nova conexão";
  }, [modalMode]);

  const saveConnection = useMutation({
    mutationFn: async () => {
      const errors = validateForm(form, modalMode === "create");
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        throw new Error("Revise os campos destacados antes de salvar.");
      }

      if (modalMode === "edit" && editingConnection) {
        return api.connections.update(editingConnection.id, toUpdatePayload(form));
      }

      return api.connections.create(toCreatePayload(form));
    },
    onSuccess: async () => {
      closeConnectionModal();
      setPageFeedback({
        type: "success",
        message: modalMode === "edit" ? "Conexão atualizada com sucesso." : "Conexão criada com sucesso.",
        elapsedMs: 0
      });
      await queryClient.invalidateQueries({ queryKey: ["connections"] });
    }
  });

  const testFromForm = useMutation({
    mutationFn: async () => {
      const shouldUseDraft = modalMode === "create" || form.password.trim().length > 0;
      const errors = validateForm(form, shouldUseDraft);
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        throw new Error("Preencha os campos necessários para testar a conexão.");
      }

      const startedAt = performance.now();
      if (shouldUseDraft) {
        await api.connections.testDraft(toCreatePayload(form));
      } else if (editingConnection) {
        await api.connections.test(editingConnection.id);
      }

      return {
        elapsedMs: Math.round(performance.now() - startedAt),
        testedSavedConnection: !shouldUseDraft
      };
    },
    onSuccess: ({ elapsedMs, testedSavedConnection }) => {
      setFormTestResult({
        type: "success",
        message: testedSavedConnection
          ? "Conexão salva validada com sucesso. Para testar alterações antes de salvar, informe a senha novamente."
          : "Conexão validada com sucesso.",
        elapsedMs
      });
    },
    onError: (error) => {
      setFormTestResult({
        type: "error",
        message: friendlyError(error),
        elapsedMs: 0
      });
    }
  });

  const testSavedConnection = useMutation({
    mutationFn: async (connection: DatabaseConnection) => {
      const startedAt = performance.now();
      await api.connections.test(connection.id);
      return {
        connection,
        elapsedMs: Math.round(performance.now() - startedAt)
      };
    },
    onSuccess: ({ connection, elapsedMs }) => {
      setPageFeedback({
        type: "success",
        message: `Conexão "${connection.name}" validada com sucesso.`,
        elapsedMs
      });
    },
    onError: (error) => {
      setPageFeedback({
        type: "error",
        message: friendlyError(error),
        elapsedMs: 0
      });
    }
  });

  const removeConnection = useMutation({
    mutationFn: api.connections.remove,
    onSuccess: async () => {
      setPageFeedback({
        type: "success",
        message: "Conexão excluída com sucesso.",
        elapsedMs: 0
      });
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["connections"] });
    }
  });

  function openCreateModal() {
    setModalMode("create");
    setEditingConnection(null);
    setForm(emptyForm);
    setFieldErrors({});
    setFormTestResult(null);
  }

  function openEditModal(connection: DatabaseConnection) {
    setModalMode("edit");
    setEditingConnection(connection);
    setForm({
      name: connection.name,
      host: connection.host,
      port: String(connection.port),
      database: connection.database,
      username: connection.username,
      password: "",
      sslMode: normalizeSslMode(connection.sslMode ?? (connection.ssl ? "require" : "disable"))
    });
    setFieldErrors({});
    setFormTestResult(null);
  }

  function closeConnectionModal() {
    setModalMode(null);
    setEditingConnection(null);
    setForm(emptyForm);
    setFieldErrors({});
    setFormTestResult(null);
    saveConnection.reset();
    testFromForm.reset();
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormTestResult(null);
    saveConnection.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Conexões PostgreSQL"
        description="Cadastre e valide conexões externas que serão usadas nas consultas dos relatórios."
        actions={
          <Button onClick={openCreateModal}>
            <Plus size={17} />
            Nova conexão
          </Button>
        }
      />

      {pageFeedback ? <FeedbackBanner result={pageFeedback} className="mb-4" /> : null}
      {connectionsQuery.isLoading ? <LoadingState label="Carregando conexões" /> : null}
      {connectionsQuery.error ? <ErrorState error={connectionsQuery.error} title="Não foi possível carregar as conexões" /> : null}

      {connectionsQuery.data?.length === 0 ? (
        <EmptyState
          title="Nenhuma conexão cadastrada"
          description="Crie a primeira conexão PostgreSQL para começar a montar relatórios com dados reais."
          icon={Database}
          action={
            <Button onClick={openCreateModal}>
              <Plus size={17} />
              Nova conexão
            </Button>
          }
        />
      ) : null}

      {connectionsQuery.data && connectionsQuery.data.length > 0 ? (
        <Panel className="overflow-hidden">
          <div className="hidden grid-cols-[1.2fr_1.4fr_0.8fr_0.8fr_260px] border-b border-line bg-slate-50 px-5 py-3 text-xs font-semibold uppercase text-muted lg:grid">
            <div>Nome</div>
            <div>Endpoint</div>
            <div>SSL</div>
            <div>Senha</div>
            <div className="text-right">Ações</div>
          </div>
          <div className="divide-y divide-line">
            {connectionsQuery.data.map((connection) => (
              <ConnectionRow
                key={connection.id}
                connection={connection}
                isTesting={testSavedConnection.isPending && testSavedConnection.variables?.id === connection.id}
                onEdit={() => openEditModal(connection)}
                onDelete={() => setDeleteTarget(connection)}
                onTest={() => testSavedConnection.mutate(connection)}
              />
            ))}
          </div>
        </Panel>
      ) : null}

      {isModalOpen ? (
        <ConnectionModal
          title={modalTitle}
          form={form}
          fieldErrors={fieldErrors}
          isEditing={isEditing}
          saveError={saveConnection.error}
          testResult={formTestResult}
          isSaving={saveConnection.isPending}
          isTesting={testFromForm.isPending}
          onClose={closeConnectionModal}
          onSubmit={submitForm}
          onTest={() => {
            setFormTestResult(null);
            testFromForm.mutate();
          }}
          onChange={(patch) => {
            setForm((current) => ({ ...current, ...patch }));
            setFieldErrors((current) => {
              const next = { ...current };
              Object.keys(patch).forEach((key) => delete next[key]);
              return next;
            });
          }}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteConnectionModal
          connection={deleteTarget}
          error={removeConnection.error}
          isDeleting={removeConnection.isPending}
          onCancel={() => {
            setDeleteTarget(null);
            removeConnection.reset();
          }}
          onConfirm={() => removeConnection.mutate(deleteTarget.id)}
        />
      ) : null}
    </div>
  );
}

function ConnectionRow({
  connection,
  isTesting,
  onEdit,
  onDelete,
  onTest
}: {
  connection: DatabaseConnection;
  isTesting: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onTest: () => void;
}) {
  const sslMode = normalizeSslMode(connection.sslMode ?? (connection.ssl ? "require" : "disable"));

  return (
    <div className="grid gap-4 px-5 py-4 lg:grid-cols-[1.2fr_1.4fr_0.8fr_0.8fr_260px] lg:items-center">
      <div>
        <div className="flex items-center gap-2 font-semibold text-ink">
          <PlugZap size={18} className="text-accent" />
          {connection.name}
        </div>
        <div className="mt-1 text-xs text-muted">Criada em {formatDate(connection.createdAt)}</div>
      </div>
      <div className="text-sm text-muted">
        <span className="font-medium text-ink">{connection.username}</span>@{connection.host}:{connection.port}/
        {connection.database}
      </div>
      <div>
        <span
          className={cn(
            "inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold",
            sslMode === "disable" ? "bg-slate-100 text-muted" : "bg-blue-50 text-accent"
          )}
        >
          {sslMode}
        </span>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted">
        <ShieldCheck size={16} className={connection.passwordSet ? "text-success" : "text-slate-400"} />
        {connection.passwordSet ? "Cadastrada" : "Ausente"}
      </div>
      <div className="flex flex-wrap gap-2 lg:justify-end">
        <Button type="button" variant="secondary" onClick={onTest} disabled={isTesting}>
          {isTesting ? <Loader2 size={16} className="animate-spin" /> : <PlugZap size={16} />}
          Testar
        </Button>
        <Button type="button" variant="secondary" onClick={onEdit}>
          <Edit3 size={16} />
          Editar
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onDelete}
          title="Excluir conexão"
          aria-label={`Excluir conexão ${connection.name}`}
        >
          <Trash2 size={17} />
        </Button>
      </div>
    </div>
  );
}

function ConnectionModal({
  title,
  form,
  fieldErrors,
  isEditing,
  saveError,
  testResult,
  isSaving,
  isTesting,
  onClose,
  onSubmit,
  onTest,
  onChange
}: {
  title: string;
  form: ConnectionFormState;
  fieldErrors: Record<string, string>;
  isEditing: boolean;
  saveError: unknown;
  testResult: TestResult | null;
  isSaving: boolean;
  isTesting: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onTest: () => void;
  onChange: (patch: Partial<ConnectionFormState>) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-auto rounded-lg bg-white shadow-soft">
        <div className="border-b border-line px-6 py-4">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm text-muted">
            {isEditing
              ? "Altere os dados da conexão. A senha fica em branco e só será modificada se você preencher uma nova."
              : "Informe os dados de acesso ao PostgreSQL externo."}
          </p>
        </div>

        <form className="grid gap-4 px-6 py-5" onSubmit={onSubmit}>
          <Field label="Nome">
            <Input value={form.name} onChange={(event) => onChange({ name: event.target.value })} aria-invalid={!!fieldErrors.name} />
            <FieldError message={fieldErrors.name} />
          </Field>

          <div className="grid gap-4 md:grid-cols-[1fr_140px]">
            <Field label="Host">
              <Input value={form.host} onChange={(event) => onChange({ host: event.target.value })} aria-invalid={!!fieldErrors.host} />
              <FieldError message={fieldErrors.host} />
            </Field>
            <Field label="Porta">
              <Input
                type="number"
                min={1}
                max={65535}
                value={form.port}
                onChange={(event) => onChange({ port: event.target.value })}
                aria-invalid={!!fieldErrors.port}
              />
              <FieldError message={fieldErrors.port} />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Banco de dados">
              <Input
                value={form.database}
                onChange={(event) => onChange({ database: event.target.value })}
                aria-invalid={!!fieldErrors.database}
              />
              <FieldError message={fieldErrors.database} />
            </Field>
            <Field label="Usuário">
              <Input
                value={form.username}
                onChange={(event) => onChange({ username: event.target.value })}
                aria-invalid={!!fieldErrors.username}
              />
              <FieldError message={fieldErrors.username} />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Senha"
              hint={isEditing ? "Preencha apenas para trocar ou testar com uma nova senha." : "A senha não será exibida após salvar."}
            >
              <Input
                type="password"
                value={form.password}
                placeholder={isEditing ? "Manter senha atual" : ""}
                onChange={(event) => onChange({ password: event.target.value })}
                aria-invalid={!!fieldErrors.password}
                autoComplete="new-password"
              />
              <FieldError message={fieldErrors.password} />
            </Field>
            <Field label="SSL mode">
              <Select value={form.sslMode} onChange={(event) => onChange({ sslMode: event.target.value as SslMode })}>
                {sslModeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {testResult ? <FeedbackBanner result={testResult} /> : null}
          {saveError ? <ErrorState error={saveError} /> : null}

          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving || isTesting}>
              Cancelar
            </Button>
            <Button type="button" variant="secondary" onClick={onTest} disabled={isSaving || isTesting}>
              {isTesting ? <Loader2 size={16} className="animate-spin" /> : <PlugZap size={16} />}
              {isTesting ? "Testando..." : "Testar conexão"}
            </Button>
            <Button type="submit" disabled={isSaving || isTesting}>
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              {isSaving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteConnectionModal({
  connection,
  error,
  isDeleting,
  onCancel,
  onConfirm
}: {
  connection: DatabaseConnection;
  error: unknown;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
      <div className="w-full max-w-md rounded-lg bg-white shadow-soft">
        <div className="border-b border-line px-6 py-4">
          <h2 className="text-lg font-semibold text-ink">Excluir conexão</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Esta ação remove a conexão <strong className="font-semibold text-ink">{connection.name}</strong>. Relatórios vinculados
            podem impedir a exclusão.
          </p>
        </div>
        <div className="grid gap-4 px-6 py-5">
          {error ? <ErrorState error={error} /> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={isDeleting}>
              Cancelar
            </Button>
            <Button type="button" variant="danger" onClick={onConfirm} disabled={isDeleting}>
              {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              {isDeleting ? "Excluindo..." : "Excluir"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeedbackBanner({ result, className }: { result: TestResult; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-md border p-3 text-sm",
        result.type === "success" ? "border-teal-200 bg-teal-50 text-teal-800" : "border-red-200 bg-red-50 text-red-700",
        className
      )}
    >
      {result.type === "success" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <XCircle size={18} className="mt-0.5 shrink-0" />}
      <div>
        <div className="font-medium">{result.message}</div>
        {result.elapsedMs > 0 ? <div className="mt-1 text-xs opacity-80">Tempo aproximado: {result.elapsedMs}ms</div> : null}
      </div>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="text-xs font-normal text-red-600">{message}</span>;
}

function validateForm(form: ConnectionFormState, requirePassword: boolean) {
  const errors: Record<string, string> = {};
  const port = Number(form.port);

  if (form.name.trim().length < 2) errors.name = "Informe um nome com pelo menos 2 caracteres.";
  if (!form.host.trim()) errors.host = "Informe o host do PostgreSQL.";
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.port = "Informe uma porta entre 1 e 65535.";
  if (!form.database.trim()) errors.database = "Informe o banco de dados.";
  if (!form.username.trim()) errors.username = "Informe o usuário.";
  if (requirePassword && !form.password.trim()) errors.password = "Informe a senha para criar ou testar esta conexão.";

  return errors;
}

function toCreatePayload(form: ConnectionFormState): CreateDatabaseConnectionInput {
  return {
    name: form.name.trim(),
    host: form.host.trim(),
    port: Number(form.port),
    database: form.database.trim(),
    username: form.username.trim(),
    password: form.password,
    sslMode: form.sslMode,
    ssl: form.sslMode !== "disable"
  };
}

function toUpdatePayload(form: ConnectionFormState): Partial<CreateDatabaseConnectionInput> {
  const payload: Partial<CreateDatabaseConnectionInput> = {
    name: form.name.trim(),
    host: form.host.trim(),
    port: Number(form.port),
    database: form.database.trim(),
    username: form.username.trim(),
    sslMode: form.sslMode,
    ssl: form.sslMode !== "disable"
  };

  if (form.password.trim().length > 0) {
    payload.password = form.password;
  }

  return payload;
}

function normalizeSslMode(value: string | null | undefined): SslMode {
  if (value === "prefer" || value === "require") return value;
  return "disable";
}

function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : "Não foi possível completar a operação.";
  if (/password|senha|28P01/i.test(message)) return "Falha de autenticação. Verifique usuário e senha.";
  if (/timeout|timed out|ETIMEDOUT/i.test(message)) return "Tempo esgotado ao tentar conectar. Verifique host, porta e rede.";
  if (/ECONNREFUSED|refused/i.test(message)) return "A conexão foi recusada. Verifique host, porta e se o PostgreSQL aceita conexões.";
  if (/ENOTFOUND|getaddrinfo/i.test(message)) return "Host não encontrado. Verifique o endereço informado.";
  return message;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
}
