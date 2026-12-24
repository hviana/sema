# Occurrence phases: the fold after BAND (work in progress)

`g = Σ_i Φ(r_h(i)) · R(i) · C(b_{i-1}, b_{i-2}, b_{i-3}) · v(b_i)`, every factor
orthogonal. `C`: affine coordinate maps of the W−1 previous bytes. `R`: a plane
turns by `i/λ_h`, λ log-uniform on [W, W⁵], even planes counted from the left end
and odd ones from the right. `Φ`: the r-th occurrence of one W-gram turns the plane
by a pseudo-random angle, over occurrences closer than one full turn of the plane.
The gist is a function of the bytes, not of the tree.

- `kern4/`: corpora split dev / validation / final, families (`fold4`–`fold8`),
  battery `b1.mjs`, constituent recovery `cap.mjs`, end-to-end `f2.mjs`, `f3.mjs`.
- `kern5/position.ts`: the same fold composed from its children; `eq.mjs` checks
  it against the definition (relative error ≤ 1.5e-6 on every tree tried).
- `patches/occurrence-phase+consumers.patch`: engine copy (`SEMA_FOLD=f7`),
  consumer rules behind `SEMA_TIER=1`, `SEMA_POOL=1`; `patches/consumers.patch`
  is the same rules on the original fold.

State: NOT accepted. 19 of 936 engine tests fail with the new fold and the new
rules; the control (original fold, same rules) is being measured.
