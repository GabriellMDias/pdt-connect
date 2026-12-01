import { useState } from "react";
import SimpleTable, {
  type Column,
} from "../../src/components/table/SimpleTable";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [
  { key: "name", field: "name", header: "Nome sintético", sortable: true },
];
const rows: Row[] = [
  { id: 1, name: "Beta" },
  { id: 2, name: "Alfa" },
];
type State = "empty" | "loading" | "failure" | "ready";

export function TableExample() {
  const [state, setState] = useState<State>("empty");
  const [selected, setSelected] = useState("");
  return (
    <section>
      <div className="flex gap-2">
        <button type="button" onClick={() => setState("loading")}>
          Carregar tabela
        </button>
        <button type="button" onClick={() => setState("failure")}>
          Simular falha
        </button>
        <button type="button" onClick={() => setState("ready")}>
          Mostrar linhas
        </button>
        <button type="button" onClick={() => setState("empty")}>
          Limpar linhas
        </button>
      </div>
      {/* A busca e o erro são do consumidor; SimpleTable não consulta a API. */}
      <SimpleTable
        columns={columns}
        data={state === "ready" ? rows : []}
        loading={state === "loading"}
        emptyMessage={
          state === "failure" ? (
            <span role="alert">Consulta sintética indisponível</span>
          ) : (
            "Nenhuma linha sintética"
          )
        }
        getRowKey={(row) => row.id}
        onRowClick={(row) => setSelected(row.name)}
        exportOptions={{ enabled: true, excel: false, filename: "tabela-sintetica" }}
      />
      <output aria-label="Linha escolhida">{selected}</output>
    </section>
  );
}
