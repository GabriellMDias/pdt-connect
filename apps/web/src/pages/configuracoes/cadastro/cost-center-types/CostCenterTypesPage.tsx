import { useMemo } from "react";
import Layout from "../../../../components/Layout";
import { GridForm, type Column, type Id } from "../../../../components/crud/GridForm";
import { useAuth } from "../../../../hooks/useAuth";
import { useCostCenterTypesCrud } from "./hooks/useCostCenterTypesCrud";
import CostCenterTypeRateioForm from "./components/CostCenterTypeRateioForm";
import type { CostCenterType, CreateCostCenterTypePayload, UpdateCostCenterTypePayload } from "./types";
import { toast } from "react-toastify";

export default function CostCenterTypesPage() {
  const { token } = useAuth();

  const { fetchAll, updateItem, createItem, syncFromSnk } = useCostCenterTypesCrud(token);

  const columns: Column<CostCenterType>[] = useMemo(() => [
    { key: "id", header: "ID", width: "80px", align: "right", sortable: true },
    { key: "description", header: "Descrição", width: "340px", sortable: true },
    {
      key: "activeStatus",
      header: "Ativo",
      width: "90px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.activeStatus ? 1 : 0),
      render: (row) => (row.activeStatus ? "Sim" : "Não"),
    },
    { key: "id_costcentertype_vr", header: "ID VR", width: "110px", align: "right", sortable: true },
    {
      key: "useParticipationStore",
      header: "Rateio Loja",
      width: "110px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.useParticipationStore ? 1 : 0),
      render: (row) => (row.useParticipationStore ? "Sim" : "Não"),
    },
    {
      key: "useParticipationCostCenter",
      header: "Rateio CC",
      width: "110px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.useParticipationCostCenter ? 1 : 0),
      render: (row) => (row.useParticipationCostCenter ? "Sim" : "Não"),
    },
    {
      key: "items",
      header: "Itens",
      width: "90px",
      align: "right",
      sortable: true,
      sortAccessor: (row) => row.costCenterTypeItems?.length ?? 0,
      render: (row) => row.costCenterTypeItems?.length ?? 0,
    },
  ], []);

  return (
    <Layout title="Tipos de Centro de Custo">
      <GridForm<CostCenterType, CreateCostCenterTypePayload, UpdateCostCenterTypePayload>
        title=""
        idOf={(row) => row.id}
        columns={columns}
        fetchAll={async () => fetchAll()}
        createItem={(data) => createItem(data)}
        updateItem={(id: Id, data) => updateItem(id, data)}
        deleteItem={async () => console.log("")}
        renderForm={(props) => <CostCenterTypeRateioForm {...props} />}
        searchPlaceholder="Buscar por descrição ou ID..."
        exportFileName="tipos-centro-custo"
        exportTitle="Tipos de Centro de Custo"
        defaultSort={{ key: "description", direction: "asc" }}
        canCreate={true}
        canEdit={true}
        canDelete={false}
        actionsForRow={() => [
          {
            key: "sync-snk",
            label: "Sincronizar tipos (SNK)",
            allowWithoutSelection: true,
            onClick: async () => {
              try {
                await syncFromSnk();
                toast.success("Sincronização com Sankhya concluída.", {
                  position: "top-right",
                  autoClose: 5000,
                  hideProgressBar: false,
                  pauseOnHover: true,
                  draggable: true,
                  theme: "dark",
                });
              } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                toast.error(`Falha ao sincronizar: ${message}`, {
                  position: "top-right",
                  autoClose: 5000,
                  hideProgressBar: false,
                  pauseOnHover: true,
                  draggable: true,
                  theme: "dark",
                });
              }
            },
          },
        ]}
      />
    </Layout>
  );
}
