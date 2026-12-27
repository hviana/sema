# Closure — One Law for Every Transition

> **Law:** a step is admitted only when it **moves** to structure the derivation
> has not consumed, or **carries** material the asker left unaccounted.

**Why.** Every tier that decides whether to continue (the chart's frontier, the
market, the walk, fusion, the mechanisms' gates) asks this one law and re-spells
none of its conditions. Without it a derivation could restate itself, cycle, or
extend into facts nobody asked for.

## The unit — `DerivationState` (`src/mind/derivation.ts`)

| Field       | Meaning                                                                             |
| ----------- | ----------------------------------------------------------------------------------- |
| `product`   | the answer bytes, what the derivation stands on; its identity is `resolve(product)` |
| `accounted` | the asker's spans its steps explain, a cost quantity                                |
| `remainder` | what the asker still owes, per span, at the `W` floor; empty means **closed**       |
| `cost`      | its position on the ladder                                                          |
| `fixed`     | a declared fixpoint: the producer built the answer, so no transition is offered     |
| `premise`   | the question starts here and asks past it: a derivation may not end on it           |
| `used`      | the anchors the product speaks for; an empty set declares that it voices nothing    |
| `through`   | the products it stood on before this one, in order                                  |

No identity field, frontier, producer or count: what the derivation _reached_
and _spent_ is the layer's, which holds the structure and hands the law its
witnesses (`contains`, `moves`). The law never probes the store.

## The transition

`admissible(state, continuation, query, W)` returns the witnesses a step pays
in, or `null`. `advance(state, continuation, witnesses)` is the only transition.
No state is built by hand anywhere else (`test/137.7`).

- **A state is born owing** everything its product does not carry.
- **`carries` admits by engagement and consumes nothing.** The owed window it
  holds is one its predecessor's product does not, or every fact repeating a
  held window is admitted (`The father of …` back to the asker's entity;
  `test/134`, `test/135`). Only a declared move consumes, and only the material
  its window proves. Both shortcuts fail: draining whole spans (`test/110`) and
  trusting the window alone (`test/138`).
- **From a closed derivation only a move goes on.** Nothing is owed that could
  be carried, so a fact that is merely near extends no answer (`test/134.1`). A
  layer says that a step moves whenever it does, and may ask the law which of
  several to offer; what that drains is the law's.
- **A step the question did not name pays from what nothing has explained.**
  Naming is the evidence law (`evidence.md`). `What is the capital of France?`,
  answered `Paris`, owes nothing a further fact of Paris could pay, though
  `Paris` writes none of it (`test/154.25b`).
- **A premise is no place to end** (`answers`): whether it is one is the
  market's judgement, which reads the corpus (`licence.md`); any step leaves it.
- **The law owns no search, so it cannot prevent a cycle;** the layer, which
  holds the structure, does. A fusion the law refuses is not taken, with no
  hand-built fallback.

## The engine — `closeOver`

`closeOver(state, query, W, layers)` closes a derivation layer by layer. A layer
(`ClosureLayer`) is a named, instrumented offer, and a phase: each runs to its
own end, in order, and is never revisited.

- **"Not fixed" is checked first.** A fixed state enters no layer.
- **Engagement is the layer's.** A layer with nothing to offer a state
  (`engages`) is not entered, and pays no offer and no meter phase.
- **The pipeline's post-grounding stage is this engine,** with two layers. The
  walk (`walkLayer`) absorbs forward or pivots. The fusion (`fusionLayer`) makes
  one composed transition while the derivation is open: **residual pursuit**.
  Each stretch the derivation priced nothing of is grounded by the whole market
  (`groundStretch`), and what that leaves by the same rule, in one list: each
  topic is grounded once and joined to the one before it, and what a piece only
  carries through of a stretch asked again is not voiced with it
  (`test/190.28`). A premise is voiced only beside what the rest of its stretch
  grounds (`test/190.26`). No vote admits a topic: a stretch answers when it
  holds an experience (`licence.md`), judged by the question it was cut from
  (`Precomputed.within`), and nothing the derivation came through (`through`) or
  the question already says, verbatim or in its order (`isSaid`), is said again
  (`test/36`, `test/37`, `test/153`). One that stands only on what the answer
  already accounts for is no further topic (`test/190.14`). An answer stands
  where what it accounts for does, but for what the question writes of the other
  forms it is about (`placeOf`, `test/24`).

## What the law decides, and what it does not

- **The offer of a hop is a consequence.** The chart offers the corpus's
  continuations under the read cap, each a move priced `STEP`, and the search
  decides (`test/112`). Past the first hop only the continuation the question
  names is offered (`chainNext`, `test/154.25`); naming none, the chain ends,
  however few there are.
- **The depth of a join is a consequence.** A join consumes the shortest tail
  prefix that names a learnt key leading somewhere, and chains until the tail is
  consumed (`test/108`). It is priced only for the facts the lightest derivation
  stands on, never for everything the exploration reached (`test/150`).
- **A gap's reach is not a consequence everywhere.** In alignment it is: the
  walk goes outward with no cap. Recognition's sweep reaches `W⁴ + 2r` bytes
  from every start, because unbounded reach would need a whole-stream index the
  store does not have; a longer thing inside the bytes is found by structure
  (`thingsIn`).

Three limits were proved and deliberately left out:

1. **The chart cannot evaluate accounting.** Carrying it per item does not pay,
   so the chart reads the law off its items: identity is the key, continuation
   is a rule existing, closure is the goal test.
2. **Closure by the query's position in the graph is the layer's, not the
   unit's.** The echo guards stop with the remainder non-empty, and recall's
   reverse tiers close with nothing accounted.
3. **The extension is not priced into the market.** Only the winner is closed
   (`test/136.2`). Closing the second or third distinct candidate instead
   answered 3–4 of 170 2Wiki derivation questions the winner missed, and far
   fewer overall.

## Layering

`derivation.ts` imports only `../bytes.js`, below `graph-search.ts`, `match.ts`,
`rationale.ts` and `pipeline.ts`, and holds the span algebra (`unexplainedSpans`
and kin), the law's vocabulary.

## Pins

- `test/133`–`137` — the law's home, its readings, refusal and limits.
- `test/138`, `test/139` — a cycle cannot close a derivation, and a carried move
  can; carrying is engagement, not explanation.
- `test/142`, `test/143` — the offer's contract, and the cycles.
- `test/149` — the engine: "not fixed" first, layers as phases, engagement, and
  no layer sequenced by hand.
- `test/150`, `test/151` — the join prices only what the derivation stands on,
  and a hub's degree costs nothing.
