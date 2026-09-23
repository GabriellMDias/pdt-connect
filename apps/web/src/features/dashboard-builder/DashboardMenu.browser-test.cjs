// Run from apps/web: node src/features/dashboard-builder/DashboardMenu.browser-test.cjs
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");

const harness = `
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { mergeReportLaunchers, useVisibleMenuRoutes } from "../../components/Sidebar/useVisibleMenuRoutes";
const routes = [
  { menuKey: "administrative", label: "Administrativo", children: [{ path: "/static", label: "Estática" }] },
  { menuKey: "settings", label: "Configurações", children: [
    { menuKey: "settings.reports", label: "Relatórios", children: [] },
  ] },
];
const launchers = [
  { id: "r1", label: "Relatório", reportKey: "vendas", parentMenuKey: "administrative",
    iconKey: "assessment", sortOrder: 20, keywords: ["pdf"], path: "/reports/run/r1" },
  { id: "d1", label: "Dashboard A", dashboardKey: "sales-dashboard", parentMenuKey: "administrative",
    iconKey: "analytics", sortOrder: 10, keywords: ["bi"], path: "/dashboards/run/d1" },
  { id: "d2", label: "Dashboard B", dashboardKey: "finance", parentMenuKey: "settings.reports",
    iconKey: "table-chart", sortOrder: 0, keywords: [], path: "/dashboards/run/d2" },
];
window.merged = mergeReportLaunchers(routes, launchers);
window.fetch = async (url) => {
  const path = String(url);
  const item = path.includes("report-launchers/menu")
    ? { id: "loaded-report", label: "Relatório carregado", reportKey: "loaded-report",
        parentMenuKey: "administrative", iconKey: "assessment", sortOrder: 1,
        keywords: [], path: "/reports/run/loaded-report" }
    : { id: "loaded-dashboard", label: "Dashboard carregado", dashboardKey: "loaded-dashboard",
        parentMenuKey: "administrative", iconKey: "analytics", sortOrder: 2,
        keywords: [], path: "/dashboards/run/loaded-dashboard" };
  if (path.includes("dashboard-runtime/menu"))
    await new Promise((resolve) => setTimeout(resolve, 600));
  return new Response(JSON.stringify([item]), { status: 200,
    headers: { "Content-Type": "application/json" } });
};
function MenuHarness() {
  const result = useVisibleMenuRoutes();
  const paths = result.flatMap(function walk(route) {
    return [route.path, ...(route.children ?? []).flatMap(walk)].filter(Boolean);
  });
  return <div id="paths">{paths.join("|")}</div>;
}
createRoot(document.getElementById("root")).render(
  <AuthContext.Provider value={{ token: "simulated", userId: 0, user: null,
    permissions: [], isAuthenticated: true, loginUser: async () => {}, logout: () => {} }}>
    <MemoryRouter><MenuHarness /></MemoryRouter>
  </AuthContext.Provider>
);
`;

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "dashboard-menu-harness.tsx", loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' },
    write: false, logLevel: "warning",
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(() => ({
      administrative: window.merged[0].children.map((item) => ({ path: item.path, keywords: item.keywords, hasIcon: !!item.icon })),
      nested: window.merged[1].children[0].children.map((item) => item.path),
    }));
    assert.deepEqual(result.administrative.map((item) => item.path), [
      "/static", "/dashboards/run/d1", "/reports/run/r1",
    ]);
    assert.ok(result.administrative[1].keywords.includes("dashboard"));
    assert.ok(result.administrative[1].keywords.includes("sales-dashboard"));
    assert.ok(result.administrative[1].hasIcon);
    assert.deepEqual(result.nested, ["/dashboards/run/d2"]);
    await page.waitForFunction(() => document.getElementById("paths")?.textContent.includes("/reports/run/loaded-report"));
    assert.ok(!(await page.$eval("#paths", (node) => node.textContent)).includes("/dashboards/run/loaded-dashboard"));
    await page.waitForFunction(() => document.getElementById("paths")?.textContent.includes("/dashboards/run/loaded-dashboard"));
    assert.deepEqual(errors, []);
    console.info("PASS shared Report/Dashboard menu: menuKey nesting, sort order, icons, keywords, and independent loading.");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
