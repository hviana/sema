# Philosophy — The Path of Information

`docs/INDEX.md` routes the laws. This file follows information from the moment
it enters Sema to the moment it is used, and says at each step what happens, why
it must happen that way, and what it makes possible. One principle runs through
the whole path:

> **Keep exactly what was given. Build ways of finding it. Decide only on what
> was kept. Charge for what was not found.**

```
a deposit    bytes ─▶ fold ─▶ nodes and edges ─▶ gists and halos
                                     │                  │
                               what is there      where to look
                                     ▼                  ▼
a question   bytes ─▶ fold ─▶ recognition ─▶ attention ─▶ readings ─▶ licence ─▶ price ─▶ closure ─▶ answer
```

Information goes in along the first line and comes out along the second. Nothing
goes back: asking never writes.

**Two questions place every structure.** _Was it given, or can it be rebuilt?_
And: _does it say what is there, or only where to look?_ They are independent,
and all four answers occur:

|                       | says what is there                                      | says where to look                      |
| --------------------- | ------------------------------------------------------- | --------------------------------------- |
| **given** (the base)  | the contents, what followed what, what was learnt whole | the halos, sums over episodes           |
| **derived** (rebuilt) | parents, containers, the index of equivalent spellings  | the vector indexes over gists and halos |

The first question says what may be lost. The base is all the knowledge there
is; every index, cache and consolidation is rebuilt from it alone, and adds
speed but no testimony (`store.md`). The second says what may decide. A parent
is only a child read upwards, as sure as the content it is read from. A halo was
given, since nothing else remembers how often an experience came, but a sum no
longer says which experience it was, so it may only propose. Hold both questions
and the behaviour of any part of Sema can be predicted.

**The example** followed below, a reduction of `test/155`, is five facts and two
questions already answered. Each fact is deposited twice, after its subject
alone and after the subject with the relation:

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
answers it, none says that `born` asks for a place of birth, and the director's
death was taught before his birth.

## 1. Information enters

**What enters.** A deposit is a pair, a context and what followed it, or a bare
experience. That is the only relation Sema assumes of the world: _this came
after that_. It imposes no schema, no entities and no types. Everything else
must be discovered from what follows what.

**As bytes.** There is no tokenizer, no vocabulary and no language. A modality
is only a reading order: text is read as written, and a grid along a Hilbert
curve, which keeps most of the plane's locality in the stream. Whatever can be
read as a stream can be learnt.

**Into a tree, cut by the content itself.** A rolling hash runs over the bytes.
Where it vanishes, a cut falls, and the more digits it vanishes on, the higher
the cut's level. Higher cuts nest inside lower ones, so the stream folds into a
tree of about `W` children per node (`W` = 4 by default), level by level
(`fold-contract.md`). There are three reasons for this shape:

- **Content-defined cuts make identity independent of position.** A phrase is
  cut the same way wherever it occurs, so in two different deposits it is the
  same subtree. After a shift, over 99% of cuts survive, against 14.3% for a
  fixed grid.
- **A tree, not a flat list.** Recurrence happens at every scale: a word, a
  phrase, a sentence. The hierarchy makes every scale a node, so recurrence is
  caught wherever it happens, and an edit touches only the path from the change
  to the root.
- **Nothing is imposed that a later question could not reproduce.** No turn
  boundaries, no metadata: a question will be cut by the same rule from its own
  bytes, and any cut it could not reproduce would make the same thing two
  things.

**Interned by content.** Every subtree becomes a node named by what it contains:
a branch by its children, a short run by its bytes. The same subtree in a
thousand deposits is one node with a thousand parents, so the store is a DAG,
not a forest. Every window of `W−1` and `W` bytes is also a node of its own,
linked to the chunks it lies in or across, so a span can be found whatever the
fold did around it. Teaching the same thing twice creates no structure.

**Linked by succession.** The context's root gets an edge to the continuation's
root. Each suffix of the context that is a form in its own right inherits that
edge too, and inside a bare experience the parts are chained in order. An edge
is a unique pair, so how many contexts lead to a continuation counts distinct
contexts, not repetitions.

