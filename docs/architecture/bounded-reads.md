# Bounded Reads — No Graph Read Follows the Whole Corpus

> **Law:** no read of the graph follows all that was learned. Every fan-out,
> walk and disambiguation reads at most the oldest `hubBound = ⌈√N⌉` entries,
> floored where a small store needs it by a constant of the window, and the
> store enforces it. The bound is on each read: what a whole query costs depends
> also on how many it makes, and is measured (Pins).

**Why.** Keeping everything means some nodes sit inside everything. A read that
follows them in full makes a bigger memory a slower thinker. The cap is a trade:
a better-supported candidate beyond the oldest `√N` is invisible. There is one
convention for this trade, and no second one. The same holds of length: to the
licence a form longer than `W²` questions is not read against one, neither as
what it holds nor as a rival (`Held`), and of one past `√D` times a span of the
climb, only the stretch of its first `D` times that shares most with it (`said`,
`test/51`); a context or a description's form that is evidence and no voice is
read to `D·W²` bytes (`contextCap`). The few forms a mechanism has elected to
voice, and the facts a step leads to, are read whole: their bytes are the
answer, or hold it. Deciding _when to stop_ inside the cap is the walk's own
saturation (`saturation.md`).

## Scale — defined once (`mind/scale.ts`)

```
corpusN(ctx)     = max(2, store.edgeSourceCount())   // distinct learnt contexts
hubBound(ctx)    = ⌈√corpusN⌉                        // the store cap
hubCap(ctx, ids) = ids.slice(0, hubBound(ctx))       // the list-side reading
boundFor(n)      = ⌈√max(2, n)⌉                      // geometry.ts, any n
readAllowance    = max(hubBound, chainReach(W))      // hub bar and read allowance
holdersNet       = readAllowance · W                 // forms one holders walk reads
searchReads      = max(hubBound, chainReach(W)²)     // contexts one derivation search reads
contextCap       = D·chainReach(W)                   // bytes of a form that is only evidence
```

Import these, and never re-derive them inline: no cap built from
`edgeSourceCount()` or `Math.sqrt` at a call site, and no private per-walk
limit.

## Enforcement — the store, not the caller

| Kind                | Methods                                                                              | Contract                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LIMITed reads       | `nextFirst`, `prevFirst`, `prevCount`, `parentsFirst`, `containersSlice`, `flatFrom` | A real `LIMIT ?`, in the order of the full read, never a materialise-then-slice. Reading `bound + 1` decides "hub or not" exactly.                                                                             |
| existence probes    | `hasNext`, `hasParents`, `parentsExceed`, `hasContainers`, `hasHalo`                 | One indexed point probe, no vector decode or blob unpack. Never `next(id).length > 0`.                                                                                                                         |
| prefix-capped reads | `bytesPrefix(id, cap)`, `contentLen(id, cap)`                                        | They stop at the cap: `contentLen` is exact below it, `≥ cap` otherwise, so an oversized candidate is rejected on its length alone.                                                                            |
| transparent runs    | `above(id)`                                                                          | Point probes climb a run of single-parent, edge-less nodes, a node a call. It is walked in memory where the links are, else cached under a budget (`caches.md`) and dropped on writes that break transparency. |

**Two reads grow in proportion to the corpus.** One is made once a session: the
first climb packs the links in memory, where they fit their budget
(`caches.md`). The other is the vector index's choice of clusters: a query ranks
every cluster's pivot code, one estimate per about two thousand indexed forms,
in memory and never on disk (`annVectorReads`). It is a constant share of the
corpus, kept because a pivot not ranked is a neighbour lost. What it then reads
from disk is `⌈√C⌉` of the `C` clusters (`efFor`, never under `efSearch / 4`),
the same law as the hub's.

`prevInto` and `parentsInto` are the `*First` reads over a list the caller
keeps. The full reads (`next`, `prev`, `parents`) exist for inspection only:
nothing in `src/` calls them.

## Pins

- `test/14` — inference is sublinear in corpus size and linear in input length;
  recall stays exact at scale.
- `test/89` — a question that meets a hub is output-sensitive: the _number_ of
  reads is bounded, not just their size.
- `test/90` — the connector probe reads by the query's length, not by the learnt
  continuation's.
- `test/119` — the derivation's work is flat in `N` for a byte-identical answer.
