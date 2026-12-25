# Store — A Content-Addressed DAG, One Owner of Its Logic

> **Law:** a node is named by its content, and equal content is stored once.
> `AbstractStore` (`src/store.ts`) owns every domain decision: dedup, merge,
> indexing, containment, batching, caching and maintenance. A backend
> (`store-sqlite.ts`) implements only thin `_db*`/`_vec*` wrappers.

## Nodes

| Kind        | Id                                              | Stored as                                                |
| ----------- | ----------------------------------------------- | -------------------------------------------------------- |
| byte leaf   | implicit, `-(byte+1)` in `−256…−1`              | nothing — it always exists                               |
| branch      | dense `0,1,2,…`, minted in order, never deleted | its ordered child ids                                    |
| flat branch | as a branch                                     | raw bytes, with an empty `kids` marker (`flatKidsBytes`) |

An id is an arbitrary mark; content decides which mark a thing gets. A subtree
shared by a thousand deposits is one node with a thousand parents: storage grows
with distinct content, and every span the fold produced is addressable.

## Interning — dedup, then same bytes, then near, then mint

`intern` runs four steps:

1. **Exact dedup.** `findLeaf` or `findBranch` looks for equal content: a cache
   first, then a durable probe, so dedup survives a cold cache or a resumed run.
2. **Same bytes, same node.** A branch whose children name nothing reuses the
   flat node over the same bytes: the same bytes have the same gist however they
   were folded (`fold-contract.md`).
3. **Near dedup** (`nearDedup`, OFF by default), branches only, onto a form a
   deposit learnt whole (`learntWhole`), decided alike at any batch size, flush
   schedule or session (`nearDedupTarget`). **Proposed by structure:** a
   near-duplicate reuses every chunk away from its one difference, so its target
   is a learnt whole holding the branch's first or last existing kid, within the
   budget of its length: an end past the hub bound is a template's chunk and
   passed by one probe; any other reads that band once (`whole_kid`). **Decided
   by bytes:** identical except one run within `identityBudget`
   (`differsByOneWindow`; `thresholds.md`), so `X date of birth` is not
   `X date of death`. This is the only place two different contents share an id,
   and why it is opt-in: no count of bytes tells a repeat from another fact, so
   facts one digit, one letter or one `not` apart merge, and a question about
   one is answered with its twin's. Off, every distinct byte sequence is its own
   node, near repeats included.
4. **Mint** a new id.

Refuted: near targets from the unflushed write buffer (the flush schedule
decides identity); the content index per mint (10× the training time) or per
proposal (a flush each: 2Wiki fell to ~1 KB/s).

## Relations on the nodes

- **Continuation edges.** An edge is a unique `(src, dst)` pair, so
  `prevCount(dst)` counts distinct contexts, never repetitions.
- **Containment.** `addContainer(child, parent)` buffers per child, and the
  flush appends packed pages (`_dbAppendContain`) without rewriting the list.
  `containersSlice` pages its distinct parents.
- **Gist index** (content) and **halo index** (company): RaBitQ-IVF ANN over
  node ids. Gists wait in `_pendingGist` until `indexSubtree` promotes them in
  batches; halos persist as exact sums (`halo-sketch.md`).
- **Wholes.** A deposit records what it learnt whole (`markWhole`): context,
  continuation, bare experience; `learntWhole` probes it.
- **Sketches.** `sketchGet`/`sketchPut` hold derived state: a miss costs time,
  never correctness.

`leadsSomewhere(id) = hasNext || hasHalo` is the one raw admission predicate: a
form is knowledge only if it continues somewhere or keeps company.

## The record and what is derived from it

> **The store keeps what was given. Everything else is derived from it, rebuilt
> from it alone, and never testifies.**

- **Base** — written by ingestion alone: the nodes; the edges in learnt order,
  deposited and suffix-inherited; the wholes; the halos, one sum of episodes per
  node; the metadata.
- **Derived** — rebuilt from the base: the reverse index (`kid`, and the wholes'
  by length), containment, the canonical index, the sketches, the filters, and
  the gist and halo indexes.

