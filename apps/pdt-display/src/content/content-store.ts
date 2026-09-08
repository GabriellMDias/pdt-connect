import { File } from "expo-file-system";

import {
  DISPLAY_STORAGE_PATHS,
  initializeDisplayStorage,
  type LocalMediaFile,
  type LocalProgrammingState,
} from "../storage";
import {
  parseContentManifestResponse,
  type DisplayContentManifest,
} from "./content-manifest";

export type ContentDownloadError = {
  code: string;
  message: string;
  occurredAt: string;
};

export type PersistedContentDiagnostics = {
  configuredRevision: number | null;
  lastSuccessfulSyncAt: string | null;
  associatedPlaylistCount: number;
  pendingDownloadCount: number;
  pendingDownloadBytes: number;
  insufficientStorage: boolean;
  storageError: string | null;
  lastDownloadError: ContentDownloadError | null;
};

const programmingStateFile = new File(
  DISPLAY_STORAGE_PATHS.programming,
  "state.json",
);
const programmingStateBackupFile = new File(
  DISPLAY_STORAGE_PATHS.programming,
  "state.backup.json",
);
const mediaIndexFile = new File(DISPLAY_STORAGE_PATHS.media, "index.json");
const mediaIndexBackupFile = new File(
  DISPLAY_STORAGE_PATHS.media,
  "index.backup.json",
);
const diagnosticsFile = new File(
  DISPLAY_STORAGE_PATHS.programming,
  "diagnostics.json",
);

export const EMPTY_PROGRAMMING_STATE: LocalProgrammingState = {
  active: null,
  staging: null,
};

