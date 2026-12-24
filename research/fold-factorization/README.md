# Fold factorization — research record

Status: **laboratory result, not part of the engine.** `src/` is unchanged. The
algebraic property and the mechanism below were checked in isolation; the
mechanism has **not** been integrated into Sema, and neither the test suite nor
inference had been run with it at this stage. The follow-up, with the engine
integration, the full suite and the proofs of what this family cannot do, is in
[LIMITS.md](LIMITS.md): the mechanism is **not adopted**. A different mechanism, with
the gradualness in the position operator, reaches the original goal in the
laboratory and is also not in the engine: [BAND.md](BAND.md). Later rounds:
[OCCURRENCE.md](OCCURRENCE.md) and the current one, [NOVELTY.md](NOVELTY.md),
whose verdict is also "not adopted": far more stable, not better at answering.
In progress: [SCALE.md](SCALE.md), content at every scale and units counted once.

Two problems, kept separate: the similarity **floor** between unrelated texts,
and the **structural invariance** of the fold (close contents get different
trees, so their vectors diverge). Base commit: `d81bcd6`.

## 1. The property

Let `P_C(i)` be the effective permutation of byte `i` inside child `C`, and
`P_T(i)` inside a parent `T`. The fold is compositional when one `R(T,C)`,
independent of `i`, gives

    P_T(i) = R(T,C) · P_C(i)

**Lemma.** This holds for every parent iff the relative address
`P(i)⁻¹·P(j)` is intrinsic to the child.

**Where gradualness can live.** A similarity `⟨x, M y⟩` survives the transport
of a child into any parent iff `RᵀMR = M`; for permutations, iff `M` commutes
with every `R`. So tolerance to displacement cannot be put in the address: it
has to be a metric in the commutant of the transports.

- In HEAD the eight drawn seats leave a commutant of dimension **2** (identity
  and the constant direction, which is the floor). Measured on the default seed
  at D=1024. No adjustment makes that composition consistently gradual.
- If the transport depends only on displacement, `R` is a homomorphism of the
  position monoid. The fixed points of `Rᵗ` include those of `R`, so
  `κ(t) = fix(Rᵗ)/D ≥ κ(1)`: with a generic alphabet and an unfiltered
  measure, such an address cannot give a decaying graded kernel.
- For one rotation ring of D coordinates the commutant has dimension **D**: all
  circulant filters. Two rings give D+2.

## 2. The mechanism (semidirect fold)

State `(g, n)`, half of the coordinates counting from the start of the node and
half from its end, `R` = one-step rotation of each half's ring:

    (g,n)·(h,m) = ( A: g_A + Rⁿ h_A ,  B: Rᵐ g_B + h_B ,  n+m )

Inside a cell, bytes are bound by local seat plus the cell's tail. A fixed
filter `F = Σ w_j Rʲ` (superposed permutations) is applied only when measuring;
nodes keep the unfiltered vector. `F` commutes with every `R`, and the
similarity kernel is the autocorrelation of `w`.

Checked (`kern/alg.mjs`): associativity over random trees, transport of a child,
commutation of the filter and norm under transport all with error 0; linearity
1e-7; the filter is invertible.

## 3. Why the tiles fail

"Tiles" (`kern/lib9.mjs`) showed that gradualness is possible, but break the
factorization in 12 of 12 cases (`kern/fator.mjs`), for two independent reasons:
`floor((o+c)/w)` carries, so placing the child changes which cells share a tile;
and independently drawn permutations per tile do not form a group, so it fails
even at aligned offsets.

## 4. Measurements

2,000-byte texts, D=1024, 4 seeds, all with the Householder alphabet; semidirect
with tail naming and kernel widths 1, 4, 16 (`kern/e13.mjs`, `kern/recup2.mjs`):

