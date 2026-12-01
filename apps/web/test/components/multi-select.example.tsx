import { useState } from "react";
import MultiSelect, { type Option } from "../../src/components/inputs/MultiSelect";

const options: Option[] = [
  { value: 1, label: "Alfa" },
  { value: 2, label: "Beta" },
  { value: 3, label: "Indisponível", disabled: true },
  { value: 4, label: "Gama" },
];
const catalog: Option[] = Array.from({ length: 240 }, (_, index) => ({
  value: 1001 + index,
  label: "Item sintético " + String(index + 1).padStart(3, "0"),
}));
const describe = (values: Array<string | number>) =>
  values.map(value => typeof value + ":" + value).join(",") || "vazia";

function LocalSelection() {
  const [value, setValue] = useState<Array<string | number>>([1]);
  const [disabled, setDisabled] = useState(false);
  const [empty, setEmpty] = useState(false);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setDisabled(current => !current)}>Alternar disponibilidade</button>
        <button type="button" onClick={() => setEmpty(current => !current)}>Alternar opções vazias</button>
      </div>
      <MultiSelect options={empty ? [] : options} value={value} onChange={setValue}
        ariaLabel="Seleção local sintética" disabled={disabled} />
      <output aria-label="Valores locais">{describe(value)}</output>
    </section>
  );
}

function RemoteSelection() {
  const [value, setValue] = useState<Array<string | number>>([9001]);
  const [items, setItems] = useState<Option[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [append, setAppend] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const [capped, setCapped] = useState(false);
  const [requests, setRequests] = useState(1);
  function start(nextAppend: boolean) {
    setAppend(nextAppend); setLoading(true); setError("");
    setRequests(current => current + 1);
  }
  function finish() {
    const query = search.trim().toLowerCase();
    const matches = catalog.filter(option => option.label.toLowerCase().includes(query) || String(option.value).includes(query));
    const limit = append ? items.length + 120 : 120;
    setItems(matches.slice(0, limit)); setHasMore(matches.length > limit);
    setLoading(false);
  }
  return (
    <section className="space-y-3">
      <p>Feche o menu para concluir ou falhar a consulta sintética. Nenhuma consulta usa a rede.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!loading} onClick={finish}>Concluir página sintética</button>
        <button type="button" disabled={!loading} onClick={() => { setLoading(false); setError("Falha sintética de opções"); }}>Falhar página sintética</button>
        <button type="button" onClick={() => setCapped(current => !current)}>Alternar limite de opções</button>
      </div>
      <MultiSelect options={items} value={value} onChange={setValue} ariaLabel="Seleção remota sintética"
        selectedLabels={{ "9001": "Item preservado" }} showValueInLabel portal virtualized
        remote={{
          search, loading, hasMore, error, capped,
          onSearch: next => { setSearch(next); setItems([]); setHasMore(true); start(false); },
          // O consumidor coordena as páginas e bloqueia chamadas concorrentes.
          onLoadMore: () => { if (!loading && !error && !capped && hasMore) start(true); },
          onRetry: () => start(append),
        }} />
      <output aria-label="Valores remotos">{describe(value)}</output>
      <output aria-label="Total selecionado">{value.length}</output>
      <output aria-label="Opções carregadas">{items.length}</output>
      <output aria-label="Consultas sintéticas">{requests}</output>
      <output aria-label="Busca remota">{search}</output>
    </section>
  );
}

function SingleSelection() {
  const [value, setValue] = useState<Array<string | number>>([]);
  return (
    <section className="space-y-3">
      <MultiSelect options={options} value={value} onChange={setValue} single portal searchable={false}
        ariaLabel="Seleção única sintética" showValueInLabel />
      <output aria-label="Valor único">{describe(value)}</output>
    </section>
  );
}

export function MultiSelectExample() {
  const [mode, setMode] = useState("local");
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-3" aria-label="Modos da demonstração">
        <button type="button" onClick={() => setMode("local")}>Modo local</button>
        <button type="button" onClick={() => setMode("remote")}>Modo remoto</button>
        <button type="button" onClick={() => setMode("single")}>Modo único</button>
      </div>
      {mode === "local" ? <LocalSelection /> : mode === "remote" ? <RemoteSelection /> : <SingleSelection />}
    </section>
  );
}
