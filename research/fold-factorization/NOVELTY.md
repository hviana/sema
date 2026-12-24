# Novelty weight: the fold after the occurrence phases

Successor of [OCCURRENCE.md](OCCURRENCE.md). Scripts: `kern6/`.

```
g = Σᵢ w(gapᵢ) · R(i) · C(bᵢ₋₁,bᵢ₋₂,bᵢ₋₃) · v(bᵢ)          w(gap) = √min(1, gap/λ̄)
```

`R` (plane rotations by `i/λ_h`, half counted from each end, `λ` geometric from
`W` to `W⁵`) and `C` (non-commuting coordinate maps of the three previous bytes)
are those of the occurrence fold. **The occurrence phase Φ is gone.** `gap` is
the distance to the previous occurrence of the same 4-gram, `λ̄ = (W⁵−W)/ln W⁴ ≈
184` the mean wavelength of `R`. Every operator is a scalar in (0,1] times an
orthogonal matrix.

## 1. Concatenation of occurrence counts

**T1.** Let a chain be a maximal run of occurrences of one gram with consecutive
gaps below the scale's reach. In `XY`, a unit of `Y` past its first `K = 3`
bytes keeps its context, hence its gram. Its count changes iff it lies in the
*first* chain of its gram in `Y` and that chain's start is within reach of the
gram's last occurrence before it (in `X`, or in the `K` units at the joint); the
whole chain is then translated by the same `s = count(last) + 1`.
*Proof.* A count depends only on the previous occurrence, so on the chain's
start; a later chain of `Y` starts after a gap that lies inside `Y`. ∎

So the interior is settled, as the hypothesis said, and what `Y` must keep is,
for each open gram and plane, the function `s ↦ Σ_r φ(r+s) e^{iθ i_r}`: all
occurrences of a gram carry the same `C·v`. The dimension of the space these
functions span is the rank of `H[a,b] = φ(a+b)`.

**T2 (which phases close).** If `|φ(n)| = 1` for all `n ≥ 0` and `H` has finite
rank, then for some `m`, `φ(mq+j) = u_j e^{iω_j q}`: on each residue class a
power of one rotation. *Proof.* Finite rank ⇔ `φ` is an exponential polynomial
`Σ p_k(n) μ_k^n`. The `μ_k` and their conjugates generate a finitely generated
abelian group `ℤ^d × ℤ/m`. On a residue class mod `m` only the torsion-free part
is left, where exponential polynomials form an integral domain whose units are
the monomials `c μ^n`; `φ·φ̄ = 1` makes `φ` a unit. ∎

Hence no phase is at once orthogonal, closed under translation in bounded
dimension, and unlike the powers of a single operator on long chains. Measured
(`rank.mjs`, one plane, `L×L`):

| φ | rank, L=8/16/32/64 | rank at 50% error, L=64 | shift by one kept, G(1) | energy/L and fraction of planes that carry it, L=4096 |
| --- | --- | --- | --- | --- |
| table of random phases (Φ) | 8/16/32/64 | 21 | 0.00 | 0.75 in 40% |
| `e^{iωr}`, ω random per plane | 1 | 1 | −0.08 | 0.01 in 1% |
| residue 8 × exponentials | 8/16/32/64 | 22 | 0.00 | 1.35 in 3% |
| `e^{iωr²}` | 8/16/32/64 | 33 | 0.00 | 1.06 in 19% |
| ½ Σ of 4 exponentials | 4 | 3 | 0.04 | 0.07 in 1%; `|φ|` from 0 to 2: not orthogonal |

There is no spectrum to truncate either: at 10% error the table needs 52 of 64.

**T3 (which phases are stable).** An occurrence added at the start of a chain
turns the rest of it by `Φ(r+1)Φ(r)ᵀ`; the similarity kept is `G(1)`, the mean
of `Re φ(r+1)φ̄(r)`. That is also the cross-talk of neighbouring occurrences. A
counted phase that decorrelates neighbours loses the chain at the first edit.

## 2. What the phase was for

**T4.** Let every unit's operator be `R(i)·U`, `U` orthogonal and a function of a
bounded window of the bytes. On input of period `p`, units a period apart get the
same `U`, a row of `U` has unit norm, and plane `h` receives
`|Σ_q e^{ipq/λ_h}|²`, which is `(n/p)²` while `n < λ_h`. So `‖g‖²/n` rises to
order `λ̄/p`. *Orthogonal, locally addressed (so that it resynchronises after an
edit) and of bounded periodic energy: at most two of the three.*

The order is an equality in practice (n = 1,024, no weight): constants 174.8,
period 8 22.8, period 37 5.4, against `184/p` = 184, 23, 5.0.

Φ gave up the second. The original engine's tree gives it up too. BAND gave up the
first. The weight keeps the first two up to a scalar and *is* the third:
`w(p)² λ̄/p = 1`. It says that a gram has at most unit energy per mean
wavelength. Nothing in it was fitted.