In the example, `Where was Peter Jackson born?` and
`Peter Jackson place of birth` lead to the same bytes, hence to the same node.
Nobody declared that the two ask the same thing. Identity by content recorded
it, and the whole answer will turn on it.

**What this structure can answer:**

- **Is this stored?** Fold it and look the name up. One byte apart is another
  name.
- **What contains this, and what is it part of?** Climb the parents and
  containers.
- **What followed this?** Read its edges.
- **How common is this?** Count the contexts that reach it: a minority
  discriminates, and what reaches nearly everything is scaffolding
  (`commonality.md`).
- **What of this is already known?** Ask of every span inside it whether it is
  stored, with a bounded number of probes per byte.

Each answer is exact, or is a named stop that says the count went past what
could matter (section 7).

**What it cannot answer:** of everything stored, what is most _like_ this. A
content address destroys locality on purpose, because that is what makes it a
name. `colour` and `colours` are as far apart, by name, as `colour` and
`Zanzibar`. The windows give some of it back, exactly: two forms that share a
run share its nodes. But a run has to be asked for one at a time, a common one
leads everywhere, and none leads from `colour` to `hue`. The vectors exist
because of that gap.

## 2. Two ways of being near

What the structure cannot rank, vectors in a high-dimensional space can (a
vector-symbolic architecture: Plate 1995; Kanerva 2009). There are two kinds,
because there are two independent ways for things to be near.

**The gist: nearness of form.** Each byte value has a vector from an alphabet
built by refinement (16 coarse directions, then 64, then 256), so neighbouring
values resemble each other. A node's gist binds what it says, at three scales of
run, to where it says it, by a rotation that turns with the position, counted
from either end, at the pace of each scale, and adds it all up, a repeated run
counting only for what it adds. So the cosine of two gists estimates how much of
what each says the two say in place. It is a function of the bytes alone: any
tree over them gives the same vector, and it exists before anything is learnt
about them. It puts `colour` near `colours`.

**The halo: nearness of use.** Each time a fact is deposited, two pours happen:

- the context receives the continuation's signature, in the seat for _what it
  led to_;
- the continuation receives the context's signature, in the seat for _what led
  to it_.

Read as whole partners, company would almost never recur, since whole deposits
rarely repeat. So each partner contributes its own signature together with a
sketch of its constituents: `√D` of them, the terms a vector of dimension `D`
holds before each falls below noise, with scaffolding excluded
(`halo-sketch.md`). Two words that never meet can therefore still share the
_kinds_ of things around them. Each episode adds one unit, by addition, so order
is forgotten and proportion kept. The halo is earned by experience. It puts
`colour` near `hue`.

**Why two, and why kept apart.** Form and use are different axes of meaning, and
neither predicts the other. A signature is keyed on a node's identity and never
on its gist, so resemblance of spelling cannot leak into resemblance of use.
When the two agree, it is corroboration, not echo. The example already shows
them apart:

| `Where was Peter Jackson born?` beside | form | use   |
| -------------------------------------- | ---- | ----- |
| `Where was Taika Waititi born?`        | 0.49 | 0.29  |
| `Peter Jackson place of birth`         | 0.31 | 1.00  |
| `Beat Girl director`                   | 0.02 | −0.02 |

The first is written alike and led elsewhere. The second is written otherwise
and led to the same place. The third is a stranger to both, at the level of
chance (`1/√D` = 0.03 at the default `D` = 1024).

**Why vectors never decide.** An index over them (RaBitQ-IVF) finds the near
ones among millions in one query. But a vector is a lossy summary, and its score
is an estimate. So the space proposes and the structure decides
(`exact-vs-approximate.md`). Once two contents are at hand the vector has done
its work: the measure its cosine estimates is computed on the bytes themselves
(`src/kernel.ts`). This departs from the VSA literature, where the vector
carries the content: Sema keeps the content exact in the DAG, so a vector earns
its place only where the structure is blind (nearness of form, of use, of role),
and much of what the literature asks of vectors (unbinding, n-gram bags, second
order over form) the structure already answers exactly.

