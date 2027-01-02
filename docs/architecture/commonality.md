# Commonality — What Is Shared, Relative to Whom

> **Principle:** every judgement of relevance cuts a population into what it
> shares (frame, scaffolding) and what varies (filler, the discriminating part).
> The cut is always read over a named population. Sema uses three populations,
> with three measures, and never substitutes one for another.

Commonality and discrimination are the two sides of one cut, and the cut has no
absolute answer. `the importance of` is frame among the essay prompts aligned to
a question and filler across the corpus. One population's cut read with
another's measure answers another question: a window many contexts lead to may
be one form's alone.

## The three populations

**Corpus contexts: how widely a node is used.**

- Measure: `reachOf(id, N)`, the learnt contexts its climb reaches, memoized in
  `sharedReachMemo`; `contextsOf` where only how many is asked, drawn where they
  are many (`saturation.md`).
- Cut: `dominates(reach, N)`. A majority is scaffolding, and a minority
  discriminates. The climb reads the graded form of the same cut, `ln(N/c)`, of
  a form or of each window of a span.
- Past the climb's bound the count is not known, and the node says nothing in
  particular (`saturation.md`): a stretch whose every window is stored and such
  tells nothing (`framing`), unless one form alone holds it (`isShared`). A span
  is looked up by the window that reaches fewest contexts, the first of equals
  (`rarestWindow`): each next is climbed only until it is held by no fewer.
- Read by the consensus climb, `confluence`'s gate and the licence (`Held`),
  where a byte weighs the mean rarity of the windows it stands in, the question
  counted as one context more: what many experiences write of a form does not
  make the question say it.

**The cohort: the structures aligned to this question.**

- Measure: `depth[i]`, the distinct structures (the weave's, or instances)
  covering byte `i`, never weight.
- Cut (`cohortFrame`): `depth[i] > AGREEMENT ∧ dominates(depth[i], aligned)`; a
  pair (`AGREEMENT = 2`) is ambiguous when insertions are possible.
- Read by the weave, over what the climb proposes beside its runs (a span is
  frame when most of its bytes are), by the two-thing reading's slot
  (`confluence.md`), and by the licence: what most of the forms proposed say of
  one is not what is asked of it (`licence.md`).
- `reference` cuts its precedents by answer (`readParts`): a part is of the
  answer that `dominates` among those saying it, and of none where they differ.

**Forms: which learnt wholes hold a window.**

- Measure: `formsOf`, the forms learnt whole above the window, each once however
  often it writes it and wherever its cuts fell. What is longer than a window
  stands under a form only where a fold reused it, so its rarest window proposes
  who holds it and the bytes decide (`formsWriting`).
- Cut (`scaffolds`; `isHubAt` one window, `hubWindows` all of them): more than
  `readAllowance = max(√N, W²)` forms is scaffolding: on a store of a few facts
  `√N` alone would call every window so. A window the store never saw is none.
  Each is a count of forms, so only what decides is asked (`test/119`).
- Read as spans two ways: the _core_, the bytes only scaffolding windows stand
  on (`scaffoldSpans`), and the _extent_, every byte one reaches
  (`scaffoldExtents`).

**Scaffolding is nobody's evidence and nobody's debt.** No fact is told by what
so many hold. So nothing in the extent is owed, and a step cannot pay the
question by restating `is`; and what a candidate accounts for inside the core is
not accounted (`evidence.md`). Where several forms vote on what a part tells,
the vote itself says whether it varies (`readParts`), and how common it is is
not asked.

Two limits bound every cut. Below lies chance: one pair, or a resemblance under
`3/√D`, cannot be told from accident. Above lies ubiquity: what everyone holds
discriminates nothing and abstracts nothing.

## Pins

- `test/17`, `test/29` B3, `test/160` (160.8) — the cohort's cut: without it a
  frame neighbour answers.
- `test/73` — a question made only of scaffolding is abstained from; a shared
  opening is scaffolding, though one chunk holds it.
- `test/155` (155.12), `test/160` (160.4, 160.5) — the floor of the forms cut on
  small stores.
