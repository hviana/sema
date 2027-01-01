// traverse.ts — the climb from a node to what holds it.
//
//   node → nodes: what contains it, and the contexts it reaches (edgeAncestors)
//
// The PROJECTIONS built on these walks (follow, conceptHop, reverseContext,
// project) live in match.ts — the elementary match-and-project operation.

import type { AncestorReach, MindContext, SaturationStop } from "./types.js";
import { type Content, contentOf } from "../kernel.js";
import { IdSet } from "../idset.js";
import { COUNT_BYTES, LifeMemo, MemoMap, RECORD_BYTES } from "../memo.js";
import { boundFor, chainReach } from "../geometry.js";
import { corpusN, hubBound, readAllowance } from "./scale.js";
import { read } from "./primitives.js";
import {
  canonicalWindows,
  flatId,
  learntAt,
  windowAt,
  windowIds,
} from "./canonical.js";
import { drawnAbove } from "./draw.js";
import { holdersFrom, type Seed } from "./holders.js";
import { concatBytes, indexOf } from "../bytes.js";

// ── Session structural memo ─────────────────────────────────────────────
//
// Between ingests the store is read-only, so structural reads are pure
// functions of the node id, and the readers of a question probe the same nodes
// again: the flat branches of a span, the contexts of a continuation.  Not the
// climb, whose visits hardly ever repeat: what it repeats is whole climbs
// (below), and its reads are the links in memory (caches.md).
//
// Each field is cached independently (lazy, separate maps) so that fetching
// hasNext never pulls prevCount or hasParents — those are only read when the
// caller genuinely needs them.

export interface StructCache {
  hasNext: Map<number, boolean>;
  prevCount: Map<number, number>;
  toldCount: Map<number, number>;
  hasParents: Map<number, boolean>;
}

//
// Budgeted (caches.md): these maps are cleared on every write, but a
// long read-only session over a large store converges on one entry per node
// per map with nothing to bound it.  Every entry is one number or boolean, so
// a count of entries is their byte budget: past it they are all dropped
// together and re-derived, costing cold structural probes and never a wrong
// answer.
const STRUCT_MEMO_MAX = 100_000;

const structCaches = new LifeMemo<StructCache>(
  () => ({
    hasNext: new Map(),
    prevCount: new Map(),
    toldCount: new Map(),
    hasParents: new Map(),
  }),
  (c) =>
    c.hasNext.size >= STRUCT_MEMO_MAX ||
    c.prevCount.size >= STRUCT_MEMO_MAX ||
    c.toldCount.size >= STRUCT_MEMO_MAX ||
    c.hasParents.size >= STRUCT_MEMO_MAX,
);

// ── The shared ancestor-reach memo ──────────────────────────────────────
//
// `edgeAncestors` is a pure function of (node, N) over a read-only store —
// asking never writes — so its result is reusable for as long as the store
// is not written to.  One memo serves the climb and
// every mechanism that prices commonality (`Precomputed.reachMemo`).
//
// Keyed by the Mind's structural lifecycle identity: ordinary and
// conversational asks share it, and every ingest invalidates it. A real
// battery repeatedly reaches the same corpus scaffolding even when its
// surface questions differ.
//
// Budgeted, not unbounded (caches.md): an entry holds up to √N roots, so the
// memo is budgeted in bytes; past it the whole map is dropped and re-derived,
// costing a cold climb and never a wrong answer.  The 31.7M-node battery peaks
// near 9 MB.
const REACH_MEMO_BYTES = 32_000_000;

const reachCaches = new LifeMemo<MemoMap<number, AncestorReach>>(
  () => new MemoMap({ bytes: 0 }, (r) => RECORD_BYTES + 8 * r.roots.length),
  (m) => m.spent.bytes >= REACH_MEMO_BYTES,
);

/** The reach memo this ask should use — see the note above.
 *
 *  A TRACED response always gets a fresh, empty one. `AncestorReach`'s
 * `visited`/`maxDepth`/`saturation` fields are populated only when a trace is
 * attached, so an entry deposited by an untraced earlier turn would silently
 * black out the reach detail of a later traced one; and the trace's reach
 * payload is serialised by ITERATING this map, which must therefore hold what
 * THIS climb consulted, not the whole conversation's history. Never
 * benchmark with a trace attached (memoization.md). */
export function sharedReachMemo(
  ctx: MindContext,
): Map<number, AncestorReach> {
  if (ctx.trace !== null || ctx.climbMemo === null) return new Map();
  return reachCaches.of(ctx._structMemoKey);
}

