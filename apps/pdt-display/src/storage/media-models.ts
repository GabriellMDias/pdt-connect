export type LocalMediaType = "IMAGE" | "VIDEO";

export type LocalMediaStatus =
  | "EXPECTED"
  | "DOWNLOADING"
  | "VALIDATED"
  | "INVALID"
  | "ORPHAN_CANDIDATE";

export type LocalMediaFile = {
  id: string;
  type: LocalMediaType;
  sizeBytes: number;
  sha256: string;
  localPath: string;
  status: LocalMediaStatus;
  revisionIds: string[];
  requiredForOfflineOperation: boolean;
};

export type TemporaryFileStatus =
  | "IN_USE"
  | "ABANDONED"
  | "INVALID";

export type LocalTemporaryFile = {
  id: string;
  localPath: string;
  sizeBytes: number;
  status: TemporaryFileStatus;
  revisionId: string | null;
  createdAt: string;
};

export function mediaStorageKey(file: Pick<LocalMediaFile, "sha256">): string {
  return file.sha256.trim().toLowerCase();
}

