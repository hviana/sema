# One scale law for position and content

Successor of [NOVELTY.md](NOVELTY.md); scripts in `kern7/`. Sections 1 to 6 are
**exploratory**: development data, one draw or a few seeds. Section 7 freezes the
fold, which is the one in `src/position.ts`; section 8 measures it in the engine.

Four faults were left: the weight, content at a single scale (4 bytes, all or
nothing), a magnitude that says only the length, and a ceiling (the fold is a
compressed count of common 4-grams).

```
g = Σᵢ νₘ(i) · R(i) · Cₘ(bᵢ₋₁ … bᵢ₋ₘ₊₁) · v(bᵢ)       on the planes of gram length m
νₘ(i) = 1 if the m-gram ending at i has not occurred in the last λ̄ bytes, else 0
```

`m` is log-uniform over 2, 4, 8, 16 as `λ` is log-uniform over `W … W⁵`; lengths are
interleaved, so each sees every wavelength.

* **Weight.** A unit enters whole or not at all: every operator is orthogonal, no
  scalar is left. No gram repeats within the mean wavelength, so no coherent sum
  builds up. `ν` reads `λ̄ + m` bytes back, so an edit changes only units within
  that reach, and a border of that size should compose exactly as before (argued
  from NOVELTY section 4, *not implemented*: the engine copy folds each node from
  its bytes).
* **Content** now has the scale law of position.
* **Magnitude.** `‖g‖²` counts what is new.

## 1. The exact measure, no vectors (`ker.mjs`, `ker2.mjs`)

Top-1 among 150 or 100 strings, half of them near twins, heavy damage (25% and 40%
substituted, 25% inserted or deleted, mixed, middle 30%, blocks swapped), eight
kinds of content, two seeds.

| measure | run 1 | run 2 |
| --- | --- | --- |
| 4 bytes, `1/√N`, position (NOVELTY) | 83 | 84 |
| 2–16, `1/√N` | 88 | – |
| 2–16, `1/N` | 89 | 89 |
| **2–16, new only** | – | 90 |
| 1–32 / every length 2…16 / 3, 6, 12 (`1/N`) | – | 89 / 90 / 89 |
| 4-gram counts | 79 | – |
| 4-grams, `1/N`, no position | – | 81 |
| 2–16-grams, `1/N`, no position | – | 87 |
| edit distance | 81 | 81 |

The ceiling of one scale is real and is lifted, in every kind of content. Which
scales, and which weight at or above `1/N`, hardly matters. **The simple
alternative rises with it**: 2–16-grams without position are three points behind
(level on text, 57 against 69 on two symbols). They are the control from now on.

## 2. Magnitude (`mag.mjs`, 1,000 bytes)

`‖g‖²/n`: constant 0.01, period 8 0.02, period 150 0.14, half dashes 0.40, code
0.66, two symbols 0.77, English 0.78, random 0.99. Rank correlation with the
deflated size over eleven contents: 0.85 (`1/N` 0.82; NOVELTY −0.35; original
−0.17, which is constant by design). It is not compression: two symbols deflate to
0.20.

## 3. The vector, D = 1,024

Right / best unrelated cosine, 8% substituted (`margin.mjs`):

| | original | NOVELTY | 2–16 new |
| --- | --- | --- | --- |
| two symbols, 90 B | 0.72 / 0.62 | 0.98 / 0.95 | 0.74 / 0.44 |
| JSON, 600 B | 0.13 / 0.11 | 0.81 / 0.55 | 0.53 / 0.21 |
| English, 90 B | 0.28 / 0.14 | 0.76 / 0.19 | 0.62 / 0.18 |

Prices (`spec.mjs`, 5% substituted, 2,000 B): English 0.85 → 0.70, JSON 0.85 → 0.62
(under the 0.65 asked), period 37 0.88 → 0.24. The last follows from the
definition: 37 bytes of content, a hundred edits. With `1/N` it is 0.62, and JSON
0.67.

**Noise takes the gain back.** Top-1 with vectors (`retr.mjs`, 120 strings, three
seeds): NOVELTY 81, 2–16 new 75, 2–16 `1/√N` 78, 2–8 new 80, original 22; set of
2–16-grams 87.

