# Limits of commuting transports — why the semidirect fold is not integrated

Status: **negative result for integration; `src/` is unchanged.** This continues
[README.md](README.md). It asks whether the semidirect fold can be completed
into something the engine can adopt. Within its class (transport = a function of
a count) it cannot, for reasons that no choice of cycles or filter removes.
Proofs and measurements are kept apart. An independent adversarial review
corrected this note and found a defect in the first integration (§2, "In the
engine").

Notation: units (cells or bytes) are placed at offsets `o`; `P(o)` is the
effective permutation of the unit at offset `o`; `D` coordinates; a similarity
is `⟨x, M y⟩`, `M = FᵀF ⪰ 0`; `κ(t) = tr(M Rᵗ)/tr(M)`.

## 1. What is proved

**T0 — the class.** Compositional means `P(o+c) = R(o)·P(c)` for every split. If
`R` depends only on a scalar displacement — not on the tree, not on the content —
then `R(o+o') = R(o)·R(o')`: every transport is a power `Rⁿ` of one permutation
per frame (the two-ended fold is a direct sum of two frames; counting a different
quantity on each cycle gives ℤᵏ, still commutative). Every "ring" is in this
class, whatever its cycles.

**T1 — order of nested binding.** In that class transports commute, so binding at
`a` inside a binding at `b` equals binding at `b` inside `a`. `vec.ts` requires
"seat 2 inside seat 1 ≠ seat 1 inside seat 2". Measured cosine between both
orders: 1.000 for the ring, −0.004 for HEAD.

*Outside the class.* Transports that depend on the **content** escape T1: take
`ρ` a homomorphism from byte strings to permutations and `g(xy) = g(x) +
ρ(x)g(y)`. It is independent of tree and cuts, and keeps the order. It is not
gradual: with faithful random `ρ` a frame is coherent only up to the first edit,
so `k` random edits leave `1/(k+1)`. Measured (`kern2/i1.mjs`, 2,000 B): one byte
changed 0.501; 5% changed 0.003.

**T2 — constant streams.** Let `y` be the vector of the repeated unit and `L` the
length of a cycle; restrict to that cycle. `Σ_{o<n+L} Rᵒy = Σ_{o<n} Rᵒy + L·Πy`,
with `Π` the projection on the cycle's constant direction. So:

- if `Πy = 0` (what the generalized Householder achieves), the sum is periodic
  in `n`: its norm is bounded and lengths `n` and `n+L` coincide on that cycle;
- if `Πy ≠ 0`, the norm grows like `n` and the direction converges to `Πy`: the
  floor.

So `|v| ∝ √len` fails asymptotically on constant streams in both cases: removing
the floor and keeping the norm law exclude each other. This also covers the
content-dependent folds above, whose transports on `aⁿ` are the powers of `ρ(a)`.
It is specific to permutations: commuting plane rotations with log-spaced angles
keep `|aⁿ|/√n` within 0.83–1.08 up to n=65,536, but they are not permutations and
their noise between unrelated texts was 0.115. HEAD+Householder, whose seats do
not commute, stays at 0.97–1.07 up to n=128,000; HEAD alone reaches 2.8 there,
through its own floor.

**T3 — the price of any filter.** For independent unrelated contents (isotropic
sharp vectors) the variance of the score is

    σ² = tr(M²)/tr(M)² = 1/D_eff = (1/D)·Σₜ κ(t)²        (one cycle; for several,
                                                       the length-weighted mean,
                                                       with equal trace per coordinate)

If an edit displaces a fraction `p(Δ)` of the content by `Δ` (folded modulo the
cycle), Cauchy–Schwarz bounds what the filter can add:

    Σ_{Δ≠0} p(Δ)κ(Δ)  ≤  ‖p_{≠0}‖₂ · √(D σ² − 1)

Every derived bar assumes `σ = 1/√D`. At that noise the right-hand side is zero:
**no commutant metric is gradual without raising the noise above what the bars
assume.** The tests leave some slack above that value, so this does not by itself
contradict them; §2 measures how much slack there is.

**T4 — cycles only redistribute collisions.** The mean of `κ` over the joint period
is the number of orbits over the number of coordinates (Burnside): more cycles
mean a larger invariant subspace. Within a window shorter than the products of
the cycles, the worst collision falls to about `1/K`; over the whole period it does not
(at a multiple of all cycles but the shortest it is `1 − n_min/N`, 0.756 for K=4, at
t = 2,146,173).

**T5 — segmentation.** Invariance to the elementary cuts requires the offset to be
a function of the bytes alone that is additive over concatenation. Homomorphisms
from byte strings to ℤ are exactly the letter-weighted counts; if the weight does
not depend on the byte, it is the byte length. Counting only some bytes (spaces,
say) is equally invariant, and trades the two kinds of edit differently: 0.60
after 5 insertions but 0.15 after 5% substitutions.

**T6 — Householder.** An isometry `H` of the alphabet leaves an energy in a
`K`-dimensional invariant subspace of at least the sum of the `K` smallest
eigenvalues of `Σvvᵀ` (Ky Fan), and this is attained. It is zero iff
`D − rank ≥ K`. After local binding, orthogonality survives if the local
permutations preserve every cycle.

## 2. What is measured

### Periodicity (T4), one end of D=1024

| cycles                  | worst κ | Σκ² for t ≤ 4096 | first partial collision |
| ----------------------- | ------- | ---------------- | ----------------------- |
| 512                     | 1.000   | 8.00             | 512                     |
| 257, 255                | 0.502   | 7.75             | 255                     |
| 131, 129, 127, 125      | 0.256   | 7.87             | 125                     |
| 73, 71, 67, … (8)       | 0.250   | 8.39             | 53                      |

The joint period grows from 512 to 10⁸; the total collision energy does not
fall. Six cycles reach 0.189 in this window; with eight, pairs of cycles already
coincide inside it.

### Invariant component (T6)

Mean energy per byte in the invariant subspace, 4 cycles per end:

| D    | original | constant direction only | full subspace | + free local binding | + cycle-preserving binding |
| ---- | -------- | ----------------------- | ------------- | -------------------- | -------------------------- |
| 128  | 6.2e-2   | 5.6e-2                  | 6.6e-3        | 5.8e-2               | 6.6e-3                     |
| 256  | 3.1e-2   | 2.7e-2                  | 1.7e-5        | 2.8e-2               | 1.7e-5                     |
| 264  | 3.0e-2   | 2.6e-2                  | 1.9e-17       | 2.6e-2               | 1.9e-17                    |
| 1024 | 7.4e-3   | 6.5e-3                  | 5.1e-18       | 7.1e-3               | 5.1e-18                    |

The Gram matrix moves by about 1e-8. Exact from `D = 256 + K`; below, the residue
equals the Ky Fan bound. The price is T2: `|g(aⁿ)|/√n` at n=512 is 0.00 with
one cycle and 0.13 with four.

### Grouping against elementary cuts (same bytes, 2,000 B, 4 seeds)

| fold            | levels redrawn | cuts moved ±1 | 1/6 of cuts merged | 5% substituted | 5 insertions |
| --------------- | -------------- | ------------- | ------------------ | -------------- | ------------ |
| HEAD+Householder| 0.01           | 0.77          | 0.72               | 0.15           | 0.87         |
| cells           | 1.00           | 0.77          | 0.10               | 0.11           | 0.48         |
| cells + filter  | 1.00           | 0.76          | 0.30               | 0.41           | 0.82         |
| bytes           | 1.00           | 1.00          | 1.00               | 0.95           | 0.14         |
| bytes + filter  | 1.00           | 1.00          | 1.00               | 0.95           | 0.45         |

Byte length is the only byte-independent unit invariant to both (T5), and it pays
in insertions.

### No spectrum was found that satisfies `test/63`

`kern2/f2.py` maximises the worst margin over the whole spectrum against the
shift, separation and norm contracts together (sequential LP, 8 starts): best
margin −0.003 for cells, at `Σκ² ≈ 10` (3.2 times the noise the bars assume), and
−0.073 for bytes. This is a local numerical search, **not a proof**, the floors
are pinned to HEAD's own measurements with one alphabet, and that spectrum was not
integrated.

### Commuting seats on HEAD's own levels ("árvore assento")

Between the two classes: the address is the seat of each cut level, but the seats
commute (`kern2/b1.mjs`). At 2,000 B, with a one-step filter, against
HEAD+Householder: 5% substituted 0.20/0.15, 5 insertions 0.88/0.87, first 10% cut
0.66/0.53, cuts merged 0.84/0.72, noise 0.045/0.035. These are the best
compositional numbers measured here, but the norm drifts 0.30 (contract: 0.25), and
T1 holds against it. Not integrated in the engine.

### Affine keyring

Replacing the 8 drawn seats by `x → a·x + s` on prime cycles, `a` of small odd
order, keeps HEAD's algorithm, its composition and the order of nested binding,
and has a non-trivial commutant. Without a filter its similarities are those of
HEAD, but its norm is less stable (drift up to 0.56 with 8 cycles). With two cycles
and the filter, changes at 2,000 B are −0.01 to +0.04 at noise 0.039 against 0.035. Over
six alphabets it breaks the norm contract in 3 and shift invariance in 5 (HEAD: 0 and 2).

### Excerpts

Candidates came from an index with the gists of HEAD's group nodes (about 22,000
nodes, 700 texts), as the store keeps them; the test does not go through `Mind`.

