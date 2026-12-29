// holders.ts — the one content-addressed ascent: which forms hold this.

import { LifeMemo } from "../memo.js";
import { MinHeap } from "../derive/src/priority-queue.js";
import type { Hit } from "../store.js";
import type { Vec } from "../vec.js";
import type { MindContext } from "./types.js";
import { chainReach } from "../geometry.js";
import { read } from "./primitives.js";
import { BARE, isIndexed, learntAt, mintedAt } from "./canonical.js";

/** Session cache of the identity walks' reads, keyed by the
 *  write-invalidated structural lifecycle object: one response issues many
 *  walks over the same forms, and the store is read-only while it is in
 *  flight. */
export interface WalkCache {
  /** id → prefix bytes read so far + whether they are the COMPLETE bytes
   *  (shorter than the cap that read them). */
  reads: Map<number, { b: Uint8Array; complete: boolean }>;
  /** id → the first of its containers, and how many were asked for. */
  containers: Map<number, { ids: number[]; limit: number }>;
}

const WALK_CACHE_MAX = 100_000;

const walkCaches = new LifeMemo<WalkCache>(
  () => ({ reads: new Map(), containers: new Map() }),
  (c) => c.reads.size + c.containers.size >= WALK_CACHE_MAX,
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
  // any cap it already covers, and neither shows more than was asked for.
  if (hit !== undefined && (hit.complete || hit.b.length > cap)) {
    return hit.b.length > cap ? hit.b.subarray(0, cap + 1) : hit.b;
  }
  const b = read(ctx, id, cap + 1);
  cache.reads.set(id, { b, complete: b.length <= cap });
  return b;
}

/** The first `limit` containers of a node, or more where more were read. */
function containersOf(
  ctx: MindContext,
  cache: WalkCache | null,
  id: number,
  limit: number,
): number[] {
  const hit = cache?.containers.get(id);
  // Shorter than what was asked for, it is the whole list.
  if (hit !== undefined && (hit.ids.length < hit.limit || hit.limit >= limit)) {
    return hit.ids;
  }
  const ids = ctx.store.containersSlice(id, 0, limit);
  cache?.containers.set(id, { ids, limit });
  return ids;
}

/** The rows of one node on one surface, the chunks it IS a part of (parents)
 *  or those it SPANS (containers), read in pages that double.  Rows stand in
 *  the order they were written, which is that of their ids. */
class Rows {
  private at = 0;
  private page: number;
  private rows: number[];
  constructor(
    private readonly read: (limit: number) => number[],
    page: number,
  ) {
    this.rows = read(this.page = page);
  }
  next(): number | undefined {
    if (this.at >= this.page && this.at === this.rows.length) {
      this.rows = this.read(this.page = 2 * this.at);
    }
    return this.at < this.rows.length ? this.rows[this.at++] : undefined;
  }
}

/** THE FORMS LEARNT WHOLE THAT HOLD the nodes `seeds`, those among them too,
 *  THE OLDEST FIRST.
 *
 *  How many nodes stand between a unit and a form that holds it is the cut's to
 *  say, and so is which of them is reached first.  So the nodes are only the
 *  way: they are climbed lowest id first, across every surface at once, and a
 *  form is told once nothing left to climb can lead to an older one: its deposit
 *  minted its flat node last ({@link mintedAt}).  One too short to have its own
 *  waits for the next that was learnt after it ({@link learntAt}).  What a reader
 *  is told is then the same wherever the cut fell, however soon it stops, and the
 *  climb is no longer than the forms told: a node older than the last of them is
 *  a piece of one of them. */
