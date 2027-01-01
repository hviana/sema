# Witnessed Evidence — The Question Names the Step

> **Law:** the material at hand identifies a stored form when every byte of the
> form lies in a `W`-window the material holds, in any order and wherever each
> piece came from. A form that shares the question's frame around another thing
> is **another instance** of the question: it says what the question's relation
> is, never what the question asks about. A step the question did not name is
> paid for from what the question still owes.

**Why.** A question rarely repeats the corpus's wording or byte order, and a
derivation stands on nodes the asker never wrote. Without a reading of what the
question _names_, a chain follows the most-poured continuation and voices a
stranger's fact: `Who is the director of The Jerk?` walks on to Carl Reiner's
citizenship.

## Witnessing (`evidence.ts`, `asked.ts`)

`witness(form, indexes, W)` reads a form against one window index per source of
material: exact, linear, order-free. A window is credited to the last source
that holds it, so the question (source 0) is credited only with what nothing
else supplies. A form shorter than `W` is never witnessed; what no source holds
comes back as `residue`.

For every continuation the corpus records the contexts that establish it:
`The father of Frederick II is Peter III of Aragon.` is established by
`Frederick II father`. A continuation is **named** when one of them is witnessed
by the question plus the node the derivation stands on, the question supplying a
window the node lacks (`witnessedEntry`). The node is material because it was
reached: on the second hop of
`Where was the place of death of the director of Beat Girl?` neither the
question nor `Edmond T. Gréville` alone holds
`Edmond T. Gréville place of death`. Of contexts written in different places of
the question, the one it says least between and the node is meant: each thing is
asked what stands with it (`test/192`).

Two contexts name nothing. A form learnt whole that others end in **inherits**
their continuations, so `director` would name every stranger's: the store
records what a form was told apart from what it inherits (`store.md`), and
what is inherited is named only where the question writes, onto the form, a
context that told it. A
**subject of several questions** (`eachMoreSpecific`: each continuation is also
established by a context that writes it and more) says whose fact it is, not
which.

## Which continuation is followed (`choice.ts`)

One continuation is followed as it is. Of several, `chooseNext` takes the one
the question names, by the first of these that names any:

1. **witnessing**, or **another instance** where the question's frame it shares
   says more (`saysIn`) than what was witnessed;
2. **the facts themselves** (`saidApart`): beside the form's own bytes, the
   question writes of one a part, but for damage, or else two windows, that those
   it writes most of do not say. It also parts those named equally, and reads
   none where the continuations came back at the bound;
3. **use** (`byUse`), below.

Where none does, or several are named alike, distributional support decides
(distinct contexts, then halo mass, then the first taught), among what the form
itself was told: an answer many lead to is no more its own.
`In which country was
the paternal grandmother of Z born?` witnesses `Z mother`
with the `mother` inside `grandmother`; three instances of the whole frame spell
`· father` there, and that says more of the question, so it names the step.

Past the first hop nothing but a named continuation is taken (`chainNext`). The
walk asks with what of the question no product has said yet (`unspoken`): each
says its own place of it once, the longest run of any first, so what named one
hop cannot name the next, and `the father of the father of X` asks twice
(`test/192.5`).

## Another instance of the question (`instances.ts`)

`When was the director of film Jinpa born?` reaches `Pema Tseden`, whose fact is
established by `Pema Tseden date of birth`. No window joins `born` to
`date of birth`; what joins them is `When was Peter Jackson born?`.

A **co-instance** is a deposited form, at most twice the question long, that
shares its opening and close, under the response's equivalence, around a
different filler (`coInstanceFrame`):

- **in order**, or `Lyon is a city in France` passes for an instance of
  `what if the capital of France were Lyon?`;
- **unsaid**: the frame is at least a window, and the material holds every
  window of it; a hub may be said, two windows together may not. So `father of`
  names the second hop of a father question, never a third (`test/192.7`);
- **around an entity**: the longest stored context with continuations that
  covers the byte where the two forms part (`slotEntity`), or the slot's last
  byte where a description comes first (`closingEntity`). The `mother` inside a
  frame's own `grandmother` covers neither;
- **sharing more than it differs**: a slot that says more beyond its entity than
  the frame is long is another question.

The co-instance's continuation is also established by a context holding the
filler, `Peter Jackson place of birth`. With the filler cut out it is a
**step**, `· place of birth`, and it counts once `AGREEMENT` instances spell it
alike (`Spellings`). `stepAt` applies it to a node by exact lookup, one ladder:
the context it spells there; else the node's fact opening as the instances'
facts do (`The place of birth of`); else the node's fact spelled as the
instances restate theirs (`· was born in ·.`, `restatedSpelling`). Nothing is
stored as a unit and nothing is approximate. The strongest frame names, by what
of the question it shares, never by its number of instances.

**The relation may be a path** (`paths.ts`).
`Who is the paternal
great-grandmother of Z?` answered `The mother of Y2 is W.`
ends a derivation from `Z`: each fact on it is established by a context holding
the entity the path stands on, and holds the entity the next one stands on, so
the relation is `· father`, `· father`, `· mother`. The search is breadth first:
the shortest derivation the corpus holds is read, by every way that reaches an
entity at that depth, whichever was taught first. An entity is one a fact holds
whole and learnt as a context (`entitiesIn`: `Henry IV of France`, never its
`Henry`). The path is replayed from the question's own entity, step `i + 1` only
where steps `1..i` arrive (`replayOf`).

**It says what its entities are** (`HeldByAll`). `Which child of Y is a medic?`
answered `The occupation of C is surgeon.` turns on a fact of `C` the question
never spells. The facts every instance's entity holds at a position, entity cut
out, are a condition there: a step names only a continuation holding an entity
that holds them all (`satisfies`).

