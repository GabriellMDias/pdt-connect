import assert from "node:assert/strict";
import test from "node:test";

import {
  canStartDisplayUpdateCheck,
  DisplayUpdateSingleFlight,
  telemetryStateForUpdaterPhase,
} from "./display-update-machine.ts";

test("checagem não concorre com download, validação, APK pronta ou instalador", () => {
  for (const phase of [
    "DOWNLOADING",
    "VALIDATING",
    "READY_TO_INSTALL",
    "OPENING_INSTALLER",
  ] as const) {
    assert.equal(canStartDisplayUpdateCheck(phase), false, phase);
  }
});

test("release já apresentada não abre outro fluxo de descoberta", () => {
  assert.equal(canStartDisplayUpdateCheck("AVAILABLE"), false);
  assert.equal(canStartDisplayUpdateCheck("PERMISSION_REQUIRED"), false);
});

test("idle, erro e adiamento permitem uma futura checagem", () => {
  assert.equal(canStartDisplayUpdateCheck("IDLE"), true);
  assert.equal(canStartDisplayUpdateCheck("ERROR"), true);
  assert.equal(canStartDisplayUpdateCheck("DEFERRED"), true);
});

test("single-flight impede duas verificações simultâneas", () => {
  const gate = new DisplayUpdateSingleFlight();
  assert.equal(gate.tryStart("CHECK"), true);
  assert.equal(gate.tryStart("CHECK"), false);
  gate.finish("CHECK");
  assert.equal(gate.tryStart("CHECK"), true);
});

test("single-flight impede checagem e segundo download durante build 15", () => {
  const gate = new DisplayUpdateSingleFlight();
  assert.equal(gate.tryStart("DOWNLOAD", 15), true);
  assert.deepEqual(gate.snapshot(), { kind: "DOWNLOAD", versionCode: 15 });
  assert.equal(gate.tryStart("CHECK"), false);
  assert.equal(gate.tryStart("DOWNLOAD", 15), false);
  assert.equal(gate.tryStart("DOWNLOAD", 16), false);
  gate.finish("DOWNLOAD", 14);
  assert.notEqual(gate.snapshot(), null);
  gate.finish("DOWNLOAD", 15);
  assert.equal(gate.snapshot(), null);
});

test("estados detalhados preservam a telemetria compatível com a API", () => {
  assert.equal(telemetryStateForUpdaterPhase("CHECKING"), "IDLE");
  assert.equal(telemetryStateForUpdaterPhase("DEFERRED"), "IDLE");
  assert.equal(telemetryStateForUpdaterPhase("VALIDATING"), "DOWNLOADING");
  assert.equal(telemetryStateForUpdaterPhase("READY_TO_INSTALL"), "READY");
  assert.equal(telemetryStateForUpdaterPhase("OPENING_INSTALLER"), "READY");
});
