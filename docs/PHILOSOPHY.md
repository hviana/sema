# Philosophy — The Path of Information

Sema is a memory that answers questions. It learns by keeping what it is told,
byte for byte, and it has no trained weights and no generator of text to fall
back on. That raises the question this file is about. **How can something that
only keeps come to answer what it was never told?**

The answer is the path information takes from the moment it enters to the moment
it is used, and one principle runs through the whole of it:

> **Keep exactly what was given. Build ways of finding it. Decide only on what
> was kept. Charge for what was not found.**

**The whole path, in plain words.** What enters is cut into pieces by its own
content, and equal pieces are kept once, so whatever two experiences share joins
them. Around that exact record grow two ways of finding what is similar: things
written alike, and things used alike. A question is cut in the same way, so it
meets the memory at the pieces they have in common. Those pieces vote on what
the question is about. Several ways of reading then propose an answer; one judge
asks of each whether it is what the question asks, and one price asks how much
of the question it leaves unexplained. What is left unexplained calls for the
next step, until nothing is owed that the memory could pay. Then the answer
leaves, and nothing of it stays behind.

```
a deposit   ─▶ fold ─▶ nodes, edges ─────▶ gists, halos
                       what is there       where to look
                            ▼                   ▼
a question  ─▶ fold ─▶ recognition ──▶ attention ──▶ readings
                                                        ▼
an answer   ◀── closure ◀── price ◀── licence ◀─────────┘
```

Each step below exists because the one before it left something unsolved, so the
order of the path is also its argument. The laws the steps obey are written in
`docs/architecture/`, and `docs/INDEX.md` routes them.

**One example** goes the whole way. The memory holds five facts and two
questions already answered. Each fact was taught twice, after the subject with
its relation, as shown, and after the subject alone (`Peter Jackson`):

```
Beat Girl director                 →  The director of Beat Girl is Edmond T. Gréville.
Edmond T. Gréville place of death  →  The place of death of Edmond T. Gréville is Paris.
Edmond T. Gréville place of birth  →  The place of birth of Edmond T. Gréville is Nice.
Peter Jackson place of birth       →  The place of birth of Peter Jackson is Wellington.
Taika Waititi place of birth       →  The place of birth of Taika Waititi is Raukokore.
Where was Peter Jackson born?      →  The place of birth of Peter Jackson is Wellington.
Where was Taika Waititi born?      →  The place of birth of Taika Waititi is Raukokore.
```

The question is `Where was the director of film Beat Girl born?`. No deposit
answers it. The memory has to find out who the director is, discover that `born`
asks for a place of birth, which no deposit says, and tell his birth from his
death, which was taught first.

## 1. Information enters

**What enters.** A deposit is a pair, a context and what followed it, or a bare
experience. That is the only relation Sema assumes of the world: _this came
after that_. It imposes no schema, no entities and no types. Everything else
must be discovered from what follows what, and there is no training phase in
which to discover it: to deposit is to learn, and what no deposit says outright
is read off the deposits when a question needs it.

**As bytes.** There is no tokenizer, no vocabulary and no language. A modality
is only a reading order: text is read as written, and a grid along a Hilbert
curve, which keeps most of the plane's locality in the stream. Whatever can be
read as a stream can be learnt.

**What it needs first is a name.** To keep a thing exactly is to know it for the
same thing when it comes again: inside another deposit, at another offset, or in
a question, which has only its own bytes to go by. So its name must come from
its content, and so must its borders. A border set by position would move with
everything written before it. A border told from outside, a turn or a field, is
one no question could reproduce, and it would make the same thing two things.

**So the content cuts itself, into a tree.** A rolling hash runs over the bytes.
Where it vanishes, a cut falls, and the more digits it vanishes on, the higher
the cut's level. Higher cuts nest inside lower ones, so the stream folds into a
tree of about `W` children per node (`W` = 4 by default), level by level
(`fold-contract.md`). A phrase is cut the same way wherever it occurs: after a
shift, over 99% of cuts survive, against 14.3% for a fixed grid. It is a tree
and not a flat list because recurrence happens at every scale, a word, a phrase,
a sentence. The hierarchy makes every scale a node, so recurrence is caught
wherever it happens, and an edit touches only the path from the change to the
root.

