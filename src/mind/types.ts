// types.ts — all interfaces, types, and free functions for the mind.
//
// GraphSearchHost is defined first (minimal imports) so GraphSearch can import
// it without pulling in the full MindContext.

import type { Vec } from "../vec.js";
import type { Sema } from "../sema.js";
import type { BoundedMap, Store } from "../store.js";
import type { Space } from "../sema.js";
import type { Alphabet } from "../alphabet.js";
import type { MindConfig } from "../config.js";
import type { Meter } from "../meter.js";
import type { GraphSearch, Leaf, Seg, Site } from "./graph-search.js";
import type { Rationale } from "./rationale.js";
import type { WindowIndex } from "./evidence.js";
import type { ContentFold, Grid } from "../geometry.js";

/** One {@link MindContext._depositTrees} entry — see that field's doc.
 *
 *  A PURE WORK CACHE.  It carries the already-folded content segments of a
 *  deposited stream so a longer stream sharing its byte prefix can skip
 *  refolding them.  It holds no turn boundaries and no continuation proof
 *  because the deposit fold imposes nothing: reuse is bit-identical to a cold
 *  fold, so a hit can only save time, never change a tree. */
export interface DepositCacheEntry {
  /** The plain content fold's reusable segment state. */
  content: ContentFold;
}
import { bytesEqual, concatBytes, indexOf } from "../bytes.js";
import { restates } from "./derivation.js";
import { dominates } from "../geometry.js";

// ═══════════════════════════════════════════════════════════════════════════
// PUBLIC TYPES (exported from the package)
// ═══════════════════════════════════════════════════════════════════════════

export type Input = string | Uint8Array | Grid | Grid[];

// NOTE: the public `Response` interface lives in mind/mind.ts (it carries the
// `provenance` read-out).  A second copy briefly lived here and drifted —
// keep exactly one definition.

// ═══════════════════════════════════════════════════════════════════════════
// GraphSearchHost — the contract GraphSearch needs (no closures)
// ═══════════════════════════════════════════════════════════════════════════

/** The host capabilities GraphSearch consults during a cover.  MindContext
 *  extends this so the Mind can pass itself as the host. */
export interface GraphSearchHost {
  /** Work accumulator, or null/absent when nothing is profiling — see
   *  src/meter.ts.  Declared here (not only on MindContext) so the graph
   *  search can report its chart effort without importing mind code. */
  readonly meter?: Meter | null;
  resolve(bytes: Uint8Array): number | null;
  recogniseSpan?(bytes: Uint8Array): {
    sites: ReadonlyArray<Site>;
    leaves: ReadonlyArray<Leaf>;
    splits: ReadonlySet<number>;
    starts: ReadonlySet<number>;
  };
  chooseNext?(node: number): number | undefined;
  /** The next link of a chain, where decided (traverse.ts, `chainNext`). */
  chainNext?(node: number): number | undefined;
  /** The lengths `p` for which `prefix ‖ tail[0..p]` IS A STORED NODE, ascending
   *  — the join's candidate set, in the tail's own coordinates.  Optional: a host
   *  that cannot answer makes the join fall back to every prefix, which is exact
   *  and complete but pays a `resolve` per offset.
   *
   *  WHY NOT THE FOLD'S CUTS.  A key names a relation exactly when the
   *  concatenation is a node, and a node's end is the end of ITS OWN stream —
   *  where the fold never emits a cut (geometry's `emit` guards `at >= n`).  So a
   *  key can end strictly inside the tail with no boundary anywhere near it:
   *  measured, "stockholm mayor" exists, leads on to the mayor fact, and its
   *  boundary 6 is in neither the tail's cuts ([4,7]) nor the concatenation's.
   *  The fold's boundaries are a SUBSET of the real ends, not a proxy for them,
   *  and using them skipped the shortest names first — which is a semantic law,
   *  not an optimisation (test/106, test/108 pin it). */
  contentKeyEnds?(prefix: Uint8Array, tail: Uint8Array): readonly number[];
  /** Report a SEARCH REFUSAL into the rationale — the channel AGENTS §6
   *  requires: a callback threaded through a call chain must FEED the
   *  rationale, the way `GraphSearch`'s `onDerivation` feeds `traceDerivation`,
   *  never a channel of its own.  Optional, so a bare host stays silent rather
   *  than crashing. */
  reportSearch?(
    name: string,
    parts: ReadonlyArray<Uint8Array>,
    note: string,
  ): void;
  /** The CANONICAL resolver ({@link canonResolve}), optional like
   *  {@link leadsSomewhere}.  The store's keys were written through the
   *  canonical fold, so a fact's `Gustaf Molander` and the deposited
   *  `gustaf molander` are the SAME node (measured inside a response: the
   *  canonical resolver maps the surface form to the deposited node while a raw
   *  resolve returns null).  A bare host falls back to the plain probe. */
  canonResolve?(bytes: Uint8Array): number | null;
  /** The THINGS a span holds — `recognition.ts`'s `thingsIn`, the one entity
   *  reader of the walk's pivot and the search's derive-through.  A bare host
   *  falls back to the recognised sites that are things. */
  thingsIn?(
    bytes: Uint8Array,
  ): ReadonlyArray<{ id: number; span: [number, number]; canonical: boolean }>;
}

