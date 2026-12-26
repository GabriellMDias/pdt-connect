import CloseIcon from "@mui/icons-material/Close";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import SaveIcon from "@mui/icons-material/Save";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import MultiSelect, { type Option } from "../inputs/MultiSelect";
import { usePermissionOptions } from "../../pages/configuracoes/permissions/hooks/usePermissionsData";
import { usePermissionEditor } from "../../pages/configuracoes/permissions/hooks/usePermissionEditor";
import { isEqualPerm, preservedStoresNotice, setGlobal } from "../../pages/configuracoes/permissions/utils";

type Props = {
  open: boolean;
  title: string;
  token: string | null;
  currentUserId: number | null;
  requiredPermissions: string[];
  onClose: () => void;
};

function normalizeStoreIds(value: Array<string | number>) {
  return Array.from(
    new Set(
      value
        .map((storeId) => Number(storeId))
        .filter((storeId) => Number.isInteger(storeId) && storeId !== 0),
    ),
  );
}

export default function ScreenPermissionsModal({
  open,
  title,
  token,
  currentUserId,
  requiredPermissions,
  onClose,
}: Props) {
  const { users, stores, catalog, loading: loadingOptions, error: optionsError } = usePermissionOptions(token, open);
  const [userQuery, setUserQuery] = useState("");
  const userIds = useMemo(() => users.map(user => user.id), [users]);

  const entries = useMemo(
    () => [...new Set(requiredPermissions)].map((code) => {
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

  const editor = usePermissionEditor({ userIds, catalog: entries, token, screen: { currentUserId } });
  const { saving, needsReload } = editor;
  const awaitingGrants = users.length > 0 && editor.drafts[users[0].id] === undefined && !editor.error;
  const loading = loadingOptions || editor.loading || awaitingGrants;
  const error = optionsError ?? editor.error;

  useEffect(() => { if (open) setUserQuery(""); }, [open]);

  function toggleGlobal(userId: number, code: string, byStore: boolean) {
    editor.edit(userId, previous => ({
      ...previous,
      [code]: setGlobal(previous[code], !previous[code].global, byStore),
    }));
  }

  function setStoreIds(userId: number, code: string, storeIds: Array<string | number>) {
    editor.edit(userId, previous => ({
      ...previous,
      [code]: { ...previous[code], stores: normalizeStoreIds(storeIds) },
    }));
  }

  async function save() {
    if (await editor.save()) toast.success("Permissões da tela atualizadas.");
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

          {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200">{error}</p>}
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
                    const draft = editor.drafts[user.id];
                    if (!draft) return null;
                    const locked = user.id === currentUserId || user.id === 0;
                    return (
                      <tr key={user.id} className="border-t border-neutral-200 align-top dark:border-white/10">
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="font-medium text-neutral-800 dark:text-neutral-100">{user.name}</div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">{user.email}{locked ? " · não editável nesta tela" : ""}</div>
                        </td>
                        {entries.map((entry) => {
                          const value = draft.working[entry.code];
                          // A rota pode trocar os códigos antes do efeito que recarrega a grade.
                          if (!value) return <td key={entry.code} />;
                          const checked = value.global;
                          const selectedStores = value.stores;
                          const changed = !isEqualPerm(draft.original[entry.code], value);
                          return (
                            <td key={entry.code} className="px-4 py-3">
                              <div className="space-y-2">
                                <label className="flex items-center justify-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-300">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={locked || editor.disabled}
                                    onChange={() => toggleGlobal(user.id, entry.code, entry.useStorePermission)}
                                    className="h-4 w-4 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed"
                                    aria-label={`${entry.label} global para ${user.name}`}
                                  />
                                  Global
                                </label>
                                {changed && (
                                  <span className="block text-center text-xs text-sky-700 dark:text-sky-300">Alterado</span>
                                )}
                                {entry.useStorePermission && !checked && (
                                  <MultiSelect
                                    options={storeOptions}
                                    value={selectedStores}
                                    onChange={(values) => setStoreIds(user.id, entry.code, values)}
                                    placeholder="Selecione as lojas"
                                    disabled={locked || editor.disabled || storeOptions.length === 0}
                                    searchable
                                    showSelectAll={storeOptions.length > 1}
                                    clearable
                                    maxMenuHeight={180}
                                  />
                                )}
                                {entry.useStorePermission && checked && (
                                  <span className="block text-center text-[11px] text-emerald-700 dark:text-emerald-300">Todas as lojas</span>
                                )}
                                {!entry.useStorePermission && selectedStores.length > 0 && (
                                  <p className="text-center text-xs text-neutral-600 dark:text-neutral-300">
                                    {preservedStoresNotice(selectedStores)}
                                  </p>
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
          {(needsReload || (editor.error && !Object.keys(editor.drafts).length)) && (
            <button type="button" onClick={() => void editor.reload()} disabled={saving}
              className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">
              Recarregar
            </button>
          )}
          <button type="button" onClick={() => void save()} disabled={loading || !editor.canSave} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
            <SaveIcon fontSize="small" /> {saving ? "Salvando..." : "Salvar permissões"}
          </button>
        </div>
      </div>
    </div>
  );
}
