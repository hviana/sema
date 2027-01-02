# Factored Machinery — One Definition, Many Consumers

> **Principle:** every operation that more than one layer relies on is defined
> once and imported everywhere. A second copy drifts from the first, and the
> write side stops meaning what the read side asks. A copy moved into a consumer
> hides who owns the gate.

Before writing a reading, look for it here. A row says what the definition
settles; its own document says why.

## Bytes and the fold

- `closings`, `contentTree` (`geometry.ts`): where a stream is cut, and the one
  shape it folds to, for vectors and for identity (`fold-contract.md`).
- `hashOf`, `SpanHashes` (`bytes.ts`): the hash of a span's content: node keys,
  canonical keys.
- `latin1`, `bytesKey` (`bytes.ts`): the injective key of a byte string, and of
  a sequence of them.
- `foldTree`, `exactNode` (`mind/primitives.ts`): a stream's exact node, each
  branch named as `intern` names it (`branchNaming`).
- `canonicalWindows`, `flatId`, `windowIds` (`mind/canonical.ts`): deposits
  intern windows of `W−1` and `W`; reads probe any span as one flat branch.
- `sharedStretches`, `orderedRuns` (`mind/align.ts`): the runs two byte strings
  share; `offsetCanon`: a canonical reading that keeps the offsets.

## The graph

- `leadsSomewhere`, `learntWhole` (`store.ts`): an edge or a halo; what a
  deposit learnt whole. `thingsIn` (`mind/recognition.ts`): the things a span
  holds, learnt whole and leading on, exact or canonical.
- `leadsTo` (`mind/traverse.ts`): whether one node is among what another leads
  to.
- `corpusN` and the caps read off it (`mind/scale.ts`, `geometry.ts`)
  (`bounded-reads.md`).
- `climbOf` over `sharedReachMemo` (`mind/traverse.ts`): the climb from a node
  to the contexts above it.
- `holdersFrom` (`mind/holders.ts`): the ascent that says who holds a span, the
  oldest forms first, for the junction, the windows and the roles.
- `contextsOf`, `formsOf` (`mind/traverse.ts`) over `drawnAbove`
  (`mind/draw.ts`): how common a node is.
- `rarestWindow` (`mind/traverse.ts`): the window that singles a span out, where
  a climb from one window of it starts.

## Which continuation, and what stands for what

- `chooseNext`, `chainNext`, `answersOtherQuestions` (`mind/choice.ts`): the
  continuation the evidence prefers, the next link the question names, and the
  fragment whose continuations answer other questions (`evidence.md`).
- `substitutionGrade` (`mind/substitution.ts`): how far one span stands for
  another (`exact-vs-approximate.md`); `useShown`: where a use names a step
  (`evidence.md`); `licensedVariants` (`mind/junction.ts`): a pair up to such
  synonyms.
- `locate`, `alignGraded`, `project` (`mind/match.ts`): the matcher family; the
  gates belong to the consumers (`match-project.md`).
- `joinWithBridge` (`mind/resonance.ts`): two results joined outside the search,
  by a learnt connector or bare, traced as `bridgeMiss`.

## Evidence, judgement and price

- `witness`, `saysIn`, `evidenceOf`, `survives` (`mind/evidence.ts`): what
  covers a form, what a span says, what several readings add up to, and what a
  form may lose (`evidence.md`).
- `Held` (`mind/held.ts`) and `judge` (`mind/licence.ts`): whether the question
  asks a stored form, and whether that answers it (`licence.md`); `relationOf`,
  `askedOfOthers` (`mind/relation.ts`): what a context asks of its thing, and
  who is asked it; `readWhole` (`mind/reading.ts`), over `Tellings` and
  `Chains`: the facts the question asks, read together (`reading.md`);
  `follows`, `productOf` (`mind/followed.ts`): whether declared steps stand, and
  what they say.
- `closed`, `admissible`, `advance`, `closeOver`, `unexplainedSpans`
  (`mind/derivation.ts`): the closure, its engine and its span algebra
  (`closure.md`).
- `lightestDerivation` (`derive/`) and the ladder of `mind/graph-search.ts`: the
  search and its one currency (`cost-model.md`).

## What is kept and counted

- `Precomputed` (`mind/pipeline-mechanism.ts`): what the mechanisms of one
  response share (`memoization.md`).
- `LifeMemo` (`memo.ts`): how a memo kept for a lifetime is made, budgeted and
  dropped (`caches.md`).
- `Meter` (`meter.ts`): every counter name (`meter.md`).

## Pins

- `test/137` — the closure is defined once and below every layer, no transition
  is built outside `advance`, no export is dead, and a lifetime memo is a
  `LifeMemo`.
- `test/02` — `bytesKey` is injective.
- `test/148` — `exactNode` names what the full fold names.