// ═══════════════════════════════════════════════════════════════════════════
// INTERNAL TYPES
// ═══════════════════════════════════════════════════════════════════════════

export interface Recognition {
  /** Forms that can lead somewhere — they have an edge or a halo. */
  sites: Site[];
  /** The query's perceived leaves (the search's covering axioms). */
  leaves: Leaf[];
  /** Sub-leaf positions where a form boundary falls between leaf edges. */
  splits: Set<number>;
  /** Leaf-parent (chunk) start positions from the query's OWN perceived
   *  fold — the positions the fold itself chose as a grouping boundary, as
   *  opposed to an offset a byte-level scan merely happens to land on.  The
   *  one boundary signal opportunistic cross-leaf recovery (recognition's
   *  own canonical chains, the search's `fuse`) can lean on instead of
   *  ASCII/word heuristics: see the `boundary` gate in recognition.ts. */
  starts: Set<number>;
}

/** How the consensus climb weights a region's Document-Frequency reach. */
export type DFMode = "inverse" | "direct" | "combined";

/** One POINT OF ATTENTION the consensus climb resolved. */
export interface Attention {
  /** The IDF vote on independent evidence only (attention.ts, heldByJoint). */
  independent?: number;
  /** The learnt context this point resolves to. */
  anchor: number;
  /** IDF-weighted consensus vote — the strength that orders points. */
  vote: number;
  /** The query span of the point's STRONGEST contributing region — the argmax
   *  over `wFocus` (see `peak`, which is that same region's weight), NOT a
   *  union or hull over every region that voted.  Measured on test/24 3.2: the
   *  winning anchor's span here was 2 bytes while its contributing regions
   *  together covered most of the query.  It is the minimal honest statement
   *  of what a grounding on this anchor rests on, and recall accounts exactly
   *  it for that reason — widening it to every contributing region made recall
   *  out-bid mechanisms that had genuinely explained more (a GENERATED list
   *  degraded to a RETRIEVED one, test/24 3.2 and test/04 1). */
  start: number;
  end: number;
  /** The largest SINGLE region's contribution to this point's pooled vote —
   *  the weight of the very region `start`..`end` delimits (both are the
   *  argmax over `wFocus`), so the two fields describe one region: its
   *  strength and its place.
   *  `vote` is a sum over every region that agreed, so it grows with how many
   *  places corroborated; `peak` is what the strongest one of them said on its
   *  own.  THIS USED TO PRESCRIBE THE WRONG OPERAND.  It read: "a consumer
   *  holding this point to consensusFloor(N) — a bar that prices ONE region's
   *  maximally-discriminative evidence — must read `peak`, not `vote`."  The
   *  engine reads the POOLED vote, and thresholds.md derives the floor for
   *  exactly that ("Pooled-vote significance floor": one maximally-specific
   *  region contributes at most ln N, and ln(N)+1/2 demands corroboration
   *  BEYOND one region).  MEASURED across 27 anchors on 6 queries: all 11
   *  admissions cleared the floor by the sum and NONE by `peak` alone — a gate
   *  reading `peak` would refuse every root the engine elects.  `peak` remains
   *  what it is: the strongest SINGLE region's contribution. */
  peak: number;
  /** The IDF-WEIGHTED sum behind this point — the quantity `consensusFloor` is
   *  derived for, and therefore the one the floor gates must read.  It is
   *  MODE-INDEPENDENT by construction (its per-region weight is
   *  `mutual · idf / roots`, never the mode-dependent `wf`), so gating on it
   *  makes an anchor's admission the same in `inverse`, `direct` and `combined`.
   *  In `inverse` — the only mode the engine runs — it equals `vote` exactly
   *  (measured, test/55 test 17), so nothing about today's verdicts changes.
   *  MEASURED before this field existed: gating on `vote` DID flip a verdict,
   *  anchor 87 of test/55's query (inverse 2.682 admitted, direct 1.468
   *  refused, floor 2.292). */
  idfVote: number;
  /** SCALE-INVARIANT confidence: the fraction of the query's OWN regions
   *  whose evidence this point accounts for (Σ RegionVote.absorbed among
   *  its contributors, over the query's total region count) — read PER-
   *  ANCHOR, unlike the raw IDF vote (an absolute, ln(N)-scaled quantity
   *  that means "strong" on a small store and "weak" on a large one for
   *  the SAME degree of genuine consensus).  A point whose breadth clears
   *  `dominates` (> half the query's regions corroborate it) is real
   *  consensus; one that does not is a coincidental single-region echo —
   *  see test/35-attention-confidence.test.mjs. */
  breadth: number;
  /** DISPERSION: the number of distinct clusters this point's contributing
   *  regions form, merging any two whose gap is under one river-fold
   *  quantum W.  Neither breadth NOR raw region count discriminates a
   *  genuine further topic from a coincidental echo (both were tried and
   *  falsified — breadth starves a genuine, evenly-split multi-topic query,
   *  since no root in a real N-way split can exceed half the vote; raw
   *  count doesn't separate them either, since a short, structurally simple
   *  echo racks up as many corroborating regions as a real topic does).
   *  Dispersion asks a different question: not how MUCH evidence, but how
   *  many separate PLACES in the query corroborate it.  A coincidental
   *  match — one local phrase resonating with an unrelated stored form —
   *  is structurally confined to ONE cluster no matter how strong its vote;
   *  a genuine further topic is named in its own distinctive wording
   *  somewhere the query's scaffolding does not reach, always a SEPARATE
   *  cluster from whatever else corroborates it.  See
   *  test/37-cluster-dispersion-fusion.test.mjs.
   *
   *  Read from the VOTES, this is a lossy witness: a region votes once, for its
   *  top anchor, so a place can be lost to a tie or won through an accident.
   *  Fusion therefore also asks the root's CONTEXT the same question at window
   *  scale (reasoning.ts `sharedPlaces`) and trusts a root that either reading
   *  finds in two places. */
  clusters: number;
}