export const EMPTY_CONTENT_DIAGNOSTICS: PersistedContentDiagnostics = {
  configuredRevision: null,
  lastSuccessfulSyncAt: null,
  associatedPlaylistCount: 0,
  pendingDownloadCount: 0,
  pendingDownloadBytes: 0,
  insufficientStorage: false,
  storageError: null,
  lastDownloadError: null,
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readJson(file: File): Promise<unknown> {
  if (!file.exists) return null;
  try {
    return JSON.parse(await file.text());
  } catch {
    return null;
  }
}

function writeJson(file: File, value: unknown): void {
  file.write(JSON.stringify(value));
}

function writeJsonWithBackup(file: File, backup: File, value: unknown): void {
  if (file.exists) {
    if (backup.exists) backup.delete();
    file.copy(backup);
  }
  writeJson(file, value);
}

function validRevision(value: unknown): boolean {
  return (
    object(value) &&
    typeof value.id === "string" &&
    Number.isSafeInteger(value.revision) &&
    (value.revision as number) >= 1 &&
    (value.status === "ACTIVE" || value.status === "STAGING") &&
    (value.validationStatus === "PENDING" ||
      value.validationStatus === "VALIDATED" ||
      value.validationStatus === "INVALID") &&
    Array.isArray(value.mediaIds) &&
    value.mediaIds.every((id) => typeof id === "string") &&
    typeof value.createdAt === "string" &&
    (value.validatedAt === null || typeof value.validatedAt === "string")
  );
}

function validProgrammingState(value: unknown): value is LocalProgrammingState {
  return (
    object(value) &&
    (value.active === null || validRevision(value.active)) &&
    (value.staging === null || validRevision(value.staging))
  );
}

function validMedia(value: unknown): value is LocalMediaFile {
  return (
    object(value) &&
    typeof value.id === "string" &&
    (value.type === "IMAGE" || value.type === "VIDEO") &&
    Number.isSafeInteger(value.sizeBytes) &&
    (value.sizeBytes as number) > 0 &&
    typeof value.sha256 === "string" &&
    /^[a-f0-9]{64}$/i.test(value.sha256) &&
    typeof value.localPath === "string" &&
    value.localPath.startsWith(DISPLAY_STORAGE_PATHS.media.uri) &&
    [
      "EXPECTED",
      "DOWNLOADING",
      "VALIDATED",
      "INVALID",
      "ORPHAN_CANDIDATE",
    ].includes(String(value.status)) &&
    Array.isArray(value.revisionIds) &&
    value.revisionIds.every((id) => typeof id === "string") &&
    typeof value.requiredForOfflineOperation === "boolean"
  );
}

function validDiagnostics(
  value: unknown,
): value is PersistedContentDiagnostics {
  return (
    object(value) &&
    (value.configuredRevision === null ||
      (Number.isSafeInteger(value.configuredRevision) &&
        (value.configuredRevision as number) >= 1)) &&
    (value.lastSuccessfulSyncAt === null ||
      (typeof value.lastSuccessfulSyncAt === "string" &&
        Number.isFinite(Date.parse(value.lastSuccessfulSyncAt)))) &&
    Number.isSafeInteger(value.associatedPlaylistCount) &&
    (value.associatedPlaylistCount as number) >= 0 &&
    Number.isSafeInteger(value.pendingDownloadCount) &&
    (value.pendingDownloadCount as number) >= 0 &&
    Number.isSafeInteger(value.pendingDownloadBytes) &&
    (value.pendingDownloadBytes as number) >= 0 &&
    typeof value.insufficientStorage === "boolean" &&
    (value.storageError === null || typeof value.storageError === "string") &&
    (value.lastDownloadError === null ||
      (object(value.lastDownloadError) &&
        typeof value.lastDownloadError.code === "string" &&
        value.lastDownloadError.code.length > 0 &&
        value.lastDownloadError.code.length <= 80 &&
        typeof value.lastDownloadError.message === "string" &&
        value.lastDownloadError.message.length > 0 &&
        value.lastDownloadError.message.length <= 500 &&
        typeof value.lastDownloadError.occurredAt === "string" &&
        Number.isFinite(Date.parse(value.lastDownloadError.occurredAt))))
  );
}

export async function loadProgrammingState(): Promise<LocalProgrammingState> {
  initializeDisplayStorage();
  const parsed = await readJson(programmingStateFile);
  if (validProgrammingState(parsed)) return parsed;
  const backup = await readJson(programmingStateBackupFile);
  return validProgrammingState(backup) ? backup : EMPTY_PROGRAMMING_STATE;
}

export function saveProgrammingState(state: LocalProgrammingState): void {
  initializeDisplayStorage();
  writeJsonWithBackup(programmingStateFile, programmingStateBackupFile, state);
}

export async function loadMediaIndex(): Promise<LocalMediaFile[]> {
  initializeDisplayStorage();
  const parsed = await readJson(mediaIndexFile);
  if (Array.isArray(parsed) && parsed.every(validMedia)) return parsed;
  const backup = await readJson(mediaIndexBackupFile);
  return Array.isArray(backup) && backup.every(validMedia) ? backup : [];
}

export function saveMediaIndex(media: LocalMediaFile[]): void {
  initializeDisplayStorage();
  writeJsonWithBackup(mediaIndexFile, mediaIndexBackupFile, media);
}

function manifestFile(scope: "active" | "staging", revision: number): File {
  return new File(
    scope === "active"
      ? DISPLAY_STORAGE_PATHS.active
      : DISPLAY_STORAGE_PATHS.staging,
    `manifest-${revision}.json`,
  );
}

export function saveManifest(
  scope: "active" | "staging",
  manifest: DisplayContentManifest,
): void {
  initializeDisplayStorage();
  writeJson(manifestFile(scope, manifest.revision), manifest);
}

export async function loadManifest(
  scope: "active" | "staging",
  revision: number | null | undefined,
  displayId: string,
): Promise<DisplayContentManifest | null> {
  if (!revision) return null;
  const parsed = await readJson(manifestFile(scope, revision));
  let manifest = parseContentManifestResponse(parsed, displayId);
  if ((!manifest || manifest.upToDate) && scope === "active") {
    manifest = parseContentManifestResponse(
      await readJson(manifestFile("staging", revision)),
      displayId,
    );
  }
  return manifest && !manifest.upToDate ? manifest : null;
}

export async function loadContentDiagnostics(): Promise<PersistedContentDiagnostics> {
  initializeDisplayStorage();
  const parsed = await readJson(diagnosticsFile);
  return validDiagnostics(parsed) ? parsed : EMPTY_CONTENT_DIAGNOSTICS;
}

export function saveContentDiagnostics(
  diagnostics: PersistedContentDiagnostics,
): void {
  initializeDisplayStorage();
  writeJson(diagnosticsFile, diagnostics);
}

export function deleteFileIfPresent(uri: string): void {
  const file = new File(uri);
  if (file.exists) file.delete();
}
