import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import MultiSelect, { type Option } from "../../src/components/inputs/MultiSelect";

const catalog: Option[] = Array.from({ length: 240 }, (_, index) => ({
  value: 1001 + index,
  label: "Item sintético " + String(index + 1).padStart(3, "0"),
}));
const describe = (values: Array<string | number>) =>
  values.map(value => typeof value + ":" + value).join(",") || "vazia";

export function MultiSelectStateFixture() {
  const [disabled, setDisabled] = useState(false);
  const [portal, setPortal] = useState(false);
  const [remote, setRemote] = useState(false);
  const [single, setSingle] = useState(false);
  const [moveFocusOnChange, setMoveFocusOnChange] = useState(false);
  const nextAction = useRef<HTMLButtonElement>(null);
  const [value, setValue] = useState<Array<string | number>>([9001]);
  const [items, setItems] = useState(catalog.slice(0, 120));
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [changes, setChanges] = useState(0);
  const [requests, setRequests] = useState(0);
  const [searches, setSearches] = useState(0);
  const [openEvents, setOpenEvents] = useState<string[]>([]);
  const onOpenChange = useCallback((open: boolean) => {
    setOpenEvents(events => [...events, open ? "aberto" : "fechado"]);
  }, []);
  // Only external prop changes and synthetic I/O completion use this protocol.
  useEffect(() => {
    Object.assign(window, { multiSelectStateFixture: {
      setDisabled, setPortal, setRemote, setSingle, setMoveFocusOnChange,
      completeLoad: () => { setItems(catalog); setLoading(false); setError(""); },
      failLoad: () => { setLoading(false); setError("Falha sintética de opções"); },
    } });
    return () => { Reflect.deleteProperty(window, "multiSelectStateFixture"); };
  }, []);

  function request() {
    setRequests(current => current + 1); setLoading(true); setError("");
  }
  return <main>
    <MultiSelect options={items} value={value} disabled={disabled} portal={portal} single={single} virtualized
      ariaLabel="Seleção controlada sintética" selectedLabels={{ "9001": "Item preservado" }}
      onOpenChange={onOpenChange} onChange={next => {
        setValue(next); setChanges(current => current + 1);
        if (moveFocusOnChange) nextAction.current?.focus();
      }}
      remote={remote ? {
        search, loading, error, hasMore: items.length < catalog.length,
        onSearch: next => { setSearch(next); setSearches(current => current + 1); },
        onLoadMore: () => { if (!loading && !error) request(); },
        onRetry: () => { if (!loading) request(); },
      } : undefined} />
    <button type="button" ref={nextAction}>Próxima ação sintética</button>
    <output aria-label="Valores controlados">{describe(value)}</output>
    <output aria-label="Mudanças de seleção">{changes}</output>
    <output aria-label="Consultas controladas">{requests}</output>
    <output aria-label="Buscas controladas">{searches}</output>
    <output aria-label="Opções controladas">{items.length}</output>
    <output aria-label="Transições do menu">{openEvents.join(",")}</output>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing MultiSelect state fixture root");
createRoot(root).render(<MultiSelectStateFixture />);
