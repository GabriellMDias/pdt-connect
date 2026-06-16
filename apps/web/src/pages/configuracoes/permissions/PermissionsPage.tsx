import React, { useCallback, useMemo, useState } from "react";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import CheckIcon from "@mui/icons-material/Check";
import { toast } from "react-toastify";

import Layout from "../../../components/Layout";
import { useAuth } from "../../../hooks/useAuth";
import { getGroupPath, topGroupFromPath } from "./utils";
import Section from "./components/Section";
import Toolbar from "./components/Toolbar";
import UsersSidebar from "./components/UsersSidebar";
import PermissionRow from "./components/PermissionRow";
import Badge from "./components/Badge";
import type { PermissionCatalogEntry } from "./types";
import { usePermissionsData } from "./hooks/usePermissionsData";

type GroupNode = {
  path: string;
  items: PermissionCatalogEntry[];
  activeCount: number;
  changedCount: number;
};

type RootNode = {
  root: string;
  groups: GroupNode[];
  count: number;
  activeCount: number;
  changedCount: number;
};

const EMPTY = { global: false, stores: [] as number[] };
type StatusFilter = "all" | "active" | "changed";

function isGranted(value?: { global: boolean; stores: number[] }): boolean {
  return Boolean(value?.global || (value?.stores?.length ?? 0) > 0);
}

