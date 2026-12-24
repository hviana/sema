# Gradualness in the operator's spectrum — a fold that is compositional, graded and tree-independent

Status: **the fold works in the laboratory; it is not integrated.** `src/` is
unchanged. [LIMITS.md](LIMITS.md) showed that commuting *permutations* cannot be
graded without paying noise. That limit belongs to filtering the metric; it does
not hold when the gradualness is in the spectrum of the position operator itself.
It has a cost of its own on repetitive content (N3) and on short spans (§3), and the
engine's consumers assume the old geometry (§5). An independent adversarial review
corrected this note; §7 lists what it changed.

## 1. The mechanism

    g(b) = Σᵢ R(i) ρ(bᵢ₋₁) ρ(bᵢ₋₂) … ρ(bᵢ₋ₖ) v(bᵢ)

- `ρ(c)` is an affine map of the coordinates, `x → a_c x + z_c (mod D)`: a
  permutation, invertible, non-commuting. The bytes just before a byte bind it.
- `R(i)` rotates plane `h` by `i/λ_h`. Half of the planes count bytes from the left
  end, half from the right. `λ` is log-uniform over `[W, W⁵]` = 4…1024.
- The context grows with the scale: `k` = 2 for λ<16, 3 for λ<128, 4 above.
- A 4-gram that already occurred in the last `W²` bytes goes to a reserved eighth
  of the planes, whose angles are uniform over `[0, π]`.

A node's state is its raw gist, its length and at most 20 bytes at each border.
A parent is computed from the states of its children: rotate each child, then
correct the units whose context crosses the border. The comparison is the plain
cosine. **One elementary operator changes**: positions are plane rotations, not
permutations. §2, N2 says why that is needed.

The Knife is untouched. It still decides which nodes exist; it no longer decides
the vector: any tree over the same bytes gives the same gist (measured difference
in the engine: 7·10⁻⁸, float32 rounding).

## 2. What is proved

`κ(t) = tr R(t)/D`, the similarity left after a displacement `t`.

**N1 — for distinct units, gradualness costs no noise when it is in the operator.** Let
the units of a text be mutually independent isotropic vectors, and `h` any fixed
vector. Every `R(o)u` is isotropic, so `E⟨g,h⟩² = E|g|²·|h|²/D`, whatever the
correlation between addresses. The bound `σ² = (1/D)Σκ²` of LIMITS T3 is for a metric
`M = FᵀF` applied to uniform-spectrum transports: `F` discards dimensions, a
non-uniform choice of angles does not. Measured on random bytes: noise·√D = 1.08 (HEAD
1.01). *The hypothesis matters.* Units that repeat inside a text, or that two texts
share, are outside it: see N3 and §3.

**N2 — powers of one permutation cannot do this.** For powers of one permutation `κ(t)` is the
fraction of coordinates on cycles whose length divides `t`. So `κ(1)` is the fraction
of fixed points, and those stay fixed for every `t`: `κ(t) ≥ κ(1)`. Gradual at one
step means a floor at all distances. Orthogonal maps are the relaxation.

**N3 — the price is the norm of repetitive content.** For a unit repeated `n` times,
`E|g|² = nκ(0) + 2Σ_{t<n}(n−t)κ(t)`. If this equals `n` for every `n`, then
`κ(t) = 0` for every `t ≥ 1`. So, with a context of bounded length and one position
operator for all units, an exact `|v| ∝ √len` on *all* content forbids any
gradualness. Routing repeated grams to `κ ≈ 0` planes protects only periods up to the
window, 16 bytes. Beyond it the excess norm returns: `|g|/√len` = 2.6 at period 20, 2.1
at 32, 1.6 at 64 (400 B, `kern3/v1.mjs`); HEAD stays at 1.0. Any finite window has this.

**N3b — repetition also costs noise, whatever the spectrum.** If a stream repeats with
period `p`, `m` times, then `g = A·u` with `A = Σ_{j<m} R(p)^j`, and the noise against an
unrelated vector is `tr((AᵀA)²)/tr(AᵀA)²`. When `κ(pj) = 0` for all `j` this is
`(2m/3)/D` for large `m`: 0.18 for `m = 50`, D = 1024, against 0.03 for a text of
distinct units. It holds for every position operator that is a power of one map,
which is what independence of the tree imposes here. The reserved eighth makes short
streams worse (0.23 at `m = 12`, against 0.09 with all planes; `kern3/v2.mjs`). Measured
between unrelated streams of 400 B: rms 0.32, 0.30, 0.24 at periods 8, 12, 16, maximum
0.83; HEAD 0.03–0.05, maximum 0.17. HEAD escapes because its address is not a function
of the offset, which is also why it is not tree-independent.

