// store-sqlite.ts — SQLite + rabitq-ivf persistence adapter.
//
// SQliteStore extends AbstractStore and implements only the bare essentials
// required for database communication: SQL schema, prepared statements, and
// VectorDatabase management. All domain logic — caching, dedup, interior-node
// indexing, geometric halo scheduling, buffer management — lives in the
// AbstractStore base class (store.ts).
//
// Two clearly separated concerns, each with its OWN vector index:
//
//   • STORAGE  — the content-addressed DAG (nodes, edges, metadata) in SQLite,
//     plus a VectorDatabase for node gists (resonant lookup), in its OWN
//     SQLite file (`<path>.content.vec`).
//   • COMPANY  — the distributional halo of each node: its accumulators in the
//     base, for only ingestion can write them, and a SEPARATE VectorDatabase
//     over them, in its own SQLite file (`<path>.halo.vec`).
//
// Write discipline:
//
//   • Integer node ids: a dense 0,1,2,… counter. SQLite stores them inline in
//     the rowid B-tree (no secondary index), child lists pack to 4 bytes each,
//     and the vector index keys on them as a 4-byte int32.
//   • One deferred WRITE TRANSACTION: node rows, edges and halo updates are
//     committed in batches on the flush cadence (and on close/snapshot) rather
//     than one implicit transaction per node.
//   • The base, what is derived from it (`<path>.derived.sqlite`) and the two
//     vector databases are independent files; each vector database persists to
//     its own on every write, with no separate serialisation step.

