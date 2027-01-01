# Closure — One Law for Every Transition

> **Law:** a step is admitted only when it **moves** to structure the derivation
> has not consumed, or **carries** material the asker left unaccounted.

**Why.** Without one law for whether to continue, a derivation could restate
itself, cycle, or extend into facts nobody asked for. Whatever goes on from a
grounded answer asks this law and re-spells none of its conditions.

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
| `through`   | the products it stood on before this one, and those of what a fusion joined         |

No identity field, frontier, producer or count: what the derivation _reached_ is
the layer's, which holds the structure and hands the law its witnesses
(`contains`, `reaches`). The law never probes the store.

## The transition

`admissible(state, continuation, query, W)` returns the witnesses a step pays
in, or `null`. `advance(state, continuation, witnesses)` is the only transition;
no state is built by hand anywhere else (`test/137.7`).

- **A state is born owing** everything its product does not carry, but for what
  the corpus holds everywhere (`born`; `evidence.md`): pricing a span is not
  saying it.
- **A step that carries is admitted, and consumes nothing.** It holds a window
  of what is owed that nothing has explained, there or where the question writes
  it again, and that its predecessor does not say, or every fact repeating a
  held window would be admitted (`The father of …`, back to the asker's entity;
  `test/110`). `What is the capital of France?`, answered `Paris`, owes nothing
  a further fact of Paris could pay, though `Paris` writes none of it
  (`test/154.25b`).
- **A step that moves needs no question material**, and drains from the
  remainder only the window its product carries. A repetition can carry, so
  consuming on that would let a cycle close a derivation (`test/138`); it cannot
  move. A layer declares a move where the question names the step
  (`evidence.md`), where the step tells a part of it nothing told yet, where the
  answer is a context nothing leads to, so what follows is the first the
  question is told, and in a fusion. What a step may pay is the `share` of the
  question asked of its own thing (`licence.md`).
- **From a closed derivation only a move goes on.** Nothing is owed that could
  be carried, so a fact that is merely near extends no answer (`test/134.1`).
- **A premise is no place to end** (`answers`). The market judges what is one
  (`licence.md`); a step leaves it, unless the question still asks past what it
  told (`Continuation.owes`).
- **The law owns no search, so it cannot prevent a cycle;** the layer, which
  holds the structure, does (`test/143`).

## The engine — `closeOver`

`closeOver(state, query, W, layers)` closes a derivation layer by layer. A layer
(`ClosureLayer`) is a named, instrumented offer, and a phase: each runs to its
own end, in order, and is never revisited. A fixed state enters none, and a
layer with nothing to offer a state (`engages`) is not entered. A layer offers
one continuation at a time, and a refusal ends its walk, so its own fallbacks
are tried before it offers. The pipeline's post-grounding stage is this engine
with two layers (`src/mind/reasoning.ts`):

- **The walk** (`walkLayer`) steps forward from an answer that is itself a
  learnt context, or pivots on one the answer holds (`pivotsOf`,
  `saturation.md`), first on what the question names. A named step is taken by
  every part the answer tells side by side, less than two windows apart, and
  what they lead to stands joined as the parts were: the birthplace of
  `Mira Osk and Tomas Vell` is `Bergen and Graz`, a form like any other, which
  leads on where the question names that step too. So is it by every fact asked
  for together, whichever was grounded (`Held.factsAlong`): named of one, the
  same is asked of the others, and one told only another relation worded like it
  takes none (`test/195.5`). What answers another thing asked of the same one is
  no step: `the director and country of X` asks no country of the director
  (`test/192.6`); nor is what the question asks of another thing
  (`test/192.10`). It ends when nothing is left to follow or owed, never at a
  count. It does not re-enter what the grounding spoke for, nor what a mechanism
  withheld (`spokenFor`), and does not start where the question is itself some
  context's answer.
- **The fusion** (`fusionLayer`) makes one composed transition while the
  derivation is open. Each stretch of two quanta or more that the derivation did
  not price, nor its steps say within their `share`, parted by what it did
  unless any question writes it, is grounded by what the question asks besides
  of the thing the answer is told of (`askedBeside`:
  `the date of birth and the place of death of X`, `test/192.6`), of which a
  window is enough, or by the whole market (`groundStretch`), and what that
  leaves by the same rule, so each topic is grounded once. No vote admits a
  topic: a stretch answers when it holds an experience, judged by the question
  it was cut from (`licence.md`), a premise only beside what the rest of its
  stretch grounds (`test/190.26`). Dropped are a topic that stands only on what
  is already accounted for (`test/190.14`), a stretch the memory tells in one
  form with what the answer stands on, which leads to that answer (`test/76`),
  one the question goes on to say (`isSaid`) or the derivation came through
  (`through`; `test/36`, `test/37`), and the words of a stretch that is asked
  again (`test/190.28`). The pieces are joined in the question's order, each
  standing where what it accounts for does (`placeOf`), and one that another
  says in full is not said again. A stretch is given the walk alone: what it
  leaves is the whole question's to ground.

## Where the law stops

- **An answer is not rewritten by its parts.** That `good` and `morning` lead on
  is no ground to say other than the `good morning` taught. Parts are recomposed
  where the question writes them (`test/15`) or names their step (`test/195`).
- **Nothing tells a part from what places it.** `Paris, France` is two things
  side by side, and a step both have is told of both.
- **The chart does not carry accounting per item.** It reads the law off its
  items: identity is the key, continuation is a rule existing, closure is the
  goal test.
- **Closure by the question's own position in the graph is the layer's.** The
  walk's echo guard stops with material still owed, and recall's reverse tiers
  answer with nothing accounted.
- **The extension is not priced into the market.** Only the winner is closed
  (`test/136.2`).

`derivation.ts` imports only `../bytes.js`, so every tier may ask it and it can
reach neither store nor mechanism. It holds the span algebra too
(`unexplainedSpans` and kin), the law's vocabulary.

## Pins

- `test/133`–`135` — the state rendered where it is decided, and the law read
  back against the engine's own steps, whoever produced them.
- `test/136`, `test/137` — its limits, its layer and its single definition.
- `test/138`, `test/139`, `test/142` — carrying is engagement, not explanation;
  a refusal ends the walk.
- `test/149` — the engine: fixed first, layers as phases, engagement.
- `test/195` — a named step is taken by every part of the answer.
