# Confluence — Where Independent Conditions Meet

Some questions state several conditions, and their answer lives in no single
fact, only where the conditions intersect. Each condition reaches its own stored
contexts, and the thing that satisfies all of them sits at their meeting point
(`src/mind/mechanisms/confluence.ts`, `confluenceJoin`).

There are two ways to the meet. Where instances of the question show how its two
things lead to one answer, the meet is theirs. Where none do, the conditions'
evidence is intersected.

## Conditions the question states

**A stream is an anchor bound to a part of the question.** Of the climb's best
`k` anchors (`pre.attention()`), each binds the windows it shares with the
question by identity (`windowsOf`), prior replies left out, scaffolding (a
window `reachOf` finds in most contexts, `commonality.md`) never binding. It is
a condition only if they run at least `2W` somewhere: a long document holds a
few of any question's windows by accident. Another instance of the question is
no stream (`Held.isAnother`, `evidence.md`), nor one the question says another
thing in (`Held.ofAnother`, `test/192.26`): they constrain nothing it asks.

**It says what its anchor establishes.** `Porcelain is translucent` holds its
entity itself; `Richard Fox mother` leads to
`The mother of Richard Fox is Mary Dudley.`, and only there is `Mary Dudley`. So
a stream's evidence is the anchor and each continuation that still speaks of
what the anchor bound, a run of at least `2W` of it. A hub's continuations, cut
at the bound, add nothing.

**The meet.** Two streams are independent when what they bind is disjoint. The
windows both hold and the question does not propose a run; the bytes decide it:
a meet is a run one text of each side holds whole (`heldRuns`), `2W` at least.
The rarest wins, then the longest.

**The seat is a thing.** Where the question names a thing learnt whole
(`heldEntity`, `evidence.md`), what it asks for is one too: the meet is the
thing the run holds (`thingIn`), and a run holding none is the frame two facts
of one relation share (`The date of birth of`), no answer. Where the question
names none (`Which material is translucent and featherlight?`), the run answers,
or the thing it is cut from where the question spelled part of that thing, or
the one thing a window of it lies in (`entitiesIn`).

## Two things whose instances show the meet

`Who is the shared grandfather of A and B?`, answered `The answer is G.`, is
read off its instances as a one-thing question is (`evidence.md`), by
`convergenceOf` (`src/mind/convergence.ts`):

- **The slot is parted** at the longest run its cohort shares with the question
  (`and`, `cohortFrame`), each side a thing learnt whole.
- **Each thing takes a path** to a fact holding the instance's answer
  (`· father → · father` from A, `· mother → · father` from B), the shortest the
  cohort does not refute: an instance refutes a path that takes its own thing to
  facts none of which holds its answer.
- **The answer** is what the instance's continuation says beyond the frame all
  of them share. One that is itself a fact
  (`The father of Konrad Fenwick is Ignatius Fenwick.`) says more than one
  thing: where the two do not both reach the whole, each piece both reach is a
  reading.
- **`AGREEMENT` instances** must spell the same pair of paths, with the same
  bytes around the answer in each last fact.

Each path is then replayed from the question's own thing (`convergenceMeets`),
and the two answers read are compared byte for byte: two grandfathers sharing a
first name do not meet. The entity met at must hold what every instance's holds,
as a path's entities must.

An empty meet refutes nothing: the two may meet by a route no instance showed,
or past the read bound. The streams and the other mechanisms answer as they
would without it (`failures/tempting-but-wrong.md`, trap 14).

## Cost

`3·STEP`: two conditions and the meet; for a convergence, a `STEP` per step of
each path, plus the meet. The floor is `3·STEP`, and the climb is touched only
when that can still win (`mechanism-market.md`).

`accounted` is what the two anchors hold of the question; for a convergence, the
frame all its instances share with the question, the parting and the two things.
A condition no instance asked (`…, the one who is a surgeon?`) is left
unexplained and priced like any other byte. Provenance: `join`.

## Pins

- `test/32` — two conditions met in either order, silence where nothing meets;
  under facts deposited by subject, what the anchors establish (`G1`–`G3`); a
  meet voices a thing; another instance is no stream; a meet is a run both hold.
- `test/159` — two things: met whole, in either deposit order; what parts the
  slot; a fact as answer; what refutes a path, and that an empty meet does not;
  what the meet explains; what the entity met at must hold.
