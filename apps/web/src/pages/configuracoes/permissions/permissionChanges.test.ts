import assert from "node:assert/strict";
import test from "node:test";
import { permissionBatches, readPermissions, reconcilePermissions } from "./services/permissionChanges.ts";
import { copyPermissions, diffPermissions, setGlobal } from "./utils.ts";

const catalog = [
  { code: "report", label: "Report", useStorePermission: true },
  { code: "edit", label: "Edit", useStorePermission: false },
];
const grant = (global: boolean, ...stores: number[]) => ({ global, stores });

test("only the API's missing-user response can retire a draft", async t => {
  const responses = [
    Response.json({ userId: 7, permissions: [] }),
    Response.json({ code: "permission_user_not_found" }, { status: 404 }),
    Response.json({ message: "Not Found" }, { status: 404 }),
    new Response("Unavailable", { status: 404 }),
    Response.json({ code: "permission_user_not_found" }, { status: 403 }),
    Response.json({ userId: 8, permissions: [] }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  assert.deepEqual(await readPermissions(7, catalog), { report: grant(false), edit: grant(false) });
  assert.equal(await readPermissions(7, catalog), null);
  await assert.rejects(readPermissions(7, catalog), /HTTP 404/);
  await assert.rejects(readPermissions(7, catalog), /HTTP 404/);
  await assert.rejects(readPermissions(7, catalog), /HTTP 403/);
  await assert.rejects(readPermissions(7, catalog), /divergente/);
});

test("the reserved store is visible in historical links but never selected or sent", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    userId: 7, permissions: catalog.map(({ code }) => ({ code, global: false, stores: [0, 3] })),
  }));
  const original = await readPermissions(7, catalog);
  assert.ok(original);
  assert.deepEqual(original, { report: grant(false, 3), edit: grant(false, 0, 3) });
  const working = { ...original, edit: setGlobal(original.edit, true, false) };
  assert.deepEqual(permissionBatches({ original, working }, catalog, false), [
    { enable: true, permissionsCode: ["edit"], storeId: undefined },
  ]);
});

test("page groups global changes and the modal keeps the original single-code requests", () => {
  const original = { report: grant(false, 1, 2), edit: grant(false, 3) };
  const working = { report: setGlobal(original.report, true, true), edit: setGlobal(original.edit, true, false) };
  const page = permissionBatches({ original, working }, catalog, false);
  assert.deepEqual(page, [
    { enable: true, permissionsCode: ["report", "edit"], storeId: undefined },
    { enable: false, permissionsCode: ["report"], storeId: 1 },
    { enable: false, permissionsCode: ["report"], storeId: 2 },
  ]);
  const modal = permissionBatches({ original, working }, catalog, true);
  assert.deepEqual(modal.filter(batch => batch.enable).map(batch => batch.permissionsCode), [["report"], ["edit"]]);
  assert.deepEqual(setGlobal(working.report, false, true), original.report);
  assert.deepEqual(working.edit.stores, [3]);
});

test("a retry keeps unrelated grants discovered during confirmation and only revokes the missing scope", () => {
  const confirmed = { report: grant(true, 2, 3), edit: grant(true) };
  const draft = reconcilePermissions(confirmed, [
    { enable: true, permissionsCode: ["report"] },
    { enable: false, permissionsCode: ["report"], storeId: 1 },
    { enable: false, permissionsCode: ["report"], storeId: 2 },
  ]);
  assert.deepEqual(confirmed.report, grant(true, 2, 3));
  assert.deepEqual(draft.working, { report: grant(true, 3), edit: grant(true) });
  assert.deepEqual(permissionBatches(draft, catalog, false), [
    { enable: false, permissionsCode: ["report"], storeId: 2 },
  ]);
});

test("a simultaneous global grant does not turn a store retry into a global change", () => {
  const batches = [{ enable: true, permissionsCode: ["report"], storeId: 1 }];
  const draft = reconcilePermissions({ report: grant(true, 2), edit: grant(false) }, batches);
  assert.deepEqual(permissionBatches(draft, catalog, false), batches);
  const confirmed = reconcilePermissions({ report: grant(true, 2, 1), edit: grant(false) }, batches);
  assert.deepEqual(permissionBatches(confirmed, catalog, false), []);
});

test("copy does not queue hidden store grants or erase non-editable links on the target", () => {
  const original = { report: grant(true), edit: grant(false, 3) };
  const source = { report: grant(true, 2), edit: grant(false, 1) };
  const copy = copyPermissions(source, original, catalog);
  assert.deepEqual(diffPermissions(original, copy), []);
  assert.deepEqual(permissionBatches({ original, working: copy }, catalog, false), []);
  const scoped = copyPermissions({ ...source, report: grant(false, 2) }, original, catalog);
  assert.deepEqual(scoped, { report: grant(false, 2), edit: grant(false, 3) });
});
