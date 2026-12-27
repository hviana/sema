# Reference — Read the Question Through Its Frame's Instances

Asked `How do I compile main.c?`, a corpus that knows `hello.c`, `server.c` and
`parser.c` attests three times over what to do with a name in that place.
`reference` (`src/mind/mechanisms/reference.ts`) puts the asker's bytes there.
It asserts **position**, not equivalence: bytes that come from the asker
fabricate no knowledge. The relation claimed about them could, and agreement is
what licenses it.

`Precomputed.frames()` is the inventory: the forms proposed as instances of the
question, resonance and climb alternately, each paired with it by `frameSlots`
into what the two share and the **slots** where they differ. It reports every
pairing and elects none (`match-project.md`).

## The frame — its instances agree on the outcome

An instance leads somewhere, differs from the question by substitutions only,
shares a window with it, and says at least as much as what varies in it. One
frame is one set of positions, wherever chance moves a slot's border; of the
frames with `AGREEMENT` instances, the one that says most of the question is
read.

Each instance proposes its continuation with its fillers replaced by the
question's bytes in the same slots (`substituteAll`). A continuation that holds
a filler carries it (`Run gcc hello.c` → `main.c`); one that holds none is the
same for every occupant. **All must propose the same bytes.** Nothing is voiced
where:

- the continuation is a fact filed under a filler (`Peter Jackson` →
  `The place of birth of Peter Jackson is Wellington.`): two may agree by
  chance;
- a voiced referent is under a window, or lies in a completed reply;
- two slots hold the same bytes, so none tells which is which;
- the answer restates part of the question, unless it is the asker's referent
  itself (`The dog is named Rex.` → `Rex`).

## The precedents — when no frame answers

**Precedents** are the inventory's forms that lead somewhere, share a window and
explain most of the question past its scaffolding (`explainsMost`); where there
is none, the deposited forms the question writes most of (`FILTRO DE AR (R)`,
asked `2415: FILTRO DE AR`).

Each votes for its own continuation, verbatim. One that holds what its precedent
varies in, or is filed under it, stops the reading: that is a carriage or a
fact, the frame's to license. The answer is the majority's, with `AGREEMENT`
votes at least: a lone precedent does not show that what varies leaves the
answer alone (France says nothing about Peru).

## Cost

One `STEP` per referent carried, or one for the frame or the precedents where
none is, plus the moves of the edge followed. `accounted` is the matched frame
and the referents carried, or what the winning precedents matched. An answer
that carries a referent is built, so it is `complete` and names no form; any
other is a stored continuation, read off the forms that lead to it (`reads`,
`licence.md`), and the walk may go on from it, as from the referent itself.

The floor is `2·STEP`, and the inventory is touched only when that can still win
(`mechanism-market.md`). There is none for a question under `2W` or stored
whole, which its own edges answer. Provenance: `reference`.

## Pins

- `test/76-reference-binding` — the inventory; answers carried, constant and
  refused; several slots; one instance; a completed reply; a fact filed under
  its filler; a frame that says less than what varies; precedents that agree,
  outvote, tie, stand alone or lie in the question.
