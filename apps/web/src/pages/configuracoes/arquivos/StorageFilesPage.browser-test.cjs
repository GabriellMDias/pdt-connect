const assert = require("node:assert/strict");
const { build } = require("esbuild");
const puppeteer = require("../../../../../api/node_modules/puppeteer");

async function main() {
  const mocks = {
    Layout: `import React from 'react';export default ({children})=><main>{children}</main>;`,
    useAuth: `export const useAuth=()=>window.session;`,
    "file-saver": `export const saveAs=async(blob,name)=>{window.downloads.push({name,text:await blob.text()})};`,
    ExportButtons: `export default ()=>null;`,
  };
  const bundle = await build({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Page from './StorageFilesPage';window.root=createRoot(document.getElementById('root'));window.render=()=>window.root.render(<Page key={window.session.userId}/>);window.render();`,
      resolveDir: __dirname,
      loader: "tsx",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    write: false,
    logLevel: "warning",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "synthetic-session-only",
        setup(builder) {
          builder.onResolve(
            { filter: /(?:\/)(Layout|useAuth|ExportButtons)$|^file-saver$/ },
            (args) => ({ path: args.path.split("/").pop(), namespace: "test" }),
          );
          builder.onLoad({ filter: /.*/, namespace: "test" }, (args) => ({
            contents: mocks[args.path],
            loader: "tsx",
            resolveDir: __dirname,
          }));
        },
      },
    ],
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on("request", (request) =>
      request.respond({
        status: 200,
        contentType: "text/html",
        body: '<html><body><div id="root"></div></body></html>',
      }),
    );
    await page.goto("http://storage.test/");
    await page.evaluate(() => {
      window.session = { token: "synthetic", userId: 0, permissions: [] };
      window.downloads = [];
      window.calls = [];
      window.revoked = [];
      window.sequence = 0;
      const entry = (key, name, canManage = true, kind = "file") => ({
        key,
        name,
        kind,
        canManage,
        sizeBytes: kind === "file" ? "20" : null,
        modifiedAt: "2026-10-20T12:00:00Z",
      });
      window.entries = Array.from({ length: 51 }, (_, i) =>
        entry(`id-${i}`, `arquivo-${String(i).padStart(2, "0")}.txt`),
      );
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.revokeObjectURL = (url) => {
        window.revoked.push(url);
        revoke(url);
      };
      window.fetch = async (input, init = {}) => {
        const url = new URL(input, location.href);
        const method = init.method || "GET";
        window.calls.push({
          path: url.pathname,
          query: url.search,
          method,
          auth: init.headers?.Authorization,
        });
        const json = (body, status = 200) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { "Content-Type": "application/json" },
          });
        if (url.pathname === "/api/storage/usage")
          return json({
            measuredAt: new Date().toISOString(),
            mode: "centralized",
            cacheSeconds: 30,
            complete: true,
            domains: [
              {
                name: "extra-uploads",
                bytes: "1048576",
                files: 51,
                available: true,
              },
            ],
            persistentFilesBytes: "1048576",
            databaseBytes: "2097152",
            temporaryBytes: "0",
            additionalFilesBytes: "0",
            localBackupArtifactsBytes: "0",
            totalOccupiedReferenceBytes: "3145728",
            backup: {
              referenceBytes: "3145728",
              note: "A compressão altera o tamanho final.",
            },
          });
        if (url.pathname.endsWith("/config"))
          return json({
            centralized: true,
            maxUploadBytes: 1024,
            areas: ["managed", "sped"],
          });
        if (url.pathname.endsWith("/content")) {
          if (url.searchParams.get("key").endsWith(".png"))
            return new Response("synthetic image");
          return new Response(
            "<script>window.injected=true</script> texto de prévia",
          );
        }
        if (url.pathname.endsWith("/general")) {
          if (method === "POST") {
            const file = init.body.get("file");
            window.entries.unshift(
              entry(`upload-${++window.sequence}`, file.name),
            );
            return json({});
          }
          if (method === "PATCH") {
            const body = JSON.parse(init.body);
            window.entries.find((e) => e.key === body.key).name = body.name;
            return json({});
          }
          if (method === "DELETE") {
            window.entries = window.entries.filter(
              (e) => e.key !== url.searchParams.get("key"),
            );
            return json({});
          }
        }
        const area = url.searchParams.get("area");
        const path = url.searchParams.get("path");
        const q = url.searchParams.get("q") || "";
        const current = Number(url.searchParams.get("page") || 1);
        const source =
          area === "managed"
            ? window.entries
            : path
              ? [entry("folder/origem.txt", "origem.txt", false)]
              : [
                  entry("folder", "folder", false, "directory"),
                  entry("photo.png", "photo.png", false),
                ];
        const filtered = source.filter((e) => e.name.includes(q));
        return json({
          area,
          path,
          items: filtered.slice((current - 1) * 50, current * 50),
          page: current,
          pages: Math.max(1, Math.ceil(filtered.length / 50)),
          total: filtered.length,
          pageSize: 50,
        });
      };
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const click = async (text) => {
      assert.ok(
        await page.evaluate((label) => {
          const button = [...document.querySelectorAll("button")].find(
            (b) => b.textContent.trim() === label && !b.disabled,
          );
          button?.click();
          return !!button;
        }, text),
        `Missing enabled button ${text}`,
      );
    };
    const waitText = (text) =>
      page.waitForFunction(
        (value) => document.body.textContent.includes(value),
        {},
        text,
      );
    await waitText("51 item(ns)");
    assert.equal(await page.$$eval("tbody tr", (rows) => rows.length), 50);
    assert.ok(
      (
        await page.$eval('[aria-label="Espaço ocupado"]', (n) => n.textContent)
      ).includes("2,00 MiB"),
    );
    await click("Próxima");
    await waitText("Página 2 de 2");
    assert.equal(await page.$$eval("tbody tr", (rows) => rows.length), 1);
    await click("Anterior");
    await waitText("Página 1 de 2");
    await click("Visualizar");
    await page.waitForSelector('[role="dialog"] pre');
    assert.ok(
      (await page.$eval("pre", (n) => n.textContent)).includes("<script>"),
    );
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await click("Fechar prévia");
    await click("Baixar");
    await page.waitForFunction(() => window.downloads.length === 1);
    assert.equal(
      (await page.evaluate(() => window.downloads))[0].name,
      "arquivo-00.txt",
    );
    await click("Renomear");
    await page.type('[aria-label="Novo nome"]', "-novo");
    await click("Salvar nome");
    await waitText("Arquivo renomeado.");
    await click("Excluir");
    await waitText("Excluir permanentemente");
    await click("Cancelar");
    assert.equal(
      await page.evaluate(
        () => window.calls.filter((c) => c.method === "DELETE").length,
      ),
      0,
    );
    await click("Excluir");
    await click("Excluir arquivo");
    await waitText("Arquivo excluído.");
    await waitText("50 item(ns)");
    await page.evaluate(() => {
      const input = document.querySelector("input[type=file]");
      const transfer = new DataTransfer();
      transfer.items.add(new File(["sintético"], "novo.txt"));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click("Enviar arquivo");
    await waitText("Arquivo enviado.");
    await waitText("51 item(ns)");
    await page.select('[aria-label="Área de arquivos"]', "sped");
    await waitText("photo.png");
    assert.equal(
      await page.evaluate(() =>
        [...document.querySelectorAll("tbody button")].some((b) =>
          ["Excluir", "Renomear"].includes(b.textContent.trim()),
        ),
      ),
      false,
    );
    await click("Visualizar");
    await page.waitForSelector('[role="dialog"] img');
    await click("Fechar prévia");
    await page.waitForFunction(() => window.revoked.length === 1);
    await click("folder");
    await waitText("origem.txt");
    assert.ok(
      (
        await page.$eval(
          '[aria-label="Caminho da pasta"]',
          (n) => n.textContent,
        )
      ).includes("folder"),
    );
    await page.type('[aria-label="Pesquisar nesta pasta"]', "ausente");
    await click("Pesquisar");
    await waitText("Nenhum arquivo nesta pasta");
    const calls = await page.evaluate(() => window.calls);
    assert.ok(calls.every((c) => c.auth === "Bearer synthetic"));
    assert.ok(calls.every((c) => !c.query.includes("synthetic")));
    await page.evaluate(() => {
      window.session = {
        token: "reader",
        userId: 7,
        permissions: ["storage:consultar"],
      };
      window.render();
    });
    await waitText("51 item(ns)");
    assert.equal(await page.$("input[type=file]"), null);
    assert.equal(
      await page.evaluate(() =>
        [...document.querySelectorAll("tbody button")].some((b) =>
          ["Visualizar", "Baixar", "Excluir", "Renomear"].includes(
            b.textContent.trim(),
          ),
        ),
      ),
      false,
    );
    await page.evaluate(() => {
      window.session = { token: "denied", userId: 8, permissions: [] };
      window.render();
    });
    await waitText("Você não tem permissão");
    assert.deepEqual(errors, []);
    console.info(
      "PASS Storage browser: real table, pagination, search/folders, upload, preview escaping/URL cleanup, download, rename, deletion confirmation, scope restrictions and permissions.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