export function getStructCache(ctx: MindContext): StructCache | null {
  return ctx.climbMemo === null ? null : structCaches.of(ctx._structMemoKey);
}

/** What one session keeps of readings that depend on the store and the canon
 *  alone — never on the question: every {@link derivedTable} of it, on one
 *  byte budget.  Dropped on a write, on another canon or, all together, at the
 *  budget. */
interface Derived {
  canon: MindContext["canon"];
  spent: { bytes: number };
  tables: Map<object, unknown>;
}

const DERIVED_MEMO_BYTES = 16_000_000;

const derivedCaches = new LifeMemo<Derived>(
  undefined,
  (c) => c.spent.bytes >= DERIVED_MEMO_BYTES,
);

/** One table of that memo, `sizeOf` charging each value in bytes.  Null where
 *  nothing outlives the ask: a traced response, or none begun.  A `silent`
 *  reading reports no step, so a trace misses nothing by finding it made. */
export function derivedTable<K, V>(
  sizeOf: (v: V) => number,
  silent = false,
): (ctx: MindContext) => Map<K, V> | null {
  const own = {};
  return (ctx) => {
    if (ctx.trace !== null && !silent || ctx.climbMemo === null) return null;
    const life = ctx._structMemoKey;
    const make = (): Derived => ({
      canon: ctx.canon,
      spent: { bytes: 0 },
      tables: new Map(),
    });
    let kept = derivedCaches.of(life, make);
    if (kept.canon !== ctx.canon) kept = derivedCaches.put(life, make());
    let table = kept.tables.get(own) as Map<K, V> | undefined;
    if (table === undefined) {
      table = new MemoMap<K, V>(kept.spent, sizeOf);
      kept.tables.set(own, table);
    }
    return table;
  };
}

/** Invalidate every session-lifetime structural read after a write: every
 *  session memo is keyed by the store-state identity, so a NEW identity drops
 *  them all at once — the reach, structural, derivation, junction-walk and
 *  window memos alike — with no memo left to forget. */
export function invalidateStructuralCaches(ctx: MindContext): void {
  ctx._structMemoKey = {};
}

/** Cached {@link Store.hasNext} — pure during one respond(). */
export function cachedHasNext(
  ctx: MindContext,
  id: number,
  cache: StructCache | null,
): boolean {
  if (cache === null) return ctx.store.hasNext(id);
  let v = cache.hasNext.get(id);
  if (v === undefined) {
    v = ctx.store.hasNext(id);
    cache.hasNext.set(id, v);
  }
  return v;
}

/** Cached {@link Store.prevCount}, up to one past the hub bound: that many is
 *  many — pure during one respond(). */
export function cachedPrevCount(
  ctx: MindContext,
  id: number,
  cache: StructCache | null,
): number {
  const most = hubBound(ctx) + 1;
  if (cache === null) return ctx.store.prevCount(id, most);
  let v = cache.prevCount.get(id);
  if (v === undefined) {
    v = ctx.store.prevCount(id, most);
    cache.prevCount.set(id, v);
  }
  return v;
}

/** Cached {@link Store.toldCount}, up to where {@link cachedPrevCount} counts. */
export function cachedToldCount(
  ctx: MindContext,
  id: number,
  cache: StructCache | null,
): number {
  const most = hubBound(ctx) + 1;
  if (cache === null) return ctx.store.toldCount(id, most);
  let v = cache.toldCount.get(id);
  if (v === undefined) {
    v = ctx.store.toldCount(id, most);
    cache.toldCount.set(id, v);
  }
  return v;
}

/** Cached {@link Store.hasParents} — pure during one respond(). */
export function cachedHasParents(
  ctx: MindContext,
  id: number,
  cache: StructCache | null,
): boolean {
  if (cache === null) return ctx.store.hasParents(id);
  let v = cache.hasParents.get(id);
  if (v === undefined) {
    v = ctx.store.hasParents(id);
    cache.hasParents.set(id, v);
  }
  return v;
}

/** Whether a climb leads up from a node: some larger one holds it, as a chunk
 *  (parents) or a span inside (containers).  Which forms the cut left so says
 *  nothing of them: the form an instance, a fact or a pivot is read from is one
 *  learnt whole (`Store.learntWhole`). */
export function heldWithin(ctx: MindContext, id: number): boolean {
  return cachedHasParents(ctx, id, getStructCache(ctx)) ||
    ctx.store.hasContainers(id);
}

// ── Graph climbing ───────────────────────────────────────────────────────

