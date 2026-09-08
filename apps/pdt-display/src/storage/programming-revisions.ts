import type { LocalMediaFile, LocalTemporaryFile } from "./media-models";

export type ProgrammingRevisionStatus = "ACTIVE" | "STAGING";
export type ProgrammingValidationStatus =
  | "PENDING"
  | "VALIDATED"
  | "INVALID";

export type LocalProgrammingRevision = {
  id: string;
  revision: number;
  status: ProgrammingRevisionStatus;
  validationStatus: ProgrammingValidationStatus;
  mediaIds: string[];
  createdAt: string;
  validatedAt: string | null;
};

export type LocalProgrammingState = {
  active: LocalProgrammingRevision | null;
  staging: LocalProgrammingRevision | null;
};

export type SafeCleanupPlan = {
  protectedMediaIds: string[];
  removableMediaIds: string[];
  abandonedTemporaryFileIds: string[];
};

export type StagingValidationResult = {
  valid: boolean;
  missingMediaIds: string[];
  invalidMediaIds: string[];
};

export function beginStagingRevision(
  state: LocalProgrammingState,
  input: Pick<LocalProgrammingRevision, "id" | "revision" | "mediaIds">,
  now = new Date().toISOString(),
): LocalProgrammingState {
  return {
    active: state.active,
    staging: {
      ...input,
      mediaIds: [...new Set(input.mediaIds)],
      status: "STAGING",
      validationStatus: "PENDING",
      createdAt: now,
      validatedAt: null,
    },
  };
}

export function markStagingValidated(
  state: LocalProgrammingState,
  media: LocalMediaFile[],
  now = new Date().toISOString(),
): LocalProgrammingState {
  if (!state.staging) return state;
  if (!validateStagingRevision(state, media).valid) return state;
  return {
    active: state.active,
    staging: {
      ...state.staging,
      validationStatus: "VALIDATED",
      validatedAt: now,
    },
  };
}

export function validateStagingRevision(
  state: LocalProgrammingState,
  media: LocalMediaFile[],
): StagingValidationResult {
  if (!state.staging) {
    return { valid: false, missingMediaIds: [], invalidMediaIds: [] };
  }

  const mediaById = new Map(media.map((file) => [file.id, file]));
  const missingMediaIds: string[] = [];
  const invalidMediaIds: string[] = [];

  state.staging.mediaIds.forEach((mediaId) => {
    const file = mediaById.get(mediaId);
    if (!file) {
      missingMediaIds.push(mediaId);
      return;
    }
    if (
      file.status !== "VALIDATED" ||
      !Number.isSafeInteger(file.sizeBytes) ||
      file.sizeBytes < 0 ||
      !/^[a-f0-9]{64}$/i.test(file.sha256) ||
      !file.localPath.trim()
    ) {
      invalidMediaIds.push(mediaId);
    }
  });

  return {
    valid: missingMediaIds.length === 0 && invalidMediaIds.length === 0,
    missingMediaIds,
    invalidMediaIds,
  };
}

export function activateValidatedStaging(
  state: LocalProgrammingState,
): LocalProgrammingState {
  if (!state.staging || state.staging.validationStatus !== "VALIDATED") {
    return state;
  }

  return {
    active: { ...state.staging, status: "ACTIVE" },
    staging: null,
  };
}

export function protectedMediaIds(
  state: LocalProgrammingState,
): Set<string> {
  return new Set([
    ...(state.active?.mediaIds ?? []),
    ...(state.staging?.validationStatus !== "INVALID"
      ? (state.staging?.mediaIds ?? [])
      : []),
  ]);
}

export function planSafeCleanup(input: {
  state: LocalProgrammingState;
  media: LocalMediaFile[];
  temporaryFiles: LocalTemporaryFile[];
}): SafeCleanupPlan {
  const protectedIds = protectedMediaIds(input.state);
  const removableMediaIds = input.media
    .filter(
      (file) =>
        file.status === "ORPHAN_CANDIDATE" &&
        !file.requiredForOfflineOperation &&
        !protectedIds.has(file.id),
    )
    .map((file) => file.id);
  const abandonedTemporaryFileIds = input.temporaryFiles
    .filter(
      (file) =>
        (file.status === "ABANDONED" || file.status === "INVALID") &&
        (!file.revisionId ||
          (file.revisionId !== input.state.active?.id &&
            file.revisionId !== input.state.staging?.id)),
    )
    .map((file) => file.id);

  return {
    protectedMediaIds: [...protectedIds],
    removableMediaIds,
    abandonedTemporaryFileIds,
  };
}
