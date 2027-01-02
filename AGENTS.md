# AGENTS.md — the Sema development manual

The working manual for anyone (human or AI agent) changing Sema. Read
`docs/PHILOSOPHY.md` first: it follows information from deposit to answer and
says why the parts fit. Then `docs/INDEX.md` routes each task to the law it
touches in `docs/architecture/`. You should be able to develop against this
document and `docs/` alone.

**Before writing any rule, read the table that opens
`test/63-fold-invariants.test.mjs`**: it maps what the engine may need to the
law of the fold's geometry that already gives it. Write a rule only for what the
geometry cannot say (its part 11).

## 1. Orientation

Sema is a deterministic reasoning engine with no ML runtime: a content-addressed
DAG store (the knowledge), two RaBitQ-IVF vector indexes over it (the search
accelerators), and a cost-based search that composes answers from stored facts
(the inference). Everything is plain TypeScript, CPU-only, with `node:sqlite` as
the only runtime dependency.

```bash
npm install        # dev tooling + parquet reader for one example
npm run build      # tsc → dist/
npm test           # tsc, then every suite, the sublibraries' own included
npm run demo       # example/demo.ts — the four-note README demo
```

Hard facts:

- **Node >=22.5** (`node:sqlite`). No native add-ons.
- **ES modules with explicit `.js` extensions** in imports. Keep the convention.
- **Determinism is the product.** Same seed + same deposit order + same query ⇒
  byte-identical answer.
- **No backward compatibility** unless explicitly requested.

Mental model, top to bottom:

```
mechanisms.ts        the default registration: every mechanism is a factory, Sema's or not
mind/pipeline.ts     grounding decider: mechanisms compete on one cost scale
mind/mechanisms/*    cover · reading · cast · confluence · extraction · reference · recall · prefix-completion
mind/*               recognition, attention, match/project, evidence, closure, graph search, learning, rationale
store.ts             AbstractStore: ALL DAG store domain logic
store-sqlite.ts      the one concrete backend (thin SQL wrappers)
geometry.ts + position/kernel/vec/alphabet/sema/canon  fold, its vector, its exact measure, every derived threshold, canonicalizer
derive/ · alu/ · rabitq-ivf/  firewalled sublibraries (own READMEs)
```

Lower layers never import higher ones. Sublibraries import nothing from Sema
except `../bytes.ts` (ALU); Sema reaches them via `DeductionSystem`,
`PipelineMechanism`, `VectorDatabase`.

## 2. Invariants — routing table

Six invariants. Violate one and the system degrades silently — tests pin them.

| # | Invariant                           | Rule                                                                                                                                                        | Where it lives                                                                              |
| - | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1 | Determinism                         | No `Math.random`/`Date.now` in behaviour; all randomness from `seed`; tie-breaks are corpus-determined (what was learnt first)                              | `docs/architecture/determinism.md` → `src/config.ts`, `src/alphabet.ts`                     |
| 2 | Derived thresholds                  | Every cutoff is a formula over D/W/N in `geometry.ts`; `config.ts` holds capacities and budgets only — no tunable thresholds                                | `docs/architecture/thresholds.md` → `src/geometry.ts`                                       |
| 3 | Exact decides, approximate proposes | Vector scores (`resonate`) rank only; identity via content-addressed lookup (`resolve`/`findLeaf`/`canonResolve`); graded ladders are exact tier first      | `docs/architecture/exact-vs-approximate.md` → `src/mind/primitives.ts`, `src/mind/match.ts` |
| 4 | One cost currency                   | Single ladder `MICRO`/`STEP`/`CONCEPT`/`PASS`; `weight = moves + PASS·unaccounted`; compare at `STEP` grade                                                 | `docs/architecture/cost-model.md` → `src/mind/graph-search.ts`, `src/derive/`               |
| 5 | Bounded reads                       | No graph read follows the whole corpus; each is capped at `hubBound = √N` enforced at the store via `LIMIT` reads, existence probes, and `bytesPrefix` caps | `docs/architecture/bounded-reads.md` → `src/store.ts`, `src/mind/scale.ts`                  |
| 6 | Universal inference isonomy         | Every inference logic, now or later, treats all mechanisms alike, reading only what a candidate declares                                                    | `docs/architecture/mechanism-market.md` → `src/mechanisms.ts`, `src/mind/pipeline.ts`       |