/** A climb left where it reached more than it was asked about. */
export const OVER: AncestorReach = {
  roots: [],
  contextsReached: Infinity,
  saturated: true,
};

/** The way up from one node: the chunks it is a part of and the smallest nodes
 *  that hold it, then what holds those, each node met once and to the end.
 *
 *  BOTH SURFACES ARE STREAMED, in pages that double.  A page left unread waits
 *  until all below it was visited, so a climb that is decided early never reads
 *  it, and one that is not reads each row twice at most.
 *
 *  WHAT IS IN MEMORY IS VISITED FIRST.  No reader minds the order: any `√N`
 *  contexts prove a window common, and where there are fewer all are met.  A node
 *  whose links are to be read from the backend waits, and while the rows read are
 *  fewer than one deposit's own fold would give those that wait (`W²` each), so
 *  does it for a page more.  A traced climb reports whom it visits, which is the
 *  store's to say and not the memory's: it takes them as they are read. */
class Ascent {
  /** The nodes still to visit, up to `top`: what stands past it is scratch. */
  readonly nodes: number[] = [];
  top = 0;
  /** How far above the start each of them stands, where a trace asks. */
  depths: number[] | null = null;
  private readonly met = new IdSet();
  /** Those that wait for a read of the backend. */
  private readonly far: number[] = [];
  /** The rows read to find them all. */
  private sought = 0;
  private readonly wide: Array<{ x: number; read: number; depth: number }> = [];
  private start = 0;
  private page = 0;
  private rows = 0;
  private held = true;

  begin(id: number, page: number, traced = false): void {
    this.met.clear().add(id);
    this.wide.length = this.far.length = 0;
    this.sought = 0;
    this.nodes[0] = this.start = id;
    this.top = 1;
    this.depths = traced ? [0] : null;
    this.page = page;
    this.rows = 0;
    this.held = true;
  }

  /** Whether `x` was not met yet. */
  meet(x: number): boolean {
    return this.met.add(x);
  }

  /** Whether `x` waits for a read of the backend, and is visited then. */
  waits(ctx: MindContext, x: number): boolean {
    if (this.depths !== null || ctx.store.atHand(x)) return false;
    this.far.push(x);
    return true;
  }

  /** Put what holds `x` among the nodes to visit. */
  rise(
    ctx: MindContext,
    x: number,
    depth: number,
    // One deposit's own fold gives a node up to `W²` parents.
    most = this.page + chainReach(ctx.space.maxGroup),
  ): void {
    // Read where they will wait, and what was met is left out.
    const held = ctx.store.parentsInto(x, most, this.nodes, this.top);
    if (held === most) this.wide.push({ x, read: most, depth });
    this.enter(ctx, this.nodes, this.top, held, depth);
  }

  /** Whether a node is left to visit, reading a page more where none is, or one
   *  that waits. */
  more(ctx: MindContext): boolean {
    const each = chainReach(ctx.space.maxGroup);
    while (this.top === 0) {
      const waiting = this.far.length;
      if (
        (waiting === 0 || this.sought < waiting * each) && this.turn(ctx)
      ) continue;
      if (waiting === 0) return false;
      this.nodes[this.top++] = this.far.pop()!;
    }
    return true;
  }

  /** Read a page more; false where none is left. */
  private turn(ctx: MindContext): boolean {
    const left = this.wide.pop();
    if (left !== undefined) {
      this.rise(ctx, left.x, left.depth, 2 * left.read);
      return true;
    }
    if (!this.held) return false;
    // The store reads the rows before a page again, to count distinct ones.
    const size = Math.max(this.page, this.rows);
    const rows = ctx.store.containersSlice(this.start, this.rows, size);
    this.rows += rows.length;
    this.held = rows.length === size;
    this.enter(ctx, rows, 0, rows.length, 1);
    return true;
  }

  private enter(
    ctx: MindContext,
    from: number[],
    at: number,
    n: number,
    depth: number,
  ): void {
    this.sought += n;
    for (let i = at; i < at + n; i++) {
      const x = from[i];
      if (!this.met.add(x) || this.waits(ctx, x)) continue;
      this.nodes[this.top++] = x;
      this.depths?.push(depth);
    }
  }
}

/** The climb under way, the contexts it reached and the nodes that bear an edge:
 *  one ends before another begins, so all share them. */
const up = new Ascent(), reached = new IdSet();
const bearing: number[] = [];

