# Store — A Content-Addressed DAG, One Owner of Its Logic

> **Law:** a node is named by its content, and equal content is stored once.
> `AbstractStore` (`src/store.ts`) owns every domain decision: dedup, indexing,
> containment, batching, caching and maintenance. A backend (`store-sqlite.ts`)
> implements only thin `_db*`/`_vec*` wrappers.

## Nodes

| Kind        | Id                                              | Stored as                                                |
| ----------- | ----------------------------------------------- | -------------------------------------------------------- |
| byte leaf   | implicit, `-(byte+1)` in `−256…−1`              | nothing — it always exists                               |
| branch      | dense `0,1,2,…`, minted in order, never deleted | its ordered child ids                                    |
| flat branch | as a branch                                     | raw bytes, with an empty `kids` marker (`flatKidsBytes`) |

An id is an arbitrary mark; content decides which mark a thing gets. A subtree
shared by a thousand deposits is one node with a thousand parents: storage grows
with distinct content, and every span the fold produced is addressable.

## Interning — dedup, then same bytes, then mint

`intern` runs three steps:

1. **Exact dedup.** `findLeaf` or `findBranch` looks for equal content in the
   store itself, so a resumed run deduplicates like an unbroken one.
2. **Same bytes, same node.** A branch whose children name nothing takes the
   flat node over its bytes, where one is stored: the same bytes have the same
   gist however they were folded (`fold-contract.md`).
3. **Mint** a new id: two different contents never share one. No count of bytes
   tells a repeat from another fact, so facts one digit, one letter or one `not`
   apart are two nodes, or a question about one is answered with its twin's.

## Relations on the nodes

- **Continuation edges.** An edge is a unique `(src, dst)` pair, told by a
  deposit (`link`) or only inherited by a form its context ends in (`inherit`),
  until a deposit tells it too. Its key says which, so every read gives what was
  told first, each kind in learnt order. `prevCount(dst)` counts distinct
  contexts, never repetitions; `toldCount`, those told it.
- **Containment.** `addContainer(child, parent)` buffers per child, and the
  flush appends packed pages (`_dbAppendContain`) without rewriting the list.
  `containersSlice` pages its distinct parents.
- **Gist index** (content) and **halo index** (company): RaBitQ-IVF ANN over
  node ids. A gist waits in `_pendingGist`, or is folded again from the stored
  node, until the node becomes a target (part of a deposit or of what an edge
  joins, a halo, a second parent) and is indexed; halos persist as exact sums
  (`halo-sketch.md`).
- **Wholes.** A deposit records what it learnt whole (`markWhole`): context,
  continuation, bare experience; `learntWhole` probes it.

`leadsSomewhere(id) = hasNext || hasHalo` is the one raw admission predicate: a
form is knowledge only if it continues somewhere or keeps company.

## The record and what is derived from it

> **The store keeps what was given. Everything else is derived from it, rebuilt
> from it alone, and never testifies.**

- **Base** — written by ingestion alone: the nodes; the edges in learnt order,
  told and inherited; the wholes; the halos, one sum of episodes per node; the
  metadata and the snapshot of the configuration.
- **Derived** — rebuilt from the base: the reverse index (`kid`), containment,
  the canonical index, the filters, and the gist and halo indexes.

The base is what nothing else can replay: the halo counts the repetition of
episodes, and the edges' order breaks ties, so neither is derived. Nor is an
inherited edge: a suffix inherits what followed only if it was learnt whole and
led somewhere when the deposit was made, which is that moment's to say. Each
layer has its own file: `<stem>.sqlite` (the base alone) and
`<stem>.derived.sqlite`, beside the two `.vec` indexes. `Mind.rebuildDerived`
drops the derived layer and derives it again: exact structures come back
identical (containment as every whole's windows: a superset of what ingestion's
shortcuts recorded), the vector indexes come back with the same vectors per id,
not the same clusters, and the store answers byte for byte (`test/08`). The two
files and the vector indexes never commit as one: the base commits first and the
derived layer is stamped last (`derived.base`), so a crash leaves it behind: no
index holds an id the base does not, and an id is never minted again for other
content. A layer found ahead (the base lost commits, or the file came with
another base) is dropped whole. The open re-derives the reverse index;
`Mind.repairDerived`, run before every ingest, the containment of the deposits
it had not seen and the vectors the indexes lack, or the whole layer when its
file was lost. The first opening stamps `W` and the first deposit the seed and
`D` the vectors are written under; a later opening reads them back.

## Probes that do not grow with N

Hot paths read through `LIMIT` variants, point probes and capped byte reads, and
full scans are for maintenance only, and for packing the links once a session
(`bounded-reads.md`). Flat lookups are hashed, then verified:

- the backend's `_dbFlatMayExist` is a negative filter, so its `false` is exact.
- `findFlatBranch` is asked with a view of the bytes: a miss allocates nothing.
- `flatSpans(bytes)` reads the content hash of any span off one buffer's prefix
  sums (a polynomial in an odd base, `bytes.ts`), so a sweep costs O(1) per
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
  `canon.upto`; one whose stamp disagrees is rebuilt from the rows, on its first
  use (`test/36-bloom`).

## Caches and maintenance

Every in-memory cache is a budgeted `BoundedMap`, but the graph itself, which is
held whole or by blocks under one budget (`caches.md`).

`walThread` consolidates the logs on their own thread (`store-wal-worker.ts`):
same files (`test/08`), and the writer ends a log grown past 256 MiB; a failed
pass is retried, and a thread that ends hands consolidation back to the commits.
The store never blocks on the thread: what needs its files (`close`,
`clearDerived`) awaits its answer or its end. A session that only asks writes
nothing, opening or closing, so several may stand on one store (`test/08`).

Maintenance is incremental:

- `repairContentIndex` puts into the content index the forms it lacks. Only what
  was learnt whole is there, one vector a form.
- `buildCanonIndex` extends the canonical index from a given id.
- `rebuildDerived` derives the whole derived layer from the base;
  `repairDerived` catches it up when it is behind.

## Adding a backend

1. Subclass `AbstractStore` and implement every
   `protected abstract _db*`/`_vec*` method as a thin wrapper. Never
   re-implement dedup or batching. Nothing derived may enter the base.
2. Keep the `*First`/`*Slice` methods as real `LIMIT ?` queries, and keep `has*`
   and counts as point probes. Never materialise a list and then slice it. The
   links of a block of ids (`_dbLinkRows`) come each id's together, in the order
   its `LIMIT` read gives them, or a climb in memory is another climb.
3. Run the whole suite with your store substituted.

## Pins

- `test/02` — the exact round trip.
- `test/08` — storage: the node layout, halo persistence and its exact sum, the
  `haloMass`/`hasHalo` contract, survival across a reopen, what a deposit learnt
  whole, that facts one window apart stay two, what was told apart from what is
  inherited, and the layers: the derived one rebuilt from the base answers byte
  for byte, and catches up when behind or lost.
- `test/36-bloom` — the filters' exactness and persistence; their positions read
  the whole hash.
- `test/153.4` — the span prober answers exactly what `findFlatBranch` answers.
