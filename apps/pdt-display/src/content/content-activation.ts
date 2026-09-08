import type { DisplayContentManifest } from "./content-manifest";

type ActiveContentListener = (
  manifest: DisplayContentManifest,
) => void | Promise<void>;

const listeners = new Set<ActiveContentListener>();

export function subscribeToActiveContent(
  listener: ActiveContentListener,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function publishActiveContent(
  manifest: DisplayContentManifest,
): Promise<void> {
  await Promise.allSettled([...listeners].map((listener) => listener(manifest)));
}
