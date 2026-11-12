import { createHash } from 'node:crypto';
import type { MobileStockCatalogItem } from '../adm/troca/troca.service';

const MAX_SNAPSHOTS = 12;
const MAX_RETAINED_PRODUCTS = 200_000;

type Snapshot = Map<number, string>;

export class ProductCatalogRevisions {
  private readonly snapshots = new Map<string, Snapshot>();
  private retainedProducts = 0;

  compare(storeId: number, items: MobileStockCatalogItem[], previousRevision: string | null) {
    const current = new Map<number, string>();
    const revisionHash = createHash('sha256').update(`products-v1:${storeId}\n`);

    for (const item of [...items].sort((a, b) => a.id - b.id)) {
      const fingerprint = createHash('sha256').update(JSON.stringify(item)).digest('base64');
      current.set(item.id, fingerprint);
      revisionHash.update(`${item.id}:${fingerprint}\n`);
    }

    const revision = revisionHash.digest('hex');
    const previous = previousRevision
      ? this.snapshots.get(`${storeId}:${previousRevision}`)
      : undefined;
    this.remember(`${storeId}:${revision}`, current);

    if (previousRevision === revision) {
      return { revision, delta: { items: [], removedProductIds: [] } };
    }
    if (!previous) return { revision, delta: null };

    const changed = items.filter((item) => previous.get(item.id) !== current.get(item.id));
    const removedProductIds = [...previous.keys()].filter((id) => !current.has(id));
    if (changed.length + removedProductIds.length >= items.length / 2) {
      return { revision, delta: null };
    }

    return { revision, delta: { items: changed, removedProductIds } };
  }

  private remember(key: string, snapshot: Snapshot) {
    if (snapshot.size > MAX_RETAINED_PRODUCTS) return;
    const existing = this.snapshots.get(key);
    if (existing) {
      this.retainedProducts -= existing.size;
      this.snapshots.delete(key);
    }
    this.snapshots.set(key, snapshot);
    this.retainedProducts += snapshot.size;

    // Revisions are an optimization. Unknown or evicted revisions fall back to a full snapshot.
    for (const [oldestKey, oldest] of this.snapshots) {
      if (
        this.snapshots.size <= MAX_SNAPSHOTS &&
        this.retainedProducts <= MAX_RETAINED_PRODUCTS
      ) break;
      this.snapshots.delete(oldestKey);
      this.retainedProducts -= oldest.size;
    }
  }
}
