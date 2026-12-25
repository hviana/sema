// meter.ts — the one computational-usage accounting surface.
//
// A Meter counts the WORK one inference call performs, layer by layer, so a
// slow response can be attributed instead of guessed at.  It is the profiling
// counterpart of the rationale: the rationale says WHY an answer was chosen,
// the meter says WHAT IT COST to choose it.
//
// Four contracts, all load-bearing:
//
//   1. NEVER READ BY INFERENCE.  No counter may reach a decision, a threshold,
//      or an ordering.  Determinism (determinism.md) survives
//      only because the meter is write-only from the engine's point of view.
//   2. OFF BY DEFAULT, AND FREE WHEN OFF.  Every call site is `meter?.x++` on
//      a null field.  Nothing allocates, nothing is keyed, nothing is timed
//      unless a Meter is attached (`new Mind({ profile: true })`).
//   3. COUNTS, NOT TIMES, ARE THE PRODUCT.  Counters are deterministic — the
//      same query on the same store meters identically, so a regression is
//      diffable.  `elapsedMs` and the per-phase millisecond totals are the
//      only non-deterministic fields and are reported separately.
//   4. ONE DEFINITION.  This file is the only place a counter name exists.
//      A layer that wants to be visible bumps a field here; it does not grow
//      a private counter (the pattern `danglingReads`/`compactFailures` in
//      store.ts predates this file and stays — those are HEALTH counters,
//      session-lifetime and error-shaped, not per-response work).
//
// Layering: this module imports nothing.  store.ts, the mind, and the graph
// search all reference it, and it references none of them.

/** Per-phase accumulation — one entry per mechanism `floor`/`run` and per
 *  named stage.
 *
 *  PHASES NEST, AND ARE NOT DISJOINT.  `think` contains every mechanism
 *  phase; a mechanism's `floor` contains whatever shared analysis it
 *  first-touched (`attention`, `weave`).  Read a phase as "wall-clock
 *  spent inside this, inclusive" — never sum them and expect the total.
 *  `CostReport.elapsedMs` is the only whole.
 *
 *  Shared analyses are charged to THEMSELVES, not to the mechanism that
 *  first-touched them: the first toucher pays the wall clock, but every
 *  later consumer gets the result free, so blaming it would misread which
 *  work is expensive.  (Before this, the profile read "cast.floor costs
 *  2.9 s"; what actually cost 2.7 s of that was the consensus climb, which
 *  cast merely paid for on everyone's behalf.) */
export interface PhaseCost {
  /** How many times the phase ran. */
  calls: number;
  /** Wall-clock milliseconds spent inside it (non-deterministic). */
  ms: number;
  /** Work counters accrued INSIDE this phase — the same names as
   *  {@link CostReport.counters}, differenced across the phase's entry and
   *  exit, summed over its calls.  Deterministic, unlike `ms`, and the field
   *  that answers "which phase did those 75,000 byte reads?" — a question a
   *  whole-response counter total cannot.  Inclusive, like `ms`: a nested
   *  phase's work is counted in its parent too. */
  counters: Record<string, number>;
}

/** A snapshot of one inference call's computational usage.  Plain data —
 *  JSON-serialisable, diffable between runs. */
export interface CostReport {
  version: 1;
  /** Wall-clock milliseconds of the whole call (non-deterministic). */
  elapsedMs: number;
  /** Query length in bytes — the scale every other number is read against. */
  queryBytes: number;
  /** Deterministic work counters, by layer. */
  counters: Record<string, number>;
  /** Per-phase call counts and millisecond totals, insertion-ordered.
   *  NESTED — see {@link PhaseCost}; do not sum. */
  phases: Record<string, PhaseCost>;
}

/** The mutable accumulator.  One is created per profiled inference call and
 *  handed to every layer through `ctx.meter` / `store.meter`. */
export class Meter {
  // ── Store: content reads ────────────────────────────────────────────────
  /** `store.get` — one node record materialised (cache hit or DB row). */
  nodeRecords = 0;
  /** `store.bytes` / `store.bytesPrefix` — one reconstruction request. */
  byteReads = 0;
  /* * Bytes actually handed back by those reads — the real I/O volume, and the
   *  number that exposes an unbounded read (bounded-reads.md) that a call count
   * alone hides. */
  bytesRead = 0;
  /** `store.contentLen`. */
  lenReads = 0;

