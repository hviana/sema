// traverse.ts — Traverse primitives + disambiguation.
//
//   Traverse — node → nodes   (edgeAncestors, contains,
//                               guidedNext, chooseNext, chooseAmong, hubCap)
//
// The PROJECTIONS built on these walks (follow, conceptHop, reverseContext,
// project) live in match.ts — the elementary match-and-project operation.

import { orderedRuns } from "./match.js";
import { type Content, contentOf, mutual } from "../kernel.js";
import { addInto, cosine, dot, normalize, Vec, zeros } from "../vec.js";
import { LifeMemo, MemoMap } from "../memo.js";
import {
  AGREEMENT,
  boundFor,
  chainReach,
  cohortFrame,
  conceptThreshold,
  dominates,
  instanceCap,
  phraseCap,
  significanceBar,
  twoQuanta,
} from "../geometry.js";
import type { AncestorReach, MindContext, SaturationStop } from "./types.js";
import { canonResolve, read, resolve } from "./primitives.js";
import { flatId, keyEnds, windowAt, windowIds } from "./canonical.js";
// Imported at the TOP, where every other import is.  They used to sit 800 lines
// down under a note claiming the position mattered ("before trace module is
// loaded") — it does not: an ES module's static imports are HOISTED, so the
// file's line order never decides load order.  The note described an intention
// the runtime does not honour; the imports move and the claim goes.
import { decodeText } from "./rationale.js";
import {
  bytesEqual,
  bytesKey,
  concatBytes,
  indexOf,
  latin1,
  oneSpanApart,
  sameBytes,
  sharedEnds,
} from "../bytes.js";
import { type WindowIndex, windowIndex, witness } from "./evidence.js";
import { holdersFrom } from "./junction.js";
import {
  maskSpans,
  spanBytes,
  unexplainedSpans,
  unionSpans,
  windowSpans,
} from "./derivation.js";
import type { RationaleItem } from "./rationale.js";

// ── Session structural memo ─────────────────────────────────────────────
//
// Between ingests the store is read-only, so structural reads are pure
// functions of the node id.  edgeAncestors climbs different start nodes that
// share ancestry (regions sharing a chunk, canonicalChunkId's prefix probes)
// — the reachMemo already caches whole-climb results, but a node visited as an
// INTERMEDIATE in one climb is re-read when it becomes a START in another.
// Caching per-node structural reads eliminates those duplicates.
//
// Each field is cached independently (lazy, separate maps) so that fetching
// hasNext never pulls prevCount or hasParents — those are only read when the
// caller genuinely needs them (hasParents is only called for the start node's
// containment check and voteRegions' canonical-id admission; never for
// intermediate nodes visited during a climb).

