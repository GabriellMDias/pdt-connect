import { File } from "expo-file-system";
import * as SQLite from "expo-sqlite";

import { contentAddressedProductImagePath } from "../storage";
import type { ContentProduct, ContentProductListing } from "./content-manifest";
import type { LocalProductImage } from "./product-sync-planner";

const DATABASE_NAME = "pdt-display-products.db";
const DATABASE_VERSION = 1;

export type StoredProduct = ContentProduct & { localImagePath: string | null };

export type StoredProductListing = Omit<ContentProductListing, "products"> & {
  products: StoredProduct[];
};

export type ActiveProductSnapshot = {
  revision: string;
  generatedAt: string | null;
  listings: StoredProductListing[];
};

export type ProductSyncDiagnostics = {
  configuredRevision: string | null;
  activeRevision: string | null;
  storedListingCount: number;
  productCount: number;
  imageCount: number;
  imageBytes: number;
  pendingImageDownloads: number;
  pendingImageBytes: number;
  lastSuccessfulSyncAt: string | null;
  lastError: { code: string; message: string; occurredAt: string } | null;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function database(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME).then(
      async (db) => {
        await db.execAsync(`
          PRAGMA journal_mode = WAL;
          PRAGMA foreign_keys = ON;
          CREATE TABLE IF NOT EXISTS product_revisions (
            revision TEXT PRIMARY KEY NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'STAGING')),
            generated_at TEXT,
            created_at TEXT NOT NULL,
            activated_at TEXT
          );
          CREATE UNIQUE INDEX IF NOT EXISTS product_revision_active_unique
            ON product_revisions(status) WHERE status = 'ACTIVE';
          CREATE UNIQUE INDEX IF NOT EXISTS product_revision_staging_unique
            ON product_revisions(status) WHERE status = 'STAGING';
          CREATE TABLE IF NOT EXISTS product_images (
            imghash TEXT PRIMARY KEY NOT NULL,
            local_path TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            mime_type TEXT NOT NULL,
            status TEXT NOT NULL CHECK (
              status IN ('EXPECTED', 'DOWNLOADING', 'VALIDATED', 'INVALID')
            ),
            created_at TEXT NOT NULL,
            validated_at TEXT
          );
          CREATE TABLE IF NOT EXISTS product_listings (
            revision TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            assignment_id TEXT NOT NULL,
            description TEXT NOT NULL,
            store_id INTEGER NOT NULL,
            store_description TEXT,
            store_name TEXT,
            position INTEGER NOT NULL,
            status TEXT NOT NULL,
            listing_revision TEXT NOT NULL,
            generated_at TEXT NOT NULL,
            PRIMARY KEY (revision, listing_id),
            FOREIGN KEY (revision) REFERENCES product_revisions(revision)
              ON DELETE CASCADE
          );
          CREATE TABLE IF NOT EXISTS product_items (
            revision TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            product_id INTEGER NOT NULL,
            descricao_loja_virtual TEXT,
            descricao_completa TEXT NOT NULL,
            descricao TEXT NOT NULL,
            codigo_barras TEXT NOT NULL,
            preco_normal TEXT,
            preco_oferta TEXT,
            preco_connect TEXT,
            em_oferta INTEGER NOT NULL,
            destaque INTEGER NOT NULL,
            possui_imagem INTEGER NOT NULL,
            imghash TEXT,
            image_size_bytes INTEGER,
            image_mime_type TEXT,
            PRIMARY KEY (revision, listing_id, product_id),
            FOREIGN KEY (revision, listing_id)
              REFERENCES product_listings(revision, listing_id)
              ON DELETE CASCADE,
            FOREIGN KEY (imghash) REFERENCES product_images(imghash)
              ON DELETE RESTRICT
          );
          CREATE INDEX IF NOT EXISTS product_items_image_idx
            ON product_items(imghash);
          CREATE TABLE IF NOT EXISTS product_sync_diagnostics (
            singleton INTEGER PRIMARY KEY NOT NULL CHECK (singleton = 1),
            configured_revision TEXT,
            pending_image_downloads INTEGER NOT NULL DEFAULT 0,
            pending_image_bytes INTEGER NOT NULL DEFAULT 0,
            last_successful_sync_at TEXT,
            last_error_code TEXT,
            last_error_message TEXT,
            last_error_at TEXT
          );
          INSERT OR IGNORE INTO product_sync_diagnostics(singleton) VALUES (1);
          PRAGMA user_version = ${DATABASE_VERSION};
        `);
        return db;
      },
    );
  }
  return databasePromise;
}