  // ── Store: content-addressed identity ───────────────────────────────────
  /** `store.findLeaf`. */
  leafLookups = 0;
  /** `store.findBranch`. */
  branchLookups = 0;
  /** `store.canonFind` — equivalence-class candidate proposal. */
  canonLookups = 0;

  // ── Store: structure (parents / containment) ────────────────────────────
  /** `parents` + `parentsFirst` — materialising parent reads. */
  parentReads = 0;
  /** Reads the near dedup issued to PROPOSE a target by shared structure
   *  (store.ts `nearDedupTarget`): one range read per end kid. */
  nearDedupParentReads = 0;
  /** The wholes those reads returned, already in the length band. */
  nearDedupParentRows = 0;
  /** End kids passed as hubs (more parents than the hub bound). */
  nearDedupHubs = 0;
  /** Whole forms the climb proposed (length window + learnt whole). */
  nearDedupProposals = 0;
  /** Branches the near dedup merged onto an existing whole form. */
  nearDedupMerges = 0;
  /** `hasParents` — indexed existence probe. */
  parentProbes = 0;
  /** `chainRun` — one bounded transparent-chain climb. */
  chainRuns = 0;
  /** `containers` + `containersSlice`. */
  containerReads = 0;
  /** `hasContainers` — indexed existence probe. */
  containerProbes = 0;

  // ── Store: learned edges ────────────────────────────────────────────────
  /** `next` + `nextFirst`. */
  edgeReads = 0;
  /** `hasNext` — indexed existence probe. */
  edgeProbes = 0;
  /** `prev` + `prevFirst`. */
  prevReads = 0;
  /** `prevCount` — indexed count probe. */
  prevProbes = 0;

  // ── Store: halo ─────────────────────────────────────────────────────────
  /** `halo` — one halo vector decoded. */
  haloReads = 0;
  /** `hasHalo` + `haloMass` — probes that never decode a vector. */
  haloProbes = 0;
  /** `learntWhole` — the point probe of the whole record. */
  wholeProbes = 0;
  /** `Held.at` — stored forms read against the question on their bytes. */
  formsHeld = 0;
  /** Steps the question named by the USE of a span (traverse.ts `byUse`). */
  useNamings = 0;

  // ── Extensions ──────────────────────────────────────────────────────────
  /** Steps the mechanisms' own computations took (`ExtensionHost.spent`). */
  computeSteps = 0;

  // ── Store: approximate search (the ANN indexes) ─────────────────────────
  /** `resonate` calls that descended the content index. */
  annQueries = 0;
  /** `resonate` calls served from the per-flush read cache. */
  annCacheHits = 0;
  /** Vectors an index scored, its cluster pivots included — the dominant cost of
   *  a query on a large store, and the one counter that grows with N when a
   *  budget is missing. */
  annVectorReads = 0;
  /** `resonateHalo` calls. */
  haloQueries = 0;

  // ── Mind: perception & recognition ──────────────────────────────────────
  /** `perceive` calls that actually folded (memo misses only). */
  perceptions = 0;
  /** Bytes folded by those perceptions — perception is O(bytes), so this is
   *  its true cost, and it is what a multi-turn regression shows up in first
   *  (re-folding the whole context instead of the new turn). */
  perceivedBytes = 0;
  /** `perceive` calls served from the per-response / conversation memo. */
  perceiveHits = 0;
  /** Bytes walked by the IDENTITY fold (`exactNode` — the fold's shape read
   *  for its node id, no vectors).  Perception's content-addressed half: what
   *  used to show up in `perceivedBytes` when every resolve folded vectors. */
  identityBytes = 0;
  /** Branches the read side named by their BYTES — the flat node the write
   *  side reused when the children named none (primitives.ts `branchNaming`). */
  flatBranchNames = 0;
  /** `recognise` calls that actually ran. */
  recognitions = 0;
  /** Bytes recognised by those calls. */
  recognisedBytes = 0;
  /** `recognise` calls served from the memo. */
  recogniseHits = 0;
  /** Spans `recognise`'s exact sweep probed — every span within the reach of
   *  every start, and the question's edges beyond it. */
  recogniseSpans = 0;
  /** Spans the canonical sweep asked the canon index for (exact misses whose
   *  canonical bytes the sweep hashed). */
  recogniseCanonSpans = 0;
  /** `resolve` — whole-span content-addressed identity requests. */
  resolves = 0;

