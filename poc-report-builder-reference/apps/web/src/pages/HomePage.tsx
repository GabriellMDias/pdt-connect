import { Database, FileText, ScanSearch } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { ButtonLink, Panel } from "../components/ui";

const highlights = [
  {
    icon: Database,
    title: "Conexões PostgreSQL",
    description: "Cadastre bases externas e valide o acesso antes de usar em um relatório."
  },
  {
    icon: ScanSearch,
    title: "SQL com introspecção",
    description: "Informe a consulta, detecte campos retornados e configure parâmetros nomeados."
  },
  {
    icon: FileText,
    title: "Designer visual",
    description: "Monte elementos no canvas, visualize dados reais e exporte o resultado para PDF."
  }
];

export function HomePage() {
  return (
    <div>
      <PageHeader
        title="POC Report Builder"
        description="Construa relatórios com SQL parametrizada, layout visual, dados reais e exportação para PDF."
        actions={
          <>
            <ButtonLink to="/connections" variant="secondary">
              Conexões
            </ButtonLink>
            <ButtonLink to="/reports">
              Ver relatórios
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <Panel key={item.title} className="p-5">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-accent">
                <Icon size={20} />
              </div>
              <h2 className="font-semibold text-ink">{item.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{item.description}</p>
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-6 p-5">
        <h2 className="font-semibold text-ink">Fluxo principal</h2>
        <div className="mt-4 grid gap-3 text-sm text-muted md:grid-cols-4">
          <div className="rounded-md bg-slate-50 p-4">1. Cadastre uma conexão PostgreSQL.</div>
          <div className="rounded-md bg-slate-50 p-4">2. Crie um relatório e escreva a SQL.</div>
          <div className="rounded-md bg-slate-50 p-4">3. Detecte campos, parâmetros e monte o layout.</div>
          <div className="rounded-md bg-slate-50 p-4">4. Gere preview e exporte para PDF.</div>
        </div>
      </Panel>
    </div>
  );
}
