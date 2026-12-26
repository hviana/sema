# Thresholds — Derived, Never Tuned

> **Law:** every decision cutoff is a formula over the vector dimension `D`, the
> perception window `W` (`maxGroup`) or the corpus size `N`, and the formula
> must say what the cutoff means: one that only reproduces a number at one `W`,
> `D` or `N` is a coincidence, not a derivation. `config.ts` holds capacities
> and budgets only, never a threshold.

**Why.** A kept memory grows, and a fixed number silently changes meaning as
`N`, `D` or a span's length changes. A derived bar is measured against the
medium's own chance and scale, so nothing is fitted to data or expires with it.
With nothing fitted, a wrong answer indicts a law, never a parameter.

## Three sources of scale

**`D`: chance.** Random unit vectors have cosine about `N(0, 1/D)`, so one noise
unit is `1/√D`.

- `estimatorNoise = 1/√D` It bars what vectors estimate; quantities the kernel
  reads off the bytes carry no such noise, and two contents of `n` bytes are
  told apart by more than one gram, `gramShare = 1/(|SCALES|·n)` (`kernel.ts`).
- `significanceBar = 3/√D`, three noise units above chance: the null of
  independent vectors. Halos share the corpus's common company, so on them it
  only ranks and company as evidence is held to `conceptThreshold`; a role
  (`role.ts`) keeps its common frame windows, so only a role below the bar is
  evidence, and it refuses a canonical site.
- `conceptThreshold = 0.5 + 0.5/√D`, for halo concept sharing: the structural
  midpoint plus half a noise unit
- `profileCapacity = ⌊√D⌋`, the terms a superposition holds before each falls
  below noise

**`W`: the perception quantum.** Below one window, a byte overlap is chance.

- `identityBudget(D, W, len) = ⌊min(W, len/√D)⌋`: the foreign bytes, in one run,
  a form may differ by and still be another writing of the same
- `DAMAGE = 1/(2W)`: the share of a form's symbols that may change, each on its
  own, half a window in every one; `reachThreshold`, the mean of
  `(1 − 1/(2W))^m`, what it leaves of the form, and `damageLeaves`, of one gram
- `WINDOW_MASS = W·|SCALES|`: the grams a window adds to what stands before it,
  the least that tells two readings apart
- canonical windows of `W−1` and `W` bytes, and `chainReach = W²`

**`N`: commonness,** with `corpusN = max(2, edge sources)`.

- `hubBound = ⌈√N⌉`, the bound on every `LIMIT` read (`hubCap` on lists)
- `consensusFloor = ln N + ½`, for pooled climb votes
- `atomReach = max(1, ⌈N·W/256⌉)`; past `hubBound` it sets a cost regime only
  (recognition, the chart, the cross-region budget; the whole question is always
  read), since an atom never votes (`saturation.md`)

Two bars are scale-free: `dominates(part, whole) = 2·part > whole`, a strict
majority, and `AGREEMENT = 2`, the fewest instances that make a pattern rather
than an accident.

Three length scales live in `geometry.ts`: `phraseCap(len, W) = len·W` (a
`len`-byte span with a slot replaced), `instanceCap(len) = 2·len` (the
question's frame around another filler) and `twoQuanta(W) = 2W` (the least a
composition, a meet or a carried slot stands on).

The vector bars meet RaBitQ estimates, not exact cosines: benign for inequality
gates over broad regions, and why no bar ever decides identity
(`exact-vs-approximate.md`).

The formulas live in `src/geometry.ts`, `src/mind/traverse.ts` (corpus scale)
and `src/mind/canonical.ts` (windows). A new bar is added there, never to
`config.ts`.

## Two derivations that bite

**Identity is a budget of bytes, not a cosine.** A cosine weighs a changed run
by how new its grams are and how long the rest is: the same bar passes four
windows of foreign bytes in a long span and refuses one repeated byte in a short
one. An identity claim tolerates one run of at most a window, and at most `1/√D`
of the span: below `√D` bytes, none.

**A bar is priced for one quantity only.** `consensusFloor` is calibrated for
pooled climb votes, where each region contributes at most `ln(N/c) ≤ ln N`, so
`ln N + ½` asks for corroboration beyond one maximally specific region.
`chooseNext`'s support count is different: it is bounded by retellings of one
fact and does not grow with `N`. Gating that count by `consensusFloor` must
eventually fail: at N≈325K it refuses a 2-against-1-1-1 corroboration, falling
back to a noisy concept hop.

## Pins

- `test/64` — `identityBudget` and `reachThreshold`, and what each scales with.
- `test/40` — `consensusFloor` must not gate `chooseNext`'s support counts.
- `test/78` — `atomReach`/`atomIsHub`: the scale regime recognition reads; a
  one-byte question is still read whole past it.
- `test/35-attention-confidence` — a byte atom never votes, at any corpus size.
