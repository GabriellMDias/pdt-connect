import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PermissionCatalogEntry, UserPermissionState } from "../types";
import { copyPermissions, diffPermissions } from "../utils";
import {
  permissionBatches, readPermissions, reconcilePermissions, sendPermissionChanges,
  type PermissionDraft,
} from "../services/permissionChanges";

// Ausência confirmada é diferente de leitura pendente e de uma lista sem concessões.
type Drafts = Partial<Record<number, PermissionDraft | null>>;

function unavailableNotice(drafts: Drafts) {
  return Object.entries(drafts)
    .filter(([, draft]) => draft === null)
    .map(([id]) => `O usuário #${id} não está mais disponível.`)
    .join(" ");
}

type Options = {
  userIds: number[];
  catalog: PermissionCatalogEntry[];
  token?: string | null;
  screen?: { currentUserId: number | null };
};

export function usePermissionEditor({ userIds, catalog, token, screen }: Options) {
  const [drafts, setDrafts] = useState<Drafts>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revision = useRef<symbol | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const request = Symbol();
    revision.current = request;
    setLoading(true);
    setError(null);
    try {
      const loaded = await Promise.all(userIds.map(async id => {
        const original = await readPermissions(id, catalog, token);
        return [id, original && { original, working: original }] as const;
      }));
      if (request !== revision.current) return;
      const next = Object.fromEntries(loaded);
      setDrafts(next);
      setError(unavailableNotice(next) || null);
    } catch {
      if (request === revision.current) setError("Não foi possível carregar as permissões. Tente recarregar.");
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }, [userIds, catalog, token]);

  useEffect(() => {
    busy.current = false;
    setDrafts({});
    setSaving(false);
    setNeedsReload(false);
    void load();
    return () => { revision.current = null; };
  }, [load]);

  const perCode = Boolean(screen);
  const currentUserId = screen?.currentUserId;
  const changes = useMemo(() => userIds.flatMap(userId => {
    if (!drafts[userId] || (perCode && (userId === currentUserId || userId === 0))) return [];
    const batches = permissionBatches(drafts[userId], catalog, perCode);
    return batches.length ? [{ userId, batches }] : [];
  }), [userIds, drafts, catalog, perCode, currentUserId]);

  const disabled = loading || saving || needsReload;

  function edit(userId: number, update: (state: UserPermissionState) => UserPermissionState) {
    if (disabled || busy.current || !drafts[userId]) return;
    setError(null);
    setDrafts(current => {
      const draft = current[userId];
      if (!draft) return current;
      return { ...current, [userId]: { ...draft, working: update(draft.working) } };
    });
  }

  async function copyFromUser(userId: number, fromId: number) {
    const target = drafts[userId];
    if (disabled || userId === fromId || !target) return;
    const request = Symbol();
    revision.current = request;
    setLoading(true);
    setError(null);
    try {
      const copy = await readPermissions(fromId, catalog, token);
      if (request !== revision.current) return;
      if (copy === null) {
        setError("O usuário de origem não está mais disponível. O rascunho foi preservado.");
        return;
      }
      edit(userId, () => copyPermissions(copy, target.original, catalog));
    } catch {
      if (request === revision.current) setError("Não foi possível copiar as permissões.");
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }

  async function confirmChanges(write: boolean) {
    if (loading || busy.current || !token || !changes.length) return;
    const request = Symbol();
    revision.current = request;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      // Se a confirmação falhou, Recarregar faz apenas GET. O rascunho continua
      // bloqueado até ser possível distinguir o que foi salvo do que falta.
      const sent = !write || await sendPermissionChanges(changes, token);
      if (request !== revision.current) return;
      const results = await Promise.allSettled(changes.map(async ({ userId, batches }) => {
        const confirmed = await readPermissions(userId, catalog, token);
        return [userId, confirmed && reconcilePermissions(confirmed, batches)] as const;
      }));
      if (request !== revision.current) return;
      const refreshed: Drafts = {};
      for (const result of results) {
        if (result.status === "rejected") continue;
        const [id, draft] = result.value;
        refreshed[id] = draft;
      }
      setDrafts(current => ({ ...current, ...refreshed }));
      const missing = unavailableNotice(refreshed);
      const unconfirmed = results.some(result => result.status === "rejected");
      setNeedsReload(unconfirmed);
      if (unconfirmed) {
        setError(`${missing} Não foi possível confirmar as permissões. Clique em Recarregar para conferir antes de salvar novamente.`.trim());
        return false;
      }
      if (Object.values(refreshed).some(draft => draft && diffPermissions(draft.original, draft.working).length)) {
        setError(`${missing} Há permissões pendentes. Revise as alterações e salve novamente para enviar apenas o que falta.`.trim());
        return false;
      }
      if (missing) {
        setError(missing);
        return false;
      }
      if (!sent) {
        setError("Um pedido falhou, mas a consulta confirmou as permissões solicitadas. Não é necessário reenviar.");
        return false;
      }
      return true;
    } finally {
      if (request === revision.current) {
        busy.current = false;
        setSaving(false);
      }
    }
  }

  function reset() {
    if (disabled) return;
    setError(null);
    for (const id of userIds) {
      const draft = drafts[id];
      if (draft) edit(id, () => draft.original);
    }
  }

  return {
    drafts, loading, saving, disabled, needsReload, error, edit, reset, copyFromUser,
    canSave: !disabled && Boolean(token) && changes.length > 0,
    save: () => confirmChanges(!needsReload),
    reload: () => needsReload ? confirmChanges(false) : load(),
  };
}