**Equal content is one node.** Every subtree becomes a node named by what it
contains: a branch by its children, a short run by its bytes. The same subtree
in a thousand deposits is one node with a thousand parents, so the store is not
a forest of separate trees but one graph with shared parts (a DAG), and teaching
the same thing twice creates no structure. A cut can still fall inside what a
question will ask for, so every window of `W−1` and `W` bytes is a node of its
own too, linked to its _containers_, the pieces of the fold it lies in or
across. So a span can be found whatever the fold did around it.

**Linked by succession.** The context gets an edge to what followed it. If the
end of the context is a form in its own right, it gets the same edge, so a
question that holds only that ending finds it too. Inside a bare experience the
parts are chained in order. An edge is a unique pair, so how many contexts lead
to a continuation counts distinct contexts, not repetitions.

**What this makes possible** is that a question about the world becomes a read
of the graph:

- **Is this stored?** Fold it and look the name up. One byte apart is another
  name.
- **What holds it?** Climb the parents and containers.
- **What followed it?** Read its edges.
- **What do two things have in common?** The nodes under both. Writing them
  already computed the intersection.
- **How common is it?** Count the contexts that reach it.
- **What of this is already known?** Ask of every span inside it whether it is
  stored, with a bounded number of probes per byte.

In the example, `Where was Peter Jackson born?` and
`Peter Jackson place of birth` lead to the same bytes, hence to the same node.
Nobody declared that the two ask the same thing. Identity by content recorded
it, and the whole answer will turn on it.

**What keeping everything costs.** Some things come to lie inside everything,
and a reader that followed them in full would think slower the more it knew. But
what reaches nearly everything tells nothing apart: ubiquity is at once what is
expensive to read and what says nothing, so the cut that makes thought
affordable is the same that makes it relevant. Every read of the graph is
therefore bounded, at about `√N` of the `N` contexts learnt. The store enforces
it, and every walk that stops says by name why it stopped (`bounded-reads.md`,
`saturation.md`). A stop is an abstention, never a refutation: what was not
found within the bound is unknown, not false.

**What this structure cannot answer** is what is _near_. A content address
destroys locality on purpose, because that is what makes it a name. `colour` and
`colours` are as far apart, by name, as `colour` and `Zanzibar`. The windows
give some of it back, exactly, since two forms that share a run share its nodes.
But a run has to be asked for one at a time, a common one leads everywhere, and
none leads from `colour` to `hue`. Of everything stored, what is most like this?
The vectors exist because of that gap.

## 2. Two ways of being near

A name says _same_ or _not same_. To say _near_ takes a space, so what is stored
also gets vectors in one of high dimension `D`. There are two kinds, because
there are two independent ways for things to be near: by what they are made of,
and by what they are used for.

**The gist: nearness of form.** Each byte value has a vector from an alphabet
built by refinement (16 coarse directions, then 64, then 256), so neighbouring
values resemble each other. A gist takes each short run of the content, at three
scales, turns it by an angle that depends on where it stands, and adds
everything into one vector. Some directions turn fast and others slowly, so it
feels both exact place and rough place, and a small displacement costs little. A
run already said counts only for what it adds. So the size of a gist grows with
how much a content says, whatever its length, and the angle between two gists
estimates how much of what each says they both say, in the same place. The gist
exists at birth. It is a function of the bytes alone, whatever tree composed
them, and nothing need be learnt about them first. It puts `colour` near
`colours`.

**The halo: nearness of use.** What a thing is used for shows in the company it
keeps, and the halo is that company added up. Each time a fact is deposited, two
pours happen:

- the context receives the continuation's signature, in the seat for _what it
  led to_;
- the continuation receives the context's signature, in the seat for _what led
  to it_.

A signature is a random direction drawn for a node's identity. Two things are
used alike when the same partners filled their halos. But whole deposits rarely
repeat, so whole partners would almost never coincide. Each partner therefore
brings its own signature together with those of a sample of its parts, `√D` of
them, as many as one vector can hold before each is lost in the noise. Parts
that everything contains are left out (`halo-sketch.md`). Two words that never
meet can therefore still share the _kinds_ of things around them. The halo is
earned by experience. It puts `colour` near `hue`.

**Why two, and why kept apart.** Form and use are different axes of meaning, and
neither predicts the other. Signatures are keyed on identities and never on
gists, so resemblance of spelling cannot leak into resemblance of use. When the
two agree, it is corroboration, not echo. The example already shows them apart:

