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

The model walk climbs from the node itself, its parents, and the chunks a window
overlaps (its neighbourhood), to the contexts it reaches, and stops at the first
of five saturations, each exact below its threshold (`bound = √N` for contexts;
for structure `readAllowance = max(√N, W²)`, since one deposit's own fold gives
a node up to `W²` parents):

1. **Predecessor fan-in.** `prevCount(node, bound + 1) > bound`: one LIMITed
   count proves more than `bound` contexts.
2. **Distinct contexts.** `ctxSeen.size > bound` after `prevFirst(node, bound)`.
3. **Parent fan-out.** The node has more parents than that, and is not expanded.
4. **Lateral cone.** The extra parents summed over every expanded node exceed
   it. Commonness spread across the cone is caught as surely as commonness
   concentrated at one node, while a deep chain inside one structure accrues no
   laterals and reaches its root at any depth.
5. **Byte atoms.** Atoms carry no parent or containment rows, so their reach is
   UNKNOWN, and unknown is neither rare nor common: an atom never votes, at any
   corpus size (`byte-atom-unobservable`), though its edges remain traversable.
   A query whose only regions are single bytes commits no point of attention
   through them (`test/35-attention-confidence`).

Parents and containers are both climbed, and only contexts are counted on the
containers' side: a window one experience repeats stands in many places and is
common to nobody.

Below every stop, the walk equals the unbounded climb, and its work is
`O(bound)` contexts, seeds streamed in `bound`-sized pages. A stop ends a VOTE;
an enumerator whose members are checked exactly reads a sample past it (a
frame's instances, `evidence.md`).

**Refuted:** treating container fan-out as a hub, which confuses the _places_ a
window occurs with the _contexts_ it reaches (`test/49`: `fran`, 4 containers, 2
contexts); and counting holders only, which loses answers on every 2Wiki fixture
as the neighbourhood silences frame windows. Holders are read by bytes
(`heldElsewhere`: `held`, `apart`, or `saturated`, on which the caller
abstains).

## `pivotsOf` — the longest first (`mind/resonance.ts`)

Candidates are the things the answer holds (`thingsIn`, `mind/recognition.ts`),
exact or canonical, learnt whole and leading on (past the sweep's reach, the
contexts each stretch's rarest window climbs to that the bytes hold): the set
the cover's derive-through reads (`entityProposals`). They rank by span length,
descending, recognition's order breaking ties. The walk takes the first with a
step the question names, else the first that pays what is owed: a refused one is
no end of the walk. A thing is a learnt whole (`s=70`, learnt only inside
`latency_ms=70`, is none), not a structural top: the fold reuses a name's
subtree inside its own contexts (`William Henry Fellowes`: parents 2), and
refusing it stops the walk a hop short (`test/157`).

## Junction ascent — guards against a budget (`mind/junction.ts`)

`junctionContainersFrom` keeps three disciplines apart:

- **Phrase-scale reads.** `bytesPrefix(maxContainer + 1)` per visit; a node past
  the cap prunes its branch.
- **Hub guards, which are true saturations.** A node is not expanded when
  `parentsFirst(bound + 1)` or one `containersSlice` page exceeds `bound`.
- **The expansion budget, a net.** At most `bound · W` pops a walk,
  `readAllowance · W` shared across a synonym tier's walks, and `k · W` per tier
  of the cross-region binding past the atom-hub scale. Running out is an
  abstention (`junctionBudgetExhausted`), and the search falls through to the
  resonance tier.

Two tightenings were refuted:

- **The lateral-cone limit from `edgeAncestors`** would discard half the
  successful junctions (lateral 1425 of 1426 at `bound` ≈ 570).
- **Stopping when one side's cone is exhausted**, since a seed that is a fold
  sub-node of the container reaches it alone (`cold or hot` from `cold`).

## A shared opening is nobody's evidence

A preamble every deposit carries (a system prompt) is hash-consed into one
structure, so structural counts miss it, but the climb sees it: bytes every
ranked anchor begins with distinguish none. A further point focused there is no
root (`leading-scaffolding`; the dominant is exempt, `test/17`), the votes of
regions inside it are dropped. The join refuses a meet no window of which
reaches less than every form.

## What the question says is evidence once

The votes for an anchor add up over what the question says: a vote spreads over
the novelty of the grams whole in its places (`saysOf`, `kernel.ts`), and each
gram counts once, by the vote that weighs it most (`evidenceOf`). So overlapping
regions, or a region and the joint binding it is part of, are not several
confirmations, and a further reading never takes evidence away. The strongest
anchor is proposed whatever it weighs; a further one is a point of attention by
what it says that no point before it does, held to `consensusFloor`, so nothing
else the question holds decides it (`test/87`).

## The ranking is an estimate

A region the store holds is read by its own node: it votes for the contexts the
node names, or abstains past `√N` of them (`test/52`). Else it votes through its
nearest resonance hit: an orphan top hit hands the vote to the nearest hit that
climbs; a saturated one abstains unless a hit that climbs explains the region as
well (`anchorFallback`).

## Pins

- `test/16`, `test/34` — refute stopping when one cone is exhausted, in the
  bridge junction and in n-ary cross-region binding.
- `test/27` — a shared saturated opening does not take the climb's focus; the
  identity layer alone keeps it past the opening.
- `test/49` — refutes treating container fan-out as a hub.
- `test/22` — a pivot longer than the sweep's reach, held mid-answer, is found.
