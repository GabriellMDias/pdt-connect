// src/pages/configuracoes/cadastro/UsersPage.tsx
import { useMemo } from "react";
import { GridForm, type Column, type Id } from "../../../../components/crud/GridForm";
import Layout from "../../../../components/Layout";
import PermissionGate from "../../../../components/PermissionGate";
import { useAuth } from "../../../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../../../services/permission";
import UserForm from "./components/UserForm";
import { useUsersCrud } from "./hooks/useUsersCrud";
import type { ApiUserPayload, User } from "./types";

export default function UsersPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(() => (permissions ?? []) as PermissionBag, [permissions]);

  const { fetchAll, createItem, updateItem, deleteItem, fetchVrMasterUsers } = useUsersCrud(token);

  const columns: Column<User>[] = [
    { key: "id", header: "ID", width: "80px", align: "right", sortable: true },
    { key: "name", header: "Nome", width: "240px", sortable: true },
    { key: "email", header: "E-mail", width: "280px", sortable: true },
    {
      key: "codigoUsuarioVrMaster",
      header: "Codigo Usuario VRMaster",
      width: "190px",
      align: "right",
      sortable: true,
      sortAccessor: (row) => row.codigoUsuarioVrMaster ?? 0,
      render: (row) => row.codigoUsuarioVrMaster ?? "-",
    },
    {
      key: "activeStatus",
      header: "Status",
      width: "110px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.activeStatus ?? true ? 1 : 0),
      render: (row) => ((row.activeStatus ?? true) ? "Ativo" : "Inativo"),
    },
    {
      key: "notifyCostCenterType",
      header: "Notif. Centro Custo",
      width: "160px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.notifyCostCenterType ? 1 : 0),
      render: (row) => (row.notifyCostCenterType ? "Sim" : "Não"),
    },
    {
      key: "recebeNotificacaoAcoesAgendadas",
      header: "Notif. Acoes Agendadas",
      width: "190px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.recebeNotificacaoAcoesAgendadas ? 1 : 0),
      render: (row) => (row.recebeNotificacaoAcoesAgendadas ? "Sim" : "Não"),
    },
  ];

  // Gates considerando admin (userId === 0) e permissões estruturadas
  const isAdmin = userId === 0;

  const canCreate = isAdmin || hasPermission(perms, "users:incluir");
  const canEdit = isAdmin ? () => true : () => hasPermission(perms, "users:editar");
  const canDelete = (row?: User) => {
    if (!row || row.id === 0) return false;
    return isAdmin || hasPermission(perms, "users:excluir");
  };

  const grid = (
    <GridForm<User, ApiUserPayload, ApiUserPayload>
      title=""
      idOf={(u) => u.id}
      columns={columns}
      fetchAll={async () => fetchAll()}
      createItem={(data) => createItem(data)}
      updateItem={(id: Id, data) => updateItem(id, data)}
      deleteItem={(id: Id) => deleteItem(id)}
      renderForm={(p) => <UserForm {...p} fetchVrMasterUsers={fetchVrMasterUsers} />}
      searchPlaceholder="Buscar por nome ou e-mail..."
      exportFileName="usuarios"
      exportTitle="Usuarios"
      defaultSort={{ key: "name", direction: "asc" }}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );

  return (
    <Layout title="Usuários">
      {isAdmin ? grid : <PermissionGate required="users:consultar">{grid}</PermissionGate>}
    </Layout>
  );
}
