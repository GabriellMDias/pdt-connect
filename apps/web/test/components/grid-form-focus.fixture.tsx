import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { GridForm, type GridFormProps } from "../../src/components/crud/GridForm";

type Row = { id: number; description: string };
type FormArgs = Parameters<GridFormProps<Row, Row, Row>["renderForm"]>[0];
type Policy = "region" | "field" | "outside";
type Pending = { resolve: () => void; reject: (error: Error) => void };
const records: Row[] = [{ id: 1, description: "Registro sintético" }];
const columns = [{ key: "description", header: "Descrição" }];
const idOf = (row: Row) => row.id;

function FocusForm({ initial, onCancel, onSubmit, submitting, maySubmit, policy, outside, focusOutsideOnCancel }: FormArgs & {
  policy: Policy; outside: RefObject<HTMLInputElement | null>; focusOutsideOnCancel: boolean;
}) {
  useLayoutEffect(() => { if (policy === "outside") outside.current?.focus(); }, [policy, outside]);
  return <form onSubmit={event => { event.preventDefault(); void onSubmit({ id: initial?.id ?? 2, description: "Sintético" }, initial?.id); }}>
    <label>Descrição de foco<input aria-label="Descrição de foco" defaultValue={initial?.description ?? ""} autoFocus={policy === "field"} disabled={submitting || !maySubmit} /></label>
    <button type="submit" disabled={submitting || !maySubmit}>Salvar foco sintético</button>
    <button type="button" disabled={submitting} onClick={() => {
      if (focusOutsideOnCancel) outside.current?.focus();
      onCancel();
    }}>Cancelar foco sintético</button>
  </form>;
}

export function GridFocusFixture() {
  const [policy, setPolicy] = useState<Policy>("region");
  const [direct, setDirect] = useState(false);
  const [focusOutsideOnCancel, setFocusOutsideOnCancel] = useState(false);
  const [mutations, setMutations] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [phase, setPhase] = useState("ocioso");
  const [regionFocuses, setRegionFocuses] = useState(0);
  const outside = useRef<HTMLInputElement>(null);
  const pendingWrite = useRef<Pending | null>(null);
  const pendingReload = useRef<Pending | null>(null);
  const reloadAfterWrite = useRef(false);
  const fetchAll = useCallback(async () => {
    if (reloadAfterWrite.current) {
      reloadAfterWrite.current = false; setPhase("recarregando");
      await new Promise<void>((resolve, reject) => { pendingReload.current = { resolve, reject }; });
    }
    setPhase("ocioso");
    return [...records];
  }, []);
  const mutate = useCallback(async () => {
    setAttempts(count => count + 1); setPhase("gravando");
    await new Promise<void>((resolve, reject) => { pendingWrite.current = { resolve, reject }; });
    setMutations(count => count + 1); reloadAfterWrite.current = true;
  }, []);
  // This protocol completes synthetic I/O only; focus and navigation use real controls.
  useEffect(() => {
    Object.assign(window, { gridFocusFixture: {
      completeWrite: () => { const pending = pendingWrite.current; pendingWrite.current = null; pending?.resolve(); },
      failWrite: () => {
        const pending = pendingWrite.current; pendingWrite.current = null; setPhase("ocioso");
        pending?.reject(new Error("Gravação de foco recusada"));
      },
      completeReload: () => { const pending = pendingReload.current; pendingReload.current = null; pending?.resolve(); },
    } });
    return () => { Reflect.deleteProperty(window, "gridFocusFixture"); };
  }, []);
  return <main data-grid-focus-fixture onFocusCapture={event => {
    if (event.target.tagName === "SECTION" && event.target.hasAttribute("aria-labelledby")) setRegionFocuses(count => count + 1);
  }}>
    <label>Foco do consumidor<select aria-label="Foco do consumidor" value={policy} onChange={event => setPolicy(event.target.value as Policy)}>
      <option value="region">Sem foco próprio</option><option value="field">Campo com autofocus</option><option value="outside">Controle externo</option>
    </select></label>
    <label>Controle externo<input ref={outside} aria-label="Controle externo" /></label>
    <label><input type="checkbox" checked={focusOutsideOnCancel} onChange={event => setFocusOutsideOnCancel(event.target.checked)} />Foco externo ao cancelar</label>
    <button type="button" onClick={() => setDirect(true)}>Montar formulário inicial</button>
    <output aria-label="Mutações da fixture">{mutations}</output>
    <output aria-label="Tentativas da fixture">{attempts}</output>
    <output aria-label="Fase da fixture">{phase}</output>
    <output aria-label="Focos na região">{regionFocuses}</output>
    <div className="h-[620px] min-h-0">
      <GridForm<Row, Row, Row> key={direct ? "direct" : "grid"} title="Foco sintético" initialMode={direct ? "form" : "grid"}
        idOf={idOf} columns={columns} fetchAll={fetchAll} createItem={mutate} updateItem={mutate} deleteItem={mutate}
        renderForm={args => <FocusForm {...args} policy={policy} outside={outside} focusOutsideOnCancel={focusOutsideOnCancel} />} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing form focus fixture root");
createRoot(root).render(<GridFocusFixture />);
