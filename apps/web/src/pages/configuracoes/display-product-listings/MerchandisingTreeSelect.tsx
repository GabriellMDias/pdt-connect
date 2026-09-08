import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fieldControlBaseClass,
  fieldControlInteractiveClass,
  fieldMenuSurfaceClass,
} from "../../../components/inputs/styles";
import { useAuth } from "../../../hooks/useAuth";
import { displayProductListingsApi } from "./api";

type TreeNode = {
  code: number;
  description: string;
  path: string;
  level: number;
  children: string[];
  loaded: boolean;
};

type Props = {
  storeId: number | null;
  value: string[];
  onChange: (paths: string[]) => void;
  disabled?: boolean;
};

function nodeLabel(path: string, nodes: Map<string, TreeNode>) {
  const parts = path.split(".");
  return parts
    .map((_, index) => {
      const key = parts.slice(0, index + 1).join(".");
      return nodes.get(key)?.description ?? parts[index];
    })
    .join(" › ");
}

export default function MerchandisingTreeSelect({
  storeId,
  value,
  onChange,
  disabled = false,
}: Props) {
  const { token } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [nodes, setNodes] = useState<Map<string, TreeNode>>(new Map());
  const [roots, setRoots] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());
  const [loadingRoots, setLoadingRoots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadRevision, setReloadRevision] = useState(0);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setNodes(new Map());
    setRoots([]);
    setExpanded(new Set());
    setError(null);
    if (!storeId) return () => controller.abort();

    setLoadingRoots(true);
    displayProductListingsApi
      .listMerchandising(
        { storeId, level: 1, parentPath: [] },
        token,
        controller.signal,
      )
      .then((response) => {
        const next = new Map<string, TreeNode>();
        for (const item of response.items) {
          next.set(item.path, {
            ...item,
            level: 1,
            children: [],
            loaded: false,
          });
        }
        setNodes(next);
        setRoots(response.items.map((item) => item.path));
      })
      .catch((loadError: unknown) => {
        const current = loadError as { name?: string; message?: string };
        if (current.name !== "AbortError") {
          setError(
            current.message ?? "Não foi possível carregar os mercadológicos.",
          );
        }
      })
      .finally(() => setLoadingRoots(false));
    return () => controller.abort();
  }, [reloadRevision, storeId, token]);

  async function expandNode(path: string) {
    const node = nodes.get(path);
    if (!node || node.level >= 5) return;
    if (expanded.has(path)) {
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(path);
        return next;
      });
      return;
    }

    setExpanded((current) => new Set(current).add(path));
    if (node.loaded || !storeId) return;
    setLoadingPaths((current) => new Set(current).add(path));
    setError(null);
    try {
      const parentPath = path.split(".").map(Number);
      const response = await displayProductListingsApi.listMerchandising(
        { storeId, level: node.level + 1, parentPath },
        token,
      );
      setNodes((current) => {
        const next = new Map(current);
        const childPaths = response.items.map((item) => item.path);
        next.set(path, { ...node, children: childPaths, loaded: true });
        for (const item of response.items) {
          next.set(item.path, {
            ...item,
            level: node.level + 1,
            children: [],
            loaded: false,
          });
        }
        return next;
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar este ramo.",
      );
    } finally {
      setLoadingPaths((current) => {
        const next = new Set(current);
        next.delete(path);
        return next;
      });
    }
  }

  function togglePath(path: string) {
    if (value.includes(path)) {
      onChange(value.filter((current) => current !== path));
      return;
    }
    const normalized = value.filter(
      (current) =>
        !current.startsWith(`${path}.`) && !path.startsWith(`${current}.`),
    );
    onChange([...normalized, path].sort());
  }

  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const visiblePaths = useMemo(() => {
    if (!normalizedQuery) return null;
    const matches = new Set<string>();
    for (const [path, node] of nodes) {
      if (
        `${node.description} ${path}`
          .toLocaleLowerCase("pt-BR")
          .includes(normalizedQuery)
      ) {
        const parts = path.split(".");
        for (let index = 1; index <= parts.length; index += 1) {
          matches.add(parts.slice(0, index).join("."));
        }
      }
    }
    return matches;
  }, [nodes, normalizedQuery]);

  function renderNode(path: string): React.ReactNode {
    const node = nodes.get(path);
    if (!node || (visiblePaths && !visiblePaths.has(path))) return null;
    const isExpanded = expanded.has(path) || Boolean(normalizedQuery);
    const isLoading = loadingPaths.has(path);
    const checked = value.includes(path);
    return (
      <div key={path}>
        <div
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-700/50"
          style={{ paddingLeft: `${8 + (node.level - 1) * 18}px` }}
        >
          {node.level < 5 ? (
            <button
              type="button"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-neutral-200 dark:hover:bg-neutral-600"
              onClick={() => void expandNode(path)}
              aria-label={isExpanded ? "Recolher ramo" : "Expandir ramo"}
            >
              {isExpanded ? (
                <ExpandMoreIcon fontSize="small" />
              ) : (
                <ChevronRightIcon fontSize="small" />
              )}
            </button>
          ) : (
            <span className="h-7 w-7 shrink-0" />
          )}
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
            onClick={() => togglePath(path)}
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                checked
                  ? "border-pilar-green bg-pilar-green text-white"
                  : "border-neutral-400"
              }`}
            >
              {checked ? "✓" : ""}
            </span>
            <span className="truncate text-sm">
              {node.description}{" "}
              <span className="text-xs text-neutral-400">({node.code})</span>
            </span>
            {isLoading ? (
              <span className="ml-auto text-xs text-neutral-400">
                Carregando...
              </span>
            ) : null}
          </button>
        </div>
        {isExpanded && node.children.map((child) => renderNode(child))}
      </div>
    );
  }

  const isDisabled = disabled || !storeId || loadingRoots;
  const buttonLabel = !storeId
    ? "Selecione primeiro a loja"
    : loadingRoots
      ? "Carregando mercadológicos..."
      : error
        ? "Erro ao carregar mercadológicos"
        : value.length === 0
          ? "Todos os mercadológicos"
          : `${value.length} ramo${value.length === 1 ? "" : "s"} selecionado${value.length === 1 ? "" : "s"}`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        className={`${fieldControlInteractiveClass} inline-flex items-center justify-between`}
        disabled={isDisabled}
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="tree"
        aria-expanded={open}
      >
        <span className="truncate">{buttonLabel}</span>
        <ExpandMoreIcon fontSize="small" />
      </button>

      {value.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((path) => (
            <span
              key={path}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
              title={nodeLabel(path, nodes)}
            >
              <span className="truncate">{nodeLabel(path, nodes)}</span>
              <button
                type="button"
                className="cursor-pointer"
                onClick={() => togglePath(path)}
                aria-label={`Remover ${nodeLabel(path, nodes)}`}
              >
                <CloseIcon sx={{ fontSize: 14 }} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {open ? (
        <div
          className={`${fieldMenuSurfaceClass} absolute z-30 mt-2 w-full min-w-[340px]`}
        >
          <div className="border-b border-neutral-200 p-2 dark:border-neutral-700">
            <input
              className={fieldControlBaseClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar nos ramos carregados..."
            />
          </div>
          <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2 text-xs text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
            <span>Expanda os níveis e selecione um ou mais ramos.</span>
            <button
              type="button"
              className="cursor-pointer font-semibold text-pilar-green"
              onClick={() => onChange([])}
            >
              Limpar
            </button>
          </div>
          <div className="max-h-96 overflow-auto p-1" role="tree">
            {error ? (
              <div className="p-3 text-sm text-red-600 dark:text-red-300">
                <p>{error}</p>
                <button
                  type="button"
                  className="mt-2 cursor-pointer font-semibold underline"
                  onClick={() => setReloadRevision((current) => current + 1)}
                >
                  Tentar novamente
                </button>
              </div>
            ) : roots.length === 0 ? (
              <p className="p-3 text-sm text-neutral-500">
                Nenhum mercadológico disponível.
              </p>
            ) : (
              roots.map((path) => renderNode(path))
            )}
          </div>
        </div>
      ) : null}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
