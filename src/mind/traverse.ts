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
import { boundFor } from "../geometry.js";
import { corpusN, hubBound, readAllowance } from "./scale.js";
import { read } from "./primitives.js";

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
  hasParents: Map<number, boolean>;
}

//
// Budgeted (caches.md): these three maps are cleared on every write, but a
// long read-only session over a large store converges on one entry per node
// per map with nothing to bound it.  Every entry is one number or boolean, so
// a count of entries is their byte budget: past it all three are dropped
// together and re-derived, costing cold structural probes and never a wrong
// answer.
const STRUCT_MEMO_MAX = 100_000;

const structCaches = new LifeMemo<StructCache>(
  () => ({ hasNext: new Map(), prevCount: new Map(), hasParents: new Map() }),
  (c) =>
    c.hasNext.size >= STRUCT_MEMO_MAX ||
    c.prevCount.size >= STRUCT_MEMO_MAX ||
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

/** A PIECE: a node some larger form holds — a chunk of it (parents) or a span
 *  inside it (containers).  What a deposit interned whole is held by none — a
 *  TOP, the form an instance, a fact or a pivot is read from.  Every reading
 *  of "is this a piece of something bigger" asks this one predicate. */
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

/** What one climb has met, the contexts it reached, the nodes it has still to
 *  visit and those that bear an edge: a climb ends before another begins, so all
 *  share them. */
const met = new IdSet(), reached = new IdSet();
const climbing: number[] = [], bearing: number[] = [];

/** Climb the structural DAG from a node to its edge-bearing ancestor contexts.
 *  Ascent stops at hub nodes ({@link readAllowance}) — their reach is
 *  non-discriminative.  It climbs from the start node, its structural parents and
 *  from the chunks it overlaps (its containment rows): how many places hold a
 *  window says nothing of how many experiences do, so only these are counted,
 *  and a window's reach is its NEIGHBOURHOOD's:
 *  a window beside a common chunk inherits that commonness, and the climb relies
 *  on it (saturation.md).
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
export function edgeAncestors(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo?: Map<number, AncestorReach>,
  most = Infinity,
): AncestorReach {
  const hit = memo?.get(id);
  if (hit !== undefined) return hit;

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

  const bound = boundFor(contextCount);
  // Structure is counted past what one deposit's own fold gives a node.
  const places = readAllowance(ctx);
  let rooted = 0;
  const seen = met.clear(), ctxSeen = reached.clear();
  seen.add(id);
  // The node first: taught whole, it is an experience too, whoever holds it.
  climbing[0] = id;
  let top = 1;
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
  //   • distinct contexts crossing √N decides it;
  //   • a node with more parents than one deposit's fold and √N allow
  //     (`readAllowance`) decides its own expansion (the classic hub guard;
  //     the walk aborts rather than continue, which no
  //     consumer can distinguish — saturated reaches are never voted).
  // Below every decision threshold the walk is EXACT — identical roots and
  // contexts to the unbounded climb — because prevInto(√N) IS the full prev
  // list and the capped parent read IS the full parent list whenever they do not
  // decide.  Work is bounded by √N contexts × the climb's local structure,
  // never by the corpus.

  // LATERAL-BRANCH ACCOUNT — the cumulative dual of the per-node hub guard.
  // Within one deposit the ascent is a CHAIN (each node's first parent);
  // every parent BEYOND a node's first is an entry into another containing
  // structure (hash-consing: a shared subtree's extra parents are other
  // deposits' chunks).  The per-node guard already declares a node with more
  // parents than that non-discriminative; a climb whose ACCUMULATED lateral
  // entries exceed as many has spread across just as many distinct containing
  // structures — the same commonness, distributed along the cone instead of
  // concentrated at one node — and is decided: saturated.  A deep chain in
  // ONE structure accrues no laterals, so legitimate deep scaffolding (a
  // fragment far down a long cumulative context) still climbs to its root
  // at any depth; what dies is the cross-structure drift that visited tens
  // of thousands of edge-free interiors (profiled on a 17.7M-node store:
  // ~20K distinct nodes per climb family, >95% unique — not memoisable)
  // while the context account never decided.
  let lateral = 0;

  // CLIMB READ-OUT (pure instrumentation, same contract as satStop): the
  // parallel `depths` stack mirrors every push/pop of `climbing`, so a node's
  // ascent distance is known at its pop.  Allocated only when a trace is
  // requested; the climb itself never reads any of these back.
  const depths: number[] | null = ctx.trace ? [] : null;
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
      const n = pc > 0 ? ctx.store.prevInto(x, bound, climbing, top) : 0;
      for (let i = 0; i < n; i++) ctxSeen.add(climbing[top + i]);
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
    // The parents are read where they will wait, and what was met is left out.
    const held = ctx.store.parentsInto(x, places + 1, climbing, top);
    if (held > places) {
      // decided: hub
      if (ctx.trace) {
        satStop = {
          reason: "parent-fan-out",
          node: x,
          observed: held,
          limit: places,
        };
      }
      return false;
    }
    const first = top;
    for (let i = 0; i < held; i++) {
      const p = climbing[first + i];
      if (seen.add(p)) {
        climbing[top++] = p;
        depths?.push(curDepth + 1);
      }
    }
    const fresh = top - first;
    if (fresh > 1) {
      lateral += fresh - 1;
      if (lateral > places) {
        // decided: cone-wide hub
        if (ctx.trace) {
          satStop = {
            reason: "lateral-cone-limit",
            node: x,
            observed: lateral,
            limit: places,
          };
        }
        return false;
      }
    }
    return true;
  };

  depths?.push(0);

  // The containment seed is STREAMED in pages from √N up: a distinctive window's
  // containers (which converge on one or two contexts, however many chunks
  // of one deposit repeat it) are walked IN FULL — exact — while a common
  // window's corpus-sized container list is abandoned at the first decision
  // above (each page adds containers whose climbs add contexts; √N distinct
  // contexts decide).
  let containerOff = 0;
  let containersExhausted = false;
  climb:
  while (!saturated) {
    if (top === 0) {
      if (containersExhausted) break;
      // A page starts past the rows before it, which the store reads again to
      // count distinct ones: pages that double read them once more in all.
      const size = Math.max(bound, containerOff);
      const page = ctx.store.containersSlice(id, containerOff, size);
      containerOff += page.length;
      if (page.length < size) containersExhausted = true;
      for (const c of page) {
        if (seen.add(c)) {
          climbing[top++] = c;
          depths?.push(1);
        }
      }
      if (top === 0) break;
    }
    while (top > 0) {
      let x = climbing[--top];
      if (depths) curDepth = depths.pop()!;
      // TRANSPARENT-CHAIN HOP: a node with no edges in or out and exactly one
      // parent contributes nothing here — no root, no context, no lateral
      // entry — so the climb goes up through a run of them to the first that is
      // not (Store.above), three probes a node spared.  The run still enters
      // `seen`, and counts as ascent, exactly as a node-at-a-time climb would
      // have it, so sibling entries into the same chain keep identical
      // fresh/lateral accounting; and if its end was already seen (another
      // chain merged into this one first), it is not visited twice.
      let fresh = true;
      for (
        let up = ctx.store.above(x);
        up !== undefined;
        up = ctx.store.above(x)
      ) {
        fresh = seen.add(x = up);
        curDepth++;
      }
      if (!fresh) continue;
      if (!visit(x)) {
        saturated = true;
        break climb;
      }
    }
  }

  if (over) return OVER;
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

/** Cached "does this node bear a continuation edge?" — the CHEAP half of
 *  {@link leadsSomewhere}, exported for hot paths that must PRE-FILTER a
 *  candidate before paying for a fold and cannot afford the halo tier.
 *
 *  `leadsSomewhere`'s second tier (`hasHalo`) is deliberately uncached — one
 *  indexed point probe per candidate, which is right where candidates are
 *  already few.  On recognition's off-boundary chain pass they are not few:
 *  using the full predicate there took haloProbes from 922 to 9,144 on a
 *  nine-query battery over the trained store.  The edge tier alone is memoised
 *  for the response, so it is ~free, and a node bearing an edge is exactly the
 *  "deposited whole, not an interned fragment" claim that pass needs.
 *
 *  Strictly NARROWER than `leadsSomewhere` — a halo-only node reads false — so
 *  it is sound as a pre-filter before a consumer that applies the full
 *  predicate, and never as a replacement for it. */
export function bearsEdge(ctx: MindContext, id: number): boolean {
  return cachedHasNext(ctx, id, getStructCache(ctx));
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
  const r = edgeAncestors(ctx, id, contextCount, memo);
  if (r.saturated || r.roots.length === 0) return Infinity;
  return Math.max(1, r.contextsReached);
}

const contextCounts = derivedTable<number, number>(() => COUNT_BYTES, true);

/** HOW MANY CONTEXTS a node's climb reaches, Infinity where it saturates: what
 *  a reader asks who weighs a window and reports no climb.  Infinity too past
 *  `most`, where that is all it asks. */
export function contextsOf(
  ctx: MindContext,
  id: number,
  most = Infinity,
): number {
  const memo = contextCounts(ctx);
  let n = memo?.get(id);
  if (n === undefined) {
    const r = edgeAncestors(ctx, id, corpusN(ctx), sharedReachMemo(ctx), most);
    if (r === OVER) return Infinity;
    n = r.saturated ? Infinity : r.contextsReached;
    memo?.set(id, n);
  }
  return n;
}

/** THE RARITY of a reach: `ln(N/c)` for a climb that reached `c` of `N`
 *  contexts — inverse document frequency read over structure, the graded form
 *  of the {@link dominates} cut.  At or below 0 it discriminates nothing. */
export function idfOf(reach: AncestorReach, N: number): number {
  return Math.log(N / Math.max(1, reach.contextsReached));
}

/** Whether `descendant` lies within `ancestor`'s subtree — a structural DAG
 *  relation read off the hash-consed `kids` lists, by a bounded explicit-stack
 *  descent.  Used by articulation to keep a voice from revoicing a fragment
 *  OF that voice.
 *
 *  A HOMONYM, NOT A RELATIVE: the law's `Continuation.contains` (derivation.ts) is
 *  a producer's claim that its step IS a continuation, a boolean on one step.  This
 *  is a structural relation between two nodes in the DAG.  The shared word is
 *  deliberate vocabulary — "containment" is what both name — and the two must not be
 *  read as one. */
export function contains(
  ctx: MindContext,
  ancestor: number,
  descendant: number,
): boolean {
  if (ancestor === descendant) return true;
  const seen = new Set<number>([ancestor]);
  const stack = [ancestor];
  while (stack.length > 0) {
    const rec = ctx.store.get(stack.pop()!);
    if (!rec?.kids) continue;
    for (const k of rec.kids) {
      if (k === descendant) return true;
      if (!seen.has(k)) {
        seen.add(k);
        stack.push(k);
      }
    }
  }
  return false;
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