export function* formsAbove(
  ctx: MindContext,
  seeds: readonly number[],
): Generator<number> {
  const { store } = ctx, page = chainReach(ctx.space.maxGroup);
  const cache = walkCache(ctx);
  const met = new Set<number>();
  // Each by the number that orders it, the lowest first.
  const nodes = new MinHeap<Rows | null>();
  const forms = new MinHeap<number>(), short = new MinHeap<number>();
  const climb = (rows: Rows): void => {
    const id = rows.next();
    if (id !== undefined) nodes.push(id, rows);
  };
  function* told(before: number): Generator<number> {
    while (forms.first <= before) {
      const form = forms.pop()!.value;
      if (short.size > 0) {
        const at = learntAt(ctx, form);
        while (at < BARE && short.first < at) yield short.pop()!.value;
      }
      yield form;
    }
  }
  for (const id of seeds) nodes.push(id, null);
  for (let node = nodes.pop(); node !== undefined; node = nodes.pop()) {
    const { priority: id, value: rows } = node;
    if (forms.first <= id) yield* told(id);
    if (rows !== null) climb(rows);
    if (met.has(id)) continue;
    met.add(id);
    if (store.learntWhole(id)) {
      const at = mintedAt(ctx, id);
      if (at === null) short.push(learntAt(ctx, id), id);
      else forms.push(at, id);
    }
    if (!isIndexed(ctx, id)) continue;
    climb(new Rows((n) => store.parentsFirst(id, n), page));
    climb(new Rows((n) => containersOf(ctx, cache, id, n), page));
  }
  yield* told(Number.MAX_VALUE);
  while (short.size > 0) yield short.pop()!.value;
}

/** What a holders walk reads, and where it ends. */
export interface HolderWalk {
  /** Bytes read of a form: past them it is decided on that prefix. */
  readonly maxBytes: number;
  /** THE NET: the forms left to read, shared by every walk of one tier.
   *  Running out is an abstention, reported as such — never read as "nothing is
   *  held".  Forms, not nodes: how many nodes lead to one is the cut's. */
  readonly budget: { n: number };
  /** Holders that decide the walk. */
  readonly limit: number;
  /** The meter's name for one form read. */
  readonly visits?: "junctionPops" | "holderVisits";
}

/** THE HOLDERS of byte material.  No index says who holds a span longer than a
 *  window, so the forms above content-addressed seeds are PROPOSED
 *  ({@link formsAbove}) and DECIDED by their own bytes (`decide`, which returns
 *  a holder or null).  Returns the holders found and whether the net ran out
 *  first. */
export function holdersFrom<T>(
  ctx: MindContext,
  seeds: readonly number[],
  decide: (bytes: () => Uint8Array, id: number) => T | null,
  walk: HolderWalk,
): { found: T[]; exhausted: boolean } {
  const cache = walkCache(ctx);
  const found: T[] = [];
  for (const x of formsAbove(ctx, seeds)) {
    if (walk.budget.n-- <= 0) return { found, exhausted: true };
    if (ctx.meter) ctx.meter[walk.visits ?? "junctionPops"]++;
    let f: Uint8Array | undefined;
    const held = decide(
      () =>
        f ??= Number.isFinite(walk.maxBytes)
          ? cachedRead(ctx, cache, x, walk.maxBytes)
          : read(ctx, x),
      x,
    );
    if (held === null) continue;
    found.push(held);
    if (found.length >= walk.limit) break;
  }
  return { found, exhausted: false };
}

/** THE FORMS A VECTOR PROPOSES, nearest first, `k` of them.
 *
 *  The index holds every piece the cut left, for a question that writes a part
 *  of a form is near that part and not the form.  But a piece is only the way
 *  to what was learnt: standing for itself, it would be a rival, or a voter, or
 *  an answer, in one store and not in another that learnt the same.  So it
 *  proposes the forms that hold it, as near as it is; and one that more than `k`
 *  hold tells none of them. */
export async function formsNear(
  ctx: MindContext,
  v: Vec,
  k: number,
): Promise<Hit[]> {
  const { store } = ctx, near = new Map<number, Hit>();
  const hits = await store.resonate(v, k * chainReach(ctx.space.maxGroup));
  for (const { id, score } of hits) {
    const forms: number[] = [];
    if (store.learntWhole(id)) forms.push(id);
    else {for (const x of formsAbove(ctx, [id])) {
        if (forms.push(x) > k) break;
      }}
    if (forms.length > k) continue;
    for (const x of forms) {
      if (!near.has(x)) near.set(x, { id: x, score });
      if (near.size === k) return [...near.values()];
    }
  }
  return [...near.values()];
}
