import { isAbsolute, join, relative, resolve, sep } from "node:path";

export type StorageConfigReader = {
  get<T = string>(key: string): T | undefined;
};
export type StorageDomain =
  | "sped"
  | "display-media"
  | "product-images"
  | "mobile-releases"
  | "display-releases"
  | "extra-uploads";
export type StorageSource = {
  domain: StorageDomain;
  root: string;
  exclude?: (key: string) => boolean;
};

export function pathInside(parent: string, child: string) {
  const key = relative(parent, child);
  return (
    !key || (key !== ".." && !key.startsWith(`..${sep}`) && !isAbsolute(key))
  );
}

export function storageValue(name: string, config?: StorageConfigReader) {
  return (config ? config.get<string>(name) : process.env[name])?.trim();
}

export function getStorageLayout(config?: StorageConfigReader) {
  const configured = storageValue("PDT_STORAGE_PATH", config);
  if (configured) {
    const root = resolve(configured);
    return {
      mode: "centralized" as const,
      root,
      sped: join(root, "sped"),
      media: join(root, "display-media"),
      products: join(root, "product-images"),
      uploads: join(root, "uploads"),
      backups: join(root, "backups"),
    };
  }
  // Existing installations keep reading the original directories until explicitly migrated.
  const media = resolve(
    storageValue("DISPLAY_MEDIA_STORAGE_PATH", config) ||
      "storage/pdt-display-media",
  );
  return {
    mode: "legacy" as const,
    root: null as string | null,
    sped: resolve(storageValue("SPED_STORAGE_PATH", config) || "storage/sped"),
    media,
    products: resolve(
      storageValue("PRODUCT_IMAGE_STORAGE_PATH", config) ||
        join(media, "product-images"),
    ),
    uploads: resolve("uploads"),
    backups: resolve("uploads/backups"),
  };
}

export function getBackupWorkPath(config?: StorageConfigReader) {
  const layout = getStorageLayout(config);
  // In centralized mode all application data, including temporary backup staging, shares one root.
  return layout.mode === "centralized"
    ? join(layout.backups, "full")
    : resolve(
        storageValue("BACKUP_WORK_PATH", config) ||
          join(layout.backups, "full"),
      );
}

export function getStorageSources(
  config?: StorageConfigReader,
): StorageSource[] {
  const layout = getStorageLayout(config);
  const work = getBackupWorkPath(config);
  if (pathInside(layout.products, layout.media))
    throw new Error("A raiz de produtos não pode conter a raiz de mídias.");
  return [
    { domain: "sped", root: layout.sped },
    {
      domain: "display-media",
      root: layout.media,
      exclude: (key) =>
        key === "incoming" ||
        key.startsWith("incoming/") ||
        pathInside(layout.products, resolve(layout.media, key)),
    },
    {
      domain: "product-images",
      root: layout.products,
      exclude: (key) => /(?:^|\/)\.[^/]+\.tmp$/.test(key),
    },
    {
      domain: "mobile-releases",
      root: join(layout.uploads, "mobile-updates/android"),
    },
    {
      domain: "display-releases",
      root: join(layout.uploads, "display-updates/android"),
    },
    {
      domain: "extra-uploads",
      root: layout.uploads,
      exclude: (key) =>
        key.split("/")[0] === "managed-incoming" ||
        key.split("/")[0] === "backups" ||
        /^(mobile-updates|display-updates)\/(android|tmp)(\/|$)/.test(key) ||
        pathInside(work, resolve(layout.uploads, key)),
    },
  ];
}
