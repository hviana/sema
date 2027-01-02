# Halo — Distributional Memory

> **Principle:** a node's halo is the superposition of the company it was
> deposited in. It measures nearness of _use_, independently of the gist, which
> measures nearness of _form_. It is a statistic over the record: it may
> propose, never decide (`exact-vs-approximate.md`).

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
through the profile's constituents: poured into the parts, company would measure
collocation (parts of one context at 0.74) over use (0.19).

## Company by type, not by token — the profile

A partner's own signature (`companySignature`, a random unit vector seeded by
the hash of its bytes) records a token: "occurred near this very deposit". Whole
deposits almost never recur, so by tokens alone genuine synonyms are
quasi-orthogonal: the best distributional sibling of `Eiffel Tower` scores 0.146
against a bar of 0.516.

So `companyProfile` superposes the partner's own signature with the signatures
of its **bottom-k constituents**: the `k = profileCapacity(D) = ⌊√D⌋` windows of
`W` bytes it writes whose hashes are smallest (`constituents`).

- **Windows, not pieces of the fold.** A cut depends on the surrounding bytes,
  so a shared unit such as `Paris` is often no node of either partner. A read of
  the top-level pieces gives 0.0319 where an unrelated control gives 0.0416: no
  signal.
- **Independent of arrival order.** A stop like "descend until a unit is
  attested twice" depends on which partner was trained first, and its pairs
  never meet (0.0165 against 0.0375). The priority is a hash of the unit's
  bytes, so a unit shared by two partners is kept by both or by neither.
- **Hubs are read, but not superposed.** A unit more than `readAllowance` forms
  hold (`is`, `the`) would put one shared term into every profile, all halos
  would correlate, and the concept bar's null model would collapse. Nor is a
  unit that dominates the partner, because that unit is the partner itself. A
  byte atom is no unit.

Every term is a seeded function of an identity, never of a gist, so spelling
cannot leak into use. Two partners sharing `j` of `k` superposed constituents
meet at `j/(1+k)`. As `N` grows, which terms are excluded as hubs may change,
never which units are read.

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

Signatures are keyed on content, where a node id would follow how many pieces
the cut had left before it, so halo comparisons survive a Mind seeded unlike its
store; gist comparisons do not (`determinism.md`).

## Where halos are read

A span that no deposit learnt whole has a company too: `spanHalo` bundles the
halos of the `chainReach(W)` oldest contexts that hold it whole and lead on, out
of `sampleOf(W)` forms read above its rarest window.

| Use                                                                                                       | Gate                        |
| --------------------------------------------------------------------------------------------------------- | --------------------------- |
| admission: a form _leads somewhere_ if `hasNext \|\| hasHalo` (`store.md`)                                | existence probe             |
| `locate`'s second tier (halo role), `alignGraded`'s halo-matched sites                                    | `conceptThreshold`, licence |
| synonym tiers: junction bridge, `crossRegionVotes`                                                        | `conceptThreshold`, licence |
| every other substitution (`exact-vs-approximate.md`)                                                      | `significanceBar`, licence  |
| concept hops: an edge-less form borrows a halo sibling's continuation (`CONCEPT`)                         | `conceptThreshold`, licence |
| CAST's analogy strength                                                                                   | `conceptThreshold`          |
| `chooseNext`: halo mass breaks ties after `toldCount`; a reverse projection with no guide picks by it     | ordering only               |
| a step named by its use: halos rank, the licence decides (`evidence.md`)                                  | `significanceBar`, licence  |
| articulation: an answer's form (never the whole) voiced as the asker's synonym, which no step to it wrote | `conceptThreshold`, licence |

The bars are derived in `geometry.ts` (`thresholds.md`). The licence is what the
corpus says of the swap: refuted, shown, or unread, when company alone carries
it.

`haloMass` and `hasHalo` are point probes. `halo(id)` is the bounded vector
read, and `resonateHalo` is the capped ANN query.

## Pins

- `test/08` — halo persistence, the exact sum, the `haloMass`/`hasHalo`
  contract, and the index surviving a reopen.
- `test/76-type-level-company` — company shared by type: synonyms meet through
  their constituents.
- `test/77` — a profile stops at the representation's capacity, and its reads do
  not grow with the partner or the corpus.
- `test/196` — a form's kin are the same wherever the fold cut it.
- `test/47` — CAST's halo tier stands alone only at the concept threshold.
- `test/35-ivf` — the RaBitQ-IVF contract under the halo index.
