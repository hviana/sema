# Memoization — Shared Evidence, Computed Once

> **Law:** asking never writes, so within one response every structural read is
> pure. A memo may skip a probe. It may never change what inference computes.

**Why.** One question is read by up to eight mechanisms, and the same analysis
(the consensus climb, the weave, a resonance query) must not be paid eight
times. Nor may whoever asked first be billed for everyone.

## `Precomputed` — one response, one container (`mind/pipeline-mechanism.ts`)

`think` creates it before any mechanism runs. It is the only place mechanisms
share an analysis.

**Eager**, populated before any `floor` or `run`:

- `rec`, the recognition;
- `content`, the question as the kernel reads it;
- `k = 2·recallQueryK`.

**Lazy**, cached by promise, so the first caller starts the work and every later
caller awaits it:

- `attention()`, the consensus climb;
- `weave()`;
- `resonance()`, the single top-`k` ANN query;
- `frames()`;
- the forms proposed without a frame: `near()`, `spelled()`, `reworded()`;
- what the judgement reads: `held`, `proposed()`, `licenceOfQuestion(id)` and
  `licence(id)` (`licence.md`);
- `spanShapedOf(anchor)`;
- the window identities `queryWindows`, `queryResolved` and `windowsOf`;
- `reachMemo`.

A mechanism that never asks pays nothing, and two that ask the same question pay
once. A `floor` checks `worthRunning` before it first touches an expensive
analysis (`mechanism-market.md`). Each shared analysis is charged to its own
meter phase through `Precomputed.shared`, never to whichever mechanism touched
it first (`meter.md`).

## Mind memos — `beginResponse` → `endResponse` (`mind/mind.ts`)

`respond` takes fresh maps. `respondTurn` reuses the conversation's; what reads
the store by meaning (recognition, the climb) starts over on a write or another
canon.

| Memo                                              | Key                    | Lifetime                                         |
| ------------------------------------------------- | ---------------------- | ------------------------------------------------ |
| `perceiveMemo`, `recogniseMemo`                   | bytes                  | response or conversation                         |
| `climbMemo`                                       | bytes, `k`, turn start | response or conversation                         |
| `canonMemo`                                       | bytes                  | response, when a `canon` is set                  |
| `_resolvedSubtrees`                               | tree node (`WeakMap`)  | conversation                                     |
| `_edgeChoice` (the pick memo), `_edgeAsked`       | node / question        | response; cleared at the end                     |
| `sharedReachMemo`, `derivedTable` (`traverse.ts`) | node / form            | write, canon (derivations), budget (`caches.md`) |

Elsewhere a memo is a `LifeMemo` (`src/memo.ts`) kept for the object its reading
depends on: the `climbMemo` map in force (halo siblings, who may stand for whom,
the oldest contexts, roles), the question (the bridge, its instances, its
convergence, what it names) or the climb's points (`heldPoints`). Those that
live as long as the store is unwritten are in `caches.md`.

A stretch of the question asked again (`groundStretch`) reads the question's own
recognition and climb, cut to the stretch; its picks and its `Precomputed` are
its own.

`foldTree` takes the `_resolvedSubtrees` fast path only when no visitor is
passed. A walk that emits sites always descends in full, and the cache only
elides store probes.

## The trace boundary

A traced response must emit every step and still give the same answer.

- **Bypassed under trace:** the pick memo (`guidedNext`), `sharedReachMemo`,
  `derivedTable` (but where the reading is `silent`: it reports no step, so none
  goes missing), and what names a step (the question's relation frames, its
  convergence, its named continuations). Each is recomputed, to the same value,
  from the store and the question. So a traced response costs more: never
  measure one.
- **Always consulted:** `perceiveMemo`, `recogniseMemo` and `climbMemo`: their
  absence costs time only (recognition gives the same sites over a warm subtree
  cache, `test/42`), and a trace must touch nothing but the trace.
- **A pick made before the climb's points is provisional:** the pick memo,
  `held` and the licences start over when they arrive, since a co-instance read
  from them may name a step or outrank what witnessing named. Kept, they would
  make a traced and an untraced response disagree.

## Adding a shared analysis

Add one lazy method to `Precomputed`, never a memo map elsewhere, and guard it
behind `worthRunning` in `floor`.

## Pins

- `test/42` — recognition is idempotent under trace: same site count, same
  cached object.
- `test/155.4`, `test/157.8` — traced and untraced responses agree once the
  climb publishes its points.
