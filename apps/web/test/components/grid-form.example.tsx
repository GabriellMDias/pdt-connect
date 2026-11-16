import { useCallback, useRef, useState } from "react";
import { GridForm, type GridFormProps, type Id } from "../../src/components/crud/GridForm";
import DefaultButton from "../../src/components/inputs/DefaultButton";
import DefaultInput from "../../src/components/inputs/DefaultInput";

type Record = { id: number; description: string; locked: boolean };
type Payload = Pick<Record, "description">;
type FormArgs = Parameters<GridFormProps<Record, Payload, Payload>["renderForm"]>[0];
type Pending = { resolve: () => void; reject: () => void };
const columns: GridFormProps<Record, Payload, Payload>["columns"] = [
  { key: "description", header: "Descrição do cadastro", sortable: true },
];
const idOf = (row: Record) => row.id;

function RecordForm({ initial, onCancel, onSubmit, submitting, maySubmit }: FormArgs) {
  const [description, setDescription] = useState(initial?.description ?? "");
  return (
    <form onSubmit={event => {
      event.preventDefault();
      void onSubmit({ description }, initial?.id);
    }} className="space-y-3">
      <DefaultInput label="Descrição do cadastro sintético" aria-label="Descrição do cadastro sintético"
        value={description} onChange={event => setDescription(event.target.value)}
        required disabled={submitting || !maySubmit} />
      <DefaultButton type="submit" disabled={submitting || !maySubmit}>Salvar cadastro sintético</DefaultButton>
      <DefaultButton type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Cancelar cadastro</DefaultButton>
    </form>
  );
}

export function GridFormExample() {
  const records = useRef<Record[]>([
    { id: 1, description: "Beta sintético", locked: false },
    { id: 2, description: "Alfa sintético", locked: false },
    { id: 3, description: "Protegido sintético", locked: true },
  ]);
  const nextId = useRef(4);
  const firstRead = useRef(true);
  const pendingRead = useRef<Pending | null>(null);
  const pendingWrite = useRef<Pending | null>(null);
  const rejectDelete = useRef(false);
  const [reading, setReading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [commits, setCommits] = useState(0);
  const [deleteFailure, setDeleteFailure] = useState(false);

  // Only this demonstration owns the in-memory data and completion controls.
  // Stable callbacks prevent a render from restarting GridForm's debounced load.
  const fetchAll = useCallback(async ({ search }: { search?: string }) => {
    setSearch(search ?? "");
    if (firstRead.current) {
      firstRead.current = false;
      await new Promise<void>((resolve, reject) => {
        pendingRead.current = { resolve, reject: () => reject(new Error("Consulta sintética recusada")) };
        setReading(true);
      });
    }
    // GridForm also filters these rows locally; callbacks may apply domain filters.
    return [...records.current];
  }, []);
  const awaitWrite = useCallback(async () => {
    setAttempts(count => count + 1);
    await new Promise<void>((resolve, reject) => {
      pendingWrite.current = { resolve, reject: () => reject(new Error("Gravação sintética recusada")) };
      setWriting(true);
    });
  }, []);
  const createItem = useCallback(async ({ description }: Payload) => {
    await awaitWrite();
    records.current = [...records.current, { id: nextId.current++, description, locked: false }];
    setCommits(count => count + 1);
  }, [awaitWrite]);
  const updateItem = useCallback(async (id: Id, { description }: Payload) => {
    await awaitWrite();
    records.current = records.current.map(row => row.id === id ? { ...row, description } : row);
    setCommits(count => count + 1);
  }, [awaitWrite]);
  const deleteItem = useCallback(async (id: Id) => {
    setAttempts(count => count + 1);
    if (rejectDelete.current) {
      rejectDelete.current = false;
      setDeleteFailure(false);
      throw new Error("Exclusão sintética recusada");
    }
    records.current = records.current.filter(row => row.id !== id);
    setCommits(count => count + 1);
  }, []);
  const finishRead = (failed: boolean) => {
    const pending = pendingRead.current;
    pendingRead.current = null;
    setReading(false);
    if (failed) pending?.reject(); else pending?.resolve();
  };
  const finishWrite = (failed: boolean) => {
    const pending = pendingWrite.current;
    pendingWrite.current = null;
    setWriting(false);
    if (failed) pending?.reject(); else pending?.resolve();
  };

  return (
    <section className="space-y-3">
      <fieldset className="flex flex-wrap gap-3 rounded border p-3">
        <legend>Controles da demonstração</legend>
        <p className="w-full">Libere a primeira consulta e cada gravação de formulário. A exclusão usa a confirmação do componente.</p>
        <button type="button" disabled={!reading} onClick={() => finishRead(false)}>Concluir consulta sintética</button>
        <button type="button" disabled={!reading} onClick={() => finishRead(true)}>Falhar consulta sintética</button>
        <button type="button" disabled={!writing} onClick={() => finishWrite(false)}>Concluir gravação sintética</button>
        <button type="button" disabled={!writing} onClick={() => finishWrite(true)}>Falhar gravação sintética</button>
        <button type="button" onClick={() => { rejectDelete.current = true; setDeleteFailure(true); }}>Recusar próxima exclusão</button>
        <label><input type="checkbox" checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />Somente leitura sintética</label>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <output aria-label="Consulta solicitada">{search || "Sem filtro"}</output>
        <output aria-label="Tentativas do cadastro">{attempts}</output>
        <output aria-label="Efeitos do cadastro">{commits}</output>
        <output aria-label="Próxima exclusão">{deleteFailure ? "Recusada" : "Permitida"}</output>
      </div>
      <div className="h-[620px] min-h-0">
        <GridForm<Record, Payload, Payload> title="Cadastro sintético" idOf={idOf} columns={columns}
          fetchAll={fetchAll} createItem={createItem} updateItem={updateItem} deleteItem={deleteItem}
          canCreate={!readOnly} canEdit={row => !readOnly && !row?.locked} canDelete={row => !readOnly && !row?.locked}
          renderForm={args => <RecordForm key={args.initial?.id ?? "new"} {...args} />} />
      </div>
    </section>
  );
}
