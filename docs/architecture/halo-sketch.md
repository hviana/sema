# Halo — Distributional Memory

> **Law:** a node's halo is the superposition of the company it was deposited
> in. It measures nearness of _use_, independently of the gist, which measures
> nearness of _form_. It is a statistic over the record: it may propose, never
> decide (`exact-vs-approximate.md`).

The gist puts `colour` near `colours`. Only the halo can put `colour` near
`hue`, two words whose bytes have nothing in common.

## How a halo is poured

Each deposited fact `(context → continuation)` makes two pours (`ingestPair`):

- the context receives the continuation's profile, bound to seat 1, _what it led
  to_;
- the continuation receives the context's profile, bound to seat 0, _what led to
  it_.

Pours add. Each profile is normalized, so one episode pours one unit of mass
(`haloMass` counts episodes). Addition forgets order and keeps proportion: a
statistic, not a record. The two wholes alone are poured, and parts keep company
through the profile's sketch: poured into the parts, company would measure
collocation (parts of one context at 0.74) over use (0.19).

## Company by type, not by token — the profile

A partner's own signature (`companySignature`, a random unit vector seeded by
its node id) records a token: "occurred near node #4711992". Whole deposits
almost never recur (whole-span dedup on the trained store is 0.98×), so by
tokens alone genuine synonyms are quasi-orthogonal: the best distributional
sibling of `Eiffel Tower` scores 0.146 against a bar of 0.516.

So `companyProfile` superposes the partner's own signature with the signatures
of its **bottom-k constituent sketch**: the `k = profileCapacity(D) = ⌊√D⌋`
minimal units of its subtree with the smallest identity-keyed priority.

- **The sketch descends to every depth.** Content-defined cuts depend on the
  surrounding bytes, so a shared unit such as `Paris` is often not a top-level
  chunk of either partner. A depth-1 read gives 0.0319 where an unrelated
  control gives 0.0416: no signal.
- **The sketch is independent of arrival order.** A stop rule like "descend
  until a unit is attested twice" depends on which partner was trained first,
  and its pairs never meet (0.0165 against 0.0375). The priority is a hash of
  the unit's id, so a unit shared by two partners is kept by both or by neither.
- **Hubs are excluded, but still descended into.** A unit with more than `√N`
  parents (`is`, `the`) would put one shared term into every profile, all halos
  would correlate, and the concept bar's null model would collapse. Byte atoms
  are skipped for the same reason. So is a unit that dominates the partner,
  because that unit is the partner itself.
- **Composable and durable.** Bottom-k of a union is bottom-k of the children's;
  stored sketches (`sketchGet`/`sketchPut`) make a partner met again `O(k)`.

Every term is a seeded function of a node identity, never of a gist, so spelling
cannot leak into use. Two partners sharing `j` of `k` sketched constituents meet
at `j/(1+k)`. As `N` grows, which terms are excluded as hubs may change, never
which units are sketched.

`k = √D` is a correctness limit, not a budget. Beyond it, one more term
contributes less than `1/√D`, the estimator's noise, and dilutes every accepted
term.

## Storage — the row is the exact sum

| Layer     | Form                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| durable   | integers: each profile is rounded once, to ±1 or ±3 half-deviations a component, and added. 2 bits at one episode, then the fewest that hold the sum (4, 8, 16, 32) |
| ANN index | 1-bit RaBitQ, answering only "which halos are near this one?"                                                                                                       |

Nothing is rounded again, so a halo keeps the proportion of its episodes however
many they are, and the same episodes in any order are the same row.

A halo re-enters the index when its mass is at most 4 or a power of two, so
index writes are `O(log mass)`.

Signatures are keyed on node ids, so halo comparisons survive a Mind seeded
unlike its store; gist comparisons do not (`determinism.md`).

## Where halos are read

| Use                                                                               | Gate                      |
| --------------------------------------------------------------------------------- | ------------------------- |
| admission: a form _leads somewhere_ if `hasNext \|\| hasHalo` (`store.md`)        | existence probe           |
| `locate`'s second tier (halo role), `alignGraded`'s halo-matched sites            | best halo mate            |
| synonym tiers: junction bridge, `crossRegionVotes`                                | `conceptThreshold`        |
| every substitution, graded by the licence (`exact-vs-approximate.md`)             | refuted / shown / unread  |
| concept hops: an edge-less form borrows a halo sibling's continuation (`CONCEPT`) | `conceptThreshold`        |
| CAST's analogy strength                                                           | `conceptThreshold`        |
| `chooseNext`: halo mass breaks ties after `prevCount`                             | ordering only             |
| a step named by its use: halos rank, the licence decides (`evidence.md`)          | `significanceBar` (ranks) |
| articulation: an answer's form (never the whole) voiced as the asker's synonym    | `conceptThreshold`        |

The bars are derived in `geometry.ts` (`thresholds.md`).

`haloMass` and `hasHalo` are point probes. `halo(id)` is the bounded vector
read, and `resonateHalo` is the capped ANN query.

## Pins

- `test/08` — halo persistence, the exact sum, the `haloMass`/`hasHalo`
  contract, and the index surviving a reopen.
- `test/76-type-level-company` — company shared by type: synonyms meet through
  their constituents.
- `test/29` C1 — CAST's halo-tier analogy evidence; byte atoms would silence it.
- `test/35-ivf` — the RaBitQ-IVF contract under the halo index.