**Two memories.** The deposits are a record: verbatim, enumerable, each fact
with the contexts that establish it. The halos are a statistic accumulated over
that record. This is the episodic/semantic distinction (Tulving 1972) with fixed
roles: **the statistic proposes, the record decides.** A halo can say that two
things are of a kind; it never says they are the same thing, and it never
establishes a fact. Whether one span may stand for another is read off the
record too: a stored minimal pair, or contexts that converge, show the swap or
refute it. Where the record is silent, company alone may carry a hypothesis,
held to a higher bar, charged for being one, and yielding to anything shown.

**The order is always the same.** Where Sema looks for a span, it tries the
exact bytes first and the halo's role after; where it looks for a stored form,
the gist proposes and the bytes decide. An earlier tier is never overridden by a
later one.

**What the vectors add to reasoning:**

- **Paraphrase:** a question one byte off its stored twin is found by its gist.
- **Substitution:** a form with no continuation of its own may borrow a halo
  sibling's, at the price of a concept hop.
- **Imagination, bounded:** spelling stored parts together gives the gist of a
  whole never seen, which can be searched for. That search is the most
  approximate tier of all, and is gated hardest, because nothing about it is
  contained in bytes.

## 3. A question arrives

All of this happened before anyone asked. The question is folded by the same
rule as every deposit, and the identity fold names each part by asking the store
as it folds. So perceiving a question is already recognising what of it memory
holds; representation and search begin as one act. A conversation is no
exception: its context is one growing stream, and who spoke which part is told
beside the bytes, never inside the fold.

Recognition returns the question's _sites_: every stored form inside it that
leads somewhere, at whatever offset it stands, byte for byte or under the
equivalence the caller supplies (case and typography, for text), each with its
exact identity. To _lead somewhere_ is to have a continuation or a company, and
it is the one test of what a form can start: one that never led anywhere is
stored, and may be completed by a question that is its beginning, but no
inference sets out from it.

In the example the only site is `Beat Girl`. The rest of the question is not
unknown: pieces of it stand inside stored contexts. But none of them leads
anywhere by itself, so what they say together is still to be read.

## 4. Attention, built on the structure

The sites say what the question contains. They do not say what the question is
_about_, meaning which stored contexts its parts point to together. That is
attention's job, the consensus climb (`attention.ts`).

1. **Regions.** Every node of the question's tree is a region, save a wrapper of
   most of it, and so is every stored form in it, those its cut split included.
2. **Lookup.** A region that is a stored form looks itself up exactly. Any other
   is read by its rarest stored window, or searches by gist, and is weighed on
   the bytes of what it finds, by how much each explains of the other. It votes
   only where what that form leads to holds more of the region than any other
   conclusion does, by more than the one gram two contents may share by chance
   (`gramShare`).
3. **Climb.** Each region climbs the DAG, through parents and containers, to the
   stored contexts it reaches. The climb stops at a named saturation when a node
   reaches more than `√N` of the `N` contexts learnt, because past that point
   reading further cannot discriminate (`saturation.md`).
4. **Weigh by rarity.** A region that reaches `c` of `N` contexts weighs
   `ln(N/c)`. This is inverse document frequency, read over structure.
5. **Agree.** Independent regions add, each part of the question counted once,
   by the vote that weighs it most. They are pooled by the same deduction engine
   the search uses: where the search keeps the lightest of alternative
   derivations, this rule sums them.
6. **Join.** When two regions point to different contexts, the stored whole that
   contains both is sought, by exact junction first, then through halo synonyms,
   then by an imagined whole. Exact joint evidence explains the separate votes
   away.

The output is a set of points of attention: stored contexts where independent
parts of the question agree, ranked.

In the example the climb elects `Beat Girl`. Had only Peter Jackson's question
been taught, `Where was · born?` would be rarer, and the climb would put
`Where was Peter Jackson born?` first. That is a sound proposal and would be a
false answer, which is why a proposal is all attention makes.

Compared with a transformer's attention (Vaswani et al. 2017), which is soft
content addressing over a context window:

- **The keys are stored contexts,** reached by containment across the whole
  memory, not tokens in a window. This is cross-attention, from the question
  into memory.
