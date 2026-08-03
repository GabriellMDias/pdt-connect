import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  artifactFilename,
  compareReleaseVersion,
  gradlePreflightTaskArguments,
  missingSigningProperties,
  normalizeFingerprint,
  parseAaptBadging,
  parseApkSignerOutput,
  parseJavaMajor,
  parseKeyValueFile,
  parseKeytoolOutput,
} from "./build-android-local.mjs";

test("interpreta Java moderno e legado sem depender do shell", () => {
  assert.equal(parseJavaMajor('openjdk version "21.0.7" 2025-04-15'), 21);
  assert.equal(parseJavaMajor('java version "1.8.0_451"'), 8);
  assert.equal(parseJavaMajor("saída desconhecida"), null);
});

test("lê env e gradle.properties sem expor ou truncar valores", () => {
  assert.deepEqual(
    parseKeyValueFile(`
      # exemplo
      PDT_UPLOAD_STORE_FILE=C:/Users/Dev Com Espaço/release.keystore
      PDT_UPLOAD_STORE_PASSWORD="valor=com=igual"
      INVALID LINE
    `),
    {
      PDT_UPLOAD_STORE_FILE:
        "C:/Users/Dev Com Espaço/release.keystore",
      PDT_UPLOAD_STORE_PASSWORD: "valor=com=igual",
    },
  );
});

test("normaliza o certificado SHA-256", () => {
  assert.equal(normalizeFingerprint("AA:bb:01"), "aabb01");
});

test("interpreta assinatura release e detecta certificado debug", () => {
  const release = parseApkSignerOutput(`
    Verifies
    Signer #1 certificate DN: CN=PDT Connect, O=Empresa
    Signer #1 certificate SHA-256 digest: AA:BB:CC
  `);
  assert.equal(release.verified, true);
  assert.equal(release.certificateSha256, "aabbcc");
  assert.equal(release.isDebug, false);

  const debug = parseKeytoolOutput(`
    Alias name: androiddebugkey
    Owner: CN=Android Debug, O=Android, C=US
    SHA256: 11:22:33
  `);
  assert.equal(debug.isDebug, true);
  assert.equal(debug.certificateSha256, "112233");
});

test("interpreta package, versão, SDK, arquiteturas e debuggable do aapt", () => {
  const metadata = parseAaptBadging(`
package: name='com.gabrielmdias.pdtmobile' versionCode='10206' versionName='2.6.1'
sdkVersion:'24'
targetSdkVersion:'36'
native-code: 'armeabi-v7a' 'arm64-v8a' 'x86' 'x86_64'
  `);
  assert.deepEqual(metadata, {
    applicationId: "com.gabrielmdias.pdtmobile",
    versionCode: 10206,
    versionName: "2.6.1",
    minSdk: 24,
    targetSdk: 36,
    architectures: ["armeabi-v7a", "arm64-v8a", "x86", "x86_64"],
    debuggable: false,
  });
});

test("bloqueia versionCode menor ou igual ao APK de referência", () => {
  assert.match(
    compareReleaseVersion(
      { versionName: "2.6.0", versionCode: 10205 },
      { versionName: "2.6.0", versionCode: 10205 },
    ),
    /deve ser maior/,
  );
  assert.equal(
    compareReleaseVersion(
      { versionName: "2.6.1", versionCode: 10206 },
      { versionName: "2.6.0", versionCode: 10205 },
    ),
    null,
  );
});

test("preflight identifica todas as propriedades obrigatórias de signing", () => {
  assert.deepEqual(missingSigningProperties({}), [
    "PDT_UPLOAD_STORE_FILE",
    "PDT_UPLOAD_STORE_PASSWORD",
    "PDT_UPLOAD_KEY_ALIAS",
    "PDT_UPLOAD_KEY_PASSWORD",
  ]);
  assert.deepEqual(
    missingSigningProperties({
      storeFile: "C:/seguro/release.keystore",
      storePassword: "definida",
      keyAlias: "release",
      keyPassword: "definida",
    }),
    [],
  );
});

test("gera nomes previsíveis sem depender do nome interno do Gradle", () => {
  assert.equal(
    artifactFilename("2.6.1-beta 1", 10206, ".apk"),
    "pdt-connect-2.6.1-beta-1-10206-release.apk",
  );
});

test("valida os metadados Gradle depois da listagem de tasks", () => {
  assert.deepEqual(
    gradlePreflightTaskArguments(true, "overlay.gradle"),
    [
      ":app:tasks",
      "--all",
      ":app:validatePdtReleaseMetadata",
      "--console=plain",
      "--init-script",
      "overlay.gradle",
    ],
  );

  const overlay = readFileSync(
    new URL("./android-local-build.init.gradle", import.meta.url),
    "utf8",
  );
  assert.match(overlay, /androidComponents\.finalizeDsl/);
  assert.match(overlay, /androidComponents\.onVariants/);
  assert.match(overlay, /validatePdtReleaseMetadata/);
});
