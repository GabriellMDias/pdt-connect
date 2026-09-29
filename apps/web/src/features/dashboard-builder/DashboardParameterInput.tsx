import { useEffect, useMemo, useRef, useState } from "react";
import MultiSelect from "../../components/inputs/MultiSelect";
import { ParameterInput } from "../report-builder/components/ReportPreviewPanel";
import type {
  ReportParameter,
  ReportParameterOption,
} from "../report-builder/types";
import { dashboardRequest } from "./api";
import { queueDashboardRequest } from "./request-queue";

const PAGE_SIZE = 100;
const MAX_OPTIONS = 500;

/** Uses the same dropdown as Store/CostCenter inputs, with bounded remote options. */
export default function DashboardParameterInput({
  parameter,
  value,
  onChange,
  disabled,
  base,
  token,
}: {
  parameter: ReportParameter;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  base: string;
  token?: string | null;
}) {
  if (parameter.type !== "select" && parameter.type !== "multiSelect")
    return (
      <ParameterInput
        parameter={parameter}
        value={value}
        onChange={onChange}
        disabled={disabled}
        options={[]}
      />
    );
  return (
    <OptionInput
      parameter={parameter}
      value={value}
      onChange={onChange}
      disabled={disabled}
      base={base}
      token={token}
    />
  );
}

function OptionInput({
  parameter,
  value,
  onChange,
  disabled,
  base,
  token,
}: {
  parameter: ReportParameter;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  base: string;
  token?: string | null;
}) {
  const remote =
    parameter.source === "DATA_DICTIONARY" || parameter.source === "SQL";
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [items, setItems] = useState<ReportParameterOption[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resolvedLabels, setResolvedLabels] = useState<Record<string, string>>({});
  const [lookupFailed, setLookupFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const known = useRef(new Map<string, ReportParameterOption>());
  const selected = useMemo(
    () =>
      parameter.type === "multiSelect"
        ? Array.isArray(value)
          ? value
          : []
        : value === undefined || value === null || value === ""
          ? []
          : [value],
    [parameter.type, value],
  );
  const selectedKey = JSON.stringify(selected.map(String));

  useEffect(() => {
    if (!remote) return;
    const values = JSON.parse(selectedKey) as string[];
    const missing = values.filter((item) => !known.current.has(item));
    if (!missing.length) return;
    const controller = new AbortController();
    setLookupFailed(false);
    void queueDashboardRequest(controller.signal, () =>
      dashboardRequest<ReportParameterOption[]>(
        token,
        `${base}/parameters/${encodeURIComponent(parameter.name)}/options-selected`,
        "POST",
        { values: missing },
        controller.signal,
      ),
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(result) || result.length > missing.length)
          throw new Error("Resposta de opções inválida.");
        for (const option of result)
          known.current.set(String(option.value), option);
        setResolvedLabels((current) => ({
          ...current,
          ...Object.fromEntries(result.map((option) => [String(option.value), option.label])),
        }));
        setLookupFailed(result.length < missing.length);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLookupFailed(true);
      });
    return () => controller.abort();
  }, [base, token, parameter.name, remote, selectedKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOffset(0);
      setQuery(search);
      setRetry((current) => current + 1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (!remote || !open) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    if (offset === 0) setItems([]);
    const queryString = new URLSearchParams({
      search: query,
      offset: String(offset),
      limit: String(PAGE_SIZE),
    });
    void queueDashboardRequest(controller.signal, () =>
      dashboardRequest<{ items: ReportParameterOption[]; hasMore: boolean }>(
        token,
        `${base}/parameters/${encodeURIComponent(parameter.name)}/options-page?${queryString}`,
        "GET",
        undefined,
        controller.signal,
      ),
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(result.items) || result.items.length > PAGE_SIZE)
          throw new Error("Resposta de opções inválida.");
        setItems((current) => {
          const next = [
            ...(offset === 0 ? [] : current),
            ...result.items,
          ].slice(0, MAX_OPTIONS);
          const keep = new Set([
            ...selected.map(String),
            ...next.map((option) => String(option.value)),
          ]);
          for (const key of known.current.keys())
            if (!keep.has(key)) known.current.delete(key);
          for (const option of next)
            known.current.set(String(option.value), option);
          return next;
        });
        setHasMore(result.hasMore);
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Falha ao carregar opções.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // Selection changes must not refetch the same page or reset scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, token, parameter.name, remote, open, query, offset, retry]);
  const options = remote ? items : (parameter.options ?? []);
  const label = parameter.label || parameter.name;
  return (
    <div className="space-y-1" data-dashboard-parameter={parameter.name}>
      <span className="block text-sm">
        {label}
        {parameter.required ? " *" : ""}
      </span>
      <MultiSelect
        options={options.map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
        value={selected.map(String)}
        single={parameter.type === "select"}
        showValueInLabel
        portal
        virtualized
        ariaLabel={label}
        selectedLabels={{
          ...Object.fromEntries(
            selected.map((item) => [
              String(item),
              resolvedLabels[String(item)] ??
                known.current.get(String(item))?.label ??
                (remote && !lookupFailed ? "Carregando..." : String(item)),
            ]),
          ),
          ...Object.fromEntries(
            [...known.current].map(([key, option]) => [key, option.label]),
          ),
        }}
        disabled={disabled}
        placeholder={parameter.placeholder || "Selecione..."}
        onOpenChange={setOpen}
        onChange={(next) => {
          const converted = next.map(
            (item) =>
              options.find((option) => String(option.value) === String(item))
                ?.value ??
              known.current.get(String(item))?.value ??
              item,
          );
          if (converted.length > MAX_OPTIONS) {
            setError(`Selecione no máximo ${MAX_OPTIONS} opções.`);
            return;
          }
          onChange(
            parameter.type === "select" ? (converted[0] ?? null) : converted,
          );
        }}
        remote={
          remote
            ? {
                search,
                onSearch: (next) => {
                  if (next === search) return;
                  request.current?.abort();
                  setSearch(next);
                  setLoading(true);
                  setItems([]);
                  setError("");
                },
                loading,
                hasMore,
                onLoadMore: () => {
                  if (!loading && items.length < MAX_OPTIONS && hasMore)
                    setOffset(items.length);
                },
                error,
                onRetry: () => setRetry((current) => current + 1),
                capped: hasMore && items.length >= MAX_OPTIONS,
              }
            : undefined
        }
      />
      {error && !open && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
