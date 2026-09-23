import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, Eye, FilePlus2, LayoutTemplate, Trash2 } from "lucide-react";
import type { Report } from "@poc-report-builder/shared";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { Button, ButtonLink, Panel } from "../components/ui";
import { api } from "../lib/api";

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function ReportsPage() {
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<Report | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const reportsQuery = useQuery({
    queryKey: ["reports"],
    queryFn: api.reports.list
  });
  const removeReport = useMutation({
    mutationFn: api.reports.remove,
    onSuccess: async () => {
      setFeedback("Relatório excluído com sucesso.");
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["reports"] });
    }
  });

  return (
    <div>
      <PageHeader
        title="Relatórios"
        description="Gerencie consultas SQL, parâmetros, campos, variáveis, layout visual e preview."
        actions={
          <ButtonLink to="/reports/new">
            <FilePlus2 size={17} />
            Novo relatório
          </ButtonLink>
        }
      />

      {feedback ? <div className="mb-4 rounded-md border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{feedback}</div> : null}
      {reportsQuery.isLoading ? <LoadingState label="Carregando relatórios" /> : null}
      {reportsQuery.error ? <ErrorState error={reportsQuery.error} title="Não foi possível carregar os relatórios" /> : null}
      {reportsQuery.data?.length === 0 ? (
        <EmptyState
          title="Nenhum relatório criado"
          description="Crie seu primeiro relatório para escrever a SQL, detectar campos e montar o layout visual."
          icon={FilePlus2}
          action={
            <ButtonLink to="/reports/new">
              Criar relatório
            </ButtonLink>
          }
        />
      ) : null}

      <div className="grid gap-3">
        {reportsQuery.data?.map((report) => (
          <Panel key={report.id} className="p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-ink">{report.name}</h2>
                  <span className={report.isActive ? "rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700" : "rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-muted"}>
                    {report.isActive ? "Ativo" : "Inativo"}
                  </span>
                </div>
                {report.description ? <p className="mt-1 text-sm text-muted">{report.description}</p> : null}
                <div className="mt-2 text-xs text-muted">
                  {report.connection?.name ?? "Sem conexão"} | {countLabel(report.fields.length, "campo", "campos")} |{" "}
                  {countLabel(report.parameters.length, "parâmetro", "parâmetros")} |{" "}
                  {countLabel(report.variables.length, "variável", "variáveis")}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink to={`/reports/${report.id}/edit`} variant="secondary">
                  <Edit3 size={16} />
                  Editar
                </ButtonLink>
                <ButtonLink to={`/reports/${report.id}/designer`} variant="secondary">
                  <LayoutTemplate size={16} />
                  Designer
                </ButtonLink>
                <ButtonLink to={`/reports/${report.id}/preview`} variant="secondary">
                  <Eye size={16} />
                  Preview
                </ButtonLink>
                <Button variant="ghost" onClick={() => setDeleteTarget(report)} title="Excluir relatório" aria-label={`Excluir ${report.name}`}>
                  <Trash2 size={17} />
                </Button>
              </div>
            </div>
          </Panel>
        ))}
      </div>

      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="w-full max-w-md rounded-lg bg-white shadow-soft">
            <div className="border-b border-line px-6 py-4">
              <h2 className="text-lg font-semibold text-ink">Excluir relatório</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                Esta ação remove o relatório <strong className="font-semibold text-ink">{deleteTarget.name}</strong> e todas as suas versões.
              </p>
            </div>
            <div className="grid gap-4 px-6 py-5">
              {removeReport.error ? <ErrorState error={removeReport.error} /> : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)} disabled={removeReport.isPending}>
                  Cancelar
                </Button>
                <Button type="button" variant="danger" onClick={() => removeReport.mutate(deleteTarget.id)} disabled={removeReport.isPending}>
                  <Trash2 size={16} />
                  {removeReport.isPending ? "Excluindo..." : "Excluir"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
