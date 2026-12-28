# rabitq-ivf

A small TypeScript library for **approximate nearest-neighbour search** using an
**adaptive partitioned (IVF) index** over **1-bit RaBitQ codes**, with
**cosine** distance. The entire index lives in **SQLite**: every code is on
disk, only the pivot table (one code per cluster) and a capped cache are held in
memory, and the index survives process restarts.

The vectors are stored **only** as 1-bit RaBitQ codes — the original vectors are
never kept — so the index is both fast _and_ tiny on disk:

```
a 1024-d vector:
  Float32             : 1024 × 4 bytes = 4096 bytes
  RaBitQ 1-bit (code) : 1024 × 1 bit   = 128 bytes    (32× smaller)
```

A dimension that is no power of two is padded to the next. `get` returns the
bare code, and `insert`, `update`, and `query` all accept either a raw vector or
a code — detected by length.

## The index

- **Clusters.** The collection is partitioned into clusters, each with a binary
  pivot code and its member codes packed in chunk blobs of 64.
- **Insert = route + append.** Find a nearest pivot and append to that cluster's
  tail chunk. Up to 512 clusters every pivot is scanned, by Hamming distance;
  past them, the majority-bit super-pivots (one per 64 clusters), then the
  members of the 4 nearest groups. There is no beam search and no neighbour
  rewiring, so the cost of an insert is essentially flat in collection size.
- **Query = probe + scan.** Rank all pivots, scan the `ceil(efSearch/4)` nearest
  clusters, keep the top k, equal distances by lowest id. A raw vector is
  compared by the accurate RaBitQ estimator, and a stored code that can no
  longer be among the `k` is left before its last byte; a code by Hamming
  distance. A query reads at most nprobe × 64 chunks, whatever the size of the
  collection; a caller widens the probe as the collection grows (`ef`, per
  query). The pivots stay in memory and are read whole: one comparison per 2,000
  to 4,000 vectors, counted with the rest (`lastQueryDistanceComputations`).
- **Adaptive, deterministic splits.** A cluster reaching 4096 entries is
  median-split on the margin between two farthest-point seeds (two exact halves,
  whatever the ties), and both halves get fresh majority-bit pivots. Splitting
  and routing use no randomness, and RaBitQ's rotation is seeded, so the index
  is a pure function of the seed and the sequence of writes.
- **Deletes and updates leave tombstones.** A split drops its cluster's;
  `compact` drops them all. An entry's internal id survives both, so
  `keysSince(id)` is an incremental watermark.
- **Durability.** WAL, one transaction per batch (`upsertMany`), 1 KiB pages, a
  64 MiB WAL autocheckpoint.

## Usage

```ts
import { VectorDatabase } from "./src/index.js";

const db = new VectorDatabase({ dbPath: "vectors.db", dim: 1024 });
db.upsertMany([{ id: 1, vector: v1 }, { id: 2, vector: v2 }]); // 32-bit integer ids
const hits = db.query(q, 10); // [{ id, distance }]
db.close();
```

`lastQueryStorageReads` counts the chunks the most recent query asked for,
cached or not: the scalability witness the test suite asserts on
(`test/35-ivf.test.mjs` at the repo root).