| excerpt, noise    | right text among 10 | index vote alone @1 | alignment @1 (cells / bytes) | exact 4-gram vote @1 |
| ----------------- | ------------------- | ------------------- | ---------------------------- | -------------------- |
| 60%, clean        | 1.00                | 1.00                | 1.00 / 1.00                  | 1.00                 |
| 30%, 5% changed   | 0.95                | 0.88                | 0.91 / 0.95                  | 0.95                 |
| 10%, clean        | 0.81                | 0.72                | 0.79 / 0.78                  | 0.81                 |
| 10%, 5% changed   | 0.77                | 0.64                | 0.60 / 0.75                  | 0.77                 |

Alignment works and both ends agree, but an exact 4-gram vote over the same
candidates is never worse and takes 0.5–1.7 ms against 5–9 ms (unoptimised
scripts; the index lookup, 38–207 ms, dominates both). With 96 queries per row,
0.77 against 0.75 is no difference; the point is that alignment adds nothing, and "exact decides,
approximate proposes" is an invariant of Sema. The excerpt problem in README §4
belonged to whole-gist search, not to the index over nodes. False positives at
the extreme-value bar `√(2 ln M/D)`: 33% (cells), 28% (bytes); with 2σ more,
0.8% and 0%. In periodic texts several offsets tie.