/** Climb the structural DAG from a node to its edge-bearing ancestor contexts.
 *  It climbs from the start node, its structural parents and the smallest nodes
 *  that hold it (its containment rows): how many places hold a window, or how
 *  many parents a node has, is the cut's to say and tells nothing of how many
 *  experiences do, so only these are counted, and they are the ones that write
 *  it, wherever each was cut (saturation.md).
 *
 *  `memo`, when given, caches whole climbs by start id for the duration of ONE
 *  query (the store is read-only while a query is in flight, so a climb is a
 *  pure function of the id).  The consensus pipeline climbs the SAME anchors
 *  repeatedly — regions sharing a chunk, and every reader of a span probing each
 *  chunk's prefixes — so without the memo every repeat re-pays the full
 *  fan-out reads.
 *
 *  A caller that only asks whether it reaches more than `most` contexts gets
 *  {@link OVER} once it does, which is no reach and is not remembered. */
export function climbOf(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo?: Map<number, AncestorReach>,
  most = Infinity,
): AncestorReach {
  const hit = memo?.get(id);
  if (hit !== undefined) return hit;
  return ctx.meter
    ? ctx.meter.timeSync(
      "ascent",
      () => ascentOf(ctx, id, contextCount, memo, most),
    )
    : ascentOf(ctx, id, contextCount, memo, most);
}