## 4. Propose and decide (`recall.mjs`, 1,000 strings)

| proposer | top-1 | right one among 24 | then the exact measure decides |
| --- | --- | --- | --- |
| original | 17 | 36 | 34 |
| NOVELTY | 76 | 95 | 85 |
| 2–16 new | 67 | 93 | 84 |
| 2–8 new | 74 | 95 | 85 |
| set of 4-grams | 76 | 88 | 79 |
| set of 2–16-grams | 84 | 97 | 86 |

As a proposer the new folds are near the exact tool and the original misses two
in three. The kernel then has two uses: its feature map proposes, its exact value
on the stored bytes decides. Which of the new folds proposes matters little.

## 5. In the engine: no gain yet

`f6.mjs`, 60 facts, one seed per kind, 96 questions, right answers:

| | original + rules | NOVELTY | 2–16 new | 2–8 new |
| --- | --- | --- | --- | --- |
| Spanish | 84 | 84 | 85 | 84 |
| English | 72 | 76 | 75 | 77 |
| records | 83 | 85 | 87 | 86 |
| two symbols | 38 | 76 | 34 | 34 |

The last row was traced (`trace.mjs`). For strings of 90 bytes the identity bar is
0.969. NOVELTY scores the edited question 0.97–1.00 and strings never seen up to
0.95; it wins by crossing the bar. 2–16 new scores 0.71–0.94 against at most 0.57,
finds the right string 12 times in 12, and does not cross it, so the engine
assembles an answer from fragments. All three answer 12 of 12 strings never seen.
The bar was derived for the original fold; a kernel fold's own law (expected cosine
against bytes changed, and the best of unrelated ones) is a different one.

## 6. Noise and stability: what was a choice and what is a limit (`kern8/`)

**Setting kept: lengths 2, 4, 8 (`W/2, W, 2W`) and weight `1/N`.** It was chosen on
the sweep `retr.mjs` (seeds 41, 42) and checked on new seeds (51–54, `conf.mjs`,
768 questions per system). Similarities at 2,000 B, 5% substituted (`stab.mjs`):

| | top-1, new seeds | English | JSON | period 37 | false, JSON | false, two symbols | `‖g‖²` against deflate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NOVELTY (4, `1/√N`) | 81 | 0.84 | 0.85 | 0.87 | 0.55 | 0.95 | −0.35 |
| 2–16 new (sections 1–5) | 76 | 0.67 | 0.62 | 0.21 | 0.13 | 0.46 | 0.85 |
| 2–8 new | 80 | 0.76 | 0.73 | 0.28 | 0.16 | 0.50 | 0.98 |
| **2–8, `1/N`** | 81 | 0.81 | 0.77 | 0.69 | 0.28 | 0.65 | 0.95 |

(false: rms cosine of unrelated inputs.) Against 2–16 new: +5.3 ± 1.0 points over
the eight kinds, all positive. Against NOVELTY: +0.3 ± 1.6, a tie, +10 on two
symbols and −2 to −3 on several others. So the loss reported in section 3 was the
sixteen-byte scale and the all-or-nothing weight, not the design. The price: the
weight is a scalar again. `2–8 new` keeps pure orthogonal operators and gives up
repetitive input only.

**Limit 1: noise.** Two unrelated strings have rms cosine `1/√D`: measured 0.0436,
0.0301, 0.0232, 0.0160 at D = 512 … 4,096 against 0.0442, 0.0313, 0.0221, 0.0156,
the same for one scale, three, four, a ±1 alphabet, and an independent random
vector per gram (`noise.mjs`). The Welch bound says no code with many more grams
than dimensions has a smaller rms. What separates the vector from its exact kernel
is this: 2–16 new gives 76, 78, 82, 85 at D = 1,024, 2,048, 4,096, 16,384 (exact:
about 90 on other seeds). Only D, or deciding on the bytes, removes it.

**Limit 2: stability.** A gram of `m` symbols survives an edit rate `e` with
probability `(1−e)^m`, so on content that does not repeat the similarity is the
mean of that over the lengths: 0.71 for 2–16 and 0.79 for 2–8 at 5%, measured
0.67–0.72 and 0.76–0.81 on English. The same `m` makes a chance match of rate
`2^(−hm)` at `h` bits per symbol. Lower `m` is more stable and less specific:
there is no third way with exact symbols. Gapped contexts were tried: better on
substitutions, worse on insertions, 78 in all.

