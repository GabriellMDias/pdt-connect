export interface DashboardBlock<T> {
  rows: T[];
  offset: number;
  limit: number;
  hasMore: boolean;
  aggregates?: Record<string, unknown>;
}

export interface DashboardBlockCacheOptions<T> {
  chunkSize: number;
  maxCachedChunks: number;
  preloadThreshold: number;
  /** Only the discovered extent, never cached rows, may survive level navigation. */
  initialExtent?: { count: number; endReached: boolean };
  fetchBlock: (
    offset: number,
    limit: number,
    signal: AbortSignal,
  ) => Promise<DashboardBlock<T>>;
}

export interface DashboardBlockCacheSnapshot {
  revision: number;
  /** Discovered extent, with one loading row while the end is unknown. */
  count: number;
  loading: boolean;
  error: string | null;
  rowsLoaded: number;
  cacheSize: number;
  endReached: boolean;
  aggregates?: Record<string, unknown>;
}

/**
 * Sparse, bounded storage for a virtual table. Evicting a block never changes its
 * absolute row indexes or the discovered scroll extent. A later visit reloads it.
 * Create a new cache when the query, parameters, sorting or filters change.
 */
export class DashboardBlockCache<T> {
  readonly chunkSize: number;
  readonly maxCachedChunks: number;
  readonly preloadThreshold: number;

  private readonly fetchBlock: DashboardBlockCacheOptions<T>["fetchBlock"];
  private readonly blocks = new Map<number, T[]>();
  private readonly requests = new Map<number, AbortController>();
  private readonly failures = new Map<number, string>();
  private readonly listeners = new Set<() => void>();
  private range: { start: number; end: number } | null = null;
  private discoveredEnd = 0;
  private end: number | null = null;
  private disposed = false;
  private aggregates?: Record<string, unknown>;
  private snapshot: DashboardBlockCacheSnapshot = {
    revision: 0,
    count: 1,
    loading: false,
    error: null,
    rowsLoaded: 0,
    cacheSize: 0,
    endReached: false,
  };

  constructor(options: DashboardBlockCacheOptions<T>) {
    if (
      !Number.isInteger(options.chunkSize) ||
      options.chunkSize < 50 ||
      options.chunkSize > 500 ||
      !Number.isInteger(options.maxCachedChunks) ||
      options.maxCachedChunks < 8 ||
      options.maxCachedChunks > 20 ||
      !Number.isInteger(options.preloadThreshold) ||
      options.preloadThreshold < 0
    ) {
      throw new RangeError(
        "Configuração de blocos inválida: 50–500 linhas e 8–20 blocos.",
      );
    }
    if (options.initialExtent) {
      const { count, endReached } = options.initialExtent;
      if (
        !Number.isInteger(count) ||
        count < (endReached ? 0 : 1) ||
        count > 10_000_501 ||
        typeof endReached !== "boolean"
      )
        throw new RangeError("Extensão inicial de blocos inválida.");
      this.discoveredEnd = endReached ? count : count - 1;
      this.end = endReached ? count : null;
      this.snapshot = { ...this.snapshot, count, endReached };
    }
    this.chunkSize = options.chunkSize;
    this.maxCachedChunks = options.maxCachedChunks;
    // A threshold smaller than one block prevents recursive prefetch of a dataset.
    this.preloadThreshold = Math.min(
      options.preloadThreshold,
      this.chunkSize - 1,
      100,
    );
    this.fetchBlock = options.fetchBlock;
  }