**N4 — an isolated edit costs `k+1` units** in a plane of context `k` (3 to 5 here), fewer
in the last `k` bytes; it can also change the routing of a later repeated gram. A
substituted fraction ε leaves about `(1−ε)^(k+1)`.

**N5 — what `k` must be (a model, not a theorem; it assumes independent bytes, and real
text shares 4-grams far more often than that; on DNA it asks for 7–8, the fold uses 5).** Two unrelated texts whose bytes
match with probability `p` share a unit with probability about `p^(k+1)`; units
within λ add coherently, so the background is about `λ·p^(k+1)`. Keeping it under
`1/√D` asks `k+1 ≥ log(λ√D)/log(1/p)`. With `p ≈ 0.1` (text) this gives the
2, 3, 4 used above. A context transport that only partly decorrelates (fraction `f`
kept) lowers the background by `log(p+(1−p)f)/(1−f)` per unit of cost, best at
`f = 0`: partial supports do not help here.

**N6 — HEAD, for comparison.** Its cuts read 4 bytes, so an edit creates or removes a
level-ℓ cut at a rate ∝ 4^−ℓ and disturbs a region ∝ 4^ℓ: a constant number of bytes
*per level*, and its address is the product over all levels. Hence 0.15–0.2 after 5%.

## 3. What is measured

New seeds, dimensions and byte types (the code passages come from the same `src/` used in
exploration; `kern3/a4.mjs`; 400 B; 150 texts and 5
hard negatives per target: halves swapped, blocks shuffled, half replaced, 30% noise).
HEAD here is HEAD+Householder.

| recall@1               | HEAD      | new       |
| ---------------------- | --------- | --------- |
| 5% substituted         | 0.54–0.79 | 1.00      |
| 20% substituted        | 0.04–0.42 | 1.00      |
| 5 insertions           | 0.79–1.00 | 1.00      |
| 10% prepended          | 0.67–0.96 | 1.00      |
| first 30% removed      | 0.42–0.71 | 1.00      |
| only the middle 60%    | 0.21–0.42 | 0.71–1.00 |

Ranges over code, random, sensor, DNA-like, record and random-walk bytes at D=1024,
and code at D=256, 512, 2048. Cosine after 5% substitutions: 0.81–0.87 (HEAD
0.28–0.46).

