import assert from "node:assert/strict";
import test from "node:test";
import { getParameter, listParameters, patchParameter } from "./parametersApi.ts";
import { jsonEditorText, validJsonText } from "./parameterJson.ts";
import { numericParameterText } from "./parameterNumbers.ts";
import { isSecretPlaceholder, isSensitiveParameter } from "./parameterSecrets.ts";

const code = "SYN_BOTH";
const path = "/api/parameters/" + code;

test("the password editor covers all protected codes and keeps legacy name detection", () => {
  for (const name of [
    "SMTP_PASSWORD", "WEATHER_API_KEY", "sankhya.password", "sankhya.client_secret",
    "sankhya.x-token", "backup.gdrive.client_secret", "backup.gdrive.refresh_token",
    "SYN_SENHA", "synthetic.access-key", "SYN_APIKEY",
  ]) assert.equal(isSensitiveParameter(name), true, name);
  for (const name of ["sankhya.username", "backup.gdrive.client_id", "SMTP_HOST", "SYN_TEXT"]) {
    assert.equal(isSensitiveParameter(name), false, name);
  }
  for (const value of ["********", " ******** ", "\t********\n"]) {
    assert.equal(isSecretPlaceholder(value), true);
  }
  for (const value of [null, "", "*******", "*********", "***fixture***"]) {
    assert.equal(isSecretPlaceholder(value), false);
  }
});

