// holders.ts — the one content-addressed ascent: which forms hold this.

import { LifeMemo } from "../memo.js";
import { MinHeap } from "../derive/src/priority-queue.js";
import type { Hit } from "../store.js";
import type { Vec } from "../vec.js";
import type { MindContext } from "./types.js";
import { chainReach } from "../geometry.js";
import { read } from "./primitives.js";
import { bytesEqual, indexOf } from "../bytes.js";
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
    /** Whether what they hold writes all that is sought. */
    readonly sure: boolean,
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
 *  a piece of one of them.  `writes` says what a node is worth climbing for, and
 *  null where no more is to be read. */
export function* formsAbove(
  ctx: MindContext,
  seeds: readonly number[],
  writes: (id: number) => Writes | null = () => ALL,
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
    const written = rows?.sure ? ALL : writes(id);
    if (written === null) return;
    if (written === NONE) continue;
    const sure = written === ALL;
    if (store.learntWhole(id)) {
      const at = mintedAt(ctx, id);
      if (at === null) short.push(learntAt(ctx, id), id);
      else forms.push(at, id);
    }
    if (!isIndexed(ctx, id)) continue;
    climb(new Rows((n) => store.parentsFirst(id, n), page, sure));
    climb(new Rows((n) => containersOf(ctx, cache, id, n), page, sure));
  }
  yield* told(Number.MAX_VALUE);
  while (short.size > 0) yield short.pop()!.value;
}

/** THE FORMS LEARNT WHOLE THAT WRITE what is sought, in no order: each way is
 *  climbed to its end before another is begun.  Where one decides, that it is
 *  there is all a reader asks, and what everyone writes is met in a few steps. */
function* formsUp(
  ctx: MindContext,
  seeds: readonly number[],
  writes: (id: number) => Writes | null,
): Generator<number> {
  const { store } = ctx, page = chainReach(ctx.space.maxGroup);
  const cache = walkCache(ctx), met = new Set<number>();
  const ways = [new Rows(() => [...seeds], seeds.length + 1, false)];
  for (let way = ways.at(-1); way !== undefined; way = ways.at(-1)) {
    const id = way.next();
    if (id === undefined) ways.pop();
    if (id === undefined || met.has(id)) continue;
    met.add(id);
    const written = way.sure ? ALL : writes(id), sure = written === ALL;
    if (written === null) return;
    if (written === NONE) continue;
    if (sure && store.learntWhole(id)) yield id;
    if (!isIndexed(ctx, id)) continue;
    ways.push(
      new Rows((n) => containersOf(ctx, cache, id, n), page, sure),
      new Rows((n) => store.parentsFirst(id, n), page, sure),
    );
  }
}

/** THE FORMS THAT WRITE a span, met once a response whoever asks, and only as far
 *  as the one that asks for most: who holds it is the same for every reader, and
 *  what each makes of a holder is its own. */
export class Writers {
  private readonly forms: number[] = [];
  private ended = false;
  private readonly walk: Generator<number>;
  constructor(
    private readonly ctx: MindContext,
    seeds: readonly Seed[],
    private readonly budget: { n: number },
    alike: (bytes: Uint8Array) => Uint8Array,
  ) {
    this.walk = formsUp(
      ctx,
      seeds.map(({ id }) => id),
      (id) => budget.n-- > 0 ? writesOf(ctx, seeds, id, alike) : null,
    );
  }
  /** The `i`-th of them, or undefined past the last one met. */
  at(i: number): number | undefined {
    const { meter } = this.ctx;
    if (this.forms.length <= i && !this.ended) {
      if (meter) meter.timeSync("holders", () => this.meet(i));
      else this.meet(i);
    }
    return this.forms[i];
  }
  private meet(i: number): void {
    while (this.forms.length <= i) {
      const { done, value } = this.walk.next();
      if (this.ended = done === true || this.budget.n-- <= 0) return;
      if (this.ctx.meter) this.ctx.meter.holderVisits++;
      this.forms.push(value);
    }
  }
  /** Whether the net ran out before the last of them was met. */
  get exhausted(): boolean {
    return this.budget.n < 0;
  }
}

/** A node a walk begins from, the span sought by it, and where in it the node
 *  stands. */
export interface Seed {
  readonly id: number;
  readonly span: Uint8Array;
  readonly at: number;
}

/** What a node writes of what is sought: nothing, a part that what holds it may
 *  complete, or all of it. */
const NONE = 0, PART = 1, ALL = 2;
type Writes = typeof NONE | typeof PART | typeof ALL;

/** WHETHER A NODE MAY STILL STAND IN ONE of the spans sought.  A node the cut left
 *  inside an occurrence writes a stretch of the span, from where either begins to
 *  where either ends; one that writes the seed beside anything else is in no
 *  occurrence, and what holds it there is in none by it.  So the walk leaves it at
 *  the first piece, and no form is read that does not write the span. */
function writesOf(
  ctx: MindContext,
  seeds: readonly Seed[],
  id: number,
  alike: (bytes: Uint8Array) => Uint8Array,
): Writes {
  if (ctx.meter) ctx.meter.piecesRead++;
  const node = alike(read(ctx, id)), W = ctx.space.maxGroup;
  let most: Writes = NONE;
  for (const { span, at } of seeds) {
    const sought = alike(span), seed = sought.subarray(at, at + W);
    for (
      let o = indexOf(node, seed, 0);
      o >= 0;
      o = indexOf(node, seed, o + 1)
    ) {
      const from = Math.max(0, o - at);
      const to = Math.min(node.length, o - at + sought.length);
      const stretch = sought.subarray(from - o + at, to - o + at);
      if (!bytesEqual(node.subarray(from, to), stretch)) continue;
      if (stretch.length === sought.length) return ALL;
      most = PART;
    }
  }
  return most;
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
  /** The spans sought, where whatever does not write one is no holder. */
  readonly spans?: readonly Seed[];
  /** The equivalence they are written under. */
  readonly alike?: (bytes: Uint8Array) => Uint8Array;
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
  return ctx.meter
    ? ctx.meter.timeSync("holders", () => held(ctx, seeds, decide, walk))
    : held(ctx, seeds, decide, walk);
}

function held<T>(
  ctx: MindContext,
  seeds: readonly number[],
  decide: (bytes: () => Uint8Array, id: number) => T | null,
  walk: HolderWalk,
): { found: T[]; exhausted: boolean } {
  const cache = walkCache(ctx);
  const found: T[] = [];
  const { budget, spans, alike = (b) => b } = walk;
  // A piece read counts as a form does: a window many hold is left in time.
  const writes = (id: number): Writes | null =>
    spans === undefined
      ? ALL
      : budget.n-- > 0
      ? writesOf(ctx, spans, id, alike)
      : null;
  for (const x of formsAbove(ctx, seeds, writes)) {
    if (budget.n-- <= 0) return { found, exhausted: true };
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
  return { found, exhausted: budget.n < 0 };
}