| `Where was Peter Jackson born?` beside | form | use   |                                          |
| -------------------------------------- | ---- | ----- | ---------------------------------------- |
| `Where was Taika Waititi born?`        | 0.49 | 0.29  | written alike, led elsewhere             |
| `Peter Jackson place of birth`         | 0.31 | 1.00  | written otherwise, led to the same place |
| `Beat Girl director`                   | 0.02 | −0.02 | a stranger to both                       |

**Two memories.** Only in the halo does repetition count. Taught twice, a fact
is one node and one edge; its halo receives one unit for each episode, so order
is forgotten and proportion kept. The deposits are a record, verbatim and
enumerable. The halos are a statistic accumulated over that record. It is the
difference between remembering an event and knowing how things usually go, with
fixed roles: **the statistic proposes, the record decides.** A halo can say that
two things are of a kind. It never says they are the same thing, and it never
establishes a fact.

**Why vectors never decide.** A vector restores the locality the name destroyed,
and an index over the vectors (RaBitQ-IVF) finds the near ones among millions in
one query. But a vector is a lossy summary, and its score is an estimate. So the
space proposes and the structure decides (`exact-vs-approximate.md`). Once two
contents are at hand the vector has done its work, and what its cosine estimates
is computed on the bytes themselves (`src/kernel.ts`). The content stays exact
in the DAG and is never read back from a vector, so a vector is asked only for
what the structure is blind to: nearness of form, of use, of role.

**How near is near** is measured against the medium itself, never chosen
(`thresholds.md`). Three quantities give every bar its scale:

- `D`, the dimension, fixes **chance**. Random vectors meet at about `1/√D`,
  0.03 at the default `D` = 1024, which is where the strangers above stand. So a
  resemblance counts at `3/√D`, and two halos share a concept at `0.5 + 0.5/√D`.
- `W`, the window, fixes the **quantum of perception**. Below it, an overlap of
  bytes is an accident.
- `N`, the experience, fixes **commonness**. What is rare among ten contexts is
  not what is rare among ten million.

`D` and `W` are the size of the instrument, set before any data, and `N` is the
memory itself. Nothing is fitted, so nothing expires as the memory grows, and a
wrong answer indicts a law, never a parameter.

**When one may stand for the other.** Near is not the same, and yet it is
sometimes as good. Two forms are _identical_ when their content is. They are
_equivalent_, in a context, when the record shows the swap: a stored pair that
differs only in them and leads to one place, or contexts that converge. A pair
that leads apart refutes it. Where the record is silent, a shared halo alone may
carry the swap, as a hypothesis: it has to clear the higher bar, it costs more,
and it yields to anything the record shows. Every search therefore goes down one
ladder, exact first and approximate last, and no lower rung overrides a higher
one.

**What the vectors add to reasoning.** They add three things:

- **Paraphrase:** a question one byte off its stored twin is found by its gist.
- **Substitution:** a form with no continuation of its own may borrow that of
  another form with a similar halo, at a higher price than an edge of its own.
- **Imagination, bounded:** spelling stored parts together gives the gist of a
  whole never seen, which can be searched for. That search is the most
  approximate rung of all, and is gated hardest, because nothing about it is
  contained in bytes.

**What the memory is made of.** Everything the path will use is now in place,
and two questions tell its parts from one another. _Was it given, or can it be
rebuilt?_ And: _does it say what is there, or only where to look?_ They are
independent, and all four answers occur:

|                       | says what is there                                      | says where to look                      |
| --------------------- | ------------------------------------------------------- | --------------------------------------- |
| **given** (the base)  | the contents, what followed what, what was learnt whole | the halos, sums over episodes           |
| **derived** (rebuilt) | parents, containers, the index of equivalent spellings  | the vector indexes over gists and halos |

The first question says what may be lost. The base is all the knowledge there
is; every index, cache and consolidation is rebuilt from it alone, and never
testifies (`store.md`). The second says what may decide. The instructive corners
are the two where they part. A parent is derived and may still decide, being
only a child read upwards. A halo was given, since nothing else remembers how
often an experience came, and may still only propose, since a sum no longer says
which experience it was. Holding these two questions is what lets a reader
predict how any part of Sema behaves.

All of this happened before anyone asked.

## 3. A question arrives

The question is folded by the same rule as every deposit, and each part gets its
name by asking the store for it as it folds. So perceiving a question is already
recognising what of it memory holds; representation and search begin as one act.
A conversation is no exception: its context is one growing stream, and who spoke
which part is told beside the bytes, never inside the fold.