**In the engine** (one seed per kind, 96 questions; right answers, original +
rules / NOVELTY / 2–8 `1/N`): Spanish 84 / 84 / 85, English 72 / 76 / 76, French
72 / 79 / 77, records 83 / 85 / 86, phrases 81 / 86 / 86, two symbols 38 / 76 / 38
(section 5: the bar, not the vector).

## 7. The decisive step, frozen before any unseen text was read (`kern9/`)

The fold is frozen: lengths 2, 4, 8, weight `1/N`. The engine changes at two points
(`dec18.patch`), and the change is the same whatever proposes.

* **The vector proposes, the bytes decide.** The one read of the whole question
  (`Precomputed.resonance`) keeps its 24 proposals and orders them by the exact
  kernel on the bytes, as the fraction of the question's own content a form holds.
* **The bar is the old tolerance read in this geometry.** `reachThreshold` allows
  half a window's share, 1/8 of the symbols, to differ. With each symbol changed on
  its own that leaves `(7/8)^m`, mean 0.565 over 2, 4, 8. It is asked *above the
  background*: `(s − b)/(1 − b)`, `b` the middle proposal's score, because what the
  neighbours share is a template or chance. A form named this way must also pass
  the refusals the engine already has for a swapped part (`otherInstance`,
  `unlicensedSwap`).

What development data showed. The advantage of NOVELTY on two symbols was the
*reach* bar, not the identity bar as section 5 says. Decision alone (`dec.mjs`, 200
facts): 5% substituted is recognised 98% of the time (21% with the old 7/8 on the
same kernel) and an unrelated question is taken 5% of the time. A question with one
word swapped is taken 98%: **geometry cannot tell a swapped word from damage**; only
the store's own evidence can, hence the refusals. Without them silences on a
swapped word fell from 11 to 6 of 80; with them 13. A margin of one symbol between
the first two was tried and dropped (−15 points, little gained).

**Arms.** A original; B original + the earlier rules; M the new fold, same rules;
Bs, Is, Ms: B, an exact index of 2, 4, 8, 16-grams as the only proposer for the
whole question, and M, all three with the change above.

**Data.** Twelve sources never opened before (six manuals, six languages), 300
facts, 12 questions per kind of damage, two seeds. Unanswerable questions on the
same sources. Six synthetic regimes and two-fact questions, six seeds. Unit: a
source, or a seed. (Amended before any result was read: Latvian, 29 usable sentences,
was replaced by Ukrainian.) Test: exact sign flip, two-sided, `fin.mjs`.

**Criteria.**
1. The fold is worth replacing if, on sentences, Ms − Bs > 0 **and** Ms − Is > 0,
   both p < 0.05; false answers to unanswerable questions no more than 2 points
   above Bs; and no synthetic regime more than 5 points below Bs.
2. The decision is worth keeping, whatever the fold, if Bs − B > −1 on sentences,
   > 0 with p < 0.05 on two symbols and on DNA, and false answers rise by at most 2.
3. Otherwise the present fold stays.

### Result of the frozen evaluation (`ev/final.txt`)

| right % (false %) | A | B | Bs | Is | M | Ms |
| --- | --- | --- | --- | --- | --- | --- |
| sentences, 300 facts | 74.0 (19.4) | 82.0 (13.0) | 82.0 (13.2) | 82.8 (12.6) | 83.7 (11.8) | 83.7 (12.2) |
| two symbols | 38.0 | 38.9 | 72.2 | 78.1 | 43.4 | 78.3 |
| DNA | 36.8 | 49.3 | 75.9 | 80.9 | 52.4 | 80.6 |
| records | 79.7 | 89.2 | 89.2 | 92.0 | 92.4 | 92.4 |
| phrases | 62.7 | 83.3 | 83.7 | 87.3 | 87.2 | 87.2 |
| sines | 89.6 | 92.9 | 93.9 | 93.8 | 92.9 | 93.8 |
| grids | 67.7 | 70.8 | 74.5 | 75.7 | 72.4 | 75.0 |
| two facts | 64.8 | 63.4 | 63.4 | 63.9 | 65.3 | 65.3 |
| unanswerable: answered | 78.3 | 78.4 | 77.1 | 78.8 | 78.0 | 79.1 |

