const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;

/** Allows only image sources supported by Preview/PDF without local file access. */
export function sanitizeReportImageUrl(value: string): string {
  const source = value.trim();
  if (!source) return "";
  if (SAFE_DATA_IMAGE.test(source)) return source;

  try {
    const url = new URL(source);
    return url.protocol === "http:" || url.protocol === "https:" ? source : "";
  } catch {
    return "";
  }
}
