import { useCallback, useMemo, useState } from "react";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import { toast } from "react-toastify";

import {
  GridForm,
  type Column,
  type Id,
} from "../../../../components/crud/GridForm";
import { IconButton } from "../../../../components/crud/primitives";
import DefaultCheckbox from "../../../../components/inputs/DefaultCheckbox";
import DefaultInput from "../../../../components/inputs/DefaultInput";
import { fieldControlBaseClass } from "../../../../components/inputs/styles";
import Layout from "../../../../components/Layout";
import PermissionGate from "../../../../components/PermissionGate";
import { useAuth } from "../../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../../services/permission";
import {
  spedRulesApi,
  type SpedAnalysisGroup,
} from "../../../fiscal/obrigacoes/spedRulesApi";

type CreateSpedAnalysisGroupPayload = {
  code: string;
  name: string;
  description?: string;
  active: boolean;
  sortOrder: number;
};

type UpdateSpedAnalysisGroupPayload = {
  name: string;
  description?: string;
  active: boolean;
  sortOrder: number;
};

export default function SpedAnalysisGroupsPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const isAdmin = userId === 0;
  const canEdit = isAdmin || hasPermission(perms, "sped:editarRegras");
  const canView = isAdmin || hasPermission(perms, "sped:consultarRegras");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [groupsCache, setGroupsCache] = useState<SpedAnalysisGroup[]>([]);

  const fetchAll = useCallback(async () => {
    void refreshVersion;
    const groups = await spedRulesApi.listGroups(token);
    setGroupsCache(groups);
    return groups;
  }, [refreshVersion, token]);

  const columns = useMemo<Column<SpedAnalysisGroup>[]>(
    () => [
      {
        key: "id",
        header: "ID",
        width: "80px",
        align: "right",
        sortable: true,
      },
      { key: "code", header: "Código", width: "160px", sortable: true },
      { key: "name", header: "Nome", width: "260px", sortable: true },
      {
        key: "active",
        header: "Ativo",
        width: "100px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.active ? 1 : 0),
        render: (row) => (row.active ? "Sim" : "Não"),
      },
      {
        key: "sortOrder",
        header: "Ordem",
        width: "100px",
        align: "right",
        sortable: true,
      },
      {
        key: "rulesCount",
        header: "Total",
        width: "110px",
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.rulesCount,
      },
      {
        key: "configurableRulesCount",
        header: "Configuráveis",
        width: "140px",
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.configurableRulesCount,
      },
      {
        key: "fixedRulesCount",
        header: "Fixas",
        width: "110px",
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.fixedRulesCount,
      },
      {
        key: "customizationSupport",
        header: "Suporte",
        width: "170px",
        sortable: true,
        sortAccessor: (row) => supportLabel(row.customizationSupport),
        render: (row) => supportLabel(row.customizationSupport),
      },
      {
        key: "updatedAt",
        header: "Atualizado em",
        width: "180px",
        sortable: true,
        sortAccessor: (row) => new Date(row.updatedAt).getTime(),
        render: (row) => formatDateTime(row.updatedAt),
      },
    ],
    [],
  );

  const grid = (
    <GridForm<
      SpedAnalysisGroup,
      CreateSpedAnalysisGroupPayload,
      UpdateSpedAnalysisGroupPayload
    >
      title=""
      idOf={(group) => group.id}
      columns={columns}
      fetchAll={fetchAll}
      createItem={async (payload) => {
        await spedRulesApi.createGroup(payload, token);
        toast.success("Grupo de análises SPED criado.");
      }}
      updateItem={async (id: Id, payload) => {
        const numericId = Number(id);
        await spedRulesApi.updateGroup(
          numericId,
          {
            name: payload.name,
            description: payload.description,
            sortOrder: payload.sortOrder,
            reason: "Grupo atualizado pela tela de cadastro",
          },
          token,
        );

        const current = groupsCache.find((group) => group.id === numericId);
        if (!current || current.active !== payload.active) {
          await spedRulesApi.updateGroupActive(
            numericId,
            payload.active,
            payload.active
              ? "Grupo ativado pela tela de cadastro"
              : "Grupo inativado pela tela de cadastro",
            token,
          );
        }

        toast.success("Grupo de análises SPED atualizado.");
      }}
      deleteItem={async (id: Id) => {
        const result = await spedRulesApi.deleteGroup(Number(id), token);
        toast.success(
          result.archived
            ? "Grupo arquivado para preservar histórico e vínculos existentes."
            : "Grupo excluído.",
        );
      }}
      renderForm={(props) => <SpedAnalysisGroupForm {...props} />}
      searchPlaceholder="Buscar por código, nome ou descrição..."
      exportFileName="grupos-analises-sped"
      exportTitle="Grupos Análises SPED"
      defaultSort={{ key: "sortOrder", direction: "asc" }}
      canCreate={canEdit}
      canEdit={canEdit}
      canDelete={canEdit}
      actionsForRow={(row) =>
        row
          ? [
              {
                key: "toggle-active",
                label: row.active ? "Inativar grupo" : "Ativar grupo",
                disabled: !canEdit,
                onClick: async (selected) => {
                  await spedRulesApi.updateGroupActive(
                    selected.id,
                    !selected.active,
                    !selected.active
                      ? "Grupo ativado pela tela de cadastro"
                      : "Grupo inativado pela tela de cadastro",
                    token,
                  );
                  toast.success(
                    !selected.active ? "Grupo ativado." : "Grupo inativado.",
                  );
                  setRefreshVersion((value) => value + 1);
                },
              },
            ]
          : []
      }
    />
  );

  return (
    <Layout title="Grupos Análises SPED">
      {canView ? (
        grid
      ) : (
        <PermissionGate required="sped:consultarRegras">{grid}</PermissionGate>
      )}
    </Layout>
  );
}