| cosine unless noted               | HEAD     | tiles | semidirect |
| --------------------------------- | -------- | ----- | ---------- |
| compositional                     | yes      | no    | yes        |
| 5% of bytes substituted           | 0.13     | 0.52  | 0.34       |
| 5 insertions                      | 0.68     | 0.89  | 0.80       |
| 16-byte prefix added              | **0.95** | 0.78  | 0.70       |
| first 10% cut                     | **0.73** | 0.56  | 0.48       |
| halves swapped (should fall)      | 0.09     | 0.08  | -0.01      |
| roles swapped, short (should fall)| 0.40     | 0.50  | 0.48       |
| spread between unrelated texts    | 0.03     | 0.04  | 0.06       |
| noisy retrieval, exact recall@1   | 0.57     | 1.00  | 0.94       |
| 60% excerpt, exact recall@1       | 0.52     | 0.70  | **0.17**   |

**Excerpts.** By the factorization, an excerpt inside its parent is `Rᵒ` times
the excerpt alone, so `o` can be recovered from the vectors by circular
correlation. Aligned this way the right text ranked first in 320 of 320
searches, at the right offset (HEAD: 18–50%). Noise-free excerpts, 200
candidates (`kern/alinha.mjs`). The comparison is with whole-gist search. Against
an index over HEAD's nodes, as the store keeps, the advantage disappears
([LIMITS.md](LIMITS.md) §2).

## 5. The price, and limits

- **More gradual means noisier:** `σ = √(Σκ²/D)` matched 20 combinations of
  kernel and dimension (`kern/preco.mjs`). Returning to a spread of 0.03 with
  widths 1, 4, 16 needs D near 3,000.
- **Ring capacity:** addresses repeat every D/2 cells: 512 cells at D=1024,
  about 2.7 KB of text.
- **Repetition:** `a×64` and `a×65` stay near 0.98. That is the tolerance to
  one insertion; content hashing, not the vector, tells them apart.
- HEAD is better on prefixes, cut starts and unaligned excerpts.

## 6. The floor: Householder on the unmodified HEAD

The group generated by the seats has one orbit, so the constant direction is the
only one all of them preserve, and its energy adds up coherently with length. A
reflection that takes that direction to one orthogonal to the alphabet removes
the floor while preserving every inner product between bytes.

| D            | mean floor at 4 KB (8 seeds)                            |
| ------------ | ------------------------------------------------------- |
| 257 and over | 0.07–0.49 → about 0.01 (exact)                          |
| 256          | 0.20 → 0.002 (least-energy direction, residue 1e-9)     |
| 128, 64, 32  | 0.30 → 0.04, 0.53 → 0.32, 0.53 → 0.40 (partial)         |

Noisy retrieval at D=1024: exact recall@1 0.48 → 0.53 (8 seeds). Full suite:
936/936 on HEAD, 931/936 with Householder. One of the five is a throughput test
that passes alone; the other four also fail under plain redrawn alphabets. Over
13 sensitive files and 6 alphabets: 25 failures without it, 29 with it. So it is
**not adoptable as is**: tests depend on the current alphabet.

## 7. Reproducing

    npm install                                   # in the repository
    research/fold-factorization/setup.sh /tmp/lab # rebuilds every copy from git + patches
    export SEMA_LAB=/tmp/lab; cd /tmp/lab/kern
    node alg.mjs; node fator.mjs; node dims.mjs 1024; node preco.mjs 1024; node alinha.mjs 42

- `patches/` — against `d81bcd6`: Householder alone; with the earlier tie-break
  refinement; with the tiles prototype; and the exports the lab needs.
- `kern/` — every experiment, negative ones included (`e1`–`e13`, `lib*`).
- `kern2/` — the follow-up; `f2.py` also needs numpy and scipy.
- `results-and-logs.tar.gz`, `results-and-logs-2.tar.gz` — raw outputs and suite
  logs of each stage.

## 8. Outcome

The integration was carried out in a copy of the engine and refused: see
[LIMITS.md](LIMITS.md).
