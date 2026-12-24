# One scale law for position and content

Successor of [NOVELTY.md](NOVELTY.md); scripts in `kern7/`. **Exploratory: development
data only, one draw or a few seeds, nothing frozen, nothing adopted.**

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

## 6. Open

1. `2–8` or `2–16`, `new` or `1/N`: undecided, a trade between noise, invariance on
   repetitive input and magnitude.
2. The identity decision derived from the kernel, or taken on the bytes.
3. Composition with a bounded border, checked against the definition.
4. Then a frozen evaluation on unseen texts, with the set of 2–16-grams as control.