  // ── Mind: the consensus climb ───────────────────────────────────────────
  /** `climbAttentionAll` calls that actually climbed. */
  climbs = 0;
  /** `climbAttentionAll` calls served from `climbMemo`. */
  climbHits = 0;
  /** Query regions the climb voted on, summed over climbs. */
  climbRegions = 0;
  /** Nodes popped and examined by `edgeAncestors` ascents — the climb's
   *  inner loop, and the thing `hubBound` is supposed to be bounding. */
  ancestorVisits = 0;

  // ── Mind: matching & search ─────────────────────────────────────────────
  /** `alignGraded` / `alignRuns` invocations. */
  alignments = 0;
  /** Σ (query bytes × context bytes) over those alignments — the alignment
   *  family is quadratic, so this is the honest unit. */
  alignCells = 0;
  /** `junctionContainersFrom` ascents started — the cross-region ladder's
   *  and the bridge's shared "which learnt whole contains these two forms?"
   *  walk. */
  junctionWalks = 0;
  /** Nodes popped by those ascents, against their √N·W budget — the counter
   *  that shows whether the walks are deciding early or burning the budget. */
  junctionPops = 0;
  /** Ascents that ended by EXHAUSTING the expansion budget rather than by
   *  deciding — the walk abstained and the caller silently fell through to a
   * lower tier of the ladder — honest degradation, and nothing else reports it
   * (INVARIANTS.md). It rises the moment a SHARED budget is drained by an
   * earlier walk, which is what makes "this tier answered nothing"
   * distinguishable from "this tier never got to look". */
  junctionBudgetExhausted = 0;
  /** Arbitrary byte spans whose distributional company was VSA-bundled from
   *  existing episode halos. */
  spanHalos = 0;
  /** Canonical W-windows examined while composing those span halos. */
  spanHaloWindows = 0;
  /** Substitution licences read (`licensedSubstitution`): a halo proposal
   *  put to the corpus's relations. */
  substitutionLicences = 0;
  /** …of which a minimal pair refuted: the swapped context is stored and
   *  leads elsewhere. */
  substitutionsRefuted = 0;
  /** Minimal pairs left undecided: no shared continuation was read, but one
   *  side's continuations came back at the read bound, so absence proves
   *  nothing. */
  licenceReadsSaturated = 0;
  /** Substitutions granted on company alone (grade 1): the corpus neither
   *  showed nor refuted the swap — a hypothesis, ranked below a shown one. */
  substitutionsOnCompany = 0;

  /** `lightestDerivation` searches started. */
  searches = 0;
  /** Chart items popped by those searches. */
  searchPops = 0;
  /** Chart items pushed by those searches. */
  searchPushes = 0;
  /** Chart items popped DOMINATED — a span's form or completion that could
   *  only yield completions of that span costing at least one already yielded
   *  (graph-search.ts `buildSearch`), so no rule was generated from it. */
  searchDominated = 0;

  // ── Mind: the mechanism market ──────────────────────────────────────────
  /** `floor()` calls that returned a bound (the mechanism could fire). */
  mechanismFloors = 0;
  /** `floor()` calls that returned null (structurally impossible). */
  mechanismSkips = 0;
  /** `run()` calls — the ones the floor pruning let through. */
  mechanismRuns = 0;
  /** Mechanisms run again at their declared turn because the consensus climb
   *  ran after they were run ahead of it (pipeline.ts, `runOf`). */
  mechanismReruns = 0;
  /** Mechanisms skipped because a mechanism floored lower, run AHEAD of them
   *  (pipeline.ts, "a cheaper bound is looked at before a dearer one is paid
   *  for"), already reached a grade their floor cannot beat. */
  mechanismsBounded = 0;
  /** Candidates the decider weighed. */
  candidates = 0;