function CountPill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "info";
}) {
  const toneClass =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        : tone === "info"
          ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200"
          : "border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-white/10 dark:bg-white/10 dark:text-neutral-300";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${toneClass}`}>
      {children}
    </span>
  );
}

function FilterButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "border-emerald-300 bg-emerald-50 text-emerald-700 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
          : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-200 dark:hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

export default function PermissionsPage() {
  const { token } = useAuth();
  const {
    users,
    stores,
    catalog,
    selectedUserId,
    setSelectedUserId,
    original,
    working,
    setWorking,
    loading,
    saving,
    error,
    changedCodes,
    resetChanges,
    reloadUserPerms,
    save,
    copyFromUser,
  } = usePermissionsData(token);

  const [userQuery, setUserQuery] = useState("");
  const [permQuery, setPermQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [rootsOpen, setRootsOpen] = useState<Record<string, boolean>>({});
  const [groupsOpen, setGroupsOpen] = useState<Record<string, boolean>>({});
  const [copyFromId, setCopyFromId] = useState<number | "">("");

  React.useEffect(() => {
    const roots: Record<string, boolean> = {};
    const groups: Record<string, boolean> = {};
    for (const item of catalog) {
      const groupPath = getGroupPath(item);
      const root = topGroupFromPath(groupPath);
      roots[root] = true;
      groups[groupPath] = false;
    }
    setRootsOpen(roots);
    setGroupsOpen(groups);
  }, [catalog]);

  const isChanged = useCallback((code: string): boolean => {
    const prev = original[code] || EMPTY;
    const curr = working[code] || EMPTY;
    const prevStores = [...(prev.stores || [])].sort((a, b) => a - b).join(",");
    const currStores = [...(curr.stores || [])].sort((a, b) => a - b).join(",");
    return prev.global !== curr.global || prevStores !== currStores;
  }, [original, working]);

  const filteredCatalog = useMemo(() => {
    const q = permQuery.trim().toLowerCase();
    return catalog.filter((p) => {
      const value = working[p.code] || EMPTY;
      const matchesText = q
        ? `${p.code} ${p.label} ${getGroupPath(p)}`.toLowerCase().includes(q)
        : true;
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
            ? isGranted(value)
            : isChanged(p.code);

      return matchesText && matchesStatus;
    });
  }, [catalog, isChanged, permQuery, statusFilter, working]);

  const groupedRoots = useMemo<RootNode[]>(() => {
    const byPath = new Map<string, PermissionCatalogEntry[]>();

    for (const item of filteredCatalog) {
      const path = getGroupPath(item);
      if (!byPath.has(path)) byPath.set(path, []);
      byPath.get(path)!.push(item);
    }

    const rootsMap = new Map<string, GroupNode[]>();

    for (const [path, items] of byPath.entries()) {
      const root = topGroupFromPath(path);
      if (!rootsMap.has(root)) rootsMap.set(root, []);
      rootsMap.get(root)!.push({
        path,
        items: items.sort((a, b) => a.label.localeCompare(b.label)),
        activeCount: items.filter((item) => isGranted(working[item.code] || EMPTY)).length,
        changedCount: items.filter((item) => isChanged(item.code)).length,
      });
    }

    return Array.from(rootsMap.entries())
      .map(([root, groups]) => {
        const sortedGroups = groups.sort((a, b) => a.path.localeCompare(b.path));
        const count = sortedGroups.reduce((acc, g) => acc + g.items.length, 0);
        const activeCount = sortedGroups.reduce((acc, g) => acc + g.activeCount, 0);
        const changedCount = sortedGroups.reduce((acc, g) => acc + g.changedCount, 0);
        return { root, groups: sortedGroups, count, activeCount, changedCount };
      })
      .sort((a, b) => a.root.localeCompare(b.root));
  }, [filteredCatalog, isChanged, working]);

  const hasChanges = changedCodes.length > 0;
  const canUseEditor = selectedUserId !== null && selectedUserId !== undefined;
  const canSave = canUseEditor && hasChanges && !saving && !loading;
  const canReset = hasChanges && !saving;
  const canReload = canUseEditor && !saving && !loading;
  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId),
    [selectedUserId, users],
  );
  const revealMatches = permQuery.trim() !== "" || statusFilter !== "all";
  const globalActiveCount = useMemo(
    () => catalog.filter((item) => Boolean((working[item.code] || EMPTY).global)).length,
    [catalog, working],
  );
  const storeSpecificCount = useMemo(
    () =>
      catalog.filter((item) => {
        const value = working[item.code] || EMPTY;
        return !value.global && value.stores.length > 0;
      }).length,
    [catalog, working],
  );
  const activePermissionCount = useMemo(
    () => catalog.filter((item) => isGranted(working[item.code] || EMPTY)).length,
    [catalog, working],
  );

  function toggleRoot(name: string, open?: boolean) {
    setRootsOpen((prev) => ({ ...prev, [name]: open ?? !prev[name] }));
  }

  function toggleGroup(path: string, open?: boolean) {
    setGroupsOpen((prev) => ({ ...prev, [path]: open ?? !prev[path] }));
  }

  function setCodes(codes: string[], enable: boolean) {
    if (codes.length === 0) return;
    setWorking((prev) => {
      const next = { ...prev };
      for (const code of codes) {
        next[code] = enable ? { global: true, stores: [] } : { global: false, stores: [] };
      }
      return next;
    });
  }

  function codesByGroupPrefix(prefix: string): string[] {
    return catalog
      .filter((item) => {
        const path = getGroupPath(item);
        return path === prefix || path.startsWith(`${prefix}/`);
      })
      .map((item) => item.code);
  }

  function applyRootGroup(root: string, enable: boolean) {
    setCodes(codesByGroupPrefix(root), enable);
  }

  function applyPathGroup(path: string, enable: boolean) {
    setCodes(codesByGroupPrefix(path), enable);
  }

  async function handleSave() {
    if (!canSave) return;

    const saved = await save();
    const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";

    if (saved) {
      toast.success("Permissoes salvas com sucesso.", {
        position: "top-right",
        autoClose: 4000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme,
      });
    } else {
      toast.error("Nao foi possivel salvar as permissoes.", {
        position: "top-right",
        autoClose: 6000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme,
      });
    }
  }

  return (
    <Layout title="Permissoes">
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-3 text-neutral-800 dark:text-neutral-100 md:p-4">
        <div className="grid min-h-0 flex-1 items-stretch gap-3 xl:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[300px_minmax(0,1fr)]">
          <UsersSidebar
            users={users}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            userQuery={userQuery}
            onChangeUserQuery={setUserQuery}
            copyFromId={copyFromId}
            onChangeCopyFromId={setCopyFromId}
            onCopyFrom={() => {
              if (copyFromId !== "" && copyFromId !== selectedUserId) {
                copyFromUser(Number(copyFromId));
              }
            }}
          />

          <div className="flex min-h-0 min-w-0">
            <Section
              title="Editor de permissoes"
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              bodyClassName="flex min-h-0 flex-1 flex-col"
              right={
                <Toolbar
                  canSave={canSave}
                  canReset={canReset}
                  canReload={canReload}
                  saving={saving}
                  onSave={handleSave}
                  onReset={resetChanges}
                  onReload={reloadUserPerms}
                />
              }
            >
            {selectedUserId === null || selectedUserId === undefined ? (
              <div className="grid min-h-[320px] place-items-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center text-sm text-neutral-500 dark:border-white/15 dark:bg-pilar-default-bg-dark/40 dark:text-neutral-400">
                <InfoOutlinedIcon className="mb-2" />
                Selecione um usuario a esquerda para editar.
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                    <strong>Erro:</strong> {error}
                  </div>
                )}

                <div className="flex flex-none flex-col gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-semibold text-neutral-800 dark:text-neutral-100">
                        {selectedUser?.name ?? `Usuario #${selectedUserId}`}
                      </h2>
                      {selectedUserId === 0 && <Badge tone="info">admin</Badge>}
                    </div>
                    <p className="mt-1 truncate text-sm text-neutral-500 dark:text-neutral-400">
                      {selectedUser?.email ?? "Usuario selecionado"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <CountPill tone="neutral">
                      {catalog.length.toLocaleString("pt-BR")} permissoes
                    </CountPill>
                    <CountPill tone="success">
                      <CheckIcon fontSize="small" />
                      {activePermissionCount.toLocaleString("pt-BR")} ativas
                    </CountPill>
                    <CountPill tone="info">
                      {globalActiveCount.toLocaleString("pt-BR")} globais
                    </CountPill>
                    <CountPill tone="warning">
                      {storeSpecificCount.toLocaleString("pt-BR")} por loja
                    </CountPill>
                    {hasChanges && (
                      <CountPill tone="info">
                        {changedCodes.length.toLocaleString("pt-BR")} alteradas
                      </CountPill>
                    )}
                  </div>
                </div>

                {selectedUserId === 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                    Usuario administrador (id = 0). No sistema, ele nao sofre validacao de permissoes.
                  </div>
                )}

                <div className="flex flex-none flex-col gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-3 shadow-sm dark:border-white/10 dark:bg-pilar-default-bg2-dark/70">
                  <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-end 2xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <label className="mb-2 block text-xs font-semibold uppercase text-neutral-500 dark:text-neutral-400">
                        Buscar permissao
                      </label>
                      <div className="flex min-w-0 items-center gap-2 text-neutral-500 dark:text-neutral-300">
                        <SearchIcon fontSize="small" />
                        <input
                          value={permQuery}
                          onChange={(e) => setPermQuery(e.target.value)}
                          placeholder="Codigo, nome ou grupo..."
                          className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 outline-none placeholder:text-neutral-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:border-emerald-400 dark:focus:ring-emerald-500/20"
                        />
                        {permQuery && (
                          <button
                            type="button"
                            onClick={() => setPermQuery("")}
                            className="rounded-lg border border-neutral-300 bg-white p-2 text-neutral-600 transition-colors hover:bg-neutral-50 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-300 dark:hover:bg-white/10"
                            aria-label="Limpar busca"
                          >
                            <ClearIcon fontSize="small" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <FilterButton active={statusFilter === "all"} onClick={() => setStatusFilter("all")}>
                        Todas
                      </FilterButton>
                      <FilterButton active={statusFilter === "active"} onClick={() => setStatusFilter("active")}>
                        Ativas
                      </FilterButton>
                      <FilterButton active={statusFilter === "changed"} onClick={() => setStatusFilter("changed")}>
                        Alteradas
                      </FilterButton>
                    </div>
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm dark:border-white/10 dark:bg-pilar-default-bg-dark/30">
                  <div className="flex flex-none flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-white/10 dark:bg-pilar-default-bg2-dark">
                    <div>
                      <h3 className="text-base font-semibold text-neutral-800 dark:text-neutral-100">
                        Catalogo de permissoes
                      </h3>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {filteredCatalog.length.toLocaleString("pt-BR")} de {catalog.length.toLocaleString("pt-BR")} permissao{catalog.length === 1 ? "" : "es"}
                      </p>
                    </div>
                    {hasChanges && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                        Alteracoes pendentes
                      </span>
                    )}
                  </div>

                  {loading ? (
                    <div className="p-5 text-sm text-neutral-500 dark:text-neutral-400">
                      Carregando permissoes...
                    </div>
                  ) : groupedRoots.length === 0 ? (
                    <div className="grid min-h-[240px] place-items-center px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                      Nenhuma permissao encontrada para os filtros atuais.
                    </div>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
                      {groupedRoots.map((rootNode) => {
                        const rootIsOpen = revealMatches ? true : rootsOpen[rootNode.root] ?? true;

                        return (
                          <div key={rootNode.root}>
                            <div className="flex flex-col gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-white/10 dark:bg-pilar-default-bg2-dark lg:flex-row lg:items-center lg:justify-between">
                              <button
                                type="button"
                                onClick={() => toggleRoot(rootNode.root)}
                                disabled={revealMatches}
                                className={`flex min-w-0 items-center gap-2 text-left ${
                                  revealMatches ? "cursor-default" : "cursor-pointer"
                                }`}
                              >
                                <span className="grid h-7 w-7 flex-none place-items-center rounded-lg border border-neutral-300 bg-white text-neutral-600 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-300">
                                  {rootIsOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                                </span>
                                <span className="min-w-0">
                                  <strong className="block text-sm capitalize text-neutral-800 dark:text-neutral-100">
                                    {rootNode.root}
                                  </strong>
                                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                                    {rootNode.count} permissao{rootNode.count === 1 ? "" : "es"}
                                  </span>
                                </span>
                              </button>

                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="success">{rootNode.activeCount} ativas</Badge>
                                {rootNode.changedCount > 0 && <Badge tone="info">{rootNode.changedCount} alteradas</Badge>}
                                <button
                                  type="button"
                                  onClick={() => applyRootGroup(rootNode.root, true)}
                                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
                                >
                                  Liberar grupo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyRootGroup(rootNode.root, false)}
                                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/30"
                                >
                                  Remover grupo
                                </button>
                              </div>
                            </div>

                            {rootIsOpen &&
                              rootNode.groups.map((groupNode) => {
                                const groupIsOpen = revealMatches ? true : groupsOpen[groupNode.path] ?? false;

                                return (
                                  <div key={groupNode.path}>
                                    <div className="flex flex-col gap-2 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-white/10 dark:bg-pilar-default-bg-dark lg:flex-row lg:items-center lg:justify-between">
                                      <button
                                        type="button"
                                        onClick={() => toggleGroup(groupNode.path)}
                                        disabled={revealMatches}
                                        className={`flex min-w-0 items-center gap-2 text-left ${
                                          revealMatches ? "cursor-default" : "cursor-pointer"
                                        }`}
                                      >
                                        <span className="grid h-7 w-7 flex-none place-items-center rounded-lg border border-neutral-300 bg-white text-neutral-600 dark:border-white/15 dark:bg-pilar-default-bg2-dark dark:text-neutral-300">
                                          {groupIsOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                                        </span>
                                        <span className="min-w-0">
                                          <span className="block truncate text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                                            {groupNode.path}
                                          </span>
                                          <span className="text-xs text-neutral-500 dark:text-neutral-400">
                                            {groupNode.items.length} permissao{groupNode.items.length === 1 ? "" : "es"}
                                          </span>
                                        </span>
                                      </button>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {groupNode.activeCount > 0 && <Badge tone="success">{groupNode.activeCount} ativas</Badge>}
                                        {groupNode.changedCount > 0 && <Badge tone="info">{groupNode.changedCount} alteradas</Badge>}
                                        <button
                                          type="button"
                                          onClick={() => applyPathGroup(groupNode.path, true)}
                                          className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-white/20 dark:bg-transparent dark:text-neutral-200 dark:hover:bg-white/10"
                                        >
                                          Liberar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => applyPathGroup(groupNode.path, false)}
                                          className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-white/20 dark:bg-transparent dark:text-neutral-200 dark:hover:bg-white/10"
                                        >
                                          Remover
                                        </button>
                                      </div>
                                    </div>

                                    {groupIsOpen && (
                                      <div>
                                        <div className="hidden border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-semibold uppercase text-neutral-500 dark:border-white/10 dark:bg-pilar-default-bg-dark dark:text-neutral-400 lg:grid lg:grid-cols-[minmax(280px,1fr)_150px_minmax(340px,1.35fr)] lg:gap-3">
                                          <div>Permissao</div>
                                          <div>Estado</div>
                                          <div>Lojas</div>
                                        </div>

                                        {groupNode.items.map((p) => (
                                          <PermissionRow
                                            key={p.code}
                                            catalogItem={p}
                                            groupPath={groupNode.path}
                                            value={working[p.code] || EMPTY}
                                            stores={stores}
                                            onToggleGlobal={(checked) =>
                                              setWorking((prev) => ({
                                                ...prev,
                                                [p.code]: { ...(prev[p.code] || EMPTY), global: checked },
                                              }))
                                            }
                                            onSetStores={(storeIds) =>
                                              setWorking((prev) => {
                                                const base = prev[p.code] || EMPTY;
                                                return { ...prev, [p.code]: { ...base, stores: storeIds } };
                                              })
                                            }
                                            changed={isChanged(p.code)}
                                          />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
            </Section>
          </div>
        </div>
      </div>
    </Layout>
  );
}
