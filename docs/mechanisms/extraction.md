# Extraction — Read a Span Between Located Frames

Extraction transfers a learnt skill of the form "the answer is a span of the
context" to a question it has never seen. A **skill exemplar** is a stored fact
whose answer appears inside its own context. Extraction lays the exemplar on the
question and reads what stands where the answer stood
(`src/mind/mechanisms/extraction.ts`).

## Matcher — span-shaped exemplars

The candidates are the climb's ranked anchors, then the forms the response
proposes (`pre.proposed`: where every form shares the frame the climb elects
none, and any of them shows the skill), the first `pre.k` in that order. The
first to yield a usable read wins.

An anchor is an exemplar when its answer embeds in its context in order, the
open reading `isSpanShaped` (`Precomputed.spanShapedOf`, `match-project.md`). It
applies when `answerRunsInContext` also cuts the answer into the longest pieces
the context holds, each of a window at least: `Rex`'s single span, or a list's
several.

## Projection — place the borders, read between them

Each piece stands between two borders, the bytes of the context just before and
just after it, `W` at most.

- **The exemplar is aligned whole** (`orderedRuns`), and a border falls where
  the alignment puts it: a frame is a place in a structure, not the first copy
  of a few bytes.
- **A border no run holds** is looked for by its role (`locate`: a span of the
  question that plays the frame's part), unless the question writes its bytes
  out of the exemplar's order. The border is then that span's end, never the
  frame's length.
- **An answer that closes its context** is read to the question's end.
- **A piece missing its opening or the last one's close** is not read. Between
  two pieces, a border not found is placed at the exemplar piece's length.

The pieces read are joined in order. Under a window in all, they are chance.

## Gate and accounting

- **No border located, no extraction.** The open reading accepts exemplars whose
  relation to the question is accidental; a located border is what ties the read
  to it.
- **What the exemplar and the question write alike is explained**, whole, and so
  are the borders located.
- **The span read is explained only between two located borders,** the
  question's start being one for an answer that opens its context. A read to the
  question's end is a guess about where it stops, and stays priced at `PASS` per
  byte.

## Cost

`CONCEPT + STEP · located + CONCEPT · equivalences`: `located` counts the
borders and the spans read between two of them, `equivalences` the borders
placed by role rather than by their bytes. The floor is `CONCEPT + STEP`, and
the climb is touched only when that can still win (`mechanism-market.md`).
Provenance: `extract`.

## Pins

- `test/00` — a skill read across unseen values and relations, and into a hop.
- `test/24` — a skill of several pieces.
- `test/68` — an answer under a window is bound, not read (1); gibberish reads
  nothing (3); a border placed by role (4); a skill every form shows (5); the
  whole frame explained (6); each gate, and a read to the question's end (7).
- `test/29` C1 — a read to the question's end is not explained.