  // ── Graph search: the fact join (DIRECTION) ─────────────────────────────
  //
  // The join's outcome was observable ONLY through the rationale, and the
  // rationale PERTURBS the search (measured: appending text to a refusal note
  // changed a traced answer).  These five counters are the untraced view — the
  // same surface every other work counter uses, incremented where the decision
  // is made, never behind a trace guard.
  /** `deriveThrough` yielded — a fact was reached through the subject the query
   *  never named. */
  joinFired = 0;
  /** Refused: no key names the entity and the tail together.  (A key that
   *  resolves but leads nowhere is not "refused" — it is not the relation, so
   *  the scan simply moves on; there is no counter for a case the loop cannot
   *  reach.) */
  joinNoKey = 0;
  /** Refused: the fact contains no entity that leads anywhere. */
  joinNoEntity = 0;
  /** Facts the join was priced for — the facts a lightest derivation stood on
   *  (graph-search.ts `solve`), each once.  The output-sensitivity of the join
   *  in one number: it tracks the answer's facts, never how many facts the
   *  exploration reached (`test/150`). */
  joinFacts = 0;
  /** `recompleteNode` re-covered a produced form — the descent that decomposes
   *  a completion by ITS OWN kids.  Without this the descent is invisible: a
   *  caller could see the chain's result but not whether the recomposition
   *  happened, so "the recursion stopped" and "the recursion never ran" were
   *  indistinguishable from the counters alone. */
  recompletes = 0;

