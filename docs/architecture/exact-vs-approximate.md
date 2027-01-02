# Exact vs Approximate — Scores Propose, Bytes Dispose

> **Principle:** vector scores rank candidates and gate breadth. They never
> decide identity. Identity is content-addressed lookup: `resolve`, `findLeaf`,
> `findBranch`, `canonResolve`.

**Why.** Every score is a RaBitQ estimate: 1-bit stored codes against an 8-bit
query, never re-ranked by the index (`geometry.ts`). A decision taken on a score
inherits the estimator's error, and an identity minted from one corrupts every
count built on it; a content address cannot be near-but-wrong. So vectors (gists
and halos) say where to look, and bytes say what is there. The index holds the
forms learnt whole and no piece the cut left: one there would take a form's
place among the nearest, and draw the clusters a search probes. The one read of
the whole question (`Precomputed.resonance`) puts the forms it proposes in the
order of the exact kernel on their bytes (`src/kernel.ts`); only a form too long
to be read keeps its estimate. The climb lets the proposal speak that a region
and it explain most of one another, and elects it where its conclusion holds
more of the region than any other's does (`electByMargin`, `attention.ts`).
Recall answers by a stored form only where the question asks it (`Held.asks`,
`licence.md`).

Two different contents never share an id (`store.md`). Thresholds gate breadth,
not truth.

**A vector is for asking the index.** Between two spans whose bytes are at hand
the kernel decides: it is what the cosine estimates, without the estimate's
noise, and costs less than folding a gist. Only `express` reads gists to decide,
since the caller hands it a vector and nothing else; a vector does not tell a
damaged byte from a replaced window, so it voices a form only where less than a
window of it is missing.

## Identity, equivalence, and the licence of a transfer

Three relations, never standing in for one another:

- **Identity**: the same content, by content address. A form the question writes
  but for damage is the question (`Held.is`, `licence.md`): `sea-level` is
  `sea level`; `melting point` is not a stored `boiling point`. An exchange
  asked with one span of its last turn changed is proposed by its opening
  (`spelledWholes`; `test/13` F). One the memory words otherwise is the form its
  instances are to theirs: with the question's own parts in the other wording of
  an instance's fact, a stored form is reached by content address, `AGREEMENT`
  instances show it and none is told another fact that way (`rewordedWholes`;
  `test/192`). The nearest forms and those above the nodes of the question's own
  tree propose them: what instances write alike folds alike (`instancesAbove`).
- **Company**: halo similarity on the windows touching the mismatch
  (`partingHalo`), or on the parts themselves from one window up. It proposes;
  alone it is a hypothesis (grade 1), never testimony.
- **Contextual equivalence** (`licensedSubstitution`): **shown** by a minimal
  pair (a frame holding one span whose twin with the other, found by content
  address, leads to the same continuation; **refuted** if elsewhere, both read
  whole) or by convergence (contexts each holding one span, the asked one where
  the stored one stands, lead to the same continuation: `Did X pass away in E?`
  and `X end`); else **unread**.

`substitutionGrade`: 0 refuted, or company below the bar; 1 unread, with company
at `conceptThreshold` (counted); 2 shown, with company past `significanceBar`.
Grade 1 transfers where nothing refutes, yielding to 2. Every substitution reads
it, each side at its strongest grade (`licensedVariants`). A use names a step
only where it is shown (`useShown`; `evidence.md`); a swapped span answers only
where the corpus shows the swap (`licensedReading`). A canonical site swaps
spelling, refused where its role and the member's meet below `significanceBar`
on a side both read, unless the corpus writes the class only as the member
(`role.ts`, `writesForm`). Bars: `thresholds.md`.

## Graded ladders — exact first, never reordered

Six ladders run exact first and the approximate last; an earlier tier is
preferred and never overridden. A new matcher is a tier of the shared family
(`match-project.md`), gated in `geometry.ts`, never by a private `score >= k`.

- `resolve` (`mind/primitives.ts`): the form learnt whole → its canonical class
  (`canonResolve`, hash-then-verify).
- `locate` (`mind/match.ts`): exact bytes → halo role (`substitutionGrade`).
- `alignGraded` (`mind/match.ts`): literal `W`-gram runs → halo siblings the
  context writes, only where the runs leave the question uncovered.
- junction `bridge` (`mind/resonance.ts`): containers by DAG ascent →
  continuation edges → halo-synonym containers → resonance.
- `crossRegionVotes` (`mind/attention.ts`): exact joint containers → one synonym
  → two synonyms → `structuralResonance` (an imagined whole, only of sides that
  climbed to no context in common: hardest gate, no byte containment).
- `chooseNext` (`mind/choice.ts`): a continuation the question names
  (`evidence.md`) → of what the form itself was told, distributional support
  (`toldCount`, then halo mass) → first learnt.

## Asymmetries in attention

Two readings in `attention.ts` keep this, and they must not be flattened:

- Only the **exact** tier may explain other votes away.
- Only **container-backed** evidence may consume its endpoints: what
  `structuralResonance` proposes votes beside them.

## Pins

- `test/16`, `test/51` — the bridge's tiers, the cross-region ladder and the
  contrastive election.
- `test/56` — a form is reached through typographic glue, and never a neighbour.
- `test/42` — recognition is idempotent: identity is byte-determined.
- `test/47`, `test/49`, `test/51`, `test/53`, `test/154` — the licence: refuted
  pairs refuse, shown pairs transfer, company stands alone only at
  `conceptThreshold`, identity within one window, a use named only when shown, a
  pair read past its bound refutes nothing (`test/154.19`).
