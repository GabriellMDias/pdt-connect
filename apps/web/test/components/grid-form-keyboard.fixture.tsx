import { useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { GridForm, type Column, type Id } from "../../src/components/crud/GridForm";

type Row = { id: number; description: string };
const records: Row[] = Array.from({ length: 23 }, (_, index) => ({
  id: index + 1, description: "Item " + String(index + 1).padStart(3, "0"),
}));
const idOf = (row: Row) => row.id;
const unsupported = async () => { throw new Error("Mutação fora do ensaio de teclado"); };

export function GridKeyboardFixture() {
  const [childClicks, setChildClicks] = useState(0);
  const [formTarget, setFormTarget] = useState<Id | undefined>();
  const fetchAll = useCallback(async () => [...records], []);
  const columns: Column<Row>[] = [
    { key: "description", header: "Descrição", sortable: true },
    { key: "controls", header: "Controles sintéticos", render: row => <>
      <button type="button" onClick={() => setChildClicks(count => count + 1)}>Detalhe sintético {row.id}</button>
      <input aria-label={"Nota sintética " + row.id} defaultValue="" />
    </> },
  ];
  return <main data-grid-keyboard-fixture>
    <output aria-label="Ações da célula">{childClicks}</output>
    <output aria-label="Última edição fechada">{formTarget ?? "nenhuma"}</output>
    <div className="h-[620px] min-h-0">
      <GridForm<Row> title="Grade de teclado sintética" idOf={idOf} columns={columns} fetchAll={fetchAll}
        createItem={unsupported} updateItem={unsupported} deleteItem={unsupported}
        canCreate={false} canDelete={false}
        renderForm={({ initial, onCancel }) => <div>
          <p>Registro em edição: {initial?.id}</p>
          <button type="button" onClick={() => { setFormTarget(initial?.id); onCancel(); }}>Fechar edição sintética</button>
        </div>} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing keyboard fixture root");
createRoot(root).render(<GridKeyboardFixture />);
