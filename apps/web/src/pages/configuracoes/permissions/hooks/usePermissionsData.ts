import { useEffect, useMemo, useState } from "react";
import { API, api, authHeaders } from "../services/permissionsApi";
import type { PermissionCatalogEntry, Store, User, UserPermissionState } from "../types";
import { diffPermissions } from "../utils";
import { usePermissionEditor } from "./usePermissionEditor";

export function usePermissionOptions(token?: string | null, enabled = true) {
  const [users, setUsers] = useState<User[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUsers([]);
    setStores([]);
    setCatalog([]);
    setError(null);
    setLoading(enabled);
    if (!enabled) return;
    const headers = authHeaders(token);
    void Promise.all([
      api<User[]>(API.USERS, { headers }),
      api<Store[]>(API.STORES, { headers }),
      api<PermissionCatalogEntry[]>(API.CATALOG, { headers }),
    ]).then(([loadedUsers, loadedStores, entries]) => {
      if (cancelled) return;
      setUsers(loadedUsers);
      setStores(loadedStores.filter(store => store.id !== 0));
      setCatalog(entries);
    }).catch(() => {
      if (!cancelled) setError("Não foi possível carregar usuários, lojas e permissões.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [enabled, token]);

  return { users, stores, catalog, loading, error };
}

export function usePermissionsData(token?: string | null) {
  const options = usePermissionOptions(token);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const userIds = useMemo(() => selectedUserId === null ? [] : [selectedUserId], [selectedUserId]);
  const editor = usePermissionEditor({ userIds, catalog: options.catalog, token });
  const draft = selectedUserId === null ? undefined : editor.drafts[selectedUserId];
  const changedCodes = useMemo(() =>
    draft ? diffPermissions(draft.original, draft.working) : [], [draft]);

  return {
    ...options,
    selectedUserId, setSelectedUserId, changedCodes,
    original: draft?.original ?? {},
    working: draft?.working ?? {},
    setWorking(update: (state: UserPermissionState) => UserPermissionState) {
      if (selectedUserId !== null) editor.edit(selectedUserId, update);
    },
    copyFromUser(fromId: number) {
      if (selectedUserId !== null) return editor.copyFromUser(selectedUserId, fromId);
    },
    error: options.error ?? editor.error,
    loading: options.loading || editor.loading,
    saving: editor.saving,
    needsReload: editor.needsReload,
    userUnavailable: draft === null,
    canEdit: Boolean(draft) && !editor.disabled,
    canSave: editor.canSave,
    save: editor.save,
    resetChanges: editor.reset,
    reloadUserPerms: editor.reload,
  };
}