  // ── Mind: the multi-hop pivot (EXTENSION) ───────────────────────────────
  //
  // `pivotStep` was observable only through the rationale, and the rationale
  // perturbs the search (measured).  How far the reasoner hopped is a
  // BEHAVIOUR, so it needs an untraced view: one counter, incremented where the
  // step is emitted.
  /** Times the reasoner pivoted on a span its answer contains and stepped
   *  across that fact. */
  pivotSteps = 0;
  /** `chooseNext` picks the question NAMED — a continuation one of whose own
   *  establishing contexts the question (plus the node) wholly witnesses
   *  (traverse.ts, the exact tier). */
  askedContinuations = 0;
  /** Predecessor rows that exact tier read, against its shared √N budget. */
  askedPredecessorReads = 0;
  /** Points the question holds with one span left out, admitted as held
   *  (traverse.ts, `heldPoints`). */
  heldLeftOut = 0;
  /** Establishing contexts whose opening that tier read: each once per
   *  question, however many nodes were asked about (`contextHeads`). */
  askedOpeningsRead = 0;
  /** Times the tier abstained on a read it could not trust: the continuations
   *  came back at the √N cap, or its predecessor budget ran out before every
   *  continuation was asked about — the distributional ladder decided. */
  askedReadsSaturated = 0;
  /** Picks named by a CO-INSTANCE of the question — another instance of its
   *  frame whose continuation carries the relation over to this node by an
   *  exact substitution (traverse.ts, `byCoInstance`). */
  coInstanceNamings = 0;
  /** Proposed co-instances that tier read and witnessed. */
  coInstanceReads = 0;
  /** Picks named by a co-instance's DERIVATION — two hops from its filler to
   *  its continuation, meeting at an entity, carried over in order
   *  (traverse.ts, `byCoInstance`). */
  chainNamings = 0;
  /** Entities a derivation's path search expanded — one read of their facts
   *  each, out of the exact tier's allowance (traverse.ts, `pathSteps`). */
  pathExpansions = 0;
  /** Derivation searches not run: the fact they would end at shows, from its
   *  own predecessors, that no entity can arrive (traverse.ts `arrivesAt`). */
  pathsUnarrivable = 0;
  /** Searches run without that reading: pairing the fact's predecessors
   *  would have cost more than the allowance. */
  pathArrivalsUnread = 0;
  /** Path searches that spent an allowance — entities and ways, or the
   *  establishing contexts read (`searchReads`) — without reaching the
   *  instance's answer, and so read no derivation (traverse.ts, `pathSteps`). */
  pathReadsSaturated = 0;
  /** Ways a derivation's path search carried into the entities it stood on —
   *  each further way into one entity charged to the search's allowance
   *  (traverse.ts, `searchWays`). */
  pathWays = 0;
  /** A derivation's exact lookups whose continuations came back at the
   *  allowance: the oldest were read, any beyond them unseen
   *  (bounded-reads.md) — a step's naming or its replay — and facts whose
   *  establishing contexts did, which name no step (traverse.ts). */
  derivationReadsSaturated = 0;
  /** Continuations a derivation's step did not name because they hold no
   *  entity that is what every instance's was there (traverse.ts,
   *  `byCoInstance`, `factFrames`). */
  conditionWithheld = 0;
  /** Instances read into a one-thing reading's cohort: each one's answer cut
   *  and its filler's facts read once, for the arrival by the answer, the
   *  contest and the restated spelling (traverse.ts, `relationFrames`). */
  answerArrivals = 0;
  /** Forms read as instances of a question about two things, their things
   *  parted around a shared run (traverse.ts, `convergenceOf`). */
  convergenceReads = 0;
  /** Co-instances read off the reach of the question's rarest frame window,
   *  beside the climb's own points (traverse.ts, `relationFrames`,
   *  `readConvergence`). */
  coInstanceSiblings = 0;
  /** Role profiles read: one span's windows bound to where they stand
   *  (role.ts, `roleIn`). */
  roleReads = 0;
  /** Canonical sites recognition refused because the span stands where the
   *  stored member never stands (role.ts, `rolesAgree`). */
  roleRefusals = 0;
  /** Chains ended at a node with several continuations the question names none
   *  of (traverse.ts, `chainNext`). */
  chainsUndecided = 0;
  /** Canonical sites kept though their role disagreed: the corpus writes the
   *  span's class in no spelling but the member's (role.ts,
   *  `spelledOtherwise`). */
  roleKept = 0;
  /** Frames whose window was a hub, read as a sample of the oldest contexts
   *  holding their narrowest window (traverse.ts, `siblingInstances`). */
  siblingsSampled = 0;
  /** Nodes read to tell whether another context holds a span of the question
   *  (traverse.ts, `heldElsewhere`). */
  holderVisits = 0;
  /** Cover sites dropped as FRAGMENTS whose several continuations the question
   *  names none of (mechanisms/cover.ts). */
  unaskedFragments = 0;
  /** Compositions the decider ran over the pieces the market grounded, and
   *  those that won (pipeline.ts, `compose`). */
  compositions = 0;
  composedGroundings = 0;
  /** Canon probes REFUSED because the canon budget ran out — the one thing the
   *  budget does that nothing could see.  The budget itself is derived
   *  (`bytes.length · chainReach(W)²`, recognition.ts), and the cheap exact route
   *  is deliberately unbudgeted, so this counter says exactly when the expensive
   *  route was priced out.  Counted where the fact happens (the `!canonBudget`
   *  refusal), not where the probe is called. */
  canonProbesDenied = 0;
  /** Spans the BLOOM claimed and the exact identity then refused — so `probe` used to
   *  drop the span AND skip the decider.  `findFlatBranch` is bloom-gated on purpose (a
   *  miss costs no database read), but a non-null answer means MAYBE; treating it as YES
   *  is what made the canon route run only `if (flatProbe === null)`.  Counted where the
   *  fact happens (a non-null bloom whose `resolveSpan` is null), so the price of letting
   *  the canon route see those spans again is a measurement rather than a guess. */
  bloomFalsePositives = 0;
  /** The pipeline's remainder AT THE DECISION POINT, in bytes: what the grounded
   *  answer plus the pre-computed spans left unexplained, after the same W floor
   *  the fuse gate uses.  This is the quantity that licenses (or refuses) the
   *  post-grounding extension and the fusion — it was computed, used, and never
   *  published, so nothing could measure what a search had LEFT when it decided.
   *  Read with {@link postGroundingRemainderSpans}. */
  postGroundingRemainderBytes = 0;
  /** How many spans that remainder consists of (each at least one W window). */
  postGroundingRemainderSpans = 0;
  /** Times `fuseAttention` produced a FUSED answer — not times it was called.
   *  It is entered whenever the query has a remainder ≥ W and returns early when
   *  there is nothing to bridge (`containsSpan`, a lone root, an empty pass), so
   *  the call and the fact are different things and only the fact is counted.
   *  Its own rationale step reports the fusion; this is the untraced view, and
   *  its cost is one bridging edge: `fuseRuns · STEP`. */
  fuseRuns = 0;
  /** Runs of the question the fusion asked the market to ground, one per run
   *  (reasoning.ts, `groundStretch`): each costs the mechanisms' work on it. */
  topicGroundings = 0;
  /** Steps the post-grounding EXTENSION took — pivots plus forward-absorbs.
   *  `pivotSteps` counts only the former, so before this the extension's COST was
   *  not computable at all.  With it, the price of extending the answer is
   *  `reasonSteps · STEP`, the ladder's own value for following an edge. */
  reasonSteps = 0;
  /** Bytes the admitted steps ACCOUNTED for — the witnesses' spans, summed by the
   *  law's own function over the tail of the state's accounting.  It is NOT what
   *  they carried: a step admitted by `reaches` may declare spans it holds no
   *  window of, and then it accounts without carrying and consumes nothing (see
   *  {@link closureDrainedBytes}).  Read with {@link reasonSteps}: one is the
   *  price, the other the accounting. */
  reasonAccountedBytes = 0;
  /** Bytes of the QUESTION's own material an admitted step CARRIED — the windows
   *  of the remainder its product holds, read by the law's one reading.  The
   *  accounting may be larger (a `reaches` step declares spans it holds no window
   *  of) and the consumption is the window of a step that also reaches, so the
   *  three form a lattice: consumed ⊆ carried ⊆ accounted. */
  reasonCarriedBytes = 0;
  /** Times the layer OFFERED a continuation to the law.  Read with
   *  {@link lawRejects}: the offers the law refused are the Model X contract being
   *  exercised, and `offerRuns - lawRejects` is the accepted transitions. */
  offerRuns = 0;
  /** Times the law REFUSED the continuation the layer offered.  A refusal is
   *  terminal by the layer's contract, so this counts the moments the contract
   *  mattered — zero means the walk never needed it. */
  lawRejects = 0;
  /** Bytes of the question's REMAINDER a step CONSUMED — the drop the law's own
   *  `advance` makes when a declared move carries the material it accounts for.
   *  Read with {@link reasonSteps} and {@link reasonAccountedBytes}: carrying is
   *  the engagement, this is the consumption, and before it the second was
   *  invisible. */
  closureDrainedBytes = 0;
  /** Bytes of the question the grounding PRICED but whose material its answer does
   *  NOT carry, at or above one quantum — the debt the construction leaves for the
   *  walk to pay by carrying it.  Zero means the grounding's coverage is honest:
   *  everything it priced is either held by the answer or under the W floor. */
  groundingWithheldBytes = 0;

