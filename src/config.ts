// config.ts — the single configuration interface for Sema.
// Every tunable parameter lives here. Subsystems receive their subset.

// ── Sub-interfaces (grouped by subsystem) ──

// Capacities and budgets only.  No threshold is configurable: each is DERIVED
// (geometry.ts, thresholds.md).

export interface GeometryConfig {
  /** Maximum siblings per tree fold. */
  maxGroup: number;
}

export interface AlphabetConfig {
  /** How different neighbouring byte vectors are from their coarse ancestors
   *  (0 = identical, 1 = independent). */
  roughness: number;
  /** Seed XOR mask for the alphabet's PRNG derivation. */
  seedMask: number;
}

export interface StoreConfig {
  /** Query breadth of the IVF vector indices: clusters probed per query =
   *  ceil(efSearch / 4).  Inserts have no quality knob — the partitioned
   *  index routes and appends, so ingestion cost is flat by construction. */
  efSearch: number;
  /** Compact the vector indices after this many vectors are written.
   *  Compaction rebuilds an index from its live codes to reclaim the slots left
   *  by tombstoned (updated/deleted) halo entries; pacing it on write VOLUME
   *  (not on a flush count that goes quiet during repeat-heavy training) keeps
   *  the index dense and query cost bounded. */
  compactEveryNWrites: number;
  /** Combined buffered-write ceiling before a flush of both vector indices
   *  (content + halo). Higher ⇒ fewer, larger flushes and fewer
   *  write-transaction commits. */
  batchSize: number;
  /** Max bytes of reconstructed content cached in memory (regenerable), where
   *  the smallest of the oldest entries goes first; and, apart, of the content
   *  lengths. */
  bytesCacheMax: number;
  /** Max bytes of node-record cache (avoids repeated SQLite lookups for
   *  shared DAG nodes).  Each record is ~30-50 bytes. */
  recCacheBytes: number;
  /** Max bytes of captured-but-not-yet-indexed node gists (D·4 each). A node's
   *  gist enters the content index lazily, only when it first becomes a
   *  resonance target (gains a continuation edge or a halo); until then its gist
   *  waits here. A deposit links/pours a node right after interning it, so the
   *  working set is one deposit's nodes — a modest budget captures ~all of it.
   *  A miss re-derives the gist from the node's stored structure, so the
   *  budget costs time only. */
  pendingGistBytes: number;
  /** Size, in MiB, of each `rabitq-ivf` `VectorDatabase`'s memory budget
   *  (forwarded as its `cacheSizeMb`: its SQLite page cache, and again the
   *  chunks it keeps decoded; past it the file is read mapped, and at 0 it is
   *  not).  A PURE latency optimisation — the index reads chunk blobs from SQLite on demand, so its
   *  correctness and its per-operation storage-read count are identical with
   *  the budget at 0.  Exposed so a scaling test can set it to 0 and measure
   *  the honest, cache-independent cost. */
  vectorCacheMb: number;
  /** Size, in MiB, of the MAIN DAG database's SQLite page cache.  The node /
   *  kid / edge / contain tables serve millions of point probes per training
   *  session (content-addressed findLeaf/findBranch, parent probes, contain
   *  appends); SQLite's default cache (~2 MiB) thrashes once the DB outgrows
   *  it, so every probe pays a file read.  Past it the files are read mapped, and
   *  at 0 they are not.  A PURE latency knob — correctness and result identical
   *  at any value. */
  sqliteCacheMb: number;
  /** Max entries of the walked-subtree record: a subtree a completed
   *  `indexSubtree` walk indexed whole is pruned.  A miss re-walks. */
  coveredIdsMax: number;
  /** Max bytes of transparent-chain steps ({@link Store.above}) cached for the
   *  store's lifetime (~32 bytes per node asked).  Valid until any write
   *  could break a node's transparency (a new structural parent or a new
   *  continuation edge), when the whole cache is dropped — writes happen in
   *  training bursts, reads in read-only query phases, so the cache pays for
   *  itself exactly where it matters.  Regenerable; a miss probes again.  Not
   *  used while the links are in memory. */
  chainCacheBytes: number;
  /** The most the graph may take in memory.  Its links first ({@link Topology}:
   *  12 bytes a node, 4 a parent and 8 an edge), packed on the first climb, all
   *  or none; and in what they leave its nodes ({@link Records}: 4 bytes each
   *  and their own), a block as one of it is read, until it is full.  What does
   *  not fit is read from the backend. */
  graphCacheBytes: number;
}

// ── The one configuration interface ──