Ms − Bs on sentences +1.7 ± 0.6 (p 0.016); Ms − Is +0.9 ± 0.3 (p 0.033). False
answers to the unanswerable, Ms − Bs: +1.997 against a limit of 2, p 0.019 (against
B +0.7, p 0.47). **Criterion 1 is met by the letter and by one question in 1,152.**
Criterion 2 is met: Bs − B 0.0 on sentences, +33 on two symbols, +27 on DNA (both
p 0.031, the least six seeds allow), unanswerable −1.3.

Margins this thin do not carry a replacement. **Replication, fixed before it runs:**
twelve further unopened sources (`corp10.mjs`), seeds 41 and 42, arms B, Bs, Is, Ms,
unanswerable questions doubled, criterion 1 unchanged on sentences and unanswerable
questions, judged on the replication alone.

### Result of the replication (`ev/replication.txt`): criterion 1 fails

| right % (false %) | B | Bs | Is | Ms |
| --- | --- | --- | --- | --- |
| sentences | 80.3 (12.5) | 80.5 (13.0) | 81.4 (11.8) | 82.2 (12.1) |
| unanswerable: answered | 78.8 | 77.1 | 78.3 | 79.3 |

Ms − Bs +1.7 ± 0.5 (p 0.007), as before. Ms − Is +0.7 ± 0.4, **p 0.082**. False answers
to the unanswerable, Ms − Bs **+2.2** ± 0.5 (limit 2). Both parts the first run passed by
a hair fail here. Criterion 2 holds again: Bs − B +0.2 on
sentences, −1.7 ± 0.6 (p 0.004) on the unanswerable.

### One law instead of three rules (written while the replication ran, its results unread)

The suite showed what the frozen decision breaks: beyond failures of the laboratory
copies and of the earlier rules, four contracts. A blank query was answered, and
where two stored forms are nearly tied and the question lacks exactly what tells
them apart, one was picked. One law replaces the bar, the background and the tie
rule. For the form `x` named and every rival `y` the vector proposed that leads
elsewhere, with unit features:

```
⟨q, x − y⟩ ≥ mean (7/8)^m · ⟨x, x − y⟩        and, with no rival,  ⟨q, x⟩ ≥ mean (7/8)^m
```

*Of what tells `x` from `y`, the question holds what the tolerance would leave.* An
unrelated `y` gives back the background rule; a near twin gives the ambiguity test.
Offline (`dec2.mjs`, 200 facts, a third of them twins): 5% substituted 92%
recognised (frozen rule 98), a swapped word wrongly taken 87% (98), two words 71%
(83), unrelated 2% (5). Three of the four contracts hold again. The fourth
(`test/14`, "a further topic never nests") asks a meaningless string of 1,024 bytes
and needs the engine to answer it with two unrelated facts; it now says nothing.
The test was left as it was for these runs.

**Confirmation, fixed before it runs** (`one.sh`, `dec19.patch`): all 24 sources,
new seed 51, five synthetic regimes, seeds 51–56, arms B, B4, I4, M4. Criterion 2 is
judged on B4 − B. Criterion 1 on M4 is reported beside the replication's.

## 8. In the engine

The owner of the project chose the new fold as the base the engine is to be built
on; what was measured above is the fold fitted into an engine written for another
one. The confirmation run of the single law was stopped to implement it and has
no result. `src/position.ts` composes with a bounded border (any grouping of the
same bytes agrees to 1e-6), `src/kernel.ts` decides, the tree is grouped by the
same keys as before. One check, seed 61, 100 facts, 96 questions each, right answers:

| | original | lab, earlier rules | engine now |
| --- | --- | --- | --- |
| six texts (576) | 430 | 474 | 482 |
| two symbols | 33 | 32 | 71 |
| DNA | 33 | 38 | 71 |
| records | 79 | 92 | 91 |

Same sources as the first evaluation, one new seed: a check of the port, not new
evidence. Against the original, deposits cost about 40% more time, answers the same.