/** Both read-outs of one consensus climb. */
export interface AttentionRead {
  roots: Attention[];
  ranked: Attention[];
}

/** A positioned region of a byte stream paired with its gist. */
export interface Segment {
  start: number;
  end: number;
  v: Vec;
}

/** A region of the query's perceived tree for the consensus climb. */
export interface Region {
  v: Vec;
  start: number;
  end: number;
  chunk: boolean;
  /** Whether the region's bytes resolve to a KNOWN node (content-addressed,
   *  exact).  Exact regions vote with full weight; approximate ones pay the
   *  contrastive margin (see voteRegions) — under the linear fold a raw
   *  resonance score is byte-overlap, evidence only in excess of its best
   *  rival conclusion. */
  known: boolean;
  /** The stored node this region's bytes ARE, when the region came from a
   *  recognised SITE — content-addressed and exact, so the climb has no
   *  reason to re-derive it approximately.  A perceived sub-tree leaves this
   *  undefined; chunks get the same thing from `canonicalChunkId`. */
  id?: number;
  /** A FOLD region's own content-addressed node, when the store holds it: the
   *  exact anchor it votes through first (`voteRegions`). */
  node?: number;
  /** EVIDENCE, NOT A POINT OF ATTENTION.  True for a region the query's own
   *  fold never produced — a stored form that a content-defined cut SPLIT,
   *  recovered by sliding-window lookup in collectRegions.  The store
   *  guarantees such a form is addressable (canonicalWindows interns both
   *  lengths), so it may corroborate an anchor's vote; but the query did not
   *  weave it as an independent structure, so it must not make the query look
   *  like it holds one more point of attention than it does — it is kept out
   *  of the root-cut distribution and out of the breadth ratio (see
   *  poolVotes/commitVotes).  Absent/false for every region from the fold.
   *  (Flagging these `chunk: true` instead is REFUTED — a chunk is a
   *  smallest unit the FOLD produced, and claiming first-class unit status
   *  for an assembled span cost 5 tests.) */
  corroborating?: boolean;
}

