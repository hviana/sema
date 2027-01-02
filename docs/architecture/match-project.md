# Match → Project → Gate

> **Principle:** every mechanism that generalises from a learnt form is a
> configuration `(matcher, direction, gate)` over one shared family in
> `src/mind/match.ts`. The family reports and moves. Only the consumer that
> speaks decides whether a shape may be voiced.

## The family

**Match: where the question sits in a learnt form.**

- `locate` — the graded ladder, exact bytes → halo role
  (`exact-vs-approximate.md`), returning the span found and whether it is the
  needle's (`Located`).
- `alignRuns` — every literal run two structures share, longest first, at least
  a window each.
- `alignGraded` — those runs and, where none stands, who keeps the company of a
  form of the question, where the context writes it: what the weave reads.
- `alignAround` / `frameSlots` — one monotone chain from the origin, gaps
  contracted to their varying core: what `reference` judges.
- `orderedRuns` (`align.ts`) — runs in one order on both sides, each clipped
  where two meet: what the licence and `extraction` place a whole form by.
- `bestHaloMate` — who of a list may stand for a form: of those whose company
  clears `conceptThreshold`, one the corpus shows standing there first, then the
  nearest.
- `analogyStrength` — how analogous two nodes are: company, direct or by a
  common sibling, else the learnt frame they share (`sharedFrameStrength`). It
  ranks; what a comparison seats is what the question names (`cast.md`).

**Project: which way to move along the store from the match.**

- `follow` — forward one hop, and past it as far as the question names
  (`chainNext`). A node with no continuation borrows a halo sibling's
  (`conceptHop`, which costs `CONCEPT`).
- `reverseContext` — backward, to a context: a mutual edge before a one-way one,
  then the one the question and it say most of one another.
- `project` — forward, else backward.

**Gate: whether the shape licenses voicing.** There are two readings of
"contained", and they are not interchangeable:

- `isSpanShaped` — the open reading: a sparse subsequence.
- `restates` (`derivation.ts`) — the strict reading: a contiguous run.

`skillExemplar` classifies an anchor by the open reading, into the context and
answer `extraction` reads.

Every threshold behind a gate is derived in `geometry.ts`.

## Frame reading — the matcher reports, the gate judges, the inventory elects nothing

- **`frameSlots` reports.** It contracts every gap to its varying core
  (`contractGap`), tags it as a `substitution`, `insertion` or `deletion`, keeps
  its uncontracted position (`gq`), and gives the runs `matched`, the frame
  itself. It applies no gate. Two forms that share no run still come back, as
  one slot.
- **`reference` judges, byte for byte** (`reference.md`).
- **`Precomputed.frames` is the inventory.** It pairs the question with every
  form at phrase scale (`phraseCap`) proposed for it, and elects nothing. The
  resonance and the climb propose; the bytes say which `2k` are read, those that
  write most of the question (`Held.byWritten`) and lead somewhere first.

## Why gates belong to the consumer

A gate placed in the shared layer refuses on everyone's behalf: what `reference`
may not voice through (an insertion, a sub-window slot, a definite description
standing where a noun stands) is still where the pairing varies. So each
consumer owns its own refusal:

- `reference`'s frame reading requires substitutions only that say no more than
  the frame, a shared window, agreement on the outcome, and voiced referents of
  at least `W`; its precedents, a majority for each part of the question.
- `recall` reads no frame: it asks what the question holds (`recall.md`).

## Pins

- `test/47` — company stands alone only at the concept threshold; siblings are
  decided by the stored halos, not the index's estimate.
- `test/50` — a frame two forms share makes no analog of what the question does
  not name.
- `test/76-reference-binding` — `frameSlots` reports every pairing; the
  inventory is shared, lazy and elects no frame.
- `test/31` I1 — the two readings of "contained" differ.