interface StructCache {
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

/** A step, or any small record of byte views, as a memo charges it. */
const RECORD_BYTES = 64;

// ── The shared ancestor-reach memo ──────────────────────────────────────
//
// `edgeAncestors` is a pure function of (node, N) over a read-only store —
// asking never writes — so its result is reusable for as long as the store
// is not written to.  There used to be TWO memos and they never met: the
// climb built a private one per call (computeAttention), while
// `Precomputed.reachMemo` — documented as "one response-scoped memo serves
// every mechanism that prices commonality" — was reached only by confluence.
// The climb is by far the biggest consumer.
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
 * THIS climb consulted, not the whole conversation's history. Consistent with
 * memoization.md: a traced response is a different machine — never benchmark
 * with a trace attached. */
export function sharedReachMemo(
  ctx: MindContext,
): Map<number, AncestorReach> {
  if (ctx.trace !== null || ctx.climbMemo === null) return new Map();
  return reachCaches.of(ctx._structMemoKey);
}

function getStructCache(ctx: MindContext): StructCache | null {
  return ctx.climbMemo === null ? null : structCaches.of(ctx._structMemoKey);
}

/** A derivation read off an instance, and the entities a fact holds, depend
 *  on the instance, the fact, the store and the reading (a slot or a
 *  description read under the response's canon) — never on the question — so
 *  they are kept for the session like the climb's reach, and dropped on a
 *  write, on another reading or, all together, at one byte budget.  So is the
 *  use of a stored span. */
interface DerivationCache {
  canon: MindContext["canon"];
  spent: { bytes: number };
  paths: MemoMap<string, Step[][]>;
  slots: MemoMap<string, { span: [number, number]; id: number } | null>;
  converges: MemoMap<string, Array<[Arrival, Arrival]>>;
  facts: MemoMap<string, Map<string, Step>>;
  described: MemoMap<string, Step[] | null>;
  entities: MemoMap<number, Array<{ span: [number, number]; id: number }>>;
  opened: MemoMap<string, Opened | null>;
  uses: MemoMap<string, Vec | null>;
}
const DERIVATION_MEMO_BYTES = 16_000_000;
const derivationCaches = new LifeMemo<DerivationCache>(
  undefined,
  (c) => c.spent.bytes >= DERIVATION_MEMO_BYTES,
);
function derivationCache(ctx: MindContext): DerivationCache | null {
  if (ctx.trace !== null || ctx.climbMemo === null) return null;
  const make = (): DerivationCache => {
    const spent = { bytes: 0 };
    const steps = (n: number) => RECORD_BYTES * (n + 1);
    return {
      canon: ctx.canon,
      spent,
      paths: new MemoMap(
        spent,
        (ws) => ws.reduce((a, w) => a + steps(w.length), RECORD_BYTES),
      ),
      entities: new MemoMap(spent, (xs) => steps(xs.length)),
      opened: new MemoMap(spent, (os) =>
        (os?.facts ?? []).reduce(
          (a, o) =>
            a + steps(o.held.length) + o.steps.reduce(
              (x, t) => x + RECORD_BYTES + t.prefix.length + t.suffix.length,
              0,
            ),
          RECORD_BYTES,
        )),
      described: new MemoMap(spent, (xs) => steps(xs?.length ?? 0)),
      facts: new MemoMap(spent, (m) => steps(m.size)),
      slots: new MemoMap(spent, () => RECORD_BYTES),
      uses: new MemoMap(spent, (v) => RECORD_BYTES + 4 * (v?.length ?? 0)),
      converges: new MemoMap(spent, (ps) =>
        ps.reduce(
          (a, [x, y]) => a + steps(x.steps.length) + steps(y.steps.length),
          RECORD_BYTES,
        )),
    };
  };
  const c = derivationCaches.of(ctx._structMemoKey, make);
  // A reading made under another canon is another reading.
  return c.canon === ctx.canon
    ? c
    : derivationCaches.put(ctx._structMemoKey, make());
}

/** Invalidate every session-lifetime structural read after a write: every
 *  session memo is keyed by the store-state identity, so a NEW identity drops
 *  them all at once — the reach, structural, derivation, junction-walk and
 *  window memos alike — with no memo left to forget. */
export function invalidateStructuralCaches(ctx: MindContext): void {
  ctx._structMemoKey = {};
}

/** Cached {@link Store.hasNext} — pure during one respond(). */
function cachedHasNext(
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
function cachedPrevCount(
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
function cachedHasParents(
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

/** Climb the structural DAG from a node to its edge-bearing ancestor contexts.
 *  Ascent stops at hub nodes (parents > √N) — their reach is non-discriminative.
 *  When the start node has no structural parents, climbs from the chunks it
 *  overlaps (its containment rows), so a window's reach is its NEIGHBOURHOOD's:
 *  a window beside a common chunk inherits that commonness, and the climb relies
 *  on it (saturation.md).
 *
 *  `both`: the seed climbs its parents AND the chunks it overlaps — for an
 *  enumerator, whose candidates are checked exactly afterwards (below).
 *
 *  `memo`, when given, caches whole climbs by start id for the duration of ONE
 *  query (the store is read-only while a query is in flight, so a climb is a
 *  pure function of the id).  The consensus pipeline climbs the SAME anchors
 *  repeatedly — regions sharing a chunk, and canonicalChunkId probing each
 *  chunk's prefixes — so without the memo every repeat re-pays the full
 *  fan-out reads. */
export function edgeAncestors(
  ctx: MindContext,
  id: number,
  contextCount: number,
  memo?: Map<number, AncestorReach>,
  both = false,
): AncestorReach {
  const hit = memo?.get(id);
  if (hit !== undefined) return hit;

  // A BYTE ATOM IS NEVER A VOTER — its containment is UNKNOWN, at every
  // corpus size.  A single-byte leaf (implicit negative id) has no structural
  // parents and no containment rows BY CONSTRUCTION (atoms are never linked
  // into the kid or contain tables), so no climb can observe which contexts
  // hold it.  The walk below would see only the atom's own direct edges and
  // report contextsReached ≈ 1, turning the most common content in the store
  // into the most discriminative voter (observed on a 325K-context store:
  // every recognised single-letter site voted full ln N for the one fact
  // whose continuation is that letter).  Unknown is neither rare nor common:
  // the climb abstains.  The atom's own edges stay fully traversable (exact
  // recall, chooseNext, project) — only its say as a consensus voter is
  // withheld.  It used to be withheld only past N > 4096 contexts, by a
  // uniform expectation N·W/256 that called a byte occurring nowhere "common"
  // and let the same byte vote on a smaller store; a byte's vote no longer
  // depends on how many unrelated experiences the store holds.  So a query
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
  const roots: number[] = [];
  const seen = new Set<number>([id]);
  const ctxSeen = new Set<number>();
  let saturated = false;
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
  //   • a node with more than √N parents decides its own expansion (the
  //     classic hub guard; the walk aborts rather than continue, which no
  //     consumer can distinguish — saturated reaches are never voted).
  // Below every decision threshold the walk is EXACT — identical roots and
  // contexts to the unbounded climb — because prevFirst(√N) IS the full prev
  // list and parentsFirst(√N+1) IS the full parent list whenever they do not
  // decide.  Work is bounded by √N contexts × the climb's local structure,
  // never by the corpus.

  const structCache = getStructCache(ctx);

  // LATERAL-BRANCH ACCOUNT — the cumulative dual of the per-node hub guard.
  // Within one deposit the ascent is a CHAIN (each node's first parent);
  // every parent BEYOND a node's first is an entry into another containing
  // structure (hash-consing: a shared subtree's extra parents are other
  // deposits' chunks).  The per-node guard already declares a node with more
  // than √N parents non-discriminative; a climb whose ACCUMULATED lateral
  // entries exceed √N has spread across just as many distinct containing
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
  // parallel `depths` stack mirrors every push/pop of `stack`, so a node's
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
    const hasNx = cachedHasNext(ctx, x, structCache);
    const pc = cachedPrevCount(ctx, x, structCache);
    if (hasNx || pc > 0) {
      roots.push(x);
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
      for (const p of ctx.store.prevFirst(x, bound)) ctxSeen.add(p);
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
    }
    const parents = ctx.store.parentsFirst(x, bound + 1);
    if (parents.length > bound) {
      // decided: hub
      if (ctx.trace) {
        satStop = {
          reason: "parent-fan-out",
          node: x,
          observed: parents.length,
          limit: bound,
        };
      }
      return false;
    }
    let fresh = 0;
    for (const p of parents) {
      if (!seen.has(p)) {
        seen.add(p);
        stack.push(p);
        depths?.push(curDepth + 1);
        fresh++;
      }
    }
    if (fresh > 1) {
      lateral += fresh - 1;
      if (lateral > bound) {
        // decided: cone-wide hub
        if (ctx.trace) {
          satStop = {
            reason: "lateral-cone-limit",
            node: x,
            observed: lateral,
            limit: bound,
          };
        }
        return false;
      }
    }
    return true;
  };

  const stack: number[] = [];
  const structural = cachedHasParents(ctx, id, structCache);
  const containment = both || !structural;
  if (structural) {
    stack.push(id);
    depths?.push(0);
  }

  // The containment seed is STREAMED in pages of √N: a distinctive window's
  // containers (which converge on one or two contexts, however many chunks
  // of one deposit repeat it) are walked IN FULL — exact — while a common
  // window's corpus-sized container list is abandoned at the first decision
  // above, after O(√N) pages at most (each page adds containers whose climbs
  // add contexts; √N distinct contexts decide).
  let containerOff = 0;
  let containersExhausted = !containment;
  climb:
  for (;;) {
    if (stack.length === 0) {
      if (containersExhausted) break;
      const page = ctx.store.containersSlice(id, containerOff, bound);
      containerOff += page.length;
      if (page.length < bound) containersExhausted = true;
      for (const c of page) {
        if (!seen.has(c)) {
          seen.add(c);
          stack.push(c);
          depths?.push(1);
        }
      }
      if (stack.length === 0) {
        if (containerOff === 0) {
          stack.push(id); // no containers at all
          depths?.push(0);
        } else break;
      }
    }
    while (stack.length > 0) {
      let x = stack.pop()!;
      if (depths) curDepth = depths.pop()!;
      // TRANSPARENT-CHAIN HOP: a node with no edges in or out and exactly one
      // parent contributes nothing here — no root, no context, no lateral
      // entry — so the run to its first non-transparent ancestor is skipped
      // in ONE store read (Store.chainRun) instead of three probes per node.
      // The interior nodes still enter `seen`, exactly as a node-at-a-time
      // ascent would have recorded them at push time, so sibling entries into
      // the same chain keep identical fresh/lateral accounting; and if the
      // terminal was already seen (another chain merged into this one first),
      // it is not visited twice — the same dedup the push-time seen-check
      // used to provide.
      const run = ctx.store.chainRun(x);
      if (run.length > 1) {
        const top = run[run.length - 1];
        const dup = seen.has(top);
        for (let i = 1; i < run.length; i++) seen.add(run[i]);
        if (dup) continue;
        x = top;
        // The chain's interior hops are part of the terminal's ascent
        // distance — count them exactly as a node-at-a-time ascent would.
        if (depths) curDepth += run.length - 1;
      }
      if (!visit(x)) {
        saturated = true;
        break climb;
      }
    }
  }

  const reach: AncestorReach = {
    roots,
    contextsReached: ctxSeen.size,
    saturated,
    ...(saturated && satStop ? { saturation: satStop } : {}),
    ...(depths ? { visited: visitedCount, maxDepth } : {}),
  };
  // AN ABSTENTION KEEPS ITS VERDICT ALONE.  A saturated climb gathered up to
  // √N roots on its way to deciding, and no reader of the memo reads them —
  // only that it saturated, and the contexts it had counted.  Kept, they made
  // each common form the dearest entry of the memo (ten kilobytes on the
  // trained store), so its budget held a few thousand of the forms every
  // question climbs again; without them it holds them all.  A traced climb
  // keeps what it reports.
  memo?.set(id, saturated && !ctx.trace ? { ...reach, roots: [] } : reach);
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
 * flat-branch ids are probed across prefix variants by canonicalChunkId).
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

/** THE RARITY of a reach: `ln(N/c)` for a climb that reached `c` of `N`
 *  contexts — inverse document frequency read over structure, the graded form
 *  of the {@link dominates} cut.  At or below 0 it discriminates nothing. */
export function idfOf(reach: AncestorReach, N: number): number {
  return Math.log(N / Math.max(1, reach.contextsReached));
}

/** The corpus scale N — the count of DISTINCT learnt contexts, floored at 2
 *  so its derived readings (ln N in the consensus floor, √N in the hub bound)
 *  stay meaningful on a near-empty store.  The one definition every consumer
 *  of "how big is this corpus?" reads. */
export function corpusN(ctx: MindContext): number {
  return Math.max(2, ctx.store.edgeSourceCount());
}

/** The hub bound √N itself (≥ 2 always, since N is floored at 2) — for
 *  consumers that pass it to the store's LIMITed reads instead of capping a
 *  materialised list.  {@link hubCap} is the list-side reading of the same
 *  convention. */
export function hubBound(ctx: MindContext): number {
  return boundFor(corpusN(ctx));
}

/** THE HUB BOUND FLOORED AT ONE DEPOSIT'S FOLD: `max(√N, W²)`.  Inside one
 *  deposit's fold a window is already held by up to `chainReach(W) = W²`
 *  chunks and branches, so on a store of a few facts √N alone would call every
 *  window scaffolding and could not read even one fact's questions.  It is the
 *  window-hub bar ({@link hubWindows}) and the read allowance of every decision
 *  made over a question's instances. */
export function readAllowance(ctx: MindContext): number {
  return Math.max(hubBound(ctx), chainReach(ctx.space.maxGroup));
}

/** The establishing contexts ONE derivation search may read — every entity
 *  it stands on, together: the same √N, floored at one naming's own floor
 *  (`chainReach(W)` contexts) for each of the `chainReach(W)` entities the
 *  smallest store lets a search stand on. */
function searchReads(ctx: MindContext): number {
  return Math.max(hubBound(ctx), chainReach(ctx.space.maxGroup) ** 2);
}

/** Cap a candidate list at the hub bound √N (insertion order) — the ONE
 * fan-out convention every walk and disambiguation uses (see bounded-reads.md).
 * A node connected to more than √N others is a hub whose individual connections
 * carry ~no discriminative information; materialising or scoring them all would
 * make single decisions scale with the corpus. */
export function hubCap<T>(
  ctx: MindContext,
  ids: readonly T[],
): readonly T[] {
  const bound = hubBound(ctx);
  return ids.length > bound ? ids.slice(0, bound) : ids;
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
 * conversational store they are (measured on the CONV fixture: consecutive
 * turns at 0.809 against a 0.516 concept threshold). A gate reading halo cosine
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
  const bound = hubBound(ctx);
  if (ctx.store.hasNext(a) && ctx.store.nextFirst(a, bound).includes(b)) {
    return true;
  }
  return ctx.store.hasNext(b) && ctx.store.nextFirst(b, bound).includes(a);
}

// ── Edge disambiguation ──────────────────────────────────────

/** The best-scoring item by cosine against `query`, among items scoring at
 *  or above `threshold` — the shared arg-max every Pattern-A "which of these
 *  resonates best" decision reduces to.  `strict` picks the tie-break a
 *  caller needs: `true` keeps the first-seen leader on a tie (`>`), the
 *  default lets a later equal score take it (`>=`). */
export function argmaxBy<T>(
  items: Iterable<T>,
  scoreOf: (item: T) => number,
  threshold: number,
  strict: boolean = false,
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const item of items) {
    const score = scoreOf(item);
    const bar = best?.score ?? threshold;
    if (strict ? score > bar : score >= bar) best = { item, score };
  }
  return best;
}

/** The guided-or-first continuation of a node, as answer-shaped bytes source:
 *  chooseNext under the response guide, falling back to the FIRST-inserted
 *  edge — the one no-guide convention chooseNext, project() and the search's
 *  formRules all share.  undefined when the node has no continuation. */
export function guidedFirst(
  ctx: MindContext,
  id: number,
): number | undefined {
  const pick = guidedNext(ctx, id);
  if (pick !== undefined) return pick;
  // No guide in flight (or nothing chosen): the first-inserted edge, read
  // with LIMIT 1 — never the full fan-out.
  const nx = ctx.store.nextFirst(id, 1);
  return nx.length > 0 ? nx[0] : undefined;
}

export function guidedNext(
  ctx: MindContext,
  node: number,
): number | undefined {
  if (ctx._edgeGuide === null) return undefined;
  // The pick memo is BYPASSED while a rationale trace is attached (every
  // mechanism must emit its own steps; a memo hit would swallow the repeat's
  // `disambiguate` step).
  // Consistency does not need the memo: chooseNext is a pure function of the
  // (read-only) store, the guide and the consensus climb's points once they
  // exist (the memo is cleared when they arrive), so recomputation yields the
  // same pick.
  if (!ctx.trace) {
    const memo = ctx._edgeChoice.get(node);
    if (memo !== undefined) return memo === -1 ? undefined : memo;
  }
  const pick = chooseNext(ctx, node, ctx._edgeGuide);
  if (!ctx.trace) ctx._edgeChoice.set(node, pick ?? -1);
  return pick;
}

/** Disambiguate among a node's learnt continuations: first by the question's
 *  own witness of an establishing context (the exact tier, see
 *  {@link askedContinuations}), then by distributional support.  NOTE the
 *  `guide` contract: its VALUE is deliberately unused —
 *  only its PRESENCE gates disambiguation (a null guide means no query is in
 *  flight, so structural walkers keep plain first-edge behaviour).  What a
 *  short answer shares with the question is accident, not relatedness, so the
 *  evidence consulted is structural: each candidate's reverse-edge support
 *  count (see below).  Contrast {@link chooseAmong}, the REVERSE-direction
 *  disambiguator, whose candidates are whole learnt contexts, questions of the
 *  same kind, and which therefore scores by what each and the guide explain of
 *  one another.  The two directions consult different
 *  halves of the evidence on purpose. */
export function chooseNext(
  ctx: MindContext,
  id: number,
  guide?: Content | null,
): number | undefined {
  // CAPPED read: only the first √N continuations are ever candidates (the
  // documented hub trade), so only they are read — a hub context's full
  // fan-out is corpus-sized and must never be materialised.  hubBound ≥ 2,
  // so the single-continuation fast path below stays exact.
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  if (nx.length === 0) return undefined;
  if (nx.length === 1 || !guide) return nx[0];

  // THE EXACT TIER — the continuation the QUESTION names.  Every other
  // disambiguation below reads popularity, and is right to refuse likeness (see
  // the doc above); but the corpus also wrote down, for each continuation,
  // WHICH QUESTIONS IT ANSWERS — its establishing contexts — and what
  // a question names is no likeness.  When one of them is witnessed by the asker's bytes plus the
  // node's own, that continuation is the one being asked for.  Measured on the
  // 31.7M-node store: `Who is the father of Frederick II?` answered the
  // citizenship fact (the most-poured of eight) while `Frederick II father` —
  // one of the father fact's own establishing contexts — lay wholly inside the
  // question.  Exact, so it ranks first (exact-vs-approximate.md); when nothing
  // is witnessed the ladder below decides exactly as before.
  const asked = ctx._edgeAsked;
  const named = asked === null ? null : askedContinuations(ctx, id, nx, asked);
  if (named !== null && named.length === 1) return named[0];

  // Cap candidates at √N — the same bound the original chooseAmong used.
  // A hub context can accumulate thousands of continuations; the best-fit
  // one is among the first √N by insertion order (edges are never deleted,
  // so the oldest are the most established).  A strongly-supported edge
  // inserted beyond the cap is invisible here — the deliberate trade
  // against paying O(fan-out) count reads on every disambiguation.  Several
  // continuations named EQUALLY by the question are told apart by the same
  // ladder, over them alone.
  const capped = named ?? nx; // already the hub-capped prefix, by the read above

  // Distributional-evidence disambiguation, consulting BOTH read-outs of the
  // evidence the training poured:
  //   1. prevCount — how many DISTINCT contexts predict this candidate (one
  //      indexed COUNT; never a materialisation — a common continuation's
  //      reverse fan-in is corpus-sized).  Diversity of independent evidence
  //      is the primary signal: three different formulations agreeing beat
  //      one formulation repeated.
  //   2. haloMass — how many episode signatures were poured into the
  //      candidate's halo (repetition counts).  The tie-break among equally
  //      diverse candidates: a fact reinforced across many episodes is more
  //      corroborated than one seen once, and this is the DIRECT measure of
  //      that — consulting only the structural count would leave poured
  //      evidence on the table.
  // When both are equal, first-inserted wins (backward compatible).
  let best = capped[0];
  // Past the hub bound the first tells no more than the second.
  const supportOf = (id: number) =>
    cachedPrevCount(ctx, id, getStructCache(ctx));
  let bestSupport = supportOf(best);
  let bestMass = ctx.store.haloMass(best);
  for (let i = 1; i < capped.length; i++) {
    const support = supportOf(capped[i]);
    if (support < bestSupport) continue;
    const mass = ctx.store.haloMass(capped[i]);
    if (support > bestSupport || mass > bestMass) {
      best = capped[i];
      bestSupport = support;
      bestMass = mass;
    }
  }

  // NO consensusFloor gate here (tried and reverted — see
  // test/40-choosenext-scale-guard.test.mjs): that floor is calibrated for
  // POOLED, IDF-weighted CLIMB VOTES (commitVotes), where
  // each corroborating region contributes at most ln N and the floor grows with
  // N exactly as that per-region ceiling does (thresholds.md). `bestSupport`
  // here is a different kind of quantity — a raw prevCount of how many training
  // contexts predicted ONE destination, bounded by how often that specific fact
  // was retold, never by corpus size N. Gating an N-invariant count against an
  // N-growing threshold guarantees failure once N is large enough, discarding
  // genuinely, structurally dominant edges (observed: a fact corroborated
  // 2-to-1-1-1 refused at N≈325K, falling back to a noisy concept-hop). The
  // loop above already IS the "genuinely competing" test: a tie leaves
  // first-inserted as the pick (test/30's own pinned behaviour); a strict
  // winner is real evidence regardless of corpus scale. Matches `chooseNext`'s
  // own pseudocode, which has no such floor.

  // Trace is built lazily — the filter + map below only execute when a
  // trace listener is attached, so the common (no-trace) path pays only
  // for the prevCount calls in the loop above, never for extra rItemShort
  // byte-reads.
  if (ctx.trace) {
    // A BOUNDED SAMPLE, AND THE COUNT.  The step used to carry EVERY candidate
    // it weighed — measured on the trained store, 1559 out-items in one step
    // (hubBound's own size) and 1082 in another (the hub's degree).  The
    // rationale's job is to explain the CHOICE, and the count is what says how
    // wide the field was; the declared candidate budget (`recallQueryK`) is what
    // bounds the sample, so no number is invented here.
    const others = capped
      .filter((c) => c !== best)
      .slice(0, ctx.cfg.rationaleSampleK);
    ctx.trace.step(
      "disambiguate",
      [rItemShort(ctx, best, "halo-evidence", bestSupport)],
      others.map((c) => rItemShort(ctx, c, "candidate", supportOf(c))),
      `${capped.length} continuations — distributional evidence selects ` +
        `the most corroborated (distinct contexts ${bestSupport}, ` +
        `poured mass ${bestMass})`,
    );
  }

  return best;
}

/** THE NEXT LINK OF A CHAIN — what a continuation leads to in turn, where that
 *  is DECIDED: its only continuation, or the one the question names
 *  ({@link askedContinuations}).  The first hop out of what the question holds
 *  is the question's own answer, and the corpus's support may choose it
 *  ({@link chooseNext}); a hop past it is a step nobody asked, and the most
 *  retold of several is some other question's answer — a greeting's reply to
 *  the reply, a translation's translation.  undefined ends the chain there:
 *  the node is what the chain reached. */
export function chainNext(ctx: MindContext, id: number): number | undefined {
  const nx = ctx.store.nextFirst(id, 2);
  if (nx.length < 2 || ctx._edgeGuide === null) return nx[0];
  const asked = ctx._edgeAsked;
  const named = asked === null ? null : namedContinuations(ctx, id, asked);
  if (named !== null && named.length === 1) return named[0];
  if (ctx.meter) ctx.meter.chainsUndecided++;
  return undefined;
}

/** The response canonicalizer's reading of `bytes` when it keeps every offset
 *  — so a window found in the canonical bytes sits at the same place in the
 *  asker's.  Text canon is offset-preserving on ASCII without interior
 *  whitespace runs; where a stretch is not, that stretch is read raw and only a
 *  variant window of its own does not match: the bytes are halved until what
 *  moves the offsets stands alone, and the reading is kept only where it is the
 *  same content (one canonical form). */
export function offsetCanon(ctx: MindContext, bytes: Uint8Array): Uint8Array {
  const { canon } = ctx;
  if (canon === null) return bytes;
  const whole = canon(bytes);
  if (whole.length === bytes.length) return whole;
  const out = bytes.slice();
  const read = (s: number, e: number): void => {
    const c = canon(bytes.subarray(s, e));
    if (c.length === e - s) out.set(c, s);
    else if (e - s > 1) {
      const mid = (s + e) >> 1;
      read(s, mid);
      read(mid, e);
    }
  };
  const mid = bytes.length >> 1;
  read(0, mid);
  read(mid, bytes.length);
  return bytesEqual(canon(out), whole) ? out : bytes;
}

/** A FRAGMENT ANSWERS OTHER QUESTIONS.  A recognised form that sits inside
 *  other forms (it has structural parents or containers) holds continuations
 *  because the forms it is a piece of were asked — suffix inheritance gives
 *  `f death` the answer of every `… place of death` question, and `director`
 *  the answer of every `… director` one.  Choosing one of several such
 *  continuations by popularity voices some other question's answer.  A
 *  fragment with several continuations leads somewhere FOR THIS QUESTION only
 *  when the question names one (the exact tier below).  So does a fragment
 *  with ONE continuation that no deposit learnt whole (`learntWhole`): every
 *  continuation it holds is inherited, and which one depends on deposit order
 *  (`ther` carried only the last `… mother` fact it was found reused in).  A
 *  form learnt whole (`Tell me about X`'s `X`, a defined term) keeps its one
 *  continuation.  A form that is
 *  (nearly) the whole question is not a piece of it: the question says
 *  nothing beyond it, so its continuations answer THIS question.  Read by
 *  the cover's sites and CAST's substitution subject and redirection. */
export function answersOtherQuestions(
  ctx: MindContext,
  id: number,
  queryLen: number,
  siteLen: number,
): boolean {
  const asked = ctx._edgeAsked;
  if (asked === null || queryLen - siteLen < ctx.space.maxGroup) return false;
  const nx = ctx.store.nextFirst(id, 2);
  if (nx.length === 0) return false;
  const absent = asksAbsentRelation(ctx, id);
  if (!heldWithin(ctx, id) && !subjectOfSeveral(ctx, id) && !absent) {
    return false;
  }
  if (
    nx.length < 2 && ctx.store.learntWhole(id) && !absent &&
    !scaffoldingForm(ctx, id, siteLen)
  ) {
    return false;
  }
  return namedContinuations(ctx, id, asked) === null;
}

/** THE QUESTION ASKS A RELATION THE FORM DOES NOT HOLD.  A relation is a form
 *  the corpus writes at the end of other subjects' questions: ` director`
 *  ends `The Paw director`, and leads to that film's director.  When the
 *  question spells one beside the form, and no context establishing a fact
 *  of the form writes it, every fact the form holds answers another question:
 *  `Who is the director of Burt Reynolds?` voiced his citizenship.  A form
 *  learnt whole keeps its one continuation only for a question that asks no
 *  relation it lacks.  Read only where the form ends the question, from the
 *  question's recognised sites; at most `chainReach(W)` predecessors per fact
 *  and per relation. */
export function asksAbsentRelation(ctx: MindContext, id: number): boolean {
  const sites = ctx._edgeAsked?.sites;
  if (sites === undefined) return false;
  const W = ctx.space.maxGroup;
  const allowance = chainReach(W);
  const form = read(ctx, id);
  const raw = ctx._edgeAsked!.raw;
  const at = indexOf(raw, form, 0);
  if (at < 0) return false;
  // The form must END the question, up to sub-window glue (`?`, `'s`): a
  // question that goes on past it asks of what the form leads to — `the place
  // of death of Juan Carlos Gumucio's wife` — a chain the walk names hop by
  // hop, its relation held by the hop that ends it.
  if (raw.length - (at + form.length) >= W) return false;
  const cap = phraseCap(raw.length, W);
  const establishing = (fact: number): Uint8Array[] =>
    ctx.store.prevFirst(fact, allowance)
      .filter((p) => p !== id)
      .map((p) => read(ctx, p, cap));
  // The form's own facts, by the contexts that establish them.
  const own = ctx.store.nextFirst(id, allowance).flatMap(establishing);
  return sites.some((s) => {
    if (s.payload < 0 || s.end - s.start < W) return false;
    if (s.start < at + form.length && at < s.end) return false; // the form
    // Some other SUBJECT's question is that subject, learnt whole, and then
    // the relation: `The Paw` + ` director`.  The relation is read as the
    // question writes it: the stored question's tail that the question
    // spells up to the site's end (a site may be a piece of it, `ctor`).  The
    // glue between subject and relation — up to W − 1 bytes, below the fold's
    // identity scale — belongs to neither.  A form that only ends other
    // questions (` from?`, a dialogue's `… are you from?`) is no relation.
    const asked = raw.subarray(0, s.end);
    const fact = ctx.store.nextFirst(s.payload, 1)[0];
    if (fact === undefined) return false;
    for (const p of establishing(fact)) {
      let k = 0;
      while (
        k < p.length && k < asked.length &&
        p[p.length - 1 - k] === asked[asked.length - 1 - k]
      ) k++;
      if (k < s.end - s.start || k >= p.length) continue;
      const head = p.length - k;
      let subject = false;
      for (let glue = 0; glue < W && glue < head && !subject; glue++) {
        const id = resolve(ctx, p.subarray(0, head - glue));
        subject = id !== null && ctx.store.learntWhole(id);
      }
      if (!subject) continue;
      // …and none of the form's own facts is established writing it.
      const relation = p.subarray(head);
      return !own.some((q) => indexOf(q, relation, 0) >= 0);
    }
    return false;
  });
}

/** AN ANSWER TO ANOTHER QUESTION, VOICED BY ANOTHER ROAD: `answer` is a
 *  continuation of one of the question's sites that answers other questions
 *  ({@link answersOtherQuestions}).  The cover refuses such a site; a
 *  mechanism that reaches the same fact through an anchor or a precedent
 *  voices the same unasked pick — `What nationality was Nicolás Echevarría?`
 *  elected `Nicolás Echevarría date of birth`, and a precedent carried Brian
 *  Gibson's death date for `When was Brian Gibson (director) born?`.
 *
 *  UNLESS THE QUESTION NAMES THE ROAD.  The contexts the mechanism read the
 *  answer from (`establishing`) are what establish it; when they share a
 *  discriminating window with the question beyond the site, the question asks
 *  more than its subject and names them: `LANTERNA SUPERIOR DT …` shares
 *  ` SUPERIOR D` with `LANTERNA SUPERIOR DA CABINE …`, where `LANTERNA` alone
 *  leads to the same class among others.  At most one hub-bounded
 *  continuation read per such site. */
export function answersUnasked(
  ctx: MindContext,
  query: Uint8Array,
  sites: ReadonlyArray<{ start: number; end: number; payload: number }>,
  answer: Uint8Array,
  establishing: ReadonlyArray<Uint8Array> = [],
): boolean {
  const id = resolve(ctx, answer);
  if (id === null) return false;
  const W = ctx.space.maxGroup;
  const asked = [windowIndex(query, W)];
  const shared = unionSpans(
    establishing.flatMap((b) => witness(b, asked, W).spans),
  );
  const frame = shared.length > 0 ? scaffoldSpans(ctx, query) : [];
  const named = (s: number, e: number): boolean =>
    spanBytes(
      unexplainedSpans(query.length, [
        ...frame,
        [s, e],
        ...unexplainedSpans(query.length, shared),
      ]),
    ) >= W;
  return sites.some((st) =>
    st.payload >= 0 && !named(st.start, st.end) &&
    answersOtherQuestions(ctx, st.payload, query.length, st.end - st.start) &&
    ctx.store.nextFirst(st.payload, hubBound(ctx)).includes(id)
  );
}

/** Whether `id` is a SUBJECT OF SEVERAL QUESTIONS: a whole form, no piece of
 *  others, each of whose (first two) continuations is also established by a
 *  context that writes it and more ({@link eachMoreSpecific}).  Which of them
 *  the question names may be read only off the climb's points (a use names
 *  the whole question's own thing), so a reader that refuses such a subject
 *  before the points are shown reads them again after (`readsPoints`). */
export function subjectOfSeveral(ctx: MindContext, id: number): boolean {
  return id >= 0 && !heldWithin(ctx, id) &&
    eachMoreSpecific(ctx, id, ctx.store.nextFirst(id, 2));
}

/** A WHOLE FORM ANSWERS OTHER QUESTIONS TOO when it is the subject of several
 *  of them: each of its (first two) continuations is also established by a
 *  context that writes the form and more — `Ronald Neame` leads to his death
 *  date and his birth date, established by `Ronald Neame date of death` and
 *  `… date of birth`.  Asked with more than the form, the continuation chosen
 *  by popularity is the answer to whichever of those questions is retold
 *  most: `When was Ronald Neame born?` voiced the death date (four contexts
 *  against two, the extra two being suffixes of `date of death`).  A form with
 *  one continuation, or whose continuations it alone establishes, still
 *  answers the question it is in.  Reads at most `chainReach(W)` predecessors
 *  per continuation, and each only as far as the form. */
function eachMoreSpecific(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
): boolean {
  if (nx.length < 2) return false;
  const form = read(ctx, id);
  const W = ctx.space.maxGroup;
  const reach = form.length + phraseCap(form.length, W);
  return nx.every((c) =>
    ctx.store.prevFirst(c, chainReach(W)).some((p) =>
      p !== id &&
      ctx.store.contentLen(p, form.length + 1) > form.length &&
      indexOf(read(ctx, p, reach), form, 0) >= 0
    )
  );
}

/** A form every window of which is scaffolding (`hubWindows`): held in more
 *  places than the hub bound, so the question holding it names nothing by
 *  it — the song `What` inside `What country is Jerry Bock a citizen of?`.
 *  Learnt whole, its one continuation still answers another question. */
function scaffoldingForm(
  ctx: MindContext,
  id: number,
  len: number,
): boolean {
  const hub = hubWindows(ctx, read(ctx, id, len));
  return hub.length > 0 && hub.every((h) => h === 1);
}

/** The continuations of `id` that `asked` NAMES (see {@link
 *  askedContinuations}) — for a caller holding material other than the whole
 *  question: the multi-hop walk asks with what of the question no product has
 *  restated yet.  null when none is named. */
export function namedContinuations(
  ctx: MindContext,
  id: number,
  asked: { bytes: Uint8Array; index: WindowIndex },
): number[] | null {
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  return nx.length === 0 ? null : askedContinuations(ctx, id, nx, asked);
}

/** The continuations of `id` (among `nx`) that the question NAMES: one of
 *  their establishing contexts — a predecessor other than `id` itself — is
 *  wholly witnessed by the question plus `id`'s own bytes (evidence.ts), with
 *  the question supplying at least one window the node does not.  Ranked by
 *  how much of the question witnesses it; null when none is named.
 *
 *  THE NODE'S OWN BYTES ARE MATERIAL because a derivation stands on them.  On
 *  the second hop of `Where was the place of death of the director of film
 *  Beat Girl?` the node is `Edmond T. Gréville` — reached, never written — and
 *  its fact's establishing context `Edmond T. Gréville place of death` is held
 *  by neither the question nor the node, only by both.  Measured over 5,236
 *  held-out 2Wiki questions: such a context is wholly witnessed by the
 *  question alone 69 times, by the question and the first hop 2,153 times.
 *
 *  BOUNDED: predecessor reads share one √N budget across the candidates (see
 *  the loop below), asked cheapest first; past it the tier abstains for the
 *  rest, metered, and the ladder decides as before.
 *  Each form is read at most to the material's length — a form longer than
 *  everything at hand cannot be wholly witnessed without repeating it. */
function askedContinuations(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): number[] | null {
  return askedEntry(ctx, id, nx, asked).named;
}

/** The question spans that NAMED `pick` among `id`'s continuations — the
 *  evidence a projection through that pick stands on, so a mechanism can
 *  account for what the question said about it (mechanism-market.md:
 *  evidence travels).  Empty when the question names no continuation of `id`
 *  or names others. */
export function askedEvidence(
  ctx: MindContext,
  id: number,
  pick: number,
): Array<[number, number]> {
  const asked = ctx._edgeAsked;
  if (asked === null) return [];
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  const entry = askedEntry(ctx, id, nx, asked);
  // A pick named by its use is a proposal: the run that ranked it is the
  // question's evidence for it only when the corpus licenses the use.
  if (entry.byUse && !entry.licensed) return [];
  return entry.named?.includes(pick) ? entry.spans.get(pick) ?? [] : [];
}

interface AskedEntry {
  named: number[] | null;
  /** Per named continuation, the question spans that witnessed it. */
  spans: Map<number, Array<[number, number]>>;
  /** Named by a USE (halo company, `byUse`) rather than by the question's
   *  bytes: an approximate reading, which may PROPOSE the pick but whose spans
   *  are evidence only when the corpus licenses the use (`licensed`). */
  byUse?: true;
  /** The use is licensed as an equivalence (`substitutionGrade`). */
  licensed?: true;
}

function askedEntry(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): AskedEntry {
  const memo = askedMemo.of(asked);
  // A pick made before the climb has run is provisional: a co-instance read
  // from its points may still name one, or outrank what witnessing named.  It
  // serves until the points arrive, and is then made once more.
  const climbed = ctx._edgeAsked?.points !== undefined;
  const hit = memo.get(id);
  if (hit !== undefined && !ctx.trace && (hit.climbed || !climbed)) {
    return hit.entry;
  }
  const entry = askedContinuationsImpl(ctx, id, nx, asked);
  memo.set(id, { entry, climbed });
  return entry;
}

/** One pick per node per question — every mechanism of a response asks the
 *  same node about the same question (the guided-pick memo's own reason). */
const askedMemo = new LifeMemo<
  Map<number, { entry: AskedEntry; climbed: boolean }>
>(() => new Map());

function askedContinuationsImpl(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): AskedEntry {
  const W = ctx.space.maxGroup;
  const allowance = readAllowance(ctx);
  const formCap = asked.bytes.length + offsetCanon(
    ctx,
    read(ctx, id, phraseCap(asked.bytes.length, W)),
  ).length;
  const seen = witnessedEntry(ctx, id, nx, asked);
  // ONE MEASURE FOR BOTH READINGS.  A continuation is named by the question
  // material that evidences it: witnessing, by the question bytes an
  // establishing context holds; another instance, by the question's frame it
  // shares.  `In which country was the paternal grandmother of Z born?`
  // witnesses `Z mother` with the `mother` inside `grandmother` (10 bytes),
  // while three instances of the whole frame (40 bytes) spell `· father` there:
  // the reading that explains more of the question names the step.
  if (seen === null) return none();
  if (seen.entry.named !== null) {
    // A frame a material holds the whole question holds too, so the whole
    // question's frames (read once per question) bound what another instance
    // could evidence here: when none spans more of the question than the
    // witnessing did, the reading cannot outrank it and is not made.
    const whole = ctx._edgeAsked;
    const most = whole === null ? 0 : Math.max(
      0,
      ...relationFrames(ctx, whole, allowance).map((fr) => spanBytes(fr.spans)),
    );
    if (most <= seen.bytes) return seen.entry;
  }
  const other = byCoInstance(ctx, id, nx, asked, formCap, allowance);
  if (seen.entry.named === null && other.named === null) {
    return byUse(ctx, id, nx, asked, allowance);
  }
  if (seen.entry.named === null) return other;
  // The reading that explains more of the question names the step, whether
  // it names another continuation or fewer of the same: a derivation that
  // says what its entity must be withholds the siblings witnessing cannot
  // tell apart.
  if (
    other.named !== null &&
    (other.named.length !== seen.entry.named.length ||
      other.named.some((n) => !seen.entry.named!.includes(n)))
  ) {
    const framed = Math.max(
      ...other.named.map((n) => spanBytes(other.spans.get(n) ?? [])),
    );
    if (framed > seen.bytes) return other;
  }
  return seen.entry;
}
const none = (): AskedEntry => ({ named: null, spans: new Map() });

/** THE USE OF A SPAN: what the learnt CONTEXTS holding its windows led to —
 *  their halos, poured at the seat of what a context leads to, bundled.
 *  Continuations' halos keep the other seat and are left out, so the two
 *  seats do not blur.  At most W windows, evenly spaced (`spanHalo`'s
 *  reading), each read by its `chainReach(W)` oldest contexts
 *  (`oldestContexts`), common or rare: a sample constant in the corpus.  Null
 *  where nothing keeps company.  A stored span's use is kept for the session
 *  (`DerivationCache`), a question's for the question. */
const questionUses = new LifeMemo<Map<string, Vec | null>>(() => new Map());
function useOf(
  ctx: MindContext,
  bytes: Uint8Array,
  from: number,
  to: number,
  owner: { context: number } | { question: object },
): Vec | null {
  const memo = "context" in owner
    ? derivationCache(ctx)?.uses
    : questionUses.of(owner.question);
  const key = "context" in owner
    ? `${owner.context}:${from}:${to}`
    : `${from}:${to}`;
  const hit = memo?.get(key);
  if (hit !== undefined) return hit;
  const use = spanHalo(ctx, bytes, from, to);
  memo?.set(key, use);
  return use;
}

/** The windows a span is READ by: at most W of them, evenly spaced from its
 *  first to its last — the span's own sample, shared by every reader that
 *  asks what a span is in the corpus (its company, its holders). */
function sampledWindows(from: number, to: number, W: number): number[] {
  const windows = to - from - W + 1;
  if (windows <= 0) return [];
  const samples = Math.min(W, windows);
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    out.push(
      from +
        (samples === 1 ? 0 : Math.floor((i * (windows - 1)) / (samples - 1))),
    );
  }
  return out;
}

/** THE COMPANY OF A SPAN — the one reading of what a span of bytes is USED
 *  for: the halos of the learnt contexts holding its windows that lead on,
 *  bundled.  At most W windows, evenly spaced, each read by its
 *  `chainReach(W)` oldest contexts (`oldestContexts`), common or rare — a
 *  sample constant in the corpus, so a common window is read, not abstained
 *  on.  Components are normalized before bundling, so one context's mass is
 *  not a weight on the span.  Null where nothing keeps company.  It is the
 *  query-time counterpart of the write-side halo pours: the use of a run a step
 *  is named by (`useOf`), a swap's licence (`licensed`) and the analog
 *  tests read this one object (a second reading — each window's own halo
 *  with the roots of its voter climb — answered the same on the suite and on
 *  900 fresh queries). */
export function spanHalo(
  ctx: MindContext,
  bytes: Uint8Array,
  from = 0,
  to = bytes.length,
): Vec | null {
  return ctx.meter
    ? ctx.meter.timeSync("spanHalo", () => spanHaloOf(ctx, bytes, from, to))
    : spanHaloOf(ctx, bytes, from, to);
}

function spanHaloOf(
  ctx: MindContext,
  bytes: Uint8Array,
  from: number,
  to: number,
): Vec | null {
  const W = ctx.space.maxGroup;
  if (to - from < W) return null;
  if (ctx.meter) ctx.meter.spanHalos++;
  const out = zeros(ctx.store.D);
  const span = bytes.subarray(from, to);
  const seen = new Set<number>();
  let found = false;
  for (const o of sampledWindows(from, to, W)) {
    if (ctx.meter) ctx.meter.spanHaloWindows++;
    const w = windowAt(ctx, bytes, o);
    if (w === null) continue;
    // The window's climb PROPOSES holders, and the context's bytes DECIDE:
    // only a context that holds the whole SPAN is its use.  A window alone is a
    // piece of other words — `ied ` of `married` is held by every `… died …` —
    // and lent the span their company.
    for (const c of oldestContexts(ctx, w, chainReach(W))) {
      if (seen.has(c) || !ctx.store.hasNext(c)) continue;
      seen.add(c);
      if (indexOf(read(ctx, c), span, 0) < 0) continue;
      const h = ctx.store.halo(c);
      if (h === null) continue;
      const n = Math.sqrt(dot(h, h));
      if (n === 0) continue;
      addInto(out, h, 1 / n);
      found = true;
    }
  }
  return found ? normalize(out) : null;
}

/** THE LICENCE OF A SUBSTITUTION.  Halo company PROPOSES that `asked` may
 *  stand where the corpus holds `stored`; the corpus's relations DECIDE.  The
 *  contexts holding `stored` — proposed by the climb from its first window,
 *  decided by their bytes, contexts that lead on, at most `chainReach(W)` —
 *  are each read with `asked` in `stored`'s place.  Where that swapped
 *  context is itself a stored form leading on, the corpus has already said
 *  what the swap does there (a MINIMAL PAIR):
 *
 *  - `refuted` — the two lead nowhere in common: `crimson circle` → `answer
 *    alpha2` against `red circle` → `answer alpha`; crimson is not red where
 *    a circle is concerned, however alike their company.  One refutation
 *    refuses.
 *  - `shown` — they share a continuation: `A doctor treats illness.` and `A
 *    physician treats illness.` both lead to `A healer treats illness.` — the
 *    equivalence in a context, which company beyond chance may then carry.
 *  - `unread` — the corpus never made the swap: company alone stands, and it
 *    must be company enough to claim equivalence (the synonym tiers' bar).
 *
 *  Exact decides: every read is the holders' own bytes, every pair a
 *  content-addressed lookup.  Bounded: one climb, `chainReach(W)` holders. */
export function licensedSubstitution(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
): "shown" | "refuted" | "unread" {
  // One reading per pair per response: the store is read-only while a
  // response is in flight and the equivalence is the response's, and the
  // readers ask the same pair again (four times a pair, on the 900).  Keyed by
  // the response's lifecycle object, as the sibling memo is.
  const life = ctx.climbMemo;
  let memo: Map<string, "shown" | "refuted" | "unread"> | undefined;
  let key = "";
  if (life !== null) {
    memo = licenceMemo.of(life);
    key = bytesKey(stored, asked);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = ctx.meter
    ? ctx.meter.timeSync("licence", () => licenceOf(ctx, stored, asked))
    : licenceOf(ctx, stored, asked);
  memo?.set(key, out);
  return out;
}
const licenceMemo = new LifeMemo<
  Map<string, "shown" | "refuted" | "unread">
>(() => new Map());

function licenceOf(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
): "shown" | "refuted" | "unread" {
  if (bytesEqual(stored, asked)) return "shown";
  // A MINIMAL PAIR BELONGS TO BOTH SIDES, so it is looked for from the
  // holders of each: a climb proposes holders, and one that reaches a pair
  // from one side may miss it from the other (`circle` reached none of the
  // `… circle` forms that `square` reached `… square` from).
  const one = minimalPairs(ctx, stored, asked);
  if (one === "refuted") return one;
  const two = minimalPairs(ctx, asked, stored);
  if (two === "refuted") return two;
  if (one === "shown" || two === "shown") return "shown";
  return convergent(ctx, asked, stored) ? "shown" : "unread";
}

/** A holder's bytes as the licence reads them — raw, or under the response's
 *  offset-keeping equivalence — once per response: every pair the licence
 *  weighs climbs to the same holders (`oldestContexts`, memoised alike). */
function licenceBytes(
  ctx: MindContext,
  id: number,
  canon: boolean,
): Uint8Array {
  const life = ctx.climbMemo;
  const key = `${canon ? "c" : "r"}${id}`;
  let memo: Map<string, Uint8Array> | undefined;
  if (life !== null) {
    memo = licenceBytesMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const raw = read(ctx, id);
  const out = canon ? offsetCanon(ctx, raw) : raw;
  memo?.set(key, out);
  return out;
}
const licenceBytesMemo = new LifeMemo<Map<string, Uint8Array>>(() => new Map());

/** A node's first continuations (`n`) or establishing contexts (`p`), as the
 *  licence reads them — once per response, like its holders and their bytes:
 *  a run weighed against several stored spans walks the same edges. */
function licenceEdges(
  ctx: MindContext,
  side: "n" | "p",
  id: number,
  limit: number,
): number[] {
  const life = ctx.climbMemo;
  const key = `${side}${id}:${limit}`;
  let memo: Map<string, number[]> | undefined;
  if (life !== null) {
    memo = licenceEdgeMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = side === "n"
    ? ctx.store.nextFirst(id, limit)
    : ctx.store.prevFirst(id, limit);
  memo?.set(key, out);
  return out;
}
const licenceEdgeMemo = new LifeMemo<Map<string, number[]>>(() => new Map());

/** CONVERGENCE — the equivalence shown across two frames: a context holding
 *  `asked` and another holding `stored`, saying the same of the same thing
 *  besides, lead to the SAME continuation.
 *  `Did X pass away in E?` and `X end` both lead to `X — end: E.`: for X the
 *  two phrasings say one thing.  (`Who is the mother of Y?` and `Y father`
 *  never lead to one fact — co-hyponyms keep the same company, never the same
 *  continuation.)  Holders of `asked` proposed by the climb from its rarest
 *  window and decided by their bytes; each continuation's establishing
 *  contexts read for `stored`, all at the hub bound; each a frame around its
 *  span, as for minimal pairs. */
function convergent(
  ctx: MindContext,
  asked: Uint8Array,
  stored: Uint8Array,
): boolean {
  const W = ctx.space.maxGroup;
  if (asked.length < W || stored.length < W) return false;
  const bound = hubBound(ctx);
  let win: number | null = null;
  let fewest = Infinity;
  for (const o of sampledWindows(0, asked.length, W)) {
    const wid = windowAt(ctx, asked, o);
    if (wid === null) continue;
    const r = windowRarity(ctx, wid, bound + 1);
    if (r > 0 && r < fewest) [fewest, win] = [r, wid];
  }
  if (win === null) return false;
  // A context is a frame around its span — the bare form leading to its own
  // fact (`blue`, `crimson` → `is a color`) shows a category, not a role.
  for (const c of oldestContexts(ctx, win, chainReach(W))) {
    if (!ctx.store.hasNext(c)) continue;
    // …and each holds its own span WITHOUT the other's: a context holding
    // both (`Who is the father of X?` holds `who is` and ` father`) shows
    // nothing standing in for anything.
    const cb = licenceBytes(ctx, c, true);
    if (cb.length <= asked.length || indexOf(cb, asked, 0) < 0) continue;
    if (indexOf(cb, stored, 0) >= 0) continue;
    for (const n of licenceEdges(ctx, "n", c, bound)) {
      for (const p of licenceEdges(ctx, "p", n, bound)) {
        if (p === c) continue;
        const pb = licenceBytes(ctx, p, true);
        const at = indexOf(pb, stored, 0);
        if (pb.length <= stored.length || at < 0) continue;
        if (indexOf(pb, asked, 0) >= 0) continue;
        // …about the SAME thing: what the stored context says besides its
        // span is said by the other too (`X end` less ` end` is `X`, held by
        // `Did X pass away in E?`); `F mother` and `Who is the paternal
        // grandmother of X?` reach one fact about different people.
        const rest = [pb.subarray(0, at), pb.subarray(at + stored.length)]
          .filter((r) => r.length > 0);
        if (!rest.every((r) => indexOf(cb, r, 0) >= 0)) continue;
        // …and the asked span STANDS WHERE the stored one stands: after what
        // the stored context says before its span, before what it says after.
        // One pair is several spans' evidence otherwise — `Where was W born?`
        // and `W place of birth` licensed `Where was ` as much as ` born?`
        // for ` place of birth`.
        const before = pb.subarray(0, at);
        const after = pb.subarray(at + stored.length);
        const from = before.length === 0
          ? 0
          : indexOf(cb, before, 0) + before.length;
        const to = after.length === 0 ? cb.length : indexOf(cb, after, from);
        for (
          let x = indexOf(cb, asked, from);
          x >= 0;
          x = indexOf(cb, asked, x + 1)
        ) {
          if (x + asked.length <= to) return true;
        }
      }
    }
  }
  return false;
}

/** One side of {@link licensedSubstitution}: the contexts holding `from`,
 *  each read with `to` in its place. */
function minimalPairs(
  ctx: MindContext,
  from: Uint8Array,
  to: Uint8Array,
): "shown" | "refuted" | "unread" {
  const W = ctx.space.maxGroup;
  // The climb proposes holders from `from` itself when it is a stored form,
  // and from its RAREST sampled window (`windowRarity`) — a form's node reaches
  // the holders whose fold reuses it, a window the ones holding its bytes
  // under another cut.  A PAIR IS A FRAME AROUND THE SWAP: the two bare forms
  // leading to the same fact (`blue` and `crimson` → `is a color`) share a
  // category, and to different facts (a synonym's own definition) refute
  // nothing — so a holder that is the span itself is no pair.
  const bound = hubBound(ctx);
  const rarest = (): number | null => {
    let win: number | null = null;
    let fewest = Infinity;
    for (const o of sampledWindows(0, from.length, W)) {
      const wid = windowAt(ctx, from, o);
      if (wid === null) continue;
      const r = windowRarity(ctx, wid, bound + 1);
      if (r > 0 && r < fewest) [fewest, win] = [r, wid];
    }
    return win;
  };
  if (ctx.meter) ctx.meter.substitutionLicences++;
  let shown = false;
  const read_ = new Set<number>();
  // One climb's holders, each read with `to` in `from`'s place.
  const pairs = (start: number): "refuted" | undefined => {
    for (const c of oldestContexts(ctx, start, chainReach(W))) {
      if (read_.has(c)) continue;
      read_.add(c);
      if (pairOf(c) === "refuted") return "refuted";
    }
  };
  const pairOf = (c: number): "refuted" | "shown" | undefined => {
    if (!ctx.store.hasNext(c)) return;
    const h = licenceBytes(ctx, c, false);
    if (h.length <= from.length) return;
    const at = indexOf(h, from, 0);
    if (at < 0) return;
    // The swapped context is looked up as the response reads it — under its
    // equivalence (an asker's `17Th Earl Of` is the corpus's `17th Earl of`).
    const swapped = concatBytes([
      h.subarray(0, at),
      to,
      h.subarray(at + from.length),
    ]);
    const twin = resolve(ctx, swapped) ?? canonResolve(ctx, swapped);
    if (twin === null || twin === c || !ctx.store.hasNext(twin)) return;
    // Read one past the bound, so a page that came back full is known to be
    // one: two complete lists that share nothing refute; a shared
    // continuation shows, wherever it was read; but absence inside a cut read
    // is no evidence that the corpus holds none (saturation.md).
    const mine = licenceEdges(ctx, "n", c, bound + 1);
    const yours = licenceEdges(ctx, "n", twin, bound + 1);
    const theirs = new Set(yours);
    if (mine.some((n) => theirs.has(n))) {
      shown = true;
      return "shown";
    }
    if (mine.length > bound || yours.length > bound) {
      if (ctx.meter) ctx.meter.licenceReadsSaturated++;
      return;
    }
    if (ctx.meter) ctx.meter.substitutionsRefuted++;
    return "refuted";
  };
  // From the form itself first; where that decides nothing, from its rarest
  // window — a common first window (`John`) is held by more contexts than
  // one climb reads.
  const self = resolve(ctx, from);
  if (self !== null && pairs(self) === "refuted") return "refuted";
  if (!shown) {
    const win = rarest();
    if (win !== null && win !== self && pairs(win) === "refuted") {
      return "refuted";
    }
  }
  return shown ? "shown" : "unread";
}

/** The company of the bytes where two spellings PART: the span halo of
 *  `[s, e)`, or, below one window, of the windows that touch it.  The bytes the
 *  two share are left out, because so is their company: read in, a shared `est `
 *  lent `est ocean ` the company of `est planet `. */
function partingHalo(
  ctx: MindContext,
  bytes: Uint8Array,
  s: number,
  e: number,
): Vec | null {
  const W = ctx.space.maxGroup;
  if (e - s >= W) return spanHalo(ctx, bytes, s, e);
  const a = Math.max(0, s - W + 1);
  const b = Math.min(bytes.length, Math.max(e + W - 1, a + W));
  return spanHalo(ctx, bytes, a, b);
}

/** How far `asked` may stand where the corpus holds `stored`, given the
 *  `company` the two keep (`partingHalo`'s cosine): 0 — never; 1 — on the
 *  company alone; 2 — shown in context.  Company beyond chance PROPOSES, and
 *  the corpus's minimal pairs decide (`licensedSubstitution`): refuted, 0;
 *  shown, 2; never made, 1 when the company is enough to claim equivalence
 *  (the synonym tiers' bar), else 0.  A graded ladder, strongest first: a
 *  reader choosing among several replacements of one side keeps the shown
 *  ones over those that stand on company alone. */
export function substitutionGrade(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
  company: number,
): 0 | 1 | 2 {
  const D = ctx.store.D;
  if (company < significanceBar(D)) return 0;
  const licence = licensedSubstitution(ctx, stored, asked);
  if (licence === "refuted") return 0;
  if (licence === "shown") return 2;
  if (company < conceptThreshold(D)) return 0;
  // A HYPOTHESIS, not testimony: the corpus never made the swap, and company
  // alone carries it.  Counted, so what stands on company alone is visible.
  if (ctx.meter) ctx.meter.substitutionsOnCompany++;
  return 1;
}

/** Whether `asked` may stand where the corpus holds `stored` at all
 *  ({@link substitutionGrade} above 0). */
export function substitutes(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
  company: number,
): boolean {
  return substitutionGrade(ctx, stored, asked, company) > 0;
}

/** PARTS WITHIN IDENTITY'S TOLERANCE — the bytes where two spellings part may be
 *  the same thing written differently only there: one window at most, of like
 *  size.  Whether they ARE is the corpus's to say ({@link discriminates}). */
function withinTolerance(
  ctx: MindContext,
  a: Uint8Array,
  b: Uint8Array,
): boolean {
  if (Math.max(a.length, b.length) > ctx.space.maxGroup) return false;
  return dominates(Math.min(a.length, b.length), Math.max(a.length, b.length));
}

/** WHETHER A POSITION OF A STORED FORM DISCRIMINATES: another stored form among
 *  `proposals` holds the same bytes around `[s, e)` of `form` — its whole
 *  opening and close, under the response's equivalence — with something else
 *  between, and leads elsewhere.  Then what stands at that position decides
 *  what the form says (`What is the freezing point …` beside `… boiling point
 *  …`), and a different part there asks another question, however few bytes
 *  differ; where no such form exists the corpus never told the position's
 *  variants apart, and a variant within one window is the same question
 *  spelled differently (`sea-level`).  Bounded by the proposals given. */
export function discriminates(
  ctx: MindContext,
  form: Uint8Array,
  s: number,
  e: number,
  self: number | null,
  proposals: readonly number[],
): boolean {
  const cap = instanceCap(form.length);
  const own = offsetCanon(ctx, form);
  const mine = self === null
    ? new Set<number>()
    : new Set(ctx.store.nextFirst(self, hubBound(ctx)));
  for (const p of proposals) {
    if (p === self || !ctx.store.hasNext(p)) continue;
    const raw = read(ctx, p, cap + 1);
    if (raw.length > cap) continue;
    const [pa, pb] = sharedEnds(offsetCanon(ctx, raw), own);
    if (pa < s || pb < form.length - e) continue;
    if (raw.length - pb <= pa) continue; // nothing between: no other part
    // A form that opens or closes with ALL of this one is this one written
    // on (an exchange's next turn): what it adds stands beyond the form, not
    // at the position.
    if (pa >= form.length || pb >= form.length) continue;
    if (!ctx.store.nextFirst(p, hubBound(ctx)).some((n) => mine.has(n))) {
      return true;
    }
  }
  return false;
}

/** THE ONE IDENTITY READING OF A PART: `form[s, e)` read where the asker
 *  has `asked` is the same thing written differently when the two are within one
 *  window (`withinTolerance`) at a position the corpus never told apart
 *  (`discriminates`, over `proposals`). */
export function identicalAt(
  ctx: MindContext,
  form: Uint8Array,
  s: number,
  e: number,
  asked: Uint8Array,
  self: number | null,
  proposals: readonly number[],
): boolean {
  const part = form.subarray(s, e);
  return withinTolerance(ctx, part, asked) &&
    !discriminates(ctx, form, s, e, self, proposals);
}

/** A form that IS the question with parts of it swapped answers it only when
 *  each swap is an equivalence the corpus licenses (`licensed`); otherwise it is
 *  another question, whatever fills the slot (`What is the largest planet in our
 *  solar system?` for `… largest ocean …`).  A part is swapped where the
 *  question writes something the store knows, which no noise falls on, or, being
 *  the form from end to end otherwise ({@link writesThroughout}), something of
 *  its own as long ({@link isReplaced}) — one part or several, the law is one.  Identical parts are no swap.  Returns the first swap the corpus
 *  does not license, else null. */
export function unlicensedSwap(
  ctx: MindContext,
  raw: Uint8Array,
): { stored: [number, number]; asked: [number, number] } | null {
  return ctx.meter
    ? ctx.meter.timeSync("swap", () => swapOf(ctx, raw))
    : swapOf(ctx, raw);
}

function swapOf(
  ctx: MindContext,
  raw: Uint8Array,
): { stored: [number, number]; asked: [number, number] } | null {
  const part = partedFrom(ctx, raw);
  if (part?.identical) return null;
  const q = ctx._edgeAsked;
  if (q === null) return null;
  const gaps = [...gapsBetween(ctx, raw)];
  // One part apart whose neighbours are no runs of their own.
  if (part !== null && gaps.length === 0) {
    gaps.push({ stored: [part.a, part.fe], asked: [part.a, part.qe] });
  }
  const whole = writesThroughout(ctx, raw);
  for (const { stored, asked } of gaps) {
    if (
      (isKnown(ctx, q.raw, asked) ||
        (whole && isReplaced(ctx, raw, stored, asked))) &&
      !licensed(ctx, raw, stored, asked)
    ) return { stored, asked };
  }
  return null;
}

/** Whether the question is the form from end to end but for parts of like size:
 *  what it opens or closes with is no other sentence around a piece of it. */
function writesThroughout(ctx: MindContext, raw: Uint8Array): boolean {
  const asked = ctx._edgeAsked!.bytes, W = ctx.space.maxGroup;
  const runs = orderedRuns(ctx, asked, offsetCanon(ctx, raw));
  if (runs.length === 0) return false;
  const [first, last] = [runs[0], runs[runs.length - 1]];
  const ends: Array<[number, number]> = [
    [first.cs, first.qs],
    [raw.length - last.cs - (last.qe - last.qs), asked.length - last.qe],
  ];
  return ends.every(([a, b]) =>
    Math.max(a, b) <= W || balanced([0, a], [0, b])
  );
}

/** Whether the question writes something of its own where the form writes a part
 *  of like size: not that part damaged ({@link isDamaged}). */
function isReplaced(
  ctx: MindContext,
  raw: Uint8Array,
  stored: [number, number],
  asked: [number, number],
): boolean {
  return balanced(stored, asked) && !isDamaged(ctx, raw, stored, asked);
}

/** Whether what the question writes at `asked` is the form's part at `stored`,
 *  damaged: of like size, and within identity's tolerance ({@link
 *  withinTolerance}), or its bytes in another order, or most of them in place. */
export function isDamaged(
  ctx: MindContext,
  raw: Uint8Array,
  stored: readonly [number, number],
  asked: readonly [number, number],
): boolean {
  if (!balanced(stored, asked)) return false;
  const own = offsetCanon(ctx, raw.subarray(...stored));
  const put = offsetCanon(ctx, ctx._edgeAsked!.raw.subarray(...asked));
  return withinTolerance(ctx, own, put) || sameBytes(own, put) ||
    (own.length === put.length &&
      2 * own.filter((v, i) => v === put[i]).length > own.length);
}

/** Whether the corpus SHOWS the question's part and the form's to stand for one
 *  another ({@link substitutionGrade} 2).  Company alone would license any two
 *  parts of one stored context. */
function licensed(
  ctx: MindContext,
  raw: Uint8Array,
  stored: [number, number],
  asked: [number, number],
): boolean {
  if (!balanced(stored, asked)) return false;
  const q = ctx._edgeAsked!.raw;
  const hs = partingHalo(ctx, raw, ...stored);
  const hq = partingHalo(ctx, q, ...asked);
  return hs !== null && hq !== null &&
    substitutionGrade(
        ctx,
        raw.subarray(...stored),
        q.subarray(...asked),
        cosine(hs, hq),
      ) === 2;
}

/** What the question and `raw` write otherwise between two runs they share in
 *  order. */
function* gapsBetween(
  ctx: MindContext,
  raw: Uint8Array,
): Generator<{ stored: [number, number]; asked: [number, number] }> {
  const q = ctx._edgeAsked;
  if (q === null) return;
  const runs = orderedRuns(ctx, q.bytes, offsetCanon(ctx, raw));
  for (let i = 1; i < runs.length; i++) {
    const [l, r] = [runs[i - 1], runs[i]];
    yield { stored: [l.cs + (l.qe - l.qs), r.cs], asked: [l.qe, r.qs] };
  }
}

/** THE QUESTION AS `raw` WOULD SAY IT: every part of it the corpus licenses for
 *  the form's own stands as the form writes it, and `back` reads a span of that
 *  reading in the question.  null when nothing is licensed. */
export function licensedReading(ctx: MindContext, raw: Uint8Array): {
  bytes: Uint8Array;
  parts: number;
  back: (span: readonly [number, number]) => [number, number];
} | null {
  const q = ctx._edgeAsked;
  if (q === null) return null;
  const parts = [...gapsBetween(ctx, raw)].filter(({ stored, asked }) =>
    isKnown(ctx, q.raw, asked) && licensed(ctx, raw, stored, asked)
  );
  if (parts.length === 0) return null;
  const pieces: Uint8Array[] = [];
  /** Where each part starts in the reading, and how much longer it is there. */
  const moved: Array<[number, number, number]> = [];
  let at = 0, length = 0;
  for (const { stored, asked } of parts) {
    const kept = q.raw.subarray(at, asked[0]);
    const said = raw.subarray(...stored);
    pieces.push(kept, said);
    length += kept.length;
    moved.push([length, said.length, asked[1] - asked[0]]);
    length += said.length;
    at = asked[1];
  }
  pieces.push(q.raw.subarray(at));
  /** A place in the reading, in the question; inside a part, its near edge. */
  const place = (o: number, end: boolean): number => {
    let shift = 0;
    for (const [from, there, here] of moved) {
      if (o <= from) break;
      if (o < from + there) return from + shift + (end ? here : 0);
      shift += here - there;
    }
    return o + shift;
  };
  return {
    bytes: concatBytes(pieces),
    parts: parts.length,
    back: ([s, e]) => [place(s, false), place(e, true)],
  };
}

/** Whether two parts are of like size. */
function balanced(
  a: readonly [number, number],
  b: readonly [number, number],
): boolean {
  const [la, lb] = [a[1] - a[0], b[1] - b[0]];
  return dominates(Math.min(la, lb), Math.max(la, lb));
}

/** Whether every byte of `bytes[s, e)` stands in a window the store holds, and
 *  some of them is not scaffolding.  A window may borrow ONE byte of what
 *  stands beside the part: one that needs a byte from both sides is the frame's
 *  as much as the part's, and vouches for neither. */
export function isKnown(
  ctx: MindContext,
  bytes: Uint8Array,
  [s, e]: readonly [number, number],
): boolean {
  const W = ctx.space.maxGroup;
  if (e - s < W - 1) return false;
  const held = windowIds(ctx, bytes), hub = hubWindows(ctx, bytes);
  let says = false, reached = s;
  for (let o = s - 1; o + W <= e + 1 && o <= reached; o++) {
    if (!held.has(o)) continue;
    reached = o + W;
    says ||= !hub[o];
  }
  return says && reached >= e;
}

/** THE EXCHANGES THE QUESTION ALMOST IS, PROPOSED BY STRUCTURE.  A question
 *  that goes on from a stored context with (nearly) that context's own learnt
 *  continuation is, to one local span, the context that continuation
 *  completes — an accumulated exchange asked with one span of its last turn
 *  changed.  The vector cannot be trusted to propose it (every context of the
 *  same exchange is its near neighbour), and the structure can, exactly: the
 *  longest stored form the question OPENS with (`keyEnds`), each of its
 *  continuations, and between them the question's own bytes (up to W — read
 *  from the question, never assumed).  The question's last turn and the
 *  learnt one are one local span apart (`oneSpanApart`) and share a window at
 *  least — below one, byte identity is not evidence — and the join is itself
 *  a stored form.  The question as written is stored nowhere (the exact tier
 *  ran first), so the corpus never told the two apart.  One hash per opening,
 *  one probe per join. */
export function spelledWholes(ctx: MindContext, query: Uint8Array): number[] {
  const W = ctx.space.maxGroup;
  const n = query.length;
  // Past two windows a flat form is a deposit's whole stream, never a window.
  const head = twoQuanta(W) - 1;
  if (n <= head) return [];
  const ends = keyEnds(ctx, query.subarray(0, head), query.subarray(head));
  if (ends.at(-1) === n - head) ends.pop(); // the question itself: exact
  if (ends.length === 0) return [];
  const open = head + ends[ends.length - 1];
  const from = resolve(ctx, query.subarray(0, open));
  if (from === null) return [];
  // A read that comes back full may have been cut off: an opening that
  // leads to that many turns names none of them (bounded-reads.md).
  const bound = hubBound(ctx);
  const turns = ctx.store.nextFirst(from, bound);
  if (turns.length >= bound) return [];
  const out: number[] = [];
  const rest = n - open;
  for (const a of turns) {
    const la = ctx.store.contentLen(a, rest + W + 1);
    for (let sep = 0; sep <= W && sep < rest; sep++) {
      if (Math.abs(open + sep + la - n) > W) continue;
      const learnt = read(ctx, a, la);
      const shared = oneSpanApart(query.subarray(open + sep), learnt, W);
      if (shared === null || shared < W) continue;
      const join = new Uint8Array(open + sep + la);
      join.set(query.subarray(0, open + sep), 0);
      join.set(learnt, open + sep);
      if (flatId(ctx, join) === null) continue;
      const id = resolve(ctx, join);
      if (id !== null && !out.includes(id)) out.push(id);
    }
  }
  return out;
}

/** THE FORM AND THE QUESTION, PARTED: the same opening and close (at least one
 *  window together, under the response's equivalence) around one part each, of
 *  like size (`balanced` — a description in the slot is
 *  the frame's own subject asked about, `coInstanceFiller`), and whether the
 *  two parts are the same thing written differently (`identicalAt`).  null
 *  when the form is not the question with one part apart.  An identical part is
 *  the question itself, any other a swap that needs the licence
 *  (`unlicensedSwap`). */
function partedFrom(
  ctx: MindContext,
  raw: Uint8Array,
  read: readonly number[] = [],
): {
  a: number;
  fe: number;
  qe: number;
  storedPart: Uint8Array;
  askedPart: Uint8Array;
  identical: boolean;
} | null {
  const q = ctx._edgeAsked;
  if (q === null) return null;
  const W = ctx.space.maxGroup;
  const [a, b] = sharedEnds(offsetCanon(ctx, raw), q.bytes);
  const fe = raw.length - b, qe = q.raw.length - b;
  if (a + b < W || fe <= a || qe <= a) return null;
  if (!balanced([a, fe], [a, qe])) return null;
  const storedPart = raw.subarray(a, fe), askedPart = q.raw.subarray(a, qe);
  const identical = identicalAt(ctx, raw, a, fe, askedPart, resolve(ctx, raw), [
    ...(q.points ?? []),
    ...(q.forms ?? []),
    ...read,
  ]);
  return { a, fe, qe, storedPart, askedPart, identical };
}

/** Whether `[s, e)` meets what tells `form` from a sibling: a proposed form
 *  that leads elsewhere, writes most of the same bytes in the same order, and
 *  something else of like size there. */
function toldApart(
  ctx: MindContext,
  form: Uint8Array,
  s: number,
  e: number,
  self: number | null,
  proposals: readonly number[],
): boolean {
  const cap = instanceCap(form.length),
    mine = self === null
      ? new Set<number>()
      : new Set(ctx.store.nextFirst(self, hubBound(ctx)));
  for (const p of proposals) {
    if (p === self || !ctx.store.hasNext(p)) continue;
    const raw = read(ctx, p, cap + 1);
    if (raw.length > cap) continue;
    const other = offsetCanon(ctx, raw);
    let shared = 0, apart = false, at = 0, there = 0;
    for (
      const r of [...orderedRuns(ctx, form, other), {
        qs: form.length,
        qe: form.length,
        cs: other.length,
      }]
    ) {
      const [a, b] = sharedEnds(form, other, at, r.qs, there, r.cs);
      const mine = r.qs - at - a - b, its = r.cs - there - a - b;
      apart ||= at + a < e && s < r.qs - b &&
        dominates(Math.min(mine, its), Math.max(mine, its));
      shared += a + b + r.qe - r.qs;
      [at, there] = [r.qe, r.cs + r.qe - r.qs];
    }
    if (!apart || !dominates(shared, Math.max(form.length, other.length))) {
      continue;
    }
    if (!ctx.store.nextFirst(p, hubBound(ctx)).some((n) => mine.has(n))) {
      return true;
    }
  }
  return false;
}

/** Whether a stored form IS the question written differently — `What is the
 *  capitol of France?` for the stored `… capital …`: exact runs of at least W
 *  bytes, in the same order on both sides, pin the two together and hold most of
 *  both, and every part between two of them is a slip — within tolerance,
 *  nothing the store knows, and nothing that tells the form from a sibling
 *  ({@link toldApart}).  `read` adds the forms the caller has read beyond the
 *  climb's: the siblings are among them. */
export function writesTheQuestion(
  ctx: MindContext,
  raw: Uint8Array,
  read: readonly number[] = [],
): boolean {
  const q = ctx._edgeAsked;
  if (q === null) return false;
  const own = offsetCanon(ctx, raw),
    ask = q.bytes,
    n = ask.length,
    m = own.length;
  const kept = orderedRuns(ctx, ask, own);
  let shared = 0;
  for (const r of kept) shared += r.qe - r.qs;
  if (!dominates(shared, Math.max(n, m))) return false;
  const self = resolve(ctx, raw);
  const forms = [...(q.points ?? []), ...(q.forms ?? []), ...read];
  let qa = 0, ca = 0;
  for (const r of [...kept, { qs: n, qe: n, cs: m }]) {
    let [s, e, a, b] = [ca, r.cs, qa, r.qs];
    qa = r.qe;
    ca = r.cs + (r.qe - r.qs);
    if (s === e && a === b) continue;
    // at an OPEN END nothing bounds the part: bytes only one of the two holds
    // there extend or cut the question, they do not misspell it (cover and the
    // climb own them, and keep the extra mark)
    if (
      (s === e || a === b) && ((s === 0 && a === 0) || (e === m && b === n))
    ) return false;
    // an inserted or dropped mark: read the part with its neighbours, up to like size
    while (!dominates(Math.min(e - s, b - a), Math.max(e - s, b - a))) {
      if (s > 0 && a > 0 && own[s - 1] === ask[a - 1]) {
        s--;
        a--;
      } else if (e < m && b < n && own[e] === ask[b]) {
        e++;
        b++;
      } else return false;
      if (Math.max(e - s, b - a) > ctx.space.maxGroup) return false;
    }
    const asked = q.raw.subarray(a, b);
    // what the question spells there is a form the store LEARNT: known exactly,
    // it misspells nothing
    if (
      q.sites?.some((x) =>
        x.start < b && a < x.end && x.end - x.start >= ctx.space.maxGroup &&
        !kept.some((k) => k.qs <= x.start && x.end <= k.qe)
      )
    ) return false;
    if (isKnown(ctx, q.raw, [a, b])) return false;
    if (
      !withinTolerance(ctx, raw.subarray(s, e), asked) ||
      toldApart(ctx, own, s, e, self, forms)
    ) return false;
  }
  return true;
}

/** THE QUESTION NAMES A STEP BY ITS USE — the exact tier's third
 *  reading, asked only where neither witnessing nor another instance names a
 *  continuation of `id`.  `In which town did Z pass away?` holds no window of
 *  `Z end`, and no instance spells its frame; but `pass away` is USED as
 *  ` end` is: the contexts holding each led to the same kind of fact.
 *
 *  The candidates are exact — `id`'s continuations, and the establishing
 *  contexts that hold `id`, whose remainder is the relation — and so is the
 *  answer; the use only RANKS them, below both exact readings:
 *  - the question's own bytes, whole or as what no product has restated yet
 *    (the walk's material) — and in the walk only a use the corpus licenses
 *    (`substitutionGrade`) names a step;
 *  - `id` the question's own thing (`heldEntity`, learnt whole, once the climb
 *    has shown its points), so it stands as the filler of those contexts —
 *    never a shorter name inside it, nor a fragment it inherited from;
 *  - a single continuation has nothing to be told apart from: the use names
 *    it only where the corpus licenses it, whole question or walk alike;
 *  - the question's runs of stored windows, outside `id` and what a product
 *    restated, common or rare (a word every other question uses is still used
 *    for something); the run that best tells the continuations apart ranks them, its best
 *    ahead of the next by `significanceBar` — a RANKING floor, not a test of
 *    chance: the bar's 3σ is the null of independent vectors, and uses are
 *    bundles of halos that share the corpus's common company (measured on
 *    two 300-question stores: of four continuations against a question run,
 *    all unrelated, the best clears the floor and the margin on 3–4% for
 *    single contexts and 11–15% for bundles of 4–16).  So the use is
 *    evidence only where the corpus licenses it (`substitutionGrade` 2). */
function byUse(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
  allowance: number,
): AskedEntry {
  const whole = ctx._edgeAsked;
  // The question, whole or as what no product has restated yet (the walk's
  // material): the same bytes, its index possibly narrowed.
  if (whole === null || asked.bytes !== whole.bytes || nx.length === 0) {
    return none();
  }
  const W = ctx.space.maxGroup;
  const q = whole.bytes;
  const node = offsetCanon(ctx, read(ctx, id, phraseCap(q.length, W)));
  // Asked with the whole question, the node is the question's own thing —
  // the longest the climb's points show it holding whole (`heldEntity`),
  // never a shorter name inside it — and its span is no evidence.  On the
  // walk the node was REACHED, not written (as for witnessing, the node's
  // bytes are material beside the question's): the unsaid runs are the
  // evidence, wherever they stand.
  let held: [number, number] = [q.length, q.length];
  if (asked === whole) {
    const h = heldEntity(ctx, whole.bytes, true);
    if (h === null) return none();
    if (
      h[1] - h[0] !== node.length ||
      !bytesEqual(offsetCanon(ctx, q.subarray(h[0], h[1])), node)
    ) return none();
    held = [h[0], h[1]];
  }
  // A window is evidence of a use only where the corpus holds it: one no
  // deposit holds has no company to read and no holder for the licence.
  const inCorpus = windowIds(ctx, q);
  // What a product restated is no evidence, nor is a window that needs a byte
  // of it: such a window is the restated part's as much as the run's.
  const unsaid = (o: number): boolean =>
    asked === whole ||
    asked.index.has(latin1(offsetCanon(ctx, q.subarray(o, o + W))));
  const said: number[] = [];
  for (let o = 0; o + W <= q.length; o++) if (!unsaid(o)) said.push(o);
  const taken = [held, ...unionSpans(windowSpans(said, W), 0)];
  const evidence = [...inCorpus.keys()].filter((o) =>
    taken.every(([a, b]) => o + W <= a || o >= b)
  ).sort((a, b) => a - b);
  // THE BYTES BEFORE THE COMPANY.  What each continuation's establishing
  // contexts say beside the node, and the question's evidence runs, are read
  // first: where too few continuations have a span to rank (one alone, two
  // otherwise) or the question has no run, nothing is compared and no
  // company is read — the same verdict, for the reads of the bytes alone
  // (`Gaston Roudès`, established by its bare name: nothing beside the node).
  const alone = nx.length === 1;
  let budget = allowance;
  const sides: Array<
    { n: number; c: number; cb: Uint8Array; a: number; b: number }
  > = [];
  for (const n of nx) {
    if (budget <= 0) break;
    for (const c of ctx.store.prevFirst(n, Math.min(budget, allowance))) {
      budget--;
      if (c === id) continue;
      const cb = offsetCanon(ctx, read(ctx, c, phraseCap(q.length, W)));
      const i = indexOf(cb, node, 0);
      if (i < 0) continue;
      for (const [a, b] of [[0, i], [i + node.length, cb.length]]) {
        if (b - a >= W) sides.push({ n, c, cb, a, b });
      }
    }
  }
  if (new Set(sides.map((x) => x.n)).size < (alone ? 1 : 2)) return none();
  // A run is consecutive evidence windows.
  const runs = unionSpans(windowSpans(evidence, W), 1 - W);
  if (runs.length === 0) return none();
  const uses = runs.flatMap((r) => {
    const u = useOf(ctx, q, r[0], r[1], { question: whole });
    return u === null ? [] : [{ r, u }];
  });
  if (uses.length === 0) return none();
  // Per run, each continuation's best use over its establishing contexts,
  // and the stored span behind it — what the licence weighs the question's
  // run against.
  const perRun = uses.map(() => new Map<number, number>());
  const spanOf = uses.map(() => new Map<number, Uint8Array>());
  for (const { n, c, cb, a, b } of sides) {
    const ru = useOf(ctx, cb, a, b, { context: c });
    if (ru === null) continue;
    uses.forEach(({ u }, k) => {
      const sc = cosine(u, ru);
      if (sc > (perRun[k].get(n) ?? -Infinity)) {
        perRun[k].set(n, sc);
        spanOf[k].set(n, cb.subarray(a, b));
      }
    });
  }
  // ONE CONTINUATION IS NOTHING TO RANK.  The run that reads most like its
  // establishing context is the evidence, and only the licence below can make
  // it so: `Where did the presenter of Tim Russert (Talk Show) die?` reaches
  // `Tim Russert`, whose one fact is established by `Tim Russert place of
  // death` — ` die` used as ` place of death` is the step the walk owes.
  let best = -1, top = 0, next = 0, run = uses[0].r, bestRun = 0;
  uses.forEach(({ r }, k) => {
    const ranked = [...perRun[k].entries()].sort((x, y) => y[1] - x[1]);
    if (ranked.length < (alone ? 1 : 2)) return;
    const second = alone ? 0 : ranked[1][1];
    if (best < 0 || ranked[0][1] - second > top - next) {
      [best, top, next, run] = [ranked[0][0], ranked[0][1], second, r];
      bestRun = k;
    }
  });
  const bar = significanceBar(ctx.store.D);
  if (best < 0 || (!alone && (top < bar || top - next < bar))) return none();
  // THE USE PROPOSES; THE CORPUS DECIDES.  Licensed, the run is the
  // question's evidence for the step (`askedEvidence`, and the walk's
  // naming); unlicensed, it only ranks the continuations, for the whole
  // question alone — a walk names no step on a proposal.
  // A use is a reading of COMPANY, so company cannot license it again: only
  // the corpus's relations can — a minimal pair, or two contexts, one holding
  // each, that lead to the same continuation (`substitutionGrade` 2).
  const stored = spanOf[bestRun].get(best);
  const licensed = stored !== undefined &&
    substitutionGrade(
        ctx,
        stored,
        offsetCanon(ctx, q.subarray(run[0], run[1])),
        top,
      ) === 2;
  if (!licensed && (asked !== whole || alone)) return none();
  if (ctx.meter) ctx.meter.useNamings++;
  if (ctx.trace) {
    ctx.trace.step(
      "askedByUse",
      [
        rItemShort(ctx, id, "node"),
        {
          text: decodeText(q.subarray(run[0], run[1])),
          role: "question run",
          span: run,
        },
      ],
      [rItemShort(ctx, best, "named")],
      `${nx.length} continuations — no establishing context is witnessed and ` +
        `no instance names one; the question's run is used as one's ` +
        `establishing context is (${top.toFixed(3)} against ${
          next.toFixed(3)
        })`,
    );
  }
  return {
    named: [best],
    spans: new Map([[best, [run]]]),
    byUse: true,
    ...(licensed ? { licensed: true as const } : {}),
  };
}

/** The witnessing reading alone: the continuations of `id` one of whose
 *  establishing contexts the question (plus `id`'s bytes) holds whole, with
 *  the question bytes that witnessed the best — or null when the tier
 *  abstains outright (a saturated read, or a question that says nothing
 *  beyond the node). */
function witnessedEntry(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): { entry: AskedEntry; bytes: number } | null {
  const none: AskedEntry = { named: null, spans: new Map() };
  const W = ctx.space.maxGroup;
  // A SATURATED READ IS NOT A CANDIDATE SET.  When the continuations came back
  // at the √N cap the read may have cut the named one off, so "none of these is
  // named" and "this is the named one" are both unfounded — and this is exactly
  // where witnessing would read most.  The tier abstains, metered, and the
  // distributional ladder decides as it always has.
  if (nx.length >= hubBound(ctx)) {
    if (ctx.meter) ctx.meter.askedReadsSaturated++;
    return null;
  }
  const cache = getStructCache(ctx);
  const ownCap = phraseCap(asked.bytes.length, W);
  const own = offsetCanon(ctx, read(ctx, id, ownCap));
  const ownIndex = windowIndex(own, W);
  // Naming needs the question to say at least one window the node does not:
  // when the node already holds every window of the question (the question IS
  // this context, or a piece of it), nothing can be named, and nothing is read.
  let beyond = false;
  for (const key of asked.index.keys()) {
    if (!ownIndex.has(key)) {
      beyond = true;
      break;
    }
  }
  if (!beyond) return null;
  const indexes = [asked.index, ownIndex];
  const formCap = asked.bytes.length + own.length;
  // BOUNDED READS (bounded-reads.md): the decision reads at most √N
  // establishing contexts — floored at the write side's own arity `chainReach(W)`
  // so a store too small for √N to cover one fact's questions still decides.
  // Candidates are asked CHEAPEST FIRST (fewest establishing contexts): a common
  // reply established by hundreds of contexts would otherwise spend the whole
  // allowance alone.  The order changes what is READ, never what wins: scores
  // are compared afterwards in the continuations' own order.
  const allowance = readAllowance(ctx);
  let budget = allowance;
  const heads = contextHeads.of(asked);
  // A continuation only `id` establishes (support 1) has no other context
  // whose bytes could witness it, so it cannot score: it is not read.  The
  // decision is the same either way; the allowance is not, since the reads
  // go cheapest first and such facts would be read before any that can win.
  const order = nx
    .map((n, at) => ({ n, at, support: cachedPrevCount(ctx, n, cache) }))
    .filter((c) => c.support >= 2)
    .sort((a, b) => a.support - b.support || a.at - b.at);
  const scored: Array<
    {
      n: number;
      at: number;
      score: number;
      by: number;
      spans: Array<[number, number]>;
    }
  > = [];
  for (const { n, at, support } of order) {
    if (support > budget) {
      if (ctx.meter) ctx.meter.askedReadsSaturated++;
      break;
    }
    budget -= support;
    if (ctx.meter) ctx.meter.askedPredecessorReads += support;
    let score = 0;
    let by = -1;
    let spans: Array<[number, number]> = [];
    for (const c of ctx.store.prevFirst(n, support)) {
      if (c === id) continue;
      // The form's FIRST window decides most refusals: one short prefix read
      // before the whole form is reconstructed (a conversation-length
      // predecessor would otherwise be read in full to fail on its opening).
      // It is the context's own, whichever node is asked about: read once
      // per question (`contextHeads`).
      let head = heads.get(c);
      if (head === undefined) {
        if (ctx.meter) ctx.meter.askedOpeningsRead++;
        const opening = offsetCanon(ctx, read(ctx, c, W));
        heads.set(c, head = opening.length < W ? null : latin1(opening));
      }
      if (head === null) continue;
      if (!indexes.some((ix) => ix.has(head))) continue;
      // AN ESTABLISHING CONTEXT IS A DEPOSITED ONE.  A span interned inside
      // bigger forms inherits their edges (the fragment ` born?` leads to the
      // fact of every `Where was … born?` question), so witnessing it names
      // every one of them — measured on the 2Wiki fixture with one-hop
      // questions deposited, ` born?` named nine strangers' birthplaces.  The
      // structural predicate pivotInto already reads: a form with parents or
      // containers was never a context on its own.
      if (
        cachedHasParents(ctx, c, cache) || ctx.store.hasContainers(c)
      ) continue;
      const form = read(ctx, c, formCap + 1);
      if (form.length < W || form.length > formCap) continue;
      const w = witness(offsetCanon(ctx, form), indexes, W);
      if (!w.complete || w.bytes < W) continue;
      // …AND A SUBJECT OF SEVERAL QUESTIONS NAMES NONE OF THEM.  `Webster
      // Campbell` establishes his birth date and his death date, each also
      // established by a context that says which (`… date of birth`); the
      // question holding the subject has said no more than whose fact it is.
      // Through the fragment `bell`, which inherited only the birth date,
      // witnessing the subject named it for `When did Webster Campbell die?`.
      if (eachMoreSpecific(ctx, c, ctx.store.nextFirst(c, 2))) continue;
      if (w.bytes > score) {
        score = w.bytes;
        by = c;
        spans = w.spans;
      }
    }
    if (score > 0) scored.push({ n, at, score, by, spans });
  }
  scored.sort((a, b) => a.at - b.at);
  let best: number[] = [];
  let bestBytes = 0;
  let witnessed: number | null = null;
  for (const { n, score, by } of scored) {
    if (score > bestBytes) {
      best = [n];
      bestBytes = score;
      witnessed = by;
    } else if (score === bestBytes) best.push(n);
  }
  if (best.length === 0) return { entry: none, bytes: 0 };
  if (ctx.meter) ctx.meter.askedContinuations++;
  if (ctx.trace && witnessed !== null) {
    ctx.trace.step(
      "askedContinuation",
      [rItemShort(ctx, id, "node"), rItemShort(ctx, witnessed, "asked")],
      best.map((n) => rItemShort(ctx, n, "named")),
      `${nx.length} continuations — the question witnesses ` +
        `${best.length === 1 ? "one's" : `${best.length}'`} own establishing ` +
        `context (${bestBytes} question byte(s) beyond the node)`,
    );
  }
  const evidence = new Map<number, Array<[number, number]>>();
  for (const c of scored) if (best.includes(c.n)) evidence.set(c.n, c.spans);
  return { entry: { named: best, spans: evidence }, bytes: bestBytes };
}

/** Per question material: the first window of each establishing context
 *  witnessing has read, under the response's equivalence — null where the
 *  context is shorter than one.  A dialogue's turns are continuations of
 *  every piece of it the question holds, so each node asked about reads the
 *  same contexts (measured on the trained store: five reads of each). */
const contextHeads = new LifeMemo<Map<number, string | null>>(() => new Map());

/** A CO-INSTANCE of the question: a stored form that shares the question's
 *  FRAME — the same opening and the same close, byte for byte under the
 *  response's equivalence — around ONE different filler.  `Where was Peter
 *  Jackson born?` against `Where was the director of film Beat Girl born?`
 *  shares `Where was ` and ` born?`, and leaves `Peter Jackson` against `the
 *  director of film Beat Girl`: another instance of the same question, never
 *  this one.  It is the ordered limit of witnessing: a frame is not a bag of
 *  windows (an order-free reading lets `Lyon is a city in France` pass for an
 *  instance of `what if the capital of France were Lyon?`, which NAMES Lyon;
 *  and a coincidental window inside a filler splits it).
 *
 *  The frame must reach one window, every window inside it must be held by
 *  the material (so on the walk, a frame a product already said cannot name a
 *  second step), and the form's filler must be a thing the corpus knows
 *  (below) — a record that differs from the question only inside the frame
 *  by a description (`converts sunlight into chemical energy` against
 *  `works`) is the same question about the frame's own subject.  (Requiring
 *  the two fillers to share no window as well was measured redundant with
 *  this and cost two answers on the 2Wiki fixture.)  Returns the form's filler span in `raw` and the
 *  question spans of the frame, or null.  One reading for every consumer: the
 *  exact tier transfers the relation through it, and the readers that would
 *  VOICE such a form's own continuation refuse it. */
export function coInstanceFiller(
  ctx: MindContext,
  raw: Uint8Array,
  indexes: ReadonlyArray<WindowIndex>,
  question: Uint8Array,
): {
  span: [number, number];
  spans: Array<[number, number]>;
  filler: number;
  open: number;
  close: number;
} | null {
  const frame = coInstanceFrame(ctx, raw, indexes, question);
  if (frame === null) return null;
  const found = instanceEntity(ctx, raw, frame);
  return found === null
    ? null
    : { ...frame, span: found.span, filler: found.id };
}

/** The entity an instance's slot holds: the one it opens with, or — a
 *  description first — ends with; the reading the derivation's own instances
 *  take (`slotSteps`).  One reading for every instance reader. */
function instanceEntity(
  ctx: MindContext,
  raw: Uint8Array,
  frame: { open: number; close: number },
): { span: [number, number]; id: number } | null {
  const end = raw.length - frame.close;
  return slotEntity(ctx, raw, frame.open, end) ??
    closingEntity(ctx, raw, frame.open, end);
}

/** Whether `raw` is ANOTHER INSTANCE of the question — the reading the
 *  refusals take: its frame around a filler of its own, unless the form
 *  witnesses all the question's slot holds.  Such a form says what the
 *  question says, and more (`Hey, buddy. What's up? …` for `hey, what's
 *  up? …`): no other filler stands where the question's does.  Nor does one
 *  where the question's slot writes all of the form's, or is the form's,
 *  damaged ({@link sameDamaged}), nor where the form's slot is itself frame
 *  ({@link framing}): what many forms say there is no filler of this one. */
export function otherInstance(
  ctx: MindContext,
  raw: Uint8Array,
): ReturnType<typeof coInstanceFiller> {
  const asked = ctx._edgeAsked;
  if (asked === null) return null;
  // Read at the instance scale, however much of the form the caller holds.
  raw = raw.subarray(0, instanceCap(asked.bytes.length) + 1);
  const co = coInstanceFiller(ctx, raw, [asked.index], asked.bytes);
  if (co === null) return null;
  const W = ctx.space.maxGroup;
  const slot = asked.bytes.subarray(co.open, asked.bytes.length - co.close);
  const own = offsetCanon(ctx, raw);
  const mine = own.subarray(co.open, own.length - co.close);
  if (indexOf(slot, mine, 0) >= 0 || framing(ctx, mine)) return null;
  if (witness(slot, [windowIndex(own, W)], W).complete) return null;
  return sameDamaged(ctx, raw, co) ? null : co;
}

/** Whether what the question writes where the form writes its filler is that
 *  filler, damaged: what the two write there in one order is most of both, and
 *  every part they differ in is within one window and is nothing the store
 *  knows, nor is the whole.  The filler is the thing `span` holds, which the
 *  frame may write the ends of (`Franse`, one letter from `France`). */
function sameDamaged(
  ctx: MindContext,
  raw: Uint8Array,
  frame: { open: number; close: number; span: [number, number] },
): boolean {
  const q = ctx._edgeAsked!;
  const W = ctx.space.maxGroup;
  const mine = raw.subarray(frame.open, raw.length - frame.close);
  const end = q.bytes.length - frame.close;
  const before = Math.max(0, frame.open - frame.span[0]);
  const after = Math.max(0, frame.span[1] - (raw.length - frame.close));
  if (isKnown(ctx, q.raw, [frame.open - before, end + after])) return false;
  const runs = orderedRuns(
    ctx,
    q.bytes.subarray(frame.open, end),
    offsetCanon(ctx, mine),
  );
  const shared = spanBytes(
    runs.map(({ qs, qe }): [number, number] => [qs, qe]),
  );
  const ends = before + after;
  if (
    !dominates(ends + shared, ends + Math.max(mine.length, end - frame.open))
  ) return false;
  let qa = 0, ca = 0;
  for (
    const r of [...runs, { qs: end - frame.open, qe: 0, cs: mine.length }]
  ) {
    if (Math.max(r.qs - qa, r.cs - ca) > W) return false;
    if (isKnown(ctx, q.raw, [frame.open + qa, frame.open + r.qs])) return false;
    [qa, ca] = [r.qe, r.cs + (r.qe - r.qs)];
  }
  return true;
}

/** The FRAME half of {@link coInstanceFiller}: the opening and close `raw`
 *  shares with the question, every window of them held by the material and at
 *  least one of them discriminating — or null.  It reads no store but the hub
 *  probes, so a reader that asks it of one form against several materials (the
 *  walk's, after each product) pays the filler search only once. */
function coInstanceFrame(
  ctx: MindContext,
  raw: Uint8Array,
  indexes: ReadonlyArray<WindowIndex>,
  question: Uint8Array,
): { open: number; close: number; spans: Array<[number, number]> } | null {
  const W = ctx.space.maxGroup;
  const form = offsetCanon(ctx, raw);
  const [a, b] = sharedEnds(form, question);
  const fe = form.length - b;
  if (a + b < W || fe <= a || question.length - b <= a) return null;
  // Scaffolding is nobody's evidence, so a frame window that is a hub need not
  // be unsaid (` is ` in `Which country Leo Mittler is from?`, which the first
  // hop's `… is Arshad Khan.` already said).
  const hub = hubWindows(ctx, raw);
  const held = (o: number): boolean => {
    if (hub[o]) return true;
    const key = latin1(form.subarray(o, o + W));
    return indexes.some((ix) => ix.has(key));
  };
  for (let o = 0; o + W <= a; o++) if (!held(o)) return null;
  for (let o = fe; o + W <= form.length; o++) if (!held(o)) return null;
  const spans: Array<[number, number]> = [];
  if (a > 0) spans.push([0, a]);
  if (b > 0) spans.push([question.length - b, question.length]);
  return { open: a, close: b, spans };
}

/** Whether `bytes` are already in the response canonicalizer's form. */
function readUnderCanon(ctx: MindContext, bytes: Uint8Array): boolean {
  return ctx.canon !== null && bytesEqual(ctx.canon(bytes), bytes);
}

/** The ENTITY a slot holds: the longest stored context with continuations of
 *  its own (a thing the corpus knows) that covers the byte where the two forms
 *  part.  The slot of `raw` lies between its opening `[0, open)` and its close
 *  at `end`.
 *
 *  `Peter Jackson` is one; `converts sunlight into chemical energy`, the slot of
 *  `Explain how photosynthesis …`, is a description of the frame's own subject.
 *  THE FILLER IS WHAT DIFFERS, so it reaches past the opening: the `mother`
 *  inside a frame's own `grandmother` is frame.  It may open up to
 *  `chainReach(W)` bytes before the openings part — the reach of the write
 *  side's canonical chains; fillers that begin alike (`Princess Louise …`,
 *  `Princess Augusta …`) share their first word — and end up to one window into
 *  the close (a filler byte can sit in a window the question holds by chance:
 *  the `T` of `Taika` inside `as t` of `was the`).  It need not fill the slot:
 *  the record's `John V` is the question's `John V, Count Of Oldenburg`.  An
 *  exact run some deposit spelled whole is looked up first; a filler the record
 *  spells only under the response's equivalence (`3Rd Baron` for the stored
 *  `3rd Baron`) has no flat run of its own, and the canonical class is asked
 *  where the exact reading found nothing — or, for bytes already under the
 *  canon, for anything longer than it found. */
function slotEntity(
  ctx: MindContext,
  raw: Uint8Array,
  open: number,
  end: number,
  ownSpelling = false,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const reach = Math.min(raw.length, end + W - 1);
  const rows: Array<Array<[number, number]>> = [];
  for (let st = open; st >= Math.max(0, open - chainReach(W)); st--) {
    const row: Array<[number, number]> = [];
    for (let en = reach; en - st >= W && en > open; en--) row.push([st, en]);
    rows.push(row);
  }
  // A stored form in its own spelling holds its names exactly; only a
  // question is read under the response's equivalence.
  return longestEntity(ctx, raw, rows, !ownSpelling);
}

/** The LONGEST stored context with continuations among `rows` of spans of
 *  `raw` — each row ordered longest first, so a row is read only while it can
 *  still beat the best found.  A span must leave at least one window of `raw`
 *  outside it.  The exact reading is asked first (a flat probe before the
 *  fold); then, when `canonToo` and the response has an equivalence, the
 *  canonical class is asked where the exact reading found nothing — or, for
 *  bytes already under the canon, for anything longer that holds it: the
 *  question's `eric i of denmark` holds short exact runs (`mark`) inside the
 *  entity only its canonical class spells. */
function longestEntity(
  ctx: MindContext,
  raw: Uint8Array,
  rows: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  canonToo: boolean,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  let span: [number, number] | null = null;
  let id: number | null = null;
  const scan = (exact: boolean): void => {
    for (const row of rows) {
      for (const [st, en] of row) {
        if (span !== null && en - st <= span[1] - span[0]) break;
        if (st + raw.length - en < W) continue;
        if (exact && flatId(ctx, raw.subarray(st, en)) === null) continue;
        // A longer reading of the same entity holds the exact one.
        if (!exact && span !== null && (st > span[0] || en < span[1])) continue;
        const n = exact
          ? resolve(ctx, raw.subarray(st, en))
          : canonResolve(ctx, raw.subarray(st, en));
        if (n === null || !cachedHasNext(ctx, n, cache)) continue;
        [span, id] = [[st, en], n];
        break;
      }
    }
  };
  scan(true);
  if (
    canonToo && ctx.canon !== null &&
    (span === null || readUnderCanon(ctx, raw))
  ) {
    scan(false);
  }
  return span === null || id === null ? null : { span, id };
}

/** The entity at a slot's CLOSE: {@link slotEntity} read from the other
 *  boundary — the longest stored context with continuations that covers the
 *  last byte of the slot.  A description reads before its entity (`the
 *  paternal grandmother of Z`), so the entity is what differs at the close.
 *  It may run up to `chainReach(W)` bytes past the slot (names that end
 *  alike) and begin up to one window before it. */
function closingEntity(
  ctx: MindContext,
  raw: Uint8Array,
  open: number,
  end: number,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const first = Math.max(0, open - W + 1);
  const last = Math.min(raw.length, end + chainReach(W));
  const rows: Array<Array<[number, number]>> = [];
  for (let en = end; en <= last; en++) {
    const row: Array<[number, number]> = [];
    for (let st = first; en - st >= W && st < end; st++) row.push([st, en]);
    rows.push(row);
  }
  return longestEntity(ctx, raw, rows, true);
}

/** What `slotSteps` reads of a slot: its entity and the steps the rest of the
 *  slot applies to it, or an entity whose remainder determines nothing. */
type SlotReading =
  | { x: { span: [number, number]; id: number }; steps: Step[] }
  | { x: { span: [number, number]; id: number }; undetermined: true };

/** What a slot SAYS of its entity: the entity (the longest stored context
 *  with continuations covering the parting byte, `slotEntity`) and the steps
 *  the rest of the slot applies to it.  An entity that fills the slot, up to
 *  less than one window, takes none.  A remainder other forms hold around
 *  another entity is a DESCRIPTION, read off them (`describedSteps`: `Y's
 *  dad`, `the paternal grandmother of Z`).  Else a remainder that names one
 *  fact of the entity, witnessed by the slot's own material, is that step
 *  (`Eleanor of Aquitaine's father`); one that names several is
 *  `undetermined`; one that names none (`(1259–1321)` after `Blanche of
 *  Portugal`) only QUALIFIES an entity the slot opens with, and takes no step.
 *  An entity found only at the slot's close (`closingEntity`) leaves the
 *  forms parting on the remainder, which must then be read, or the slot is
 *  `undetermined`.  null: the slot holds no entity to read. */
function slotSteps(
  ctx: MindContext,
  bytes: Uint8Array,
  open: number,
  end: number,
  instance?: { frame: number },
): SlotReading | null {
  const W = ctx.space.maxGroup;
  const opening = slotEntity(ctx, bytes, open, end);
  const x = opening ?? closingEntity(ctx, bytes, open, end);
  if (x === null) return null;
  const said = Math.max(
    0,
    Math.min(end, x.span[1]) - Math.max(open, x.span[0]),
  );
  if (end - open - said < W) return { x, steps: [] };
  // AN INSTANCE SHARES MORE THAN IT DIFFERS.  A form whose slot says more
  // beyond its entity than the frame it shares with the question (`Who is Y's
  // paternal grandmother?` against `Who is the maternal grandfather of Z?`:
  // `Who is `·`?`, 8 bytes, against 23) is another question, not this one's
  // frame around another filler.
  if (instance !== undefined && end - open - said > instance.frame) {
    return null;
  }
  // The forms that hold the whole remainder read all of it; witnessing reads
  // a word of it (`father` in `Y's grandma on the father's side`) and is asked
  // only where no form does.
  const described = describedSteps(ctx, bytes, x, open, end);
  if (described !== null) return { x, steps: described };
  const slot = bytes.subarray(open, end);
  const nx = ctx.store.nextFirst(x.id, hubBound(ctx));
  const seen = witnessedEntry(ctx, x.id, nx, {
    bytes: slot,
    index: windowIndex(offsetCanon(ctx, slot), W),
  });
  const named = seen?.entry.named ?? null;
  // A remainder nothing reads QUALIFIES an entity the forms part on; where
  // they part on the remainder itself — the entity only at the slot's close —
  // they differ by more than a filler, and the slot determines nothing.
  if (named === null) {
    return opening === null ? { x, undetermined: true } : { x, steps: [] };
  }
  if (named.length !== 1) return { x, undetermined: true };
  // The step is the named fact's establishing context with the entity cut.
  const xb = read(ctx, x.id);
  for (const c of ctx.store.prevFirst(named[0], hubBound(ctx))) {
    if (c === x.id) continue;
    const step = stepAround(read(ctx, c, bytes.length + xb.length + 1), xb);
    if (step !== null) return { x, steps: [step] };
  }
  return { x, undetermined: true };
}

/** Whether `steps` begins with `head`, step for step, byte for byte. */
function startsWith(steps: Step[], head: Step[]): boolean {
  return head.length <= steps.length &&
    head.every((h, i) =>
      bytesEqual(h.prefix, steps[i].prefix) &&
      bytesEqual(h.suffix, steps[i].suffix)
    );
}

/** What a DESCRIPTION in a slot names — the sequence of steps it applies to
 *  its entity — read off the forms that hold the same description around
 *  another entity.  `Y's dad` is held by `Who is Z's dad?` (whose derivation
 *  from `Z` is `· father`) and by `Where was Z's dad born?` (`· father →
 *  · place of birth`): a description is applied first, nearest its entity, so
 *  what it names is the BEGINNING those derivations share: the shortest
 *  sequence two forms spell alike; with none, nothing is read.  The
 *  forms come from the description's rarest window (`siblingInstances`).
 *  Kept for the session by the description's bytes and the entity it leaves
 *  out. */
function describedSteps(
  ctx: MindContext,
  bytes: Uint8Array,
  x: { span: [number, number]; id: number },
  open: number,
  end: number,
): Step[] | null {
  const W = ctx.space.maxGroup;
  const s0 = Math.max(open, Math.min(x.span[0], end));
  const e0 = Math.min(end, Math.max(x.span[1], open));
  const before = offsetCanon(ctx, bytes.subarray(open, s0));
  const after = offsetCanon(ctx, bytes.subarray(e0, end));
  if (before.length + after.length < W) return null;
  const memo = derivationCache(ctx);
  const key = `d${x.id}:` + bytesKey(before, after);
  if (memo?.described.has(key)) return memo.described.get(key)!;
  const allowance = readAllowance(ctx);
  const cache = getStructCache(ctx);
  const spans: Array<[number, number]> = [];
  if (before.length > 0) spans.push([open, s0]);
  if (after.length > 0) spans.push([e0, end]);
  const bySeq = new Spellings<{ by: number[]; steps: Step[]; key: string }>();
  for (const f of siblingInstances(ctx, bytes, spans, allowance)) {
    if (heldWithin(ctx, f) || !cachedHasNext(ctx, f, cache)) continue;
    const raw = read(ctx, f);
    const fb = offsetCanon(ctx, raw);
    for (const z of entitiesBetween(ctx, raw, fb, before, after)) {
      if (z.id === x.id) continue;
      for (
        const [one, rest] of instanceSteps(
          ctx,
          f,
          z.id,
          instanceCap(fb.length),
          allowance,
        )
      ) {
        const steps = [one, ...(rest ?? [])];
        const k = bytesKey(...steps.flatMap((st) => [st.prefix, st.suffix]));
        bySeq.spell(k, f, () => ({ by: [], steps, key: k }));
      }
    }
  }
  // A description is applied first, nearest its entity: what it names is the
  // shortest sequence two forms agree on — when every other agreed sequence
  // CONTINUES it.  Agreement is unanimity, as it is for reference's
  // instances: two agreed readings that part ways make the description
  // ambiguous, and "shortest" is no evidence for either; it names nothing.
  const agreed = bySeq.agreed().sort((a, b) => a.steps.length - b.steps.length);
  let out: Step[] | null = null;
  if (
    agreed.length > 0 &&
    agreed.every((a) =>
      // The key is a prefix-free code of the steps, so one sequence
      // continues another exactly when its key opens with the other's.
      a.key.startsWith(agreed[0].key)
    )
  ) out = agreed[0].steps;
  memo?.described.set(key, out);
  return out;
}

/** THE RELATION, READ OFF ANOTHER INSTANCE — the exact tier's second reading,
 *  asked only when no establishing context of `id`'s continuations is
 *  witnessed outright.
 *
 *  `When was the director of film Jinpa born?` reaches `Pema Tseden`, whose
 *  date-of-birth fact is established by `Pema Tseden date of birth`: the
 *  question says `born`, the corpus says `date of birth`, and no window joins
 *  them.  What can join them is ANOTHER INSTANCE of the same question.  A
 *  stored context the question witnesses in every byte but ONE contiguous span
 *  (`When was Peter Jackson born?`, residue `Peter Jackson`) is the question's
 *  own frame around a different filler — a CO-INSTANCE.  Its continuation is
 *  established by other contexts too (`Peter Jackson date of birth`), and one
 *  that holds the filler is the relation spelled the way the corpus spells it.
 *  Put this node where the filler was and look the result up by content:
 *  `Pema Tseden date of birth` exists, and its continuation is named.
 *
 *  Nothing here is stored as a unit — not `born` ≈ `date of birth`, not the
 *  frame — and nothing is approximate: the co-instance is witnessed, the
 *  substitution is bytes, the target is an exact lookup that either exists
 *  with this node's continuation or does not.  A frame the question shares only
 *  partly (`Where was … born?` against `When was …`) leaves two residues and
 *  is no co-instance.
 *
 *  BOUNDED: the frames are a property of the question and are read once per
 *  question (`relationFrames`); co-instances are proposed by the edge-bearing
 *  ancestors of its windows (`edgeAncestors`, the climb's own memoised reach;
 *  a saturated window proposes nothing), rarest first, at most `allowance` of
 *  them, each read once.  A node pays one exact lookup per frame. */
function byCoInstance(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
  formCap: number,
  allowance: number,
): AskedEntry {
  const none: AskedEntry = { named: null, spans: new Map() };
  const frames = relationFrames(ctx, asked, allowance).filter((fr) =>
    fr.then === undefined
  );
  // A DERIVATION is the question's, not the walk's: its steps are read off the
  // whole question once, and each step is offered only where the derivation
  // stands (below) — so the material a product has already said does not
  // withhold the second step the way it withholds a frame said twice.
  const whole = ctx._edgeAsked;
  const chains = whole === null
    ? []
    : relationFrames(ctx, whole, allowance).filter((fr) =>
      fr.then !== undefined
    );
  if (frames.length === 0 && chains.length === 0) return none;
  const node = read(ctx, id, formCap);
  // What names each continuation: the question material of the strongest
  // frame naming it.
  const strength = new Map<number, number>();
  const spans = new Map<number, Array<[number, number]>>();
  const via = new Map<number, { q: number; t: number; chain: boolean }>();
  const named: Array<{ n: number; bytes: number; by: number[] }> = [];
  const credit = (
    fr: RelationFrame,
    t: number,
    chain: boolean,
    cond?: Map<string, Step>,
    direct = false,
  ): void => {
    const bytes = spanBytes(fr.spans);
    for (const n of direct ? [t] : capped(ctx, t, allowance)) {
      if (!nx.includes(n)) continue;
      // A step the derivation says more of names only a fact holding an
      // entity that is what every instance's was.
      if (cond !== undefined && cond.size > 0) {
        const { fact, held } = entitiesIn(ctx, n);
        if (
          !held.some((h) =>
            h.id !== id &&
            satisfies(ctx, fact.subarray(h.span[0], h.span[1]), cond)
          )
        ) {
          if (ctx.meter) ctx.meter.conditionWithheld++;
          continue;
        }
      }
      named.push({ n, bytes, by: fr.by });
      if (bytes > (strength.get(n) ?? -1)) {
        strength.set(n, bytes);
        spans.set(n, fr.spans);
        via.set(n, { q: fr.by[0], t, chain });
      }
    }
  };
  // A step names at this node by the one ladder (`stepAt`).
  const reach = (
    step: Step,
    fr: RelationFrame,
    chain: boolean,
    cond?: Map<string, Step>,
  ): boolean => {
    const r = stepAt(ctx, step, { id, bytes: node }, () => nx);
    if (r === null) return false;
    if ("context" in r) credit(fr, r.context, chain, cond);
    else for (const n of r.facts) credit(fr, n, chain, cond, true);
    return true;
  };
  for (const fr of frames) if (fr.not !== id) reach(fr, fr, false);
  for (const fr of chains) {
    // The FIRST step applies to the thing the question names — its own filler,
    // resolved — and step i+1 only to an entity the replay of steps 1..i from
    // that same thing reaches: the derivation is followed in order, from where
    // the question stands, or not at all.
    const x = resolve(ctx, fr.filler!);
    if (x === null) continue;
    const all: Step[] = [fr, ...fr.then!];
    let i = x === id ? 0 : -1;
    if (i < 0) {
      fr.replay ??= replayOf(ctx, x, all, formCap, allowance, fr.cond);
      i = fr.replay.findIndex((reached) => reached.has(id)) + 1;
      if (i === 0) continue;
    }
    reach(all[i], fr, true, fr.cond?.[i]);
  }
  // ONE MEASURE.  The frames naming a continuation rank by the question
  // material they share — the measure witnessing is ranked by — so `· father`,
  // which a partial frame of 8 bytes spells, does not tie with the 36-byte
  // derivation that spells `· mother` at the same node; the strongest names.
  const top = Math.max(-1, ...named.map((x) => x.bytes));
  const tier = named.filter((x) => x.bytes === top);
  const best = nx.filter((n) => tier.some((x) => x.n === n));
  const most = new Set(tier.flatMap((x) => x.by)).size;
  if (best.length === 0) return none;
  const first = via.get(best[0]);
  if (ctx.meter) {
    ctx.meter.coInstanceNamings++;
    if (first?.chain) ctx.meter.chainNamings++;
  }
  if (ctx.trace && first !== undefined) {
    ctx.trace.step(
      "askedByCoInstance",
      [
        rItemShort(ctx, id, "node"),
        rItemShort(ctx, first.q, "co-instance"),
        rItemShort(ctx, first.t, "asked"),
      ],
      best.map((n) => rItemShort(ctx, n, "named")),
      `${nx.length} continuations — no establishing context is witnessed; ` +
        `${most} co-instance(s) of the question carry the ` +
        `${first.chain ? "derivation's step" : "relation"} to ` +
        `${best.length === 1 ? "one" : best.length} of them`,
    );
  }
  const evidence = new Map<number, Array<[number, number]>>();
  for (const n of best) evidence.set(n, spans.get(n) ?? []);
  return { named: best, spans: evidence };
}

/** One RELATION FRAME read off a co-instance: an establishing context of the
 *  co-instance's continuation with the filler cut out (`Peter Jackson place
 *  of birth` → `` + · + ` place of birth`).  Any node put in the gap spells
 *  that node's context for the same relation.
 *
 *  A DERIVATION FRAME carries a second step (`then`): the co-instance's
 *  continuation is reached from its filler in two hops that meet at an entity
 *  (`Who is the paternal grandmother of Z?` → `The mother of Y is W.`, where
 *  `Z father` leads to `The father of Z is Y.` and `Y mother` to the answer),
 *  so the relation is the pair `· father`, `· mother`, followed in order from
 *  the question's own filler (`filler`). */
interface RelationFrame extends Step {
  /** The co-instances that spell the relation this way (first one traced). */
  by: number[];
  spans: Array<[number, number]>;
  /** The steps after the first, in order (a derivation of any length). */
  then?: Step[];
  filler?: Uint8Array;
  /** An entity a one-step relation does not apply at: the question slot's,
   *  when what the slot says of it determines nothing. */
  not?: number;
  /** Per position, the entities the replay from `filler` reaches. */
  replay?: Array<Set<number>>;
  /** Per position (the entity after step i), the facts EVERY instance's entity
   *  there holds, spelled with the entity cut out — what the derivation says
   *  of the entities it stands on, not only how it leaves them. */
  cond?: Array<Map<string, Step>>;
  /** Per position, the ledger `cond` is read from. */
  held: HeldByAll[];
}

/** Whether other instances of the question carry a relation — a frame two
 *  co-instances spell alike — once the consensus climb has shown its points.
 *  It is the one piece of a question's evidence the climb adds: a reading made
 *  before it is stale only where this holds (pipeline.ts, `runOf`). */
export function readsOffInstances(ctx: MindContext): boolean {
  const whole = ctx._edgeAsked;
  if (whole === null || whole.points === undefined) return false;
  return relationFrames(ctx, whole, readAllowance(ctx)).length > 0;
}

/** THE POINTS THE QUESTION HOLDS OTHERWISE THAN BYTE FOR BYTE.  Recognition
 *  matches bytes, so two spellings of a stored form are no site of it.  The
 *  consensus climb PROPOSES the form (its points), and the question's bytes
 *  DECIDE, by one of two readings:
 *
 *  - UNDER THE EQUIVALENCE — `Man At Bath` (2Wiki title-cases its questions)
 *    for the stored `Man at Bath`: the canonical question contains the point's
 *    canonical spelling (a canonicalizer that keeps offsets), at that span;
 *  - WITH ONE SPAN LEFT OUT (`leftOut`) — `Frances Carpenter` for the stored
 *    `Frances Aretta Carpenter`, an exchange asked without one of its words
 *    or one of its bytes: the question writes the form's opening and its
 *    close one after the other.  Every byte the question spells there is the
 *    form's, so nothing is claimed that the question does not witness; what
 *    it leaves out names the form only where the corpus does not tell that
 *    position apart (`discriminates`, over the response's proposals) and no
 *    other proposed form holds what the question writes there byte for byte
 *    (the exact reading stands, tempting-but-wrong 12).
 *
 *  A point the question spells byte for byte is recognition's, not this
 *  reading's.  Only once the climb has run; at least `minLen` bytes held. */
export function heldPoints(
  ctx: MindContext,
  minLen: number,
): Array<{ start: number; end: number; payload: number; leftOut?: true }> {
  return ctx.meter
    ? ctx.meter.timeSync("heldPoints", () => heldPointsOf(ctx, minLen))
    : heldPointsOf(ctx, minLen);
}

/** One reading per climb: the points are an array the climb hands over once
 *  per response, and the cover, the instance reading and the pipeline ask the
 *  same question of it (3.5 times per question on the 900). */
const heldPointsMemo = new LifeMemo<
  Map<
    number,
    {
      canon: (b: Uint8Array) => Uint8Array;
      raw: Uint8Array;
      out: Array<
        { start: number; end: number; payload: number; leftOut?: true }
      >;
    }
  >
>(() => new Map());

function heldPointsOf(
  ctx: MindContext,
  minLen: number,
): Array<{ start: number; end: number; payload: number; leftOut?: true }> {
  const asked = ctx._edgeAsked;
  if (asked === null || asked.points === undefined) return [];
  const canon = ctx.canon ?? same;
  const memo = heldPointsMemo.of(asked.points);
  const hit = memo.get(minLen);
  if (hit !== undefined && hit.canon === canon && hit.raw === asked.raw) {
    return hit.out;
  }
  const out: Array<
    { start: number; end: number; payload: number; leftOut?: true }
  > = [];
  memo.set(minLen, { canon, raw: asked.raw, out });
  const short: Array<{
    start: number;
    end: number;
    payload: number;
    leftOut: true;
    form: Uint8Array;
    note: string;
  }> = [];
  const W = ctx.space.maxGroup;
  // A form with a span left out is at most twice what the question holds of
  // it (`leftOut`): the instance scale.
  const cap = instanceCap(asked.bytes.length);
  for (const id of asked.points) {
    // The length decides most points, and the store sums it under the cap
    // (memoised once exact): no bytes are rebuilt for a point too short or
    // too long to be held.
    const len = ctx.store.contentLen(id, cap);
    if (len < minLen || len >= cap) continue;
    const raw = read(ctx, id, cap);
    if (raw.length < minLen || raw.length >= cap) continue;
    const form = canon(raw);
    if (form.length !== raw.length) continue;
    const at = raw.length < asked.bytes.length
      ? indexOf(asked.bytes, form, 0)
      : -1;
    if (at >= 0) {
      if (
        ctx.canon !== null &&
        !bytesEqual(asked.raw.subarray(at, at + raw.length), raw)
      ) out.push({ start: at, end: at + raw.length, payload: id });
      continue;
    }
    const lo = leftOut(asked.bytes, form, W);
    if (lo === null || lo.end - lo.start < minLen) continue;
    // Another form that opens and closes so, around something else, and
    // leads elsewhere, tells the position apart: the question names neither.
    if (
      discriminates(ctx, raw, lo.open, raw.length - lo.close, id, [
        ...asked.points,
        ...(asked.forms ?? []),
        ...framedAlike(ctx, raw, lo),
      ])
    ) continue;
    short.push({
      start: lo.start,
      end: lo.end,
      payload: id,
      leftOut: true,
      form,
      note: `the question writes this form's opening (${lo.open} bytes) and ` +
        `its close (${lo.close}) with ${
          raw.length - lo.open - lo.close
        } left out between, and no other proposed form tells that position apart`,
    });
  }
  // TWO FORMS THE SAME BYTES ARE SHORT FOR, leading to different things, name
  // neither: `Frances Carpenter` is `Frances Aretta Carpenter` without her
  // middle name and `Frances Carpenter Jr.` without his suffix.  (A form held
  // over MORE of the question is another matter — an exchange and the same
  // exchange a turn longer — and the composition weighs the two.)
  const leads = (id: number) => ctx.store.nextFirst(id, hubBound(ctx));
  for (const h of short) {
    const mine = new Set(leads(h.payload));
    if (
      short.some((o) =>
        o.payload !== h.payload && o.start === h.start && o.end === h.end &&
        !leads(o.payload).some((n) => mine.has(n))
      )
    ) continue;
    // …and so does a proposed form that holds what the question writes there
    // byte for byte (a `Frances Carpenter` of the corpus's own, or a longer
    // name that opens so): the exact reading found the bytes elsewhere, and
    // what was left out cannot say which is meant (tempting-but-wrong 12).
    // Unless that form holds this very one too: then it is this form written
    // on, and what the question writes is this form's inside it.
    const written = asked.bytes.subarray(h.start, h.end);
    if (
      [...asked.points, ...(asked.forms ?? [])].some((p) => {
        if (p === h.payload || !ctx.store.hasNext(p)) return false;
        if (short.some((o) => o.payload === p)) return false;
        const other = canon(read(ctx, p, cap));
        return indexOf(other, written, 0) >= 0 &&
          indexOf(other, h.form, 0) < 0;
      })
    ) continue;
    if (ctx.meter) ctx.meter.heldLeftOut++;
    ctx.trace?.step(
      "heldLeftOut",
      [rItemShort(ctx, h.payload, "point")],
      [{
        text: decodeText(asked.raw.subarray(h.start, h.end)),
        node: h.payload,
        role: "held",
        span: [h.start, h.end],
      }],
      h.note,
    );
    out.push({
      start: h.start,
      end: h.end,
      payload: h.payload,
      leftOut: true,
    });
  }
  return out;
}
const same = (b: Uint8Array): Uint8Array => b;

/** WHETHER A FORM IS THE QUESTION WITH ONE SPAN LEFT OUT, AT A POSITION THE
 *  CORPUS TELLS APART — the refusal {@link heldPoints} makes, asked of one
 *  form: the question writes its opening and its close (`leftOut`), and
 *  another of `proposals` opens and closes alike around something else and
 *  leads elsewhere (`discriminates`).  The question names neither, whoever
 *  proposes one of them. */
export function omissionToldApart(
  ctx: MindContext,
  id: number,
  proposals: readonly number[],
): boolean {
  const asked = ctx._edgeAsked;
  if (asked === null) return false;
  const cap = instanceCap(asked.bytes.length);
  const raw = read(ctx, id, cap);
  if (raw.length >= cap) return false;
  const form = (ctx.canon ?? same)(raw);
  if (form.length !== raw.length) return false;
  const lo = leftOut(asked.bytes, form, ctx.space.maxGroup);
  if (lo === null) return false;
  return discriminates(
    ctx,
    raw,
    lo.open,
    raw.length - lo.close,
    id,
    [...proposals, ...framedAlike(ctx, raw, lo)],
  );
}

/** The forms the windows of `raw`'s opening and close reach: whatever opens and
 *  closes as it does holds every one of them, so the first window that climbs to
 *  its end reaches them all, and past the hub bound they are a sample.  Neither
 *  votes nor vectors need propose a form for it to tell a position apart. */
function framedAlike(
  ctx: MindContext,
  raw: Uint8Array,
  { open, close }: { open: number; close: number },
): Iterable<number> {
  const W = ctx.space.maxGroup;
  const reached = new Set<number>();
  for (const [o, id] of windowIds(ctx, raw)) {
    if (o + W > open && o < raw.length - close) continue;
    const { roots, saturated } = edgeAncestors(ctx, id, corpusN(ctx));
    if (!saturated) return roots;
    for (const r of roots) reached.add(r);
    if (reached.size > hubBound(ctx)) break;
  }
  return reached;
}

/** WHERE `q` HOLDS `form` WITH ONE SPAN LEFT OUT: the form's opening and its
 *  close, each at least one window, written one after the other — `Frances
 *  Carpenter` for the stored `Frances Aretta Carpenter`, a learnt exchange
 *  asked without one of its words.  What is held must be most of the form
 *  (`dominates`): less, and the question spells two of its pieces, not it.
 *  What the question goes on to write for a window more is not left out.  The
 *  longest opening is read first, then the longest close after it. */
function leftOut(
  q: Uint8Array,
  form: Uint8Array,
  W: number,
): { start: number; end: number; open: number; close: number } | null {
  const L = form.length;
  if (L < 2 * W + 1) return null;
  const head = form.subarray(0, W);
  for (let at = indexOf(q, head, 0); at >= 0; at = indexOf(q, head, at + 1)) {
    let open = W;
    while (open < L - 1 && q[at + open] === form[open]) open++;
    const written = open;
    for (; open >= W; open--) {
      const most = Math.min(L - open - 1, q.length - at - open);
      // A close shorter than one window is no evidence of the form's close —
      // unless what is left out is itself within one window, the tolerance
      // a site has everywhere: the form's last mark, a
      // letter of its last word.
      for (let close = most; close >= 0; close--) {
        if (close < W && L - open - close > W) break;
        // …and with no close at all, only where the question ends too: what
        // it writes on stands in the left-out bytes' place, and that is
        // another thing said there (`the answer is 2+2` for `the answer is
        // 4`), not the form with its end left out.
        if (close === 0 && at + open !== q.length) break;
        if (close > 0 && q[at + open + close - 1] !== form[L - 1]) continue;
        if (
          !bytesEqual(
            q.subarray(at + open, at + open + close),
            form.subarray(L - close),
          )
        ) continue;
        if (!dominates(open + close, L)) break;
        if (written >= open + close + W) break;
        return { start: at, end: at + open + close, open, close };
      }
    }
  }
  return null;
}

/** ONE INVENTORY.  The forms proposed as instances of the question: the
 *  climb's points and the response's resonance inventory — the forms
 *  `reference` reads as instances (`Precomputed.frames`) — taken alternately,
 *  each most corroborated first, forms that lead somewhere only, at most
 *  `chainReach(W)` of them: the exact tier's own floor.  Reading only the
 *  points missed co-instances the resonance ranked (measured: +7/−0 answers
 *  over three 2Wiki fixtures, grandparent derivations above all). */
function instanceProposals(
  ctx: MindContext,
  whole: { points?: readonly number[]; forms?: readonly number[] },
  allowance: number,
  cache: StructCache | null,
): number[] {
  const budget = Math.min(allowance, chainReach(ctx.space.maxGroup));
  const sources = [whole.points ?? [], whole.forms ?? []].map((xs) =>
    xs.filter((c) => cachedHasNext(ctx, c, cache))
  );
  const proposals: number[] = [];
  const taken = new Set<number>();
  for (
    let i = 0;
    proposals.length < budget && sources.some((xs) => i < xs.length);
    i++
  ) {
    for (const xs of sources) {
      const c = xs[i];
      if (c === undefined || taken.has(c) || proposals.length >= budget) {
        continue;
      }
      taken.add(c);
      proposals.push(c);
    }
  }
  return proposals;
}

/** The relation frames the question's co-instances carry — a property of the
 *  QUESTION, not of the node asked about, so it is read once per question
 *  (and once per walk material) and every node only pays the exact lookups.
 *  A question the corpus holds verbatim is its own instance and reads none. */
function relationFrames(
  ctx: MindContext,
  asked: { bytes: Uint8Array; index: WindowIndex },
  allowance: number,
): RelationFrame[] {
  // A co-instance is the question's frame around ONE other filler, so it is
  // read at most to twice the question's length.
  const formCap = instanceCap(asked.bytes.length);
  const hit = frameMemo.peek(asked);
  if (hit !== undefined && !ctx.trace) return hit;
  const whole = ctx._edgeAsked;
  // THE PROPOSALS ARE THE RESPONSE'S INVENTORY (`instanceProposals`): the
  // climb's points with the resonance inventory, so the tier climbs nothing of
  // its own.  Before the climb has run there is nothing to read, and nothing is
  // remembered: a later ask, after the climb, reads them.
  const points = whole?.points;
  if (points === undefined) return [];
  const frames: RelationFrame[] = [];
  frameMemo.put(asked, frames);
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  // What a form says as an instance does not depend on the material it is
  // read against — only whether its frame is held does — so the reading of
  // each form (its bytes, filler and relations) is kept on the question
  // (`instanceBook`) and every later material pays only the frame check.
  const book = instanceBook(whole!);
  // The question's own entity between a frame — read by the rule that reads
  // an instance's, once per frame.
  // What the question's own slot says between a frame — read by the rule an
  // instance's is, once per frame.
  const slotAt = (
    co: { open: number; close: number },
  ): SlotReading | null => {
    const at = `${co.open}:${co.close}`;
    let x = book.entity.get(at);
    if (x === undefined) {
      x = slotSteps(ctx, asked.bytes, co.open, asked.bytes.length - co.close);
      book.entity.set(at, x);
    }
    return x;
  };
  const spelled = new Spellings<RelationFrame>();
  const spell = (
    q: number,
    co: { spans: Array<[number, number]>; open: number; close: number },
    step: Step,
    then: Step[] | undefined,
    tos: Array<Step["to"]>,
  ): void => {
    // THE QUESTION'S DERIVATION is what its slot says of its entity, then what
    // the frame says: `Where was the paternal grandmother of Z born?` is
    // `· father → · mother` (the description, read off the forms that hold it)
    // then `· place of birth` (the frame, read off its instances), followed in
    // order from Z.  A frame whose slot says nothing is a relation any node may
    // take; anything longer starts at the slot's entity.
    // A slot whose remainder determines nothing leaves a one-step relation
    // to any node but its own entity (`Where was the maternal great-grandmother
    // of Z born?` is not about Z's birth); one with no entity to read leaves it
    // to any node.
    const read_ = slotAt(co);
    const not = read_ !== null && "undetermined" in read_
      ? read_.x.id
      : undefined;
    const said = read_ === null || "undetermined" in read_ ? null : read_;
    if (said === null && then !== undefined) return;
    const all = [...(said?.steps ?? []), step, ...(then ?? [])];
    let key = bytesKey(...all.flatMap((t) => [t.prefix, t.suffix]));
    if (not !== undefined) key += `|not:${not}`;
    // WHAT THE DERIVATION SAYS OF THE ENTITIES IT STANDS ON (`HeldByAll`):
    // the entity after each step, where the instance stood on it.
    const at = said?.steps.length ?? 0;
    const to = all.slice(0, -1).map((_, i) => i < at ? undefined : tos[i - at]);
    const fr = spelled.spell(key, q, () => {
      const made: RelationFrame = {
        by: [],
        ...all[0],
        spans: co.spans,
        held: to.map(() => new HeldByAll(ctx)),
      };
      if (not !== undefined) made.not = not;
      if (all.length > 1) {
        made.then = all.slice(1);
        made.filler = asked.bytes.subarray(said!.x.span[0], said!.x.span[1]);
      }
      return made;
    });
    fr.held.forEach((h, i) => h.add(q, to[i]));
  };
  // The FRAME's relation is what follows what the slot already said: an
  // instance whose derivation does not begin with its slot's steps reads
  // nothing, and one whose slot says it all asks for the entity it names.
  const spellSteps = (
    q: number,
    co: { spans: Array<[number, number]>; open: number; close: number },
    said: Step[],
    steps: Array<[Step, Step[] | undefined]>,
  ): void => {
    for (const [one, two] of steps) {
      const all = [one, ...(two ?? [])];
      if (!startsWith(all, said)) continue;
      const own = all.slice(said.length);
      if (own.length === 0) continue;
      spell(
        q,
        co,
        own[0],
        own.length > 1 ? own.slice(1) : undefined,
        own.slice(0, -1).map((st) => st.to),
      );
    }
  };
  const seen = new Set<number>();
  // The instances read with a filler, and whether their derivation reached
  // the node they are answered with.
  const instances: Array<{
    q: number;
    co: { spans: Array<[number, number]>; open: number; close: number };
    filler: { id: number; said: Step[] };
    reached: boolean;
  }> = [];
  let frame: Array<[number, number]> | null = null;
  let frameSize = 0;
  // Whether `q` shares a frame with the question — what the question-entity
  // fallback asks of its siblings — whether or not its slot then reads as an
  // instance's.
  const consider = (q: number): boolean => {
    if (seen.has(q)) return false;
    seen.add(q);
    const read_ = bookInstance(ctx, book, q, formCap, asked);
    if (read_ === null) return false;
    const { r, co } = read_;
    // What the instance's slot SAYS of its entity, by the question's rule:
    // `Where was Y's dad born?` applies `· father` to Y before the frame does.
    if (r.filler === undefined) {
      const said = slotSteps(ctx, r.raw, co.open, r.raw.length - co.close, {
        frame: co.open + co.close,
      });
      r.filler = said === null || "undetermined" in said
        ? null
        : { id: said.x.id, span: said.x.span, said: said.steps };
    }
    if (r.filler === null) return true;
    // The most specific frame shown — the longest — leads to the siblings.
    const size = co.open + co.close;
    if (frame === null || size > frameSize) {
      [frame, frameSize] = [co.spans, size];
    }
    r.steps ??= instanceSteps(
      ctx,
      q,
      r.filler.id,
      formCap,
      allowance,
    );
    instances.push({ q, co, filler: r.filler, reached: r.steps.length > 0 });
    spellSteps(q, co, r.filler.said, r.steps);
    return true;
  };
  const proposals = instanceProposals(ctx, whole!, allowance, cache);
  for (const q of proposals) consider(q);
  // ONE REGION VOTES FOR ONE CONTEXT, so the climb's points hold one instance
  // of a frame that several instances share.  The siblings are what the
  // frame's rarest window reaches — the climb's own memoised reach — read only
  // once a co-instance has shown what the frame is, and once per question.
  // A frame shared past the hub bound is read by a sample (`siblingInstances`):
  // the instances that make a frame a frame are common by construction.
  if (frame !== null) {
    // The question's own frame decides them; a later material — fewer windows
    // held, a narrower frame — reads the question's.
    const siblings = book.siblings ??
      siblingInstances(
        ctx,
        asked.bytes,
        frame,
        allowance,
        !spelled.anyAgreed(),
      );
    if (asked === whole) book.siblings = siblings;
    // Read past a hub, the siblings are a sample: read until two instances
    // agree, and refuted — as the question's own frame is below — when the
    // first `chainReach(W)` show no instance at all.
    const past = pastHub.has(siblings);
    let shownPast = false, triedPast = 0;
    for (const q of siblings) {
      if (past && spelled.anyAgreed()) break;
      if (past && !shownPast && triedPast >= chainReach(W)) break;
      if (seen.has(q)) continue;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      triedPast++;
      if (consider(q)) shownPast = true;
    }
  }
  // THE QUESTION'S OWN ENTITY SHOWS ITS FRAME where no two co-instances
  // agree.  The climb's points hold the thing the question names (`Ingegerd
  // Olofsdotter`) even when they hold no instances of what it asks; what the question
  // says around it is the frame to read siblings by.  It is a hypothesis, not
  // a frame a co-instance has shown, so it is refuted as soon as it shows
  // nothing: when the first `chainReach(W)` siblings hold no co-instance —
  // the exact tier's own floor — the rest are not read (on the trained store a
  // question's frame reached hundreds of contexts and no instance).
  if (!spelled.anyAgreed()) {
    if (book.held === undefined && asked === whole) {
      const x = heldEntity(ctx, asked.bytes);
      book.held = x === null ? [] : siblingInstances(
        ctx,
        asked.bytes,
        [[0, x[0]], [x[1], asked.bytes.length]],
        allowance,
        true,
      );
    }
    let shown = false;
    let tried = 0;
    const pastH = book.held !== undefined && pastHub.has(book.held);
    for (const q of book.held ?? []) {
      if (!shown && tried >= chainReach(W)) break;
      if (pastH && spelled.anyAgreed()) break;
      if (seen.has(q)) continue;
      tried++;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      if (consider(q)) shown = true;
    }
  }
  // ONE FACT, TWO SPELLINGS.  An instance answered `Y was born in P.` whose
  // filler's context establishes `The place of birth of Y is P.` holds one
  // fact as two nodes.  The instances read are a cohort: each continuation,
  // its filler cut out, holds what every one shares there (the frame) and what
  // differs (its answer, `P`).  A fact the filler's shortest derivation
  // reaches holding that answer exactly — the arrival a question about two
  // things reads too (`pathToFact`) — RESTATES it.  Two readings follow, each
  // only where the exact one leaves the question:
  //   - no instance's own node named a relation: the restatement's
  //     establishing contexts spell it, as the corpus files it;
  //   - one did: the restatement spells the relation as a FACT, so a node no
  //     context states it of is named by its fact so spelled (`X was born in
  //     W.`), where the frame's lookup finds nothing.
  // A RESTATEMENT IS INFERRED, NOT FILED: shared participants also witness a
  // relation that only coincides (born and living in one place).  So each
  // reading is contested by the cohort: an instance whose filler holds the
  // relation, and no fact of it holding its answer, is a counterexample (read
  // whole: a capped read concludes nothing); a cohort that leaves two
  // relations standing cannot tell which its answers are, and names none.
  let restated: RelationFrame[] | undefined;
  const exact = spelled.anyAgreed();
  // The cohort and its restatements — read only when a reading needs them.
  let cohortMemo: ReturnType<typeof readCohort> | undefined;
  const readCohort = () => {
    const bound = hubBound(ctx);
    const cut = instances.flatMap((u) => {
      const filler = read(ctx, u.filler.id, formCap);
      return ctx.store.nextFirst(u.q, W).flatMap((f) => {
        const s = stepAround(read(ctx, f, formCap + 1), filler);
        return s === null ? [] : [{ u, f, filler, s }];
      });
    });
    const cohort = cut.flatMap((c) => {
      const others = cut.filter((o) => o.u.q !== c.u.q);
      const answer = (["prefix", "suffix"] as const).flatMap((side) => {
        const a = c.s[side];
        // What the WHOLE cohort shares at an end is its frame, however
        // short: the `.` every answer closes with is no part of `P`, which a
        // spelling opening with the answer (`P is the birthplace of Y.`)
        // never follows with it.
        const at = pastShared(a, others.map((o) => o.s[side]), W, 1);
        return at === null ? [] : [a.subarray(at[0], a.length - at[1])];
      });
      if (answer.length === 0) return [];
      if (ctx.meter) ctx.meter.answerArrivals++;
      const facts = ctx.store.nextFirst(c.u.filler.id, bound);
      return [{ ...c, answer, facts: facts.length < bound ? facts : null }];
    });
    // Whether the cohort contradicts a relation (`refutes`): `factsAt` reads
    // what it yields at an instance's filler — null where it holds none.
    const refuted = (
      factsAt: (c: (typeof cohort)[number]) => number[] | null,
    ): boolean =>
      cohort.some((c) =>
        refutes(factsAt(c), (g) => holdsAnswer(ctx, g, c.answer, formCap))
      );
    return { cohort, refuted };
  };
  const cohortRead = () => (cohortMemo ??= readCohort());
  if (instances.length > 1 && !exact && instances.some((u) => !u.reached)) {
    const { cohort, refuted } = cohortRead();
    for (const c of cohort) {
      if (c.u.reached) continue;
      // The ARRIVAL BY THE ANSWER a two-thing reading reads too
      // (`pathToFact`): the shortest derivation from the thing to a fact
      // holding what the instance answers.
      spellSteps(
        c.u.q,
        c.u.co,
        c.u.filler.said,
        pathToFact(
          ctx,
          c.u.filler.id,
          c.filler,
          (g) => g !== c.f && holdsAnswer(ctx, g, c.answer, formCap),
          allowance,
          formCap,
          c.u.q,
        ).map(({ steps: [one, ...rest] }): [Step, Step[] | undefined] => [
          one,
          rest.length > 0 ? rest : undefined,
        ]),
      );
    }
    const standing = spelled.agreed().filter((fr) =>
      fr.then !== undefined ||
      !refuted((c) => {
        // What the relation yields at the member's thing, by the one ladder.
        const r = stepAt(
          ctx,
          fr,
          { id: c.u.filler.id, bytes: c.filler },
          () => c.facts ?? [],
        );
        if (r === null) return null;
        const fs = "context" in r
          ? ctx.store.nextFirst(r.context, allowance)
          : r.facts;
        return fs.length < allowance ? fs : null;
      })
    );
    restated = standing.length === 1 ? standing : [];
  }
  const one = spelled.agreed().filter((fr) => fr.then === undefined);
  if (exact && instances.length > 1 && one.length === 1) {
    // Read only when a node's frame lookup and fact both find nothing.
    let as: AnswerFrame | null | undefined;
    one[0].restated = () =>
      as ??= restatedSpelling(
        ctx,
        cohortRead().cohort.flatMap((c) =>
          c.u.reached && c.answer.length === 1
            ? [{
              q: c.u.q,
              stand: c.filler,
              value: c.answer[0],
              facts: c.facts,
              own: [c.f],
            }]
            : []
        ),
        formCap,
      );
  }
  // ONE INSTANCE AGREES WITH NOTHING.  A relation is read off the corpus only
  // where two co-instances spell it the same way — the agreement `reference`
  // demands of a frame (AGREEMENT), for the same reason: a single
  // coincidental alignment is not evidence of what the frame means.  Measured
  // on the trained store, long dialogue turns proposed hundreds of one-off
  // "frames", each an exact lookup for every node asked about.
  for (const fr of spelled.all.values()) {
    if (fr.held.every((h) => h.facts() !== null)) {
      fr.cond = fr.held.map((h) => h.facts()!);
    }
  }
  frames.push(...(restated ?? spelled.agreed()));
  if (ctx.trace && seen.size > 0) {
    const show = (fr: RelationFrame): string =>
      `${decodeText(fr.prefix)}·${decodeText(fr.suffix)}` +
      (fr.then ?? []).map((t) =>
        ` → ${decodeText(t.prefix)}·${decodeText(t.suffix)}`
      ).join("") +
      ` (${fr.by.length})` +
      (fr.cond ?? []).map((m, i) =>
        m.size === 0
          ? ""
          : ` [${i + 1}: ${
            [...m.values()].map((c) =>
              `${decodeText(c.prefix)}·${decodeText(c.suffix)}`
            ).join(", ")
          }]`
      ).join("");
    ctx.trace.step(
      "relationFrames",
      [...new Set([...spelled.all.values()].flatMap((fr) => fr.by))].map((q) =>
        rItemShort(ctx, q, "co-instance")
      ),
      [],
      `${seen.size} form(s) read; frames ${
        [...spelled.all.values()].map(show).join("; ")
      } — ${frames.length} spelled alike by two or more` +
        (restated === undefined
          ? ""
          : `, read by the answer where no instance reached its own node ` +
            `(${spelled.agreed().length} agreed, ${restated.length} named: ` +
            `a relation stands if no instance contradicts it, and alone)`),
    );
  }
  return frames;
}

/** Where a continuation's answer lies past what every other instance's
 *  continuation shares with it at its two ends (the frame), as the lengths
 *  `[before, after]` to cut — or null when less than one window is left.
 *  A shared end shorter than `floor` is no frame: between two answers a
 *  letter shared by chance (`…way.`, `…bury.`) stays theirs. */
function pastShared(
  a: Uint8Array,
  others: Uint8Array[],
  W: number,
  floor = W,
): [number, number] | null {
  let pre = a.length, suf = a.length;
  for (const o of others) {
    const [i, j] = sharedEnds(a, o);
    pre = Math.min(pre, i);
    suf = Math.min(suf, j);
  }
  if (pre < floor) pre = 0;
  if (suf < floor) suf = 0;
  return pre + suf < a.length && a.length - pre - suf >= W ? [pre, suf] : null;
}

/** PARTIAL COMPLETENESS, the one counterexample of every reading off a
 *  population: a member refutes a relation that applies to it — yields
 *  `facts`, read whole (null: unread or not applying) — when none of them
 *  holds its own answer.  An empty or capped read concludes nothing. */
function refutes(
  facts: number[] | null,
  holds: (g: number) => boolean,
): boolean {
  return facts !== null && facts.length > 0 && !facts.some(holds);
}

/** Where fact bytes `gb` hold an answer piece, exactly under the response's
 *  equivalence (`offsetCanon`, so the offset is the raw bytes' too); -1 when
 *  they do not. */
function answerAt(ctx: MindContext, gb: Uint8Array, piece: Uint8Array): number {
  return indexOf(offsetCanon(ctx, gb), offsetCanon(ctx, piece), 0);
}

/** Whether fact `g` holds every piece of an instance's answer. */
function holdsAnswer(
  ctx: MindContext,
  g: number,
  answer: Uint8Array[],
  formCap: number,
): boolean {
  const gb = read(ctx, g, formCap + 1);
  return answer.every((p) => answerAt(ctx, gb, p) >= 0);
}

/** One step of a derivation: a frame around the entity it stands on.  A step
 *  read off an instance's path also keeps the entity it REACHED there (`to`),
 *  so what that entity is can be compared across instances. */
type Step = {
  prefix: Uint8Array;
  suffix: Uint8Array;
  to?: { id: number; bytes: Uint8Array };
  /** What the step's FACT spells before the entity (`The place of birth of `),
   *  at least one window: the relation as the fact itself states it, for an
   *  entity no context states it of (`stepAt`). */
  fact?: Uint8Array;
  /** The relation as the instances' RESTATEMENTS spell it (`· was born in
   *  ·.`), uncontradicted by their cohort (`restatedSpelling`) — read on
   *  first need; the ladder's third rung (`stepAt`). */
  restated?: () => AnswerFrame | null;
};

/** The STEP the bytes `cb` of a context are around `x`: `cb` with its first
 *  occurrence of `x` cut out — or null when `cb` does not hold `x`.  An empty
 *  step (`cb` IS `x`) is returned as such; a caller that reads relations
 *  refuses it. */
function stepAround(cb: Uint8Array, x: Uint8Array): Step | null {
  const at = indexOf(cb, x, 0);
  return at < 0
    ? null
    : { prefix: cb.subarray(0, at), suffix: cb.subarray(at + x.length) };
}

/** WHAT A STEP REACHES FROM A THING — one ladder, for naming at a node
 *  (`byCoInstance`) and for replaying a derivation (`replayOf`: chains, the
 *  two-thing meet, the cohort's contest): the context the frame spells around
 *  the thing (`Z father`), else — where no context spells it, the thing
 *  established by its bare name alone — the thing's own facts opening with the
 *  relation as the fact states it (`The place of birth of ` + the thing): THE
 *  FACT STATES THE RELATION TOO — else its facts spelled as the instances
 *  restate the step (`restated`, the third rung).  Exact bytes on every rung;
 *  null where none holds. */
function stepAt(
  ctx: MindContext,
  step: Step,
  thing: { id: number; bytes: Uint8Array },
  own: () => readonly number[],
): { context: number } | { facts: number[] } | null {
  const t = resolve(ctx, filled(step, thing.bytes));
  if (t !== null && t !== thing.id) return { context: t };
  if (step.fact !== undefined) {
    const want = concatBytes([step.fact, thing.bytes]);
    const facts = own().filter((n) =>
      bytesEqual(read(ctx, n, want.length), want)
    );
    if (facts.length > 0) return { facts };
  }
  // …else the thing's facts spelled as the instances restate the step's.
  const as = step.restated?.() ?? null;
  if (as === null) return null;
  const facts = own().filter((n) =>
    answerIn(read(ctx, n), thing.bytes, as) !== null
  );
  return facts.length > 0 ? { facts } : null;
}

/** THE SPELLING A COHORT RESTATES A STEP IN — one reading for a one-thing
 *  frame and for every hop of a derivation.  Each member stands on a thing
 *  (`stand`) whose step reaches `value` (the answer, or the next entity), and
 *  its other facts holding that value restate the step (the ones the rungs
 *  before reach, `own`, excepted): each spelled around stand and value as an
 *  ANSWER FRAME (`· was born in ·.`).  Corroborated as every reading off a
 *  population: agreed by AGREEMENT members, refuted by a member whose stand
 *  holds a fact so spelled none of which holds its value (`refutes`), and a
 *  tie of standing spellings — a coincidence the cohort cannot tell apart —
 *  names none. */
function restatedSpelling(
  ctx: MindContext,
  members: Array<{
    q: number;
    stand: Uint8Array;
    value: Uint8Array;
    facts: number[] | null;
    own: number[];
  }>,
  formCap: number,
): AnswerFrame | null {
  const spells = new Spellings<{ by: number[]; frame: AnswerFrame }>();
  for (const m of members) {
    for (const g of m.facts ?? []) {
      if (m.own.includes(g)) continue;
      const gb = read(ctx, g, formCap + 1);
      const at = answerAt(ctx, gb, m.value);
      if (at < 0) continue;
      const fr = answerFrameOf(gb, m.stand, [at, at + m.value.length]);
      if (fr !== null) {
        spells.spell(frameKey(fr), m.q, () => ({ by: [], frame: fr }));
      }
    }
  }
  const standing = spells.agreed().filter((sp) =>
    !members.some((m) =>
      refutes(
        m.facts?.filter((g) =>
          answerIn(read(ctx, g, formCap + 1), m.stand, sp.frame) !== null
        ) ?? null,
        (g) => answerAt(ctx, read(ctx, g, formCap + 1), m.value) >= 0,
      )
    )
  );
  return standing.length === 1 ? standing[0].frame : null;
}

/** What a step spells around `x` — the inverse of {@link stepAround}. */
function filled(step: Step, x: Uint8Array): Uint8Array {
  return concatBytes([step.prefix, x, step.suffix]);
}

/** Whether a step says nothing beyond its entity. */
function emptyStep(step: Step): boolean {
  return step.prefix.length + step.suffix.length === 0;
}

/** One form's reading as an instance of the question, kept for the question:
 *  its bytes, its filler (null: none), and the relations it carries — each a
 *  one-hop step, or a first step with the second it leads to. */
interface InstanceReading {
  raw: Uint8Array;
  filler?: { id: number; span: [number, number]; said: Step[] } | null;
  steps?: Array<[Step, Step[] | undefined]>;
}

/** Per question: the forms read as instances, their siblings, and the
 *  question's own entity per frame. */
interface InstanceBook {
  forms: Map<number, InstanceReading>;
  siblings?: number[];
  held?: number[];
  entity: Map<string, SlotReading | null>;
}
const bookMemo = new LifeMemo<InstanceBook>(
  () => ({ forms: new Map(), entity: new Map() }),
);
function instanceBook(whole: object): InstanceBook {
  return bookMemo.of(whole);
}

/** THE INSTANCE READING of one proposed form: a deposited form, read onto the
 *  question's book once (up to `formCap`), and the frame it shares with
 *  `asked` — or null when it is no co-instance.  Every reader of the question's
 *  instances (`relationFrames`, `readConvergence`) reads its forms here. */
function bookInstance(
  ctx: MindContext,
  book: InstanceBook,
  q: number,
  formCap: number,
  asked: { bytes: Uint8Array; index: WindowIndex },
): {
  r: InstanceReading;
  co: { open: number; close: number; spans: Array<[number, number]> };
} | null {
  let r = book.forms.get(q);
  if (r === undefined) {
    if (heldWithin(ctx, q)) return null;
    if (ctx.meter) ctx.meter.coInstanceReads++;
    r = { raw: read(ctx, q, formCap + 1) };
    book.forms.set(q, r);
  }
  if (r.raw.length > formCap) return null;
  const co = coInstanceFrame(ctx, r.raw, [asked.index], asked.bytes);
  return co === null ? null : { r, co };
}

/** The relations an instance `q` carries from its filler `z`: every
 *  DERIVATION the corpus holds from the filler to the instance's continuation,
 *  of whatever length, read by the one path search (`pathSteps`).  One step
 *  is a context of the continuation that holds the filler, other than the
 *  instance itself (`Peter Jackson place of birth`); longer ones are paths of
 *  facts.  All lengths are read: a context holding the filler may be another
 *  way to ask the same question (`Who among the children of Y is the medic?`
 *  beside `Which child of Y is a medic?`), a one-step reading that names
 *  nothing at a new question, and it must not hide the derivation — agreement
 *  and the question's evidence decide among them. */
function instanceSteps(
  ctx: MindContext,
  q: number,
  z: number,
  formCap: number,
  allowance: number,
): Array<[Step, Step[] | undefined]> {
  const W = ctx.space.maxGroup;
  // The filler as the corpus spells it — the co-instance may spell it only
  // under the response's equivalence.
  const filler = read(ctx, z, formCap);
  const out: Array<[Step, Step[] | undefined]> = [];
  for (const f of ctx.store.nextFirst(q, W)) {
    for (
      const [one, ...rest] of pathSteps(
        ctx,
        z,
        filler,
        f,
        q,
        allowance,
        formCap,
      )
    ) {
      out.push([one, rest.length > 0 ? rest : undefined]);
    }
  }
  return out;
}

/** The entities `fact` holds WHOLE: maximal spans of at least one window that
 *  the corpus learnt as contexts leading on — `Yaroslav the Wise` in `The
 *  father of Anne of Kiev is Yaroslav the Wise.`, never the `Yaroslav` inside
 *  it.  A span is probed by content hash first (its flat twin), so only a
 *  stored run pays the lookup. */
export function entitiesIn(
  ctx: MindContext,
  factId: number,
): { fact: Uint8Array; held: Array<{ span: [number, number]; id: number }> } {
  // What a fact holds WHOLE is read off the whole fact: a prefix cut at the
  // material's length would hold `Henry` where the fact holds `Henry IV of
  // France`.
  const fact = read(ctx, factId);
  const memo = derivationCache(ctx);
  const hit = memo?.entities.get(factId);
  if (hit !== undefined) return { fact, held: hit };
  const found = learntWholeSpans(ctx, fact, false);
  const out = found.filter((a) =>
    !found.some((b) =>
      b !== a && b.span[0] <= a.span[0] && b.span[1] >= a.span[1]
    )
  );
  memo?.entities.set(factId, out);
  return { fact, held: out };
}

/** The first thing learnt WHOLE `bytes` hold, longest from where it opens —
 *  the test {@link entitiesIn} applies to each span of a fact, asked only of
 *  these bytes: ` is Thistlecombe.` holds `Thistlecombe`; `The date of birth
 *  of ` holds nothing. */
export function thingIn(
  ctx: MindContext,
  bytes: Uint8Array,
): { id: number; bytes: Uint8Array } | null {
  const [hit] = learntWholeSpans(ctx, bytes, true, true);
  return hit === undefined
    ? null
    : { id: hit.id, bytes: bytes.subarray(hit.span[0], hit.span[1]) };
}

/** Per start offset of `bytes`, the LONGEST span of at least one window that
 *  the corpus learnt WHOLE as a context leading on — in start order; `first`
 *  stops at the first.  `whole` admits the span that is all of `bytes`.
 *  LEARNT WHOLE, not inherited: a piece of other forms (`mother`, the tail of
 *  every `… mother` context) holds continuations by suffix inheritance but
 *  was never learnt whole (answersOtherQuestions).  A span is probed by content
 *  hash first (its flat twin), so only a stored run pays the fold. */
function learntWholeSpans(
  ctx: MindContext,
  bytes: Uint8Array,
  whole: boolean,
  first = false,
): Array<{ span: [number, number]; id: number }> {
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  const found: Array<{ span: [number, number]; id: number }> = [];
  // The ends are swept ASCENDING so one hash is extended a byte per probe
  // (`Store.flatSpans`), then tried longest first: hashed afresh per span,
  // descending, a long form paid its length on every one of its spans.
  const flatAt = flatProbe(ctx, bytes);
  for (let st = 0; st + W <= bytes.length; st++) {
    const hit = longestWholeFrom(ctx, bytes, st, st + W, whole, flatAt, cache);
    if (hit === null) continue;
    found.push(hit);
    if (first) return found;
  }
  return found;
}

/** The flat-twin probe of every span of `bytes` (`Store.flatSpans`: one hash
 *  extended a byte per ascending end). */
function flatProbe(
  ctx: MindContext,
  bytes: Uint8Array,
): (st: number, en: number) => number | null {
  return ctx.store.flatSpans?.(bytes) ??
    ((st: number, en: number) => flatId(ctx, bytes.subarray(st, en)));
}

/** The LONGEST span from `st`, ending at `from` or later, that the corpus
 *  learnt whole as a context leading on — {@link learntWholeSpans}' reading
 *  of one start, for a reader that knows where to look. */
function longestWholeFrom(
  ctx: MindContext,
  bytes: Uint8Array,
  st: number,
  from: number,
  whole: boolean,
  flatAt: (st: number, en: number) => number | null,
  cache: StructCache | null,
): { span: [number, number]; id: number } | null {
  const ends: number[] = [];
  for (let en = from; en <= bytes.length; en++) {
    if (!whole && en - st === bytes.length) continue;
    if (flatAt(st, en) !== null) ends.push(en);
  }
  for (let k = ends.length - 1; k >= 0; k--) {
    const en = ends[k];
    const n = resolve(ctx, bytes.subarray(st, en));
    if (
      n === null || !cachedHasNext(ctx, n, cache) ||
      !ctx.store.learntWhole(n)
    ) continue;
    return { span: [st, en], id: n };
  }
  return null;
}

/** The entities a form holds WHOLE between `before` and `after` — exactly
 *  those {@link entitiesIn} reports there, read where they can be instead of
 *  off every span of the form: the frame fixes where such an entity opens or
 *  closes, so a form that holds none costs a probe per offset, not per pair of
 *  offsets (a description's rarest window reaches up to √N forms, and sweeping
 *  each whole was most of a short question's time on a trained store).
 *  `canon` is the form as the frame is compared (offset-preserving). */
export function entitiesBetween(
  ctx: MindContext,
  bytes: Uint8Array,
  canon: Uint8Array,
  before: Uint8Array,
  after: Uint8Array,
): Array<{ span: [number, number]; id: number }> {
  const W = ctx.space.maxGroup;
  const L = bytes.length;
  const cache = getStructCache(ctx);
  const flatAt = flatProbe(ctx, bytes);
  const opens = (zs: number): boolean =>
    zs >= before.length &&
    bytesEqual(canon.subarray(zs - before.length, zs), before);
  const closes = (ze: number): boolean =>
    ze + after.length <= canon.length &&
    bytesEqual(canon.subarray(ze, ze + after.length), after);
  // Where an entity may stand: it opens after `before` and closes before
  // `after`.  A side the frame leaves empty leaves that end free, and then
  // the other end names the candidates — one flat probe each.
  const cands: Array<[number, number | null]> = [];
  if (after.length > 0) {
    for (let ze = W; ze <= L; ze++) {
      if (!closes(ze)) continue;
      for (let zs = 0; zs + W <= ze; zs++) {
        if (zs === 0 && ze === L) continue;
        if (!opens(zs)) continue;
        if (flatId(ctx, bytes.subarray(zs, ze)) !== null) cands.push([zs, ze]);
      }
    }
  } else {
    for (let zs = 0; zs + W <= L; zs++) if (opens(zs)) cands.push([zs, null]);
  }
  const out: Array<{ span: [number, number]; id: number }> = [];
  for (const [zs, ze] of cands) {
    // What `entitiesIn` reports from this start: the longest learnt whole…
    const hit = longestWholeFrom(ctx, bytes, zs, zs + W, false, flatAt, cache);
    if (hit === null || (ze !== null && hit.span[1] !== ze)) continue;
    if (!closes(hit.span[1])) continue;
    // …that no other reported span contains: none from an earlier start
    // reaches as far.
    let contained = false;
    for (let st = 0; st < zs && !contained; st++) {
      contained = longestWholeFrom(
        ctx,
        bytes,
        st,
        Math.max(hit.span[1], st + W),
        false,
        flatAt,
        cache,
      ) !== null;
    }
    if (!contained) out.push(hit);
  }
  return out;
}

/** The facts an entity holds, each spelled with the entity cut out (`The
 *  occupation of · is surgeon.`): what a derivation's instances may agree the
 *  entities it stands on are.  A hub's facts come back at the bound and say
 *  nothing (bounded-reads.md). */
function factFrames(
  ctx: MindContext,
  to: { id: number; bytes: Uint8Array },
): Map<string, Step> {
  // Keyed by the id AND the spelling the steps are cut around: one id can
  // arrive spelled two ways (a near-deduplicated or canonical form).
  const memo = derivationCache(ctx);
  const key = `${to.id}:` + latin1(to.bytes);
  const hit = memo?.facts.get(key);
  if (hit !== undefined) return hit;
  const bound = hubBound(ctx);
  const out = new Map<string, Step>();
  const facts = ctx.store.nextFirst(to.id, bound);
  if (facts.length < bound) {
    for (const g of facts) {
      const step = stepAround(read(ctx, g), to.bytes);
      if (step === null) continue;
      out.set(bytesKey(step.prefix, step.suffix), step);
    }
  }
  memo?.facts.set(key, out);
  return out;
}

/** Whether the entity spelled `bytes` holds the fact `c` spells around it —
 *  an exact lookup of the whole fact. */
function holds(ctx: MindContext, bytes: Uint8Array, c: Step): boolean {
  return resolve(ctx, filled(c, bytes)) !== null;
}

/** Whether the entity spelled `bytes` holds every fact `cond` names. */
function satisfies(
  ctx: MindContext,
  bytes: Uint8Array,
  cond: Map<string, Step>,
): boolean {
  for (const c of cond.values()) if (!holds(ctx, bytes, c)) return false;
  return true;
}

/** THE LEDGER OF A READING OFF INSTANCES: what each instance spells, keyed by
 *  its spelling.  An instance counts once per spelling; a spelling is evidence
 *  only once AGREEMENT distinct instances spell it — one instance agrees with
 *  nothing (a single coincidental alignment is not evidence of what a frame
 *  means).  One ledger for every reading: a frame's relation, a description's
 *  steps, a convergence. */
class Spellings<M extends { by: number[] }> {
  readonly all = new Map<string, M>();
  /** The entry spelled `key`, made on first sight, with `instance` among the
   *  instances that spell it. */
  spell(key: string, instance: number, make: () => M): M {
    let m = this.all.get(key);
    if (m === undefined) this.all.set(key, m = make());
    if (!m.by.includes(instance)) m.by.push(instance);
    return m;
  }
  /** Whether some spelling is agreed on. */
  anyAgreed(): boolean {
    for (const m of this.all.values()) {
      if (m.by.length >= AGREEMENT) return true;
    }
    return false;
  }
  /** The agreed spellings, most instances first (first spelled on a tie). */
  agreed(): M[] {
    return [...this.all.values()].filter((m) => m.by.length >= AGREEMENT)
      .sort((a, b) => b.by.length - a.by.length);
  }
}

/** WHAT EVERY INSTANCE'S ENTITY AT ONE POSITION HOLDS — its facts, each
 *  spelled with the entity cut out (`factFrames`): what a derivation says of
 *  the entities it stands on, not only how it leaves them (`Which child of Y
 *  is a medic?` stands on a child that is a surgeon in every instance).  An
 *  instance may stand there on several entities (several ways); a fact counts
 *  for it when ONE of them holds it — joined over an instance's entities, met
 *  across instances, so no entity the corpus deposited first becomes a
 *  requirement.  Read lazily: the first instance's entities are only kept;
 *  once a second instance comes, their facts are read, and every later entity
 *  tests only those still shared — an exact lookup each, the test the
 *  question's own entity will take. */
class HeldByAll {
  private readonly firstOf: Array<{ id: number; bytes: Uint8Array }> = [];
  private readonly seen = new Set<number>();
  private last: number | null = null;
  private base: Map<string, Step> | null = null;
  private shared: Map<string, Step> | null = null;
  constructor(private readonly ctx: MindContext) {}
  add(
    instance: number,
    e: { id: number; bytes: Uint8Array } | undefined | null,
  ): void {
    if (instance !== this.last) {
      if (this.seen.has(instance)) return;
      this.seen.add(instance);
      if (this.last !== null) {
        this.base = this.shared ?? new Map(
          this.firstOf.flatMap((x) => [...factFrames(this.ctx, x)]),
        );
        this.shared = new Map();
      }
      this.last = instance;
    }
    if (this.shared === null) {
      if (e) this.firstOf.push(e);
      return;
    }
    if (!e || this.base!.size === 0) return;
    for (const [k, c] of this.base!) {
      if (holds(this.ctx, e.bytes, c)) this.shared.set(k, c);
    }
  }
  /** The facts every instance's entity holds; null before a second instance. */
  facts(): Map<string, Step> | null {
    return this.shared;
  }
}

/** A co-instance's continuation `f` read as the end of a DERIVATION from its
 *  filler `z`, of whatever length the corpus shows: a path of facts in which
 *  each fact is established by a context holding the entity the path stands
 *  on (`Z father` → `The father of Z is Y.`) and holds the entity the next one
 *  stands on (`Y`), until an entity that leads to `f` itself through a context
 *  of `f` holding it (`Y mother` → the answer) — the one arrival convergence
 *  reads too (`pathToFact`).  Each step is that context with its entity cut
 *  out, so the derivation is the sequence of frames (`· father`, `· mother`),
 *  replayed in order from the question's own entity.
 *
 *  The path is searched breadth first, so the shortest derivation the corpus
 *  holds is the one read, and its length comes from the corpus, not from a
 *  depth.  Every entity expanded is one read of its facts out of the exact
 *  tier's own allowance (`√N`, floored at `chainReach(W)`); a hub whose facts
 *  come back at the bound is not expanded (bounded-reads.md), and a search that
 *  spends the allowance without reaching `f` reads nothing — metered
 *  (`pathReadsSaturated`), never a silent cut. */
function pathSteps(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  f: number,
  q: number,
  allowance: number,
  formCap: number,
): Step[][] {
  const memo = derivationCache(ctx);
  // The key is every input the search reads: `formCap` follows the question,
  // so a path kept under another question's cap is not this one's.
  const key = `${q}:${z}:${f}:${formCap}:${latin1(filler)}`;
  const hit = memo?.paths.get(key);
  if (hit !== undefined) return hit;
  // The one path search toward a fact (`pathToFact`), its goal the instance's
  // own answer — the arrival convergence reads too.
  //
  // WHO CAN ARRIVE IS READ OFF THE FACT FIRST (`arrivesAt`): where no entity
  // can, no search from `z` arrives at any depth, and none is run.
  const arrives = arrivesAt(ctx, f, z, filler, allowance, formCap, q);
  if (ctx.meter) {
    if (arrives === false) ctx.meter.pathsUnarrivable++;
    else if (arrives === null) ctx.meter.pathArrivalsUnread++;
  }
  const found = arrives === false ? [] : pathToFact(
    ctx,
    z,
    filler,
    (g) => g === f,
    allowance,
    formCap,
    q,
  ).map((p) => p.steps);
  memo?.paths.set(key, found);
  return found;
}

/** WHETHER ANY ENTITY CAN ARRIVE AT FACT `f` — the arrival `pathToFact` asks
 *  of every entity it stands on, read once from the fact's side.  An entity
 *  arrives when it leads to `f` and a context of `f` other than `except`
 *  holds it with something around it (`stepsInto`): so every arrival is among
 *  `f`'s own predecessors, spelled inside another of them.  False is exact —
 *  no derivation of any length ends at `f` — and spares the whole
 *  breadth-first search, as where the predecessors come back at the
 *  allowance and name no step (`establishers`); null where pairing them would
 *  cost more than the allowance, and nothing is known.
 *  The start `z` may arrive spelled as the instance spells it (`filler`). */
function arrivesAt(
  ctx: MindContext,
  f: number,
  z: number,
  filler: Uint8Array,
  allowance: number,
  formCap: number,
  except: number,
): boolean | null {
  const prev = establishers(ctx, f, allowance);
  if (prev === null) return false;
  if (prev.length * prev.length > allowance) return null;
  const holders = prev
    .filter((c) => c !== except && !heldWithin(ctx, c))
    .map((c) => read(ctx, c, formCap + 1));
  if (holders.length === 0) return false;
  // An entity is stood on as the fact that reached it spells it, and a
  // spelling the response's equivalence folds onto the entity (`resolve`) is
  // one a holder may hold: read as written, then under the canon.
  const under = holders.map((cb) => offsetCanon(ctx, cb));
  const around = (cb: Uint8Array, x: Uint8Array): boolean => {
    const step = stepAround(cb, x);
    return step !== null && !emptyStep(step);
  };
  const held = (x: Uint8Array): boolean => {
    if (holders.some((cb) => around(cb, x))) return true;
    const ux = offsetCanon(ctx, x);
    return under.some((cb) => around(cb, ux));
  };
  for (const s of prev) {
    if (held(read(ctx, s, formCap + 1)) || (s === z && held(filler))) {
      return true;
    }
  }
  return false;
}

/** The contexts that establish fact `g`, the read every step into it is cut
 *  from — or null when they come back at the allowance: a read that comes
 *  back full may have been cut off, so which of them holds an entity is not
 *  known and none is named (bounded-reads.md), metered. */
function establishers(
  ctx: MindContext,
  g: number,
  allowance: number,
): number[] | null {
  const prev = ctx.store.prevFirst(g, allowance);
  if (prev.length < allowance) return prev;
  if (ctx.meter) ctx.meter.derivationReadsSaturated++;
  return null;
}

/** The steps that reach fact `g` from an entity spelled `bytes`: those of
 *  g's establishing contexts `prev` ({@link establishers}) that hold the
 *  entity, with it cut out. */
function stepsInto(
  ctx: MindContext,
  bytes: Uint8Array,
  g: number,
  prev: readonly number[],
  formCap: number,
  except?: number,
): Step[] {
  const steps: Step[] = [];
  let fact: Uint8Array | undefined;
  for (const c of prev) {
    if (heldWithin(ctx, c) || c === except) continue;
    const step = stepAround(read(ctx, c, formCap + 1), bytes);
    if (step === null || emptyStep(step)) continue;
    if (fact === undefined) {
      const at = indexOf(read(ctx, g, formCap + 1), bytes, 0);
      fact = at >= ctx.space.maxGroup
        ? read(ctx, g, formCap + 1).subarray(0, at)
        : new Uint8Array(0);
    }
    if (fact.length > 0) step.fact = fact;
    steps.push(step);
  }
  return steps;
}

/** Where a breadth-first derivation search stands: an entity, as the fact that
 *  reached it spells it, with every way the search reached it at this depth. */
type Stand = { id: number; bytes: Uint8Array; ways: Step[][] };

/** One fact an entity opens: the steps a context holding the entity
 *  establishes it by, and the entities the fact holds whole, as it spells
 *  them. */
type Opening = {
  steps: Step[];
  held: Array<{ id: number; bytes: Uint8Array }>;
};
/** What an entity opens, and the establishing contexts read to know it —
 *  past the allowance nothing is kept (`facts` empty): no search can afford
 *  to stand there. */
type Opened = { facts: Opening[]; reads: number };

/** WHAT STANDING ON AN ENTITY OPENS — its facts a context holding it
 *  establishes, in the store's order, and what reading them cost — or null
 *  for a hub, whose facts come back at the bound.  It depends on the entity
 *  and its spelling alone, never on where a search is headed, so it is read
 *  once (`DerivationCache`) and every search standing there — an instance's
 *  other continuation, another instance of the same filler, the cohort's
 *  arrival — walks what is kept and is charged what it cost. */
function opensFrom(
  ctx: MindContext,
  s: { id: number; bytes: Uint8Array },
  allowance: number,
  formCap: number,
): Opened | null {
  const memo = derivationCache(ctx);
  const key = `${s.id}:${formCap}:${allowance}:${latin1(s.bytes)}`;
  const hit = memo?.opened.get(key);
  if (hit !== undefined) return hit;
  const bound = hubBound(ctx);
  const most = searchReads(ctx);
  const facts = ctx.store.nextFirst(s.id, bound);
  let out: Opened | null = null;
  if (facts.length < bound) {
    out = { facts: [], reads: 0 };
    for (const g of facts) {
      const prev = establishers(ctx, g, allowance);
      if (prev === null) continue;
      out.reads += prev.length;
      if (out.reads > most) {
        out.facts = [];
        break;
      }
      const steps = stepsInto(ctx, s.bytes, g, prev, formCap);
      if (steps.length === 0) continue;
      const { fact, held } = entitiesIn(ctx, g);
      out.facts.push({
        steps,
        held: held.map((e) => ({
          id: e.id,
          bytes: fact.subarray(e.span[0], e.span[1]),
        })),
      });
    }
  }
  memo?.opened.set(key, out);
  return out;
}

/** The breadth-first search a derivation is read by (`pathSearch`,
 *  `pathTo`): from `z`, through facts each established by a context holding
 *  the entity the search stands on, until `arrive` completes some ways at the
 *  depth it stands at — the shortest the corpus holds.  Each entity expanded
 *  is one read of its facts out of `allowance`, each establishing context read
 *  one out of `searchReads`; a hub is not expanded, and a search that spends
 *  either reads nothing (`pathReadsSaturated`). */
function searchWays(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  allowance: number,
  formCap: number,
  arrive: (s: Stand, charge: (reads: number) => void) => Step[][],
): Step[][] {
  // An entity stands once per depth, with EVERY way the search reached it
  // there: two relations that lead to the same child (`· child`, `· heir`)
  // are two derivations an instance carries, and which one the corpus
  // deposited first is no reason to read only it.  An entity reached at a
  // shallower depth is not stood on again.
  let front: Stand[] = [{ id: z, bytes: filler, ways: [[]] }];
  const seen = new Set<number>([z]);
  let budget = allowance;
  // …AND EVERY ESTABLISHING CONTEXT READ IS WORK, of its own account
  // (`searchReads`): an entity expanded reads the contexts of each fact it
  // leads to, and counted by entities alone a search that found nothing had
  // read a hundred thousand of them (measured on the trained store, where
  // the searches that found a derivation read 13 at the median).
  let reads = searchReads(ctx);
  const spent = (): Step[][] => {
    if (ctx.meter) ctx.meter.pathReadsSaturated++;
    return [];
  };
  const charge = (n: number): void => {
    reads -= n;
  };
  while (front.length > 0) {
    const out = front.flatMap((s) => arrive(s, charge));
    if (reads < 0) return spent();
    if (out.length > 0) return out;
    const next = new Map<number, Stand>();
    for (const s of front) {
      if (budget-- <= 0) return spent();
      if (ctx.meter) ctx.meter.pathExpansions++;
      const opened = opensFrom(ctx, s, allowance, formCap);
      if (opened === null) continue;
      if ((reads -= opened.reads) < 0) return spent();
      for (const { steps, held } of opened.facts) {
        for (const e of held) {
          let at = next.get(e.id);
          if (at === undefined) {
            if (seen.has(e.id)) continue;
            seen.add(e.id);
            next.set(e.id, at = { id: e.id, bytes: e.bytes, ways: [] });
          }
          const to = { id: e.id, bytes: at.bytes };
          for (const step of steps) {
            for (const way of s.ways) {
              // EVERY WAY IS WORK.  The first way into an entity is the
              // expansion already charged; each further one is carried,
              // spelled and later replayed, and is charged to the same
              // allowance — chained fans multiply ways while entities only
              // add up, and a search that would carry more than its allowance
              // reads nothing, metered, rather than materialising them.
              if (at.ways.length > 0 && budget-- <= 0) return spent();
              if (ctx.meter) ctx.meter.pathWays++;
              at.ways.push([...way, { ...step, to }]);
            }
          }
        }
      }
    }
    front = [...next.values()];
  }
  return [];
}

/** The continuations of a context a derivation looks up, the oldest
 *  `allowance` of them; reaching the allowance is metered, since any beyond it
 *  go unseen. */
function capped(ctx: MindContext, t: number, allowance: number): number[] {
  const out = ctx.store.nextFirst(t, allowance);
  if (out.length >= allowance && ctx.meter) {
    ctx.meter.derivationReadsSaturated++;
  }
  return out;
}

/** The entities a derivation's replay from `x` stands on: entry i holds those
 *  reached after steps 1..i+1 (the last step is never replayed — it is the one
 *  the walk takes).  Each step is an exact lookup of the frame around the
 *  entity, and the entities are those its continuations hold whole. */
function replayOf(
  ctx: MindContext,
  x: number,
  steps: Step[],
  formCap: number,
  allowance: number,
  cond: Array<Map<string, Step>> = [],
  last?: (fact: number, stand: Uint8Array) => void,
): Array<Set<number>> {
  const out: Array<Set<number>> = [];
  let front = new Map<number, Uint8Array>([[x, read(ctx, x, formCap)]]);
  for (const [i, step] of steps.entries()) {
    const final = i === steps.length - 1;
    if (final && last === undefined) break;
    const next = new Map<number, Uint8Array>();
    for (const [e, bytes] of front) {
      const r = stepAt(
        ctx,
        step,
        { id: e, bytes },
        () => capped(ctx, e, allowance),
      );
      if (r === null) continue;
      const facts = "context" in r
        ? capped(ctx, r.context, allowance)
        : r.facts;
      for (const g of facts) {
        if (final) {
          last!(g, bytes);
          continue;
        }
        const { fact, held } = entitiesIn(ctx, g);
        for (const h of held) {
          // The derivation stands only where it would have named: on an
          // entity holding every fact its instances' entity there held.
          const hb = fact.subarray(h.span[0], h.span[1]);
          if (
            h.id !== e && (cond[i] === undefined || satisfies(ctx, hb, cond[i]))
          ) {
            next.set(h.id, hb);
          }
        }
      }
    }
    if (!final) out.push(new Set(next.keys()));
    front = next;
  }
  return out;
}

/** The derivations from `z` whose last step reaches a fact `goal` accepts,
 *  shortest first, by the search a co-instance's derivation is read by
 *  (`searchWays`) — each with that fact and the entity it was reached from,
 *  as the search spelled it. */
function pathToFact(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  goal: (g: number) => boolean,
  allowance: number,
  formCap: number,
  /** A context that may not spell a step: the instance itself, whose own
   *  spelling is the question's frame, not a relation. */
  except?: number,
  /** Derivations the instances' cohort refuted: an arrival by one is no
   *  arrival, so the search reads on to the next shortest. */
  refused?: (steps: Step[]) => boolean,
): Array<{ steps: Step[]; fact: number; stand: Uint8Array }> {
  const bound = hubBound(ctx);
  let found: Array<{ steps: Step[]; fact: number; stand: Uint8Array }> = [];
  const ways = searchWays(ctx, z, filler, allowance, formCap, (s, charge) => {
    const out: Step[][] = [];
    const facts = ctx.store.nextFirst(s.id, bound);
    if (facts.length >= bound) return out;
    for (const g of facts) {
      if (!goal(g)) continue;
      const prev = establishers(ctx, g, allowance);
      if (prev === null) continue;
      charge(prev.length);
      for (const step of stepsInto(ctx, s.bytes, g, prev, formCap, except)) {
        for (const way of s.ways) {
          if (refused?.([...way, step])) continue;
          out.push([...way, step]);
          found.push({ steps: [...way, step], fact: g, stand: s.bytes });
        }
      }
    }
    return out;
  });
  // A search that spent its allowance reads nothing, arrivals included.
  if (ways.length === 0) return [];
  // Only the depth the search stopped at: the shortest.
  const depth = Math.min(...found.map((f) => f.steps.length));
  found = found.filter((f) => f.steps.length === depth);
  return found;
}

/** What an ANSWER FRAME says of a fact: it is spelled `head`, the entity the
 *  derivation stood on, `mid`, the answer, `tail` (or the answer first, when
 *  `answerFirst`).  Read off the instances' last facts — the answer being
 *  what the fact shares with the instance's continuation — and agreed on like
 *  any frame, it says, exactly, which bytes of a new fact answer. */
interface AnswerFrame {
  head: Uint8Array;
  mid: Uint8Array;
  tail: Uint8Array;
  answerFirst: boolean;
}

function answerFrameOf(
  g: Uint8Array,
  stand: Uint8Array,
  [rs0, re0]: [number, number],
): AnswerFrame | null {
  const at = indexOf(g, stand, 0);
  if (at < 0) return null;
  const end = at + stand.length;
  if (at < rs0 || end <= rs0) {
    const rs = Math.max(rs0, end);
    if (rs >= re0) return null;
    return {
      head: g.subarray(0, at),
      mid: g.subarray(end, rs),
      tail: g.subarray(re0),
      answerFirst: false,
    };
  }
  const re = Math.min(re0, at);
  if (rs0 >= re) return null;
  return {
    head: g.subarray(0, rs0),
    mid: g.subarray(re, at),
    tail: g.subarray(end),
    answerFirst: true,
  };
}

/** The answer a fact spells in an answer frame around the entity `stand`, or
 *  null when the fact is not spelled that way. */
function answerIn(
  g: Uint8Array,
  stand: Uint8Array,
  fr: AnswerFrame,
): Uint8Array | null {
  const pre = fr.answerFirst ? fr.head : concatBytes([fr.head, stand, fr.mid]);
  const post = fr.answerFirst ? concatBytes([fr.mid, stand, fr.tail]) : fr.tail;
  if (g.length <= pre.length + post.length) return null;
  if (!bytesEqual(g.subarray(0, pre.length), pre)) return null;
  if (!bytesEqual(g.subarray(g.length - post.length), post)) return null;
  return g.subarray(pre.length, g.length - post.length);
}

const frameKey = (fr: AnswerFrame): string =>
  `${fr.answerFirst ? 1 : 0}` + bytesKey(fr.head, fr.mid, fr.tail);

/** One CONVERGENCE read off instances of a question about TWO things: the
 *  derivation each thing takes, both ending at the entity the instance is
 *  answered with (`Who is both the mother of A and the spouse of B?` →
 *  `The answer is M.`: `· mother` from A, `· spouse` from B, both to M). */
export interface Convergence {
  by: number[];
  steps: [Step[], Step[]];
  answers: [AnswerFrame, AnswerFrame];
  /** The question's bytes the convergence explains: what EVERY instance that
   *  spells it shares with the question — the frame and the run that parts
   *  the two things — and the question's two things.  Nothing else. */
  explains: Array<[number, number]>;
  /** Per instance, as read, before they are intersected. */
  shared?: Uint8Array[];
  /** The facts EVERY instance's meeting entity holds (one of them, where an
   *  instance met at several), spelled with the entity cut out. */
  cond?: Map<string, Step>;
  /** The ledger `cond` is read from. */
  held?: HeldByAll;
}

/** The two things a question names around its frame — and the convergences
 *  two instances of that frame agree on — or null. */
export interface ConvergenceReading {
  x: [{ span: [number, number]; id: number }, {
    span: [number, number];
    id: number;
  }];
  frames: Convergence[];
}

const convergenceMemo = new LifeMemo<ConvergenceReading | null>();

/** A question that names two things around one frame (`Who is both the
 *  mother of · and the spouse of ·?`) is read the way a one-slot question is
 *  read off its co-instances (`relationFrames`), with the slot parted where
 *  the two forms share a run (` and the spouse of `): each side holds a thing
 *  (`slotEntity`), and an instance whose continuation holds an entity both
 *  its things reach — each by a derivation of its own (`pathTo`) — shows the
 *  frame's CONVERGENCE.  Two instances spelling the same pair of derivations
 *  agree, the agreement every relation read off instances needs.  The
 *  proposals are the consensus climb's points, read once per question. */
export function convergenceOf(ctx: MindContext): ConvergenceReading | null {
  const whole = ctx._edgeAsked;
  if (whole === null || whole.points === undefined) return null;
  const hit = convergenceMemo.peek(whole);
  if (hit !== undefined && !ctx.trace) return hit;
  const out = readConvergence(ctx, whole);
  convergenceMemo.put(whole, out);
  return out;
}

function readConvergence(
  ctx: MindContext,
  whole: { bytes: Uint8Array; index: WindowIndex; points?: readonly number[] },
): ConvergenceReading | null {
  const W = ctx.space.maxGroup;
  const Q = whole.bytes;
  const formCap = instanceCap(Q.length);
  const allowance = readAllowance(ctx);
  const cache = getStructCache(ctx);
  const proposals = instanceProposals(ctx, whole, allowance, cache);
  // What a slot holds, by its span — the question's read once per question,
  // a form's once per session (it does not depend on the question).
  const memo = derivationCache(ctx);
  const held = new Map<string, ReturnType<typeof slotEntity>>();
  // Each side holds a thing LEARNT WHOLE (`entitiesIn`'s law): a word of the
  // frame (` mother`, `-law?`) holds continuations by inheritance and no
  // company of its own, and a slot that parts on it holds one thing, not two.
  const entity = (
    q: number | null,
    raw: Uint8Array,
    s0: number,
    e0: number,
  ) => {
    const k = `${q ?? "Q"}:${s0}:${e0}`;
    const store = q === null ? held : memo?.slots ?? held;
    if (!store.has(k)) {
      const e = slotEntity(ctx, raw, s0, e0, q !== null);
      store.set(k, e !== null && ctx.store.learntWhole(e.id) ? e : null);
    }
    return store.get(k)!;
  };
  const things = new Map<string, ConvergenceReading["x"] | null>();
  // The question's two things, parted where an instance's frame and run say.
  const askedAt = (key: string): ConvergenceReading["x"] | null => {
    if (!things.has(key)) {
      const [o, cl, qa, len] = key.split(":").map(Number);
      const q1 = entity(null, Q, o, o + qa);
      const q2 = entity(null, Q, o + qa + len, Q.length - cl);
      things.set(key, q1 && q2 && q1.id !== q2.id ? [q1, q2] : null);
    }
    return things.get(key)!;
  };
  const spelled = new Spellings<Convergence>();
  const candidates: Array<{
    q: number;
    raw: Uint8Array;
    e1: { span: [number, number]; id: number };
    e2: { span: [number, number]; id: number };
    key: string;
    /** The question's partings at the slots' other shared runs. */
    alts: string[];
    f: Uint8Array;
  }> = [];
  // Set by `spellShown` (a closure), so not narrowed here.
  let x = null as ConvergenceReading["x"] | null;
  // The forms are the ones `relationFrames` read as instances of this
  // question: their bytes are on the question's book.
  const book = instanceBook(whole);
  // The forms that share the question's frame, each with the runs its slot
  // shares with the question's.
  const forms: Array<{
    q: number;
    r: InstanceReading;
    co: { spans: Array<[number, number]>; open: number; close: number };
    runs: Array<[number, number, number]>;
  }> = [];
  let shownFrame: Array<[number, number]> | null = null;
  const gather = (q: number): void => {
    const read_ = bookInstance(ctx, book, q, formCap, whole);
    if (read_ === null) return;
    const { r, co } = read_;
    const form = offsetCanon(ctx, r.raw);
    const fs = form.subarray(co.open, form.length - co.close);
    const qs = Q.subarray(co.open, Q.length - co.close);
    const runs = sharedRuns(fs, qs, W);
    if (runs.length === 0) return;
    forms.push({ q, r, co, runs });
    shownFrame ??= co.spans;
  };
  for (const q of proposals) gather(q);
  // ONE REGION VOTES FOR ONE CONTEXT, so the points hold a draw of the
  // frame's instances: the frame an instance has shown reads its siblings, as
  // the one-thing reading does (`siblingInstances`).
  if (shownFrame !== null) {
    for (const q of siblingInstances(ctx, Q, shownFrame, allowance)) {
      if (proposals.includes(q)) continue;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      gather(q);
    }
  }
  // THE COHORT PARTS THE SLOT (commonality.md): a byte of the question is
  // frame where more than AGREEMENT of the forms share it and they are most of
  // the forms read — CAST's cut, over this cohort.  A form's names sharing
  // letters with the question's (`Juliana Ashcombe and …` against
  // `Cedric Ashcombe and …`) is one form's coincidence, not the frame.
  const depth = new Uint16Array(Q.length);
  for (const f of forms) {
    const cover = new Uint8Array(Q.length);
    for (const [, qa, len] of f.runs) {
      cover.fill(1, f.co.open + qa, f.co.open + qa + len);
    }
    for (let i = 0; i < Q.length; i++) depth[i] += cover[i];
  }
  const isFrame = (i: number): boolean => cohortFrame(depth[i], forms.length);
  const consider = (form: (typeof forms)[number]): void => {
    const { q, r, co } = form;
    const raw = r.raw;
    // Each shared run parts the slot only where the cohort's frame lies: its
    // longest frame segment, at least one window, is where it parts.
    const runs = form.runs.flatMap(
      ([fa, qa, len]): Array<[number, number, number]> => {
        let best: [number, number, number] | null = null;
        for (let i = 0; i < len;) {
          if (!isFrame(co.open + qa + i)) {
            i++;
            continue;
          }
          let j = i;
          while (j < len && isFrame(co.open + qa + j)) j++;
          if (j - i >= W && (best === null || j - i > best[2])) {
            best = [fa + i, qa + i, j - i];
          }
          i = j;
        }
        return best === null ? [] : [best];
      },
    ).sort((a, b) => b[2] - a[2] || a[1] - b[1]);
    if (runs.length === 0) return;
    const [fa, qa, len] = runs[0];
    // What the instance shows comes first: its things, and the derivation
    // each takes to its answer.  Only an instance that shows a convergence
    // makes the question's own things worth reading.
    // The thing the slot opens with is the one the one-thing reading found
    // there, when it read this form for this question.
    const known = r.filler != null && r.filler.span[1] < co.open + fa + W &&
        ctx.store.learntWhole(r.filler.id)
      ? { id: r.filler.id, span: r.filler.span }
      : undefined;
    const e1 = known ?? entity(q, raw, co.open, co.open + fa);
    if (e1 === null) return;
    const e2 = entity(q, raw, co.open + fa + len, raw.length - co.close);
    if (e2 === null || e1.id === e2.id) return;
    const at = (b: number, n: number) => `${co.open}:${co.close}:${b}:${n}`;
    const key = at(qa, len);
    const alts = runs.slice(1).map(([, b, n]) => at(b, n));
    for (const f of ctx.store.nextFirst(q, W)) {
      candidates.push({ q, raw, e1, e2, key, alts, f: read(ctx, f) });
    }
  };
  for (const form of forms) consider(form);
  const cohort: Array<{
    c: (typeof candidates)[number];
    answers: Uint8Array[];
    shown: Array<[Arrival, Arrival]>;
  }> = [];
  // Spells what one instance shows, at the question's own things.
  const spellShown = (
    c: (typeof candidates)[number],
    shown: Array<[Arrival, Arrival]>,
  ): void => {
    if (shown.length === 0) return;
    let asked = askedAt(c.key);
    for (const k of c.alts) {
      if (asked !== null) break;
      asked = askedAt(k);
      if (asked !== null) c.key = k;
    }
    if (asked === null) return;
    if (c.e1.id === asked[0].id && c.e2.id === asked[1].id) return;
    // Forms part the slot where their names happen to share letters
    // (`Rains and ` against `Evans and `); the question's things are what
    // the instances are about, whichever parting read them.
    const about = `${asked[0].id}:${asked[1].id}`;
    for (const [a, b] of shown) {
      const k = about + "|" +
        [a, b].map(({ steps, frame }) =>
          bytesKey(...steps.flatMap((t) => [t.prefix, t.suffix])) + "\u0003" +
          frameKey(frame)
        ).join("\u0002");
      const [o, cl, qa, len] = c.key.split(":").map(Number);
      const mask = new Uint8Array(Q.length);
      for (
        const [s0, e0] of [[0, o], [Q.length - cl, Q.length], [
          o + qa,
          o + qa + len,
        ]]
      ) mask.fill(1, s0, e0);
      const fresh = !spelled.all.get(k)?.by.includes(c.q);
      const cv = spelled.spell(k, c.q, () => ({
        by: [],
        steps: [a.steps, b.steps],
        answers: [a.frame, b.frame],
        explains: [],
        shared: [],
        held: new HeldByAll(ctx),
      }));
      if (fresh) cv.shared!.push(mask);
      cv.held!.add(c.q, thingIn(ctx, a.name));
      x ??= asked;
    }
  };
  // WHAT AN INSTANCE ANSWERS is what its continuation holds beyond the frame
  // every instance's continuation shares (`The answer is ` … `.`) — the filler
  // of the answers, read as a co-instance's is: frame shared, filler differs.
  for (const c of candidates) {
    const cut = pastShared(
      c.f,
      candidates.filter((o) => o.q !== c.q).map((o) => o.f),
      W,
    );
    if (cut === null) continue;
    const [pre, suf] = cut;
    const answer = c.f.subarray(pre, c.f.length - suf);
    // An answer that is itself a fact (`Konrad Fenwick is Ignatius Fenwick.`)
    // holds more than one thing: the run every other instance's answer holds
    // inside it too (` is `) parts it into pieces, as a shared run parts a
    // slot.
    const fillers = candidates.filter((o) => o.q !== c.q).map((o) =>
      o.f.subarray(pre, o.f.length - suf)
    );
    let pieces: Uint8Array[] = [];
    const sep = innerRunOfAll(answer, fillers, W);
    if (sep !== null) {
      pieces = [answer.subarray(0, sep[0]), answer.subarray(sep[1])].filter((
        p,
      ) => p.length >= W);
    }
    const ik = `${c.q}:${c.e1.id}:${c.e2.id}:${formCap}:` +
      bytesKey(answer, ...pieces);
    let shown = memo?.converges.get(ik);
    if (shown === undefined) {
      if (ctx.meter) ctx.meter.convergenceReads++;
      shown = instanceConvergence(
        ctx,
        c.raw,
        c.e1,
        c.e2,
        [answer, ...pieces],
        allowance,
        formCap,
      );
      memo?.converges.set(ik, shown);
    }
    cohort.push({ c, answers: [answer, ...pieces], shown });
    spellShown(c, shown);
  }
  // THE COHORT CONTESTS WHAT IT AGREED ON — partial completeness, the one
  // counterexample of every reading off a population (`refutes`): a side's
  // derivation is refuted by an instance whose own thing takes it, replayed
  // whole, to facts none of which holds its answer (a patron who is every
  // grandfather but one).  The relation contested is the derivation WITH what
  // every instance's meeting entity holds (`HeldByAll`): a value lacking it is
  // filtered, not a counterexample — of two shared grandparents, the surgeon
  // is the answer on whichever side it stands.  The instances that showed a
  // refuted derivation read on to the shortest the cohort does not refute.
  const stepsKey = (steps: Step[]) =>
    bytesKey(...steps.flatMap((t) => [t.prefix, t.suffix]));
  const refused = [new Set<string>(), new Set<string>()];
  let contested = false;
  for (const cv of spelled.agreed()) {
    const cond = cv.held!.facts();
    cv.steps.forEach((steps, k) => {
      const key = stepsKey(steps);
      if (refused[k].has(key)) return;
      const out = cohort.some(({ c, answers }) => {
        const facts: number[] = [];
        replayOf(
          ctx,
          (k === 0 ? c.e1 : c.e2).id,
          steps,
          formCap,
          allowance,
          [],
          (g, stand) => {
            if (cond !== null && cond.size > 0) {
              const name = answerIn(read(ctx, g), stand, cv.answers[k]);
              const t = name === null ? null : thingIn(ctx, name);
              if (t === null || !satisfies(ctx, t.bytes, cond)) return;
            }
            facts.push(g);
          },
        );
        return refutes(
          facts.length < allowance ? facts : null,
          (g) => answers.some((a) => indexOf(read(ctx, g), a, 0) >= 0),
        );
      });
      if (out) {
        refused[k].add(key);
        contested = true;
      }
    });
  }
  if (contested) {
    for (const m of cohort) {
      if (
        !m.shown.some(([a, b]) =>
          refused[0].has(stepsKey(a.steps)) || refused[1].has(stepsKey(b.steps))
        )
      ) continue;
      if (ctx.meter) ctx.meter.convergenceReads++;
      const again = instanceConvergence(
        ctx,
        m.c.raw,
        m.c.e1,
        m.c.e2,
        m.answers,
        allowance,
        formCap,
        [
          (st) => refused[0].has(stepsKey(st)),
          (st) => refused[1].has(stepsKey(st)),
        ],
      );
      m.shown.push(...again);
      spellShown(m.c, again);
    }
  }
  const frames = spelled.agreed().filter((cv) =>
    cv.steps.every((st, k) => !refused[k].has(stepsKey(st)))
  );
  for (const c of frames) {
    const all = new Uint8Array(Q.length).fill(1);
    for (const m of c.shared!) {
      for (let i = 0; i < all.length; i++) all[i] &= m[i];
    }
    for (const t of x ?? []) all.fill(1, t.span[0], t.span[1]);
    // WHAT THE DERIVATIONS SAY OF THE ENTITY THEY MEET AT, read as a path's
    // entities are (`HeldByAll`).
    const cond = c.held!.facts();
    if (cond !== null && cond.size > 0) c.cond = cond;
    delete c.held;
    c.explains = maskSpans(all);
    delete c.shared;
    // EVERY HOP CARRIES THE SPELLING ITS COHORT RESTATES IT IN
    // (`restatedSpelling`), read on first need by the ladder's third rung:
    // a question's thing stating a hop only another way (`x is a child of f.`)
    // is replayed through it, as a one-thing node is named.
    const bound = hubBound(ctx);
    c.steps.forEach((side, k) =>
      side.forEach((step, i) => {
        let as: AnswerFrame | null | undefined;
        step.restated = () =>
          as ??= restatedSpelling(
            ctx,
            cohort.flatMap(({ c: m, shown }) => {
              const pair = shown.find(([a, b]) =>
                stepsKey(a.steps) === stepsKey(c.steps[0]) &&
                stepsKey(b.steps) === stepsKey(c.steps[1])
              );
              if (pair === undefined) return [];
              const way = pair[k].steps;
              const e = k === 0 ? m.e1 : m.e2;
              const stand = i === 0
                ? { id: e.id, bytes: m.raw.subarray(e.span[0], e.span[1]) }
                : way[i - 1].to;
              const value = i === way.length - 1
                ? pair[k].name
                : way[i].to?.bytes;
              if (stand === undefined || value === undefined) return [];
              const read_ = ctx.store.nextFirst(stand.id, bound);
              const facts = read_.length < bound ? read_ : null;
              const own = stepAt(
                ctx,
                { ...way[i], restated: undefined },
                stand,
                () => facts ?? [],
              );
              return [{
                q: m.q,
                stand: stand.bytes,
                value,
                facts,
                own: own === null
                  ? []
                  : "context" in own
                  ? ctx.store.nextFirst(own.context, bound)
                  : own.facts,
              }];
            }),
            formCap,
          );
      })
    );
  }
  if (ctx.trace && spelled.all.size > 0) {
    const show = (steps: Step[]): string =>
      steps.map((t) => `${decodeText(t.prefix)}·${decodeText(t.suffix)}`)
        .join(" → ");
    ctx.trace.step(
      "convergenceFrames",
      [...new Set([...spelled.all.values()].flatMap((c) => c.by))].map((q) =>
        rItemShort(ctx, q, "co-instance")
      ),
      [],
      [...spelled.all.values()].map((c) =>
        `${show(c.steps[0])} ⋈ ${show(c.steps[1])} (${c.by.length})` +
        (c.cond === undefined
          ? ""
          : ` [${
            [...c.cond.values()].map((t) =>
              `${decodeText(t.prefix)}·${decodeText(t.suffix)}`
            ).join(", ")
          }]`)
      ).join("; ") + ` — ${frames.length} spelled alike by two or more`,
    );
  }
  return frames.length === 0 || x === null ? null : { x, frames };
}

type Arrival = { steps: Step[]; frame: AnswerFrame; name: Uint8Array };

/** What one instance shows of a convergence: for each pair of derivations by
 *  which its two things reach a fact holding its answer exactly, the steps and
 *  that fact's answer frame on each side.  The answer is the instance's whole
 *  filler (`G.` of `The answer is G.`) where both things reach it; else each
 *  of its pieces both reach (`Ignatius Fenwick.` of `Konrad Fenwick is
 *  Ignatius Fenwick.`) is a reading, and the agreement between instances
 *  decides among them. */
function instanceConvergence(
  ctx: MindContext,
  raw: Uint8Array,
  e1: { span: [number, number]; id: number },
  e2: { span: [number, number]; id: number },
  answers: Uint8Array[],
  allowance: number,
  formCap: number,
  refused?: [(steps: Step[]) => boolean, (steps: Step[]) => boolean],
): Array<[Arrival, Arrival]> {
  const found: Array<[Arrival, Arrival]> = [];
  for (const [i, answer] of answers.entries()) {
    const at = (g: number): number => indexOf(read(ctx, g), answer, 0);
    const ends = (
      e: { id: number; span: [number, number] },
      k: number,
    ): Arrival[] =>
      pathToFact(
        ctx,
        e.id,
        raw.subarray(e.span[0], e.span[1]),
        (g) => at(g) >= 0,
        allowance,
        formCap,
        undefined,
        refused?.[k],
      ).flatMap((p) => {
        const s0 = at(p.fact);
        const fr = answerFrameOf(read(ctx, p.fact), p.stand, [
          s0,
          s0 + answer.length,
        ]);
        return fr === null ? [] : [{ steps: p.steps, frame: fr, name: answer }];
      });
    const p1 = ends(e1, 0);
    if (p1.length === 0) continue;
    for (const b of ends(e2, 1)) for (const a of p1) found.push([a, b]);
    if (i === 0 && found.length > 0) return found;
  }
  return found;
}

/** The longest run of `a`, strictly inside it, that every one of `others`
 *  holds strictly inside too — at least one window long — as a span of `a`;
 *  null when there is none or no other. */
function innerRunOfAll(
  a: Uint8Array,
  others: Uint8Array[],
  W: number,
): [number, number] | null {
  if (others.length === 0) return null;
  for (let len = a.length - 2; len >= W; len--) {
    for (let s0 = 1; s0 + len < a.length; s0++) {
      const run = a.subarray(s0, s0 + len);
      if (
        others.every((o) => {
          const at = indexOf(o, run, 1);
          return at > 0 && at + len < o.length;
        })
      ) return [s0, s0 + len];
    }
  }
  return null;
}

/** The runs two slots share strictly inside both — where a slot holding two
 *  things may part — as `[at in a, at in b, length]`, each at least one window
 *  long and as long as it can be there, longest first (earliest on a tie). */
function sharedRuns(
  a: Uint8Array,
  b: Uint8Array,
  W: number,
): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  let prev = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] !== b[j - 1]) continue;
      const n = cur[j] = prev[j - 1] + 1;
      const ai = i - n, bj = j - n;
      // The longest strictly-inside run ending here; it is the whole run when
      // the next bytes differ, or would reach the end of a slot.
      if (
        n >= W && ai > 0 && bj > 0 && i < a.length && j < b.length &&
        (i + 1 === a.length || j + 1 === b.length || a[i] !== b[j])
      ) out.push([ai, bj, n]);
    }
    prev = cur;
  }
  return out.sort((x, y) => y[2] - x[2] || x[0] - y[0] || x[1] - y[1]);
}