- **The weights are rarity,** derived and not learned.
- **The votes are absolute.** A softmax must attend somewhere, because its
  weights sum to one. Sema's strongest anchor is only proposed, for the licence
  to judge; any further one counts by what it alone says, above a floor derived
  from `N`, whatever else was asked.
- **Nothing is blended.** Mixing would produce bytes nobody deposited. Attention
  selects, and does not mix.
- **Exact evidence outranks resemblance.** Only exact evidence may explain a
  vote away.

Attention is also spent, not assumed. The climb is the shared analysis the
market defers until no cheaper bound can rule it out (`mechanism-market.md`).

**Why this is the right notion of relevance.** Every judgement of relevance in
Sema divides a population into what it shares (frame) and what varies (filler).
Commonality and discrimination are the two sides of that one cut, and the answer
depends on the population. Sema reads three populations and never confuses them:
the corpus, the cohort of structures aligned to this question, and the
containers of a window (`commonality.md`). The rarity weighting is the graded
form of the cut over the corpus. Attention's deeper role is to _choose the
population_: its points are the cohort the next steps cut.

## 5. From proposals to an answer

What the question holds is now known, and what it may be about is proposed.
Nothing has been said yet.

**Many ways of thinking.** Each grounding mechanism reads the same material
differently:

- `cover` composes the question from its sites and follows their edges, by graph
  search.
- CAST takes two structures the question names, each apart from the other, and
  carries one's structure to the other's thing by where the two stand:
  substitution, redirection, comparison.
- `confluence` intersects what independent anchors establish, or where two
  things' derivations meet.
- `extraction` reads out what stands in the question where a learnt answer stood
  in its own.
- `reference` voices a frame's slot with the asker's bytes, or the answer its
  precedents carry.
- `recall` answers as the stored question it was asked, or by the nearest stored
  forms it asks.
- `prefix-completion` completes a known beginning.
- The ALU computes. Its code lives apart, to show that any mechanism can join.

None knows another exists, and none is preferred beyond the fixed order that
breaks a tie. Each returns candidates that declare what they read, which bytes
of the question they explain and what they did, and what follows judges the
declaration, never who made it.

**One judge.** Near is not asked. Whatever a mechanism read an answer off, one
law says whether the question asks that form: it must say more of it than
against it, beside each rival, or the answer is refused (`licence.md`). The
largest `planet` is no answer about the largest `ocean`. A form the question
asks past is a **premise**: true, wanted, and no place to stop.

**One price.** What is licensed weighs `moves + PASS·unaccounted`, and `PASS`,
charged for each byte of the question left unexplained, outweighs any move
(`cost-model.md`). The price is not confidence. It is how much of the question
remains unaccounted for, so the winner is the reading that explains the most.
When nothing accounts for the question, silence wins, and silence is a
first-class answer. In the example `cover` and `recall` arrive at the same fact,
the director's, by their own ways: one edge followed, and 27 bytes of the
question unexplained, at 1000 each. Being a premise, it wins only the right to
go on.

**One law of motion.** The winner may be extended, step by step, along
succession, and each stretch of the question it left unexplained is asked of the
whole market in turn. A step is admitted only if it moves to structure not yet
consumed, or carries what the question still owes (`closure.md`). Of several
facts a node leads to, the one the question _names_ is taken: the question,
together with the node the step stands on, witnesses one of the contexts that
establish it, or another instance or a licensed use names it (`evidence.md`).
Where it names none, the first hop takes what the most distinct contexts
establish, then the weight of company, then what was taught first. Past it a
step must earn its place: named, telling a part of the question nothing has told
yet, or paying what is still owed. The question owns the inference, so a chain
cannot wander off to a fact nobody asked for.

**Generalization, read and never stored.** When no context is named outright,
what attention and resonance proposed may hold another instance of the question.
Here the example is decided.

