# Cover — Compose the Question From What It Contains

`cover` answers by graph search: its axioms are the stored forms the question
holds, and its goal is the lightest derivation that crosses the question's bytes
and follows what those forms lead to (`compose` in `src/mind/composition.ts`,
over `GraphSearch`). It runs first, floored at zero. The decider runs the same
composition again with every piece the market grounded (`mechanism-market.md`).

## Matcher — which forms the question holds

**Recognition** (`recognise`) names every span that is a stored form leading
somewhere (`leadsSomewhere`), wherever the fold cuts the question. It sweeps
every span up to `W⁴ + 2·FOLD_ARITY` bytes from every offset (`sweepReach`),
exactly and then under the response's equivalence; a longer form is found at the
question's two ends, or by the contexts its rarest windows climb to. A span that
writes a form only under the equivalence is refused where the corpus gives that
spelling another use (`writesForm`, `role.ts`): `father` is no film `Father`.
Once byte atoms are hubs (`atomIsHub`), a site must also span one window, unless
it is the whole question.

**Points held otherwise than byte for byte** (`heldPoints`): the climb proposes
a form and the question's bytes decide, two windows of them at least. So the
cover reads them only once the climb has run, and declares when they would
change it (`readsPoints`). Either the question holds the form's canonical
spelling (`Man At Bath` for `Man at Bath`), or it writes the form with one span
left out (`leftOut`), `Frances Carpenter` for `Frances Aretta Carpenter`:

- the opening and the close stand one after the other, each at least a window. A
  shorter close, or none where the question ends, is enough when at most a
  window is missing;
- together they say most of the form (`explainsMost`);
- nothing else claims the place: no form, proposed or reached by the rarest
  window of those ends, opens and closes alike around something else and leads
  elsewhere (`discriminates`), no proposed one is short of the same bytes or
  writes them whole, and no site covers the span.

## Gates

- **The question held whole is the cover.** No reading of its pieces can weigh
  less, so none is read (`coverSites`).
- **A piece that answers other questions is no site** (`answersOtherQuestions`,
  `evidence.md`), nor is anything inside it (`unaskedFragments`).
- **A form that leads on needs the licence** (`licence.md`). One that does not
  may still borrow a halo sibling's edge.

What the answer's forms explain of the question is settled by the one judgement,
as for every candidate.

## Projection

- An edge costs `STEP`. The first hop takes the continuation the evidence
  prefers (`chooseNext`), and a later one only what the question names
  (`chainNext`).
- A form with no edge may take a halo sibling's, at `CONCEPT`.
- An answer and what stands beside it fuse toward a form learnt whole, and two
  answers take the connector learnt between them.

Halo siblings and connectors need async reads: `offerConcepts` and
`offerConnectors` offer the keys, the search asks for those it reaches, and
`compose` grants them and covers again until nothing is asked (`cost-model.md`).

## What the answer voices

`voicedParts` selects it from the spans the derivation chose:

- **What the question already says is no answer.** A substitution it holds
  elsewhere (a prior turn's reply) is trimmed and accounts for nothing; the
  other spans stay.
- **A step is not voiced.** A fact that voices another composed fact's subject
  only leads to it. The two facts of a comparison both stay.
- **Nothing is said twice.**
- **The ask is not voiced.** Shorter than a window, what the question writes
  between or beside answers is glue (`2+2.` → `4.`). A window or more nobody
  recognised parts them: the run that explains most answers, and the rest is
  owed, for the fusion to ask (`closure.md`), unless a piece is among them.

The candidate declares the forms it read (`reads`), the facts it composed
(`used`) and the runs of the question it carries unexplained (`scaffolding`).

## Pins

- `test/04` — edges, gaps and compositions; `test/45` — a restated span is
  trimmed, a fact is said once.
- `test/58`, `test/78` — sites under a window, and interior forms, once atoms
  are hubs; `test/71` — sites under the equivalence, and what a role refuses.
- `test/188` — a form with a span left out.
- `test/37` — two answers are told without what nobody recognised between them.
- `test/151` — connectors and halo siblings only where the search gets.
- `test/154` — an unasked fragment voices nothing (`154.6`), and an argument
  held under the equivalence binds, from any climb point (`154.8`, `154.12`).