  // ── Mind: the cover's connector assembly (LIMIT) ────────────────────────
  //
  // The cover's `run` is 91% of a hub query's time (`"Hello."`: 2.7 s of 3.0 s)
  // and holds its ~270 MB peak, and none of it was countable: `searchPushes`
  // and `candidates` do not see the connector assembly.  These two counters are
  // the untraced view of it.
  /** `bridge` calls the cover makes assembling connectors (pairwise + n-ary). */
  coverBridges = 0;
  /** Continuations a CHAIN hop offered the search.  Bounded by the question
   *  (`ceil(queryLen / W)`) rather than by the corpus's fan-out — measured on a
   *  hub of degree 1083, offering every continuation grew the chart to 3113 outs
   *  and cost a 270 MB peak / 256 MB OOM for a two-word question. */
  chainOffers = 0;
  /** Σ byte-allowance the n-ary interior passes those bridges.  The allowance
   *  is `middleBytes + (m + 1) * W` — every intermediate answer's bytes plus
   *  one window of glue per joint — so it is the quantity that grows with a hub
   *  query's answers, and the first thing to read when the peak moves. */
  coverAllowanceBytes = 0;

  // ── Phases ──────────────────────────────────────────────────────────────

  private readonly _phases = new Map<string, PhaseCost>();
  private readonly _t0 = performance.now();