**Most of that recall does not need this fold.** Hashed bags on the same battery at
D=1024 (the review's; byte types above, code on two seeds):

| recall@1            | new       | bag of 4-grams | bag of 3-grams + coarse position (64 B) |
| ------------------- | --------- | -------------- | --------------------------------------- |
| 5% substituted      | 1.00      | 0.83–1.00      | 1.00                                    |
| 20% substituted     | 1.00      | 0.58–0.88      | 1.00                                    |
| first 30% removed   | 1.00      | 0.96–1.00      | 0.96–1.00                               |
| only the middle 60% | 0.75–1.00 | 0.96–1.00      | 0.42–0.54                               |

Local context plus a coarse position explains the recall. What the fold adds is that the
position is graded at every scale, and that it is the same linear, compositional state
the engine binds with. The bags fail as a metric of order: swapped halves score
0.99–1.00 in the plain bag and 0.32–0.83 with position, against 0.19–0.33 here.

What gets worse:

- background between different texts is a floor of the content, not `c/√D`: on code 0.06 to
  0.10 depending on the sample, nearly the same at D=1024 and 2048 (HEAD 0.03–0.05); on
  DNA 0.16–0.20 (HEAD 0.10–0.12);
- texts that share a template are close: independent JSON records with the same keys 0.65
  (HEAD 0.03). They do agree on 74% of their bytes in place, so the similarity is real,
  but any absolute bar has to know it. CSV rows that agree on 29% stay at 0.01; the
  review's, with more in common, reached 0.76;
- periodic streams: N3 and N3b;
- texts whose halves are swapped stay at 0.18–0.37 (HEAD 0.09–0.16), and shuffled blocks at
  0.30–0.51 (HEAD 0.08–0.22);
- a one-byte difference in a *short* span costs `k+1` units, not one: `capital` /
  `capitol` in a 30-byte question 0.88 (HEAD 0.97). Alone: `cat`/`bat` 0.06 (HEAD 0.76),
  `Paris`/`Maris` 0.26 (0.80), `capital`/`capitol` 0.74 (0.88);
- reading a byte back with its exact address (4 texts per length, two seeds, HEAD → new):
  32 bytes 0.99–1.00 → 0.85–1.00; 64 bytes 0.91 → 0.78–0.81. The reader skips the
  reserved planes, which explains part of it;
- perception costs 4.3 to 4.8 times more (400 B: 1.1 → 4.9 ms);
- +1 on *every* byte gives 0 in both folds: the alphabet bounds it (0.35 between siblings).

## 4. What was tried and refuted

- **Seats of partial support on HEAD's tree**: graded, but unrelated texts rise to
  0.14 (three quarters of the coordinates moved) and 0.43 (half).
- **HEAD's cells as the context**: an edit costs one unit, but unrelated 40-byte texts
  rise to 0.26–0.39.
- **Context read at a coarser grade of the alphabet** (the old Knife's idea): unrelated
  low-entropy streams reach 0.97.
- **Positions counted from content landmarks**: better under large shifts, worse under
  substitutions, twice the state; +0.07 at most over the scaled context.

## 5. In the engine

Copy of the engine, same Knife, same thresholds, `test/148` green. `test/63`: 25 of 26
with its neighbours; `lowent` trail 0.793 against 0.81
(other draws of the alphabet fail on `sparse`, 0.66–0.83 against 0.84). Two of its "unrelated" ceilings
are also exceeded, by pairs that are in fact related: two ramps that share 88% of
their 4-grams, sparse streams with 82% of bytes equal in place.

Two earlier parameterisations failed 16 and 21 of 936 tests; the full suite was not run
on the final form. On the 16 most sensitive files HEAD fails 3.8 tests per draw of the
alphabet, the earlier forms 12.6 and 12.8, the final form 12.75: the last changes of the
fold bought nothing here. Nine tests fail in all four draws of the final form. HEAD
passes five of them under all 5 of its redraws, and fails the other four in 1 to 3 of 5,
so for those the suite's dependence on its alphabet is part of the cause. The causes
found:

- the identity bar prices one foreign byte as one unit (N4 makes it `k+1`);
- the consensus climb pools regions as independent evidence; graded similarity makes
  their errors agree, and it answers where silence is due;
- a predecessor is chosen by resonance among texts unrelated to the question: HEAD's
  background of common letters happened to favour the longer one.

Rewriting the identity bar as `1 − 2W/len` was tried and **refuted**: stored facts that
differ in one name merge, and exact questions get wrong answers.

End to end (`kern3/f1.mjs`, 60 exchanges, seeds 1, 2, 7, 42, 192 questions with typing
errors): 143 right and 7 wrong with HEAD, 146 right and 3 wrong with the new fold. A tie:
the gain of the fold does not reach the answers.

## 6. The floor on HEAD's fold, four treatments

`Q = I − uuᵀ` commutes with every permutation, so with a fixed tree projecting the
gist when it is read equals projecting the alphabet: measured `1 − cos` 10⁻¹⁴, and
10⁻⁵ to 10⁻⁷ if the alphabet is then renormalised. They differ only in what else moves.
(`kern3/p1.mjs`, unrelated texts of 4 kB.)

| treatment                    | floor D=1024 | D=128 | largest change in the alphabet's Gram (D=1024) | full suite |
| ---------------------------- | ------------ | ----- | ----------------------------------------------- | ---------- |
| HEAD                         | 0.126        | 0.182 | 0                                               | 0          |
| projection when read         | 0.053        | 0.072 | 9·10⁻³                                          | 5          |
| projection of the alphabet   | 0.053        | 0.072 | 9·10⁻³                                          | 3          |
| Householder                  | 0.053        | 0.070 | 7·10⁻⁹                                          | 5          |

Projection when read leaves the alphabet, the interior gists and the tie-break
untouched. Of its five failures three compare a root with a normalised interior node,
which this treatment changes by definition; one is throughput, on a loaded machine; one is a
fusion test that HEAD itself fails under 3 of 5 redrawn alphabets. The band fold needs
none of them: no rotation used has eigenvalue 1.

## 7. What the independent review changed

It found three false statements in the first version of this note: that HEAD passes
all nine systematic failures under every redraw, that gradualness costs no noise in
general, and that routing avoids the norm problem. It also found what the note did not
report: periodic streams, templates, shuffled blocks, very short spans, the bags of
n-grams, and a cost understated by a third.

It could not break: the equality of the engine's composition with the direct definition
(600 inputs, random trees, up to 50 kB, repeated content included), the fidelity of the
laboratory's HEAD, the induction in N3, the optimum in N5, and the retrieval table.
Not reviewed: N6, distinct texts above 20 kB, the full suite.
