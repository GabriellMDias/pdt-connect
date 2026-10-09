import { useEffect, useMemo, useState } from "react";
import Layout from "../../../components/Layout";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import { useAuth } from "../../../hooks/useAuth";

type OkrRow = { mercadologicoId: number; mercadologico: string; faturamento: number; lucro: number; margemSobreVenda: number; weeklyTarget: number | null; monthlyTarget: number | null; target: number | null; targetPeriod: "WEEKLY" | "MONTHLY"; status: "ATINGIDA" | "ATENCAO" | "ABAIXO" | "SEM_META" };
type Buyer = { id: number; nome: string };
type Market = { id: number; descricao: string };
type Target = { mercadologico1: number; periodType: "WEEKLY" | "MONTHLY"; marginOnSale: number };
type StockRow = { skuCount: number; stockValue: number };
type CoverageRow = StockRow & { band: "ATE_30" | "DE_31_A_60" | "DE_61_A_90" | "MAIS_90"; label: string };
type CoverageDetail = { storeId?: number; loja?: string; mercadologicoId?: number; mercadologico?: string; productId?: number; descricao?: string; estoque?: number; skuCount?: number; stockValue: number; curvaAbc?: "A" | "B" | "C" | null };
type DetailSortKey = "name" | "curvaAbc" | "skuCount" | "estoque" | "stockValue";
type SortDirection = "asc" | "desc";