/** Per-region vote data from the consensus climb's resonance pass. */
export interface RegionVote {
  start: number;
  end: number;
  roots: readonly number[];
  w: number;
  wFocus: number;
  /** How many of the query's ORIGINAL regions this one vote's evidence
   *  accounts for.  1 for an ordinary per-region vote (itself); for a
   *  cross-region junction vote, 1 (itself) plus however many individual
   *  votes it explained away (see crossRegionVotes) — the junction speaks
   *  for all of them at once, and breadth accounting must not undercount it
   *  to "one region" just because it collapsed to one pooled axiom.
   *  Defaults to 1 when absent. */
  absorbed?: number;
  /** The SEPARATE query places this vote's evidence occupies, when that is
   *  more than the one contiguous run [start, end].  A cross-region junction
   *  vote is pooled as a single synthetic region spanning its endpoints and
   *  the gap between them, so `[start, end]` reads as ONE place — yet the
   *  vote exists precisely because two non-adjacent regions each voted and
   *  only their conjunction resolved.  Cluster counting (Attention.clusters)
   *  asks "how many separate places in the query corroborate this?", and
   *  answering it from the merged span makes every joint binding look like a
   *  single local neighbourhood; fusion's dispersion gate then drops it
   *  unless it also explains most of the whole query, which a binding inside
   *  a MULTI-topic query structurally cannot.  Absent for an ordinary
   *  per-region vote, where the merged span already is the truth. */
  parts?: readonly (readonly [number, number])[];
  /** Carried through from {@link Region.corroborating}: this vote's evidence
   *  is a stored form the query's fold SPLIT, not a structure the query wove.
   *  Votes are what the pool sees (regions are not), so the flag has to
   *  travel with the vote for the root election to honour it. */
  corroborating?: boolean;
}

/** The structural gate that first decided an {@link edgeAncestors} climb was
 *  saturated (an abstention, not a discriminative conclusion) — pure
 *  instrumentation for {@link ClimbConsensusData}'s reach trace; it never
 *  feeds back into the climb itself. */
export type SaturationReason =
  | "byte-atom-unobservable"
  | "predecessor-fan-in"
  | "distinct-context-limit"
  | "parent-fan-out"
  | "lateral-cone-limit";

/** One saturation stop's provenance: which reason fired, at which node, the
 *  observed count against the bound that decided it. */
export interface SaturationStop {
  reason: SaturationReason;
  node: number;
  observed: number;
  limit: number;
}

/** The edge-bearing contexts reached by climbing from a node, plus saturation info. */
export interface AncestorReach {
  roots: number[];
  contextsReached: number;
  saturated: boolean;
  /** The saturation gate that stopped this climb, when {@link saturated} is
   *  true and a trace was requested — see {@link edgeAncestors}.  Absent for
   *  a non-saturated reach, and absent (even when saturated) when no trace
   *  was requested — instrumentation must not allocate when tracing is off. */
  saturation?: SaturationStop;
  /** The number of nodes the climb actually PROCESSED (popped and examined
   *  by its visit step; a transparent chain counts as its one terminal).
   *  Present only when a trace was requested — same contract as
   *  {@link saturation}: instrumentation must not allocate when tracing is
   *  off.  Purely a read-out; the climb never consults it. */
  visited?: number;
  /** The maximum structural ascent distance (in parent/containment hops,
   *  transparent-chain interiors counted) from the start node among the
   *  processed nodes.  Present only when a trace was requested — see
   *  {@link visited}. */
  maxDepth?: number;
}

