# Fold Contract — One Tree for the Same Bytes

> **Law:** perception is a pure function of the bytes. A deposit
> (`perceiveDeposit`) and a question (`perceive`) fold the same bytes into the
> same tree, and the read side names that tree with the node the write side
> interned. Nothing absent from the bytes may shape the tree: turn boundaries,
> offsets and index-aligned grids are excluded.

Every modality is a stream of bytes: a grid is read along a Hilbert curve
(`hilbertBytes`) and folded like any other.

Identity is content (`store.md`), so a question finds what memory holds only if
it is cut exactly as the deposit was. Where the two sides disagree, a cumulative
context does not resolve to what it was trained as, and must be aligned byte
against byte instead. Conversation state (`ConversationState`, `answeredSpans`,
`currentTurnStart`) is API metadata: the fold takes the bytes and nothing else.

## The boundary rule — `closings`

`closings` is the one rule, for bytes and for the groups above them alike;
`contentBoundaries` projects it over the bytes.

- **Rank.** A place ranks by the two bytes that close it (`placeRanks`). Only
  the order of ranks is read, so there is no rate to set.
- **The highest closes.** Of any `FOLD_ARITY` places in a row, the longest gram
  a vector reads, the highest is a cut (_winnowing_): no node is longer, none is
  closed by a count, and one holds 4.5 items on average.
- **Places that tie close alike,** so what recurs is cut where it recurs. Only
  in a run of one repeated item, where nothing else could, does distance tell.
- **Grouping.** `contentTree` applies the same rule row after row, never by
  count, and there a place ranks by all the bytes of the item it closes
  (`SpanHashes`). The two that end it would not do: the highest survive, so the
  cuts left come to end alike, items that differ tie, and a row that ties is
  closed by distance.

**Why content, not position.** A change moves only the cut it falls inside.
After shifts of 1–7 bytes 99.8% of the cuts survive in prose, all in random and
in periodic bytes, against 14.3% for a fixed grid. Grouping by index (a stride,
a tile, a fixed-arity row) makes the same run a different subtree at a different
offset.

**What the rule chooses is how far a change reaches,** a node's length each way
and what a rank reads, in every row; a byte changed in 20,000 costs a node or
two of each, and appending moves no cut (`test/194`). A length counted from the
previous cut, least or most, a rank with a longer memory, or a stride inside a
segment would carry the phase of what stands before. Nor does anything the
memory says of a form read where the cut fell: a form is one learnt whole
(`learntWhole`), and a piece the cut left inherits no edge and, past one window,
is read by its windows first, like any other stretch. Nor does the reading of a
question: recognition and the climb's regions sweep its bytes, and what is
stored draws their borders (`test/194`); its own tree only says where to look
for what folds like it (`instancesAbove`). A second copy of the rule lets the
write side and the read side drift without a type error.

## The vector is a function of the bytes too

A gist does not depend on how its bytes were grouped (`src/position.ts`):

```
g = Σᵢ R(i) · Σₘ Pₘ · Cₘ(the m−1 bytes before i) · v(bᵢ) / Nₘ(i)
```

- **Position and content follow one scale law.** The wavelengths of `R` are
  log-uniform over `W … W⁵`, the gram lengths `m` are `W/2, W, 2W`. This `W` is
  the fold's own, fixed: a mind configured with another window
  (`geometry.maxGroup`) builds the same trees and the same vectors, and indexes
  other windows.
- **A context is its bytes and how far back each stands.** Each byte permutes
  the coordinates by a map of its own at each distance, so the order of a
  context is in the maps, not in whether two of them commute. Two contexts read
  as one only by chance, about one pair in 43 thousand at a scale for
  `D = 1024`; the kernel compares the bytes and has none.
- **A byte alone is a content like any other.** Atoms are written in the fold's
  own coordinates: the fold of one byte is its atom, with no case apart.