The base is what nothing else can replay: the halo counts the repetition of
episodes, and the edges' order breaks ties, so neither is derived. Each layer
has its own file: `<stem>.sqlite` (the base alone) and `<stem>.derived.sqlite`,
beside the two `.vec` indexes. `Mind.rebuildDerived` drops the derived layer and
derives it again: exact structures come back identical (containment as every
whole's windows: a superset of what ingestion's shortcuts recorded, save a
deposit near dedup merged, whose bytes the base no longer holds), the vector
indexes come back with the same vectors per id, not the same clusters, and the
store answers byte for byte (`test/08`). The two files and the vector indexes
never commit as one: the base commits first and the derived layer is stamped
last (`derived.base`), so a crash leaves it behind, never ahead: no index holds
an id the base does not, and an id is never minted again for other content. The
open re-derives the reverse index; `Mind.repairDerived`, run before every
ingest, the containment and the vectors of the deposits it had not seen, or all
of them when the file was lost. The first deposit stamps the seed the vectors
are written under.

## Probes that do not grow with N

Hot paths read through `LIMIT` variants, point probes and capped byte reads, and
full scans are for maintenance only (`bounded-reads.md`). Flat lookups are
hashed, then verified:

- `flatBranchMayExist` is a negative filter, so its `false` is exact.
- `findFlatBranch` memoizes hits only, and a miss builds no key.
- `flatSpans(bytes)` reads the content hash of any span off one buffer's prefix
  sums (a polynomial in an odd base, `store.ts`), so a sweep costs O(1) per
  probe instead of O(span): recognition's would hash O(n · reach²) bytes
  (`test/153.4`), a deposit's suffixes O(n²).

`bytes(id)` and `bytesPrefix(id, cap)` return buffers shared with the caches.
Callers must never mutate them.

## The canonical index — optional, injected, verified

`canonAdd`, `canonFind`, `canonCount` and `eachContent` are an optional backend
capability. Without it, `resolve` has no equivalence fallback.

- **The store never learns the equivalence.** The caller injects the
  canonicalizer (`Canon`, for example `textCanon`).
- **Every candidate is hash-then-verified:** the stored bytes are
  re-canonicalized and compared, so a collision costs a read, never a wrong id.
- **`buildCanonIndex` runs after training** and is incremental from a watermark.
  A fixture store that skips it under-reports every case variant.
- **SQLite keeps a negative filter over the canonical hashes** (`canon_bloom`).
  It is persisted in the same transaction as the rows it covers and stamped with
  `canon.upto`. An open whose stamp disagrees rebuilds the filter once
  (`test/36-bloom`).

## Caches and maintenance

Every in-memory cache is a budgeted `BoundedMap` (`caches.md`).

`walThread` consolidates the logs on their own thread (`store-wal-worker.ts`):
same files, each log capped at 256 MiB (`test/08`); a failed pass is retried,
and a thread that ends hands consolidation back to the commits.

Maintenance is incremental:

- `compactContentIndex` removes isolated index entries written since its last
  watermark. It trades recall of a piece of one experience for space: for an
  archived store, never while training.
- `repairContentIndex` re-inserts bridge nodes the content index lacks.
- `buildCanonIndex` extends the canonical index from a given id.
- `rebuildDerived` derives the whole derived layer from the base;
  `repairDerived` catches it up when it is behind.

## Adding a backend

1. Subclass `AbstractStore` and implement every
   `protected abstract _db*`/`_vec*` method as a thin wrapper. Never
   re-implement dedup or batching. Nothing derived may enter the base.
2. Keep the `*First`/`*Slice` methods as real `LIMIT ?` queries, and keep `has*`
   and counts as point probes. Never materialise a list and then slice it.
3. Run the whole suite with your store substituted.

## Pins

- `test/02` — the exact round trip.
- `test/08` — storage: the node layout, halo persistence and its exact sum, the
  `haloMass`/`hasHalo` contract, survival across a reopen, what a deposit learnt
  whole, that facts one window apart stay two by default, near dedup when turned
  on (onto a whole form, within the budget, alike at every batch size), and the
  layers: the derived one rebuilt from the base answers byte for byte, and
  catches up when behind or lost.
- `test/36-bloom` — the filters' exactness and persistence; their positions read
  the whole hash.
- `test/153.4` — the span prober answers exactly what `findFlatBranch` answers.