export interface MindConfig {
  seed: number;
  recallQueryK: number;
  haloQueryK: number;
  /** Corpus reading (see src/mind/corpus.ts): results per call, resolved
   *  nodes climbed from, contexts requested per climb, probes used to stride
   *  the id space when browsing, bytes of each side a preview keeps, and the
   *  smallest deposited note browsing will show.  Capacities and budgets only —
   *  the one material floor (a resolved node must account for W bytes) is
   *  derived from the geometry, not declared here. */
  corpusLimitMax: number;
  corpusClimbs: number;
  corpusContextsPerClimb: number;
  corpusSampleProbes: number;
  corpusPreviewBytes: number;
  corpusSampleFloorBytes: number;
  /** Items one rationale step may ITEMISE (the whole field is still counted in
   *  the step's note).  A capacity of the rationale, not of recall: raising
   *  `recallQueryK` does not grow the payload this bounds. */
  rationaleSampleK: number;

  geometry: GeometryConfig;
  alphabet: AlphabetConfig;
  store: StoreConfig;
}

// ── Defaults ──

export const DEFAULT_CONFIG: MindConfig = {
  seed: 42,
  recallQueryK: 12,
  haloQueryK: 12,
  rationaleSampleK: 12,
  corpusLimitMax: 24,
  corpusClimbs: 24,
  corpusContextsPerClimb: 6,
  corpusSampleProbes: 6000,
  corpusPreviewBytes: 220,
  corpusSampleFloorBytes: 12,
  geometry: {
    maxGroup: 4,
  },
  alphabet: {
    roughness: 0.65,
    seedMask: 0xa1fa17,
  },
  store: {
    efSearch: 64,
    compactEveryNWrites: 50_000,
    batchSize: 256,
    bytesCacheMax: 20_000_000,
    recCacheBytes: 10_000_000,
    pendingGistBytes: 16_000_000,
    vectorCacheMb: 64,
    sqliteCacheMb: 64,
    coveredIdsMax: 100_000,
    chainCacheBytes: 16_000_000,
    graphCacheBytes: 512_000_000,
  },
};

// ── Config resolver: partial input + defaults = full config ──

export function resolveConfig(
  opts: Partial<Omit<MindConfig, "geometry" | "alphabet">> & {
    geometry?: Partial<GeometryConfig>;
    alphabet?: Partial<AlphabetConfig>;
  } = {},
): MindConfig {
  return {
    seed: opts.seed ?? DEFAULT_CONFIG.seed,
    recallQueryK: opts.recallQueryK ?? DEFAULT_CONFIG.recallQueryK,
    haloQueryK: opts.haloQueryK ?? DEFAULT_CONFIG.haloQueryK,
    rationaleSampleK: opts.rationaleSampleK ?? DEFAULT_CONFIG.rationaleSampleK,
    corpusLimitMax: opts.corpusLimitMax ?? DEFAULT_CONFIG.corpusLimitMax,
    corpusClimbs: opts.corpusClimbs ?? DEFAULT_CONFIG.corpusClimbs,
    corpusContextsPerClimb: opts.corpusContextsPerClimb ??
      DEFAULT_CONFIG.corpusContextsPerClimb,
    corpusSampleProbes: opts.corpusSampleProbes ??
      DEFAULT_CONFIG.corpusSampleProbes,
    corpusPreviewBytes: opts.corpusPreviewBytes ??
      DEFAULT_CONFIG.corpusPreviewBytes,
    corpusSampleFloorBytes: opts.corpusSampleFloorBytes ??
      DEFAULT_CONFIG.corpusSampleFloorBytes,
    geometry: {
      maxGroup: opts.geometry?.maxGroup ?? DEFAULT_CONFIG.geometry.maxGroup,
    },
    alphabet: {
      roughness: opts.alphabet?.roughness ?? DEFAULT_CONFIG.alphabet.roughness,
      seedMask: opts.alphabet?.seedMask ?? DEFAULT_CONFIG.alphabet.seedMask,
    },
    store: {
      efSearch: opts.store?.efSearch ?? DEFAULT_CONFIG.store.efSearch,
      compactEveryNWrites: opts.store?.compactEveryNWrites ??
        DEFAULT_CONFIG.store.compactEveryNWrites,
      batchSize: opts.store?.batchSize ?? DEFAULT_CONFIG.store.batchSize,
      bytesCacheMax: opts.store?.bytesCacheMax ??
        DEFAULT_CONFIG.store.bytesCacheMax,
      recCacheBytes: opts.store?.recCacheBytes ??
        DEFAULT_CONFIG.store.recCacheBytes,
      pendingGistBytes: opts.store?.pendingGistBytes ??
        DEFAULT_CONFIG.store.pendingGistBytes,
      vectorCacheMb: opts.store?.vectorCacheMb ??
        DEFAULT_CONFIG.store.vectorCacheMb,
      sqliteCacheMb: opts.store?.sqliteCacheMb ??
        DEFAULT_CONFIG.store.sqliteCacheMb,
      coveredIdsMax: opts.store?.coveredIdsMax ??
        DEFAULT_CONFIG.store.coveredIdsMax,
      chainCacheBytes: opts.store?.chainCacheBytes ??
        DEFAULT_CONFIG.store.chainCacheBytes,
      graphCacheBytes: opts.store?.graphCacheBytes ??
        DEFAULT_CONFIG.store.graphCacheBytes,
    },
  };
}