test("invalid store IDs cannot become a global request during serialization", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  for (const storeId of [0, -1, 1.5, NaN, Infinity, 2147483648]) {
    await assert.rejects(listParameters(null, storeId), /loja válida/);
    await assert.rejects(getParameter(null, code, storeId), /loja válida/);
    await assert.rejects(patchParameter(null, code, "example", storeId), /loja válida/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("the client selects a store in the GET query and only in the PATCH body", async t => {
  const calls: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push([url, body]);
    return Response.json({ code, source: body?.storeId ? "STORE" : "GLOBAL", value: "example" });
  });
  await getParameter(null, code, 9101);
  await patchParameter(null, code, "example", 9101);
  await patchParameter(null, code, "example");
  assert.deepEqual(calls, [
    [path + "?storeId=9101", undefined],
    [path, { value: "example", storeId: 9101 }],
    [path, { value: "example" }],
  ]);
});

test("only a confirmed missing value permits initializing the editor", async t => {
  const absent = { code: "parameter_value_not_set" };
  const responses = [
    Response.json(absent, { status: 404 }),
    Response.json({ code, value: null, source: "GLOBAL" }),
    new Response("Not Found", { status: 404 }),
    Response.json(absent, { status: 403 }),
    Response.json({ code: "OTHER", source: "STORE", value: "example" }),
    Response.json({ code, source: "GLOBAL" }),
    Response.json({ code, source: "STORE" }),
    Response.json({ code, source: "GLOBAL", value: "example" }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  const read = () => getParameter(null, code, 9101);
  assert.equal(await read(), null);
  assert.deepEqual(await read(), { code, value: null, source: "GLOBAL" });
  await assert.rejects(read(), /HTTP 404/);
  await assert.rejects(read(), /HTTP 403/);
  await assert.rejects(read(), /incompatível/);
  await assert.rejects(read(), /incompatível/);
  await assert.rejects(patchParameter(null, code, "example", 9101), /incompatível/);
  await assert.rejects(patchParameter(null, code, "example", 9101), /escopo/);
});

test("a stored JSON error is recoverable only with an explicit conflict and a valid source", async t => {
  const issue = "parameter_invalid_json";
  const conflict = (source: string | null) => Response.json({ code: issue, source }, { status: 409 });
  const responses = [
    conflict("GLOBAL"), conflict("STORE"), conflict(null), conflict("OTHER"), conflict("STORE"),
    Response.json({ code: "other", source: "GLOBAL" }, { status: 409 }),
    Response.json({ code: issue, source: "GLOBAL" }, { status: 404 }),
    new Response("Server error", { status: 500 }),
    ...[1, 2].map(() => Response.json({ code, source: "STORE", value: null, valueError: issue })),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  const read = () => getParameter(null, code, 9101);
  for (const source of ["GLOBAL", "STORE"]) {
    assert.deepEqual(await read(), { code, source, value: null, valueError: issue });
  }
  await assert.rejects(read(), /HTTP 409/);
  await assert.rejects(read(), /HTTP 409/);
  await assert.rejects(getParameter(null, code), /HTTP 409/);
  await assert.rejects(read(), /HTTP 409/);
  await assert.rejects(read(), /HTTP 404/);
  await assert.rejects(read(), /HTTP 500/);
  await assert.rejects(read(), /incompatível/);
  await assert.rejects(patchParameter(null, code, "null", 9101), /incompatível/);
});

test("the list accepts the diagnostic only on an invalid JSON entry with a matching scope", async t => {
  const bad = { code, type: "JSON", value: null, source: "GLOBAL", valueError: "parameter_invalid_json" };
  const responses = [
    {}, { source: "STORE" }, { source: null }, { source: "STORE" }, { type: "BOOL" },
    { valueError: "other" }, { value: "unexpected" },
  ].map(change => Response.json([{ ...bad, ...change }]));
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  assert.deepEqual(await listParameters(null), [bad]);
  assert.deepEqual(await listParameters(null, 9101), [{ ...bad, source: "STORE" }]);
  for (let i = 0; i < 5; i++) await assert.rejects(listParameters(null), /incompatível/);
});

test("editing JSON preserves the type of every scalar and keeps absence and malformed content blank", () => {
  for (const value of [null, true, false, 0, 2.5, "", "false", "null", "0", "{}", [], { nested: [false] }]) {
    const text = jsonEditorText({ value, source: "STORE" });
    assert.equal(validJsonText(text), true);
    assert.deepEqual(JSON.parse(text), value);
  }
  assert.equal(jsonEditorText({ value: null, source: null }), "");
  assert.equal(jsonEditorText({ value: null, source: "GLOBAL", valueError: "parameter_invalid_json" }), "");
  for (const text of ["", " ", "{", "tru", "01", null, false]) assert.equal(validJsonText(text), false);
});

test("a stored integer error belongs to an INT definition and to its effective source", async t => {
  const issue = "parameter_invalid_integer";
  const row = { code, type: "INT", value: null, source: "GLOBAL", valueError: issue };
  const responses = [
    Response.json([row]),
    Response.json([{ ...row, type: "JSON" }]),
    Response.json([{ ...row, valueError: "parameter_invalid_json" }]),
    Response.json({ code: issue, source: "STORE" }, { status: 409 }),
    Response.json({ code: issue, source: null }, { status: 409 }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  assert.deepEqual(await listParameters(null), [row]);
  await assert.rejects(listParameters(null), /incompatível/);
  await assert.rejects(listParameters(null), /incompatível/);
  assert.deepEqual(await getParameter(null, code, 9101), {
    code, source: "STORE", value: null, valueError: issue,
  });
  await assert.rejects(getParameter(null, code, 9101), /HTTP 409/);
});

test("the integer editor keeps exact inputs and rejects rounding, underflow and incomplete text", () => {
  for (const text of ["0", "-0", "007", "1.0", "1.23e2", "90071992547409910e-1",
    "9007199254740991", "-9007199254740991", ".50E+1", "0e-9999"]) {
    assert.equal(numericParameterText("INT", text), text);
  }
  for (const value of ["", " ", "-", ".", "1e-", "1.3", "1.00000000000000001",
    "9007199254740992", "-9007199254740992", "9007199254740990.5", "1e-9999",
    "90071992547409909e-1", "Infinity", "4".repeat(4096) + "x", 7, null]) {
    assert.equal(numericParameterText("INT", value), null);
  }
});

test("the decimal editor retains leading and trailing zeros and never converts a draft into a number", () => {
  const text = "-0012345678901234567890.000000000000000000012300";
  assert.equal(numericParameterText("DECIMAL", text), text);
  assert.equal(numericParameterText("DECIMAL", text.replace(".", ",")), text);
  assert.equal(numericParameterText("DECIMAL", " 007 "), "007");
  for (const value of ["", " ", "1.", "2,", "1.234,00", "0x2a", "1e3", "abc", 1.2, null]) {
    assert.equal(numericParameterText("DECIMAL", value), null);
  }
});
