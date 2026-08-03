import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  hasPermission,
  platformLabel,
  registrationSourceLabel,
  statusLabel,
} from "./presentation.ts";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const listPage = readFileSync(
  resolve(currentDirectory, "MobileDevicesPage.tsx"),
  "utf8",
);
const detailPage = readFileSync(
  resolve(currentDirectory, "MobileDeviceDetailsPage.tsx"),
  "utf8",
);
const api = readFileSync(resolve(currentDirectory, "api.ts"), "utf8");
const actionModal = readFileSync(
  resolve(currentDirectory, "DeviceActionModal.tsx"),
  "utf8",
);
const transmissionsPanel = readFileSync(
  resolve(
    currentDirectory,
    "../mobile-sync-logs/DeviceTransmissionLogsPanel.tsx",
  ),
  "utf8",
);
const routes = readFileSync(
  resolve(currentDirectory, "../../../routes/protectedRoutes.tsx"),
  "utf8",
);

test("agrupa as telas mobile em um submenu único no sidebar", () => {
  assert.match(
    routes,
    /label: "Mobile",[\s\S]*?children: \[[\s\S]*?path: "\/configuracoes\/mobile\/dispositivos"[\s\S]*?path: "\/configuracoes\/mobile\/logs"[\s\S]*?path: "\/configuracoes\/mobile\/releases"/,
  );
});

test("apresenta nome, plataforma, origem e status com semântica administrativa", () => {
  assert.equal(statusLabel("ACTIVE"), "Ativo");
  assert.equal(statusLabel("REVOKED"), "Revogado");
  assert.equal(platformLabel("android"), "Android");
  assert.equal(registrationSourceLabel("automatic"), "Automático");
});

test("menu e detalhe exigem a permissão de consulta", () => {
  assert.match(routes, /path: "\/configuracoes\/mobile\/dispositivos"/);
  assert.match(routes, /path: "\/configuracoes\/mobile\/dispositivos\/:id"/);
  assert.ok(
    routes.match(/requiredPermissions: \["mobile-devices:consultar"\]/g)
      ?.length === 2,
  );
  assert.equal(hasPermission([], 0, "mobile-devices:consultar"), true);
  assert.equal(hasPermission([], 10, "mobile-devices:consultar"), false);
  assert.equal(
    hasPermission(
      [
        {
          code: "mobile-devices:consultar",
          global: false,
          stores: [1],
        },
      ],
      10,
      "mobile-devices:consultar",
    ),
    true,
  );
});

test("listagem envia todos os filtros e usa paginação e ordenação server-side", () => {
  for (const filter of [
    "name",
    "identifier",
    "status",
    "storeIds",
    "platform",
    "appVersion",
    "registrationSource",
    "lastSeenFrom",
    "lastSeenTo",
    "lastSyncFrom",
    "lastSyncTo",
  ]) {
    assert.ok(api.includes(filter), `Filtro ausente no contrato: ${filter}`);
  }
  assert.match(listPage, /disableLocalSort/);
  assert.match(listPage, /PaginationBar/);
  assert.match(listPage, /ContentLoader/);
  assert.match(listPage, /Nenhum dispositivo encontrado/);
  assert.match(listPage, /installationIdMasked/);
  assert.match(listPage, /row\.name \|\| "Dispositivo sem nome"/);
  assert.match(listPage, /grid-cols-1/);
});

test("detalhe cobre lojas, credenciais, auditoria e transmissões incorporadas", () => {
  for (const label of [
    "Resumo",
    "Lojas autorizadas",
    "Credenciais",
    "Auditoria",
    "Transmissões",
  ]) {
    assert.ok(detailPage.includes(label), `Aba ausente: ${label}`);
  }
  assert.match(detailPage, /device\.installationIdMasked/);
  assert.match(detailPage, /navigator\.clipboard\.writeText\(device\.installationId\)/);
  assert.match(
    detailPage,
    /deviceInstallationId=\{device\.installationId\}/,
  );
  assert.match(transmissionsPanel, /mobile_event_receipts\.device_id/);
  assert.match(transmissionsPanel, /deviceInstallationId/);
  assert.match(transmissionsPanel, /useEffect/);
  assert.match(transmissionsPanel, /PaginationBar/);
  assert.match(transmissionsPanel, /TransmissionLogDetailsModal/);
  assert.doesNotMatch(detailPage, /window\.(alert|confirm|prompt)/);
  assert.doesNotMatch(actionModal, /window\.(alert|confirm|prompt)/);
  assert.doesNotMatch(detailPage, />Tudo</);
});

test("ações administrativas usam permissões próprias, justificativa e revisão otimista", () => {
  for (const permission of [
    "mobile-devices:administrar",
    "mobile-device-sessions:revogar",
  ]) {
    assert.ok(
      detailPage.includes(permission),
      `Permissão ausente na apresentação: ${permission}`,
    );
  }
  for (const action of [
    "Alterar lojas autorizadas",
    "Revogar dispositivo",
    "Autorizar dispositivo",
    "Encerrar sessões do dispositivo",
  ]) {
    assert.ok(detailPage.includes(action), `Ação ausente: ${action}`);
  }
  for (const endpoint of [
    "/stores",
    "/revoke",
    "/authorize",
    "/sessions/revoke",
  ]) {
    assert.ok(api.includes(endpoint), `Endpoint ausente no client: ${endpoint}`);
  }
  assert.match(api, /expectedAuthorizationRevision/);
  assert.match(actionModal, /Justificativa/);
  assert.match(actionModal, /AUTORIZAR/);
  assert.match(detailPage, /cause\.status === 409/);
});