/** The items of poolVotes' deduction system. */
export type AItem =
  | { kind: "region"; ri: number }
  | { kind: "anchor"; id: number }
  | { kind: "anchorFocus"; id: number };

// ═══════════════════════════════════════════════════════════════════════════
// MindContext — bundles all state the mind's functions need
// ═══════════════════════════════════════════════════════════════════════════

export interface MindContext extends GraphSearchHost {
  store: Store;
  /** The work accumulator for the inference call in flight, or null when
   * nothing is profiling — see src/meter.ts. WRITE-ONLY from the engine's point
   * of view: no inference decision may read a counter, or determinism is gone
   * (determinism.md). Every call site is `ctx.meter?.x++`, so an unprofiled
   * response allocates nothing. */
  meter: Meter | null;
  space: Space;
  alphabet: Alphabet;
  cfg: MindConfig;
  search: GraphSearch;
  trace: Rationale | null;
  /** The content canonicalizer for THIS response, or null — injected by the
   *  modality entry point (respondText passes the text canonicalizer; a
   *  binary respond passes none).  Resolution uses it as a fallback: when
   *  the exact content-addressed lookup misses, the span's canonical key is
   *  probed against the store's canon index (see src/canon.ts).  The core
   *  never inspects what the equivalence IS. */
  canon: ((bytes: Uint8Array) => Uint8Array) | null;
  /** Per-response memo of canonical-fallback resolutions, keyed by the
   *  span's latin1 content key.  Null outside respond(). */
  canonMemo: Map<string, number | null> | null;
  /** Memo of the consensus climb — content-keyed (latin1) so results
   *  persist across conversation turns where the same byte spans recur.
   *  Null outside respond(); during respondTurn() the conversation's
   *  persistent map is swapped in. */
  climbMemo: Map<string, Map<string, AttentionRead>> | null;
  /** Stable identity for session-lifetime, write-invalidated structural
   *  caches. Query-level climb results remain on climbMemo. */
  _structMemoKey: object;
  /** Memo of {@link recognise} — content-keyed (latin1) so recognised
   *  forms carry forward across conversation turns.  Bypassed while a
   *  trace is attached.  Null outside respond(). */
  recogniseMemo: Map<string, Recognition> | null;
  /** Memo of {@link perceive} — content-keyed (latin1).  The general
   *  cache the result-level memos each partially compensate for.  NOT
   *  bypassed under trace — perception emits no rationale steps.
   *  Null outside respond(). */
  perceiveMemo: Map<string, Sema> | null;
  /** Subtree-resolution cache: Sema node → its store id and byte length.
   *  Populated by {@link foldTree} during inference; checked before
   *  walking children.  When a conversation's pyramid reuses prefix
   *  subtrees, this cache names them without a store probe.  It does NOT let
   *  {@link recognise} skip them: recognise walks with a `visit` callback and
   *  emits its sites from it, so a skipped descent would mean fewer sites on
   *  a warm cache than a cold one.  foldTree short-circuits only for
   *  visitor-less walks (O(suffix) there); a visiting walk stays O(context)
   *  and banks the elided probes.  Mind-lifetime (WeakMap keys are the Sema
   *  objects the pyramid keeps alive).
   *
   *  THAT REUSE IS A PRECONDITION, NOT A GIVEN: the keys are node IDENTITIES,
   *  so it hits only while the conversation's fold hands back the SAME Sema
   *  objects for the unchanged prefix.  `_growContext` rebuilt the whole tree
   *  with `bytesToTree` on every turn, so every key was fresh and this cache
   *  could not hit even once — the O(suffix) claim above described an
   *  intention rather than the code.  It now grows the context through
   *  contentFoldIncremental, which reuses each already-folded segment as the
   *  same object (~92% of nodes reused by identity across turns). */
  _resolvedSubtrees: WeakMap<Sema, { id: number; len: number }> | null;
  /** Completed assistant-turn byte spans in the current cumulative query.
   *  Empty for ordinary respond(); response-scoped structural context for
   *  mechanisms that must not re-derive already-produced replies. */
  answeredSpans: ReadonlyArray<readonly [number, number]>;
  /** Start offset of the user turn currently being answered. Zero for an
   *  ordinary respond() and for the first turn of a conversation. */
  currentTurnStart: number;
  _edgeGuide: Vec | null;
  /** The question currently being answered, as the material `chooseNext`'s
   *  exact tier witnesses a continuation's establishing contexts against —
   *  its bytes (canonical when the response's canon preserves offsets) and
   *  their window index.  Set and cleared with `_edgeGuide`.  `points` are the
   *  anchors the response's consensus climb scored, once it has climbed;
   *  `forms` the response's resonance inventory (`Precomputed.frames`'
   *  supply), published with them — together the proposals the exact tier
   *  reads co-instances from. */
  _edgeAsked:
    | {
      /** The question's own bytes, as asked. */
      raw: Uint8Array;
      bytes: Uint8Array;
      index: WindowIndex;
      points?: readonly number[];
      forms?: readonly number[];
      /** What recognition read in the question: its stored forms that lead
       *  somewhere, with their spans (`asksAbsentRelation`). */
      sites?: readonly Site[];
    }
    | null;
  _edgeChoice: Map<number, number>;
  _prevSeen: Set<number> | null;
  /** THE MARKET'S ANSWER TO A RUN `[a, b)` of the question in flight: the
   *  same `think`, the same mechanisms, under a question state of its own, the
   *  outer question's restored after; the run's recognition and climb are the
   *  question's within it, never read again.  A run's answer is a function of
   *  its bytes alone, whatever mechanism grounds it — how a further topic of
   *  the question is answered (reasoning.ts, `fusionLayer`). */
  groundStretch(
    query: Uint8Array,
    run: readonly [number, number],
  ): Promise<Uint8Array | null>;
  /** Session cache of node-id → perceived gist, for candidate scoring
   *  ({@link chooseAmong} in the reverse projection's recall path re-gists up to
   *  √N contexts per pick — the measured bottleneck there).  `chooseNext` does
   *  NOT use this cache; forward-edge disambiguation uses prevOf counts
   *  (distributional evidence) instead of gist comparison, because for short
   *  answer candidates the gist is dominated by accidental byte-pattern
   *  correlations.  A node's bytes are immutable and perception is a pure
   *  function of bytes, so an entry stays valid for the store's lifetime —
   *  never invalidated.  Bounded LRU (byte-sized); a miss only re-perceives,
   *  never a correctness risk. */
  _gistCache: BoundedMap<number, Vec>;
  /** DEPOSIT-path perception cache: content key (latin1) of a deposited
   *  input → its reusable content-fold state ({@link DepositCacheEntry}).  A
   *  deposit whose bytes extend a cached entry reuses that entry's
   *  already-folded segments (contentFoldIncremental) — O(turn) per deposit
   *  instead of O(context) — and gets exactly the tree a cold fold would
   *  give, the same one query-time perception computes.  It holds no turn
   *  boundaries: the fold imposes none (fold-contract.md).  Written only by
   *  conversational deposits, so the 8-entry budget keeps the live chains;
   *  an evicted chain costs a re-fold, never a different tree. */
  _depositTrees: BoundedMap<string, DepositCacheEntry>;
  /** The byte lengths present in {@link _depositTrees} — the candidate
   *  prefix lengths probed (longest first).  Drifts on eviction (a stale
   *  length only costs a miss); cleared with the map when it outgrows the
   *  probe budget. */
  _depositLens: Set<number>;
  /** Mind-lifetime intern memo by NODE IDENTITY: perceived-tree node → its
   *  content-addressed id.  Valid forever (ids are permanent, Sema nodes
   *  immutable); WeakMap, so entries live exactly as long as the pyramid
   *  cache keeps the shared subtrees alive.  Lets internTreeIds skip whole
   *  shared subtrees and indexSubSpans keep its seenBefore window skip. */
  _internIds: WeakMap<Sema, number>;
}

