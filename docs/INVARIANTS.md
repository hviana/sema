# INVARIANTS — Where Each Principle Lives and What Pins It

`AGENTS.md` §2 names the six invariants every change keeps. This table routes
every principle (numbered as in `INDEX.md`, the supporting ones last) to the
code that defines it and the tests that fail when it breaks.

| #  | Principle              | Defined in                                                                                                                                                                    | Pins                                                                                        |
| -- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1  | Determinism            | `config.ts` (`seed`), `alphabet.ts`, `choice.ts` (`guidedFirst`, `chooseNext`), `canonical.ts` (`learntAt`)                                                                   | `test/20`, `test/42`                                                                        |
| 2  | Derived thresholds     | `geometry.ts` (`atomReach`, `chainReach`, `sampleOf`), `scale.ts` (`corpusN`, `hubBound`)                                                                                     | `test/40`, `test/63`, `test/64`, `test/78`                                                  |
| 3  | Exact decides          | `primitives.ts` (`resolve`), `match.ts` (`locate`, `alignGraded`), `substitution.ts` (`substitutionGrade`), `role.ts`, `resonance.ts`, `attention.ts`, `kernel.ts`, `held.ts` | `test/49`, `test/51`, `test/56`, `test/71`                                                  |
| 4  | One cost currency      | `graph-search.ts` (`MICRO`…`PASS`), `src/derive` (min, +), `attention.ts` (`poolVotes`, +, +), `pipeline.ts` (`weigh`)                                                        | `test/04`, `test/55`, `test/151`                                                            |
| 5  | Match → project → gate | `match.ts`                                                                                                                                                                    | `test/31`, `test/47`, `test/76-reference-binding`                                           |
| 6  | Inference isonomy      | `mechanisms.ts`, `pipeline-mechanism.ts` (`PipelineMechanism`, `Precomputed`), `pipeline.ts` (`think`, `worthRunning`), `licence.ts` (`judge`), `composition.ts`              | `test/04`, `test/33`, `test/93`, `test/153`, `test/160`                                     |
| 7  | Commonality            | `traverse.ts` (`reachOf`), `windows.ts` (`isHubAt`, `framing`), `geometry.ts` (`dominates`, `AGREEMENT`), `weave.ts` (`depthOf`)                                              | `test/17`, `test/34`, `test/73`                                                             |
| 8  | Bounded reads          | `store.ts` (`*First`, `containersSlice`, `has*`, `bytesPrefix`, `above`), `scale.ts` (`hubBound`, `hubCap`)                                                                   | `test/14`, `test/89`, `test/90`, `test/119`                                                 |
| 9  | Store                  | `store.ts` (`AbstractStore`, `intern`), `store-sqlite.ts`, `mind.ts` (`rebuildDerived`)                                                                                       | `test/02`, `test/08`, `test/36-bloom`                                                       |
| 10 | Fold contract          | `geometry.ts` (`closings`, `contentIdentity`) , `position.ts`, `primitives.ts` (`branchNaming`), `canonical.ts`, `canon.ts`                                                   | `test/59`, `test/63`, `test/75`, `test/148`, `test/152`, `test/191`, `test/194`, `test/196` |
| 11 | Memoization            | `pipeline-mechanism.ts` (`Precomputed`), `mind.ts` (`beginResponse`, `endResponse`)                                                                                           | `test/42`, `test/155.4`, `test/157.8`                                                       |
| 12 | Saturation             | `traverse.ts` (`climbOf`), `draw.ts`, `holders.ts` (`formsAbove`), `junction.ts` (`junctionContainers`), `resonance.ts` (`pivotsOf`), `types.ts` (`SaturationStop`)           | `test/16`, `test/27`, `test/34`, `test/52`                                                  |
| 13 | Meter                  | `meter.ts`, `Precomputed.shared`                                                                                                                                              | `test/55`                                                                                   |
| 14 | Closure                | `derivation.ts` (`admissible`, `advance`, `closeOver`)                                                                                                                        | `test/133`–`139`, `test/142`, `test/143`, `test/149`, `test/195`                            |
| 15 | Witnessed evidence     | `evidence.ts` (`witness`, `windowIndex`), `choice.ts` (`chooseNext`, `answersOtherQuestions`), `entities.ts` (`coInstanceFrame`), `windows.ts` (`scaffoldExtents`)            | `test/154`–`158`                                                                            |
| –  | Licence                | `licence.ts` (`judge`, `licenceOfQuestion`), `held.ts` (`Held`)                                                                                                               | `test/49`, `test/160`, `test/190`                                                           |
| –  | Halo                   | `learning.ts` (`companyProfile`), `store.ts` (`pourHalo`), `sema.ts` (`companySignature`)                                                                                     | `test/08`, `test/76-type-level-company`, `test/77`, `test/196`                              |
| –  | Caches                 | `store.ts` (`BoundedMap`), `memo.ts` (`LifeMemo`)                                                                                                                             | `test/91`, `test/96`                                                                        |
| –  | Factored machinery     | one definition each (`factored-machinery.md`)                                                                                                                                 | `test/137`                                                                                  |

## Honest silence

Every principle above serves one contract the code cites by this file's name:
**when the evidence does not decide, say less, never something invented.** A
budget that runs out abstains and is counted (`junctionBudgetExhausted`). A
question whose every window is scaffolding names no form. A form the question
does not ask is refused, however near (`licence.md`), and when nothing accounts
for the question, the price makes silence the lightest answer. A gap is honest;
an assembly of content the evidence did not license is a fabrication. Pinned by
`test/28`, `test/73` and `test/84`.