export async function loadLocalProductImages(): Promise<LocalProductImage[]> {
  const db = await database();
  return db.getAllAsync<LocalProductImage>(`
    SELECT
      imghash,
      local_path AS localPath,
      size_bytes AS sizeBytes,
      mime_type AS mimeType,
      status
    FROM product_images
  `);
}

export async function stageProductSnapshot(
  revision: string,
  generatedAt: string | null,
  listings: ContentProductListing[],
): Promise<void> {
  const db = await database();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM product_revisions WHERE status = 'STAGING'");
    await db.runAsync(
      `INSERT INTO product_revisions(
        revision, status, generated_at, created_at, activated_at
      ) VALUES (?, 'STAGING', ?, ?, NULL)`,
      revision,
      generatedAt,
      now,
    );

    const seenImages = new Set<string>();
    for (const listing of listings) {
      for (const product of listing.products) {
        if (!product.possuiImagem || !product.imghash) continue;
        const imghash = product.imghash.toLowerCase();
        if (seenImages.has(imghash)) continue;
        seenImages.add(imghash);
        await db.runAsync(
          `INSERT INTO product_images(
            imghash, local_path, size_bytes, mime_type, status, created_at
          ) VALUES (?, ?, ?, ?, 'EXPECTED', ?)
          ON CONFLICT(imghash) DO UPDATE SET
            local_path = excluded.local_path,
            size_bytes = excluded.size_bytes,
            mime_type = excluded.mime_type,
            status = CASE
              WHEN product_images.status = 'VALIDATED' THEN 'VALIDATED'
              ELSE 'EXPECTED'
            END`,
          imghash,
          contentAddressedProductImagePath(imghash),
          product.imageSizeBytes!,
          product.imageMimeType!,
          now,
        );
      }
    }

    for (const listing of listings) {
      await db.runAsync(
        `INSERT INTO product_listings(
          revision, listing_id, assignment_id, description, store_id,
          store_description, store_name, position, status, listing_revision,
          generated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        revision,
        listing.id,
        listing.assignmentId,
        listing.description,
        listing.store.id,
        listing.store.description,
        listing.store.storeName,
        listing.order,
        listing.status,
        listing.revision,
        listing.generatedAt,
      );
      for (const product of listing.products) {
        await db.runAsync(
          `INSERT INTO product_items(
            revision, listing_id, product_id, descricao_loja_virtual,
            descricao_completa, descricao, codigo_barras, preco_normal,
            preco_oferta, preco_connect, em_oferta, destaque, possui_imagem,
            imghash, image_size_bytes, image_mime_type
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          revision,
          listing.id,
          product.idProduto,
          product.descricaoLojaVirtual,
          product.descricaoCompleta,
          product.descricao,
          product.codigoBarras,
          product.precoNormal,
          product.precoOferta,
          product.precoConnect,
          product.emOferta ? 1 : 0,
          product.destaque ? 1 : 0,
          product.possuiImagem ? 1 : 0,
          product.imghash?.toLowerCase() ?? null,
          product.imageSizeBytes,
          product.imageMimeType,
        );
      }
    }
  });
}

export async function markProductImageDownloading(
  imghash: string,
): Promise<void> {
  const db = await database();
  await db.runAsync(
    "UPDATE product_images SET status = 'DOWNLOADING' WHERE imghash = ?",
    imghash.toLowerCase(),
  );
}

export async function markProductImageValidated(
  imghash: string,
): Promise<void> {
  const db = await database();
  await db.runAsync(
    `UPDATE product_images
     SET status = 'VALIDATED', validated_at = ?
     WHERE imghash = ?`,
    new Date().toISOString(),
    imghash.toLowerCase(),
  );
}

export async function markProductImageInvalid(imghash: string): Promise<void> {
  const db = await database();
  await db.runAsync(
    "UPDATE product_images SET status = 'INVALID' WHERE imghash = ?",
    imghash.toLowerCase(),
  );
}