/** Where a question's two things meet by a convergence its instances agree
 *  on: each derivation replayed from the question's own thing, the answer each
 *  last fact spells in its side's answer frame (`answerIn`), and the two
 *  compared byte for byte — the exact tier decides — and the entity met at
 *  holding what every instance's did (`cond`).  Each meet with the two facts,
 *  its evidence. */
export function convergenceMeets(
  ctx: MindContext,
  reading: ConvergenceReading,
): Array<
  {
    name: Uint8Array;
    facts: [number, number];
    by: number;
    explains: Array<[number, number]>;
  }
> {
  const whole = ctx._edgeAsked;
  if (whole === null) return [];
  const formCap = instanceCap(whole.bytes.length);
  const allowance = readAllowance(ctx);
  const out: ReturnType<typeof convergenceMeets> = [];
  for (const c of reading.frames) {
    // The facts each side's full replay ends on, named by its answer frame.
    const side = (k: 0 | 1) => {
      const named: Array<{ fact: number; name: Uint8Array }> = [];
      replayOf(ctx, reading.x[k].id, c.steps[k], formCap, allowance, [], (
        fact,
        stand,
      ) => {
        const name = answerIn(read(ctx, fact), stand, c.answers[k]);
        if (name !== null) named.push({ fact, name });
      });
      return named;
    };
    const two = side(1);
    for (const one of side(0)) {
      for (const other of two) {
        if (bytesEqual(one.name, other.name)) {
          if (c.cond !== undefined) {
            const t = thingIn(ctx, one.name);
            if (t === null || !satisfies(ctx, t.bytes, c.cond)) {
              if (ctx.meter) ctx.meter.conditionWithheld++;
              continue;
            }
          }
          out.push({
            name: one.name,
            facts: [one.fact, other.fact],
            by: c.by.length,
            explains: c.explains,
          });
        }
      }
    }
  }
  return out;
}

