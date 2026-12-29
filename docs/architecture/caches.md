# Caches — Every Acceleration Is a Budget

> **Law:** a cache holds only a copy of what durable state already says, under a
> budget, and a miss reads it from there again. Hit or miss, warm or cold, at
> any budget, every answer is the same: only time changes.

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

| Cache               | Field          | Default budget            | Eviction         | A miss costs                           |
| ------------------- | -------------- | ------------------------- | ---------------- | -------------------------------------- |
| reconstructed bytes | `_bytesCache`  | `bytesCacheMax`, 20 MB    | smallest + clock | a subtree walk                         |
| content length      | `_lenCache`    | `bytesCacheMax`           | lru + clock      | a capped walk                          |
| short flat nodes    | `_shortIds`    | 100K, 4 MB                | lru + clock      | a point read                           |
| node records        | `_recCache`    | `recCacheBytes`, 10 MB    | lru + clock      | a row read                             |
| the graph's nodes   | `_records`     | what the links leave      | none             | a row read                             |
| pending gists       | `_pendingGist` | `pendingGistBytes`, 16 MB | lru              | a re-fold of the stored node           |
| walked subtrees     | `_walkedIds`   | `coveredIdsMax`, 100K     | lru              | a re-walk                              |
| transparent chains  | `_aboveMemo`   | `chainCacheBytes`, 16 MB  | lru + clock      | probes; dropped when a write breaks it |
| the graph's links   | `_topology`    | `graphCacheBytes`, 512 MB | all or none      | a point read per link                  |

- **The links are kept whole** (`src/links.ts`), not as they are read: to tell
  that one window is common a climb visits up to `√N` contexts, a question
  climbs from hundreds of windows, and hardly two climbs visit the same node, so
  a memo of nodes never hits (on a 9.4M-node store, 200K to 350K visits a
  question, each some six point reads). Packed, that store's links take 200 MB
  (12 bytes a node, 4 a parent, 8 an edge, and a bit a node for the forms learnt
  whole) and a climb under a millisecond. The first climb packs them, in
  seconds; a store being trained never climbs, and never does. What is written
  since is kept beside them, and past 100K rows they are packed again. Rows
  stand in the store's own order, so the walk is the same walk.
- **The nodes are kept by blocks of ids** (`src/records.ts`), in what the links
  leave of the budget: 60K to 90K are read a question, 5 µs each as rows, and a
  node never changes, so a block is read once, when one of it is first asked,
  and is right for good (another 210 MB on that store). Nothing is evicted: past
  the budget a node is a row read, through `_recCache`.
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
  (`MemoMap`). How many contexts a window reaches and how many forms hold it are
  kept there under a trace too: whoever asks reports no climb. One outlives
  writes: the forms holding each unit a profile asked about (`holding`), kept
  exact by every form learnt after (`test/194.8`), and climbed again past a
  million units. Probe entries, what the holders walk reads (`walkCache`) and
  when each form was learnt (`learntAt`) drop at 100K entries.

Per-response memos are in `memoization.md`.

## Pins

- `test/91` — a branch's bytes are cached, so rebuilding it twice does not
  re-walk its subtree; the graph in memory is the graph in the store, whatever
  was written since; no answer depends on a cache budget or on what the session
  asked before, and no memo outlives a write.
- `test/96` — `bytes()` terminates even when `_bytesCache` evicts its working
  set: a miss re-derives.