`Beat Girl` leads to its director, whom the question names, and that fact is
licensed as a premise only, since the question goes on. The fact holds
`Edmond T. Gréville`, whom two facts continue, a death and a birth, and `born`
is in neither. But `Where was Peter Jackson born?` shares the question's frame
around another thing, and its fact is also established by
`Peter Jackson place of birth`. With the thing cut out, what remains is the
relation as the corpus spells it, `· place of birth`, and Taika Waititi's
question spells it alike. Gréville is put in that place, and
`Edmond T. Gréville place of birth` is looked up by content. It exists, and
leads to Nice. `Where was the` is still unexplained, so it is asked of the
market on its own; it brings back the two questions it was taught in, and the
licence refuses both, for they ask about someone else. Nothing more is owed that
memory could pay, and the derivation closes.

This is anti-unification (Plotkin 1970): keep what two instances share, put a
variable where they differ. What generalizes is the derivation, from a thing to
its answer, and it may be a path of any length (`· father → · father`), replayed
under what every instance's entity on it holds. It is admitted only under three
conditions:

- two instances agree;
- where a relation is read, the variable is a thing the store knows;
- what the corpus files under one filler is not credited to the frame.

Without the third, two people born in Wellington would give an unknown `Zorblax`
the same birthplace (`test/76-reference-binding`): Goodman's (1955) accidental
generalization. Without the first, a coincidence would pass for a rule.

**The same question to three memories** shows the whole judgement at work:

| Questions already answered | Answer                                              | Because                                                                    |
| -------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| two                        | `The place of birth of Edmond T. Gréville is Nice.` | two instances agree on what `born` asks                                    |
| one                        | silence                                             | the question is known to ask past the director, and nothing names the step |
| none                       | `The director of Beat Girl is Edmond T. Gréville.`  | nothing it was ever told shows that `born` asks for anything               |

No setting changed between the rows, and no confidence was compared. What
changed is the evidence, and each answer goes as far as its evidence goes.

## 6. Information leaves

**In stored bytes, and the asker's.** An answer is voiced from what was kept,
from what the asker wrote, put in a place the corpus shows open, or from what
was computed. A form inside it may be said by the asker's own synonym, where the
corpus licenses the swap. There is no other source of bytes. An answer built
around the asker's words can say what no deposit says. It borrows no authority
from any: it is declared as built, stands on what it explains of the question,
and nothing extends it.

**With its derivation.** An answer is a hyperpath in an AND/OR hypergraph whose
axioms are stored nodes (`src/derive/`). Its trace replays byte for byte, and
ties are broken by the order of teaching, never by chance (`determinism.md`). To
contest an answer is to point at the deposit, or the step, one disagrees with.

**And does not come back.** The frame `· place of birth` is not stored when it
is read, and neither is the answer. A conclusion kept as a deposit would be
counted beside what established it, and become evidence for itself; memory would
drift towards what it had already said. So experience is the only teacher. A
correction is one more experience: it erases nothing, and prevails by evidence.
The price is that what was reasoned once is reasoned again.

## 7. Why a memory that keeps everything can still think

Keeping everything has a cost that forgetting would hide: some things come to
lie inside everything. A reader that followed them in full would think slower
the more it knew, and a bar set once would come to mean something else as the
memory grew. Two disciplines answer this.

**Reading stops where it can no longer discriminate.** What reaches more than
`√N` of `N` contexts tells one from another too little to be followed, so every
read of the graph is bounded there, by the store, and every walk names the
saturation that ended it (`bounded-reads.md`, `saturation.md`). The cost of an
answer therefore follows the question; the memory enters it by `√N` at most,
read by read. The same cut that makes thought affordable makes it relevant:
ubiquity is at once what is expensive to read and what says nothing. A stop is
an abstention, never a refutation: not found within the bound is not known to be
false.

**Every bar is measured against the medium itself** (`thresholds.md`). There are
three sources of scale:

- `D`, the dimension, fixes **chance**: random vectors meet at `1/√D`, so a
  resemblance counts at `3/√D`, and two halos share a concept at `0.5 + 0.5/√D`;
- `W`, the window, fixes the **quantum of perception**: below it, an overlap of
  bytes is an accident;
- `N`, the experience, fixes **commonness**: what is rare among ten contexts is
  not what is rare among ten million.

Beside them stand two bars with no scale at all: a majority is more than half,
and a pattern takes two instances. The bars on `N` move with the memory, so none
expires as it grows. And with nothing fitted, a wrong answer indicts a law,
never a parameter.

