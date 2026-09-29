import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");
test("registers the administrative catalog and Designer routes", () => {
  const routes = source("../../routes/protectedRoutes.tsx");
  assert.match(routes, /\/configuracoes\/relatorios/);
  assert.match(routes, /\/configuracoes\/relatorios\/:id\/designer/);
  assert.match(routes, /reports:manter/);
});
test("keeps Palette visual-only and exposes Inspector/query/properties modules", () => {
  const palette = source("./components/PaletteInspector.tsx");
  const query = source("./components/ReportQueryModal.tsx");
  const properties = source("./components/PropertiesPanel.tsx");
  const metadata = source("./components/MetadataDialog.tsx");
  const preview = source("./components/ReportPreviewPanel.tsx");
  assert.match(palette, /application\/x-report-component/);
  assert.doesNotMatch(palette, /draggable[^>]+Band/);
  assert.match(query, /@monaco-editor\/react/);
  assert.match(query, /Validar SQL/);
  assert.match(properties, /Font Family/);
  assert.match(properties, /Print When Expression/);
  assert.match(properties, /Format \/ pattern/);
  assert.match(properties, /Transparent/);
  assert.match(metadata, /Opções estáticas \(JSON\)/);
  assert.match(preview, /parameter\.source === "DATA_DICTIONARY"/);
});
test("does not create runtime imports from the reference POC", () => {
  for (const file of [
    "./ReportDesignerPage.tsx",
    "./api.ts",
    "./designer-utils.ts",
  ]) {
    assert.doesNotMatch(
      source(file),
      /poc-report-builder-reference|@poc-report-builder/,
    );
  }
});

test("registers the generic Launcher route and merges server launchers by menuKey", () => {
  const routes = source("../../routes/protectedRoutes.tsx");
  const menu = source("../../components/Sidebar/useVisibleMenuRoutes.ts");
  assert.match(routes, /\/reports\/run\/:launcherId/);
  assert.match(routes, /menuKey: "settings\.reports"/);
  assert.match(routes, /menuKey: "administrative"/);
  assert.match(routes, /menuKey: "stock"/);
  assert.match(menu, /launcher\.parentMenuKey === parentMenuKey/);
  assert.match(menu, /launcherIcon\(launcher\.iconKey\)/);
  assert.match(menu, /left\.sortOrder - right\.sortOrder/);
  assert.match(menu, /reportLaunchersApi/);
  assert.match(menu, /report-launchers:changed/);
});

test("provides a native Launcher editor with controlled menu and icon choices", () => {
  const catalog = source("./ReportCatalogPage.tsx");
  const editor = source("./components/ReportLaunchersDialog.tsx");
  const destinationPicker = source("../launchers/LauncherDestinationPicker.tsx");
  const destinations = source("../launchers/useLauncherDestinations.ts");
  assert.match(catalog, /ReportLaunchersDialog/);
  assert.match(editor, /LauncherDestinationPicker/);
  assert.match(destinations, /launcherMenuTargets/);
  assert.match(destinationPicker, /menuSectionsApi\.create/);
  assert.match(editor, /reportLauncherIcons\.map/);
  assert.match(editor, /parameterPreset/);
  assert.match(editor, /reportLaunchersApi\.(create|update|remove)/);
});

test("keeps Sidebar hooks stable when dynamic children change", () => {
  const item = source("../../components/Sidebar/SidebarItem.tsx");
  assert.match(item, /function isRouteActive/);
  assert.doesNotMatch(item, /some\(.*useIsRouteActive/s);
});

test("uses the shared HTML preview in a script-free sandbox", () => {
  const preview = source("./components/ReportPreviewPanel.tsx");
  const designer = source("./ReportDesignerPage.tsx");
  const launcher = source("./ReportLauncherPage.tsx");
  assert.match(preview, /<iframe/);
  assert.match(preview, /sandbox=""/);
  assert.doesNotMatch(preview, /allow-scripts/);
  assert.match(designer, /<ReportPreviewPanel/);
  assert.match(launcher, /<ReportPreviewPanel/);
});

test("integrates scheduled report e-mail into the existing scheduled actions area", () => {
  const routes = source("../../routes/protectedRoutes.tsx");
  const page = source("./ReportEmailSchedulesPage.tsx");
  const api = source("./api.ts");
  assert.match(routes, /acoesagendadas\/relatorios-email/);
  assert.match(routes, /codeJobs:consultar/);
  assert.match(page, /DAILY_AT/);
  assert.match(page, /DAYS_AGO/);
  assert.match(page, /Relatórios por e-mail/);
  assert.match(page, /reportEmailSchedulesApi\.preview/);
  assert.doesNotMatch(page, /XLSX/);
  assert.match(api, /report-email-schedules/);
});
