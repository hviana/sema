# Caches — Every Acceleration Is a Budget

> **Principle:** a cache holds only a copy of what durable state already says,
> under a budget, and a miss reads it from there again. Hit or miss, warm or
> cold, at any budget, every answer is the same: only time changes.

**Why.** Resident memory is capped by configuration, not by how much was learnt,
so a large store does not need a large machine. That holds only if every cache
can forget without being wrong.

## `BoundedMap` — the cache primitive (`src/store.ts`)

An LRU with byte accounting (`maxBytes`, `sizeOf`), whose eviction is amortised
O(1) over a persistent cursor. It has two settings:

**`evict`, which entry goes:**

- `"lru"` — for entries of uniform cost.
- `"smallest"` — for variable-cost reconstructions (`_bytesCache`). It protects
  expensive large branches over cheap leaves.

**`recency`, how use is recorded:**

- `"reorder"`, the default — exact LRU.
- `"clock"` — a use bit, which costs a hit one probe (the table's "clock" rows);
  a worse victim only costs a re-read. A sweep covers the entries present when
  it began: the first key appended since ends it, so what is new is never the
  victim of the sweep it arrived in (`test/189`).

## Store caches — budgets in `StoreConfig` (`src/config.ts`)

| Cache               | Field          | Default budget            | Eviction         | A miss costs                 |
| ------------------- | -------------- | ------------------------- | ---------------- | ---------------------------- |
| reconstructed bytes | `_bytesCache`  | `bytesCacheMax`, 20 MB    | smallest + clock | a subtree walk               |
| content length      | `_lenCache`    | `bytesCacheMax`           | lru + clock      | a capped walk                |
| short flat nodes    | `_shortIds`    | 100K, 4 MB                | lru + clock      | a point read                 |
| node records        | `_recCache`    | `recCacheBytes`, 10 MB    | lru + clock      | a row read                   |
| pending gists       | `_pendingGist` | `pendingGistBytes`, 16 MB | lru              | a re-fold of the stored node |

- **The graph is read, not held.** Two climbs hardly visit the same node, so a
  memo of links never hits. What makes a question cheap is that it visits few
  nodes, whatever the corpus (`saturation.md`), each by point reads.
- `_bytesCache` never caches a truncated prefix.
- The ANN read caches (`_resonateCache`, `_resonateHaloCache`) are keyed by
  `vecKey(v):k`, dropped on any index mutation, and cleared at
  `RESONATE_CACHE_MAX`.
- `vectorCacheMb` and `sqliteCacheMb` only tune page-cache latency; what they do
  not hold is read mapped, where the system keeps it (at 0, neither held nor
  mapped). A query scans whole clusters, more than the budget keeps and hardly
  any the last one scanned: a cluster is read in one pass over its rows, which
  takes no held chunk's place.

## Mind caches — the session

- **`_contentCache`** (32 MB): what a node's bytes say to the kernel
  (`contentOf`), kept for the session, never invalidated: a node's bytes do not
  change. Company signatures (64 MB, `sema.ts`): re-drawn from the hash of its
  bytes on a miss. The store's re-derived gists (16 MB): folded from stored
  kids. The fold's turns, extents and gram names (`position.ts`, `kernel.ts`)
  are functions of their key or scratch emptied by stamp, and so is what a climb
  walks with, met and to visit (`idset.ts`): made for each, it was half of all a
  question allocated.
- **`_depositTrees` / `_depositLens`**: up to 8 folds, keyed by their bytes,
  written only by conversational deposits, so a growing context re-folds only
  its suffix (`fold-contract.md`). Both reset past 64 lengths.
- **`_internIds`** (a `WeakMap`, tree node → id): skips re-interning a shared
  subtree; its ids are permanent.
- **Lifetime memos** are one structure, `LifeMemo` (`src/memo.ts`): kept for a
  response, a store state or a question, made on the first ask, dropped whole
  past the budget (`test/137.8`). The climb's reach (32 MB; a saturated climb
  gives its verdict and no roots, `test/27`) and what is read off the store
  alone, whatever the question (`derivedTable`, 16 MB), charge an entry when set
  (`MemoMap`). How common a window is, in contexts and in forms, is kept there
  under a trace too: whoever asks reports no climb. One outlives writes: the
  forms holding each unit a profile asked about (`holding`), kept exact by every
  form learnt after (`test/194.8`), and climbed again past a million units.
  Probe entries, what the holders walk reads (`walkCache`) and when each form
  was learnt (`learntAt`) drop at 100K entries.

Per-response memos are in `memoization.md`.

## Pins

- `test/91` — a branch's bytes are cached, so rebuilding it twice does not
  re-walk its subtree; no answer depends on a cache budget or on what the
  session asked before, and no memo outlives a write.
- `test/96` — `bytes()` terminates even when `_bytesCache` evicts its working
  set: a miss re-derives.