/** THE RARITY OF A WINDOW: how many places hold it, counted on BOTH
 *  structural surfaces — the chunks that contain it and the nodes it is a
 *  child of — each read up to `cap`.  The fold interns one window as a chunk
 *  of one form and as a run across chunks of another, so either surface alone
 *  under-counts (`'s dad` reached one of the two forms that spell it,
 *  test/157).  The one reading behind every "rarest window" choice: the
 *  forms a question opens, a frame's siblings. */
export function windowRarity(
  ctx: MindContext,
  id: number,
  cap: number,
): number {
  return ctx.store.containersSlice(id, 0, cap).length +
    ctx.store.parentsFirst(id, cap).length;
}

/** Further instances of a frame a co-instance has shown: the contexts the
 *  question's RAREST frame window reaches.  A window every frame shares is held
 *  by every instance; the rarest one reaches the fewest contexts, and a
 *  saturated reach proposes nothing.  The fold interns one window as a chunk
 *  of one form and as a run across chunks of another, so rows are counted, and
 *  climbed, on BOTH surfaces: by containers alone, `'s dad` reached one of the
 *  two forms that spell it (test/157). */
function siblingInstances(
  ctx: MindContext,
  question: Uint8Array,
  frame: ReadonlyArray<[number, number]>,
  allowance: number,
  enumerate = false,
): number[] {
  const W = ctx.space.maxGroup;
  const bound = hubBound(ctx);
  const hub = hubWindows(ctx, question);
  let best: number | null = null;
  let rarity = bound + 1;
  for (const [s, e] of frame) {
    for (let o = s; o + W <= e && o + W <= question.length; o++) {
      if (hub[o]) continue;
      const wid = windowAt(ctx, question, o);
      if (wid === null) continue;
      const r = windowRarity(ctx, wid, bound + 1);
      if (r > 0 && r < rarity) {
        rarity = r;
        best = wid;
      }
    }
  }
  if (best === null) return [];
  const reach = edgeAncestors(ctx, best, corpusN(ctx), undefined, true);
  if (!reach.saturated) return reach.roots.slice(0, allowance);
  if (!enumerate) return [];
  // The ENUMERATOR's window is a side's narrowest population, hub or not: a
  // hub is a voter's notion, and `orn?` (every `… born?`) names the frame's
  // instances better than the rarest non-hub window (`re w`, every `Where w…`).
  const narrowestOf = (s: number, e: number): number | null => {
    let few = Infinity;
    let narrowest: number | null = null;
    for (let o = s; o + W <= e && o + W <= question.length; o++) {
      const wid = windowAt(ctx, question, o);
      if (wid === null) continue;
      const r = ctx.store.containersSlice(
        wid,
        0,
        Number.isFinite(few) ? few : allowance * W,
      ).length;
      if (r > 0 && r < few) {
        few = r;
        narrowest = wid;
      }
    }
    return narrowest;
  };
  // EVERY SIDE IS SAMPLED, read alternately.  An instance holds the frame's
  // opening and its close, and either may be shared with another frame:
  // `In which town did · pass away?` opens like `… come into the world?`, and
  // the opening's oldest contexts were all the other frame's.  A window's
  // containers measure the fold's reuse, not the contexts it reaches, so no
  // side can be told narrower.  Past a hub each sample is the exact tier's
  // own floor — `chainReach(W)`, the size the question's own frame is refuted
  // at below — so the read is constant in the corpus, not √N.
  const samples = frame
    .map(([s, e]) => narrowestOf(s, e))
    .filter((x): x is number => x !== null)
    .map((x) => oldestContexts(ctx, x, chainReach(W)));
  if (samples.length === 0) {
    samples.push(oldestContexts(ctx, best, chainReach(W)));
  }
  const out: number[] = [];
  const taken = new Set<number>();
  for (let i = 0; samples.some((sm) => i < sm.length); i++) {
    for (const sm of samples) {
      if (i < sm.length && !taken.has(sm[i])) {
        taken.add(sm[i]);
        out.push(sm[i]);
      }
    }
  }
  if (ctx.meter) ctx.meter.siblingsSampled++;
  pastHub.add(out);
  return out;
}
const frameMemo = new LifeMemo<RelationFrame[]>();
/** Sibling lists read PAST a hub (`oldestContexts`) — what their readers
 *  stop reading once two instances agree. */
