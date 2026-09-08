import assert from "node:assert/strict";
import test from "node:test";
import {
  compareDisplayReleaseVersion,
  displayArtifactFilename,
  resolveDisplayVersion,
} from "./build-android-release.mjs";

test("mantém versionName e versionCode separados", () => {
  assert.deepEqual(
    resolveDisplayVersion({
      version: "1.2.0",
      display: { androidVersionCode: 12 },
    }),
    {
      versionName: "1.2.0",
      versionCode: 12,
    },
  );
});

test("bloqueia versionCode que não supera a release instalada", () => {
  assert.match(compareDisplayReleaseVersion(12, 12), /deve ser maior/);
  assert.equal(compareDisplayReleaseVersion(13, 12), null);
});

test("gera nome de artefato identificável", () => {
  assert.equal(
    displayArtifactFilename("1.2.0", 12),
    "pdt-display-1.2.0-12-release.apk",
  );
});
