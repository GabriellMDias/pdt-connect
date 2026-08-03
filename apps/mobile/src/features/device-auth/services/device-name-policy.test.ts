import assert from "node:assert/strict";
import test from "node:test";
import {
  MOBILE_DEVICE_NAME_MAX_LENGTH,
  buildCustomizedDeviceNamePreference,
  buildDeviceRegistrationMetadata,
  buildInitialDeviceNamePreference,
  getDeviceNameValidationError,
  reconcileDeviceNamePreference,
  synchronizePendingDeviceName,
  type DeviceNamePreference,
} from "@/src/features/device-auth/services/device-name-policy";

const NOW = "2026-07-28T12:00:00.000Z";

test("usa o modelo como nome inicial e o envia no cadastro", () => {
  const preference = buildInitialDeviceNamePreference({
    modelName: "Galaxy A15",
    nativeDeviceName: "Telefone",
    fallbackName: "PDT Connect A1B2C3",
    now: NOW,
  });
  const registration = buildDeviceRegistrationMetadata({
    preference,
    modelName: "Galaxy A15",
    fallbackName: "PDT Connect A1B2C3",
  });

  assert.equal(preference.name, "Galaxy A15");
  assert.equal(registration.deviceName, "Galaxy A15");
  assert.equal(registration.deviceModel, "Galaxy A15");
});

test("usa nome nativo e depois fallback quando o modelo não existe", () => {
  assert.equal(
    buildInitialDeviceNamePreference({
      nativeDeviceName: "iPhone de teste",
      fallbackName: "PDT Connect A1B2C3",
      now: NOW,
    }).name,
    "iPhone de teste",
  );
  assert.equal(
    buildInitialDeviceNamePreference({
      fallbackName: "PDT Connect A1B2C3",
      now: NOW,
    }).name,
    "PDT Connect A1B2C3",
  );
});

test("preserva nome personalizado após reinício e mudança do modelo do app", () => {
  const customized = buildCustomizedDeviceNamePreference(
    "Coletor da expedição",
    NOW,
  );
  const reconciled = reconcileDeviceNamePreference({
    current: customized,
    serverName: "PDT Connect",
    applicationName: "PDT Connect",
    modelName: "Modelo novo",
    fallbackName: "PDT Connect A1B2C3",
    now: "2026-07-29T12:00:00.000Z",
  });

  assert.equal(reconciled.name, "Coletor da expedição");
  assert.equal(reconciled.customized, true);
  assert.equal(reconciled.syncPending, true);
});

test("preserva nome válido do servidor e troca somente o legado genérico pelo modelo", () => {
  const serverName = reconcileDeviceNamePreference({
    current: null,
    serverName: "Coletor provisionado",
    applicationName: "PDT Connect",
    modelName: "Moto G84",
    fallbackName: "PDT Connect A1B2C3",
    now: NOW,
  });
  const legacyName = reconcileDeviceNamePreference({
    current: null,
    serverName: "PDT Connect",
    applicationName: "PDT Connect",
    modelName: "Moto G84",
    fallbackName: "PDT Connect A1B2C3",
    now: NOW,
  });

  assert.equal(serverName.name, "Coletor provisionado");
  assert.equal(serverName.syncPending, false);
  assert.equal(legacyName.name, "Moto G84");
  assert.equal(legacyName.syncPending, true);
});

test("salva offline como pendente e sincroniza em uma tentativa futura", async () => {
  let stored: DeviceNamePreference | null =
    buildCustomizedDeviceNamePreference("Caixa 2", NOW);
  let attempts = 0;

  const deferred = await synchronizePendingDeviceName({
    load: async () => stored,
    save: async (preference) => {
      stored = preference;
    },
    updateRemote: async () => {
      attempts += 1;
      throw new Error("offline");
    },
    now: () => "2026-07-28T12:01:00.000Z",
  });
  assert.equal(deferred, "deferred");
  assert.equal(stored?.syncPending, true);

  const synced = await synchronizePendingDeviceName({
    load: async () => stored,
    save: async (preference) => {
      stored = preference;
    },
    updateRemote: async (name) => {
      attempts += 1;
      return { name };
    },
    now: () => "2026-07-28T12:02:00.000Z",
  });
  assert.equal(synced, "synced");
  assert.equal(stored?.syncPending, false);
  assert.equal(attempts, 2);
});

test("rejeita vazio, caracteres de controle e valor acima do limite", () => {
  assert.ok(getDeviceNameValidationError("   "));
  assert.ok(getDeviceNameValidationError("Nome\u0000inválido"));
  assert.ok(
    getDeviceNameValidationError(
      "A".repeat(MOBILE_DEVICE_NAME_MAX_LENGTH + 1),
    ),
  );
  assert.equal(getDeviceNameValidationError("Redmi Note 13"), null);
});