## 8. The path, seen whole

| Step              | What it adds                                   | It may                        |
| ----------------- | ---------------------------------------------- | ----------------------------- |
| bytes, fold       | one tree per stream, cut by content            | decide identity               |
| DAG, edges        | identity, parthood, succession, commonality    | decide                        |
| gist              | nearness of form                               | propose                       |
| halo              | nearness of use                                | propose; carry a hypothesis   |
| recognition       | what of the question is known                  | decide what is there          |
| attention         | where the question's parts agree; a population | propose                       |
| mechanisms        | readings of the same material                  | offer candidates              |
| licence           | whether the question asks what was read        | decide what may be said       |
| price and closure | what remains unexplained; what may follow      | decide what is said, and when |

The six invariants (`AGENTS.md`) are the principle held at every step. None is a
separate wish:

- **Exact decides, approximate proposes.** To decide on a resemblance is to
  decide on what was not kept.
- **Derived thresholds.** A tuned number is knowledge that no deposit gave and
  no trace shows.
- **Determinism.** If chance could choose, the answer would not follow from what
  was given.
- **One cost currency.** With two, some rate between them would have to be
  invented, and it would decide.
- **Bounded reads.** Keeping everything is only possible if not everything is
  paid for each time.
- **Inference isonomy.** Evidence answers the question. If who found it
  mattered, something other than evidence would.

Representation, search and reasoning are separate modules, but not separate
ideas. One fold serves deposit and question. One identity serves every lookup.
One judge and one price serve every mechanism. One law admits every step. What
finds never establishes, and what establishes was given.

## 9. Where the ideas come from, and where Sema departs

Most parts of the path have a known ancestor. The departures are mostly
consequences of the one principle. The table places the parts; it does not
establish priority, which a paper has to check for itself.

| Known idea                                                                                  | Here                  | Departure                                                                                                 |
| ------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| content-defined chunking (Muthitacharoen et al. 2001), hash trees (Merkle 1987)             | the fold, the DAG     | one hash cuts every level, and shared subtrees serve as the units of meaning, not only of storage         |
| vector-symbolic architectures (Plate 1995; Kanerva 2009)                                    | gist, halo            | the vector proposes and holds no content; it does not depend on the tree it was folded in                 |
| distributional semantics (Harris 1954), min-wise sketches (Broder 1997)                     | halo                  | company is counted by identity of constituents, in one pass, with no objective to fit; it never testifies |
| quantized vector search (Gao & Long 2024)                                                   | the indexes           | an estimate puts forms forward; bytes order and judge them                                                |
| term rarity (Spärck Jones 1972)                                                             | the climb's weights   | read over contexts reached through structure, at every scale, with no list of words                       |
| attention (Vaswani et al. 2017)                                                             | the climb             | absolute votes over the whole memory; selects, never blends                                               |
| retrieval-augmented generation (Lewis et al. 2020)                                          | proposal, then answer | what is retrieved is judged by a law and voiced as stored; no generator writes over it                    |
| lightest derivation (Knuth 1977; Felzenszwalb & McAllester 2007)                            | search, market, votes | the weight is the question left unexplained, not a probability; the same engine pools evidence            |
| anti-unification (Plotkin 1970), structure mapping (Gentner 1983)                           | instances, CAST       | the abstraction is made at question time, checked by content, and discarded                               |
| episodic and semantic memory (Tulving 1972), complementary systems (McClelland et al. 1995) | record and halos      | no transfer from one to the other: the statistic never replaces the record                                |

## 10. What it claims, and what would refute it

The thesis behind the whole path is this: **a memory that keeps everything
exactly, finds approximately and decides exactly can answer, generalize and stay
silent without learning a single parameter.** It divides into claims that can be
tested apart, and a study of Sema can start from any row.

