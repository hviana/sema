# Novelty weight: the fold after the occurrence phases

Successor of [OCCURRENCE.md](OCCURRENCE.md). Scripts: `kern6/`.

```
g = Σᵢ wᵢ · R(i) · C(bᵢ₋₁,bᵢ₋₂,bᵢ₋₃) · v(bᵢ)          wᵢ = 1/√Nᵢ
```

`R` (plane rotations by `i/λ_h`, half counted from each end, `λ` geometric from
`W` to `W⁵`) and `C` (non-commuting coordinate maps of the three previous bytes)
are those of the occurrence fold. **The occurrence phase Φ is gone.** `Nᵢ` is
the number of occurrences of the 4-gram ending at `i` in the last `λ̄` bytes, `λ̄ = (W⁵−W)/ln W⁴ ≈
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
rank, then for some `m` and all large enough `q`, `φ(mq+j) = u_j e^{iω_j q}`: on each residue class a
power of one rotation. *Proof.* Finite rank ⇔ `φ` is, from some `n₀` on, an exponential
polynomial `Σ p_k(n) μ_k^n` (a finite start is free: `φ(0) = −1`, then 1). The `μ_k` and their conjugates generate a finitely generated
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
bounded window of the bytes, *and let `U·v` spread its energy evenly over the
planes* (as `C` does). On input of period `p`, units a period apart get the
same `U`, a row of `U` has unit norm, and plane `h` receives
`|Σ_q e^{ipq/λ_h}|²`, which is `(n/p)²` while `n < λ_h`. So `‖g‖²/n` rises to
order `λ̄/p`. *Orthogonal, locally addressed (so that it resynchronises after an
edit) and of bounded periodic energy: at most two of the three, for isotropic
`U·v`.* Without isotropy the statement is false (it was first written without
it): a local orthogonal `U` that sends the units of a short period into the fast
planes keeps the energy per unit below 5.8 for every `p ≤ 187`. It would take
those units out of the slow planes, which are the ones stable under insertion.
What that costs is not measured, so the weight is *not* shown to be necessary.

The order is an equality in practice (n = 1,024, no weight): constants 174.8,
period 8 22.8, period 37 5.4, against `184/p` = 184, 23, 5.0.

Φ gave up the second. The original engine's tree gives it up too. BAND gave up the
first. The weight keeps the first two up to a scalar and *is* the third:
`w(p)² λ̄/p = 1`. It says that a gram has at most unit energy per mean
wavelength. Nothing in it was fitted.

Without any weight the fold is already stable on repetitive input (T1: no address
changes past the edit): Φ answered an *energy* problem with an *address*.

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
These are absolute changes, from one draw at 40,000 and two at 8,192. The weight
also shrinks periodic vectors (`‖g‖²/n` = 0.15 for a constant at 8,192, and 0.04,
0.02, 0.03 for the three repetitive rows at 40,000), so by *cosine* the original
is as good or better on several long repetitive cells: `1 − cos` for constant
8,192, period 8 and period 37 at 40,000 is 0.000, 0.000, 0.001 for the original
and 0.002, 0.002, 0.003 here.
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

## 7. Final evaluation, read

**Sentences of the eight texts** (`short`, 1,536 questions per system).

| system | right / wrong / silent | right |
| --- | --- | --- |
| A original | 1093 / 382 / 61 | 71.2% |
| D new fold, original consumers | 1090 / 382 / 64 | 71.0% |
| B original fold + rules | 1234 / 258 / 44 | 80.3% |
| C = B + 4-gram index | 1260 / 234 / 42 | 82.0% |
| E occurrence fold + rules | 1274 / 225 / 37 | 82.9% |
| F new fold + rules | 1275 / 222 / 39 | 83.0% |

**H1 fails.** F − C = +1.0 ± 0.8 points, positive in five texts, negative in two,
p = 0.34. F − B = +2.7 ± 1.2, p = 0.063, while the simple index *is* significant
over B: C − B = +1.7 ± 0.4, p = 0.016. D − A = −0.2 ± 1.1: under the original
consumers the fold changes nothing here. F − A = +11.8, p = 0.008, but B shows
that nine of those points are the consumer rules, which work on the original
fold too.

**H3 holds as a point estimate only** (`none`, 720 questions per system): a stored answer is given to
unanswerable questions 72.2% of the time by F and 71.9% by C (+0.4 ± 1.1; the 95% interval reaches
+3, past the margin of 2). No
system is good at this: A 71.4%. gnupg, seed 22, is absent for every system: the
engine's ALU did not terminate on one of its questions ("2.6.10 not …"), under
any fold. That was a defect of the engine, fixed separately (`test/18` 8b).

**H2 holds on `bits`, fails on `dna`** (right answers; 576 questions per system
and regime in the first two rows, 288 below, 108 in `rel`):

| regime (seeds) | A | D | B | C | E | F | F − C, points |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bits (6) | 37.0 | 81.4 | 37.2 | 37.3 | 36.1 | 81.3 | +43.9 ± 2.4, all six |
| dna (6) | 34.4 | 44.4 | 49.7 | 52.6 | 53.0 | 56.4 | +3.8 ± 0.5, all six |
| grid (3) | 67.4 | 70.5 | 70.5 | 70.1 | 71.5 | 74.3 | +4.2 ± 0.6 |
| phrase (3) | 59.0 | 63.2 | 79.5 | 84.7 | 85.8 | 85.4 | +0.7 ± 0.3 |
| rec (3) | 83.3 | 81.9 | 91.7 | 95.1 | 95.5 | 95.5 | +0.3 ± 1.5 |
| sig (3) | 89.2 | 89.2 | 92.4 | 91.7 | 90.6 | 91.3 | −0.3 ± 0.3 |
| rel (3) | 60.2 | 61.1 | 59.3 | 59.3 | 61.1 | 61.1 | +1.9 ± 1.9 |

On two symbols the new fold more than doubles the right answers, with the
original consumers as well (D). **C is a weak control there**: 16 possible
4-grams, and an index consulted for the whole question only (12-byte grams change
no answer of the seed tried). Without the engine, nearest of 60 such strings
(`bits.mjs`), three seeds:

| | 1 sub | 10% subs | 3 del | 3 ins | cut 20% | middle half |
| --- | --- | --- | --- | --- | --- | --- |
| original fold | 0.98 | 0.77 | 0.82 | 0.84 | 0.67 | 0.01 |
| new fold | 1.00 | 1.00 | 1.00 | 1.00 | 0.92 | 0.12 |
| 4-grams | 1.00 | 0.65 | 0.98 | 0.97 | 0.90 | 0.46 |
| 8-grams | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |

Counts of 8-grams, an exact and unfitted tool, do as well or better.

**Correction (next round, [SCALE.md](SCALE.md) section 5): the +43.9 is an accident
of calibration, not a better vector.** This fold inflates every similarity on two
symbols: the edited question scores 0.97–1.00 and strings never stored score up to
0.95, against an identity bar of 0.969. The right answers come from crossing that
bar. A fold that separates the two far better does not cross it and answers like
the original.

**Near dedup** (secondary): on, against off, costs 0.5–0.8 points under every
fold (Ad − A −0.5, p = 0.063; Cd − C −0.8, p = 0.039; Fd − F −0.8, p = 0.031).

**Geometry on the same texts** (`geo8.mjs`, 2,000 B, three seeds): after 5%
substitutions 0.85 (lowest of 168 strings 0.81) against 0.14–0.21; after 1%
insertions 0.78–0.83 against 0.48–0.80; `‖g‖²/n` 0.97–1.11. Unrelated rms is
0.04–0.26 (largest cosine 0.64) against 0.02–0.05 in twenty of 24 cells and
0.16–0.22 (largest 0.99) in the other four, where samples of a short text
overlap. The laboratory's tree breaks ties by level only; the engine's own tree
is worse on insertions (median 0.49 against 0.64).

**Departures from section 6.** The runs at 1,000 and 5,000 facts were not done.
47 of the 4,904 coreutils sentences and one of perldiag occurred in earlier
corpora. `stat.mjs` and the job list were written before the results but
committed after them. D, E and F also break one segmentation tie the other way
(`>=` for `>` in `geometry.ts`); its effect was not separated.

## 8. What one vector holds

`cap10.mjs`, `cog.mjs`, `ana.mjs`; D = 1,024; chance is 1/43 (JSON), 1/88
(English), 1/256 (random).

**One byte at a known address** (256-byte strings, novelty / occurrence /
original; measured with the *gap* form of the weight): period 8 0.99 / 0.26 /
0.18; twenty symbols 0.72 / 0.29 / 0.28; JSON 0.63 / 0.50 / 0.43; English 0.35
for all; random 0.28 / 0.28 / 0.25. With no weight at all the figures are the
same (0.99, 0.74, 0.65), so the gain is from removing Φ, not from the weight. Better where
content repeats, equal elsewhere. (At D = 2,048 the original is ahead on random
bytes, 0.52 against 0.47.) The original's address needs the tree, so the bytes.

**With part of the address missing** (English; n = 16 / 32 / 64 / 128). The only
side information is what the row names, and `n`. 18 trials per cell in the first
row, 16 strings in the last, 200 elsewhere:

| unknown | given | recovered |
| --- | --- | --- |
| content and nearest context byte (jointly) | position, two older context bytes | 1.00 / 0.83 / 0.72 / 0.33 |
| nearest context byte | position, content, two older context bytes | 1.00 / 1.00 / 0.94 / 0.69 |
| position, exactly | content, context | 0.24 / 0.12 / 0.12 / 0.12 |
| position, within 2 | same | 0.90 / 0.65 / 0.49 / 0.37 |
| is this content here (true against one false, same address) | whole address | 1.00 / 1.00 / 1.00 / 0.99 |
| the whole string | nothing | 1.00 / 0.81 / 0.06 / 0.00 |

The last row decodes left to right: a unit's address is made of bytes before it,
so nothing is circular; the weight depends on the count of earlier grams, a
scalar, and is known when it is needed. **Position is the weak side**: `R` turns
slowly on purpose, so neighbouring places look alike. Insertion stability is
bought with it (spectrum, below).

**A difference as a relation: no evidence.** `g(P₁ y S₁) − g(P₁ x S₁)` finds `y`
among 60 words in another frame every time, but the candidate is the same string
and a plain byte histogram does it too. The test (`ana.mjs`) shows only that the
original fails it (0.02). It says nothing for analogy.

`A r B` against `B r A`: cosine 0.45, against 0.23 for other names in the same
frame; roles are separated, not orthogonal (original 0.10 and 0.08).

## 9. Frontiers

**Spectrum.** Fastest-to-slowest wavelength `W…hi`. Lowering `hi` from `W⁵` to 256
or 64 lowers template noise, the border and the cost, and loses insertions
(period 37: 0.93 → 0.58 → 0.18). `W⁵` is kept.

**Weight.** `inv` / `inc` at 2,000 B and 5% substitutions: English 0.85 / 0.83,
JSON 0.85 / 0.80, period 37 0.88 / 0.73, constant 0.95 / 0.87; noise between
unrelated JSON 0.50 / 0.31, unrelated sparse strings 0.82 / 0.62. More invariance
is more noise. End to end they answer alike (rec 265 / 264, phrases 161 / 162,
signals 174 / 172, DNA 105 / 105).

**Depth by wavelength** (`fold12.mjs`: slow planes read a longer context). Raises
similarity of short strings that differ in case (−0.02 → 0.22) and nothing else;
unrelated low-entropy strings get closer (0.93 → 0.96). Dropped.

**Graded binding** (`graded.mjs`). Let context bytes act by rotations continuous
in the byte. With kernel `κ`, a similarity between neighbours needs `κ₁^{k+1}`
large and the floor `E[κ]^{k+1}` small; one byte carries both.

| context | +1 to every byte | noise, English 2 kB | `1000` / `1001` |
| --- | --- | --- | --- |
| exact | ≈ 0 | 0.09 | apart |
| graded, 3 bytes | 0.89 | 0.38 | 1.00 |
| graded, 7 bytes | 0.76 | ≈ 0.01 | not told apart |
| four classes | 0.42 | 0.45 | – |

A graded *context* is possible, and pays with the identity of neighbouring
symbols, which numbers, names and letters need. Exact contexts are kept. Also,
the present alphabet gives neighbouring bytes cosine 0.29 only, which would cap
continuity of intensities whatever the context did.

**Crops** (`crop.mjs`). A piece `P` of `X` contributes `T(a,r)·g(P)`, with `a + r =
|X| − |P|`: one unknown. The cosine of the whole with the piece at the true
offset is `√(|P|/|X|)`, as it must be: the loss is dilution, not a defect of the
fold. Scanning the unknown puts the right document first in 14/16, 10/16, 15/16,
16/16 cases; voting by 4-grams in 14, 10, 16, 16. The scan costs 1.5–2 ms per
document, and an index costs one read. **For crops the 4-gram is the better
tool.** Plain cosine: 0–3 of 16 at 2,000 B.

## 10. What the inner product is

**The fold is a feature map of a string kernel.** Units of different 4-grams are
nearly orthogonal and units of the same 4-gram differ only by `R`, so

```
⟨g(x), g(y)⟩ ≈ Σ over equal 4-grams (i in x, j in y)  wᵢ wⱼ · ½[κ(i−j) + κ(i′−j′)]
κ(δ) = mean over planes of cos(δ/λ_h) ≈ 1 − ln(δ/2.25)/ln 256      (primes: from the end)
```

Computed from the bytes with no vectors, the right side predicts the measured
cosine of 160 pairs (text, JSON, periodic; edited or unrelated) with r = 0.997
and rms gap 0.027, the 1/√D = 0.031 of the sketch (`kernel.mjs`).

* This is why F ties C on sentences: the fold is a compressed count of common
  4-grams, discounted by displacement. An index of 4-grams reads the same
  quantity without the noise. What the fold adds is a fixed size, composition
  and translation, not discrimination.
* The logarithm is the scale-free choice for *position*. *Content* has one scale,
  four bytes, all or nothing. That asymmetry is the least natural part of the
  design. (Depth by wavelength, section 9, was one attempt and gained nothing.)
* Concatenation is a sum of two turned vectors but for 6–16 units, the same at
  200 and at 2,000 bytes. The weight is the only term not linear in the units. It
  is there for direction: two unrelated 600-byte texts sharing a run of 100
  dashes have cosine 0.88 without it and 0.28 with it.
* The engine normalises gists when it stores them: magnitude is not used.

A better similarity should therefore be sought as a *kernel*, exactly and without
vectors: one that does not beat the 4-gram there gives no fold worth building.

## 11. State at the close of this stage

**Verdict: not adopted.** The new fold is a much better vector than the engine's
(sections 5, 7), and on ordinary sentences it does not beat the original fold with
the consumer rules and a 4-gram index. `src/` holds the original fold.

**Suite of the final variant** (`inv`, exact identity, consumer rules): stopped
before the end, so this is a lower bound: 817 top-level tests passed, 16 failed.
Five are the near-dedup tests, which assume it is on, and two are the dead-export
guards, which see laboratory code. The others are `test/14` further topic, `24`
3.1, `29` C1, `36`, `51`, `53`, `63` (linearity and shift baseline), `95`.
Known causes: in `36` the final answer is the same and a second root is not
raised; in `29` the original passes on an accidental answer. `14`, `24` were not
traced to a cause.

**Not done:** 1,000 and 5,000 facts on the final texts; the cost target (text
1.9–2.1× the original fold, periodic input up to 4.5×, engine ingestion
1.05–1.15×); whether isotropy can be given up instead of the weight (section 2);
an index of longer grams consulted for every region, the fair control on
low-entropy input.

Raw results: `results-and-logs-5.tar.gz`. A next candidate is compared by
`mkfin.mjs` → `run.sh` → `stat.mjs`; the texts of `corp6.mjs` are now *seen* and
can serve only as development data.