export async function activateProductSnapshot(revision: string): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    const missing = await db.getFirstAsync<{ total: number }>(
      `SELECT COUNT(*) AS total
       FROM product_items item
       LEFT JOIN product_images image ON image.imghash = item.imghash
       WHERE item.revision = ?
         AND item.possui_imagem = 1
         AND (image.imghash IS NULL OR image.status <> 'VALIDATED')`,
      revision,
    );
    if (Number(missing?.total ?? 0) !== 0) {
      throw new Error(
        "A revisão STAGING de produtos possui imagens não validadas.",
      );
    }
    await db.runAsync("DELETE FROM product_revisions WHERE status = 'ACTIVE'");
    const result = await db.runAsync(
      `UPDATE product_revisions
       SET status = 'ACTIVE', activated_at = ?
       WHERE revision = ? AND status = 'STAGING'`,
      new Date().toISOString(),
      revision,
    );
    if (result.changes !== 1) {
      throw new Error("A revisão STAGING de produtos não foi encontrada.");
    }
  });
}

export async function loadActiveProductSnapshot(): Promise<ActiveProductSnapshot | null> {
  const db = await database();
  const revision = await db.getFirstAsync<{
    revision: string;
    generatedAt: string | null;
  }>(
    `SELECT revision, generated_at AS generatedAt
     FROM product_revisions WHERE status = 'ACTIVE'`,
  );
  if (!revision) return null;

  const listingRows = await db.getAllAsync<{
    id: string;
    assignmentId: string;
    description: string;
    storeId: number;
    storeDescription: string | null;
    storeName: string | null;
    position: number;
    status: "ACTIVE";
    listingRevision: string;
    generatedAt: string;
  }>(
    `SELECT listing_id AS id, assignment_id AS assignmentId, description,
       store_id AS storeId, store_description AS storeDescription,
       store_name AS storeName, position, status,
       listing_revision AS listingRevision, generated_at AS generatedAt
     FROM product_listings WHERE revision = ? ORDER BY position`,
    revision.revision,
  );
  const productRows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT item.*,
       CASE WHEN image.status = 'VALIDATED' THEN image.local_path ELSE NULL END
         AS local_image_path
     FROM product_items item
     LEFT JOIN product_images image ON image.imghash = item.imghash
     WHERE item.revision = ? ORDER BY item.listing_id, item.product_id`,
    revision.revision,
  );
  return {
    revision: revision.revision,
    generatedAt: revision.generatedAt,
    listings: listingRows.map((listing) => ({
      id: listing.id,
      assignmentId: listing.assignmentId,
      description: listing.description,
      store: {
        id: listing.storeId,
        description: listing.storeDescription,
        storeName: listing.storeName,
      },
      order: listing.position,
      active: true,
      status: listing.status,
      revision: listing.listingRevision,
      generatedAt: listing.generatedAt,
      products: productRows
        .filter((row) => row.listing_id === listing.id)
        .map(toStoredProduct),
    })),
  };
}

export async function cleanupOrphanedProductImages(): Promise<void> {
  const db = await database();
  const orphaned = await db.getAllAsync<{
    imghash: string;
    localPath: string;
  }>(
    `SELECT image.imghash, image.local_path AS localPath
     FROM product_images image
     WHERE NOT EXISTS (
       SELECT 1 FROM product_items item WHERE item.imghash = image.imghash
     )`,
  );
  for (const image of orphaned) {
    try {
      const file = new File(image.localPath);
      if (file.exists) file.delete();
      await db.runAsync(
        `DELETE FROM product_images
         WHERE imghash = ? AND NOT EXISTS (
           SELECT 1 FROM product_items item WHERE item.imghash = ?
         )`,
        image.imghash,
        image.imghash,
      );
    } catch {
      // Mantém o índice para uma limpeza segura posterior.
    }
  }
}

export async function saveProductSyncProgress(input: {
  configuredRevision: string | null;
  pendingImageDownloads: number;
  pendingImageBytes: number;
  lastSuccessfulSyncAt?: string | null;
  lastError?: ProductSyncDiagnostics["lastError"];
}): Promise<void> {
  const db = await database();
  await db.runAsync(
    `UPDATE product_sync_diagnostics SET
      configured_revision = ?, pending_image_downloads = ?,
      pending_image_bytes = ?,
      last_successful_sync_at = COALESCE(?, last_successful_sync_at),
      last_error_code = ?, last_error_message = ?, last_error_at = ?
     WHERE singleton = 1`,
    input.configuredRevision,
    input.pendingImageDownloads,
    input.pendingImageBytes,
    input.lastSuccessfulSyncAt ?? null,
    input.lastError?.code ?? null,
    input.lastError?.message ?? null,
    input.lastError?.occurredAt ?? null,
  );
}

export async function loadProductSyncDiagnostics(): Promise<ProductSyncDiagnostics> {
  const db = await database();
  const row = await db.getFirstAsync<Record<string, unknown>>(`
    SELECT diagnostics.*,
      (SELECT revision FROM product_revisions WHERE status = 'ACTIVE') AS active_revision,
      (SELECT COUNT(*) FROM product_listings listing
        JOIN product_revisions revision USING (revision)
        WHERE revision.status = 'ACTIVE') AS listing_count,
      (SELECT COUNT(*) FROM product_items item
        JOIN product_revisions revision USING (revision)
        WHERE revision.status = 'ACTIVE') AS product_count,
      (SELECT COUNT(*) FROM product_images WHERE status = 'VALIDATED') AS image_count,
      (SELECT COALESCE(SUM(size_bytes), 0) FROM product_images
        WHERE status = 'VALIDATED') AS image_bytes
    FROM product_sync_diagnostics diagnostics WHERE singleton = 1
  `);
  return {
    configuredRevision: textOrNull(row?.configured_revision),
    activeRevision: textOrNull(row?.active_revision),
    storedListingCount: Number(row?.listing_count ?? 0),
    productCount: Number(row?.product_count ?? 0),
    imageCount: Number(row?.image_count ?? 0),
    imageBytes: Number(row?.image_bytes ?? 0),
    pendingImageDownloads: Number(row?.pending_image_downloads ?? 0),
    pendingImageBytes: Number(row?.pending_image_bytes ?? 0),
    lastSuccessfulSyncAt: textOrNull(row?.last_successful_sync_at),
    lastError:
      row?.last_error_code && row?.last_error_message && row?.last_error_at
        ? {
            code: String(row.last_error_code),
            message: String(row.last_error_message),
            occurredAt: String(row.last_error_at),
          }
        : null,
  };
}

export async function clearProductDatabase(): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM product_revisions");
    await db.runAsync("DELETE FROM product_images");
    await db.runAsync(
      `UPDATE product_sync_diagnostics SET configured_revision = NULL,
       pending_image_downloads = 0, pending_image_bytes = 0,
       last_successful_sync_at = NULL, last_error_code = NULL,
       last_error_message = NULL, last_error_at = NULL WHERE singleton = 1`,
    );
  });
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function toStoredProduct(row: Record<string, unknown>) {
  const expectedSize =
    row.image_size_bytes == null ? null : Number(row.image_size_bytes);
  const storedPath = textOrNull(row.local_image_path);
  const imageFile = storedPath ? new File(storedPath) : null;
  const localImagePath =
    imageFile &&
    imageFile.exists &&
    expectedSize !== null &&
    imageFile.size === expectedSize
      ? storedPath
      : null;
  return {
    idProduto: Number(row.product_id),
    descricaoLojaVirtual: textOrNull(row.descricao_loja_virtual),
    descricaoCompleta: String(row.descricao_completa),
    descricao: String(row.descricao),
    codigoBarras: String(row.codigo_barras),
    precoNormal: textOrNull(row.preco_normal),
    precoOferta: textOrNull(row.preco_oferta),
    precoConnect: textOrNull(row.preco_connect),
    emOferta: row.em_oferta === 1,
    destaque: row.destaque === 1,
    possuiImagem: row.possui_imagem === 1,
    imghash: textOrNull(row.imghash),
    imageDownloadUrl: null,
    imageSizeBytes: expectedSize,
    imageMimeType: textOrNull(row.image_mime_type),
    localImagePath,
  };
}