Recognition returns the question's _sites_: every stored form inside it that
leads somewhere, at whatever offset it stands, byte for byte or under the
equivalence the caller supplies (case and typography, for text), each with its
exact identity. To _lead somewhere_ is to have a continuation or a halo, and
only what leads somewhere can start an inference. A form that never did is
stored all the same, and can be completed by a question that is its beginning.

In the example the only site is `Beat Girl`. The rest of the question is not
unknown: pieces of it stand inside stored contexts. But none of them leads
anywhere by itself. The sites say what the question contains. They do not say
what it is _about_, meaning which stored contexts its parts point to together.

## 4. Attention, built on the structure

That is attention's job, the consensus climb (`attention.ts`). It asks every
part of the question which stored contexts it belongs to, and keeps those where
independent parts agree.

1. **Regions.** Every part of the question has a voice: each node of its tree,
   except one that wraps most of it, and each stored form in it, even one its
   cuts split.
2. **Lookup.** A region that is a stored form looks itself up exactly. Any other
   is read by its rarest stored window, or searches by gist, and is weighed on
   the bytes of what it finds. What it finds is only alike, so it votes only
   when one conclusion fits it better than every other, by more than chance
   could give.
3. **Climb.** Each region climbs the DAG, through parents and containers, to the
   stored contexts it reaches, and abstains where they are more than `√N`.
4. **Weigh by rarity.** A region that reaches `c` of `N` contexts weighs
   `ln(N/c)`. The fewer contexts a part belongs to, the more it says about which
   one is meant. This is inverse document frequency, read over structure, at
   every scale and with no list of words.
5. **Agree.** Independent regions add, each part of the question counted once,
   by the vote that weighs it most. Overlapping regions are not several
   witnesses.
6. **Join.** When two regions point to different contexts, the stored whole that
   contains both is sought, by exact junction first, then with one of them
   replaced by a form used alike, then by an imagined whole. Only exact joint
   evidence explains the separate votes away.

The output is a set of points of attention: stored contexts where independent
parts of the question agree, ranked. In the example the climb elects
`Beat Girl`. Had only Peter Jackson's question been taught, `Where was · born?`
would be rarer, and `Where was Peter Jackson born?` would come first. That is a
sound proposal and would be a false answer, which is why a proposal is all
attention makes.

Compared with a transformer's attention, which is soft content addressing over a
context window:

- **The keys are stored contexts,** reached by containment across the whole
  memory, not tokens in a window. This is cross-attention, from the question
  into memory.
- **The weights are rarity,** derived and not learned.
- **The votes are absolute.** A softmax must attend somewhere, because its
  weights sum to one. Sema's strongest point is only proposed, for the licence
  to judge; any further one counts by what it alone says, above a floor derived
  from `N`.
- **Nothing is blended.** Mixing would produce bytes nobody deposited. Attention
  selects, and does not mix.

**Why this is the right notion of relevance.** Every judgement of relevance in
Sema divides a population into what it shares, the _frame_, and what varies in
it, the _filler_. Commonality and discrimination are the two sides of that one
cut, and the cut has no answer until the population is named:
`the importance of` is frame among the essay prompts that resemble a question,
and filler in the memory at large. Sema reads three populations and never
confuses them (`commonality.md`). Over the contexts learnt, rarity is the graded
form of the cut. Over the places where a window stands, what stands everywhere
is _scaffolding_, nobody's evidence. Over the structures aligned to this
question, what they share is this question's own frame.

Evidence therefore lives between two silences. Below lies chance: a likeness
that small cannot be told from accident. Above lies ubiquity: what everyone
holds tells nothing apart. The bars drawn from `D` and `W` guard the lower edge,
and `√N` guards the upper.

Attention's deeper role is to _choose the population_. Its points need not hold
the answer. Set beside the question, they are the cohort that shows which of its
bytes are the way of asking and which are the thing asked about. Beside
`Where was Peter Jackson born?`, the example's question comes apart:
`Where was · born?` is its frame, and the director of Beat Girl is its filler.
Everything that generalizes below is a reading of that cut.

## 5. Many readings, one judge, one price

What the question holds is now known, and what it may be about is proposed.
Nothing has been said yet. How to go on depends on how the question stands to
what is stored, and it may stand in several ways, none of which reduces to
another. Each has its grounding mechanism:

