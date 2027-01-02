# Determinism — Same Seed, Same Deposits, Same Question, Same Bytes

> **Principle:** the same `seed`, the same deposit order and the same query give
> a byte-identical answer. Every path that can reach output is a function of
> `(seed, store contents, query bytes)`.

**Why.** An answer meant to be audited, contested or certified must replay.
Reproducibility is a property of the architecture, not a flag.

## Forbidden on a behavioural path

- `Math.random` and any clock. The one clock read in `src/` is the meter's,
  which only reports.
- Iteration over an unordered collection whose order can reach output.

If a test becomes flaky, the contract was broken, not the test. `example/` is
outside the library contract.

## All randomness flows from `seed`

`MindConfig.seed` (`config.ts`) is the only entropy root, and a trained store
keeps the seed it was folded under: a mind given none adopts the store's
(`test/97`).

- the **alphabet** (`alphabet.ts`), and the maps the fold reads its atoms
  through, are drawn from `rng(seed ^ seedMask)`;
- the **keyring of seats** (`makeKeyring`) is drawn from the seed in `Mind`;
- the **vector indexes** (`rabitq-ivf`) are seeded by a constant of the store,
  and what they hold follows the order of insertion;
- **company signatures** are seeded by the partner's bytes (`companySignature`),
  not by the seed, the cut or observation order. That is why halo comparisons
  survive a change of seed while gist comparisons do not (`halo-sketch.md`).

## Ties are broken by the corpus

Every choice bottoms out in a fixed order, and the fallback is **first learnt**:
the place of a form's first edge (`learntAt`), and a bare experience, which has
none, after them all. Not its node id, as old as the first deposit whose fold
left those bytes as a piece. Never the last, because that would make an answer
depend on recency instead of evidence. The order of teaching is part of what was
taught, and a correction prevails only by evidence.

- **`chooseNext` / `guidedFirst`** (`choice.ts`) try three things in turn: a
  continuation the question names (`evidence.md`); then, of what the form itself
  was told, distributional support, `toldCount` and halo mass; then first
  learnt.
- **`chooseAmong`** takes what the candidate and the question explain of one
  another (`mutual`), over at most `hubCap`, and resolves ties by stable scan.
- **The junction bridge** takes the container the question explains best, then
  the shortest interior, then the first learnt.
- **A vector index** ranks by distance, then by the lowest id.

When you add a choice among equals, name its tie-break explicitly and make it
corpus-determined.

## Memoization and tracing must not change the answer

Memos are sound because asking never writes. Which ones a trace bypasses, and
why the pick memo is cleared when the climb publishes its points, is
`memoization.md`'s trace boundary.

## Pins

- `test/20`, `test/03`, `test/04`, `test/08` — the same seed and the same
  training give the same answers and row-for-row the same store.
- `test/42`, `test/75` (F1b), `test/155.4` — a trace changes neither what is
  recognised nor what is answered; `test/55` — nor does the meter.
- `test/30` — equal evidence goes to the first learnt, corroboration outranks
  the order of learning, and what a form was told outranks what it inherits,
  whatever the order of the deposits.
- `test/196` — what was learnt first is the same wherever the fold cut it.
