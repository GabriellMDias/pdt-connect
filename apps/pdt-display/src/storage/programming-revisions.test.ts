import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LocalMediaFile, LocalTemporaryFile } from "./media-models.ts";
import {
  activateValidatedStaging,
  beginStagingRevision,
  markStagingValidated,
  planSafeCleanup,
  validateStagingRevision,
  type LocalProgrammingState,
} from "./programming-revisions.ts";

const active = {
  id: "revision-1",
  revision: 1,
  status: "ACTIVE" as const,
  validationStatus: "VALIDATED" as const,
  mediaIds: ["active-file"],
  createdAt: "2026-09-05T10:00:00.000Z",
  validatedAt: "2026-09-05T10:01:00.000Z",
};

describe("programming revision transaction", () => {
  it("mantém ACTIVE intacta enquanto a próxima revisão está em STAGING", () => {
    const state = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: ["next-file"] },
    );

    assert.strictEqual(state.active, active);
    assert.equal(state.staging?.status, "STAGING");
    assert.deepEqual(state.active?.mediaIds, ["active-file"]);
  });

  it("só ativa uma revisão STAGING completamente validada", () => {
    const staging = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: ["next-file"] },
    );

    assert.strictEqual(activateValidatedStaging(staging), staging);

    const nextFile = mediaFile("next-file", false, "VALIDATED");
    const validated = markStagingValidated(staging, [nextFile]);
    const activated = activateValidatedStaging(validated);
    assert.equal(activated.active?.id, "revision-2");
    assert.equal(activated.active?.status, "ACTIVE");
    assert.equal(activated.staging, null);
  });

  it("não valida STAGING com mídia ausente ou ainda incompleta", () => {
    const staging = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: ["next-file"] },
    );

    assert.deepEqual(validateStagingRevision(staging, []), {
      valid: false,
      missingMediaIds: ["next-file"],
      invalidMediaIds: [],
    });
    assert.strictEqual(markStagingValidated(staging, []), staging);
  });

  it("protege mídias de ACTIVE, STAGING válida e operação offline", () => {
    const state: LocalProgrammingState = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: ["staging-file"] },
    );
    const media: LocalMediaFile[] = [
      mediaFile("active-file", true),
      mediaFile("staging-file", false),
      mediaFile("offline-file", true),
      mediaFile("orphan-file", false),
    ];
    const temporaryFiles: LocalTemporaryFile[] = [
      temporaryFile("current-temp", "revision-2"),
      temporaryFile("abandoned-temp", null),
    ];

    const plan = planSafeCleanup({ state, media, temporaryFiles });

    assert.deepEqual(plan.removableMediaIds, ["orphan-file"]);
    assert.deepEqual(plan.abandonedTemporaryFileIds, ["abandoned-temp"]);
    assert.deepEqual(
      new Set(plan.protectedMediaIds),
      new Set(["active-file", "staging-file"]),
    );
  });

  it("ativa e restaura após reinício uma revisão intencionalmente vazia", () => {
    const staging = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: [] },
    );
    const validated = markStagingValidated(staging, []);
    const activated = activateValidatedStaging(validated);

    assert.equal(validated.staging?.validationStatus, "VALIDATED");
    assert.equal(activated.active?.revision, 2);
    assert.deepEqual(activated.active?.mediaIds, []);
    assert.equal(activated.staging, null);

    const restored = JSON.parse(JSON.stringify(activated)) as LocalProgrammingState;
    assert.equal(restored.active?.revision, 2);
    assert.deepEqual(restored.active?.mediaIds, []);
    assert.notEqual(restored.active?.revision, active.revision);
  });

  it("só libera a mídia órfã depois que a ACTIVE vazia foi ativada", () => {
    const orphan = mediaFile("active-file", false);
    const before = planSafeCleanup({
      state: { active, staging: null },
      media: [orphan],
      temporaryFiles: [],
    });
    const staging = beginStagingRevision(
      { active, staging: null },
      { id: "revision-2", revision: 2, mediaIds: [] },
    );
    const after = planSafeCleanup({
      state: activateValidatedStaging(markStagingValidated(staging, [])),
      media: [orphan],
      temporaryFiles: [],
    });

    assert.deepEqual(before.removableMediaIds, []);
    assert.deepEqual(after.removableMediaIds, ["active-file"]);
  });
});

function mediaFile(
  id: string,
  requiredForOfflineOperation: boolean,
  status: LocalMediaFile["status"] = "ORPHAN_CANDIDATE",
): LocalMediaFile {
  return {
    id,
    type: "IMAGE",
    sizeBytes: 100,
    sha256: "a".repeat(64),
    localPath: `/media/${id}`,
    status,
    revisionIds: [],
    requiredForOfflineOperation,
  };
}

function temporaryFile(
  id: string,
  revisionId: string | null,
): LocalTemporaryFile {
  return {
    id,
    localPath: `/temporary/${id}`,
    sizeBytes: 100,
    status: "ABANDONED",
    revisionId,
    createdAt: "2026-09-05T10:00:00.000Z",
  };
}
