import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GridForm, type Column, type Id } from "../../src/components/crud/GridForm";

type Row = { id: number; description: string };
type Pending = { resolve: () => void; reject: (error: Error) => void };
const columns: Column<Row>[] = [{ key: "description", header: "Descrição" }];
const idOf = (row: Row) => row.id;
const unsupported = async () => { throw new Error("Operação fora do ensaio de exclusão"); };

export function GridDeleteFixture() {
  const records = useRef<Row[]>([{ id: 11, description: "Primeiro sintético" }, { id: 22, description: "Segundo sintético" }]);
  const pendingDelete = useRef<Pending | null>(null);
  const pendingReload = useRef<Pending | null>(null);
  const reloadAfterDelete = useRef(false);
  const [allowed, setAllowed] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [commits, setCommits] = useState(0);
  const [reads, setReads] = useState(0);
  const [target, setTarget] = useState<Id | null>(null);
  const [phase, setPhase] = useState("ocioso");

  const fetchAll = useCallback(async () => {
    setReads(value => value + 1);
    if (reloadAfterDelete.current) {
      reloadAfterDelete.current = false;
      setPhase("recarregando");
      await new Promise<void>((resolve, reject) => { pendingReload.current = { resolve, reject }; });
    }
    setPhase("ocioso");
    return [...records.current];
  }, []);
  const deleteItem = useCallback(async (id: Id) => {
    setAttempts(value => value + 1); setTarget(id); setPhase("excluindo");
    await new Promise<void>((resolve, reject) => { pendingDelete.current = { resolve, reject }; });
    records.current = records.current.filter(row => row.id !== id);
    reloadAfterDelete.current = true;
    setCommits(value => value + 1);
  }, []);

  // The runner completes synthetic I/O and changes a permission prop here; UI actions remain real clicks/keys.
  useEffect(() => {
    Object.assign(window, { gridDeleteFixture: {
    completeDelete: () => { const pending = pendingDelete.current; pendingDelete.current = null; pending?.resolve(); },
    failDelete: () => {
      const pending = pendingDelete.current; pendingDelete.current = null; setPhase("ocioso");
      pending?.reject(new Error("Exclusão sintética recusada"));
    },
    completeReload: () => { const pending = pendingReload.current; pendingReload.current = null; pending?.resolve(); },
    setAllowed,
    } });
    return () => { Reflect.deleteProperty(window, "gridDeleteFixture"); };
  }, []);

  return <main>
    <output aria-label="Tentativas de exclusão">{attempts}</output>
    <output aria-label="Exclusões concluídas">{commits}</output>
    <output aria-label="Consultas do cadastro">{reads}</output>
    <output aria-label="Chave excluída">{target ?? "nenhuma"}</output>
    <output aria-label="Fase da operação">{phase}</output>
    <div className="h-[620px] min-h-0">
      <GridForm<Row> title="Exclusão sintética" idOf={idOf} columns={columns} fetchAll={fetchAll}
        deleteItem={deleteItem} createItem={unsupported} updateItem={unsupported}
        canCreate={false} canEdit={false} canDelete={row => allowed && row?.id !== 22} renderForm={() => null} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing deletion fixture root");
createRoot(root).render(<GridDeleteFixture />);
