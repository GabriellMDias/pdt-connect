import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { GridForm, type GridFormProps } from "../../src/components/crud/GridForm";

type Row = { id: number; description: string };
type FormArgs = Parameters<GridFormProps<Row, Row, Row>["renderForm"]>[0];
type Policy = "region" | "field" | "outside";
const records: Row[] = [{ id: 1, description: "Registro sintético" }];
const columns = [{ key: "description", header: "Descrição" }];
const idOf = (row: Row) => row.id;

function FocusForm({ initial, onCancel, onSubmit, policy, outside }: FormArgs & {
  policy: Policy; outside: RefObject<HTMLInputElement | null>;
}) {
  useLayoutEffect(() => { if (policy === "outside") outside.current?.focus(); }, [policy, outside]);
  return <form onSubmit={event => { event.preventDefault(); void onSubmit({ id: initial?.id ?? 2, description: "Sintético" }, initial?.id); }}>
    <label>Descrição de foco<input aria-label="Descrição de foco" defaultValue={initial?.description ?? ""} autoFocus={policy === "field"} /></label>
    <button type="submit">Salvar foco sintético</button>
    <button type="button" onClick={onCancel}>Cancelar foco sintético</button>
  </form>;
}

export function GridFocusFixture() {
  const [policy, setPolicy] = useState<Policy>("region");
  const [direct, setDirect] = useState(false);
  const [mutations, setMutations] = useState(0);
  const [regionFocuses, setRegionFocuses] = useState(0);
  const outside = useRef<HTMLInputElement>(null);
  const fetchAll = useCallback(async () => [...records], []);
  const mutate = useCallback(async () => { setMutations(count => count + 1); }, []);
  return <main data-grid-focus-fixture onFocusCapture={event => {
    if (event.target.tagName === "SECTION" && event.target.hasAttribute("aria-labelledby")) setRegionFocuses(count => count + 1);
  }}>
    <label>Foco do consumidor<select aria-label="Foco do consumidor" value={policy} onChange={event => setPolicy(event.target.value as Policy)}>
      <option value="region">Sem foco próprio</option><option value="field">Campo com autofocus</option><option value="outside">Controle externo</option>
    </select></label>
    <label>Controle externo<input ref={outside} aria-label="Controle externo" /></label>
    <button type="button" onClick={() => setDirect(true)}>Montar formulário inicial</button>
    <output aria-label="Mutações da fixture">{mutations}</output>
    <output aria-label="Focos na região">{regionFocuses}</output>
    <div className="h-[620px] min-h-0">
      <GridForm<Row, Row, Row> key={direct ? "direct" : "grid"} title="Foco sintético" initialMode={direct ? "form" : "grid"}
        idOf={idOf} columns={columns} fetchAll={fetchAll} createItem={mutate} updateItem={mutate} deleteItem={mutate}
        renderForm={args => <FocusForm {...args} policy={policy} outside={outside} />} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing form focus fixture root");
createRoot(root).render(<GridFocusFixture />);