function ascentOf(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo: Map<number, AncestorReach> | undefined,
  most: number,
): AncestorReach {
  // A BYTE ATOM IS NEVER A VOTER — its containment is UNKNOWN, at every
  // corpus size.  A single-byte leaf (implicit negative id) has no structural
  // parents and no containment rows BY CONSTRUCTION (atoms are never linked
  // into the kid or contain tables), so no climb can observe which contexts
  // hold it.  The walk below would see only the atom's own direct edges and
  // report contextsReached ≈ 1, turning the most common content in the store
  // into the most discriminative voter.  Unknown is neither rare nor common:
  // the climb abstains.  The atom's own edges stay fully traversable (exact
  // recall, chooseNext, project) — only its say as a consensus voter is
  // withheld.  So a query
  // whose only regions are single bytes (`2+2 equals what?` against `1+1`)
  // commits no point of attention through them (test/35, test/37).
  if (id < 0) {
    const reach: AncestorReach = {
      roots: [],
      contextsReached: 0,
      saturated: true,
      ...(ctx.trace
        ? {
          saturation: {
            reason: "byte-atom-unobservable" as const,
            node: id,
            observed: 0,
            limit: 0,
          },
          visited: 0,
          maxDepth: 0,
        }
        : {}),
    };
    memo?.set(id, reach);
    return reach;
  }

  if (ctx.meter) ctx.meter.reaches++;
  const bound = boundFor(contextCount);
  if (most > bound && contextsOf(ctx, id) === Infinity) {
    if (ctx.meter) ctx.meter.reachesSaturated++;
    const reach: AncestorReach = {
      roots: [],
      contextsReached: bound + 1,
      saturated: true,
      ...(ctx.trace
        ? {
          saturation: {
            reason: "drawn-contexts" as const,
            node: id,
            observed: bound + 1,
            limit: bound,
          },
          visited: 0,
          maxDepth: 0,
        }
        : {}),
    };
    memo?.set(id, reach);
    return reach;
  }
  // Read before this climb begins: it makes one of its own.
  const above = isLinked(ctx, id) ? null : formsWriting(ctx, id, bound);
  let rooted = 0;
  const ctxSeen = reached.clear();
  // The node first: taught whole, it is an experience too, whoever holds it.
  up.begin(id, bound, !!ctx.trace);
  let saturated = false, over = false;
  // Provenance of the FIRST decision that saturated this climb — allocated
  // only when a trace is requested (see AncestorReach.saturation's doc); the
  // climb itself never reads it back.
  let satStop: SaturationStop | undefined;

  // EXPAND-UNTIL-DECIDED: a reach is consumed either as a VOTE (which needs
  // contextsReached exactly, and only while ≤ √N — beyond that the region is
  // non-discriminative) or as an ABSTENTION (saturated — whose roots and
  // counts no consumer reads).  So the climb may STOP the moment the answer
  // is decided:
  //   • a node whose prev fan-in alone exceeds √N decides it (its
  //     predecessors are √N+ distinct contexts) — no read needed, prevCount
  //     is an indexed O(1);
  //   • distinct contexts crossing √N decides it.
  // Below every decision threshold the walk is EXACT — identical roots and
  // contexts to the unbounded climb — because prevInto(√N) IS the full prev
  // list whenever it does not decide, and the parents of a node are read to
  // their end.  Work is bounded by √N contexts × the climb's local structure,
  // never by the corpus.

  // CLIMB READ-OUT (pure instrumentation, same contract as satStop): the
  // parallel `depths` stack mirrors the nodes to visit, so a node's ascent
  // distance is known at its pop.  Allocated only when a trace is requested;
  // the climb itself never reads any of these back.
  const depths = up.depths;
  let curDepth = 0;
  let visitedCount = 0;
  let maxDepth = 0;

  const visit = (x: number): boolean => {
    if (ctx.meter) ctx.meter.ancestorVisits++;
    if (depths) {
      visitedCount++;
      if (curDepth > maxDepth) maxDepth = curDepth;
    }
    // Read as they are: hardly a node is visited by two climbs.
    const hasNx = ctx.store.hasNext(x);
    const pc = ctx.store.prevCount(x, bound + 1);
    if (hasNx || pc > 0) {
      bearing[rooted++] = x;
      if (hasNx) ctxSeen.add(x);
      if (pc > bound) {
        // decided: ≥ pc > √N distinct contexts
        if (ctx.trace) {
          satStop = {
            reason: "predecessor-fan-in",
            node: x,
            observed: pc,
            limit: bound,
          };
        }
        return false;
      }
      if (pc > most) return !(over = true);
      // Read past the nodes to visit, which are not touched.
      const n = pc > 0 ? ctx.store.prevInto(x, bound, up.nodes, up.top) : 0;
      for (let i = 0; i < n; i++) ctxSeen.add(up.nodes[up.top + i]);
      if (ctxSeen.size > bound) {
        // decided
        if (ctx.trace) {
          satStop = {
            reason: "distinct-context-limit",
            node: x,
            observed: ctxSeen.size,
            limit: bound,
          };
        }
        return false;
      }
      if (ctxSeen.size > most) return !(over = true);
    }
    if (above === null) up.rise(ctx, x, curDepth + 1);
    return true;
  };

  for (const x of above === null ? [] : [id, ...above]) {
    if (!visit(x)) {
      saturated = !over;
      break;
    }
    curDepth = 1;
  }
  while (above === null && up.more(ctx)) {
    let x = up.nodes[--up.top];
    if (depths) curDepth = depths.pop()!;
    // TRANSPARENT-CHAIN HOP: a node with no edges in or out and exactly one
    // parent contributes nothing here — no root, no context — so the climb goes
    // up through a run of them to the first that is not (Store.above), three
    // probes a node spared.  The run is still met, and counts as ascent; where it
    // comes to one that was (another chain merged into it first), that one leads
    // on, and where to one that is not in memory, the rest waits with it.
    let fresh = true;
    for (
      let next = ctx.store.above(x);
      next !== undefined;
      next = ctx.store.above(x)
    ) {
      fresh = up.meet(x = next);
      curDepth++;
      if (fresh && !up.waits(ctx, x)) continue;
      fresh = false;
      break;
    }
    if (fresh && !visit(x)) {
      saturated = !over;
      break;
    }
  }

  if (over) return OVER;
  if (saturated && ctx.meter) ctx.meter.reachesSaturated++;
  // AN ABSTENTION GIVES ITS VERDICT ALONE.  A saturated climb gathered up to
  // √N roots on its way to deciding, and no reader reads them — only that it
  // saturated, and the contexts it had counted.  Kept, they made each common form
  // the dearest entry of the memo (ten kilobytes on the trained store), so its
  // budget held a few thousand of the forms every question climbs again; without
  // them it holds them all.  A traced climb gives what it reports.
  const reach: AncestorReach = {
    roots: saturated && !ctx.trace ? [] : bearing.slice(0, rooted),
    contextsReached: ctxSeen.size,
    saturated,
    ...(saturated && satStop ? { saturation: satStop } : {}),
    ...(depths ? { visited: visitedCount, maxDepth } : {}),
  };
  memo?.set(id, reach);
  return reach;
}

/** Whether a node LEADS SOMEWHERE — the store's admission predicate
 * ({@link Store.leadsSomewhere}: edge or halo) with its edge tier memoised for
 * the response.  Recognition filters sites with it (cover.md): a form that
 * leads nowhere contributes nothing to any derivation. Runs once per candidate
 * span on the recognition hot path — `hasNext` is cached per response (the same
 * flat-branch ids are probed by every reader of a span).
 * `hasHalo` is not cached: it's a single indexed point probe per candidate, and
 * the candidates that reach this check have already been filtered by hasNext
 * above in edgeAncestors. */
export function leadsSomewhere(ctx: MindContext, id: number): boolean {
  const memo = getStructCache(ctx);
  if (cachedHasNext(ctx, id, memo)) return true;
  return ctx.store.hasHalo(id);
}

