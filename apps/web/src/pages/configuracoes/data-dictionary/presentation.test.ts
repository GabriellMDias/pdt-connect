import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("registra o Dicionário em Configurações com as permissões administrativas", () => {
  const routes = source("../../../routes/protectedRoutes.tsx");
  assert.match(routes, /\/configuracoes\/dicionario-de-dados/);
  assert.match(routes, /data-dictionary:consultar/);
  assert.match(routes, /data-dictionary:manter/);
});

test("expõe o fluxo de introspecção, preview e confirmação explícita", () => {
  const modal = source("./IntrospectionImportModal.tsx");
  const api = source("./api.ts");
  assert.match(modal, /Ler estrutura/);
  assert.match(modal, /Relações detectadas/);
  assert.match(modal, /Confirmar importação/);
  assert.match(api, /introspection\/preview/);
  assert.match(api, /entities\/import/);
});

test("apresenta identidade física somente leitura e edita apenas metadados", () => {
  const editor = source("./DataDictionaryEntityEditor.tsx");
  const fieldModal = source("./FieldEditModal.tsx");
  assert.match(editor, /Definido no schema.prisma/);
  assert.match(editor, /Dialog open={editingEntity}/);
  assert.match(fieldModal, /field.sensitive \? false : visible/);
  assert.match(editor, /Relações/);
});
