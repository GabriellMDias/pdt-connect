import type {
  DisplayReleaseMetadata,
  InstalledDisplayVersion,
} from "./types";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSafePositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isTrustedDisplayReleaseUrl(
  downloadUrl: string,
  apiBaseUrl: string,
): boolean {
  try {
    const candidate = new URL(downloadUrl);
    const api = new URL(apiBaseUrl.endsWith("/") ? apiBaseUrl : `${apiBaseUrl}/`);
    const apiPath = api.pathname.replace(/\/+$/, "");
    return (
      candidate.origin === api.origin &&
      candidate.username === "" &&
      candidate.password === "" &&
      candidate.hash === "" &&
      candidate.pathname.startsWith(
        `${apiPath}/display-updates/android/public/releases/`,
      ) &&
      candidate.pathname.endsWith("/download")
    );
  } catch {
    return false;
  }
}

export function parseDisplayReleaseMetadata(
  value: unknown,
  apiBaseUrl: string,
): DisplayReleaseMetadata | null {
  if (!isObject(value)) return null;
  const buildNumber = value.buildNumber;
  const versionCode = value.versionCode;
  if (
    value.product !== "pdt-display" ||
    value.platform !== "android" ||
    typeof value.versionName !== "string" ||
    !value.versionName.trim() ||
    !isSafePositiveInteger(buildNumber) ||
    !isSafePositiveInteger(versionCode) ||
    buildNumber !== versionCode ||
    typeof value.required !== "boolean" ||
    !isNullableString(value.publishedAt) ||
    (value.publishedAt !== null &&
      !Number.isFinite(Date.parse(value.publishedAt))) ||
    !isNullableString(value.changelog) ||
    typeof value.downloadUrl !== "string" ||
    !isTrustedDisplayReleaseUrl(value.downloadUrl, apiBaseUrl) ||
    typeof value.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/i.test(value.sha256) ||
    !isSafePositiveInteger(value.fileSizeBytes) ||
    typeof value.serverTime !== "string" ||
    !Number.isFinite(Date.parse(value.serverTime))
  ) {
    return null;
  }

  return {
    product: "pdt-display",
    platform: "android",
    versionName: value.versionName.trim(),
    buildNumber,
    versionCode,
    required: value.required,
    publishedAt: value.publishedAt,
    changelog: value.changelog?.trim() || null,
    downloadUrl: value.downloadUrl,
    sha256: value.sha256.toLowerCase(),
    fileSizeBytes: value.fileSizeBytes,
    serverTime: value.serverTime,
  };
}

export function hasDisplayUpdate(
  installed: InstalledDisplayVersion,
  latest: DisplayReleaseMetadata,
): boolean {
  return latest.versionCode > installed.versionCode;
}

export function displayUpdateFilename(metadata: DisplayReleaseMetadata): string {
  const version = metadata.versionName.replace(/[^0-9A-Za-z.-]/g, "-");
  return `pdt-display-${version}+${metadata.versionCode}-${metadata.sha256.slice(0, 12)}.apk`;
}

export function validateDownloadedArtifact(input: {
  actualBytes: number;
  actualSha256: string;
  metadata: Pick<DisplayReleaseMetadata, "fileSizeBytes" | "sha256">;
}): "size_mismatch" | "sha256_mismatch" | null {
  if (input.actualBytes !== input.metadata.fileSizeBytes) return "size_mismatch";
  if (input.actualSha256.toLowerCase() !== input.metadata.sha256.toLowerCase()) {
    return "sha256_mismatch";
  }
  return null;
}

export function parseBuildFromUpdateFilename(name: string): number | null {
  const match = name.match(/\+(\d+)-[a-f0-9]{12}\.apk$/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return isSafePositiveInteger(parsed) ? parsed : null;
}

export function shouldDeleteDisplayUpdateEntry(
  entryName: string,
  keepFileName: string | null,
): boolean {
  return keepFileName === null || entryName !== keepFileName;
}
