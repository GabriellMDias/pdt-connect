import React, { useMemo, useState } from "react";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import SearchIcon from "@mui/icons-material/Search";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import Layout from "../../../components/Layout";
import { useAuth } from "../../../hooks/useAuth";
import GroupTabs from "./components/GroupTabs";
import ParameterTable from "./components/ParametersTable";
import { useParameters } from "./hooks/useParameters";
import { testEmailSmtp } from "./services/parametersApi";
import type { ParameterListItem } from "./types/parameters";

function matchesSearch(item: ParameterListItem, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  return [
    item.code,
    item.description,
    item.group,
    item.groupName,
    item.type,
    item.scope,
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(q));
}

export default function ParametersPage() {
  const { token } = useAuth();

  const [testEmailTo, setTestEmailTo] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [search, setSearch] = useState("");

  const { state, items, groups, groupKeys, groupLabels, error } = useParameters(token, null);
  const [activeTab, setActiveTab] = useState<string>("");

  React.useEffect(() => {
    if (state !== "success") return;
    if (groupKeys.length && !groupKeys.includes(activeTab)) setActiveTab(groupKeys[0]);
  }, [state, groupKeys, activeTab]);

  const isSearching = search.trim() !== "";
  const currentItems = useMemo(() => groups.get(activeTab) || [], [groups, activeTab]);
  const visibleItems = useMemo(() => {
    const source = isSearching ? items : currentItems;
    return source.filter((item) => matchesSearch(item, search));
  }, [currentItems, isSearching, items, search]);
  const activeGroupLabel = groupLabels.get(activeTab) || (activeTab === "sem_grupo" ? "Sem grupo" : activeTab);

  async function handleTestEmail() {
    const to = testEmailTo.trim();
    const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";

    if (!to) {
      toast.error("Informe um e-mail de destino.", { theme });
      return;
    }

    setTestingEmail(true);
    try {
      await testEmailSmtp(token, to);
      toast.success("E-mail de teste enviado com sucesso.", {
        position: "top-right",
        autoClose: 4000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao enviar e-mail de teste.", {
        position: "top-right",
        autoClose: 6000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme,
      });
    } finally {
      setTestingEmail(false);
    }
  }

  return (
    <Layout title="Parametros">
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
        {state === "loading" && (
          <div className="flex-none rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-600 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-300">
            Atualizando parametros...
          </div>
        )}

        {state === "error" && (
          <div className="flex-none rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            Falha ao carregar parametros{error ? `: ${error}` : "."}
          </div>
        )}

        {(state === "success" || state === "loading") && (
          <>
            <section className="flex-none rounded-lg border border-neutral-200 bg-white/95 p-3 shadow-sm dark:border-white/10 dark:bg-pilar-default-bg2-dark">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="min-w-0 flex-1">
                  <GroupTabs tabs={groupKeys} labels={groupLabels} active={activeTab} onChange={setActiveTab} />
                </div>
                <div className="w-full xl:max-w-sm">
                  <DefaultInput
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar parametro..."
                    aria-label="Buscar parametro"
                    iconLeft={<SearchIcon fontSize="small" />}
                  />
                </div>
              </div>
            </section>

            {groupKeys.length === 0 ? (
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-3 py-8 text-center text-sm text-neutral-500 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-400">
                Nenhum grupo de parametro encontrado.
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
                {!isSearching && activeTab === "email_smtp" && (
                  <div className="flex flex-none flex-col gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800 dark:text-neutral-100">
                        <EmailOutlinedIcon fontSize="small" />
                        Teste de envio SMTP
                      </div>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        Envia um e-mail usando os parametros SMTP salvos.
                      </p>
                    </div>
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end lg:max-w-xl">
                      <div className="min-w-[260px] flex-1">
                        <DefaultInput
                          label="E-mail de destino"
                          type="email"
                          value={testEmailTo}
                          onChange={(e) => setTestEmailTo(e.target.value)}
                          placeholder="destinatario@empresa.com.br"
                        />
                      </div>
                      <DefaultButton
                        type="button"
                        onClick={handleTestEmail}
                        disabled={testingEmail}
                        className="h-[38px] rounded-lg px-3 py-1.5 text-sm"
                      >
                        {testingEmail ? "Enviando..." : "Testar envio"}
                      </DefaultButton>
                    </div>
                  </div>
                )}

                <div className="min-h-0 flex-1 overflow-hidden">
                  <ParameterTable
                    token={token}
                    items={visibleItems}
                    allItems={items}
                    title={isSearching ? "Resultados da busca" : activeGroupLabel}
                    emptyText={
                      isSearching
                        ? "Nenhum parametro encontrado para a busca."
                        : "Nenhum parametro encontrado para este grupo."
                    }
                    showGroupLabel={isSearching}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
