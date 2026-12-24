# Gradualness in the operator's spectrum — a fold that is compositional, graded and tree-independent

Status: **the fold works in the laboratory; it is not integrated.** `src/` is
unchanged. [LIMITS.md](LIMITS.md) showed that commuting *permutations* cannot be
graded without paying noise. That limit belongs to filtering the metric; it does
not hold when the gradualness is in the spectrum of the position operator itself.
What blocks integration now is what the engine's consumers assume (§5).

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

**N1 — gradualness costs no noise when it is in the operator.** Let the units of a
text be independent isotropic vectors, and `h` any fixed vector. Every `R(o)u` is
isotropic, so `E⟨g,h⟩² = E|g|²·|h|²/D`, whatever the correlation between addresses.
The bound `σ² = (1/D)Σκ²` of LIMITS T3 is for a metric `M = FᵀF` applied to
uniform-spectrum transports: `F` discards dimensions, a non-uniform choice of angles
does not. Measured on random bytes: noise·√D = 1.08 (HEAD 1.01).

**N2 — permutations cannot do this.** For powers of one permutation `κ(t)` is the
fraction of coordinates on cycles whose length divides `t`. So `κ(1)` is the fraction
of fixed points, and those stay fixed for every `t`: `κ(t) ≥ κ(1)`. Gradual at one
step means a floor at all distances. Orthogonal maps are the relaxation.

**N3 — the price is the norm of repetitive content.** For a unit repeated `n` times,
`E|g|² = nκ(0) + 2Σ_{t<n}(n−t)κ(t)`. If this equals `n` for every `n`, then
`κ(t) = 0` for every `t ≥ 1`. So, with a context of bounded length and one position
operator for all units, an exact `|v| ∝ √len` on *all* content forbids any
gradualness. Two classes of units with different spectra avoid it: repeated grams get
`κ ≈ 0`, new grams the graded band. With that routing `test/63`'s norm contract
passes; asymptotically a constant stream still has bounded norm (LIMITS T2).

**N4 — an edit costs `k+1` units**, exactly, when edits are isolated: substitution of
a fraction ε leaves about `(1−ε)^(k+1)`.

**N5 — what `k` must be (a model, not a theorem).** Two unrelated texts whose bytes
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

Held-out seeds, dimensions and byte types (`kern3/a4.mjs`; 400 B; 150 texts and 5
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
0.28–0.46). A bag of the same 4-grams, with no position, falls to 0.83 at 20% noise on
text.

What gets worse:

- noise between different code passages: 3.0/√D against 1.3/√D at D=1024 (shared idioms);
- texts whose halves are swapped stay at 0.18–0.37 (HEAD 0.09–0.16);
- a one-byte difference in a *short* span costs `k+1` units, not one: `capital` /
  `capitol` in a 30-byte question 0.88 (HEAD 0.97);
- reading a byte back with its exact address (4 texts per length): equal up to 32
  bytes; 0.78 against 0.91 at 64, 0.50 against 0.52 at 128. Reserving fewer planes does
  not change it; the cause was not isolated;
- perception costs about 3 times more;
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
with its neighbours; `lowent` trail 0.793 against 0.81. Two of its "unrelated" ceilings
are also exceeded, by pairs that are in fact related: two ramps that share 88% of
their 4-grams, sparse streams with 82% of bytes equal in place.

An earlier parameterisation failed 16–20 of 936 tests. Over 5 draws of the 16 most
sensitive files HEAD fails 19 in total and the new fold 63–64; the final form fails 51
over 4 draws. About nine failures are systematic and **are not the suite's dependence
on its alphabet**: HEAD passes them under every redraw. The causes found:

- the identity bar prices one foreign byte as one unit (N4 makes it `k+1`);
- the consensus climb pools regions as independent evidence; graded similarity makes
  their errors agree, and it answers where silence is due;
- a predecessor is chosen by resonance among texts unrelated to the question: HEAD's
  background of common letters happened to favour the longer one.

Rewriting the identity bar as `1 − 2W/len` was tried and **refuted**: stored facts that
differ in one name merge, and exact questions get wrong answers.

End to end (`kern3/f1.mjs`, 60 exchanges, two seeds, 96 questions with typing errors)
the engine answers 68 with HEAD and 71 with the new fold: a tie. The fold's gain does
not reach the answers until the consumers read it properly.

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
