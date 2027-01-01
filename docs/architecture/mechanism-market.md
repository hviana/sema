# Mechanism Market — Many Ways of Thinking, One Price

> **Law — universal inference isonomy:** every inference logic, present or
> future, applies alike to every mechanism (Sema's, the ALU, a caller's) and
> reads only what a candidate declares, never who produced it. All join through
> one factory and one interface (`mind/pipeline-mechanism.ts`); the decider
> (`think`, `mind/pipeline.ts`) weighs them in one currency.

A question can be answered in several ways that are not interchangeable: compose
it, carry structure between woven forms, intersect conditions, read a frame,
voice a slot, recall the nearest form, complete a beginning, or compute. Sema
keeps all of them and lets the evidence choose.

## The interface

```ts
interface PipelineMechanism {
  name;
  provenance; // the tag of its answers: reported, compared nowhere
  floor(ctx, query, pre, worthRunning): Promise<number | null>; // a bound never above the cost, or null: cannot apply
  run(ctx, query, pre): Promise<MechanismResult[]>;
  readsPoints?(ctx, query, pre): boolean; // whether a run after the climb would read more off its points
}
interface MechanismResult {
  bytes;
  accounted: Array<[number, number]>; // spans of the query explained
  moves: number; // work done, on the cost ladder
  reads?; // the learnt forms whose continuations it voices
  names?; // those the question only names, and where it names them
  whole?; // read of the question whole (reading.md): judged there, and silent where it has no bytes
  piece?; // an answer of its one accounted stretch alone: it composes
  scaffolding?; // the asker's own unrecognised words it carries through
  used?; // the anchors it speaks for (closure.md)
  complete?; // the answer is built, said by no deposit: nothing may extend it
  provenance?;
}
```

`Precomputed` is the evidence of the response they share, each analysis computed
on first use (`memoization.md`).

## The decider

Every mechanism is a factory handed the mind's port (`ExtensionHost`).
`defaultMechanisms` (`src/mechanisms.ts`) registers
`cover, reading, cast, confluence, extraction, reference, recall, prefix-completion, alu`;
a caller appends its own (`[...defaultMechanisms, mine]`). A mechanism reports
what it did; the decider prices it in one place (`cost-model.md`):

```
weight = moves + PASS · unaccounted    grade = ⌊weight / STEP⌋
```

The lowest grade wins. At equal grade, fewer `scaffolding` bytes win, then the
earlier mechanism in the declared order.

**One judgement** (`judge`, `licence.md`). Before it is weighed, a candidate is
refused where what it read answers another question, and is a **premise** where
the question asks past it. A premise answers nothing. It competes with silence,
and with an answer that explains only a piece of what it does (`29+1` in
`… of film 29+1`, read as a sum where the whole is a film's name:
`test/154.6f`), and is voiced only if the walk took it on or a fusion answered
what it left: `Where was the writer of Hamlet born?` starts from who wrote it,
and voices where he was born, or what the question read whole says, or nothing.

**Silence is weighed too.** A reading that finds the question asks of a thing
what others are told and it never was explains that much of it and says nothing
(`reading.md`): where it is the lightest, nothing is said.

**Pieces combine.** When the incumbent leaves bytes unexplained that a `piece`
explains, the decider composes the question again (`compose`,
`mind/composition.ts`) as one more candidate: sites and pieces enter one
lightest-derivation search, and a piece is used as a learnt form is: `ice 2+2` →
`cold 4`.

**What is owed.** What the corpus writes everywhere is nobody's debt
(`scaffoldExtents`), save where a candidate reads out a form the question writes
otherwise (`replaced`): that is what it asks for, however common. The winner is
then closed (`closure.md`).

## Four constraints

1. **Decoupled.** No mechanism imports another or asks what already decided.
   Adding one touches no other.
2. **Declared competence.** A mechanism abstains through binary structural gates
   (query length, anchor shape, whether a weave exists), never a learned score,
   and the rationale says why.
3. **Visible budget.** Every loop at corpus scale is capped by a named bound
   (`bounded-reads.md`), or by `Precomputed.k = 2·recallQueryK`.
4. **Evidence travels.** A candidate carries what it explains and what it did.
   Read backwards, to what leads to it, a form explains nothing forward
   (`accounted = []`), so it is the last resort by arithmetic, not by rule. What
   a move was paid for is accounted: a part of the question read in the corpus's
   other words costs its `CONCEPT` and is explained by it.

## Two disciplines

**Never compute what cannot change the decision.** A mechanism runs only if
`worthRunning(floor) = best === null || grade(floor) < grade(best)`. A `floor`
that would first touch an expensive shared analysis (`attention()`, `weave()`,
`resonance()`) asks `worthRunning` first, and returns its uninvested bound if it
would lose.

**Look at a cheaper bound first.** Before a mechanism touches anything, every
later one with a strictly lower floor grade runs ahead, cheapest first; the
lowest grade they reach skips every mechanism floored above it
(`meter.mechanismsBounded`). The decision stays the declared order's: what is
skipped could only lose, and equal floors are never skipped.

A result read before the consensus climb (run ahead, or the cover's) missed its
points, so other instances of the question could not name its pick
(`evidence.md`). Once the climb ran, it is read again (`mechanismReruns`) only
where the reading would differ: instances carry a relation
(`readsOffInstances`), or the mechanism says so (`readsPoints`: the cover admits
a site held under its equivalence, `Man At Bath`, or with a span left out, or a
subject of several questions). That reading replaces the first, and what only
the first outweighed is asked again.

## Pins

- `test/04` — the decider, end to end; `test/33` — several candidates of one
  mechanism, and what the decision reports.
- `test/93` — the regime is read off the response: composition exactly when the
  market ran the climb.
- `test/153` — the run-ahead bound skips, the decision is the declared order's,
  a result read before the climb is read again when instances name its pick, and
  no result costs less than its mechanism's floor.
- `test/18`, `test/160` — no mechanism privileged; pieces compose; a caller's
  candidate is judged as Sema's.
