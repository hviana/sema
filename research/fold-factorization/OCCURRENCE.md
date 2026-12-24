# Occurrence phases: the fold after BAND

`g = Σ_i Φ(r_h(i)) · R(i) · C(b_{i-1}, b_{i-2}, b_{i-3}) · v(b_i)`, every factor
orthogonal. `C`: affine coordinate maps of the W−1 previous bytes. `R`: a plane
turns by `i/λ_h`, λ log-uniform on [W, W⁵], even planes counted from the left end
and odd ones from the right. `Φ`: the r-th occurrence of one W-gram turns the plane
by a pseudo-random angle, over occurrences closer than one full turn of the plane.
The gist is a function of the bytes, not of the tree.

- `kern4/`: corpora split dev / validation / final, families (`fold4`–`fold8`),
  battery `b1.mjs`, constituent recovery `cap.mjs`, end-to-end `f2.mjs`, `f3.mjs`.
- `kern5/position.ts`: the same fold composed from its children; `eq.mjs` checks
  it against `definition.ts` (relative error ≤ 2e-6 over random trees; ≤ 1.1e-5 for
  a single flat node of 2,000 equal bytes, which the engine never builds).
- `patches/occurrence-phase+consumers.patch`: engine copy (`SEMA_FOLD=f7`),
  consumer rules behind `SEMA_TIER=1`, `SEMA_POOL=1`; `patches/consumers.patch`
  is the same rules on the original fold.

## What is proven, what is assumed, what is measured

`D` coordinates, `n` bytes, `x_i` the i-th summand of a gist, `A_i` its operator.

- **Theorem (counting law).** For one repeated unit written by orthogonal `A_1…A_m`,
  `E‖Σ_{i∈S} A_i v‖² = |S|·E‖v‖²` for isotropic `v` and EVERY subset `S` iff
  `tr(A_iᵀA_j) = 0` for all `i ≠ j`. So exact norms under repetition make any two
  occurrence indices of one unit uncorrelated: moving an occurrence by one index
  loses that unit's similarity. The loss is confined to repeated units.
- **Theorem (noise by concentration), replacing N3b.** Let `x`, `y` be independent and
  centred with covariances `C`, `C'`. `E⟨x,y⟩² = tr(C C')`.
  - `y` isotropic: `E⟨x,y⟩²/(E‖x‖²E‖y‖²) = 1/D`, whatever `C` is. A concentrated gist
    is not noisy against an unrelated isotropic one.
  - `C' = C`: the ratio is `tr(C²)/tr(C)² = 1/D_eff`. Only two gists concentrated on
    the SAME directions are. N3b's `(2m/3)/D` is this second case for one power of a
    single map repeated `m` times; it bounds that class, not every graded address.
- **Statistical hypotheses.** The alphabet is isotropic (it is not exactly: neighbour
  bytes have a positive Gram matrix by design); distinct W-gram operators act as
  independent draws. N1 and N2 are theorems given these; N3 is a theorem within
  single-map positions; N4–N6 are models checked by measurement, not theorems.
- **Measured.** Norm/√n 0.97–1.03 on text, code, constants, periods, DNA, JSON, noise
  (BAND: up to 2.6). Unrelated periodic streams rms 0.03–0.04 (BAND 0.05–0.22).
- **Reversibility.** Every `A_i` is orthogonal: rank D, all singular values 1. (BAND's
  has rank ≈ 0.66 D on text and D/8 on a repeated unit.) That inverts one binding at a
  KNOWN address; it does not make the sum reversible. From the gist and `n` alone, at
  D=1024, whole sequences are recovered up to 16 bytes, mostly at 32, never at 64.

## Corrections to BAND.md

- BAND.md attributes the loss under "+1 on every byte" to the alphabet. The
  counterfactual says otherwise: changed values with fixed contexts keep cosine 0.30;
  fixed values with changed contexts keep 0.00. The context binding destroys it alone.

## Hypotheses tried and dropped

| Hypothesis | Prediction | Result |
| --- | --- | --- |
| Occurrence of bytes instead of W-grams | same noise, cheaper | worse on text; dropped |
| Count over the whole stream | fine at any length | sub5 at 2,000 B falls to .69–.75; the count runs per scale instead |
| Affine group over GF(2^m) (2-transitive) | removes periodic noise | no effect; the cause was block-restricted permutations |
| Context width growing with scale | better locality | no gain over a uniform W−1 |
| Class context `b>>>4` | +1 invariance | recall .42–.67 instead of 0, but unrelated records reach .36 and `ab`/`abab` intern as one |
| Graded context phases | +1 invariance at low noise | no width gives both |
| Bounded hierarchy term | adds separation | only interpolates towards the original fold |
| Independent-evidence natural break / floor | derived, so safe | breaks two contracts on the ORIGINAL fold; only the joint-binding form is kept |

## Known limits of the fold

- Central crop: with 20 % cut from each end of 2,000 bytes the original is found 0–4 %
  of the time (original fold 12–21 %). A position-graded address keeps, under a shift
  `c`, only planes with λ ≳ c; found on the validation set, not repaired.
