# Saturation — A Named Stop, Not a Cap

> **Law:** every walk names the saturation that decides when it stops, beside
> its cap. The cap (`bounded-reads.md`) is a safety net. The saturation is a
> derived proof that continuing cannot discriminate, and it is recorded in the
> trace.

**Why.** A walk with only a cap drifts to the cap and stops at an arbitrary
place. A walk with a saturation stops the moment the outcome is known, is exact
below every stop, and says why it stopped. Sema may cap, but it must justify
every stop.

The trace records the first stop that decides as
`SaturationStop { reason, node, observed, limit }`, together with `visited` and
`maxDepth`.

## `edgeAncestors` — expand until decided (`mind/traverse.ts`)

The model walk climbs from the node itself, its parents, and the smallest nodes
that hold a window, to the contexts it reaches, and stops at the first of five
saturations, each exact below its threshold (`bound = √N` for contexts; for
structure `readAllowance = max(√N, W²)`, since one deposit's own fold gives a
node up to `W²` parents):

1. **Predecessor fan-in.** `prevCount(node, bound + 1) > bound`: one LIMITed
   count proves more than `bound` contexts.
2. **Distinct contexts.** `ctxSeen.size > bound` after `prevInto(node, bound)`.
3. **Parent fan-out.** The node has more than `readAllowance` parents.
4. **Lateral cone.** The extra parents summed over every expanded node exceed
   `readAllowance`. Commonness spread across the cone is caught as surely as
   commonness concentrated at one node, while a deep chain inside one structure
   accrues no laterals and reaches its root at any depth.
5. **Byte atoms.** Atoms carry no parent or containment rows, so their reach is
   UNKNOWN, and unknown is neither rare nor common: an atom never votes, at any
   corpus size (`byte-atom-unobservable`), though its edges remain traversable.
   A query whose only regions are single bytes commits no point of attention.

A wide list of containers is no stop: it counts the _places_ of a window, not
the _contexts_ it reaches, and a window one experience repeats stands in many
places and is common to nobody. The contexts it reaches are those that hold it,
wherever each was cut (`test/194`). A reader that needs holders of a longer span
checks their bytes (`heldElsewhere`: `held`, `apart`, or `saturated`, on which
the caller abstains).

Below every stop, the walk equals the unbounded climb, and its work is
`O(bound)` contexts, containers streamed in pages that double from `bound`. A
climb that saturates gives its verdict and no roots, and one asked only whether
it reaches more than `most` contexts ends where it does, which is no saturation
and is not remembered (`OVER`). A stop ends a VOTE; an enumerator whose members
are checked exactly reads a sample past it (a frame's instances, `evidence.md`).

## `pivotsOf` — the longest first (`mind/resonance.ts`)

Candidates are the things the answer holds (`thingsIn`, `mind/recognition.ts`),
exact or canonical, learnt whole and leading on (past the sweep's reach, the
contexts each stretch's rarest window climbs to that the bytes hold): the set
the cover's derive-through reads (`entityProposals`). They rank by span length,
descending, recognition's order breaking ties. The walk takes the first with a
step the question names, else the first whose step tells a part of the question
nothing told yet, else, while something is owed, the first that pays it: a
refused one is no end of the walk. A thing is a learnt whole (`s=70`, learnt
only inside `latency_ms=70`, is none), not a structural top: the fold reuses a
name's subtree inside its own contexts.

## Junction ascent — guards against a budget (`mind/junction.ts`)

`junctionContainersFrom` keeps three disciplines apart, and ends at `bound`
containers found:

- **Phrase-scale reads.** `maxContainer + 1` bytes per visit, a node past the
  cap pruning its branch, and `W` levels above the seeds.
- **Hub guards, which are true saturations.** A node is not expanded through its
  parents, or its containers, where they are more than `bound`.
- **The expansion budget, a net.** At most `bound · W` pops a walk,
  `readAllowance · W` shared across a synonym tier's walks, and `k · W` per tier
  of the cross-region binding past the atom-hub scale. Running out is an
  abstention (`junctionBudgetExhausted`), and the search falls through to the
  resonance tier.

Two stops that are sound elsewhere are not here:

- **The lateral cone**, since a junction's container is legitimately reached
  across many structures.
- **One side's cone exhausted**, since a seed that is a fold sub-node of the
  container reaches it alone (`cold or hot` from `cold`).

## A shared opening is nobody's evidence

A preamble every deposit carries (a system prompt) is hash-consed into one
structure, so structural counts miss it, but the climb sees it: bytes every
ranked anchor begins with distinguish none (`sharedOpening`). The votes of
regions inside it are dropped, one that straddles its end weighs only what
stands past it, and a further point focused there is no root
(`leading-scaffolding`; the dominant is exempt). Confluence, likewise, refuses a
meet whose every window saturates: that is where all forms meet, not these two.

## What the question says is evidence once

The votes for an anchor add up over what the question says: a vote spreads over
the novelty of the grams whole in its places (`saysOf`, `kernel.ts`), and each
gram counts once, by the vote that weighs it most (`evidenceOf`). So overlapping
regions, or a region and the joint binding it is part of, are not several
confirmations, and a further reading never takes evidence away. The strongest
anchor is proposed whatever it weighs, and with it any of the same vote, since
which of them is first says nothing of the question. A further one is a point of
attention by what it says that no point before it does, held to
`consensusFloor`, so nothing else the question holds decides it.

## The ranking is an estimate

A region the store holds votes for the contexts that hold all of it, or abstains
past `√N` of them. It weighs its rarity once for each separate place it covers;
a span read by its windows, their mean rarity, the licence's measure
(`commonality.md`), `W` of them making a place (`saidOver`). Else it votes
through its nearest resonance hit: an orphan top hit hands the vote to the
nearest hit that climbs; a saturated one abstains unless a hit that climbs
explains the region as well (`anchorFallback`), and only by a margin over what
concludes otherwise (`electByMargin`, `exact-vs-approximate.md`).

## Pins

- `test/52` — every reported stop names its reason, node and limit; a region the
  store holds votes for the contexts that hold all of it, and what is named
  outweighs its frame and chance; a vote outlives an orphan top hit.
- `test/35-attention-confidence` — single-byte regions commit no point.
- `test/27` — a saturated climb is remembered by its verdict alone; a shared
  opening takes neither focus nor weight, however few share it.
- `test/17` — a shared opening fuses no other fact into the answer.
- `test/16`, `test/34` — a junction one side alone reaches is found, in the
  bridge and in n-ary binding; `test/94` — the cross-region budget is shared.
- `test/87` — points of the dominant's vote, and what a further point says.
- `test/22` — a pivot longer than the sweep's reach, held mid-answer, is found.