| Claim                                                                                                                                  | Refuted by                                                               | Seen in                                 |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------- |
| Identity needs no position: a content is cut alike wherever it stands (99% of cuts against 14.3%)                                      | cuts that drift with what stands before them                             | `test/59`, `test/63`                    |
| A vector can be a function of the bytes alone, whatever tree composed it                                                               | two groupings of the same bytes with different vectors                   | `test/191`                              |
| Kinship of use needs no training objective, only company read by type (by token, the best sibling meets at 0.146 under a bar of 0.516) | synonyms sharing constituents that meet no better than strangers         | `test/76-type-level-company`, `test/77` |
| The work of an answer follows the question, not the memory; only the ranking of index clusters grows                                   | reads or search steps that grow in proportion to `N` for the same answer | `test/14`, `test/119`                   |
| Relevance needs no learned weight: rarity over structure, counted once per part, elects the subject                                    | subjects elected by frame rather than by what discriminates              | `test/17`, `test/87`                    |
| The unexplained question is enough of a price: no confidence is needed to choose                                                       | licensed answers that explain more and are wrong more often              | `test/04`, `test/33`                    |
| A relation can be read from two instances when it is asked, and never stored                                                           | the same accuracy when the instances' answers are scrambled              | `test/155`–`158` (control: `157.9`)     |
| Whether a fact answers can be judged by one law, blind to who proposed it                                                              | a mechanism whose candidates need a judge of their own                   | `test/160`, `test/190`                  |

The pins show that the laws hold where they were tried, on small worlds built to
isolate them. How far each holds over a large and natural corpus is an empirical
question, and the one that matters most.

## 11. Where the path ends, and what it invites

**What it cannot do,** as things stand:

- **Follow a paraphrase no deposit shows.** Where no instance and no converging
  context attests it, only use crosses it, approximately.
- **Notice a word it was never told.** What no deposit holds asks nothing it can
  hear, so it may answer the part it knows. Asked
  `Where was the director of film Beat Girl laid to rest?`, the memory of the
  example hears `Where was`, which it knows from two questions about birth, and
  answers Nice.
- **Tell a coincidence that is repeated.** Two misleading instances weigh as
  much as eight true ones.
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
  for each other in every stored frame — Leibniz's substitution _salva veritate_
  — would be one referent. The licence reads that standing for a transfer; as
  identity it would be aliases (`Clara Novello`, `Clara Anastasia Novello`).
- **Imagination as hypothesis.** Binding stored parts proposes wholes never
  seen, and today it only joins regions. Proposals made this way, then checked
  by content, are abduction with a guaranteed verifier.
- **Richer company.** The halo has two seats, _what it led to_ and _what led to
  it_. A role (`role.ts`) reads a third at question time, where a span stands
  among its windows; it only refuses canonical twins so far. What else would it
  let attention see?
- **Derived abstraction.** A relation read off its instances is found again for
  each question. Could it be kept as an index is, rebuilt from the base and
  never counted as evidence, so that thinking left a trace without testifying?
- **Other streams.** Whatever has a reading order that preserves locality can
  enter by the same path.

## References

Broder (1997), "On the resemblance and containment of documents", _SEQUENCES_ ·
Felzenszwalb & McAllester (2007), _JAIR_ 29 · Gao & Long (2024), "RaBitQ",
_Proc. ACM Manag. Data_ 2(3) · Gentner (1983), _Cognitive Science_ 7(2) ·
Goodman (1955), _Fact, Fiction, and Forecast_ · Harris (1954), "Distributional
structure", _Word_ 10 · Kanerva (2009), _Cognitive Computation_ 1(2) · Knuth
(1977), _Information Processing Letters_ 6(1) · Lewis et al. (2020),
"Retrieval-augmented generation", _NeurIPS_ · McClelland, McNaughton & O'Reilly
(1995), _Psychological Review_ 102(3) · Merkle (1987), _CRYPTO_ ·
Muthitacharoen, Chen & Mazières (2001), "A low-bandwidth network file system",
_SOSP_ · Plate (1995), _IEEE TNN_ 6(3) · Plotkin (1970), _Machine Intelligence_
5 · Spärck Jones (1972), _Journal of Documentation_ 28(1) · Tulving (1972),
"Episodic and semantic memory", in _Organization of Memory_ · Vaswani et al.
(2017), "Attention is all you need", _NeurIPS_.