- Occurrence phases cost similarity on repeated content: per37 at 5 % substitutions
  .58 (BAND .93), JSON .75 (.88).
- Records sharing a template stay close (JSON mean cosine .57; original .08).

## Final evaluation, written before it was read

Frozen: the fold (`kern5/position.ts`), the consumer rules (`SEMA_TIER`,
`SEMA_POOL`), the battery (`kern5/f4.mjs`). Texts: the `fin` set of
`kern4/corpora.mjs` (gfdl, de, pt, ko, perl, cmake), never opened so far; seeds
21, 22, 23; `NF=700`, `NQ=14`. Systems: A original engine; B original fold + rules;
D new fold + rules; E original fold + rules + a plain 4-gram index of the stored
questions.

Primary question: does D answer more questions right than B, and than E? Unit of
analysis: the block (text × seed), not the question; exact sign-flip test over the
18 block differences, two-sided, 0.025 for each of the two comparisons. Secondary:
wrong answers, same test. The replacement of the fold is supported only if BOTH
primary differences are positive and pass.

## Final evaluation, as read

The Korean blocks came out empty on the first run for all four systems: the battery's
sentence splitter looked for the Japanese full stop. The splitter was fixed and those
12 runs made before any result was opened. Questions: 2,268 (18 blocks).

| System | right | wrong | silent |
| --- | --- | --- | --- |
| A original engine | 1740 | 388 | 136 |
| B original fold + rules | 1900 | 265 | 99 |
| E original fold + rules + 4-gram index | 1914 | 254 | 96 |
| D new fold + rules | 1990 | 186 | 88 |

(Totals below 2,268: a perturbed question equal to another stored one is skipped.)
Primary: D − B = +90, p = 0.0003; D − E = +76, p = 0.0006. Both pass. Wrong answers:
−79 (p = 0.0007), −68 (p = 0.0019).

**Control added after reading, exploratory.** The original engine's near dedup merges
twins; the new fold's almost never does. With `nearDedup: false` on both sides:

| | right | wrong | silent |
| --- | --- | --- | --- |
| En original fold + rules + 4-gram index | 1964 | 203 | 97 |
| Dn new fold + rules | 2000 | 175 | 89 |

Dn − En = +36, p = 0.013; wrong −28, p = 0.059. D − En = +26, p = 0.077. So most of the
primary difference is the near dedup, not the geometry.

Where the +260 of Dn over A comes from: the consumer rules alone give +160, the 4-gram
proposer +14, turning near dedup off +50, and the new fold +36 over all of these.
Without the rules the new fold gives NO gain: on validation C 1321 vs A 1329.

Smaller stores (~90 facts, validation): D − E = +11 of 1,728, p = 0.36.

## The engine's assumptions

Suite: original fold + rules 1 failure in 936; new fold + rules 15.

| Assumption tied to the original geometry | Rule derived | State |
| --- | --- | --- |
| A question one slip away scores above `identityBar` | the vector proposes at `significanceBar`; the bytes decide part by part (`slipsOf`) | works on both folds; one test fails on the original fold, whose top-k misses the rival names that refuse the reading |
| Regions vote independently | against the consensus floor a joint binding and its own parts are one piece of evidence (`heldByJoint`) | no failure on the original fold; correlated votes in the natural break stay unsolved |
| The nearest form may be echoed | not when another form stands within 1/√D of it | works on both |
| Two forms one window apart score above the near-dedup bar | none: the pinned pair is two different facts (1000 / 9000 dollars), and merging such pairs answers exact questions wrongly (10 of 252) | contract question, for the maintainer |
| Ties in `groupByLevel` | take the latest, as its comment says; the code took the first, so equal items built a tree of linear depth | needed for the cost of periodic input; tried only with the new fold |

The 15 failures: five pin the old geometry (`63` a similarity baseline; `51`
composition must NOT equal concatenation, which is now exact; `95` and `53` fixtures
that no longer reach the path they probe; `08` the merge above); three are laboratory
code (`137` ×2, `55` a second timed search); seven are open regressions: `14` ×2
(growth exponent 1.40 over long questions; a further topic not fused), `24` number of
roots, `159.10`, `29` C1, `16` a composed answer's junction, `36` a second topic.

## Cost

Fold alone, against the original: 60 B 2.0×, 400 B 2.1×, 4,000 B 2.5×; periodic
3×, 4.6×, 5.5×. Whole engine: ingestion 1.15–1.2×, question 1.0–1.2×, same disk, RSS
+10 %. The ≤ 1.5× target is met by the engine, not by the fold.

## Verdict

As geometry the fold does what was asked: 0.72–0.76 at 5 % substitutions in 2,000 B
on unseen text, orthogonal operators, exact norms, tree independence, composable. As a
replacement it is NOT accepted: seven open regressions, a central-crop regression, a
fold cost above target, and a gain of 1.6 points over the strongest simple
alternative, where the consumer rules on the CURRENT fold already give 7.