### In the engine

Copy of the engine with each transport behind the same `bindRow`
(`patches/householder+commuting-transports.patch`). `test/148` passes: the
identity fold still agrees with the vector fold.

| variant                       | full suite, failures of 936 | 16 sensitive files × 6 alphabets |
| ----------------------------- | --------------------------- | -------------------------------- |
| HEAD                          | 0                           | 31                               |
| HEAD+Householder              | 5                           | 33                               |
| affine, no filter             | 7                           | —                                |
| affine, filter                | 11                          | 32                               |
| ring by cells, no filter      | 9                           | —                                |
| ring by cells, filter (τ=4)   | 14                          | 69                               |
| ring by bytes, filter (τ=8)   | 20                          | —                                |

Totals of 31, 32 and 33 are indistinguishable; 69 is not. One failure of every
lab variant (137.8, a source lint) is an artefact of the lab file, and so may be
the throughput test, which failed in 5 of the 6 filtered ring runs: the lab's
identity fold is not optimised. The filtered ring fails the norm, separation and
shift contracts and long single-token runs under all six alphabets; HEAD fails
shift under two and the others under none. The unfiltered ring keeps the norm
and separation contracts and fails shift (0.51 against 0.68).

The "ring by cells" rows are the second run. In the first, bytes were bound
inside a cell by powers of the same rotation, not by independent
permutations as in the experiments; the review found it. Corrected, the totals went
from 10 to 9, from 13 to 14 and from 69 to 69.

HEAD itself fails about five of these tests under any redrawn alphabet: the
suite is fitted to the production alphabet, which is what blocks Householder.

## 3. Verdict

| proposal                      | mathematics                    | adopted | why                                            |
| ----------------------------- | ------------------------------ | ------- | ---------------------------------------------- |
| coprime cycles                | works, within a window         | no      | needs a ring; T1, T2                           |
| commutant filter              | optimal family known           | no      | T3; breaks the norm contract                   |
| byte-length transport         | exact segmentation invariance  | no      | insertions fall to 0.14                        |
| generalized Householder       | exact for `D ≥ 256 + K`        | no      | HEAD needs `K = 1`; suite fitted to the alphabet |
| circular alignment            | works                          | no      | an exact vote is as good and faster            |

What remains open is outside this class: transports that depend on the tree and
do not commute, or that depend on the content without being faithful (so that a
local edit does not decohere everything after it), or a state richer than one
vector and a count. For HEAD's own tree, the loss under substitutions follows
the levels and cuts that change, which the fold receives from the segmentation
rule.