// ═══════════════════════════════════════════════════════════════════════════
// FREE FUNCTIONS (pure, no state)
// ═══════════════════════════════════════════════════════════════════════════

/** Read a whole node's bytes. */
export const ALL = 0x7fffffff;

/** Splice every chosen span in order — the whole cover as one byte string. */
export function spliceAll(segs: Seg[]): Uint8Array | null {
  if (!segs.some((s) => s.rec)) return null;
  return concatBytes(segs.map((s) => s.bytes));
}

/** Whether a chosen span RESTATES the query rather than answering it: its
 *  SUBSTITUTED bytes (an edge followed from a recognised site, not the
 *  site's own literal text read back) already occur elsewhere in the query
 *  — the same principle recall.ts's tiers apply to a whole-query projection
 *  ("a projection that is a proper byte-subspan of the query restates part
 *  of the question").  A LITERAL span (the site's own bytes, unchanged) is
 *  exempt: naming what's already there at its OWN position is not a
 *  substitution.  A recognised site that is itself an entire PRIOR TURN of
 *  a multi-turn query is exactly this shape: it carries a genuine learnt
 *  continuation, but that continuation is something the asker already said
 *  moments later in the SAME query, not a new answer.  Below one river
 *  window, byte overlap is chance, not evidence — the same floor
 *  identityBar and reachThreshold hold every other structural-overlap claim
 *  to. */
