# Cost Model — One Currency

> **Law:** every choice, whether a byte inside the search or a mechanism in the
> market, is a lightest derivation on one ladder (`mind/graph-search.ts`). The
> price is the question left unexplained, never confidence.

**Why.** Exact identity yields no confidence to choose by. What can be measured
exactly is how much of the question an answer accounts for. Pricing that makes
the winner the reading that explains the most, not the one most eager to speak.
When nothing explains the question, silence is the lightest answer.

## The ladder

| Cost      | Value       | Charged for                                                                                                                                                                                              |
| --------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MICRO`   | `1e-3`      | a recognised advance (a recomposed form's onward edge is free: its parts were paid for); it is also the A\* heuristic                                                                                    |
| `STEP`    | `1`         | every edge hop, computed result and projection. Charging every hop makes the lightest derivation the shortest chain                                                                                      |
| `CONCEPT` | `10`        | an approximate act (a halo sibling's edge, a transferred frame or analogy, a form the question does not write in full), and stopping a chain before what the question names, so that the named step wins |
| `PASS`    | `1000`/byte | carrying a byte nothing explains. It dominates everything, so the search always prefers to recognise                                                                                                     |

The order `MICRO < STEP < CONCEPT < PASS` is the contract; ratios set horizons
(`CONCEPT/STEP` edges cost one concept hop). The market weighs on the same
ladder, `moves + PASS·unaccounted`, compared at `STEP` grade
(`mechanism-market.md`).

## Two combinators, one engine (`src/derive`)

- **(min, +), the tropical semiring:** the lightest derivation. Costs add along
  a derivation, and the cheapest route to a conclusion wins. This powers
  `cover`, form and continuation rules, edge following, fusion, and the A\*
  agenda.
- **(+, +), a sum and no semiring:** pooled evidence. Rules with
  `combine: "sum"` add every independent line of evidence for a conclusion
  instead of keeping the cheapest. This powers the consensus climb's votes
  (`poolVotes`).

## What the search does not pay for

**An admissible heuristic.** Every item but the goal still owes one bridge at
least, and a bridge may cross any number of bytes for `MICRO`, so that is the
heuristic, and 0 at the goal. A count of bytes would overstate what is owed.

**Dominance.** The goal charges `PASS` for a byte nothing explains, so the
search could spend up to `PASS/STEP` hops looking for one more explained byte.
Coverage cannot use them: every recognised completion of `[i, j)` advances the
cover at the same price. So a form or completion of `[i, j)` that costs as much
as one already yielded is dominated, and fires no rule (`searchDominated`).
Fusion and splicing fire from the completion the search stands on, never from
every alternative it reached, and the first hop's stop-here (`STEP + CONCEPT`)
is a real horizon. What lies one lone step past what the question names is
material: it answers nothing, but may spell a learnt whole with what stands
beside it, and is dropped a `CONCEPT` past the span's best.

**Only what the answer stands on.** Three costly steps are resolved where the
lightest derivation is, never for all it could reach, or the work would follow
how densely the corpus interconnects the forms on the way:

- a connector or a halo sibling needs an async read, so the search asks for it
  where it gets there, the caller grants it, and the cover runs again
  (`Licence`);
- a join through a produced fact (`deriveThrough`) reaches a subject the
  question never wrote: an entity the fact holds, with the shortest prefix of
  the question's tail that spells a learnt key leading somewhere. It is priced
  for the facts the derivation stands on, one `STEP`, and the search runs again
  until none joins, so a chain is as long as the question asks;
- an answer that is itself a composite is covered in turn by the same rules
  (`recompleteNode`) after the cover was chosen, and changes no price.

## Policy is not cost

No mechanism is preferred outside the ladder. A computed result costs `STEP`,
like a learnt edge, and at an equal grade the declared order decides, as for
every candidate. Tuning `PASS` to encode a preference breaks the one contract
the ladder has, its order.

## Pins

- `test/04` — chains, compositions and gaps, end to end; `test/33` — the
  decider's weighing.
- `test/151` — dominance, and connectors and halo siblings asked only where the
  search gets.
- `test/106`, `test/108`, `test/150` — the join: it fires, it chains, and it
  prices only the derivation's facts.
- `test/89` — a composite answer is covered as deep as the graph leads, and
  ends.
