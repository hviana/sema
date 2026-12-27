// types.ts — the interfaces and types the mind's modules share.
//
// GraphSearchHost is defined first (minimal imports) so GraphSearch can import
// it without pulling in the full MindContext.

import type { Held } from "./held.js";
import type { Thought } from "./pipeline.js";
import type { Vec } from "../vec.js";
import type { Content } from "../kernel.js";
import type { Sema } from "../sema.js";
import type { BoundedMap, Store } from "../store.js";
import type { Space } from "../sema.js";
import type { Alphabet } from "../alphabet.js";
import type { MindConfig } from "../config.js";
import type { Meter } from "../meter.js";
import type { GraphSearch, Leaf, Site } from "./graph-search.js";
import type { Rationale } from "./rationale.js";
import type { WindowIndex } from "./evidence.js";
import type { ContentFold, Grid } from "../geometry.js";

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
  /** The next link of a chain, where the question names it (choice.ts,
   *  `chainNext`). */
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

/** One POINT OF ATTENTION the consensus climb resolved. */
export interface Attention {
  /** The learnt context this point resolves to. */
  anchor: number;
  /** IDF-weighted consensus vote — the strength that orders points. */
  vote: number;
  /** The query span of the point's STRONGEST contributing region — the argmax
   *  over `w` (see `peak`, which is that same region's weight), NOT a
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
   *  argmax over `w`), so the two fields describe one region: its
   *  strength and its place.
   *  `vote` is a sum over every region that agreed, so it grows with how many
   *  places corroborated; `peak` is what the strongest one of them said on its
   *  own: a read-out, never a gate.  `consensusFloor` prices corroboration
   *  BEYOND one region (thresholds.md), so what is held to it is the pooled
   *  vote (test/55 test 17). */
  peak: number;
  /** DISPERSION: the number of distinct clusters this point's contributing
   *  regions form, merging any two whose gap is under one
   *  quantum W: not how MUCH evidence, but in how many separate PLACES of the
   *  query it stands.  A coincidental
   *  match — one local phrase resonating with an unrelated stored form —
   *  is structurally confined to ONE cluster no matter how strong its vote;
   *  a genuine further topic is named in its own distinctive wording
   *  somewhere the query's scaffolding does not reach, always a SEPARATE
   *  cluster from whatever else corroborates it.
   *  CAST reads it before it transfers (mechanisms/cast.ts).
   *
   *  Read from the VOTES, this is a lossy witness: a region votes once, for its
   *  top anchor, so a place can be lost to a tie or won through an accident.
   *  It proposes a weave (cast.ts); no topic is answered by it (reasoning.ts). */
  clusters: number;
}

/** Both read-outs of one consensus climb. */
export interface AttentionRead {
  roots: Attention[];
  ranked: Attention[];
}

/** A span of a byte stream the geometry groups. */
export interface Segment {
  start: number;
  end: number;
}

/** A region of the query's perceived tree for the consensus climb. */
export interface Region {
  v: Vec;
  start: number;
  end: number;
  chunk: boolean;
  /** Whether the region's bytes resolve to a KNOWN node (content-addressed,
   *  exact).  Exact regions vote with full weight; approximate ones pay the
   *  contrastive margin (see voteRegions): what a node holds of the region is
   *  evidence only in excess of what its best rival conclusion holds. */
  known: boolean;
  /** The stored node this region's bytes ARE, when the region came from a
   *  recognised SITE — content-addressed and exact, so the climb has no
   *  reason to re-derive it approximately.  A perceived sub-tree leaves this
   *  undefined; chunks and spans of windows get the same thing from the window
   *  that singles them out. */
  id?: number;
  /** A FOLD region's own content-addressed node, when the store holds it: the
   *  exact anchor it votes through first (`voteRegions`). */
  node?: number;
}

/** Per-region vote data from the consensus climb's resonance pass. */
export interface RegionVote {
  start: number;
  end: number;
  roots: readonly number[];
  w: number;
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
  | { kind: "anchor"; id: number };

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
   *  objects for the unchanged prefix, as contentFoldIncremental does. */
  _resolvedSubtrees: WeakMap<Sema, { id: number; len: number }> | null;
  /** Completed assistant-turn byte spans in the current cumulative query.
   *  Empty for ordinary respond(); response-scoped structural context for
   *  mechanisms that must not re-derive already-produced replies. */
  answeredSpans: ReadonlyArray<readonly [number, number]>;
  /** Start offset of the user turn currently being answered. Zero for an
   *  ordinary respond() and for the first turn of a conversation. */
  currentTurnStart: number;
  /** The question as the kernel reads it, while one is being answered. */
  _edgeGuide: Content | null;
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
      /** The length of the question this one is a stretch of, or its own. */
      of: number;
      bytes: Uint8Array;
      index: WindowIndex;
      points?: readonly number[];
      forms?: readonly number[];
    }
    | null;
  _edgeChoice: Map<number, number>;
  _prevSeen: Set<number> | null;
  /** THE MARKET'S ANSWER TO A RUN `[a, b)` of the question in flight: the
   *  same `think`, the same mechanisms, under a question state of its own, the
   *  outer question's restored after; the run's recognition and climb are the
   *  question's within it, never read again.  Whatever mechanism grounds it,
   *  a run answers for the `whole` question it was cut from — how a further
   *  topic of the question is answered (reasoning.ts, `fusionLayer`). */
  groundStretch(
    query: Uint8Array,
    run: readonly [number, number],
    whole: Held,
  ): Promise<Thought | null>;
  /** Session cache of node-id → content as the kernel reads it (`contentAt`,
   *  traverse.ts).  A node's bytes are immutable and the reading is a pure
   *  function of them, so an entry is never invalidated.  Bounded LRU
   *  (byte-sized); a miss only reads again, never a correctness risk. */
  _contentCache: BoundedMap<number, Content>;
  /** DEPOSIT-path perception cache: content key (latin1) of a deposited
   *  input → its reusable content-fold state.  A
   *  deposit whose bytes extend a cached entry reuses that entry's
   *  already-folded segments (contentFoldIncremental) — O(turn) per deposit
   *  instead of O(context) — and gets exactly the tree a cold fold would
   *  give, the same one query-time perception computes.  Written only by
   *  conversational deposits, so the 8-entry budget keeps the live chains;
   *  an evicted chain costs a re-fold, never a different tree. */
  _depositTrees: BoundedMap<string, ContentFold>;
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
// SHARED CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

/** Read a whole node's bytes. */
export const ALL = 0x7fffffff;