export function segRestatesQuery(
  s: Seg,
  query: Uint8Array,
  W: number,
): boolean {
  if (!s.rec) return false;
  // THE LITERAL EXEMPTION IS THE CALLER'S.  A span that IS the site's own bytes
  // at its own position is naming what is already there, not substituting for
  // it — and only this caller knows that, so it says so by not asking.
  const literal = s.j - s.i === s.bytes.length &&
    bytesEqual(s.bytes, query.subarray(s.i, s.j));
  if (literal) return false;
  return restates(query, s.bytes, W, { proper: true });
}

/** The spans {@link liftAnswer} actually concatenates, in order — the answer
 *  before it is joined.  Exposed so a caller can ask what the lifted answer is
 *  MADE OF without re-deriving the selection: in particular how much of it is
 *  SCAFFOLDING (a `rec: false` span — query bytes carried through verbatim
 *  because nothing explained them, the same spans the liftAnswer trace labels
 *  "scaffolding" rather than "chosen").
 *
 *  That quantity is load-bearing for the grounding decision.  Two candidates
 *  can leave the SAME number of query bytes unaccounted and therefore grade
 *  identically, while one of them pads its answer with those bytes and the
 *  other does not — measured on test/22's two-fact chain, cover and recall
 *  both graded 11001 with 11 bytes unexplained, and cover won the tie only on
 *  consideration order, answering "The capital of France is Paris famous for"
 *  where recall had crossed the hop.  Carrying an unexplained span into the
 *  answer is strictly weaker than not explaining it: it manufactures fluency
 *  out of the asker's own words.  See the tie-break in pipeline.ts. */