import { DatabaseSync } from "node:sqlite";
import { statSync, unlinkSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { WAL_PAUSE, WAL_RUN, WAL_STOP } from "./store-wal-worker.js";

import {
  AbstractStore,
  DERIVED_META_KEYS,
  type NodeId,
  type NodeRec,
  packKids,
  type Store,
  unpackKids,
} from "./store.js";
import { DEFAULT_CONFIG, type StoreConfig } from "./config.js";
import type { LinkRows } from "./links.js";
import {
  BRANCH,
  FLAT,
  LEAF,
  type NodeBlock,
  nodeOf,
  RECORD_BLOCK,
} from "./records.js";
import { VectorDatabase } from "./rabitq-ivf/src/index.js";

export interface SQliteStoreOptions extends Partial<StoreConfig> {
  path?: string;
  D?: number;
  /** The fold's window the store was written under. Defaults to the Mind's
   *  geometry.maxGroup. */
  maxGroup?: number;
  /** Query-side RaBitQ estimator precision for both vector indices. */
  queryBits?: number;
  /** Consolidate the write-ahead logs on a thread of their own
   *  (`store-wal-worker.ts`), so a commit seldom waits for the database
   *  file.  For a store being trained: the files it comes to hold are the
   *  same. */
  walThread?: boolean;
}

// THE BASE — what only ingestion can write (store.ts, "The record and what is
// derived from it"): the content-addressed DAG, the edges in learnt order, the
// wholes, the halo accumulators, the training metadata and the snapshot.
const SCHEMA_BASE = `

-- Content-addressed lookup goes through ONE small integer index: h is the
-- 32-bit hash of the row's content key (leaf bytes, or the packed kid ids of a
-- mixed branch). Indexing the hash instead of the blob itself means the lookup
-- index stores ~9 bytes per node rather than a full copy of every leaf and kid
-- blob (which would double the table); the point query fetches the h-candidates and
-- verifies the actual blob, so collisions cost a fetch, never a wrong id.
CREATE TABLE IF NOT EXISTS node (
  id   INTEGER PRIMARY KEY,
  leaf BLOB,
  kids BLOB,
  h    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_node_h ON node(h);
-- seq is a plain INTEGER PRIMARY KEY: rowids are assigned max+1 and edges are
-- never deleted, so insertion order is preserved without AUTOINCREMENT's
-- sqlite_sequence bookkeeping table.
CREATE TABLE IF NOT EXISTS edge (
  src INTEGER NOT NULL,
  dst INTEGER NOT NULL,
  seq INTEGER PRIMARY KEY
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_edge ON edge(src, dst);
-- Each holds its rows in learnt order (an index entry ends in the rowid, and
-- seq is the rowid), so the first rows of a fan-out are the first read.
CREATE INDEX IF NOT EXISTS idx_edge_src ON edge(src);
CREATE INDEX IF NOT EXISTS idx_edge_dst ON edge(dst);
CREATE TABLE IF NOT EXISTS halo (
  id   INTEGER PRIMARY KEY,
  mass REAL NOT NULL DEFAULT 0,
  vec  BLOB NOT NULL
);
-- WHOLES: the roots a deposit learnt whole (a context, a continuation, a bare
-- experience).  Recorded apart from the halo, which records company.
CREATE TABLE IF NOT EXISTS whole (
  id INTEGER PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS snapshot (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  val TEXT NOT NULL
);
`;

// THE DERIVED LAYER — rebuildable from the base alone (`Mind.rebuildDerived`),
// in its own file `<stem>.derived.sqlite` beside the base `<stem>.sqlite`.
const SCHEMA_DERIVED = `
-- Negative-lookup BLOOM FILTER over node.h — the RAM structure that lets the
-- content-addressed dedup probes (findLeaf/findBranch, the training hot path)
-- answer "definitely new content" without an idx_node_h descent.  Persisted
-- here at checkpoint/close with upto = the next node id NOT covered; on
-- open, rows with id >= upto (a crash's tail) are re-added by an incremental
-- rowid-range scan, so the filter can NEVER be missing an inserted hash — a
-- false negative would silently break hash-consing (duplicate mints), while
-- a false positive only costs one SQLite probe.
CREATE TABLE IF NOT EXISTS bloom (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  bits BLOB NOT NULL,
  n    INTEGER NOT NULL,
  upto INTEGER NOT NULL
);
-- The reverse structural edge child→parent. A WITHOUT ROWID table clustered on
-- (child, parent) IS the lookup index: parents(child) is one B-tree descent to a
-- contiguous run, with no separate rowid heap and no secondary index to maintain
-- (~2x smaller than a heap table + idx_kid_child). The composite primary key also
-- gives free (child,parent) dedup, so a child repeated within one branch's kids
-- never writes a duplicate row.
CREATE TABLE IF NOT EXISTS kid (
  child  INTEGER NOT NULL,
  parent INTEGER NOT NULL,
  PRIMARY KEY (child, parent)
) WITHOUT ROWID;
-- CONTAINMENT: the chunks a sub-span flat branch OVERLAPS (inside one, or across
-- a boundary), for children that are not among any parent's kids list.  The
-- climb through them reads a window's neighbourhood.  Kept SEPARATE from kid so
-- parents() — the structural climb — is untouched; containersSlice() serves the climbing surface of orphan flat
-- branches durably (a session-local map would be lost on restart).
-- LOG-STRUCTURED PACKED PAGES: a child's parents are int32-packed blobs split
-- across (child, seq) rows.  A flush APPENDS one page holding only the NEW
-- parents (never reading the list back), then geometrically merges adjacent
-- pages (byte concat; full dedup when a merge reaches the seq-0 base page), so
-- page count stays O(log fan-in) and total merge I/O is amortized linear.
-- This keeps the packed format's ~4 B/parent density (contain is ~11% of a
-- trained store; one B-tree cell per pair measures 2.3× larger) without
-- re-writing a child's WHOLE list per flush, which a single row per child would
-- cost — quadratic in a hot window's corpus-sized fan-in.  Transient duplicates may exist across pages until a base merge;
-- the store's reader (containersSlice()) dedups.
-- The (child, seq) key is packed into the INTEGER PRIMARY KEY (rowid) as
-- child·2^8 + seq — exact in a JS double for every valid id, and a child's
-- pages are one contiguous rowid range.  The geometric merge bounds live page
-- counts (and thus seq) to O(log fan-in) ≪ 2^8, and a narrow band keeps the
-- rowid varint within ~1 byte of the bare child id.  A rowid table, NOT a
-- WITHOUT ROWID one: index B-tree cells cap at ~¼ page, so at 1 KiB pages any child beyond ~55 parents would spill each
-- page row onto a mostly-empty overflow page (measured +26% table size).
CREATE TABLE IF NOT EXISTS contain (
  id      INTEGER PRIMARY KEY,
  parents BLOB NOT NULL
);
-- CANONICAL-FORM index (Store.canonAdd/canonFind): h is the 32-bit hash of a
-- node's CANONICAL content key (the modality's canonicalizer output — case-
-- folded, whitespace-collapsed text, etc.; the store never sees the key
-- itself, only its hash).  Same hash-then-verify discipline as idx_node_h:
-- the caller re-canonicalizes each candidate's bytes before trusting it, so
-- a collision costs a read, never a wrong id.  WITHOUT ROWID on (h, id):
-- the composite key IS the lookup index and gives free dedup.
CREATE TABLE IF NOT EXISTS canon (
  h  INTEGER NOT NULL,
  id INTEGER NOT NULL,
  PRIMARY KEY (h, id)
) WITHOUT ROWID;
-- The canon index's negative filter, persisted so an open does not rescan the
-- h column (seconds on a trained store).  Written in the SAME transaction as
-- the canon rows it covers, stamped with the meta 'canon.upto' of that commit;
-- a stamp that disagrees with the meta (rows a writer added without it) makes
-- the filter stale, and it is rebuilt from the table instead.
CREATE TABLE IF NOT EXISTS canon_bloom (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  bits BLOB NOT NULL,
  n    INTEGER NOT NULL,
  upto TEXT NOT NULL
);
-- CONSTITUENT SKETCH (Store.sketchGet/sketchPut): the bottom-k minimal
-- constituents of a node's subtree, k = √D, chosen by identity hash.  The blob is
-- a packed int32 little-endian run, already in hash order; an EMPTY blob is a
-- real answer (a minimal unit has no constituents) and a MISSING ROW means
-- "not yet computed" — the two must stay distinguishable, which is why absence
-- is a missing row rather than an empty blob sentinel.  (node:sqlite binds a
-- zero-length Uint8Array as NULL, so the column is nullable and a NULL blob
-- reads back as the empty sketch — the ROW is what records "computed".)
-- Measured on the trained
-- store: 80.8% of nodes sketch EMPTY, mean 1.14 ids, ~72 MB over 15.7M nodes.
CREATE TABLE IF NOT EXISTS sketch (
  id  INTEGER PRIMARY KEY,
  ids BLOB
);
-- The derived layer's own cursors (canon.upto, the compaction watermark) and
-- 'derived.base': the base's next node id and last commit when this layer
-- last held all of it.
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  val TEXT NOT NULL
);
`;

/** Blocked Bloom filter over 32-bit content hashes.  k=4 bit positions per
 *  key via double hashing; at the maintained ≥12 bits/key the false-positive
 *  rate stays under ~1%, so ≥99% of miss-probes skip SQLite entirely.  The
 *  step mixes the hash's high bits in: positions read off `h` alone below the
 *  mask would make every stored hash sharing those bits a match (≈ n/2^log2,
 *  1 in 16 at 16 bits/key; measured 5.3% of probes on 31.7M nodes).
 *  No deletions (nodes are never deleted), so growth is a rebuild. */
class NodeBloom {
  bits: Uint8Array;
  mask: number;
  n = 0;
  constructor(log2bits: number) {
    this.bits = new Uint8Array(1 << (log2bits - 3));
    this.mask = (1 << log2bits) - 1 >>> 0;
  }
  add(h: number): void {
    const h2 = (Math.imul(h ^ (h >>> 16), 0x9e3779b1) | 1) >>> 0;
    let x = h >>> 0;
    const bits = this.bits;
    const mask = this.mask;
    for (let i = 0; i < 4; i++) {
      const b = x & mask;
      bits[b >> 3] |= 1 << (b & 7);
      x = (x + h2) >>> 0;
    }
    this.n++;
  }
  mightContain(h: number): boolean {
    const h2 = (Math.imul(h ^ (h >>> 16), 0x9e3779b1) | 1) >>> 0;
    let x = h >>> 0;
    const bits = this.bits;
    const mask = this.mask;
    for (let i = 0; i < 4; i++) {
      const b = x & mask;
      if ((bits[b >> 3] & (1 << (b & 7))) === 0) return false;
      x = (x + h2) >>> 0;
    }
    return true;
  }
  /** Whether the filter is due for a bigger rebuild (< 12 bits/key).  At the
   *  ceiling there is none, and the false positives drift up instead. */
  get saturated(): boolean {
    const bits = this.bits.length * 8;
    return this.n * 12 > bits && bits < 2 ** BLOOM_LOG2_MAX;
  }
}

const BLOOM_LOG2_MAX = 30;

/** log2 of the bloom bit count sized for `n` keys at 16 bits/key, clamped to
 *  [17, {@link BLOOM_LOG2_MAX}] — 16 KiB floor, 128 MiB ceiling (past ~90M
 *  nodes the FPR is allowed to drift up rather than RAM). */
function bloomLog2For(n: number): number {
  let log2 = 17;
  while (log2 < BLOOM_LOG2_MAX && (1 << log2) < n * 16) log2++;
  return log2;
}

/** Below this node count the filter is NOT persisted: a rebuild scan at open
 *  is instant at this size, and the blob would dominate a small store's
 *  on-disk footprint. */
const BLOOM_PERSIST_MIN_NODES = 65_536;

/** Keys read at once where a relation is read whole. */
const LINK_BLOCK = 1024;

/** How large a write-ahead log may grow before the writer ends it, under a
 *  WAL thread ({@link SQliteStore.boundWal}): transient disk, gone at close. */
const WAL_BOUND_BYTES = 256 * 1024 * 1024;

export class SQliteStore extends AbstractStore implements Store {
  private readonly opts: SQliteStoreOptions;
  private readonly vectorCacheMb: number;
  private readonly sqliteCacheMb: number;
  private readonly vectorSeed: number;

  // ── the two SEPARATE vector indices ───────────────────────────────────
  private content: VectorDatabase | null = null; // STORAGE: node gists
  private halos: VectorDatabase | null = null; // COMPANY: halos

  private sqlite: DatabaseSync | null = null;
  /** The derived layer's connection: `<stem>.derived.sqlite`. */
  private derived: DatabaseSync | null = null;

  // Deferred write transaction guard.
  private _inTx = false;

  // ── negative dedup filter ──────────────────────────────────────────────
  /** Bloom filter over every node row's content hash `h`.  The dedup probes
   *  consult it first: "definitely absent" answers the training hot path's
   *  dominant miss case in RAM (profiled: the SQLite probes were 38.7% of
   *  ingest wall at 2.9M nodes).  INVARIANT: every inserted h is added
   *  before the probe that could see it — a false negative would mint a
   *  duplicate node and silently break hash-consing. */
  private _bloom: NodeBloom | null = null;
  /** The same negative filter over the CANON index's key hashes.  Recognition's
   *  canonical admission and the join's canonical entity scan ask `canonFind`
   *  once per probed span, and almost every answer is "no such key" — on an
   *  index that is often EMPTY (it is built only by `buildCanonIndex`).
   *  Loaded on first use from `canon_bloom` when its stamp matches the meta,
   *  else built by one sequential scan of the h column; kept exact on
   *  `canonAdd` (rebuilt bigger from the table, uncommitted rows included,
   *  when growth saturates it) and persisted with the commit that wrote the
   *  rows.  The canon table is never deleted from, so the filter can never
   *  hold a false negative: a miss it reports is a miss the query would have
   *  returned. */
  private _canonBloom: NodeBloom | null = null;
  /** The in-memory canon filter differs from the persisted one. */
  private _canonBloomDirty = false;

  private _insertNode: any = null;
  private _insertKid: any = null;
  private _selParents: any = null;
  private _selHalo: any = null;
  private _upHalo: any = null;
  private _selLeaf: any = null;
  private _selFlat: any = null;
  private _selKids: any = null;
  private _selNode: any = null;
  private _selBlock: any = null;
  private _insertEdge: any = null;
  private _selNext: any = null;
  private _selPrev: any = null;
  private _insCanon: any = null;
  private _selCanon: any = null;
  private _cntCanon: any = null;
  private _insSketch: any = null;
  private _selSketch: any = null;
  private _selContentFrom: any = null;
  private _insSnapshot: any = null;
  private _selSnapshot: any = null;

  constructor(opts: SQliteStoreOptions = {}) {
    const d = DEFAULT_CONFIG.store;
    // Resolve config from opts, falling back to defaults.
    const config: StoreConfig = {
      efSearch: opts.efSearch ?? d.efSearch,
      compactEveryNWrites: opts.compactEveryNWrites ?? d.compactEveryNWrites,
      batchSize: opts.batchSize ?? d.batchSize,
      bytesCacheMax: opts.bytesCacheMax ?? d.bytesCacheMax,
      recCacheBytes: opts.recCacheBytes ?? d.recCacheBytes,
      pendingGistBytes: opts.pendingGistBytes ?? d.pendingGistBytes,
      vectorCacheMb: opts.vectorCacheMb ?? d.vectorCacheMb,
      sqliteCacheMb: opts.sqliteCacheMb ?? d.sqliteCacheMb,
      coveredIdsMax: opts.coveredIdsMax ?? d.coveredIdsMax,
      chainCacheBytes: opts.chainCacheBytes ?? d.chainCacheBytes,
      graphCacheBytes: opts.graphCacheBytes ?? d.graphCacheBytes,
    };
    const D = opts.D ?? 1024;
    const maxGroup = opts.maxGroup ?? DEFAULT_CONFIG.geometry.maxGroup;
    super(config, D, maxGroup);

    this.opts = opts;
    this.vectorCacheMb = opts.vectorCacheMb ?? d.vectorCacheMb;
    this.sqliteCacheMb = opts.sqliteCacheMb ?? d.sqliteCacheMb;
    this.vectorSeed = (0x51f15e ^ 0x9e3779b9) >>> 0;
    this._ready = this._dbOpen();
  }

  // ── Vector-DB paths ───────────────────────────────────────────────────

  private vectorDbPath(name: "content" | "halo"): string {
    const stem = this.opts.path ?? ":memory:";
    if (stem === ":memory:") return ":memory:";
    return `${stem}.${name}.vec`;
  }

  private openVectorDB(name: "content" | "halo"): VectorDatabase {
    return new VectorDatabase({
      dbPath: this.vectorDbPath(name),
      dim: this.D,
      efSearch: this.efSearch,
      // Query-side estimator precision: at 4 bits tight gist clusters misrank.
      // The codes on disk are independent of it.
      queryBits: this.opts.queryBits ?? 8,
      seed: this.vectorSeed,
      cacheSizeMb: this.vectorCacheMb,
    });
  }

  // ── Abstract method implementations ───────────────────────────────────

  // -- Lifecycle --

  /** The pragmas both files of the store run under. */
  private configure(db: DatabaseSync): DatabaseSync {
    // Page size matched to the store's row grain BEFORE any table exists (a
    // no-op on a non-empty database). Every table here holds small rows —
    // packed kid/contain pairs, byte-packed flat branches, packed halos —
    // so SQLite's default 4 KiB pages carry mostly slack; 1 KiB pages keep
    // leaf-page fill high at a negligible extra tree depth.
    db.exec("PRAGMA page_size = 1024;");
    // WAL + NORMAL sync: crash-safe (WAL commits are atomic) without a full
    // fsync per commit — the same discipline the vector databases use.
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
    // SQLite's autocheckpoint default is 1000 PAGES — 1 MiB at this store's
    // 1 KiB page size — so at training write rates nearly every batch commit
    // would cross the threshold and pay a synchronous checkpoint: random writes
    // into a GB-scale main file (on a 7.5M-node store ~114 ms PER COMMIT, ~19%
    // of ingest wall-clock).  64 MiB of WAL between checkpoints coalesces hot-page
    // rewrites and amortizes the checkpoint's fixed cost; crash-safety is
    // unchanged (WAL recovery replays it), the only trade is a bounded,
    // fixed-size WAL file.
    //
    // With a WAL thread the writer never consolidates on a commit's account:
    // the thread does, and the writer only ends a log grown past its bound
    // ({@link boundWal}), waiting out the thread's pass if one is running.
    this.consolidateOnCommit(db, !this.opts.walThread);
    if (this.opts.walThread) db.exec("PRAGMA busy_timeout = 60000;");
    // Page cache for the DAG tables.  Content-addressed dedup (findLeaf /
    // findBranch), parent probes and contain appends are millions of point
    // queries per session against a file that outgrows SQLite's ~2 MiB
    // default cache almost immediately; every miss is a file read on the
    // ingest hot path.  Negative = KiB budget (size-based, page-size
    // independent).  Latency only — results identical at any value.
    const cacheKb = Math.max(0, Math.floor(this.sqliteCacheMb * 1024));
    if (cacheKb > 0) {
      db.exec(`PRAGMA cache_size = -${cacheKb};`);
      // What that cache misses is read where the system keeps it, mapped, and
      // not through a call and a copy per page.
      db.exec(`PRAGMA mmap_size = ${2 ** 40};`);
    }
    return db;
  }

  /** Whether a commit consolidates its file's log once it holds 64 MiB. */
  private consolidateOnCommit(db: DatabaseSync, on: boolean): void {
    db.exec(`PRAGMA wal_autocheckpoint = ${on ? 65536 : 0};`);
  }

  protected async _dbOpen(): Promise<void> {
    const stem = this.opts.path ?? ":memory:";
    const sp = stem === ":memory:" ? ":memory:" : `${stem}.sqlite`;
    this.sqlite = this.configure(new DatabaseSync(sp));
    this.sqlite.exec(SCHEMA_BASE);
    this.derived = this.configure(
      new DatabaseSync(
        sp === ":memory:" ? ":memory:" : `${stem}.derived.sqlite`,
      ),
    );
    this.derived.exec(SCHEMA_DERIVED);

    // Recover D from a previous run so loadFromStore() can bootstrap with any
    // default — the real value is read from meta before vector indices load.
    // The meta table always exists here (SCHEMA_BASE creates it), so these
    // reads run bare: a throw is a genuine storage fault, and swallowing it
    // would let the store proceed with a default D/maxGroup that silently
    // disagrees with what training persisted.
    {
      const row = this.sqlite.prepare(
        "SELECT val FROM meta WHERE key = 'train.D'",
      ).get() as { val: string } | undefined;
      if (row) {
        const d = Number(row.val);
        if (Number.isInteger(d) && d > 0) this._D = d;
      }
    }

    // The window this store was written under.
    {
      const row = this.sqlite.prepare(
        "SELECT val FROM meta WHERE key = 'geometry.maxGroup'",
      ).get() as { val: string } | undefined;
      if (row) {
        const g = Number(row.val);
        if (Number.isInteger(g) && g > 0) this._maxGroup = g;
      }
    }

    // Recover the TRAINING seed exactly as D and maxGroup are recovered.  The
    // seed seeds the alphabet and the seat keyring (mind.ts), so a Mind that
    // folds a query under any other seed lands in a different vector space
    // than the one this artifact's nodes were folded into — recognition,
    // resonance and every mechanism downstream then read the wrong space.  The
    // trainer persists `train.seed` and refuses to resume against a store
    // trained with a different one (example/train_base/main.ts), so the value
    // is authoritative for this artifact.  Absent on a store that was never
    // trained, where the caller's configured seed stands.
    {
      const row = this.sqlite.prepare(
        "SELECT val FROM meta WHERE key = 'train.seed'",
      ).get() as { val: string } | undefined;
      if (row) {
        const s = Number(row.val);
        if (Number.isInteger(s) && s >= 0) this._trainSeed = s;
      }
    }

    // …and kept from the first opening, with or without a Mind over it.
    this.sqlite.prepare(
      "INSERT OR IGNORE INTO meta (key, val) VALUES ('geometry.maxGroup', ?)",
    ).run(String(this._maxGroup));

    this.content = this.openVectorDB("content");
    this.halos = this.openVectorDB("halo");
    if (this.opts.walThread && sp !== ":memory:") {
      const flag = new Int32Array(new SharedArrayBuffer(4));
      const worker = new Worker(
        new URL("./store-wal-worker.js", import.meta.url),
        {
          workerData: {
            walFlag: flag.buffer,
            walFiles: [
              sp,
              `${stem}.derived.sqlite`,
              this.vectorDbPath("content"),
              this.vectorDbPath("halo"),
            ],
          },
        },
      );
      // A store nobody closes must not hold the process open; and a thread
      // that ends unasked leaves the writer consolidating, as without one.
      worker.unref();
      worker.on("error", (e) => {
        console.warn("sema: the WAL thread stopped; commits consolidate:", e);
      });
      const ended = new Promise<void>((done) =>
        worker.once("exit", () => {
          if (this._wal?.worker === worker) {
            this._wal = null;
            for (const db of [this.sqlite, this.derived]) {
              if (db) this.consolidateOnCommit(db, true);
            }
          }
          done();
        })
      );
      this._wal = { worker, flag, ended };
    }

    // Ids are dense (0,1,2,…) and never deleted, so MAX(id)+1 IS the next id
    // — one rightmost B-tree descent on the rowid, O(log n).  (COUNT(*) gives
    // the same value but scans every leaf page.)
    this._nextId = ((this.sqlite.prepare(
      "SELECT MAX(id) AS m FROM node",
    ).get() as { m: number | null }).m ?? -1) + 1;

    this._derivedCatchUp();
    this._bloomLoad();
  }

  /** Where the derived layer stands behind the base (see {@link
   *  Store.derivedLag}); null when current. */
  private _derivedFrom: number | null = null;

  /** On open: a store whose derived layer lacks the base's last commit
   *  re-derives what the store alone can — the reverse index of the nodes it
   *  has not seen — and records where the rest (containment, read off the
   *  deposits' trees, and the vectors) must resume.  A layer AHEAD of the base (its
   *  file outlived commits the base lost, or came with another base) names
   *  nodes the base does not hold: it is no layer of this base, and is dropped
   *  to be derived whole. */
  private _derivedCatchUp(): void {
    this._commits = Number(this._dbGetMeta("base.commits") ?? 0);
    const held = this._dbGetMeta("derived.base");
    if (held === this.baseMark()) {
      this._edgeSrcCount = Number(this._dbGetMeta("derived.sources") ?? -1);
      return;
    }
    const [nodes, commits] = (held ?? "0:0").split(":").map(Number);
    const ahead = nodes > this._nextId || commits > this._commits;
    if (ahead) {
      this._dbBeginTx();
      this._dbClearDerived();
      this._dbCommitTx();
    }
    if (this._nextId === 0) return;
    const covered = ahead ? 0 : nodes;
    this._derivedFrom = covered;
    const scan = this.sqlite!.prepare(
      "SELECT id, kids FROM node WHERE id >= ? AND kids IS NOT NULL " +
        "AND length(kids) > 0 ORDER BY id",
    );
    scan.setReturnArrays(true);
    this._dbBeginTx();
    for (
      const [id, kids] of scan.iterate(covered) as IterableIterator<
        [number, Uint8Array]
      >
    ) {
      for (const c of unpackKids(kids)) {
        if (c < 0 && c >= -256) continue;
        this._dbInsertKid(c, id);
      }
    }
    this._dbCommitTx();
  }

  /** {@link Store.derivedLag} */
  override derivedLag(): number | null {
    return this._derivedFrom;
  }

  /** {@link Store.markDerivedCurrent} */
  override markDerivedCurrent(): void {
    this._derivedFrom = null;
    this._stamped = ""; // the mark may have been dropped with its layer
    this._dbStampDerived();
  }

  // ── negative dedup filter: load / rebuild / persist ────────────────────

  /** Restore the persisted filter and top up the rows a crash left uncovered
   *  (id ≥ stored `upto`); a missing/undersized blob forces a full rebuild.
   *  Clean-close sessions restart with a 0-row top-up. */
  private _bloomLoad(): void {
    const row = this.derived!.prepare(
      "SELECT bits, n, upto FROM bloom WHERE id = 1",
    ).get() as { bits: Uint8Array; n: number; upto: number } | undefined;
    const wantLog2 = bloomLog2For(this._nextId);
    if (row && row.bits.length * 8 >= (1 << wantLog2)) {
      const log2 = 31 - Math.clz32(row.bits.length * 8);
      const b = new NodeBloom(log2);
      b.bits.set(row.bits);
      b.n = row.n;
      this._bloom = b;
      this._bloomTopUp(row.upto);
    } else {
      this._bloomRebuild();
    }
  }

  /** Re-add the hashes of rows with id ≥ `from` (the tail a crash cut off).
   *  Re-adding a hash twice only re-sets its bits — never a correctness
   *  issue — so overlap with the persisted coverage is harmless. */
  private _bloomTopUp(from: number): void {
    if (from >= this._nextId) return;
    const b = this._bloom!;
    const scan = this.sqlite!.prepare("SELECT h FROM node WHERE id >= ?");
    scan.setReturnArrays(true);
    for (const r of scan.iterate(from) as IterableIterator<[number]>) {
      b.add(r[0]);
    }
  }

  /** Build a fresh filter sized for the current node count from one
   *  sequential scan of the h column.  Called at open when no usable blob is
   *  stored, and again whenever growth saturates the bits-per-key budget. */
  private _bloomRebuild(): void {
    const b = new NodeBloom(bloomLog2For(this._nextId));
    b.n = 0;
    if (this._nextId > 0) {
      const scan = this.sqlite!.prepare("SELECT h FROM node");
      scan.setReturnArrays(true);
      for (const r of scan.iterate() as IterableIterator<[number]>) {
        // add() counts n itself.
        b.add(r[0]);
      }
    }
    this._bloom = b;
  }

  /** Persist the filter with its coverage watermark.  Runs inside the
   *  caller's transaction when one is open (checkpoint/close both flush
   *  first). */
  private _bloomPersist(): void {
    if (!this._bloom || !this.derived) return;
    if (this._nextId < BLOOM_PERSIST_MIN_NODES) return;
    this.derived.prepare(
      "INSERT INTO bloom (id, bits, n, upto) VALUES (1, ?, ?, ?) " +
        "ON CONFLICT(id) DO UPDATE SET bits = excluded.bits, " +
        "n = excluded.n, upto = excluded.upto",
    ).run(this._bloom.bits, this._bloom.n, this._nextId);
  }

  protected _dbClose(): void {
    if (this.sqlite) {
      this._bloomPersist();
      this._canonBloomPersist();
    }
    if (this.content) {
      this.content.close();
      this.content = null;
    }
    if (this.halos) {
      this.halos.close();
      this.halos = null;
    }
    if (this.derived) {
      this.derived.close();
      this.derived = null;
    }
    if (this.sqlite) {
      this.sqlite.close();
      this.sqlite = null;
    }
  }

  // -- Transaction --

  protected _dbBeginTx(): void {
    if (this._inTx || !this.sqlite) return;
    this.sqlite.exec("BEGIN");
    this.derived!.exec("BEGIN");
    this._inTx = true;
  }

  /** The base commits FIRST.  Two files never commit as one (WAL), so a crash
   *  between the two commits leaves the derived layer BEHIND the base — rows
   *  missing for the last nodes, repaired on the next open — and never ahead
   *  of it, naming nodes that do not exist. */
  protected _dbCommitTx(): void {
    if (!this._inTx || !this.sqlite) return;
    // The canon filter commits WITH the rows it covers — see canon_bloom.
    this._canonBloomPersist();
    this._dbSetMeta("base.commits", String(++this._commits));
    this._inTx = false; // clear first so a throw can't wedge us mid-commit
    this.sqlite.exec("COMMIT");
    this.derived!.exec("COMMIT");
    this.boundWal();
  }

  /** Written once the indexes hold the base's last commit: a crash before it
   *  leaves them behind the mark, and the repair begins there. */
  protected override _dbStampDerived(): void {
    if (!this.sqlite || this._derivedFrom !== null) return;
    const mark = this.baseMark();
    if (this._stamped === mark) return;
    this._dbSetMeta("derived.base", mark);
    this._dbSetMeta("derived.sources", String(this.edgeSourceCount()));
    this._stamped = mark;
  }
  /** What `derived.base` holds. */
  private _stamped = "";
  /** The commits the base has made: a deposit of known nodes adds an edge or
   *  pours a halo, and no node. */
  private _commits = 0;
  /** The base as last committed: its next node id, and which commit it is. */
  private baseMark(): string {
    return `${this._nextId}:${this._commits}`;
  }

  /** End a log that has grown past {@link WAL_BOUND_BYTES}.  The store keeps
   *  a write transaction open from one commit to the next, and a log restarts
   *  only when a writer finds ALL of it consolidated — which, the thread
   *  always being one commit behind, would never happen: the file would grow
   *  with the run.  Here, between two transactions, the writer finishes what
   *  the thread has left (one commit's pages) and the log starts over. */
  private boundWal(): void {
    if (this._wal === null) return;
    const stem = this.opts.path!;
    for (
      const [db, file] of [
        [this.sqlite!, `${stem}.sqlite`],
        [this.derived!, `${stem}.derived.sqlite`],
      ] as const
    ) {
      let size = 0;
      try {
        size = statSync(`${file}-wal`).size;
      } catch {
        continue; // no log yet
      }
      if (size >= WAL_BOUND_BYTES) {
        db.prepare("PRAGMA wal_checkpoint(RESTART)").get();
      }
    }
  }

  // -- Node CRUD --

  protected _dbInsertNode(
    id: NodeId,
    leaf: Uint8Array | null,
    kids: Uint8Array | null,
    h: number,
  ): void {
    if (!this._insertNode) {
      this._insertNode = this.sqlite!.prepare(
        "INSERT INTO node (id, leaf, kids, h) VALUES (?, ?, ?, ?)",
      );
    }
    this._insertNode.run(id, leaf, kids, h);
    // The filter must see every inserted hash BEFORE any probe could — the
    // add sits in the same synchronous call as the row insert.
    const b = this._bloom!;
    b.add(h);
    if (b.saturated) this._bloomRebuild();
  }

  protected _dbGetNode(id: NodeId): NodeRec | null {
    if (!this._selNode) {
      this._selNode = this.sqlite!.prepare(
        "SELECT id, leaf, kids FROM node WHERE id = ?",
      );
    }
    const r = this._selNode.get(id) as
      | { id: number; leaf: Uint8Array | null; kids: Uint8Array | null }
      | undefined;
    if (!r) return null;
    // A zero-length kids blob marks a FLAT branch: the leaf column holds its
    // bytes and the kid list is derived, one implicit leaf per byte.
    return r.kids === null
      ? nodeOf(id, LEAF, r.leaf!)
      : r.kids.length === 0
      ? nodeOf(id, FLAT, r.leaf!)
      : nodeOf(id, BRANCH, r.kids);
  }

  /** {@link AbstractStore._dbNodeBlock} */
  protected _dbNodeBlock(first: NodeId): NodeBlock | null {
    this._selBlock ??= this.sqlite!.prepare(
      "SELECT json_group_array(4 * length(own) + kind) AS sizes, " +
        "CAST(group_concat(own, '') AS BLOB) AS data FROM (SELECT " +
        `CASE WHEN kids IS NULL THEN ${LEAF} WHEN length(kids) = 0 ` +
        `THEN ${FLAT} ELSE ${BRANCH} END AS kind, coalesce(leaf, kids) AS own ` +
        "FROM node WHERE id >= ? AND id < ? ORDER BY id)",
    );
    const r = this._selBlock.get(first, first + RECORD_BLOCK) as {
      sizes: string;
      data: Uint8Array | null;
    };
    const sizes = JSON.parse(r.sizes) as number[];
    return sizes.length === RECORD_BLOCK
      ? { sizes, data: r.data ?? new Uint8Array(0) }
      : null;
  }

  protected _dbFindLeaf(
    h: number,
    bytes: Uint8Array,
  ): NodeId | null {
    if (this._bloom && !this._bloom.mightContain(h)) return null;
    if (!this._selLeaf) {
      this._selLeaf = this.sqlite!.prepare(
        "SELECT id FROM node WHERE h = ? AND leaf = ? AND kids IS NULL LIMIT 1",
      );
    }
    const row = this._selLeaf.get(h, bytes) as { id: number } | undefined;
    return row ? row.id : null;
  }

  protected _dbFindBranchByLeaf(
    h: number,
    bytes: Uint8Array,
  ): NodeId | null {
    if (this._bloom && !this._bloom.mightContain(h)) return null;
    if (!this._selFlat) {
      this._selFlat = this.sqlite!.prepare(
        "SELECT id FROM node WHERE h = ? AND leaf = ? AND kids IS NOT NULL LIMIT 1",
      );
    }
    const row = this._selFlat.get(h, bytes) as { id: number } | undefined;
    return row ? row.id : null;
  }

  /** The node filter alone: never a false negative (every inserted hash is
   *  added before any probe can see it), so `false` is exact. */
  protected override _dbFlatMayExist(h: number, bytes: Uint8Array): boolean {
    if (this._bloom === null) return super._dbFlatMayExist(h, bytes);
    return this._bloom.mightContain(h);
  }

  protected _dbFindBranchByKids(
    h: number,
    packed: Uint8Array,
  ): NodeId | null {
    if (this._bloom && !this._bloom.mightContain(h)) return null;
    if (!this._selKids) {
      this._selKids = this.sqlite!.prepare(
        "SELECT id FROM node WHERE h = ? AND kids = ? LIMIT 1",
      );
    }
    const row = this._selKids.get(h, packed) as { id: number } | undefined;
    return row ? row.id : null;
  }

  // -- Kid (structural parent) edges --

  protected _dbInsertKid(child: NodeId, parent: NodeId): boolean {
    if (!this._insertKid) {
      this._insertKid = this.derived!.prepare(
        "INSERT OR IGNORE INTO kid (child, parent) VALUES (?, ?)",
      );
    }
    return this._insertKid.run(child, parent).changes > 0;
  }

  protected _dbGetParents(id: NodeId): NodeId[] {
    if (!this._selParents) {
      this._selParents = this.derived!.prepare(
        "SELECT parent FROM kid WHERE child = ?",
      );
    }
    return (this._selParents.all(id) as Array<{ parent: number }>).map((r) =>
      r.parent
    );
  }

  // -- Containment --

  private _selParentsFirst: any = null;
  protected _dbGetParentsFirst(id: NodeId, limit: number): NodeId[] {
    if (!this._selParentsFirst) {
      this._selParentsFirst = this.derived!.prepare(
        "SELECT parent FROM kid WHERE child = ? ORDER BY parent LIMIT ?",
      );
    }
    return (this._selParentsFirst.all(id, limit) as Array<{ parent: number }>)
      .map((r) => r.parent);
  }

  private _selParentBeyond: any = null;
  /** The (n+1)-th parent row's existence: SQLite steps past `n` index entries
   *  without handing them to JS. */
  protected override _dbParentsExceed(id: NodeId, n: number): boolean {
    if (!this._selParentBeyond) {
      this._selParentBeyond = this.derived!.prepare(
        "SELECT 1 FROM kid WHERE child = ? LIMIT 1 OFFSET ?",
      );
    }
    return this._selParentBeyond.get(id, n) !== undefined;
  }

  /** Width of the seq band inside the packed contain rowid: rowid =
   *  child·SEQ_SPAN + seq.  Page sizes are geometric, so a chain of k live
   *  pages needs a base of ≥ 2^k · 4 bytes — seq stays ≤ ~50 for any
   *  physically possible list; the append path guards the band anyway. */
  private static readonly SEQ_SPAN = 1 << 8;

  private _selContainExists: any = null;
  protected _dbContainExists(child: NodeId): boolean {
    if (!this._selContainExists) {
      // A probe of the child's rowid range — one descent.
      this._selContainExists = this.derived!.prepare(
        "SELECT 1 AS one FROM contain WHERE id >= ? AND id < ? LIMIT 1",
      );
    }
    const base = child * SQliteStore.SEQ_SPAN;
    return this._selContainExists.get(base, base + SQliteStore.SEQ_SPAN) !==
      undefined;
  }

  private _selContainPages: any = null;
  /** The child's page directory — (seq, byte length) per page, O(log fan-in)
   *  rows, each read from the cell header without loading the blob. */
  private containPages(child: NodeId): Array<{ seq: number; len: number }> {
    if (!this._selContainPages) {
      this._selContainPages = this.derived!.prepare(
        "SELECT id, length(parents) AS len FROM contain " +
          "WHERE id >= ? AND id < ? ORDER BY id",
      );
    }
    const base = child * SQliteStore.SEQ_SPAN;
    return (this._selContainPages.all(
      base,
      base + SQliteStore.SEQ_SPAN,
    ) as Array<{ id: number; len: number }>)
      .map((r) => ({ seq: r.id - base, len: r.len }));
  }

  private _selContainPageSub: any = null;
  private _selContainPage: any = null;
  private containPage(child: NodeId, seq: number): Uint8Array {
    if (!this._selContainPage) {
      this._selContainPage = this.derived!.prepare(
        "SELECT parents FROM contain WHERE id = ?",
      );
    }
    return (this._selContainPage.get(child * SQliteStore.SEQ_SPAN + seq) as {
      parents: Uint8Array;
    }).parents;
  }

  protected _dbGetContainParentsSlice(
    child: NodeId,
    offset: number,
    limit: number,
  ): NodeId[] {
    if (!this._selContainPageSub) {
      // substr on a BLOB returns bytes: unpack only the requested span.
      this._selContainPageSub = this.derived!.prepare(
        "SELECT substr(parents, 1 + ? * 4, ? * 4) AS page " +
          "FROM contain WHERE id = ?",
      );
    }
    let out: NodeId[] = [];
    let skip = offset;
    for (const seg of this.containPages(child)) {
      const n = seg.len >>> 2;
      if (skip >= n) {
        skip -= n;
        continue;
      }
      const take = Math.min(limit - out.length, n - skip);
      const row = this._selContainPageSub.get(
        skip,
        take,
        child * SQliteStore.SEQ_SPAN + seg.seq,
      ) as
        | { page: Uint8Array }
        | undefined;
      if (row && row.page.length > 0) {
        const rows = unpackKids(row.page);
        out = out.length === 0 ? rows : out.concat(rows);
      }
      skip = 0;
      if (out.length >= limit) break;
    }
    return out;
  }

  private _upsContainPage: any = null;
  private _delContainPage: any = null;
  protected _dbAppendContain(child: NodeId, parents: NodeId[]): void {
    if (parents.length === 0) return;
    if (!this._upsContainPage) {
      this._upsContainPage = this.derived!.prepare(
        "INSERT INTO contain (id, parents) VALUES (?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET parents = excluded.parents",
      );
      this._delContainPage = this.derived!.prepare(
        "DELETE FROM contain WHERE id = ?",
      );
    }
    // Fold stored tail pages into the new page IN MEMORY, then write ONCE.
    // Merge rule per fold: below a 256-byte floor always merge (most children
    // have a handful of parents — two tiny rows would double their per-row
    // overhead for no amortization benefit); above it, merge only while the
    // stored page is ≤ 2× the accumulated one, which bounds total re-writing
    // to O(fan-in · log fan-in) bytes and keeps the page directory
    // logarithmic.  A fold that reaches the seq-0 base page dedups, squeezing
    // out duplicates on the same geometric schedule.  Writing the fold's
    // result as one upsert (an in-place row replace in the common
    // small-child case) rather than delete+insert churn keeps B-tree leaf
    // fill at the packed single-row format's level — measured: churn alone
    // cost ~26% extra pages on the same payload.
    const segs = this.containPages(child);
    let cur = packKids(parents);
    let seq = segs.length > 0 ? segs[segs.length - 1].seq + 1 : 0;
    if (seq >= SQliteStore.SEQ_SPAN) {
      throw new Error(`contain page seq overflow for child ${child}`);
    }
    const folded: number[] = [];
    while (segs.length > 0) {
      const a = segs[segs.length - 1];
      if (a.len + cur.byteLength > 256 && a.len > 2 * cur.byteLength) break;
      const pa = this.containPage(child, a.seq);
      if (a.seq === 0) {
        const seen = new Set<NodeId>();
        const ids: NodeId[] = [];
        for (const p of unpackKids(pa)) {
          if (!seen.has(p)) {
            seen.add(p);
            ids.push(p);
          }
        }
        for (const p of unpackKids(cur)) {
          if (!seen.has(p)) {
            seen.add(p);
            ids.push(p);
          }
        }
        cur = packKids(ids);
      } else {
        const m = new Uint8Array(pa.byteLength + cur.byteLength);
        m.set(pa, 0);
        m.set(cur, pa.byteLength);
        cur = m;
      }
      folded.push(a.seq);
      seq = a.seq;
      segs.pop();
    }
    const base = child * SQliteStore.SEQ_SPAN;
    for (const s of folded) {
      if (s !== seq) this._delContainPage.run(base + s);
    }
    this._upsContainPage.run(base + seq, cur);
  }

  // -- Continuation edges --

  protected _dbInsertEdge(src: NodeId, dst: NodeId): boolean {
    if (!this._insertEdge) {
      this._insertEdge = this.sqlite!.prepare(
        "INSERT OR IGNORE INTO edge (src, dst) VALUES (?, ?)",
      );
    }
    return this._insertEdge.run(src, dst).changes > 0;
  }

  protected _dbGetNextEdges(id: NodeId): NodeId[] {
    if (!this._selNext) {
      this._selNext = this.sqlite!.prepare(
        "SELECT dst FROM edge WHERE src = ? ORDER BY seq ASC",
      );
    }
    return (this._selNext.all(id) as Array<{ dst: number }>).map((r) => r.dst);
  }

  protected _dbGetPrevEdges(id: NodeId): NodeId[] {
    if (!this._selPrev) {
      this._selPrev = this.sqlite!.prepare(
        "SELECT src FROM edge WHERE dst = ? ORDER BY seq ASC",
      );
    }
    return (this._selPrev.all(id) as Array<{ src: number }>).map((r) => r.src);
  }

  private _selNextFirst: any = null;
  protected _dbGetNextEdgesFirst(id: NodeId, limit: number): NodeId[] {
    if (!this._selNextFirst) {
      this._selNextFirst = this.sqlite!.prepare(
        "SELECT dst FROM edge WHERE src = ? ORDER BY seq ASC LIMIT ?",
      );
    }
    return (this._selNextFirst.all(id, limit) as Array<{ dst: number }>)
      .map((r) => r.dst);
  }

  private _selPrevFirst: any = null;
  protected _dbGetPrevEdgesFirst(id: NodeId, limit: number): NodeId[] {
    if (!this._selPrevFirst) {
      this._selPrevFirst = this.sqlite!.prepare(
        "SELECT src FROM edge WHERE dst = ? ORDER BY seq ASC LIMIT ?",
      );
    }
    return (this._selPrevFirst.all(id, limit) as Array<{ src: number }>)
      .map((r) => r.src);
  }

  private _selPrevCount: any = null;

  /** One indexed COUNT over idx_edge_dst that stops at `limit` (a common
   *  continuation's reverse fan-in is corpus-sized). */
  protected _dbPrevCount(id: NodeId, limit: number): number {
    if (!this._selPrevCount) {
      this._selPrevCount = this.sqlite!.prepare(
        "SELECT COUNT(*) AS n FROM (SELECT 1 FROM edge WHERE dst = ? LIMIT ?)",
      );
    }
    return (this._selPrevCount.get(id, limit) as { n: number }).n;
  }

  private _selSrcExists: any = null;

  protected _dbEdgeSrcExists(src: NodeId): boolean {
    if (!this._selSrcExists) {
      // A prefix probe of idx_edge(src, dst) — one B-tree descent.
      this._selSrcExists = this.sqlite!.prepare(
        "SELECT 1 AS one FROM edge WHERE src = ? LIMIT 1",
      );
    }
    return this._selSrcExists.get(src) !== undefined;
  }

  protected _dbEdgeDistinctSrcCount(): number {
    return (
      this.sqlite!.prepare(
        "SELECT COUNT(*) AS n FROM (SELECT DISTINCT src FROM edge)",
      ).get() as { n: number }
    ).n;
  }

  // -- Halos (durable rows: exact integer sums) --

  private _selHaloMass: any = null;
  protected _dbHaloMass(id: NodeId): number {
    this._selHaloMass ??= this.sqlite!.prepare(
      "SELECT mass FROM halo WHERE id = ?",
    );
    const r = this._selHaloMass.get(id) as { mass: number } | undefined;
    return r?.mass ?? 0;
  }

  protected _dbGetHalo(
    id: NodeId,
  ): { vec: Uint8Array; mass: number } | null {
    if (!this._selHalo) {
      this._selHalo = this.sqlite!.prepare(
        "SELECT vec, mass FROM halo WHERE id = ?",
      );
    }
    const r = this._selHalo.get(id) as
      | { vec: Uint8Array; mass: number }
      | undefined;
    return r ?? null;
  }

  private _insWhole: any = null;
  private _selWhole: any = null;
  protected override _dbMarkWhole(id: NodeId): void {
    if (!this._insWhole) {
      this._insWhole = this.sqlite!.prepare(
        "INSERT OR IGNORE INTO whole (id) VALUES (?)",
      );
    }
    this._insWhole.run(id);
  }
  protected override _dbIsWhole(id: NodeId): boolean {
    if (!this._selWhole) {
      this._selWhole = this.sqlite!.prepare("SELECT 1 FROM whole WHERE id = ?");
    }
    return this._selWhole.get(id) !== undefined;
  }

  protected _dbUpsertHalo(
    id: NodeId,
    encodedVec: Uint8Array,
    mass: number,
  ): void {
    if (!this._upHalo) {
      this._upHalo = this.sqlite!.prepare(
        "INSERT INTO halo (id, vec, mass) VALUES (?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET vec = excluded.vec, mass = excluded.mass",
      );
    }
    this._upHalo.run(id, encodedVec, mass);
  }

  // -- Meta --

  /** The connection a metadata key lives on: a derived cursor with its layer
   *  (`DERIVED_META_KEYS`), everything else with the base. */
  private metaDb(key: string): DatabaseSync {
    return DERIVED_META_KEYS.has(key) ? this.derived! : this.sqlite!;
  }

  protected _dbGetMeta(key: string): string | null {
    const row = this.metaDb(key).prepare("SELECT val FROM meta WHERE key = ?")
      .get(key) as { val: string } | undefined;
    return row ? row.val : null;
  }

  protected _dbSetMeta(key: string, val: string): void {
    this.metaDb(key).prepare(
      "INSERT INTO meta (key, val) VALUES (?, ?) " +
        "ON CONFLICT(key) DO UPDATE SET val = excluded.val",
    ).run(key, val);
  }

  protected _dbDeleteMeta(key: string): void {
    this.metaDb(key).prepare("DELETE FROM meta WHERE key = ?").run(key);
  }

  // -- Canonical-form index (Store optional capability) --

  canonAdd(h: number, id: number): void {
    if (!this._insCanon) {
      this._insCanon = this.derived!.prepare(
        "INSERT OR IGNORE INTO canon (h, id) VALUES (?, ?)",
      );
    }
    // Join the deferred write transaction (committed by flush/commit), so a
    // bulk index build coalesces instead of paying autocommit per row.
    this._dbBeginTx();
    this._insCanon.run(h, id);
    const b = this._canonFilter();
    b.add(h);
    // Rebuilt bigger at once, from the table as THIS connection sees it — the
    // persisted filter cannot stand in, it lacks this transaction's rows.
    if (b.saturated) this._canonBloom = this._canonScan();
    this._canonBloomDirty = true;
  }

  /** The canon filter: the persisted one when its stamp matches the meta,
   *  else built from the index as it stands. */
  private _canonFilter(): NodeBloom {
    if (this._canonBloom === null) {
      const row = this.derived!.prepare(
        "SELECT bits, n, upto FROM canon_bloom WHERE id = 1",
      ).get() as { bits: Uint8Array; n: number; upto: string } | undefined;
      if (row !== undefined && row.upto === this._canonStamp()) {
        const b = new NodeBloom(31 - Math.clz32(row.bits.length * 8));
        b.bits.set(row.bits);
        b.n = row.n;
        this._canonBloom = b;
      } else {
        this._canonBloom = this._canonScan();
        this._canonBloomDirty = true;
      }
    }
    return this._canonBloom;
  }

  private _canonScan(): NodeBloom {
    const b = new NodeBloom(bloomLog2For(this.canonCount()));
    const scan = this.derived!.prepare("SELECT h FROM canon");
    scan.setReturnArrays(true);
    for (const r of scan.iterate() as IterableIterator<[number]>) b.add(r[0]);
    return b;
  }

  /** What a persisted canon filter is stamped with: the incremental build's
   *  cursor, which every canon writer advances in the transaction it writes. */
  private _canonStamp(): string {
    return this._dbGetMeta("canon.upto") ?? "";
  }

  private _canonBloomPersist(): void {
    const b = this._canonBloom;
    if (b === null || !this._canonBloomDirty || !this.derived) return;
    this.derived.prepare(
      "INSERT INTO canon_bloom (id, bits, n, upto) VALUES (1, ?, ?, ?) " +
        "ON CONFLICT(id) DO UPDATE SET bits = excluded.bits, " +
        "n = excluded.n, upto = excluded.upto",
    ).run(b.bits, b.n, this._canonStamp());
    this._canonBloomDirty = false;
  }

  canonFind(h: number, limit: number): number[] {
    if (!this._canonFilter().mightContain(h)) return [];
    if (!this._selCanon) {
      this._selCanon = this.derived!.prepare(
        "SELECT id FROM canon WHERE h = ? ORDER BY id LIMIT ?",
      );
    }
    return (this._selCanon.all(h, limit) as Array<{ id: number }>).map((r) =>
      r.id
    );
  }

  // -- Constituent sketch (Store optional capability) --

  sketchGet(id: number): number[] | null {
    if (!this._selSketch) {
      this._selSketch = this.derived!.prepare(
        "SELECT ids FROM sketch WHERE id = ?",
      );
    }
    const row = this._selSketch.get(id) as
      | { ids: Uint8Array | null }
      | undefined;
    if (row === undefined) return null; // never computed — NOT the same as []
    const b = row.ids;
    if (b === null || b.byteLength === 0) return []; // computed, no constituents
    const out: number[] = [];
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 0; i + 4 <= b.byteLength; i += 4) {
      out.push(dv.getInt32(i, true));
    }
    return out;
  }

  sketchPut(id: number, ids: readonly number[]): void {
    if (!this._insSketch) {
      this._insSketch = this.derived!.prepare(
        "INSERT OR REPLACE INTO sketch (id, ids) VALUES (?, ?)",
      );
    }
    const b = new Uint8Array(ids.length * 4);
    const dv = new DataView(b.buffer);
    for (let i = 0; i < ids.length; i++) dv.setInt32(i * 4, ids[i], true);
    // Join the deferred write transaction (committed by flush/commit), like
    // canonAdd — a training run writes these in bulk.
    this._dbBeginTx();
    this._insSketch.run(id, b);
  }

  canonCount(): number {
    if (!this._cntCanon) {
      this._cntCanon = this.derived!.prepare(
        "SELECT count(*) AS c FROM canon",
      );
    }
    return (this._cntCanon.get() as { c: number }).c;
  }

  eachContent(
    cb: (id: number, bytes: Uint8Array) => void,
    fromId = 0,
  ): void {
    if (!this._selContentFrom) {
      // Content-bearing nodes are FLAT branches: leaf present, kids an
      // empty (zero-length) blob.
      this._selContentFrom = this.sqlite!.prepare(
        "SELECT id, leaf FROM node " +
          "WHERE id >= ? AND leaf IS NOT NULL " +
          "AND (kids IS NULL OR length(kids) = 0)",
      );
    }
    for (const row of this._selContentFrom.iterate(fromId)) {
      const r = row as { id: number; leaf: Uint8Array };
      cb(r.id, new Uint8Array(r.leaf));
    }
  }

  // -- Snapshot --

  protected _dbSaveSnapshot(bytes: Uint8Array): void {
    if (!this._insSnapshot) {
      this._insSnapshot = this.sqlite!.prepare(
        "INSERT INTO snapshot (id, data) VALUES (1, ?) " +
          "ON CONFLICT(id) DO UPDATE SET data = excluded.data",
      );
    }
    this._insSnapshot.run(bytes);
    // Checkpoint cadence: persisting the dedup filter here keeps the crash
    // top-up (the id ≥ upto rescan at next open) bounded by one checkpoint
    // interval instead of the whole session.
    this._bloomPersist();
  }

  protected _dbLoadSnapshot(): Uint8Array | null {
    if (!this._selSnapshot) {
      this._selSnapshot = this.sqlite!.prepare(
        "SELECT data FROM snapshot WHERE id = 1",
      );
    }
    const r = this._selSnapshot.get() as { data: Uint8Array } | undefined;
    return r ? new Uint8Array(r.data) : null;
  }

  // -- Vector DB: content (gist) index --

  protected _vecContentUpsert(
    entries: Array<{ id: NodeId; vector: Float32Array }>,
  ): void {
    this.content!.upsertMany(entries);
  }

  protected _vecContentQuery(
    v: Float32Array,
    k: number,
    ef: number,
  ): Array<{ id: number; distance: number }> {
    return this.content!.query(v, k, { ef });
  }

  protected _vecContentHas(id: NodeId): boolean {
    return this.content ? this.content.has(id) : false;
  }

  protected _vecContentSize(): number {
    return this.content ? this.content.size : 0;
  }

  protected _vecContentLastReads(): number {
    return this.content ? this.content.lastQueryStorageReads : 0;
  }

  protected _vecContentLastScored(): number {
    return this.content ? this.content.lastQueryDistanceComputations : 0;
  }

  protected _vecHaloLastScored(): number {
    return this.halos ? this.halos.lastQueryDistanceComputations : 0;
  }

  protected _vecContentPhysicalSize(): number {
    return this.content ? this.content.physicalSize : 0;
  }

  protected _vecContentClusterCount(): number {
    return this.content ? this.content.clusterCount : 0;
  }

  protected _vecContentCompact(): void {
    this.content!.compact();
  }

  protected _vecContentDeleteMany(ids: NodeId[]): void {
    this.content!.deleteMany(ids);
  }

  protected *_vecContentEntriesSince(
    after: number,
  ): IterableIterator<{ ext: NodeId; internal: number }> {
    if (this.content) yield* this.content.keysSince(after);
  }

  // -- The derived layer --

  /** {@link Store.clearDerived}, the vector files being replaced: the WAL
   *  thread lets go of them first. */
  override async clearDerived(): Promise<void> {
    await this._ensureReady();
    await this.pauseWalThread();
    try {
      await super.clearDerived();
    } finally {
      if (this._wal) Atomics.store(this._wal.flag, 0, WAL_RUN);
    }
  }

  /** {@link AbstractStore._dbClearDerived} — inside the caller's transaction.
   *  The vector indexes live in their own files, so they are closed, removed
   *  and opened empty. */
  protected _dbClearDerived(): void {
    this.derived!.exec(
      "DELETE FROM kid; DELETE FROM contain; " +
        "DELETE FROM bloom; " +
        "DELETE FROM canon; DELETE FROM canon_bloom; DELETE FROM sketch;",
    );
    for (const key of DERIVED_META_KEYS) this._dbDeleteMeta(key);
    this._canonBloom = null;
    this._canonBloomDirty = false;
    for (const name of ["content", "halo"] as const) {
      (name === "content" ? this.content : this.halos)?.close();
      const path = this.vectorDbPath(name);
      if (path !== ":memory:") {
        for (const f of [path, `${path}-wal`, `${path}-shm`]) {
          try {
            unlinkSync(f);
          } catch {
            // absent: nothing to remove
          }
        }
      }
      if (name === "content") this.content = this.openVectorDB(name);
      else this.halos = this.openVectorDB(name);
    }
  }

  /** The WAL thread ({@link SQliteStoreOptions.walThread}) and the word the
   *  store asks it through. */
  private _wal:
    | { worker: Worker; flag: Int32Array; ended: Promise<void> }
    | null = null;

  /** Ask the WAL thread to pause, and await its answer: it closes its
   *  connections first, so the caller may replace the files.  A thread that has
   *  ended holds none and never answers, so its end is awaited too; a blocking
   *  wait would keep it from being heard. */
  private async pauseWalThread(): Promise<void> {
    const w = this._wal;
    if (w === null) return;
    w.worker.ref(); // the answer is awaited: the process lives to see it
    Atomics.store(w.flag, 0, WAL_PAUSE);
    const answer = Atomics.waitAsync(w.flag, 0, WAL_PAUSE);
    await Promise.race([answer.value, w.ended]);
    w.worker.unref();
  }

  /** The store's connections close first, so the WAL thread's are the last:
   *  leaving, they consolidate what is left and remove the logs.  Closing
   *  awaits the thread's end, which one that already failed has reached —
   *  a blocking wait would also keep its 'exit' from being heard. */
  override async close(): Promise<void> {
    await super.close();
    const w = this._wal;
    if (w === null) return;
    this._wal = null;
    w.worker.ref(); // the end is awaited: the process lives to see it
    Atomics.store(w.flag, 0, WAL_STOP);
    await w.ended;
  }

  /** {@link AbstractStore._dbEachBranch} */
  protected _dbEachBranch(cb: (id: NodeId, kids: NodeId[]) => void): void {
    const scan = this.sqlite!.prepare(
      "SELECT id, kids FROM node WHERE kids IS NOT NULL AND length(kids) > 0 " +
        "ORDER BY id",
    );
    scan.setReturnArrays(true);
    for (
      const [id, kids] of scan.iterate() as IterableIterator<
        [number, Uint8Array]
      >
    ) {
      cb(id, unpackKids(kids));
    }
  }

  /** {@link AbstractStore._dbLinkCounts} */
  protected _dbLinkCounts(): { kids: number; edges: number } {
    const count = (db: DatabaseSync, table: string) =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number })
        .n;
    return {
      kids: count(this.derived!, "kid"),
      edges: count(this.sqlite!, "edge"),
    };
  }

  /** {@link AbstractStore._dbKidRows} */
  protected _dbKidRows(count: number): LinkRows {
    return this.linkRows(this.derived!, "kid", "child", "parent", count);
  }

  /** {@link AbstractStore._dbEdgeRows} */
  protected _dbEdgeRows(count: number): LinkRows {
    return this.linkRows(this.sqlite!, "edge", "src", "dst", count, "seq");
  }

  /** The `count` rows of a relation in the order of `key`, handed over a block
   *  of keys at a time: a row at a time, handing them over is most of the cost. */
  private linkRows(
    db: DatabaseSync,
    table: string,
    from: string,
    to: string,
    count: number,
    key = from,
  ): LinkRows {
    const rows = { from: new Int32Array(count), to: new Int32Array(count) };
    const block = db.prepare(
      `SELECT json_group_array(a), json_group_array(b) FROM (SELECT ${from} ` +
        `AS a, ${to} AS b FROM ${table} WHERE ${key} >= ? AND ${key} < ? ` +
        `ORDER BY ${key}, ${to})`,
    );
    block.setReturnArrays(true);
    for (let at = 0, k = 0; at < count; k += LINK_BLOCK) {
      const [a, b] = (block.get(k, k + LINK_BLOCK) as unknown as string[])
        .map((ids) => JSON.parse(ids) as number[]);
      rows.from.set(a, at);
      rows.to.set(b, at);
      at += a.length;
    }
    return rows;
  }

  /** {@link AbstractStore._dbEachWhole} */
  protected _dbEachWhole(cb: (id: NodeId) => void): void {
    const scan = this.sqlite!.prepare("SELECT id FROM whole ORDER BY id");
    scan.setReturnArrays(true);
    for (const [id] of scan.iterate() as IterableIterator<[number]>) cb(id);
  }

  /** {@link AbstractStore._dbEachBridge} */
  protected _dbEachBridge(cb: (id: NodeId) => void): void {
    const scan = this.derived!.prepare(
      "SELECT child FROM kid GROUP BY child HAVING count(*) >= 2 ORDER BY child",
    );
    scan.setReturnArrays(true);
    for (const [id] of scan.iterate() as IterableIterator<[number]>) cb(id);
  }

  /** {@link AbstractStore._dbEachHalo} */
  protected _dbEachHalo(cb: (id: NodeId, vec: Uint8Array) => void): void {
    const scan = this.sqlite!.prepare("SELECT id, vec FROM halo ORDER BY id");
    scan.setReturnArrays(true);
    for (
      const [id, vec] of scan.iterate() as IterableIterator<
        [number, Uint8Array]
      >
    ) {
      cb(id, vec);
    }
  }

  /** {@link AbstractStore._dbRebuildFilter} */
  protected _dbRebuildFilter(): void {
    this._bloomRebuild();
  }

  /** {@link AbstractStore._dbEdgeOrHaloIds} — one C-side scan; UNION dedups
   *  and (with the ORDER BY) sorts, so the result is ready for the binary-
   *  search membership probes and the ascending-id maintenance walks. */
  protected _dbEdgeOrHaloIds(): NodeId[] {
    const rows = this.sqlite!.prepare(
      "SELECT src AS id FROM edge UNION SELECT dst FROM edge " +
        "UNION SELECT id FROM halo ORDER BY 1",
    ).all() as Array<{ id: number }>;
    const out = new Array<NodeId>(rows.length);
    for (let i = 0; i < rows.length; i++) out[i] = rows[i].id;
    return out;
  }

  // -- Vector DB: halo index --

  protected _vecHaloUpsert(
    entries: Array<{ id: NodeId; vector: Float32Array }>,
  ): void {
    this.halos!.upsertMany(entries);
  }

  protected _vecHaloQuery(
    v: Float32Array,
    k: number,
    ef: number,
  ): Array<{ id: number; distance: number }> {
    return this.halos!.query(v, k, { ef });
  }

  protected _vecHaloSize(): number {
    return this.halos ? this.halos.size : 0;
  }

  protected _vecHaloPhysicalSize(): number {
    return this.halos ? this.halos.physicalSize : 0;
  }

  protected _vecHaloClusterCount(): number {
    return this.halos ? this.halos.clusterCount : 0;
  }

  protected _vecHaloCompact(): void {
    this.halos!.compact();
  }

  /** Pre-fill both vector indices' RAM caches with sequential scans (up to
   *  their budget caps) — seconds of streaming instead of the minutes of
   *  random point reads a cold training/query session otherwise pays while
   *  warming.  Optional; call once after open before sustained work.
   *  Returns rows warmed. */
  async warmVectorCaches(): Promise<number> {
    await this._ensureReady();
    return (this.content?.warmCache() ?? 0) + (this.halos?.warmCache() ?? 0);
  }
}