function SpedAnalysisGroupForm({
  initial,
  onCancel,
  onSubmit,
  submitting,
  isEdit,
  maySubmit,
}: {
  initial?: Partial<SpedAnalysisGroup>;
  onCancel: () => void;
  onSubmit: (
    payload: CreateSpedAnalysisGroupPayload | UpdateSpedAnalysisGroupPayload,
    id?: Id,
  ) => Promise<void>;
  submitting: boolean;
  isEdit: boolean;
  maySubmit: boolean;
}) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? 0));

  const sortOrderNumber = Number(sortOrder);
  const disabled =
    submitting ||
    !maySubmit ||
    !name.trim() ||
    (!isEdit && !code.trim()) ||
    !Number.isInteger(sortOrderNumber) ||
    sortOrderNumber < 0;

  return (
    <form
      className="space-y-4 text-neutral-800 dark:text-neutral-100"
      onSubmit={async (event) => {
        event.preventDefault();
        if (disabled) return;

        const payload = {
          name: name.trim(),
          description: description.trim() || undefined,
          active,
          sortOrder: sortOrderNumber,
        };

        await onSubmit(
          isEdit
            ? payload
            : {
                ...payload,
                code: code.trim(),
              },
          initial?.id,
        );
      }}
    >
      <div className="flex items-center gap-3 pt-2">
        <IconButton
          variant="default"
          onClick={onCancel}
          disabled={submitting}
          title="Cancelar"
          className="cursor-pointer"
        >
          <ChevronLeftIcon />
        </IconButton>

        <button
          className="cursor-pointer rounded-xl border border-pilar-green bg-pilar-green px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-pilar-green/90 disabled:cursor-not-allowed disabled:opacity-50"
          type="submit"
          disabled={disabled}
          title={isEdit ? "Salvar alterações" : "Cadastrar"}
        >
          {isEdit ? "Salvar alterações" : "Cadastrar"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <DefaultInput
            label="Código"
            value={code}
            disabled={submitting || isEdit}
            placeholder="c170"
            onChange={(event) => setCode(event.target.value)}
          />
        </div>
        <div className="lg:col-span-5">
          <DefaultInput
            label="Nome"
            value={name}
            disabled={submitting}
            placeholder="C170"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="lg:col-span-2">
          <DefaultInput
            label="Ordem"
            type="number"
            min={0}
            value={sortOrder}
            disabled={submitting}
            onChange={(event) => setSortOrder(event.target.value)}
          />
        </div>
        <DefaultCheckbox
          className="lg:col-span-2"
          checked={active}
          disabled={submitting}
          onChange={(event) => setActive(event.target.checked)}
          label="Grupo ativo"
        />
        <label className="block lg:col-span-12">
          <span className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Descrição
          </span>
          <textarea
            className={`${fieldControlBaseClass} min-h-24`}
            value={description}
            disabled={submitting}
            placeholder="Descrição do agrupamento de análises SPED"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
      </div>
    </form>
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function supportLabel(value: SpedAnalysisGroup["customizationSupport"]) {
  switch (value) {
    case "CONFIGURABLE":
      return "Configurável";
    case "METADATA_ONLY":
      return "Metadados";
    default:
      return "-";
  }
}
