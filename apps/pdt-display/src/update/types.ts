export type DisplayReleaseMetadata = {
  product: "pdt-display";
  platform: "android";
  versionName: string;
  buildNumber: number;
  versionCode: number;
  required: boolean;
  publishedAt: string | null;
  changelog: string | null;
  downloadUrl: string;
  sha256: string;
  fileSizeBytes: number;
  serverTime: string;
};

export type InstalledDisplayVersion = {
  versionName: string;
  versionCode: number;
  applicationId: string | null;
};

export type DownloadedDisplayApk = {
  fileUri: string;
};

export type DisplayUpdaterPhase =
  | "IDLE"
  | "CHECKING"
  | "AVAILABLE"
  | "DOWNLOADING"
  | "VALIDATING"
  | "READY_TO_INSTALL"
  | "PERMISSION_REQUIRED"
  | "OPENING_INSTALLER"
  | "DEFERRED"
  | "ERROR";

export type DisplayUpdaterState =
  | "IDLE"
  | "AVAILABLE"
  | "DOWNLOADING"
  | "READY"
  | "ERROR";

export type DisplayUpdaterTelemetry = {
  available: boolean;
  availableVersion: string | null;
  availableBuild: number | null;
  state: DisplayUpdaterState;
  lastError: string | null;
};

export type PersistedDisplayUpdate = {
  metadata: DisplayReleaseMetadata;
  readyFileUri: string | null;
  dismissedUntil: string | null;
};
