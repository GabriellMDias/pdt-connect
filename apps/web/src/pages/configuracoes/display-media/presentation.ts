import type { DisplayMediaPlaylistItem } from "./types";

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString("pt-BR");
}

export function formatBytes(value: string | number | bigint) {
  let bytes: bigint;
  try {
    bytes = BigInt(value);
  } catch {
    return "-";
  }
  if (bytes < 0n) return "-";

  const units = ["B", "KB", "MB", "GB", "TB"];
  let unitIndex = 0;
  let divisor = 1n;
  while (unitIndex < units.length - 1 && bytes >= divisor * 1024n) {
    divisor *= 1024n;
    unitIndex += 1;
  }

  if (unitIndex === 0) return `${bytes} B`;
  const tenths = (bytes * 10n + divisor / 2n) / divisor;
  return `${tenths / 10n},${tenths % 10n} ${units[unitIndex]}`;
}

export function summarizeItems(items: DisplayMediaPlaylistItem[]) {
  const uniqueMediaIds = new Set<string>();
  let totalBytes = 0n;
  let images = 0;
  let videos = 0;

  for (const item of items) {
    if (item.media.type === "IMAGE") images += 1;
    else videos += 1;

    if (!uniqueMediaIds.has(item.media.id)) {
      uniqueMediaIds.add(item.media.id);
      totalBytes += BigInt(item.media.sizeBytes);
    }
  }

  return { totalBytes, images, videos };
}