| The question…                                              | for example                                                          | is read by                    | which voices                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| is a stored form, or says what one says                    | `What is the capitol of France?`                                     | `recall`                      | what that form leads to                                                                  |
| is the opening of exactly one                              | `The capital of France is`                                           | `prefix-completion`           | that form, whole                                                                         |
| contains stored forms                                      | `Who wrote Hamlet? What is the capital of France?`                   | `cover`                       | what they lead to, composed by graph search                                              |
| names two, each apart from the other                       | `What if the capital of France were Lyon?`                           | CAST, counterfactual transfer | one carried into the structure of the other: substitution, redirection, comparison       |
| states conditions, or two things, that meet in no one fact | `Which material is translucent and featherlight?`                    | `confluence`                  | the thing where they meet                                                                |
| repeats a frame around another filler                      | `How do I compile main.c?`, where others asked it of `hello.c`       | `reference`                   | the answer its instances agree on, with the asker's bytes where theirs carried their own |
| holds its answer where a learnt context held its own       | `The dog is named Clover.`, where `The dog is named Rex.` gave `Rex` | `extraction`                  | the span that stands there                                                               |
| asks for a computation                                     | `what is 2+2`                                                        | the ALU                       | the result                                                                               |

Under the differences there is one operation: match a learnt structure, move
along a learnt relation, and let a gate say whether the outcome may be voiced
(`match-project.md`). The mechanisms form a market. None knows another exists.
Each returns candidates that declare what they read, which bytes of the question
they explain and what they did, and from here on only the declaration is judged,
never who made it. The ALU's code lives apart to show that any mechanism can
join (`mechanism-market.md`).

**One judge.** To be near is not to be asked for. Whatever an answer was read
off, one law says whether the question asks that form (`licence.md`). The form
is laid on the question, and of each of its parts three things are read: what
the question says of it, what it leaves out, and what it puts in that place
instead. Every byte weighs the rarity of the windows it stands in, the same
measure by which attention counted votes, so nobody has to say which words are
grammar. The question asks a form when it says more of it than against it, and
more of what sets it apart from each rival. The largest `planet` is no answer
about the largest `ocean`: nearly everything is said, and what is put in place
of the rest is what the form was about.

A form may be asked and still not be the answer, because the question goes on
past it. It is then a **premise**: true, wanted, and no place to stop.

**One price.** What is licensed weighs `moves + PASS·unaccounted`, and `PASS`,
charged for each byte of the question left unexplained, outweighs any move
(`cost-model.md`). The price is not confidence. It is how much of the question
remains unaccounted for, so the winner is the reading that explains the most,
not the one most eager to speak. When nothing accounts for the question, silence
wins, and silence is a first-class answer.

The scale is the same at every level. Whether to cover a byte, follow an edge or
prefer one mechanism to another, the choice is always the lightest derivation.
The engine that searches for it is the one that pooled attention's votes: there
it added the alternatives, here it keeps the lightest. The price also decides
what is worth computing: every mechanism declares the least it could cost, and
one that can no longer win does not run. Even attention is computed only while
something could still win by it.

In the example `cover` and `recall` arrive at the same fact by their own ways,
`The director of Beat Girl is Edmond T. Gréville.`: one edge followed, and 27
bytes of the question unexplained, at 1000 each. Being a premise, it wins only
the right to go on.

## 6. From a premise to an answer

**What is owed.** What the question says and the derivation has not yet said is
owed to the asker, save the scaffolding: a step that repeats `is the` has told
nothing. In the example the director has been told, and `born` is still owed. A
step is admitted only if it moves to structure the derivation has not consumed,
or carries something of what is owed (`closure.md`). So a chain neither circles
nor wanders off to a fact nobody asked for. It ends when nothing is left to
follow or owed, never at a count.

**What names a step.** A node may lead to many facts, and the best supported
need not be the one asked for. The question decides, and it need not have
written the step to name it. Every fact is filed under the contexts that
established it, and a fact is _named_ when one of those contexts can be pieced
together, window by window and in any order, from the question and the node the
derivation stands on, with the question supplying some of it (`evidence.md`).
`director`, which the question wrote, and `Beat Girl`, which it reached, hold
all of `Beat Girl director` between them. That is how the first step was named,
and why a chain can be asked for in words no deposit ever put together. What
named one step cannot name the next, so the question is spent as it is answered.