export function liftAnswerParts(
  segs: Seg[],
  queryLen: number,
  query: Uint8Array,
  W: number,
): Seg[] {
  const restated = segs.map((s) => segRestatesQuery(s, query, W));
  const candidates: number[] = [];
  for (let k = 0; k < segs.length; k++) {
    if (segs[k].rec && !restated[k]) candidates.push(k);
  }
  // WHAT ONE PART ALREADY SAYS IS NOT SAID AGAIN.  A recognised part whose
  // bytes another part of the same answer holds — a longer one, or the first
  // of two alike — was said there: `… Seen from Paris at night, The largest
  // planet is Jupiter.` already voices the second topic's ` The largest planet
  // is Jupiter.`, and composing both voiced it twice.  Below one window
  // nothing is said (the evidence floor), so short parts stay.
  const recognised = candidates.filter((k) =>
    segs[k].bytes.length < W ||
    !candidates.some((o) =>
      o !== k &&
      (segs[o].bytes.length > segs[k].bytes.length ||
        (segs[o].bytes.length === segs[k].bytes.length && o < k)) &&
      indexOf(segs[o].bytes, segs[k].bytes, 0) >= 0
    )
  );
  if (recognised.length === 0) return [];

  if (recognised.length === 1) {
    const s = segs[recognised[0]];
    if (dominates(s.j - s.i, queryLen)) {
      // THE PRODUCT DOES NOT VOICE THE ASK.  Around a dominating form, an
      // edge run of scaffolding a window long is the question's ASK (`Why
      // did … 's wife die?`): the answer is the form's replacement alone —
      // voicing the ask would also make the walk read it as said.  Shorter
      // runs are glue (`2+2.` → `4.`), and the question's own punctuation is
      // the rewrite's.
      let pre = 0, post = 0;
      for (let k = 0; k < recognised[0]; k++) pre += segs[k].bytes.length;
      for (let k = recognised[0] + 1; k < segs.length; k++) {
        post += segs[k].bytes.length;
      }
      if (pre >= W || post >= W) return [s];
      return segs.filter((_, k) => !restated[k]);
    }
    return [s];
  }
  const lo = recognised[0];
  const hi = recognised[recognised.length - 1];
  return segs.slice(lo, hi + 1).filter((_, k) => !restated[lo + k]);
}

/** The SCAFFOLDING byte count of a lifted answer: how many of its bytes come
 *  from spans nothing recognised (see {@link liftAnswerParts}).
 *
 *  ONLY RUNS OF AT LEAST ONE RIVER WINDOW COUNT.  Not all carried-through
 *  bytes are a failure to explain: a period, a question mark, the space
 *  between two fused topics are GLUE — they belong to the answer's surface,
 *  and dropping them to look better-derived would be a worse answer, not a
 *  more honest one.  A substantive phrase the derivation never explained
 *  ("famous for") is a different claim entirely.
 *
 *  W is the line between them, and it is the same line the rest of the mind
 *  already draws: below one river window byte overlap is chance, not evidence
 *  (see identityBar, the bridge's attestedQ, and recognition's site floor).
 *  Counting every scaffolding byte instead — which is what this did first —
 *  made punctuation preservation lose a tie it should win, and test/00's
 *  "period preserved" / "question mark preserved" caught it immediately. */
export function liftedScaffolding(
  segs: Seg[],
  queryLen: number,
  query: Uint8Array,
  W: number,
): number {
  // MEASURED PER CONTIGUOUS RUN, not per span.  A PASS span is one BYTE — the
  // cover charges unrecognised bytes individually — so asking whether a single
  // span reaches W would find no run ever, whatever the query.  " famous for"
  // arrives as eleven one-byte spans in a row and is one eleven-byte run.
  let n = 0;
  let run = 0;
  const close = () => {
    if (run >= W) n += run;
    run = 0;
  };
  for (const s of liftAnswerParts(segs, queryLen, query, W)) {
    if (s.rec) close();
    else run += s.bytes.length;
  }
  close();
  return n;
}

/** Lift the answer out of the cover for think: the recognised region, free of
 *  the asker's surrounding (unrecognised) framing — and free of any chosen
 *  span that only RESTATES content the query already contains (see {@link
 *  segRestatesQuery}).  A restating span is excluded from both the framing
 *  (lo/hi) decision and the final concatenation: it is stale, not a second
 *  answer, but the OTHER spans a derivation chose are independent evidence
 *  and must not be discarded along with it. */
export function liftAnswer(
  segs: Seg[],
  queryLen: number,
  query: Uint8Array,
  W: number,
): Uint8Array | null {
  // ONE selection rule, in {@link liftAnswerParts} — this is its join.  The
  // two used to be separate copies of the same lo/hi/restated reasoning, which
  // is exactly how an answer and the accounting OF that answer drift apart.
  const parts = liftAnswerParts(segs, queryLen, query, W);
  if (parts.length === 0) return null;
  return concatBytes(parts.map((x) => x.bytes));
}