/** The structural IDF read of ONE node: how many distinct learnt contexts
 *  its containment/edge climb reaches, or Infinity when it reaches none or
 *  saturates (no usable identity evidence).  The number every
 *  discriminative-vs-scaffolding decision derives from — paired with the
 *  half-dominance convention (geometry.dominates(reach, N)): content
 *  reaching a corpus MINORITY of contexts discriminates (an entity, a
 *  filler); content reaching a majority is frame scaffolding. */
export function reachOf(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo?: Map<number, AncestorReach>,
): number {
  const r = climbOf(ctx, id, contextCount, memo);
  if (r.saturated || r.roots.length === 0) return Infinity;
  return Math.max(1, r.contextsReached);
}

const contextCounts = derivedTable<number, number>(() => COUNT_BYTES, true);
const formCounts = derivedTable<number, number>(() => COUNT_BYTES, true);

/** Up to how many of anything above a node are met one by one, and told from a
 *  draw of the ways up where there are more ({@link drawnAbove}): how common what
 *  is common is is a measure, and it costs the same whatever the corpus. */
function countedUpTo(ctx: MindContext, id: number, bound: number): number {
  const W = ctx.space.maxGroup;
  // No link says who holds what is no window: those are found by their bytes.
  return isLinked(ctx, id) ? Math.min(bound, W * chainReach(W)) : bound;
}

/** HOW MANY CONTEXTS a node leads to, Infinity past the hub bound: what a reader
 *  asks who weighs a window. */
export function contextsOf(ctx: MindContext, id: number): number {
  const memo = contextCounts(ctx), known = memo?.get(id);
  if (known !== undefined) return known;
  const N = corpusN(ctx), bound = boundFor(N);
  const few = countedUpTo(ctx, id, bound);
  const r = climbOf(ctx, id, N, undefined, few);
  const n = r !== OVER
    ? r.saturated ? Infinity : r.contextsReached
    : few === bound
    ? Infinity
    : drawnAbove(ctx, id, bound).contexts;
  const held = n > bound ? Infinity : n;
  memo?.set(id, held);
  return held;
}

/** HOW MANY FORMS LEARNT WHOLE hold a node, Infinity past `readAllowance`. */
export function formsOf(ctx: MindContext, id: number): number {
  const memo = formCounts(ctx), known = memo?.get(id);
  if (known !== undefined) return known;
  const bound = readAllowance(ctx), few = countedUpTo(ctx, id, bound);
  let n = formsHolding(ctx, id, few);
  if (n > few && few < bound) n = drawnAbove(ctx, id, bound).forms;
  const held = n > bound ? Infinity : n;
  memo?.set(id, held);
  return held;
}

/** HOW MANY FORMS LEARNT WHOLE hold a node, itself among them, counted to one
 *  past `most`: what a unit is common to.  A form is one however often it writes
 *  the unit and wherever the cut fell in it, and what many lead to but one form
 *  alone holds is common to nobody. */
export function formsHolding(
  ctx: MindContext,
  id: number,
  most: number,
): number {
  if (ctx.meter === null) return formsCounted(ctx, id, most);
  ctx.meter.formCounts++;
  return ctx.meter.timeSync("forms", () => formsCounted(ctx, id, most));
}

function formsCounted(ctx: MindContext, id: number, most: number): number {
  if (!isLinked(ctx, id)) {
    return formsWriting(ctx, id, most, false).length +
      (ctx.store.learntWhole(id) ? 1 : 0);
  }
  let n = 0;
  for (up.begin(id, most); n <= most && up.more(ctx);) {
    const x = up.nodes[--up.top];
    if (ctx.meter) ctx.meter.formVisits++;
    if (ctx.store.learntWhole(x)) n++;
    up.rise(ctx, x, 0);
  }
  return n;
}

/** Whether all that holds a node stands above it.  Every window of a deposit is
 *  linked to what holds it ({@link canonicalWindows}).  Any other node stands
 *  under another only where a fold happened to leave it there. */
function isLinked(ctx: MindContext, id: number): boolean {
  const [least, W] = canonicalWindows(ctx.space.maxGroup);
  const n = ctx.store.contentLen(id, W + 1);
  return least <= n && n <= W;
}

/** THE OTHER FORMS THAT WRITE a node that is no window, none where it is less
 *  than one: who holds so little no index says.  Whatever holds a longer one
 *  holds each of its windows, so the one fewest experiences hold proposes and
 *  the bytes decide.  Those that bear an edge, unless `!bearing`; to one past
 *  `most`, and where every window of it is common the oldest forms alone are
 *  read, as many as a hub may have. */
