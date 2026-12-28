// holders.ts — the one content-addressed ascent: who holds this window.

import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
import { read } from "./primitives.js";

/** Session cache of the identity walks' pure reads (capped bytes,
 *  parent pages, container pages), keyed by the write-invalidated structural
 *  lifecycle object. One response issues many walks whose ancestries overlap
 *  heavily (pair sides repeat across combos, and synonym walks revisit the
 *  same neighbourhoods); the store is read-only while a response is in flight,
 *  so every one of these reads is a pure function of the id — repeats cost a
 *  Map hit instead of a SQL statement or a byte reconstruction. */
export interface WalkCache {
  /** id → prefix bytes read so far + whether they are the COMPLETE bytes
   *  (shorter than the cap that read them). */
  reads: Map<number, { b: Uint8Array; complete: boolean }>;
  parents: Map<number, Page>;
  containers: Map<number, Page>;
}

/** The first rows of a node's list and the limit they were read under. */
interface Page {
  ids: number[];
  limit: number;
}

const WALK_CACHE_MAX = 100_000;

const walkCaches = new LifeMemo<WalkCache>(
  () => ({ reads: new Map(), parents: new Map(), containers: new Map() }),
  (c) => c.reads.size + c.parents.size + c.containers.size >= WALK_CACHE_MAX,
);

export function walkCache(ctx: MindContext): WalkCache | null {
  return ctx.climbMemo === null ? null : walkCaches.of(ctx._structMemoKey);
}

export function cachedRead(
  ctx: MindContext,
  cache: WalkCache | null,
  id: number,
  cap: number,
): Uint8Array {
  if (cache === null) return read(ctx, id, cap + 1);
  const hit = cache.reads.get(id);
  // A cached COMPLETE read serves any cap; a cached truncated read serves
  // any cap it already covers (the caller only checks `length > cap`).
  if (hit !== undefined && (hit.complete || hit.b.length > cap)) return hit.b;
  const b = read(ctx, id, cap + 1);
  cache.reads.set(id, { b, complete: b.length <= cap });
  return b;
}

/** A node's first `limit` rows, from the cache when the page it holds answers
 *  that limit — a page shorter than the limit it was read under is the whole
 *  list, and one read under a larger limit holds this one's prefix (a LIMITed
 *  read keeps the full read's order). */
function cachedPage(
  pages: Map<number, Page> | undefined,
  id: number,
  limit: number,
  readPage: (limit: number) => number[],
): number[] {
  if (pages === undefined) return readPage(limit);
  const hit = pages.get(id);
  if (hit !== undefined && (hit.ids.length < hit.limit || hit.limit >= limit)) {
    return hit.ids.length > limit ? hit.ids.slice(0, limit) : hit.ids;
  }
  const ids = readPage(limit);
  pages.set(id, { ids, limit });
  return ids;
}

function cachedParents(
  ctx: MindContext,
  cache: WalkCache | null,
  id: number,
  limit: number,
): number[] {
  return cachedPage(
    cache?.parents,
    id,
    limit,
    (n) => ctx.store.parentsFirst(id, n),
  );
}

function cachedContainers(
  ctx: MindContext,
  cache: WalkCache | null,
  id: number,
  limit: number,
): number[] {
  return cachedPage(
    cache?.containers,
    id,
    limit,
    (n) => ctx.store.containersSlice(id, 0, n),
  );
}

/** How a holders walk climbs — the parameters in which the engine's readers
 *  legitimately differ, each named once. */