Where the question names none, the first step falls back on what the most
distinct contexts support, then on the weight of the halo, then on what was
taught first. All the facts it chooses among are established; the halo only
orders them. Later steps get no such credit. Each is named, or tells some part
of the question that nothing has told yet, or pays what is still owed, or is not
taken. The question owns the inference.

**When no word names it.** From `Edmond T. Gréville` two facts go on, a death
and a birth, and `born` is in neither. But attention, and the search by gist,
have brought `Where was Peter Jackson born?`. It is no answer, and it is worth
more than one: it is **another instance of the question**. It shares the
question's frame around another thing, and its fact is also established by
`Peter Jackson place of birth`. Cut the thing out, and what is left is the
relation as the corpus spells it, `· place of birth`. Taika Waititi's question
leaves the same. Put Gréville in that place and look the result up by content:
`Edmond T. Gréville place of birth` exists, and leads to Nice.

Nothing here says that Gréville is _like_ Jackson. So far, one form could stand
for another because it was the same, or because the record showed the two
equivalent. Here a thing stands where another stood. That is a claim of
**position**. It asserts the least of the three and reaches the furthest, and it
is safe because content decides at the end whether there is anything in that
place.

What generalizes is the derivation, from a thing to its answer: keep what two
instances share, put a variable where they differ. It may be a path of any
length (`· father → · father`), and where the things on the instances' paths all
share some fact, the things on the new path must share it too. It is admitted
only under three conditions:

- **two instances agree.** One case is a fact; it takes two to show what does
  not depend on the case;
- **the variable is a thing the store knows,** where a relation is read;
- **what is filed under one filler is not credited to the frame.** Otherwise two
  people born in Wellington would give an unknown `Zorblax` the same birthplace:
  an accident would pass for a rule.

**Closing.** `Where was the` is still unexplained, and each such stretch is
asked of the whole market in its turn, which is how a question about two topics
gets both. This one brings back the two questions it was taught in, and the
licence refuses them, for they ask about someone else. Nothing more is owed that
memory could pay. The answer is
`The place of birth of Edmond T. Gréville is Nice.`

**The same question to three memories** shows the whole judgement at work:

| Questions already answered | Answer                                              | Because                                                                    |
| -------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| two                        | `The place of birth of Edmond T. Gréville is Nice.` | two instances agree on what `born` asks                                    |
| one                        | silence                                             | the question is known to ask past the director, and nothing names the step |
| none                       | `The director of Beat Girl is Edmond T. Gréville.`  | nothing it was ever told shows that `born` asks for anything               |

No setting changed between the rows, and no confidence was compared. What
changed is the evidence, and each answer goes as far as its evidence goes.

## 7. Information leaves

**In stored bytes, and the asker's.** An answer is voiced from what was kept,
from what the asker wrote, put in a place the corpus shows open, or from what
was computed. There is no other source of bytes. A form inside it may be said by
the asker's own synonym, where the corpus licenses the swap. An answer built
around the asker's words can say what no deposit says, and borrows no authority
from any: it is declared as built, stands on what it explains of the question,
and nothing extends it.

**With its derivation.** An answer is a path through a graph whose starting
points are stored nodes and whose every step is a rule (`src/derive/`). Its
trace replays byte for byte: all that is ever drawn at random comes from one
seed, and ties are broken by the order of teaching, never by chance
(`determinism.md`). To contest an answer is to point at the deposit, or the
step, one disagrees with.

**And does not come back.** The frame `· place of birth` is not stored when it
is read, and neither is the answer. A conclusion kept as a deposit would be
counted beside the very facts that established it and become evidence for
itself, until memory leaned towards whatever it had already said. So experience
is the only teacher. A correction is one more experience: it erases nothing, and
prevails by evidence. The price is that what was reasoned once is reasoned
again.

## 8. The path, seen whole

Each step adds something, is allowed something, and leaves open what only the
next can close:

| Step        | What it adds                                     | It may                           | What it leaves open                        |
| ----------- | ------------------------------------------------ | -------------------------------- | ------------------------------------------ |
| fold        | one tree per stream, cut by content              | decide identity                  | how the things it names belong together    |
| DAG, edges  | parthood, succession, commonality                | decide                           | what is near                               |
| gist        | nearness of form                                 | propose                          | what is used alike                         |
| halo        | nearness of use                                  | propose; carry a hypothesis      | what any of this has to do with a question |
| recognition | what of the question is known                    | decide what is there             | what the question is about                 |
| attention   | where its parts agree; a population              | propose                          | whether the question asks that             |
| mechanisms  | readings of the same material, each declared     | offer candidates                 | which of them answer                       |
| licence     | what the question says of a form, and against it | decide what may be said          | which explains the most                    |
| price       | what remains unexplained                         | decide what is said              | whether to stop there                      |
| closure     | what is still owed, and what may pay it          | decide what follows, and the end | only what memory was never told            |