  /** Every work counter's current value, by name — the snapshot `time`
   *  differences to attribute work to a phase. */
  private snapshot(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(this)) {
      if (k.charCodeAt(0) === 0x5f) continue;
      if (typeof v === "number") out[k] = v;
    }
    return out;
  }

  /** Charge `ms`, one call, and a counter delta to a named phase.
   *  Insertion-ordered, so a report reads in execution order. */
  charge(phase: string, ms: number, delta?: Record<string, number>): void {
    let p = this._phases.get(phase);
    if (p === undefined) {
      this._phases.set(phase, p = { calls: 0, ms: 0, counters: {} });
    }
    p.calls++;
    p.ms += ms;
    if (delta) {
      for (const [k, v] of Object.entries(delta)) {
        if (v !== 0) p.counters[k] = (p.counters[k] ?? 0) + v;
      }
    }
  }

  /* * Time one SYNCHRONOUS phase.  The sync/async seam is a real contract
   * (meter.md) — perception, recognition and the graph search are synchronous —
   * so a synchronous layer must not be wrapped in `time`'s promise just to be
   * measured: that would make the profiled path await where the unprofiled one
   * does not, and a meter never changes what a layer computes. */
  timeSync<T>(phase: string, fn: () => T): T {
    const before = this.snapshot();
    const t = performance.now();
    try {
      return fn();
    } finally {
      const ms = performance.now() - t;
      const after = this.snapshot();
      const delta: Record<string, number> = {};
      for (const k of Object.keys(after)) delta[k] = after[k] - before[k];
      this.charge(phase, ms, delta);
    }
  }

  /** Time one async phase and attribute the work done inside it.  Returns
   *  the awaited value untouched — a meter never changes what a layer
   *  computes, only what is known about it. */
  async time<T>(phase: string, fn: () => Promise<T>): Promise<T> {
    const before = this.snapshot();
    const t = performance.now();
    try {
      return await fn();
    } finally {
      const ms = performance.now() - t;
      const after = this.snapshot();
      const delta: Record<string, number> = {};
      for (const k of Object.keys(after)) delta[k] = after[k] - before[k];
      this.charge(phase, ms, delta);
    }
  }

  // ── Read-out ────────────────────────────────────────────────────────────

  /** The finished report.  Zero-valued counters are dropped: a report should
   *  show what a query DID, not the whole vocabulary of what it might have. */
  report(queryBytes: number): CostReport {
    const counters: Record<string, number> = {};
    for (const [k, v] of Object.entries(this)) {
      // `_`-prefixed fields are the meter's own bookkeeping (`_t0` is a
      // non-zero number and would otherwise read as a work counter).
      if (k.charCodeAt(0) === 0x5f) continue;
      if (typeof v === "number" && v !== 0) counters[k] = v;
    }
    const phases: Record<string, PhaseCost> = {};
    for (const [k, v] of this._phases) {
      phases[k] = { calls: v.calls, ms: v.ms, counters: { ...v.counters } };
    }
    return {
      version: 1,
      elapsedMs: performance.now() - this._t0,
      queryBytes,
      counters,
      phases,
    };
  }
}

/** Sum a set of reports into one — for aggregating a battery of probes or a
 *  multi-turn session.  `elapsedMs` and `queryBytes` add; counters and phases
 *  merge by key. */
export function sumReports(reports: readonly CostReport[]): CostReport {
  const counters: Record<string, number> = {};
  const phases: Record<string, PhaseCost> = {};
  let elapsedMs = 0;
  let queryBytes = 0;
  for (const r of reports) {
    elapsedMs += r.elapsedMs;
    queryBytes += r.queryBytes;
    for (const [k, v] of Object.entries(r.counters)) {
      counters[k] = (counters[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(r.phases)) {
      const p = phases[k] ??= { calls: 0, ms: 0, counters: {} };
      p.calls += v.calls;
      p.ms += v.ms;
      for (const [ck, cv] of Object.entries(v.counters)) {
        p.counters[ck] = (p.counters[ck] ?? 0) + cv;
      }
    }
  }
  return { version: 1, elapsedMs, queryBytes, counters, phases };
}

/** A human-readable rendering of a report — the shape a profiling run prints.
 *  Pure formatting; no ANSI, so it is safe to log anywhere. */
export function formatReport(r: CostReport): string {
  const lines: string[] = [];
  lines.push(
    `cost: ${r.elapsedMs.toFixed(1)}ms over ${r.queryBytes} query byte(s)`,
  );
  const names = Object.keys(r.counters).sort();
  const w = names.reduce((m, n) => Math.max(m, n.length), 0);
  for (const n of names) {
    lines.push(`  ${n.padEnd(w)}  ${r.counters[n].toLocaleString("en-US")}`);
  }
  const ph = Object.entries(r.phases);
  if (ph.length > 0) {
    lines.push("  phases (nested — inclusive, do not sum):");
    const pw = ph.reduce((m, [n]) => Math.max(m, n.length), 0);
    for (const [n, p] of ph) {
      // The three heaviest counters inside the phase — enough to say WHAT it
      // spent, without reprinting the whole vocabulary per line.
      const top = Object.entries(p.counters)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, v]) => `${k} ${v.toLocaleString("en-US")}`)
        .join(", ");
      lines.push(
        `    ${n.padEnd(pw)}  ${p.calls}× ${p.ms.toFixed(1)}ms${
          top ? `  [${top}]` : ""
        }`,
      );
    }
  }
  return lines.join("\n");
}