function formsWriting(
  ctx: MindContext,
  id: number,
  most: number,
  bearing = true,
): number[] {
  const form = read(ctx, id);
  // No window of it is held by fewer contexts than it has.
  const least = bearing
    ? cachedPrevCount(ctx, id, getStructCache(ctx)) +
      (ctx.store.hasNext(id) ? 1 : 0)
    : 0;
  const [window] = rarestWindows(ctx, form, Infinity, 1, { enough: least });
  if (window === undefined) return [];
  // What the form alone led to tells of no experience but its own.
  const own = (x: number): boolean =>
    bearing && !ctx.store.hasNext(x) &&
    ctx.store.prevFirst(x, 2).every((c) => c === id);
  const bears = (x: number): boolean =>
    !bearing || ctx.store.hasNext(x) || ctx.store.prevCount(x, 1) > 0;
  return holdersFrom(
    ctx,
    [window.id],
    (_bytes, x) => x !== id && bears(x) && !own(x) ? x : null,
    {
      maxBytes: Infinity,
      budget: { n: netAbove(ctx, [window.id]) },
      spans: [{ ...window, span: form }],
      limit: most + 1,
      visits: "holderVisits",
    },
  ).found;
}

/** THE WINDOW OF `bytes` THAT SINGLES THEM OUT: the one fewest experiences
 *  hold, the first of equals — or null where each reaches more than `most`.
 *  Every reader that climbs from one window of a span climbs from this one. */
export function rarestWindow(
  ctx: MindContext,
  bytes: Uint8Array,
  most: number,
  where?: WindowsRead,
): number | null {
  return rarestWindows(ctx, bytes, most, 1, where)[0]?.id ?? null;
}

/** Which windows a reader takes: inside `spans`, at the offsets `free` admits,
 *  and the first that no more than `enough` hold ends the search. */
interface WindowsRead {
  readonly spans?: ReadonlyArray<readonly [number, number]>;
  readonly free?: (offset: number) => boolean;
  readonly enough?: number;
}

/** A window, where it stands first, and how many contexts hold it. */
interface RareWindow {
  readonly id: number;
  readonly at: number;
  readonly held: number;
}

/** The `n` windows of `bytes` that single them out best, the best first
 *  ({@link rarestWindow}).
 */
export function rarestWindows(
  ctx: MindContext,
  bytes: Uint8Array,
  most: number,
  n: number,
  { spans = [[0, bytes.length]], free = () => true, enough = 0 }: WindowsRead =
    {},
): RareWindow[] {
  const W = ctx.space.maxGroup, cap = Math.min(most, hubBound(ctx)) + 1;
  const found: RareWindow[] = [], met = new Set<number>();
  for (const [s, e] of spans) {
    for (let o = s; o + W <= Math.min(e, bytes.length); o++) {
      const wid = windowAt(ctx, bytes, o);
      if (wid === null || met.has(wid) || !heldWithin(ctx, wid)) continue;
      met.add(wid);
      const held = Math.min(cap, contextsOf(ctx, wid));
      const full = found.length === n && held >= found[n - 1].held;
      if (held > most || full || !free(o)) continue;
      const i = found.findIndex((other) => other.held > held);
      found.splice(i < 0 ? found.length : i, 0, { id: wid, at: o, held });
      if (found.length > n) found.pop();
      if (n === 1 && held <= enough) return found;
    }
  }
  return found;
}

/** THE NODES BY WHICH THE FORMS THAT HOLD ALL OF `parts` ARE CLIMBED TO: the
 *  window of them all that singles out most, for whatever holds the parts holds
 *  it; where none is a window long, the node each is. */
export function seedsOf(
  ctx: MindContext,
  parts: readonly Uint8Array[],
): Seed[] {
  let end = 0;
  const spans = parts.map((p): [number, number] => [end, end += p.length]);
  const [window] = rarestWindows(
    ctx,
    concatBytes([...parts]),
    Infinity,
    1,
    { spans },
  );
  if (window !== undefined) {
    const i = spans.findIndex(([, to]) => window.at < to);
    return [{ id: window.id, span: parts[i], at: window.at - spans[i][0] }];
  }
  return parts.flatMap((span) => {
    const id = span.length < ctx.space.maxGroup ? flatId(ctx, span) : null;
    return id === null ? [] : [{ id, span, at: 0 }];
  });
}

