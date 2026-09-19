import CloseIcon from "@mui/icons-material/Close";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import SaveIcon from "@mui/icons-material/Save";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import MultiSelect, { type Option } from "../inputs/MultiSelect";
import { API, api, authHeaders } from "../../pages/configuracoes/permissions/services/permissionsApi";
import type { PermissionCatalogEntry, Store, User } from "../../pages/configuracoes/permissions/types";

type PermissionGrant = {
  code: string;
  global: boolean;
  stores: number[];
};

type UserPermissionsResponse = {
  userId: number;
  permissions: PermissionGrant[];
};

type Props = {
  open: boolean;
  title: string;
  token: string | null;
  currentUserId: number | null;
  requiredPermissions: string[];
  onClose: () => void;
};

type PermissionState = Record<number, Record<string, boolean>>;
type StoreState = Record<number, Record<string, number[]>>;
type ScreenPermissionEntry = PermissionCatalogEntry & { code: string };

function clonePermissionState(value: PermissionState): PermissionState {
  return Object.fromEntries(
    Object.entries(value).map(([userId, permissions]) => [userId, { ...permissions }]),
  ) as PermissionState;
}

function cloneStoreState(value: StoreState): StoreState {
  return Object.fromEntries(
    Object.entries(value).map(([userId, permissions]) => [
      userId,
      Object.fromEntries(
        Object.entries(permissions).map(([code, storeIds]) => [code, [...storeIds]]),
      ),
    ]),
  ) as StoreState;
}

function normalizeStoreIds(value: Array<string | number>) {
  return Array.from(
    new Set(
      value
        .map((storeId) => Number(storeId))
        .filter((storeId) => Number.isInteger(storeId) && storeId !== 0),
    ),
  );
}

function difference(left: number[], right: number[]) {
  return left.filter((value) => !right.includes(value));
}