  getSnapshot = (): DashboardBlockCacheSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    if (this.disposed) return () => undefined;
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getRow(index: number): T | undefined {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      (this.end !== null && index >= this.end)
    ) {
      return undefined;
    }
    return this.blocks.get(Math.floor(index / this.chunkSize))?.[
      index % this.chunkSize
    ];
  }

  /** Inclusive indexes of the visible rows plus overscan; never a whole dataset. */
  setRange(start: number, end: number): void {
    if (this.disposed) return;
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    const first = Math.max(0, Math.floor(start));
    const last = Math.max(first, Math.floor(end));
    if (
      Math.floor(last / this.chunkSize) -
        Math.floor(first / this.chunkSize) +
        1 >
      this.maxCachedChunks
    ) {
      throw new RangeError(
        "A área visível excede a capacidade do cache de blocos.",
      );
    }
    if (this.range?.start === first && this.range.end === last) return;
    this.range = { start: first, end: last };
    this.reconcile();
  }

  retry(): void {
    if (this.disposed) return;
    for (const id of this.wantedBlocks().all) this.failures.delete(id);
    this.reconcile();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const controller of this.requests.values()) controller.abort();
    this.requests.clear();
    this.blocks.clear();
    this.failures.clear();
    this.listeners.clear();
  }

  private wantedBlocks(): { visible: Set<number>; all: Set<number> } {
    const visible = new Set<number>();
    const all = new Set<number>();
    if (!this.range || this.end === 0) return { visible, all };
    // Unknown rows are represented by a single sentinel, not fabricated page counts.
    const maxIndex = Math.max(0, (this.end ?? this.discoveredEnd + 1) - 1);
    const start = Math.min(this.range.start, maxIndex);
    const end = Math.min(this.range.end, maxIndex);
    const firstBlock = Math.floor(start / this.chunkSize);
    const lastBlock = Math.floor(end / this.chunkSize);
    for (let id = firstBlock; id <= lastBlock; id += 1) {
      visible.add(id);
      all.add(id);
    }
    const nextOffset = (lastBlock + 1) * this.chunkSize;
    if (
      all.size < this.maxCachedChunks &&
      end % this.chunkSize >= this.chunkSize - this.preloadThreshold &&
      nextOffset <= this.discoveredEnd &&
      (this.end === null || nextOffset < this.end)
    ) {
      all.add(lastBlock + 1);
    }
    return { visible, all };
  }

  private reconcile(): void {
    if (this.disposed) return;
    const { visible, all } = this.wantedBlocks();
    for (const [id, controller] of this.requests) {
      if (!all.has(id)) {
        // Removing the token makes late completions harmless even when a transport
        // ignores cancellation or the same block is requested again immediately.
        this.requests.delete(id);
        controller.abort();
      }
    }
    for (const id of this.failures.keys()) {
      if (!all.has(id)) this.failures.delete(id);
    }
    this.evict(visible);
    for (const id of all) {
      if (this.requests.size >= 2) break;
      if (
        !this.blocks.has(id) &&
        !this.requests.has(id) &&
        !this.failures.has(id)
      ) {
        this.startRequest(id);
      }
    }
    this.publish();
  }

  private startRequest(id: number): void {
    const controller = new AbortController();
    this.requests.set(id, controller);
    const offset = id * this.chunkSize;
    void Promise.resolve()
      .then(() => {
        if (controller.signal.aborted) return null;
        return this.fetchBlock(offset, this.chunkSize, controller.signal);
      })
      .then((result) => {
        if (!result || this.disposed || this.requests.get(id) !== controller)
          return;
        if (
          result.offset !== offset ||
          result.limit !== this.chunkSize ||
          result.rows.length > this.chunkSize ||
          (result.hasMore && result.rows.length !== this.chunkSize)
        ) {
          throw new Error(
            "O servidor retornou um bloco de dados inconsistente.",
          );
        }
        this.blocks.set(id, result.rows);
        this.discoveredEnd = Math.max(
          this.discoveredEnd,
          offset + result.rows.length,
        );
        if (!result.hasMore) {
          this.end = Math.min(
            this.end ?? Infinity,
            offset + result.rows.length,
          );
        }
        if (result.aggregates !== undefined)
          this.aggregates = result.aggregates;
      })
      .catch((error: unknown) => {
        if (
          this.disposed ||
          this.requests.get(id) !== controller ||
          controller.signal.aborted
        )
          return;
        this.failures.set(
          id,
          error instanceof Error
            ? error.message
            : "Não foi possível carregar as linhas.",
        );
      })
      .finally(() => {
        if (this.disposed || this.requests.get(id) !== controller) return;
        this.requests.delete(id);
        this.reconcile();
      });
  }

  private evict(visible: Set<number>): void {
    const center = this.range
      ? (this.range.start + this.range.end) / (2 * this.chunkSize)
      : 0;
    const candidates = [...this.blocks.keys()]
      .filter((id) => !visible.has(id))
      .sort((a, b) => Math.abs(b - center) - Math.abs(a - center));
    while (this.blocks.size > this.maxCachedChunks && candidates.length) {
      this.blocks.delete(candidates.shift()!);
    }
  }

  private publish(): void {
    let rowsLoaded = 0;
    for (const rows of this.blocks.values()) rowsLoaded += rows.length;
    this.snapshot = {
      revision: this.snapshot.revision + 1,
      count: this.end ?? this.discoveredEnd + 1,
      loading: this.requests.size > 0,
      error: this.failures.values().next().value ?? null,
      rowsLoaded,
      cacheSize: this.blocks.size,
      endReached: this.end !== null,
      ...(this.aggregates === undefined ? {} : { aggregates: this.aggregates }),
    };
    for (const listener of this.listeners) listener();
  }
}