const pastHub = new WeakSet<number[]>();

/** The oldest contexts `id` reaches — through the chunks it overlaps, so its
 *  neighbourhood; a reader that needs holders checks their bytes
 *  (`heldElsewhere`): its parents and containers climbed by
 *  LIMITed reads (bounded-reads.md), at most `allowance` of them, reading at
 *  most `allowance · W` rows in all — the junction walk's net.  Depth first,
 *  oldest first: each place is climbed to the contexts above it before the
 *  next is read, so the rows go to reaching contexts, not to a wide frontier.
 *  A voter abstains past a hub, because a hub's vote discriminates nothing;
 *  an ENUMERATOR of candidates that are then checked exactly reads what the
 *  bound allows. */
export function oldestContexts(
  ctx: MindContext,
  id: number,
  allowance: number,
  leadsOn = true,
): number[] {
  // One climb per node per response: the store is read-only while a response
  // is in flight, and the licence asks the same holders once per stored span
  // it weighs a run against.  Keyed by the response's lifecycle object, as the
  // licence's own memo is.  Callers only read the list.
  const life = ctx.climbMemo;
  let memo: Map<string, number[]> | undefined;
  const key = `${id}:${allowance}:${leadsOn}`;
  if (life !== null) {
    memo = oldestMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = oldestContextsOf(ctx, id, allowance, leadsOn);
  memo?.set(key, out);
  return out;
}
const oldestMemo = new LifeMemo<Map<string, number[]>>(() => new Map());

function oldestContextsOf(
  ctx: MindContext,
  id: number,
  allowance: number,
  leadsOn: boolean,
): number[] {
  // The TOPS above `id` — contexts no larger form holds — oldest first, by the
  // one ascent (`holdersFrom`).  Without `leadsOn`, every top is taken, the
  // deposits that lead nowhere too: a continuation writes a form as much as a
  // context does (role.ts).
  return holdersFrom(
    ctx,
    [id],
    (_bytes, x) =>
      x !== id && (!leadsOn || ctx.store.hasNext(x)) && !heldWithin(ctx, x)
        ? x
        : null,
    {
      containers: true,
      order: "dfs",
      maxDepth: Infinity,
      maxBytes: Infinity,
      fan: allowance,
      hub: false,
      budget: { n: allowance * ctx.space.maxGroup },
      limit: allowance,
      visits: "holderVisits",
    },
  ).found;
}

/** Whether a span of the question is HELD ELSEWHERE: by a context that is
 *  neither `point` nor `voiced`, holds neither, and lies in neither.  No index
 *  says who holds a span — a window's containment rows are the chunks it
 *  OVERLAPS (`indexSubSpans`), so a climb from it proposes contexts that may
 *  not hold it — so holders are proposed by climbing and decided by their
 *  bytes, under the response's equivalence.  The climb starts from the
 *  smallest node of `point`'s own tree that holds the span (every context
 *  above it does too) and from the rarest window of each spelling — the
 *  question's, its canonical form, `point`'s own — since the holders under
 *  the equivalence are their union.  Breadth first, at most
 *  `max(√N, W²)·W` nodes: a frontier left unread past them is commonness past
 *  the hub, which singles nothing out (saturation.md).
 *
 *  THREE ANSWERS, NOT TWO: `held` (a holder was found), `apart` (the net was
 *  read to its end and none was), `saturated` (the budget ran out first).
 *  Exhaustion is not a found competitor, and a caller decides what it does
 *  with it — it used to be returned as the same `true`. */
export function heldElsewhere(
  ctx: MindContext,
  question: Uint8Array,
  span: readonly [number, number],
  point: number,
  voiced: number,
): "held" | "apart" | "saturated" {
  const W = ctx.space.maxGroup;
  const budget = readAllowance(ctx) * W;
  const cap = phraseCap(question.length, W);
  const form = (id: number): Uint8Array => offsetCanon(ctx, read(ctx, id, cap));
  const pB = form(point);
  const vB = form(voiced);
  const raw = question.subarray(span[0], span[1]);
  const sp = offsetCanon(ctx, raw);
  const seen = new Set<number>();
  const frontier: number[] = [];
  const push = (x: number): void => {
    if (!seen.has(x)) {
      seen.add(x);
      frontier.push(x);
    }
  };
  let x = point;
  for (;;) {
    const next = ctx.store.get(x)?.kids?.find((k) =>
      indexOf(form(k), sp, 0) >= 0
    );
    if (next === undefined) break;
    x = next;
  }
  if (indexOf(form(x), sp, 0) >= 0) {
    seen.add(x);
    for (const p of ctx.store.parentsFirst(x, budget)) push(p);
  }
  const at = indexOf(pB, sp, 0);
  const pRaw = read(ctx, point, cap);
  const own = at >= 0 && pRaw.length === pB.length
    ? pRaw.subarray(at, at + sp.length)
    : sp;
  for (const bytes of [raw, sp, own]) {
    let seed: number | null = null;
    let few = budget;
    for (let o = 0; o + W <= bytes.length; o++) {
      const wid = windowAt(ctx, bytes, o);
      if (wid === null) continue;
      const r = ctx.store.containersSlice(wid, 0, few).length +
        ctx.store.parentsFirst(wid, budget).length;
      if (r > 0 && (seed === null || r < few)) {
        few = r;
        seed = wid;
      }
    }
    if (seed === null || seen.has(seed)) continue;
    seen.add(seed);
    for (const p of ctx.store.parentsFirst(seed, budget)) push(p);
    for (const c of ctx.store.containersSlice(seed, 0, budget)) push(c);
  }
  const apart = (t: Uint8Array): boolean =>
    indexOf(t, pB, 0) < 0 && indexOf(pB, t, 0) < 0 &&
    indexOf(t, vB, 0) < 0 && indexOf(vB, t, 0) < 0;
  // Proposed by the climb, decided by the bytes (`holdersFrom`).  A frontier
  // left unread past the net is commonness past the hub, which singles nothing
  // out (saturation.md) — read as held.
  const { found, exhausted } = holdersFrom(
    ctx,
    frontier,
    (bytes, y) => {
      if (!ctx.store.hasNext(y)) return null;
      const t = offsetCanon(ctx, bytes().subarray(0, cap));
      return apart(t) && indexOf(t, sp, 0) >= 0 ? y : null;
    },
    {
      containers: false,
      order: "bfs",
      maxDepth: Infinity,
      maxBytes: cap,
      prune: false,
      fan: budget,
      hub: false,
      budget: { n: budget },
      limit: 1,
      skip: seen,
      visits: "holderVisits",
    },
  );
  return found.length > 0 ? "held" : exhausted ? "saturated" : "apart";
}

/** The question's own entity: the longest of the climb's points the question
 *  holds whole, exactly or under the response's equivalence, that has
 *  continuations of its own — `[start, end)` in the question, or null.
 *  `learnt`: only a thing learnt WHOLE, with company of its own as well
 *  (`entitiesIn`'s law), not a piece that inherits continuations. */
export function heldEntity(
  ctx: MindContext,
  question: Uint8Array,
  learnt = false,
): [number, number] | null {
  const points = ctx._edgeAsked?.points;
  if (points === undefined) return null;
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  let best: [number, number] | null = null;
  for (const id of points.slice(0, chainReach(W))) {
    const raw = read(ctx, id, question.length);
    if (raw.length < W || raw.length + W > question.length) continue;
    if (best !== null && raw.length <= best[1] - best[0]) continue;
    let at = indexOf(question, raw, 0);
    if (at < 0 && ctx.canon !== null) {
      const form = ctx.canon(raw);
      if (form.length === raw.length) at = indexOf(question, form, 0);
    }
    if (at < 0 || !cachedHasNext(ctx, id, cache)) continue;
    if (learnt && !ctx.store.learntWhole(id)) continue;
    best = [at, at + raw.length];
  }
  return best;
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

/** The candidate the guide and it say most of one another, the first of equals. */
export function chooseAmong(
  ctx: MindContext,
  candidates: readonly number[],
  guide: Content,
): { id: number; score: number } {
  const capped = hubCap(ctx, candidates);
  const found = argmaxBy(
    capped,
    (c) => {
      const content = contentAt(ctx, c);
      return content === null ? -Infinity : mutual(guide, content);
    },
    -Infinity,
    true,
  );
  return found
    ? { id: found.item, score: found.score }
    : { id: candidates[0], score: -Infinity };
}

function rItemShort(
  ctx: MindContext,
  id: number,
  role?: string,
  score?: number,
): RationaleItem {
  return {
    text: decodeText(read(ctx, id)),
    node: id,
    role,
    score,
  };
}

/** Per offset of `bytes`: 1 when the W-window there is a stored form in more
 *  than √N places — its {@link windowRarity}, both surfaces, as every "places"
 *  reading counts them (scaffolding; see the floor below) — else 0.  Memoised
 *  per byte array while the store is unwritten. */
export function hubWindows(ctx: MindContext, bytes: Uint8Array): Uint8Array {
  const memo = hubWindowMemo.of(ctx._structMemoKey);
  const hit = memo.get(bytes);
  if (hit !== undefined) return hit;
  const W = ctx.space.maxGroup;
  // Floored at the write side's arity: inside ONE deposit's fold a window is
  // already contained by up to `chainReach(W)` chunks and branches, so on a
  // store of a few facts the √N reading would call every window frame — that
  // is fold structure, not corpus commonality.
  const bound = readAllowance(ctx);
  const hub = new Uint8Array(Math.max(0, bytes.length - W + 1));
  for (const [o, id] of windowIds(ctx, bytes)) {
    if (windowRarity(ctx, id, bound + 1) > bound) hub[o] = 1;
  }
  memo.set(bytes, hub);
  return hub;
}
/** Per store state (`_structMemoKey`), then per byte array: a write makes the
 *  reading of the same bytes another one. */
const hubWindowMemo = new LifeMemo<WeakMap<Uint8Array, Uint8Array>>(() =>
  new WeakMap()
);

/** Whether every window of `bytes` the store holds climbs to more forms than a
 *  hub may: common to too many, it tells none, though no other is proposed. */
export function framing(ctx: MindContext, bytes: Uint8Array): boolean {
  const stored = [...windowIds(ctx, bytes).values()];
  return stored.length > 0 &&
    stored.every((id) => edgeAncestors(ctx, id, corpusN(ctx)).saturated);
}

/** The query's SCAFFOLDING CORE, as spans: the bytes every W-window over which
 *  is a hub (see {@link hubWindows}) — what is nothing but frame, where
 *  {@link scaffoldExtents} is what a frame window reaches. */
export function scaffoldSpans(
  ctx: MindContext,
  query: Uint8Array,
): Array<[number, number]> {
  const W = ctx.space.maxGroup;
  const hub = hubWindows(ctx, query);
  if (hub.length <= 0) return [];
  // Every byte lies under some window, so the core is what no NON-hub window
  // reaches: the complement of the discriminating windows' extents.
  const free: number[] = [];
  for (let o = 0; o < hub.length; o++) if (!hub[o]) free.push(o);
  return unexplainedSpans(query.length, windowSpans(free, W));
}

/** The EXTENTS of the query's SCAFFOLDING windows, merged: every byte some
 *  W-window reaches that is a stored form in more than √N places —
 *  corpus-global commonality (commonality.md), the "hub" reading of {@link
 *  hubWindows}.  A window the store never saw is NOT scaffolding.  The extent,
 *  not the core, is what a coverage test needs: a span that still holds one hub
 *  window can be "carried" by any fact that holds that window. */
export function scaffoldExtents(
  ctx: MindContext,
  query: Uint8Array,
): Array<[number, number]> {
  const W = ctx.space.maxGroup;
  const hub = hubWindows(ctx, query);
  const at: number[] = [];
  for (let o = 0; o < hub.length; o++) if (hub[o]) at.push(o);
  return unionSpans(windowSpans(at, W));
}

// ── THE PREFIX SUPPLY ───────────────────────────────────────────────────────
//
// A RETRIEVAL capability, not a grounding one: "which trained forms does this
// byte run OPEN?"  It lived inside a recall tier, which is the wrong altitude
// — it reads the write side's own leaf-id window index and answers a question
// about the STORE, so any mechanism may ask it.

/** Trained forms the query may OPEN, proposed from the write side's own
 *  leaf-id window index — the supply of last resort for prefix completion.
 *
 *  WHY A SECOND SUPPLY EXISTS.  The ranked list prefix completion normally reads
 *  is a resonance list, and resonance cannot rank a proper prefix: a form is as
 *  near as the share of it the question writes, so the longer what it goes on
 *  to say, the further it stands, behind every short form that shares a piece
 *  of the opening — on GEOMETRY, so no k and no re-ranking recovers it.
 *
 *  WHY THIS ROUTE WORKS WHERE THE FOLD DOES NOT.  A query's own fold is
 *  useless here: content addressing is not phrase-position-invariant, so a
 *  standalone prefix folds to a DIFFERENT node than the same bytes sitting
 *  inside a longer deposit, and neither the prefix's own node nor its
 *  ancestors lead to the deposit (measured: the 22-byte prefix of the
 *  photosynthesis form resolves, is shared by 6 contexts, and does not have
 *  the form among its ancestors).  Leaf ids ARE position-invariant — they are
 *  content-addressed on single bytes — and `indexSubSpans` already interns a
 *  flat branch over every canonical WINDOW of a deposit's leaf-id stream, with
 *  containment edges to the chunks that window spans.  A query that is a
 *  prefix therefore shares those window nodes exactly, and reaches the deposit
 *  by climbing containment then parents.  Nothing is added to the write side;
 *  this reads an index training already built.
 *
 *  BOUNDED (bounded-reads.md), AND WITH NO NEW THRESHOLD. The window whose
 * containment is SMALLEST carries the most evidence, and one saturated at
 * `hubBound` carries none — that is the same √N reading of "hub" the rest of
 * the mind uses, not a tuned knob. The upward walk spends a budget of
 * `hubBound` nodes and fans out by W, so a hub query enumerates nothing and the
 * caller stays silent rather than guessing (INVARIANTS.md). Measured on the
 * trained store: the photosynthesis form at a one-byte truncation picks a
 * window with 52 containers, visits 446 nodes, and yields exactly ONE candidate
 * that survives the caller's byte compare — the form itself.
 *
 *  These are PROPOSALS only. Every candidate still faces the byte-exact prefix
 * compare and all three guards below, so a wrong proposal costs one bounded
 * read and can never be voiced (exact-vs-approximate.md). */
export function formsOpenedBy(
  ctx: MindContext,
  query: Uint8Array,
): number[] {
  const store = ctx.store;
  const W = ctx.space.maxGroup;
  // The widest canonical window (W) is the most discriminative one the write
  // side ever interned; a query too short to spell one carries no window
  // evidence.
  const bound = hubBound(ctx);

  let best: number | null = null;
  let bestN = 0;
  for (const wid of windowIds(ctx, query).values()) {
    const n = windowRarity(ctx, wid, bound);
    // Empty says the window spans no chunk; saturated says it is a hub, whose
    // containment discriminates nothing.  Neither is evidence.
    if (n === 0 || n >= bound) continue;
    if (best === null || n < bestN) {
      best = wid;
      bestN = n;
    }
  }
  if (best === null) return [];

  // The forms above the rarest window, proposed by the one ascent
  // (`holdersFrom`); the prefix guards decide them by their bytes.
  return holdersFrom(
    ctx,
    store.containersSlice(best, 0, bound),
    (_bytes, id) => id,
    {
      containers: false,
      order: "bfs",
      maxDepth: Infinity,
      maxBytes: Infinity,
      fan: W,
      hub: false,
      budget: { n: bound },
      limit: Infinity,
      visits: "holderVisits",
    },
  ).found;
}