**Five sentences hold at every step.** All weighing of evidence in Sema comes
down to them:

- **What is said twice counts once.** One node, one edge, one vote for each
  piece of the question, one consumption of each structure; and a conclusion is
  never a second witness to its own premises. Only the halo counts repetitions,
  which is why it may only propose.
- **What everyone holds says nothing.** Rarity weighs attention's votes and the
  licence's bytes alike, and scaffolding neither pays nor is owed.
- **One case is a fact, two are a pattern.** No relation is credited to a frame
  on the strength of a single instance.
- **The exact goes first.** Resemblance is asked only where identity is silent,
  and never overrules it.
- **Not found is not false.** A search that stops abstains. Only what is stored
  refutes.

**The six invariants** (`AGENTS.md`) are the opening principle, held at every
step. None is a separate wish:

- **Exact decides, approximate proposes.** To decide on a resemblance is to
  decide on what was not kept.
- **Derived thresholds.** A tuned number is knowledge that no deposit gave and
  no trace shows.
- **Determinism.** If chance could choose, the answer would not follow from what
  was given.
- **One cost currency.** With two, some rate between them would have to be
  invented, and it would decide.
- **Bounded reads.** Everything can be kept only if not everything is paid for
  each time.
- **Inference isonomy.** Evidence answers the question. If who found it
  mattered, something other than evidence would.

Representation, search and reasoning are separate modules, but not separate
ideas. One fold serves deposit and question. One identity serves every lookup.
One judge and one price serve every mechanism. One law admits every step. What
finds never establishes, and what establishes was given.

So something that only keeps can answer what it was never told, because what it
was never told as one thing it was often told in pieces. One deposit named the
director, another his place of birth, and two answered questions showed what
`born` asks for. No step of the path added knowledge. Each found the next piece,
checked that it was the piece asked for, and counted what was still missing.
That is the wager of the whole path: **a memory that keeps everything exactly,
finds approximately and decides exactly can answer, generalize and stay silent
without fitting a single parameter.**

## 9. Where the path ends, and what it invites

**What it cannot do,** as things stand:

- **Follow a paraphrase no deposit shows.** Where no instance and no converging
  context attests it, only use crosses it, approximately.
- **Notice a word it was never told.** What no deposit holds asks nothing it can
  hear, so it may answer the part it knows. Asked
  `Where was the director of film Beat Girl laid to rest?`, the memory of the
  example hears `Where was`, which it knows from two questions about birth, and
  answers Nice.
- **Recognise a coincidence that is repeated.** Two misleading instances weigh
  as much as eight true ones.
- **Tell a slip from a new name** when the two differ by less than a window.
- **See past the bound.** A better candidate beyond the oldest `√N` is not seen.
- **Resolve below the noise.** Streams that share their runs look near whatever
  they say, and a corpus of alike texts crowds its own index
  (`fold-contract.md`).
- **Grow wiser by thinking.** Nothing reasoned is kept as knowledge, so only
  experience teaches.

**Hypotheses the path invites.** Each follows from a gap visible on the path,
and none is a plan.

- **One cut.** Frame against filler is computed in several places: the three
  commonality measures, `frameSlots` and `coInstanceFrame`. Is it one operation
  read over different populations, or several, as `commonality.md` holds?
- **Form, use and identity together.** Two forms with near halos that can stand
  for each other in every stored frame would be one referent. The licence reads
  that standing for a transfer; as identity it would be aliases
  (`Clara Novello`, `Clara Anastasia Novello`).
- **Imagination as hypothesis.** Binding stored parts proposes wholes never
  seen, and today it only joins regions. Proposals made this way, then checked
  by content, are abduction with a guaranteed verifier.
- **Richer company.** The halo has two seats, _what it led to_ and _what led to
  it_. A role (`role.ts`) reads a third at question time, where a span stands
  among its windows; so far it only keeps apart two spellings of one form that
  are used differently. What else would it let attention see?
- **Other streams.** Whatever has a reading order that preserves locality can
  enter by the same path.