**A slot may say more than its entity** (`slotSteps`), on both sides alike. Less
than a window says nothing. A description other forms hold around another entity
is read off them (`describedSteps`): `Y's dad` is the shortest sequence two of
them spell, if every other agreed sequence begins with it. Else a fact of the
entity the slot witnesses is that step (`Eleanor of Aquitaine's father`). Else
it qualifies an entity the slot opens with (`Blanche of Portugal (1259–1321)`).
Where it names several facts, or qualifies one found at the close, the slot
determines nothing: a relation of one step then holds for any node but that
entity. The question's derivation is what its slot says, then what the frame
says; an instance's frame says what follows its own slot's steps, and nothing
the slot writes beside its entity.

**The proposals** (`instanceProposals`) are the climb's points and the resonance
inventory, alternately, `chainReach(W)` in all: the tier climbs nothing itself,
and a pick made before the points exist is made again (`memoization.md`). A
co-instance shows the frame, and the contexts its rarest window reaches are read
too (`siblingInstances`). Where no two agree, the frame is what the question
says around its own entity (`heldEntity`), a hypothesis. A frame shared past the
hub bound is common because its instances are: a hub's vote discriminates
nothing, but these readers check bytes, so they sample the `chainReach(W)`
oldest contexts of each side, stop once two agree, and give up when as many show
no instance. The question's own form is no instance: nothing differs in it.

**A co-instance is never the answer**: its continuation speaks of its own
filler. The licence refuses it (`licence.md`), whichever mechanism brings it,
and confluence takes it for no stream (`Held.isAnother`).

### When a step is available

Two contexts that reach the same fact bytes reach one node; that is what records
that `Where was · born?` asks for `· place of birth`. So a step at `x` is
available exactly when an instance's frame is the question's bytes under the
equivalence, its filler reaches its answer, two fillers spell the relation
alike, and `x`'s own fact is deposited. Where the answer was respelled, so that
no instance's own node is reached, the filler's fact holding the same answer
**restates** it. That is inferred, not filed: an instance whose filler holds the
relation but no fact with its answer refutes it, and two relations left standing
(born and living in one town) name none.

What this cannot do:

- a paraphrased frame or an alias is beyond every exact reading; only the use
  crosses, approximately;
- two misleading instances weigh as eight true ones: only `x`'s own facts tell
  them apart, at the lookup;
- a fact every instance's entity holds by accident is a condition too;
- a condition selects among candidates one relation reaches, and a value the
  question spells is none when the instances spell others.

## A step named by its use — `byUse` (`asked.ts`)

`In which town did Z pass away?` holds no window of `Z end` and may have no
instance, but `pass away` is used as `end` is. The candidates are exact: the
node's continuations, by what their establishing contexts say beside it. The use
of a span is the company of the contexts that hold it whole (`useOf`), and the
question's runs that tell the continuations apart rank them, the best ahead of
the next by `significanceBar`. That is a floor for ranking, not a test of
chance, since uses share the corpus's common company. So a use is evidence only
where the corpus shows it (`useShown`), and where two contexts do by leading to
one fact, for two things at least, in no words the question puts otherwise.
Unlicensed, it only ranks, for the question's own entity with two continuations
or more; on the walk, or of a single continuation, it names nothing.

## What answers other questions — `answersOtherQuestions` (`choice.ts`)

A form that is only a stretch of the question leads somewhere only if the
question names a continuation of it, when it is:

- a **fragment**, which others end in: `director`, learnt whole, holds the
  answer of every `… director` question told after it. So is what no deposit
  learnt whole (`learntWhole`);
- a **learnt whole made only of scaffolding**: the song `What` names nothing in
  `What country is Jerry Bock a citizen of?`;
- a **subject of several questions**.

What a fragment inherits is not named by the facts alone telling themselves
apart. The cover drops such sites and the pieces inside them; the licence asks
it of the forms an answer is read off or names, and refuses an answer that is
such a site's continuation unless the contexts it was read from share a
discriminating window with the question beyond the site, or say all of it
(`answersUnasked`).

## What the question owes

A derivation is born owing only what tells something: the bytes a scaffolding
window reaches (`scaffoldExtents`, `commonality.md`) are nobody's debt, so no
step pays `Who is the` by restating `is`. A candidate that was exchanged for
another owes the question in full. What a mechanism accounts for inside
scaffolding is not accounted, the whole question excepted. Pricing is untouched:
the ladder charges every unexplained byte, since for `How are you today?`
covering them is the evidence.

## Bounds

A decision reads at most `readAllowance` establishing contexts, those of the
least-established continuation first (by its use, `sampleOf(W)` shared equally),
and abstains where the continuations come back at `√N` (`askedReadsSaturated`). A path search expands `readAllowance`
entities, further ways into one charged alike, and reads `searchReads`
establishing contexts; a hub is not expanded, a fact whose contexts come back at
the bound names no step (`derivationReadsSaturated`), and a search that spends
either account reads nothing (`pathReadsSaturated`), never a silent cut. One no
entity can end is not run (`arrivesAt`). What a form says as an instance is read
once per question (`instanceBook`); what does not depend on the question
(entities, openings, paths, descriptions) is kept for the session.

## Pins

- `test/154` — witnessing, naming by facts and by use, fragments, subjects of
  several questions, chains that stop.
- `test/155` — the relation read off another instance: agreement, a frame partly
  shared or already said, sampling past the hub, respelled answers, and that a
  co-instance is never the answer.
- `test/156`, `test/157` — derivations of any length: order, the reading that
  says more, what a slot says, bounds; 157.9 is the control, scrambled answers.
- `test/158` — conditions, every way to an entity, and their charge.
