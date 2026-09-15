import assert from "node:assert/strict";
import test from "node:test";

import {
  displayUpdateFilename,
  hasDisplayUpdate,
  isTrustedDisplayReleaseUrl,
  parseBuildFromUpdateFilename,
  parseDisplayReleaseMetadata,
  shouldDeleteDisplayUpdateEntry,
  validateDownloadedArtifact,
} from "./display-update-domain.ts";

const apiUrl = "https://connect.example.com/api";
const metadata = {
  product: "pdt-display",
  platform: "android",
  versionName: "1.1.0",
  buildNumber: 11,
  versionCode: 11,
  required: false,
  publishedAt: "2026-09-07T12:00:00.000Z",
  changelog: "Ajustes",
  downloadUrl:
    "https://connect.example.com/api/display-updates/android/public/releases/4/download",
  sha256: "a".repeat(64),
  fileSizeBytes: 1024,
  serverTime: "2026-09-07T12:01:00.000Z",
} as const;

test("detecta atualização exclusivamente pelo versionCode", () => {
  const installed = {
    versionName: "99.0.0",
    versionCode: 10,
    applicationId: "com.example",
  };
  assert.equal(hasDisplayUpdate(installed, metadata), true);
  assert.equal(hasDisplayUpdate({ ...installed, versionCode: 11 }, metadata), false);
});

test("rejeita download fora do PDT Connect e aceita rota pública versionada", () => {
  assert.equal(isTrustedDisplayReleaseUrl(metadata.downloadUrl, apiUrl), true);
  assert.equal(
    isTrustedDisplayReleaseUrl("https://evil.example/app.apk", apiUrl),
    false,
  );
});

test("valida o contrato completo da metadata", () => {
  assert.deepEqual(parseDisplayReleaseMetadata(metadata, apiUrl), metadata);
  assert.equal(
    parseDisplayReleaseMetadata({ ...metadata, versionCode: 12 }, apiUrl),
    null,
  );
  assert.equal(
    parseDisplayReleaseMetadata({ ...metadata, sha256: "invalido" }, apiUrl),
    null,
  );
});

test("valida tamanho e SHA-256 do APK", () => {
  assert.equal(
    validateDownloadedArtifact({
      actualBytes: 1024,
      actualSha256: "a".repeat(64),
      metadata,
    }),
    null,
  );
  assert.equal(
    validateDownloadedArtifact({
      actualBytes: 1023,
      actualSha256: "a".repeat(64),
      metadata,
    }),
    "size_mismatch",
  );
  assert.equal(
    validateDownloadedArtifact({
      actualBytes: 1024,
      actualSha256: "b".repeat(64),
      metadata,
    }),
    "sha256_mismatch",
  );
});

test("gera nome estável e recupera o build", () => {
  const filename = displayUpdateFilename(metadata);
  assert.equal(filename, "pdt-display-1.1.0+11-aaaaaaaaaaaa.apk");
  assert.equal(parseBuildFromUpdateFilename(filename), 11);
  assert.equal(parseBuildFromUpdateFilename("arquivo.apk.part"), null);
});

test("limpeza preserva a APK validada e remove parciais ou versões antigas", () => {
  const ready = displayUpdateFilename(metadata);
  assert.equal(shouldDeleteDisplayUpdateEntry(ready, ready), false);
  assert.equal(shouldDeleteDisplayUpdateEntry(`${ready}.part`, ready), true);
  assert.equal(
    shouldDeleteDisplayUpdateEntry(
      "pdt-display-1.0.0+10-bbbbbbbbbbbb.apk",
      ready,
    ),
    true,
  );
});