Cross-cutting contracts (single-definition, imported everywhere): `closings` in
`src/geometry.ts` is the one boundary rule; `src/mind/derivation.ts` the closure
law, its engine (`closeOver`) and the span algebra; `src/mind/canonical.ts` the
canonical segmentation; `src/mind/holders.ts` the shared content-addressed
ascent; `Precomputed` (`src/mind/pipeline-mechanism.ts`) the per-response memo;
`src/memo.ts` the lifetime memos; `src/meter.ts` the write-only work accounting.
Ownership: `docs/INDEX.md`, `factored-machinery.md`. Tie-breaks are
corpus-determined, not interchangeable (`determinism.md`).

## 3. Where things live

| Concept                              | File(s)                                                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Public surface / assembly            | `src/index.ts`, `src/mind/mind.ts`                                                                                    |
| Config (capacities, budgets, seed)   | `src/config.ts`                                                                                                       |
| Derived thresholds, fold, Hilbert    | `src/geometry.ts`                                                                                                     |
| Content fold's vector, exact kernel  | `src/position.ts`, `src/kernel.ts`                                                                                    |
| Content canonicalizer (injected)     | `src/canon.ts`                                                                                                        |
| Byte keys, hashes and search         | `src/bytes.ts`                                                                                                        |
| Vector primitives, alphabet, seats   | `src/vec.ts`, `src/alphabet.ts`, `src/sema.ts`                                                                        |
| Perceive / resolve / read primitives | `src/mind/primitives.ts`                                                                                              |
| Store domain logic / SQLite adapter  | `src/store.ts`, `src/store-sqlite.ts`, `src/store-wal-worker.ts` (its WAL consolidation thread)                       |
| What a climb walks with              | `src/idset.ts`                                                                                                        |
| Mechanism contract + `Precomputed`   | `src/mind/pipeline-mechanism.ts`                                                                                      |
| Grounding decider (`think`)          | `src/mind/pipeline.ts`; pieces composed in `src/mind/composition.ts`                                                  |
| Grounding mechanisms (one file each) | `src/mind/mechanisms/*.ts`; the ALU's own in `src/alu/src/mechanism.ts`; registered in `src/mechanisms.ts`            |
| Weighted deduction + cost ladder     | `src/mind/graph-search.ts` (engine in `src/derive/`)                                                                  |
| Match/project family                 | `src/mind/match.ts`                                                                                                   |
| Graph climb, window rarity, memos    | `src/mind/traverse.ts`                                                                                                |
| Corpus scale and its caps            | `src/mind/scale.ts`                                                                                                   |
| Scaffolding, frames, held spans      | `src/mind/windows.ts`                                                                                                 |
| Which continuation to follow         | `src/mind/choice.ts`, `src/mind/asked.ts` (what the question's words name)                                            |
| Who may stand for whom               | `src/mind/substitution.ts`                                                                                            |
| A question as an instance of others  | `src/mind/instances.ts`, `src/mind/points.ts`, `src/mind/convergence.ts`                                              |
| Paths of facts between entities      | `src/mind/paths.ts`, `src/mind/steps.ts`, `src/mind/entities.ts`                                                      |
| Runs two byte strings share          | `src/mind/align.ts`                                                                                                   |
| Witnessed evidence (`witness`)       | `src/mind/evidence.ts`                                                                                                |
| Closure law and engine (`closeOver`) | `src/mind/derivation.ts`                                                                                              |
| Post-grounding walk, fusion, voicing | `src/mind/reasoning.ts`, `src/mind/articulation.ts`                                                                   |
| How woven structures align on it     | `src/mind/weave.ts`                                                                                                   |
| The memory read back as data         | `src/mind/corpus.ts` (`searchCorpus`, `sampleCorpus`)                                                                 |
| Canonical windows                    | `src/mind/canonical.ts`                                                                                               |
| Consensus climb + attention          | `src/mind/attention.ts`                                                                                               |
| What answers the question            | `src/mind/licence.ts` (the judgement), `src/mind/held.ts` (what the question holds of a form), `src/mind/told.ts`     |
| The question read whole              | `src/mind/reading.ts`, `src/mind/chains.ts`, `src/mind/followed.ts`, `src/mind/tellings.ts`, `src/mind/relation.ts`   |
| Recognition / junction / resonance   | `src/mind/recognition.ts`, `src/mind/role.ts`, `src/mind/holders.ts`, `src/mind/junction.ts`, `src/mind/resonance.ts` |
| Learning / ingestion                 | `src/mind/learning.ts`                                                                                                |
| Rationale / trace / meter            | `src/mind/rationale.ts`, `src/mind/trace.ts`, `src/meter.ts`                                                          |
| Extension host types                 | `src/extension.ts`                                                                                                    |
| Sublibraries (own READMEs)           | `src/derive/`, `src/alu/`, `src/rabitq-ivf/`                                                                          |

Mind functions are free functions over `MindContext` (`src/mind/types.ts`), not
methods; `mind.ts` is a thin assembly.

## 4. Recipes

### Add a grounding mechanism or extension

Implement `PipelineMechanism` (`floor` → admissible bound or `null`; `run` →
candidates: `bytes`/`accounted`/`moves`, optional
`reads`/`names`/`steps`/`scaffolding`/`complete`/`used`/`piece`/`provenance`).
Register it with `new Mind({ mechanisms: [...defaultMechanisms, yours] })`;
verify the four market constraints. → `docs/architecture/mechanism-market.md`

### Add an ALU operation

One `registry.derive(name, arity, surfaceForms, body)` in
`src/alu/src/kernel-*.ts` composing existing ops. No parser/search/mind edits. →
`src/alu/README.md`

### Add a deduction rule

Rules live in `GraphSearch` (`coverRules`/`formRules`/`outRules`/`fuse`). Place
cost deliberately on the ladder, keep the A* heuristic admissible, extend
`classifyMove`, add a rationale-visible test. Pre-resolve async data in the
pipeline. → `docs/architecture/cost-model.md`

### Add a store backend

Subclass `AbstractStore`; implement `_db*`/`_vec*` as thin wrappers. `LIMIT`
variants must be real `LIMIT ?` queries; existence probes must be point probes.
Nothing derived enters the base; every derived structure rebuilds from it
(`Mind.rebuildDerived`). Run the full suite with your store substituted. →
`docs/architecture/store.md` (+ `docs/architecture/bounded-reads.md` for caps)

## 5. Testing norms

Tests are `node:test` suites in `test/*.test.mjs`, numbered by theme, run
against built `dist/` (`npm test`; one suite:
`node --test test/22-multihop.test.mjs`). New behaviour ⇒ a test in the matching
numbered suite. Many tests pin contracts that look like implementation details
(ladder order, span-shape readings, `MechanismResult.complete`, fold invariance,
recognition idempotence, honest silence). A simplification that fails an
existing test is wrong until the test is proven wrong; read
`docs/failures/tempting-but-wrong.md` before trying one. `src/alu/` and
`src/derive/` test themselves in their own `test/` with zero Sema dependency,
which `npm test` runs too; `rabitq-ivf` is pinned by `test/35-ivf`. `test/137`
refuses an export nothing in `src/` consumes, whoever describes or tests it.

## 6. Instrumentation — the meter and the rationale ARE the dev surface

`src/meter.ts` (what an answer COST) and `inspectRationale` (why it was CHOSEN,
`src/mind/rationale.ts`) are not debug helpers: they are Sema's development
instrumentation, and the only ones. Both are read through the public path —
`new Mind({ profile: true })` → `mind.lastCost` (`sumReports`/`formatReport`),
and the `inspectRationale` callback on `respond`/`respondText`/`respondTurn`.

When a change needs to be seen, measured, or proved, EXTEND THEM: a counter in
`meter.ts` (the one place a counter name exists), a step or note where the
mechanism emits it (`src/mind/trace.ts` holds the move vocabulary). A gap in
instrumentation is a defect IN it: close it there, once. Never add a parallel
channel — no ad-hoc logging or timing probes in `src/` (`performance.now()`
belongs in `meter.ts`), no private counter where a `meter.ts` field belongs, and
no trace channel of your own: a callback threaded through a call chain must FEED
the rationale, the way `GraphSearch`'s `onDerivation` feeds `traceDerivation`.
(`store.ts`'s `danglingReads`/`compactFailures` and the `console.warn`s that
report them stay: session-lifetime HEALTH counters, not per-response work.)

## 7. Dependencies and licensing

PolyForm Noncommercial 1.0.0 with separate commercial licensing (see
`LICENSE.md`, `COMMERCIAL-LICENSE.md`, `TRADEMARKS.md`). The library has **no
runtime dependencies** — pinned by `test/88-dependency-footprint.test.mjs`
(`dist/src` may import only `node:` builtins and relative paths; `package.json`
has no `dependencies`). Examples may use dev dependencies via dynamic import
only where needed (`example/train_base` + `hyparquet` is the reference).
Training corpora: a store retains text verbatim, so upstream licences apply in
full — NonCommercial and ShareAlike corpora cannot enter a trainer; see
`DATASETS.md`.