export default function ScreenPermissionsModal({
  open,
  title,
  token,
  currentUserId,
  requiredPermissions,
  onClose,
}: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogEntry[]>([]);
  const [original, setOriginal] = useState<PermissionState>({});
  const [working, setWorking] = useState<PermissionState>({});
  const [originalStores, setOriginalStores] = useState<StoreState>({});
  const [workingStores, setWorkingStores] = useState<StoreState>({});
  const [userQuery, setUserQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entries = useMemo<ScreenPermissionEntry[]>(
    () => requiredPermissions.map((code) => {
      const catalogEntry = catalog.find((item) => item.code === code);
      return {
        code,
        label: catalogEntry?.label ?? code,
        useStorePermission: Boolean(catalogEntry?.useStorePermission),
      };
    }),
    [catalog, requiredPermissions],
  );

  const storeOptions = useMemo<Option[]>(
    () => stores.map((store) => ({
      value: store.id,
      label: `${store.storeName || store.description} (#${store.id})`,
    })),
    [stores],
  );

  const visibleUsers = useMemo(() => {
    const query = userQuery.trim().toLocaleLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      `${user.id} ${user.name} ${user.email}`.toLocaleLowerCase().includes(query),
    );
  }, [userQuery, users]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setUserQuery("");
      try {
        const headers = authHeaders(token);
        const [loadedUsers, loadedCatalog, loadedStores] = await Promise.all([
          api<User[]>(API.USERS, { headers }),
          api<PermissionCatalogEntry[]>(API.CATALOG, { headers }),
          api<Store[]>(API.STORES, { headers }),
        ]);
        const permissionResponses = await Promise.all(
          loadedUsers.map((user) => api<UserPermissionsResponse>(API.USER(user.id), { headers })),
        );

        if (cancelled) return;
        const next: PermissionState = {};
        const nextStores: StoreState = {};
        for (const response of permissionResponses) {
          const grants = new Map(response.permissions.map((grant) => [grant.code, grant]));
          next[response.userId] = Object.fromEntries(
            requiredPermissions.map((code) => [code, Boolean(grants.get(code)?.global)]),
          );
          nextStores[response.userId] = Object.fromEntries(
            requiredPermissions.map((code) => [code, [...(grants.get(code)?.stores ?? [])]]),
          );
        }

        setUsers(loadedUsers);
        setStores(loadedStores.filter((store) => store.id !== 0));
        setCatalog(loadedCatalog);
        setOriginal(clonePermissionState(next));
        setWorking(clonePermissionState(next));
        setOriginalStores(cloneStoreState(nextStores));
        setWorkingStores(cloneStoreState(nextStores));
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar as permissões.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, requiredPermissions, token]);

  function toggleGlobal(userId: number, code: string) {
    const nextValue = !(working[userId]?.[code] ?? false);
    setWorking((current) => ({
      ...current,
      [userId]: {
        ...(current[userId] ?? {}),
        [code]: nextValue,
      },
    }));
    if (nextValue && entries.some((entry) => entry.code === code && entry.useStorePermission)) {
      setWorkingStores((current) => ({
        ...current,
        [userId]: { ...(current[userId] ?? {}), [code]: [] },
      }));
    }
  }

  function setStoreIds(userId: number, code: string, storeIds: Array<string | number>) {
    setWorkingStores((current) => ({
      ...current,
      [userId]: {
        ...(current[userId] ?? {}),
        [code]: normalizeStoreIds(storeIds),
      },
    }));
  }

  async function save() {
    if (!token || saving) return;
    setSaving(true);
    setError(null);
    try {
      const headers = authHeaders(token);
      const requests: Promise<unknown>[] = [];

      for (const user of users) {
        if (user.id === currentUserId || user.id === 0) continue;
        const previous = original[user.id] ?? {};
        const current = working[user.id] ?? {};
        const previousStores = originalStores[user.id] ?? {};
        const currentStores = workingStores[user.id] ?? {};

        for (const entry of entries) {
          const code = entry.code;
          const wasGlobal = Boolean(previous[code]);
          const isGlobal = Boolean(current[code]);
          const wasStoreIds = normalizeStoreIds(previousStores[code] ?? []);
          const storeIds = normalizeStoreIds(currentStores[code] ?? []);

          if (wasGlobal !== isGlobal) {
            requests.push(api(API.USER(user.id), {
              method: "PATCH",
              headers,
              body: JSON.stringify({ permissionsCode: [code], enable: isGlobal }),
            }));
          }

          if (!entry.useStorePermission) continue;

          const storesToEnable = isGlobal ? [] : difference(storeIds, wasStoreIds);
          const storesToDisable = difference(wasStoreIds, storeIds).concat(
            isGlobal ? wasStoreIds : [],
          );

          for (const storeId of storesToEnable) {
            requests.push(api(API.USER(user.id), {
              method: "PATCH",
              headers,
              body: JSON.stringify({ permissionsCode: [code], enable: true, storeId }),
            }));
          }
          for (const storeId of Array.from(new Set(storesToDisable))) {
            requests.push(api(API.USER(user.id), {
              method: "PATCH",
              headers,
              body: JSON.stringify({ permissionsCode: [code], enable: false, storeId }),
            }));
          }
        }
      }

      await Promise.all(requests);
      setOriginal(clonePermissionState(working));
      setOriginalStores(cloneStoreState(workingStores));
      toast.success("Permissões da tela atualizadas.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar as permissões.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[min(760px,calc(100vh-3rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-4 dark:border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ManageAccountsIcon className="text-emerald-600 dark:text-emerald-300" />
              <h2 className="truncate text-lg font-semibold text-neutral-900 dark:text-white">
                Permissões da tela
              </h2>
            </div>
            <p className="mt-1 truncate text-sm text-neutral-500 dark:text-neutral-400">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Fechar"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {entries.map((entry) => (
              <span key={entry.code} className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs text-neutral-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200">
                <strong>{entry.label}</strong>{entry.useStorePermission ? " · por loja" : " · global"}
                <code className="ml-1 opacity-70">{entry.code}</code>
              </span>
            ))}
          </div>

          <input
            value={userQuery}
            onChange={(event) => setUserQuery(event.target.value)}
            placeholder="Buscar usuário..."
            className="mb-4 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-white"
          />

          {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200">{error}</p>}
          {loading ? (
            <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">Carregando usuários, lojas e permissões...</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-white/10">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
                  <tr>
                    <th className="px-4 py-3">Usuário</th>
                    {entries.map((entry) => (
                      <th key={entry.code} className="min-w-[190px] px-4 py-3 text-center">
                        {entry.label}
                        <span className="mt-1 block text-[10px] font-normal normal-case">
                          {entry.useStorePermission ? "Por loja" : "Global"}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => {
                    const locked = user.id === currentUserId || user.id === 0;
                    return (
                      <tr key={user.id} className="border-t border-neutral-200 align-top dark:border-white/10">
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="font-medium text-neutral-800 dark:text-neutral-100">{user.name}</div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">{user.email}{locked ? " · não editável nesta tela" : ""}</div>
                        </td>
                        {entries.map((entry) => {
                          const checked = Boolean(working[user.id]?.[entry.code]);
                          const selectedStores = workingStores[user.id]?.[entry.code] ?? [];
                          return (
                            <td key={entry.code} className="px-4 py-3">
                              <div className="space-y-2">
                                <label className="flex items-center justify-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-300">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={locked || saving}
                                    onChange={() => toggleGlobal(user.id, entry.code)}
                                    className="h-4 w-4 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed"
                                    aria-label={`${entry.label} global para ${user.name}`}
                                  />
                                  Global
                                </label>
                                {entry.useStorePermission && !checked && (
                                  <MultiSelect
                                    options={storeOptions}
                                    value={selectedStores}
                                    onChange={(values) => setStoreIds(user.id, entry.code, values)}
                                    placeholder="Selecione as lojas"
                                    disabled={locked || saving || storeOptions.length === 0}
                                    searchable
                                    showSelectAll={storeOptions.length > 1}
                                    clearable
                                    maxMenuHeight={180}
                                  />
                                )}
                                {entry.useStorePermission && checked && (
                                  <span className="block text-center text-[11px] text-emerald-700 dark:text-emerald-300">Todas as lojas</span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!visibleUsers.length && <p className="px-4 py-8 text-center text-sm text-neutral-500">Nenhum usuário encontrado.</p>}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-neutral-200 px-5 py-4 dark:border-white/10">
          <button type="button" onClick={onClose} disabled={saving} className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:text-neutral-200 dark:hover:bg-white/10">Cancelar</button>
          <button type="button" onClick={() => void save()} disabled={loading || saving || Boolean(error && !users.length)} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
            <SaveIcon fontSize="small" /> {saving ? "Salvando..." : "Salvar permissões"}
          </button>
        </div>
      </div>
    </div>
  );
}