export interface HolderWalk {
  /** Surfaces climbed from each node: the chunks it IS (parents) and the
   *  chunks it SPANS (containers). */
  readonly containers: boolean;
  /** Depth first (a stack) or breadth first (a queue). */
  readonly order: "dfs" | "bfs";
  /** Levels above the seeds a node may be expanded from. */
  readonly maxDepth: number;
  /** Bytes read per visited node; a node longer than this cannot be a holder
   *  and, its ancestors being larger still, its branch is PRUNED.  Infinity
   *  reads whole forms and prunes nothing. */
  readonly maxBytes: number;
  /** Rows read per node and surface.  With `hub`, a node whose surface holds
   *  MORE than this many rows is a hub and is not expanded through it (read
   *  one past the page to tell a full page from a saturated one, test/34). */
  readonly fan: number;
  readonly hub: boolean;
  /** The net: pops shared by every walk of one tier.  Running out is an
   *  abstention, reported as such — never read as "nothing is held". */
  readonly budget: { n: number };
  /** Holders that decide the walk. */
  readonly limit: number;
  /** Whether a node longer than `maxBytes` is pruned (else it is read up to
   *  the cap and decided on that prefix). */
  readonly prune?: boolean;
  /** Nodes never visited (already read below the seeds). */
  readonly skip?: Iterable<number>;
  /** The meter's name for one visit. */
  readonly visits?: "junctionPops" | "holderVisits";
  /** Counts the pages that came back full: rows may lie unread past each, so
   *  a walk that found nothing has not read every holder (role.ts). */
  readonly cut?: { n: number };
}

/** THE HOLDERS of byte material — the one exploration of the content-addressed
 *  ascent.  No index says who holds a span: a window's containment rows are
 *  the chunks it OVERLAPS, so holders are PROPOSED by climbing from content-
 *  addressed seeds through parents and containers, and DECIDED by their own
 *  bytes (`decide`, which reads the node's bytes and returns a holder or
 *  null) — exact decides, the climb proposes.  Returns the holders found and
 *  whether the net ran out first. */
export function holdersFrom<T>(
  ctx: MindContext,
  seeds: readonly number[],
  decide: (bytes: () => Uint8Array, id: number) => T | null,
  walk: HolderWalk,
): { found: T[]; exhausted: boolean } {
  const cache = walkCache(ctx);
  const found: T[] = [];
  const seen = new Set<number>([...seeds, ...(walk.skip ?? [])]);
  const frontier: Array<{ id: number; d: number }> = seeds.map((id) => ({
    id,
    d: 0,
  }));
  let head = 0;
  const pending = (): boolean =>
    walk.order === "dfs" ? frontier.length > 0 : head < frontier.length;
  const take = (): { id: number; d: number } =>
    walk.order === "dfs" ? frontier.pop()! : frontier[head++];
  // OLDEST FIRST: rows come back in insertion order, and a stack visits the
  // first-listed first only when they are pushed in reverse — ties are the
  // corpus's order (determinism.md), the same for every walk.
  const push = (ids: readonly number[], d: number): void => {
    if (walk.cut !== undefined && ids.length >= walk.fan) walk.cut.n++;
    if (walk.hub && ids.length > walk.fan) return;
    if (walk.order === "bfs") {
      // A queue is read from its head: of what stands past the visits left, one
      // tells that the net ran out, and the rest are never reached.
      const last = head + walk.budget.n + 1;
      for (const id of ids) {
        if (frontier.length >= last) break;
        if (seen.has(id)) continue;
        seen.add(id);
        frontier.push({ id, d });
      }
      return;
    }
    const fresh = ids.filter((p) => !seen.has(p));
    for (const p of fresh) seen.add(p);
    for (const p of fresh.reverse()) frontier.push({ id: p, d });
  };
  const rows = walk.hub ? walk.fan + 1 : walk.fan;
  while (pending() && found.length < walk.limit) {
    if (walk.budget.n-- <= 0) return { found, exhausted: true };
    const { id: x, d } = take();
    if (ctx.meter) ctx.meter[walk.visits ?? "junctionPops"]++;
    // Bytes are read when the decision asks for them — or first, when a node
    // past the cap prunes its branch before anything else is read above it.
    let f: Uint8Array | undefined;
    const bytesOf = (): Uint8Array =>
      f ??= Number.isFinite(walk.maxBytes)
        ? cachedRead(ctx, cache, x, walk.maxBytes)
        : read(ctx, x);
    if (walk.prune !== false && Number.isFinite(walk.maxBytes)) {
      if (bytesOf().length > walk.maxBytes) continue; // prune the branch
    }
    const held = decide(bytesOf, x);
    if (held !== null) found.push(held);
    if (d >= walk.maxDepth) continue;
    push(cachedParents(ctx, cache, x, rows), d + 1);
    if (walk.containers) push(cachedContainers(ctx, cache, x, rows), d + 1);
  }
  return { found, exhausted: false };
}