- **A repeat counts for what it adds.** `Nₘ(i)` counts the gram's occurrences
  within the mean wavelength, so a template or a filler run does not make two
  spans alike, and `‖g‖²` is the amount of new content, not the length.
- **Composed, never read again.** A node keeps its core, its length and about
  190 bytes of either border; a parent turns its children to their places and
  touches only the units near a joint. Any tree over the same bytes gives the
  same vector (`test/191`).
- **The exact measure is `src/kernel.ts`:** the inner product these vectors
  estimate, computed on the bytes.

What it cannot do: tell a swapped word from damage (only the store's evidence
can), or beat `1/√D` of noise. Streams that share their grams stand close
whatever they say: smooth numeric runs (`ramp`, `test/63`) read up to 0.51
unrelated against 0.78 and more for kin, and a corpus of alike texts packs its
gists so that a raw index keeps 74% of the true ten nearest (`test/65`). The
bytes order what the index returns.

## One shape, two readings

`contentTree` is written once, over what a segment and a parent are made of:

- **The vector fold (`perceive`)** makes gists.
- **The identity fold (`contentIdentity`)** names the node a stream folds to by
  asking the store bottom-up as it folds.

The shape reads the bytes alone, so the two cannot disagree about the tree, and
`exactNode`, the identity fold, builds no `D`-dimensional gist to resolve a
span.

## The read side names as the write side names

The store's `intern` names a branch by its children first. When the children
name nothing, it reuses the flat node over the same bytes ("same bytes, same
node"). Deposits intern flat nodes, so a later deposit's branch is often stored
as an earlier deposit's window: `ver` + `!` is stored as the window `ver!`.
`branchNaming` (`mind/primitives.ts`) applies the same order on the read side,
in `exactNode` and `foldTree`, and an unnamed child does not settle the
question: by the children alone, a dialogue turn asked verbatim could resolve to
nothing.

A node is not a form. `exactNode` names whatever the store holds, pieces
included, and a piece is there or not as the cut fell; `resolve` names only what
a deposit learnt whole, else the member of the canonical class that was. That
class is an optional capability (`store.md`), and its candidates are
hash-then-verified.

## Canonical windows — finding a span whatever the fold did

Besides its tree, every deposit interns flat nodes:

- its whole stream;
- each window of `W−1` and `W` bytes, held by the smallest node that spells it
  (`canonicalWindows`, `indexSubSpans`).

Recognition's sweep probes every span within `W⁴ + 2·FOLD_ARITY` of every start
as a flat branch (`flatId`). This write/read pair finds a form embedded at an
offset where the question's own cuts do not line up with it (`canonical.ts`).

## Incremental folds

`contentFoldIncremental` reuses already-folded segments of a byte-identical
prefix. The result is the cold fold's tree, so the reuse changes cost only.
`perceiveDeposit` keys the reuse on the prefix bytes, and a conversation
advances only by appending.

`prev` must be a fold of a byte-identical prefix. Reuse is keyed on offsets, and
offsets cannot witness that the bytes agree: a mismatched `prev` gives a wrong
tree on 336 of 400 random streams. A caller that cannot prove its prefix must
pass no `prev`.

## Pins

- `test/59` — shift invariance: content-defined cuts survive shifts in random
  binary and in prose.
- `test/63` — the geometry law by law: what the vector is, what it does not
  depend on, what can be read from it and what cannot; how cuts re-align after
  an insertion, and the scale of a segment.
- `test/75` — the incremental fold is the plain fold, cold and warm; a
  conversation and a deposit fold alike.
- `test/148` — the identity fold names exactly what the vector fold names, and
  groups as it does over long low-entropy streams whose places tie.
- `test/152` — a deposit stored through an earlier deposit's flat window
  resolves to its own context, and is answered on the exact path.
- `test/191` — any grouping of the same bytes gives the same vector, and the
  cosine estimates the kernel.
- `test/194`, `test/196` — where a cut falls is its neighbourhood's, and nothing
  the memory says hangs on it.