const money = (value: number) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number | null) => value == null ? "-" : `${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
const statusView: Record<OkrRow["status"], [string, string]> = { ATINGIDA: ["Atingida", "bg-emerald-500"], ATENCAO: ["Em atenção", "bg-amber-400"], ABAIXO: ["Abaixo da meta", "bg-red-500"], SEM_META: ["Sem meta", "bg-neutral-400"] };

const normalizeSearch = (value: string | number | null | undefined) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function OkrCompradoresPage() {
  const { token, permissions, userId } = useAuth();
  const [stores, setStores] = useState<string[]>([]);
  const [buyerId, setBuyerId] = useState("");
  const [periodType, setPeriodType] = useState<"WEEKLY" | "MONTHLY">("WEEKLY");
  const [consulted, setConsulted] = useState<{ stores: string[]; buyerId: string; end: string } | null>(null);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [inlineTarget, setInlineTarget] = useState<{ mercadologicoId: number; mercadologico: string; value: string } | null>(null);
  const [targetSaving, setTargetSaving] = useState(false);
  const [dates, setDates] = useState({ start: "", end: "" });
  const [rows, setRows] = useState<OkrRow[]>([]);
  const [rupture, setRupture] = useState<StockRow[]>([]);
  const [coverage, setCoverage] = useState<CoverageRow[]>([]);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [coverageBand, setCoverageBand] = useState<CoverageRow["band"] | null>(null);
  const [coverageLevel, setCoverageLevel] = useState<"stores" | "mercadologicos" | "products">("stores");
  const [stockLevel, setStockLevel] = useState<"stores" | "mercadologicos" | "products">("stores");
  const [coverageStore, setCoverageStore] = useState<number | undefined>();
  const [stockStore, setStockStore] = useState<number | undefined>();
  const [targetReference, setTargetReference] = useState("");
  const [coverageTitle, setCoverageTitle] = useState("");
  const [coverageDetails, setCoverageDetails] = useState<CoverageDetail[]>([]);
  const [stockModal, setStockModal] = useState<{ type: "ruptura" | "sem-venda"; days: number; title: string } | null>(null);
  const [stockDetails, setStockDetails] = useState<CoverageDetail[]>([]);
  const [stockDetailTitle, setStockDetailTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const headers = useMemo((): Record<string, string> => token ? { Authorization: `Bearer ${token}` } : {}, [token]);
  const query = (values: Record<string, string>, detail = false) => { const filters = detail && consulted ? consulted : { stores, buyerId }; const params = new URLSearchParams(values); filters.stores.forEach((store) => params.append("storeId", store)); if (filters.buyerId) params.set("buyerId", filters.buyerId); return params; };
  const canEditTargets = [2, 3].includes(Number(userId)) && permissions.some((permission) => typeof permission === "string" ? permission === "okr-compradores:editar-metas" : permission.code === "okr-compradores:editar-metas");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/okr-compradores/compradores", { headers, signal: controller.signal })
      .then((response) => response.ok ? response.json() : [])
      .then((data: Buyer[]) => setBuyers(data))
      .catch(() => setBuyers([]));
    return () => controller.abort();
  }, [headers]);

  async function openTargetModal() {
    const referenceDate = dates.end || new Date().toISOString().slice(0, 10);
    const [marketsResponse, targetsResponse] = await Promise.all([
      fetch("/api/okr-compradores/mercadologicos", { headers }),
      fetch(`/api/okr-compradores/metas?referenceDate=${referenceDate}`, { headers }),
    ]);
    if (!marketsResponse.ok || !targetsResponse.ok) { setError("Não foi possível carregar as metas."); return; }
    setTargetReference(referenceDate); setMarkets(await marketsResponse.json()); setTargets((await targetsResponse.json()).map((target: Target) => ({ mercadologico1: target.mercadologico1, periodType: target.periodType, marginOnSale: Number(target.marginOnSale) }))); setTargetModalOpen(true);
  }

  function targetValue(mercadologico1: number, periodType: Target["periodType"]) { return targets.find((target) => target.mercadologico1 === mercadologico1 && target.periodType === periodType)?.marginOnSale ?? ""; }
  function setTargetValue(mercadologico1: number, periodType: Target["periodType"], value: string) { const marginOnSale = value === "" ? Number.NaN : Number(value); setTargets((current) => [...current.filter((target) => target.mercadologico1 !== mercadologico1 || target.periodType !== periodType), ...(Number.isFinite(marginOnSale) ? [{ mercadologico1, periodType, marginOnSale }] : [])]); }
  async function saveTargets() { const referenceDate = targetReference; setTargetSaving(true); try { await Promise.all(targets.map((target) => fetch("/api/okr-compradores/metas", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ ...target, referenceDate }) }).then((response) => { if (!response.ok) throw new Error("Falha ao salvar meta."); }))); setTargetModalOpen(false); if (dates.start && dates.end && stores.length) await consultar(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar as metas."); } finally { setTargetSaving(false); } }

  async function saveInlineTarget() {
    if (!inlineTarget) return;
    const marginOnSale = Number(inlineTarget.value);
    if (!dates.end) { setError("Informe a data final para salvar a meta."); return; }
    if (!Number.isFinite(marginOnSale) || marginOnSale < 0 || marginOnSale > 100) { setError("Informe uma meta entre 0 e 100%."); return; }
    setTargetSaving(true); setError("");
    try {
      const response = await fetch("/api/okr-compradores/metas", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ mercadologico1: inlineTarget.mercadologicoId, periodType, referenceDate: dates.end, marginOnSale }) });
      if (!response.ok) throw new Error("Falha ao salvar meta.");
      setInlineTarget(null);
      if (dates.start && dates.end && stores.length) await consultar();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar a meta."); }
    finally { setTargetSaving(false); }
  }

  async function consultar() {
    if (!stores.length || !dates.start || !dates.end) { setError("Selecione ao menos uma loja e informe o período."); return; }
    setLoading(true); setError(""); setCoverageDetails([]); setCoverageBand(null);
    try {
      const [summary, ruptureResponse, coverageResponse] = await Promise.all([
        fetch(`/api/okr-compradores/resumo?${query({ initialDate: dates.start, finalDate: dates.end, periodType })}`, { headers }),
        fetch(`/api/okr-compradores/estoque?${query({ type: "ruptura", referenceDate: dates.end, days: "30" })}`, { headers }),
        fetch(`/api/okr-compradores/estoque/cobertura?${query({ referenceDate: dates.end })}`, { headers }),
      ]);
      if (!ruptureResponse.ok || !coverageResponse.ok) throw new Error("Consulta de estoque indisponivel. Confira a conexao com o VR.");
      if (!summary.ok) throw new Error("Não foi possível consultar os resultados do OKR.");
      const [summaryData, ruptureData, coverageData] = await Promise.all([summary.json(), ruptureResponse.json(), coverageResponse.json()]);
      setRows(summaryData); setRupture(ruptureData); setCoverage(coverageData);
      setConsulted({ stores: [...stores], buyerId, end: dates.end });
    } catch (reason) { setRows([]); setRupture([]); setCoverage([]); setConsulted(null); setError(reason instanceof Error ? reason.message : "Falha ao consultar o OKR."); }
    finally { setLoading(false); }
  }

  async function openCoverage(band: CoverageRow["band"], level: "stores" | "mercadologicos" | "products", title: string, storeId?: number, mercadologicoId?: number) {
    if (!consulted) return;
    setError("");
    const params = query({ referenceDate: consulted.end, band, level }, true);
    if (storeId != null) params.set("drillStoreId", String(storeId));
    if (mercadologicoId != null) params.set("mercadologicoId", String(mercadologicoId));
    const response = await fetch(`/api/okr-compradores/estoque/cobertura/detalhe?${params}`, { headers });
    if (!response.ok) { setError("Não foi possível abrir o detalhamento de estoque."); return; }
    if (storeId != null) setCoverageStore(storeId); setCoverageLevel(level); setCoverageBand(band); setCoverageTitle(title); setCoverageDetails(await response.json()); setCoverageOpen(true);
  }

  async function openStockDetail(type: "ruptura" | "sem-venda", days: number, level: "stores" | "mercadologicos" | "products", title: string, storeId?: number, mercadologicoId?: number) {
    if (!consulted) return;
    setError("");
    const params = query({ type, days: String(days), referenceDate: consulted.end, level }, true);
    if (storeId != null) params.set("drillStoreId", String(storeId));
    if (mercadologicoId != null) params.set("mercadologicoId", String(mercadologicoId));
    const response = await fetch(`/api/okr-compradores/estoque/detalhe?${params}`, { headers });
    if (!response.ok) { setError("Não foi possível abrir o detalhamento de estoque."); return; }
    if (storeId != null) setStockStore(storeId); setStockLevel(level); setStockModal({ type, days, title: type === "ruptura" ? "Ruptura" : "Produtos sem venda" }); setStockDetailTitle(title); setStockDetails(await response.json());
  }

  const metrics = useMemo(() => {
    const revenue = rows.reduce((total, row) => total + Number(row.faturamento || 0), 0);
    const profit = rows.reduce((total, row) => total + Number(row.lucro || 0), 0);
    return { revenue, margin: revenue ? (profit / revenue) * 100 : 0, ruptureSkus: rupture.reduce((total, row) => total + Number(row.skuCount || 0), 0), stockValue: coverage.reduce((total, row) => total + Number(row.stockValue || 0), 0) };
  }, [rows, rupture, coverage]);
  const ranked = useMemo(() => [...rows].sort((a, b) => Number(b.faturamento) - Number(a.faturamento)).slice(0, 5), [rows]);

  return <Layout title="OKR de Compras"><div className="flex h-full min-h-0 flex-col gap-3 overflow-auto pb-4">
    <section className="border border-neutral-300 bg-neutral-50/95 p-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(180px,1fr)_minmax(160px,.8fr)_minmax(260px,1fr)_auto]"><div><label className="mb-1 block text-xs font-medium">Lojas</label><StoreMultiSelect permissionCode="okr-compradores:consultar" value={stores} onChange={(ids) => setStores(ids.map(String))} placeholder="Selecione as lojas..." onlyActive /></div><div><label className="mb-1 block text-xs font-medium">Comprador</label><select value={buyerId} onChange={(event) => setBuyerId(event.target.value)} className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-600 dark:bg-pilar-default-bg-dark"><option value="">Todos os compradores</option>{buyers.map((buyer) => <option key={buyer.id} value={buyer.id}>{String(buyer.id).padStart(6, "0")} - {buyer.nome}</option>)}</select></div><DateRange start={dates.start} end={dates.end} onChange={({ start, end }) => setDates({ start, end })} autoOrder /><div className="flex flex-wrap items-end gap-2"><div><label htmlFor="okr-period-type" className="mb-1 block text-xs font-medium">Meta</label><select id="okr-period-type" value={periodType} onChange={(event) => setPeriodType(event.target.value as "WEEKLY" | "MONTHLY")} className="border border-neutral-300 bg-white px-2 py-2 text-sm dark:border-neutral-600 dark:bg-pilar-default-bg-dark"><option value="WEEKLY">Semanal</option><option value="MONTHLY">Mensal</option></select></div>{canEditTargets && <button className="border border-neutral-300 px-3 py-2 text-sm font-medium hover:border-pilar-green hover:text-pilar-green dark:border-neutral-600" onClick={openTargetModal}>Editar metas</button>}<DefaultButton className="flex-1" onClick={consultar} disabled={loading}>{loading ? "Consultando..." : "Consultar"}</DefaultButton></div></div>{error && <p className="mt-2 text-sm text-red-600">{error}</p>}</section>

    <section><h2 className="mb-2 text-sm font-semibold">Aumentar relevância e rentabilidade dos mercadológicos</h2><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Faturamento" value={money(metrics.revenue)} detail="Total no período" /><Metric label="Margem" value={percent(metrics.margin)} detail="Margem sobre venda" /><Metric label="Ruptura" value={`${metrics.ruptureSkus} SKUs`} detail="Produtos ativos sem estoque · clique para analisar" onClick={consulted ? () => openStockDetail("ruptura", 30, "stores", "Ruptura - Lojas") : undefined} /><Metric label="Estoque" value={money(metrics.stockValue)} detail="Valor em estoque · clique para analisar" onClick={consulted ? () => setCoverageOpen(true) : undefined} /></div><button disabled={!consulted || loading} className="mt-2 text-sm font-medium text-pilar-green hover:underline disabled:opacity-50" onClick={() => openStockDetail("sem-venda", 30, "stores", "Produtos sem venda - Lojas")}>Produtos sem venda</button></section>

    {coverageOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Análise de cobertura de estoque"><section className="flex max-h-[90vh] w-full max-w-6xl flex-col border border-neutral-300 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700"><div><h2 className="text-base font-semibold">Análise de cobertura de estoque</h2><p className="mt-1 text-xs text-neutral-500">Prazo para escoar o estoque pela média diária do DDV.</p></div><button className="border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:border-pilar-green hover:text-pilar-green dark:border-neutral-600" onClick={() => { setCoverageOpen(false); setCoverageDetails([]); }}>Fechar</button></div><div className="overflow-auto p-4">{error && <p role="alert" className="mb-2 text-sm text-red-500">{error}</p>}{coverageBand && coverageLevel !== "stores" && <button className="mb-3 text-sm font-medium text-pilar-green" onClick={() => openCoverage(coverageBand, coverageLevel === "products" ? "mercadologicos" : "stores", coverageTitle.split(" - ")[0], coverageLevel === "products" ? coverageStore : undefined)}>Voltar</button>}<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{coverage.map((item) => <button key={item.band} onClick={() => openCoverage(item.band, "stores", `${item.label} - Lojas`)} className={`border p-3 text-left hover:border-pilar-green ${coverageBand === item.band ? "border-pilar-green" : "border-neutral-200 dark:border-neutral-700"}`}><span className="block text-xs text-neutral-500">{item.label}</span><strong className="mt-1 block text-base">{money(item.stockValue)}</strong><span className="mt-1 block text-xs text-neutral-500">{item.skuCount} SKUs</span></button>)}</div>{coverageBand && coverageDetails.length === 0 && <p className="py-8 text-center text-sm text-neutral-500">Nenhum item encontrado.</p>}{coverageDetails.length > 0 && <CoverageTable rows={coverageDetails} title={coverageTitle} onStore={(store) => coverageBand && openCoverage(coverageBand, "mercadologicos", `${coverageTitle.replace(" - Lojas", "")} - ${store.loja}`, store.storeId)} onMercadologico={(merc) => coverageBand && openCoverage(coverageBand, "products", `${coverageTitle.split(" - ")[0]} - ${merc.mercadologico}`, coverageStore, merc.mercadologicoId)} />}</div></section></div>}

    {stockModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label={stockModal.title}><section className="flex max-h-[90vh] w-full max-w-5xl flex-col border border-neutral-300 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700"><div><h2 className="text-base font-semibold">{stockModal.title}</h2>{stockModal.type === "sem-venda" && <div className="mt-2 flex items-center gap-2 text-xs"><span>Sem venda há</span><input type="number" min="1" max="3650" value={stockModal.days} onChange={(event) => setStockModal({ ...stockModal, days: Math.max(1, Number(event.target.value) || 1) })} className="w-16 border border-neutral-300 bg-transparent px-2 py-1 dark:border-neutral-600" /><span>dias</span><button className="font-medium text-pilar-green" onClick={() => openStockDetail("sem-venda", stockModal.days, "stores", "Produtos sem venda - Lojas")}>Atualizar</button></div>}</div><button className="border border-neutral-300 px-3 py-1.5 text-sm font-medium dark:border-neutral-600" onClick={() => { setStockModal(null); setStockDetails([]); }}>Fechar</button></div><div className="overflow-auto p-4">{error && <p role="alert" className="mb-2 text-sm text-red-500">{error}</p>}{stockLevel !== "stores" && <button className="mb-3 text-sm font-medium text-pilar-green" onClick={() => openStockDetail(stockModal.type, stockModal.days, stockLevel === "products" ? "mercadologicos" : "stores", stockModal.title, stockLevel === "products" ? stockStore : undefined)}>Voltar</button>}{stockDetails.length > 0 ? <CoverageTable rows={stockDetails} title={stockDetailTitle} onStore={(store) => openStockDetail(stockModal.type, stockModal.days, "mercadologicos", `${stockDetailTitle.replace(" - Lojas", "")} - ${store.loja}`, store.storeId)} onMercadologico={(merc) => openStockDetail(stockModal.type, stockModal.days, "products", `${stockDetailTitle.split(" - ")[0]} - ${merc.mercadologico}`, stockStore, merc.mercadologicoId)} /> : <p className="py-8 text-center text-sm text-neutral-500">Nenhum item encontrado.</p>}</div></section></div>}

    {inlineTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Editar meta"><section className="w-full max-w-sm border border-neutral-300 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="border-b border-neutral-200 px-4 py-3 dark:border-neutral-700"><h2 className="text-base font-semibold">{inlineTarget.mercadologico}</h2><p className="mt-1 text-xs text-neutral-500">{periodType === "WEEKLY" ? "Meta semanal" : "Meta mensal"}</p></div><div className="p-4"><label className="mb-1 block text-xs font-medium" htmlFor="okr-inline-target">Meta de margem (%)</label><input id="okr-inline-target" autoFocus type="number" min="0" max="100" step="0.01" value={inlineTarget.value} onChange={(event) => setInlineTarget({ ...inlineTarget, value: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") void saveInlineTarget(); }} className="w-full border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-600" /></div><div className="flex justify-end gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-700"><button className="border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-600" onClick={() => setInlineTarget(null)}>Cancelar</button><DefaultButton onClick={saveInlineTarget} disabled={targetSaving}>{targetSaving ? "Salvando..." : "Salvar"}</DefaultButton></div></section></div>}

    {targetModalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Editar metas"><section className="flex max-h-[90vh] w-full max-w-4xl flex-col border border-neutral-300 bg-white shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700"><div><h2 className="text-base font-semibold">Metas de margem sobre venda</h2><p className="mt-1 text-xs text-neutral-500">Semanal: segunda a domingo. Mensal: mês da data final selecionada.</p></div><button className="border border-neutral-300 px-3 py-1.5 text-sm font-medium dark:border-neutral-600" onClick={() => setTargetModalOpen(false)}>Fechar</button></div><div className="overflow-auto p-4"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-neutral-100 text-xs dark:bg-neutral-800"><tr><th className="px-3 py-2">Mercadológico</th><th className="px-3 py-2">Meta semanal (%)</th><th className="px-3 py-2">Meta mensal (%)</th></tr></thead><tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">{markets.map((market) => <tr key={market.id}><td className="px-3 py-2 font-medium">{market.descricao}</td><td className="px-3 py-2"><input type="number" min="0" max="100" step="0.01" value={targetValue(market.id, "WEEKLY")} onChange={(event) => setTargetValue(market.id, "WEEKLY", event.target.value)} className="w-28 border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-600" /></td><td className="px-3 py-2"><input type="number" min="0" max="100" step="0.01" value={targetValue(market.id, "MONTHLY")} onChange={(event) => setTargetValue(market.id, "MONTHLY", event.target.value)} className="w-28 border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-600" /></td></tr>)}</tbody></table></div><div className="flex justify-end gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-700"><button className="border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-600" onClick={() => setTargetModalOpen(false)}>Cancelar</button><DefaultButton onClick={saveTargets} disabled={targetSaving}>{targetSaving ? "Salvando..." : "Salvar metas"}</DefaultButton></div></section></div>}

    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,.9fr)]"><section className="overflow-hidden border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="border-b border-neutral-200 px-3 py-2 dark:border-neutral-700"><h2 className="text-sm font-semibold">Resultado por mercadológico</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead className="bg-neutral-100 dark:bg-neutral-800"><tr><th className="px-3 py-2">Mercadológico</th><th className="px-3 py-2 text-right">Faturamento</th><th className="px-3 py-2 text-right">Meta de margem</th><th className="px-3 py-2 text-right">Margem</th><th className="px-3 py-2 text-right">Atingimento</th><th className="px-3 py-2">Status</th></tr></thead><tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">{rows.map((row) => { const target = row.target; const achievement = target == null || target === 0 ? null : Number(row.margemSobreVenda) * 100 / target; const [label, dot] = statusView[row.status]; return <tr key={row.mercadologicoId}><td className="px-3 py-2 font-medium">{row.mercadologico}</td><td className="px-3 py-2 text-right">{money(row.faturamento)}</td><td className="px-3 py-2 text-right">{canEditTargets ? <button className="font-medium text-pilar-green hover:underline" onClick={() => setInlineTarget({ mercadologicoId: row.mercadologicoId, mercadologico: row.mercadologico, value: target == null ? "" : String(Number(target)) })}>{target == null ? "Definir" : percent(target)}</button> : percent(target)}</td><td className="px-3 py-2 text-right">{percent(row.margemSobreVenda)}</td><td className="px-3 py-2 text-right">{percent(achievement)}</td><td className="px-3 py-2"><span className="inline-flex items-center gap-1.5"><i className={`h-2 w-2 rounded-full ${dot}`} />{label}</span></td></tr>; })}{!rows.length && !loading && <tr><td colSpan={6} className="px-3 py-8 text-center text-neutral-500">Selecione as lojas e o período para consultar.</td></tr>}</tbody></table></div></section><section className="overflow-hidden border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"><div className="border-b border-neutral-200 px-3 py-2 dark:border-neutral-700"><h2 className="text-sm font-semibold">Mercadológicos com maior faturamento</h2></div><div className="divide-y divide-neutral-200 dark:divide-neutral-700">{ranked.map((row, index) => <div key={row.mercadologicoId} className="flex gap-3 px-3 py-3"><span className="w-5 text-xs text-neutral-400">{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{row.mercadologico}</span><span className="text-xs font-semibold">{money(row.faturamento)}</span></div>)}{!ranked.length && !loading && <p className="px-3 py-8 text-center text-xs text-neutral-500">Aguardando consulta.</p>}</div></section></div>
  </div></Layout>;
}

function Metric({ label, value, detail, onClick }: { label: string; value: string; detail: string; onClick?: () => void }) { return <article onClick={onClick} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={(event) => { if (onClick && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onClick(); } }} className={`border border-neutral-300 bg-white px-3 py-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark ${onClick ? "cursor-pointer hover:border-pilar-green" : ""}`}><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p><p className="mt-1 text-[11px] text-neutral-500">{detail}</p></article>; }

function CoverageTable({ rows, title, onStore, onMercadologico }: { rows: CoverageDetail[]; title: string; onStore: (item: CoverageDetail) => void; onMercadologico: (item: CoverageDetail) => void }) {
  const product = rows[0]?.productId != null;
  const mercadologico = rows[0]?.mercadologicoId != null && !product;
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: DetailSortKey; direction: SortDirection }>({ key: "stockValue", direction: "desc" });

  useEffect(() => {
    setSearch("");
    setSort({ key: "stockValue", direction: "desc" });
  }, [title]);

  const sortedRows = useMemo(() => {
    const term = normalizeSearch(search);
    const abcRank: Record<string, number> = { A: 1, B: 2, C: 3 };
    const getName = (item: CoverageDetail) => product ? `${item.productId} - ${item.descricao ?? ""}` : mercadologico ? item.mercadologico ?? "" : item.loja ?? "";
    const valueOf = (item: CoverageDetail, key: DetailSortKey) => {
      if (key === "name") return normalizeSearch(getName(item));
      if (key === "curvaAbc") return abcRank[item.curvaAbc ?? ""] ?? 99;
      return Number(item[key] ?? 0);
    };
    return rows
      .filter((item) => !product || !term || normalizeSearch(`${item.productId} ${item.descricao} ${item.curvaAbc ?? ""}`).includes(term))
      .sort((a, b) => {
        const aValue = valueOf(a, sort.key);
        const bValue = valueOf(b, sort.key);
        const result = typeof aValue === "string" && typeof bValue === "string" ? aValue.localeCompare(bValue) : Number(aValue) - Number(bValue);
        if (result !== 0) return sort.direction === "asc" ? result : -result;
        return normalizeSearch(getName(a)).localeCompare(normalizeSearch(getName(b)));
      });
  }, [mercadologico, product, rows, search, sort]);

  const sortButton = (key: DetailSortKey, label: string, align: "left" | "right" = "left") => {
    const active = sort.key === key;
    return <button type="button" className={`w-full font-semibold ${align === "right" ? "text-right" : "text-left"} ${active ? "text-pilar-green" : ""}`} onClick={() => setSort((current) => current.key === key ? { key, direction: current.direction === "asc" ? "desc" : "asc" } : { key, direction: key === "name" || key === "curvaAbc" ? "asc" : "desc" })}>{label}{active ? sort.direction === "asc" ? " ↑" : " ↓" : ""}</button>;
  };

  return <div className="mt-3 overflow-x-auto border border-neutral-200 dark:border-neutral-700"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-3 py-2 dark:border-neutral-700"><span className="text-sm font-medium">{title}</span>{product && <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar produto..." className="w-full max-w-xs border border-neutral-300 bg-transparent px-3 py-1.5 text-xs dark:border-neutral-600" />}</div><table className="w-full min-w-[520px] text-left text-xs"><thead className="bg-neutral-100 dark:bg-neutral-800"><tr><th className="px-3 py-2">{sortButton("name", product ? "Produto" : mercadologico ? "Mercadológico" : "Loja")}</th>{product && <th className="px-3 py-2">{sortButton("curvaAbc", "Curva ABC")}</th>}{!product && <th className="px-3 py-2 text-right">{sortButton("skuCount", "SKUs", "right")}</th>}{product && <th className="px-3 py-2 text-right">{sortButton("estoque", "Estoque", "right")}</th>}<th className="px-3 py-2 text-right">{sortButton("stockValue", "Valor", "right")}</th></tr></thead><tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">{sortedRows.map((item) => <tr key={`${item.storeId ?? ""}-${item.mercadologicoId ?? ""}-${item.productId ?? ""}`} onClick={() => !product && (mercadologico ? onMercadologico(item) : onStore(item))} className={!product ? "cursor-pointer hover:bg-pilar-green/5" : ""}><td className="px-3 py-2 font-medium">{product ? `${item.productId} - ${item.descricao}` : mercadologico ? item.mercadologico : item.loja}</td>{product && <td className="px-3 py-2">{item.curvaAbc ?? "-"}</td>}{!product && <td className="px-3 py-2 text-right">{item.skuCount ?? "-"}</td>}{product && <td className="px-3 py-2 text-right">{item.estoque ?? "-"}</td>}<td className="px-3 py-2 text-right">{money(item.stockValue)}</td></tr>)}{sortedRows.length === 0 && <tr><td colSpan={product ? 4 : 3} className="px-3 py-6 text-center text-neutral-500">Nenhum item encontrado.</td></tr>}</tbody></table></div>;
}