Without any weight the fold is already stable on repetitive input (row "no
weight" below): Φ answered an *energy* problem with an *address*.

## 3. Two forms of the weight that were dropped, and the one kept

* *Per plane*, `min(1, gap/2πλ_h)`: a Riemann sum, bounded for every period. It
  silences the slow planes, which are the stable ones, and leaves periodic
  content to the few planes in resonance (period 37: noise rms 0.35). Dropped.
* *By the gap*, `√min(1, gap/λ̄)`: right in the steady state, wrong at the
  start. The second `a` of `aaaa` is already weighted as the thousandth, so
  `aaaa` and `aaaaaaaa` come within cosine 0.973, past the merge threshold
  (`test/63`). Dropped.
* **By the count**, `N` = occurrences of the gram among the last `λ̄` bytes:
  `w = 1/√N` (`inv`), or `√N − √(N−1)` (`inc`: the coherent sum of a run of `N`
  then has energy `N` exactly). Same steady state, right start: 0.84 / 0.91.

## 4. Composition with bounded state

A joint changes the count of a unit of `Y` only if an occurrence across the
joint lies within `λ̄` bytes of it. So a node keeps its vector, its length and
**`⌈λ̄⌉ + 3 = 187` bytes of either border**, whatever its length; no interior unit
is revisited. `eq.mjs`: random trees against the definition, relative error
≤ 1.1e-6 on text, constants, periods 8 and 150, two-symbol and random input
(the occurrence fold: ≤ 1.1e-5, with every byte kept).

## 5. One edit

`I(n) = ‖g(x) − g(x')‖²`, one unit = 1 (`in.mjs`), substitution near the start:

| input | n | original | occurrence phase | novelty weight |
| --- | --- | --- | --- | --- |
| constant | 1,024 / 8,192 / 40,000 | 734 / 2 / 130 | 96 / 850 / 3,621 | 4 / 4 / 4 |
| period 8 | same | 318 / 39 / 31 | 172 / 1,376 / 7,128 | 5 / 5 / 5 |
| period 37 | same | 27 / 6,964 / 73 | 97 / 684 / 3,253 | 7 / 7 / 7 |
| English | same | 8 / 11 / 15 | 12 / 12 / 15 | 8 / 6 / 7 |

The occurrence phase grows as `n` on repetitive input, as T3 says; the weight is
bounded. The original's figure is erratic: it depends on where the tree cuts.
Insertions and deletions add the turn of `R` (26 at 8,192 and 81 at 40,000 on
English, 0.1–0.2% of the energy), the same for every fold with this `R`.
(These rows were measured with the gap form; the count form differs only in how
a run starts.)

The 16-bit counter of the occurrence fold wraps at 65,536 onto a table of the
same size: occurrences `r` and `r + 65,536` are the same operator, and `r =
65,536` is the identity. At 70,000–200,000 occurrences this moves the vector by
less than 2e-5 in cosine. It was harmless; it is now gone with the counter.

## 6. Final evaluation, written before it was read

**Frozen.** The fold: `kern6/position.ts` with `w = 1/√N` (`SEMA_FORM` unset),
window `λ̄`, contexts of three bytes, spectrum `W…W⁵`; the consumer rules as in
the previous round, unchanged. Script: `kern6/f6.mjs`. Texts: `kern6/corp6.mjs`,
eight unrelated sources never read before (coreutils, gnupg, perldiag, urllib3
changes, the Go specification, vim's Russian messages, vim's Vietnamese tutor,
LibreOffice's Greek strings), seeds 21 and 22, 150 facts, 12 questions per kind
of damage; synthetic regimes, seeds 21–26, 60 facts.

**Systems.** A original; B original fold + rules; C = B + a 4-gram index (the
best simple alternative); D new fold + original consumers; E occurrence fold +
rules; F new fold + rules. All six store different bytes as different nodes
(exact identity). `Ad`, `Cd`, `Fd` are A, C, F with near dedup on, so that the
policy's effect is not credited to a fold.

**Primary.** H1: on sentences of the eight texts, F answers more questions than
C. The unit is the text: mean difference per text, exact sign-flip test over
eight, two-sided p < 0.05. H2: on low-entropy input (`bits`, `dna`) F answers at
least 10 points more than C, with every seed in favour on `bits`. H3: on
questions nothing stored answers (`none`), F gives a stored answer at most 2
points more often than C.

**Secondary, reported whatever they say.** D against A (the fold alone); F
against E; records, phrases, signals, images; two-fact questions (`rel`); 1,000
and 5,000 facts; geometry on the eight texts (similarity at 5% substitutions of
2,000 bytes ≥ 0.65, norm, noise); cost.

A replacement is justified if H1–H3 hold. If H1 fails, the fold is not shown to
beat the simple alternative on ordinary sentences, and that is the verdict.