/** {@link climbOf} with its contexts in the order they were learnt, for a reader
 *  that may stop before their end: the order they are met in is the cut's.  One
 *  that adds them all up has no use for it, and it is read from the disk. */
export function edgeAncestors(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo?: Map<number, AncestorReach>,
): AncestorReach {
  const reach = climbOf(ctx, id, contextCount, memo);
  return reach.roots.length <= 1
    ? reach
    : { ...reach, roots: [...oldest(ctx, reach.roots, Infinity)] };
}

/** The oldest of `ids`, `most` of them: what a reader takes that reads no more
 *  ({@link learntAt}). */
export function oldest(
  ctx: MindContext,
  ids: readonly number[],
  most: number,
): readonly number[] {
  if (ids.length <= 1) return ids.slice(0, most);
  return ids.map((id) => ({ id, at: learntAt(ctx, id) }))
    .sort((a, b) => a.at - b.at).slice(0, most).map(({ id }) => id);
}

/** Whether more than `readAllowance` forms hold a node: SCAFFOLDING, which tells
 *  none of them (commonality.md).  Floored, for on a store of a few facts √N
 *  alone would call their every window so. */
export function scaffolds(ctx: MindContext, id: number): boolean {
  return formsOf(ctx, id) === Infinity;
}

/** HOW MANY FORMS a walk above `ids` may read: all there are above one that tells
 *  them apart, and a few of those above one that everyone writes, for more of them
 *  would tell no more. */
export function netAbove(ctx: MindContext, ids: readonly number[]): number {
  const W = ctx.space.maxGroup, few = W * chainReach(W);
  const all = Math.max(few, readAllowance(ctx));
  return ids.reduce((n, id) => n + (scaffolds(ctx, id) ? few : all), 0);
}

/** THE RARITY of a reach: `ln(N/c)` for a climb that reached `c` of `N`
 *  contexts — inverse document frequency read over structure, the graded form
 *  of the {@link dominates} cut.  At or below 0 it discriminates nothing. */
export function idfOf(reach: AncestorReach, N: number): number {
  return Math.log(N / Math.max(1, reach.contextsReached));
}

/** Whether a continuation edge joins the two forms, in either direction —
 *  the EXACT half's veto on calling them synonyms.
 *
 *  Halos measure company, and the strongest company any two forms can keep is
 * standing next to each other: a question and its answer co-occur in every
 * episode that taught the pair, so their halos SHOULD be similar, and on a
 * conversational store they are, above any concept threshold. A gate reading halo cosine
 * alone therefore reads adjacency as synonymy and revoices an answer in the
 * words of the question it answers — "it hangs in madrid" spliced back into
 * "where is it kept now". The distributional layer cannot tell the two
 * relations apart, because to it they are the same observation; the exact half
 * can, for free, because it stored the edge. halo-sketch.md's division of
 * labour exactly: approximate proposes, exact decides.
 *
 *  Read LIMITed in both directions at the hub bound — a common continuation's
 *  fan-in is corpus-sized, and no single decision may scale with it. */
export function answers(
  ctx: MindContext,
  a: number,
  b: number,
): boolean {
  return ctx.store.hasNext(a) && leadsTo(ctx, a, b) ||
    ctx.store.hasNext(b) && leadsTo(ctx, b, a);
}

/** Whether `b` is among what `a` leads to, read to the hub bound. */
export function leadsTo(ctx: MindContext, a: number, b: number): boolean {
  return ctx.store.nextFirst(a, hubBound(ctx)).includes(b);
}

/** The continuations of a context a derivation looks up, the oldest
 *  `allowance` of them; reaching the allowance is metered, since any beyond it
 *  go unseen. */
export function capped(
  ctx: MindContext,
  t: number,
  allowance: number,
): number[] {
  const out = ctx.store.nextFirst(t, allowance);
  if (out.length >= allowance && ctx.meter) {
    ctx.meter.derivationReadsSaturated++;
  }
  return out;
}

/** A stored node as the kernel reads it, or null when it is empty or longer
 *  than `cap`.  Where the bytes of both sides are at hand nothing is asked of a
 *  vector: the kernel is exact, and cheaper than the fold it would take. */
export function contentAt(
  ctx: MindContext,
  id: number,
  cap = Number.MAX_SAFE_INTEGER - 1,
): Content | null {
  let c = ctx._contentCache.get(id);
  if (c === undefined) {
    const b = read(ctx, id, cap + 1);
    if (b.length === 0 || b.length > cap) return null;
    ctx._contentCache.set(id, c = contentOf(b));
  }
  return c.n > cap ? null : c;
}
