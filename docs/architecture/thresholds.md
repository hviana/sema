# Thresholds — Derived, Never Tuned

> **Principle:** every decision cutoff is a formula over the vector dimension
> `D`, the perception window `W` (`maxGroup`) or the corpus size `N`, and the
> formula must say what the cutoff means: one that only reproduces a number at
> one `W`, `D` or `N` is a coincidence, not a derivation. `config.ts` holds
> capacities and budgets only, never a threshold.

**Why.** A kept memory grows, and a fixed number silently changes meaning as
`N`, `D` or a span's length changes. A derived bar is measured against the
medium's own chance and scale, so nothing is fitted to data or expires with it.
With nothing fitted, a wrong answer indicts a principle, never a parameter.

## Three sources of scale

**`D`: chance.** Random unit vectors have cosine about `N(0, 1/D)`, so one noise
unit is `1/√D`.

- `estimatorNoise = 1/√D` bars what vectors estimate; quantities the kernel
  reads off the bytes carry no such noise, and two contents of `n` bytes are
  told apart by more than one gram, `gramShare = 1/(|SCALES|·n)` (`kernel.ts`).
- `significanceBar = 3/√D`, three noise units above chance: the null of
  independent vectors. Halos share the corpus's common company, so on them it
  only ranks or proposes, and company as evidence is held to `conceptThreshold`;
  a role (`role.ts`) keeps its common frame windows, so only a role below the
  bar is evidence, that a canonical site stands for another use.
- `conceptThreshold = 0.5 + 0.5/√D`, for halo concept sharing: the structural
  midpoint plus half a noise unit.
- `profileCapacity = ⌊√D⌋`, the terms a superposition holds before each falls
  below noise.

**`W`: the perception quantum.** Below one window, a byte overlap is chance.

- `DAMAGE = 1/(2W)`: the share of a form's symbols that may change, each on its
  own, half a window in every one; `reachThreshold`, the mean of
  `(1 − 1/(2W))^m`, what it leaves of the form, and `damageLeaves`, of one gram.
- `WINDOW_MASS = W·|SCALES|`: the grams a window adds to what stands before it,
  the least that tells two readings apart.
- Canonical windows of `W−1` and `W` bytes, and `chainReach = W²`, the least a
  reading looks at whatever the corpus: the contexts sampled to name one thing.
  `sampleOf = W³`, the forms read to find them among others.

**`N`: commonness,** with `corpusN = max(2, edge sources)`.

- `hubBound = ⌈√N⌉`, the bound on what one read may take (`hubCap` on lists);
  `readAllowance = max(√N, W²)`, the forms that may hold a span before it is
  common and what one reading may spend (`bounded-reads.md`).
- `consensusFloor = ln N + ½`, for pooled climb votes.
- `atomReach = max(1, ⌈N·W/256⌉)`, the contexts a byte is in by chance. Past
  `hubBound` (`atomIsHub`) bytes and spans under a window are no sites, unless
  they are the whole question; the chart fuses only what a recognised form is
  part of; and the cross-region walks share one budget. An atom votes at no
  scale (`saturation.md`).

Two bars are scale-free: `dominates(part, whole) = 2·part > whole`, a strict
majority, and `AGREEMENT = 2`, the fewest instances that make a pattern rather
than an accident.

Three length scales live in `geometry.ts`: `phraseCap(len, W) = len·W` (a
`len`-byte span with a slot replaced), `instanceCap(len) = 2·len` (the
question's frame around another filler) and `twoQuanta(W) = 2W` (the least a
composition, a meet or a carried slot stands on).

A bar read on an index's hits meets RaBitQ estimates, not exact cosines: benign
for inequality gates over broad regions, and why no bar ever decides identity
(`exact-vs-approximate.md`).

The formulas live in `src/geometry.ts`, `src/kernel.ts` (grams),
`src/mind/scale.ts` (corpus scale) and `src/mind/canonical.ts` (windows). A new
bar is added there, never to `config.ts`.

## Two derivations that bite

**Identity but for damage is counted, not a cosine.** A cosine weighs a changed
run by how new its grams are and how long the rest is: the same bar passes four
windows of foreign bytes in a long span and refuses one repeated byte in a short
one. Two forms are the same but for damage when each writes the other: at most
one symbol of it or a `DAMAGE` share is missing, or its grams survive at
`damageLeaves`, and no whole window is (`survives`, `Held.is`).

**A bar is priced for one quantity only.** `consensusFloor` is calibrated for
pooled climb votes, where each place of the question contributes at most
`ln(N/c) ≤ ln N`, so `ln N + ½` asks for corroboration beyond one maximally
specific place. `chooseNext`'s support count is different: it is bounded by
retellings of one fact and does not grow with `N`. Gating that count by
`consensusFloor` must eventually fail: at N≈325K it refuses a 2-against-1-1-1
corroboration, falling back to a noisy concept hop.

## Pins

- `test/64`, `test/63` (8.5) — each bar is its formula, and `reachThreshold` is
  what the damage it names leaves of a content.
- `test/40` — `consensusFloor` must not gate `chooseNext`'s support counts.
- `test/78` — past `atomIsHub` a form that leads on is still recognised, a
  fragment is not, and a one-byte question is still read whole.
- `test/35-attention-confidence` — a byte atom never votes, at any corpus size.
