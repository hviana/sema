// draw.ts — how many contexts a node leads to, and how many forms hold it, told
// from a few ways up.
//
// To count what a common node leads to is to meet it, and every meeting is a
// read: counted to √N, each window a question shares with everyone cost what the
// corpus is large.  A way up chosen at random tells how many there are instead:
// where a node has `r` rows above it, the one taken stands for all of them, so the
// what is counted at each step, times the rows passed to get there, is on average
// what there is above (Knuth's estimate of a tree by its paths).  What is
// read is the ways drawn, whatever the corpus.

import type { MindContext } from "./types.js";
import { chainReach } from "../geometry.js";

/** What is above a node. */
export interface Above {
  /** The contexts it leads to. */
  readonly contexts: number;
  /** The forms learnt whole that hold it. */
  readonly forms: number;
}

/** WHAT IS ABOVE `id`, by `W²` ways up: half from its containment
 *  rows and half from its parents, or all from the one it has.
 *
 *  A row is any of those there are, as likely as another: they are kept by age,
 *  and what was learnt first is shared most.  The ways go in `W` groups, each
 *  spread over the rows, and the middle one tells: a way through a hub stands
 *  for so many that the mean would be its own.
 *
 *  One experience that writes the node many times has many rows and is still one:
 *  how many of the ways end in a context no other ended in says how many of the
 *  rows are another's.  The draw is a function of the store, so the same question
 *  has the same answer.  Two groups that put `W` times past `bound` leave it past,
 *  and no more are drawn. */
export function drawnAbove(
  ctx: MindContext,
  id: number,
  bound: number,
): Above {
  return ctx.meter
    ? ctx.meter.timeSync("draw", () => drawn(ctx, id, bound))
    : drawn(ctx, id, bound);
}

function drawn(ctx: MindContext, id: number, bound: number): Above {
  const { store } = ctx, W = ctx.space.maxGroup, size = chainReach(W);
  const held = store.containersSpread(id, W, W);
  const parents = store.parentsCount(id, W * bound);
  const surfaces: Array<{ of: number; rows: readonly number[] }> = [];
  if (held.rows.length > 0) surfaces.push(held);
  if (parents > 0) {
    const most = Math.min(parents, held.rows.length > 0 ? W * 2 : size);
    surfaces.push({
      of: parents,
      rows: Array.from(
        { length: most },
        (_, i) => store.parentAt(id, Math.floor((i + 0.5) * parents / most)),
      ),
    });
  }
  let contexts = 0, forms = 0;
  for (const { of, rows } of surfaces) {
    const ends = new Set<number>(), groups: Above[] = [];
    let ways = 0, past = 0;
    // A group is one of each run of rows.
    for (let from = 0; from < W && from < rows.length && past < 2; from++) {
      let led = 0, held = 0, n = 0;
      for (let at = from; at < rows.length; at += W, n++) {
        const way = wayUp(ctx, rows[at], bound, at);
        led += way.contexts;
        held += way.forms;
        ends.add(way.end);
      }
      ways += n;
      groups.push({ contexts: led * of / n, forms: held * of / n });
      if (Math.min(led, held) * of / n > W * bound) past++;
    }
    const apart = ends.size / ways;
    contexts += apart * median(groups.map((g) => g.contexts));
    forms += apart * median(groups.map((g) => g.forms));
    if (Math.min(contexts, forms) > bound) break;
  }
  return { contexts: Math.round(contexts), forms: Math.round(forms) };
}

/** The middle of `values`: between the two there, where they are even. */
function median(values: readonly number[]): number {
  const by = [...values].sort((a, b) => a - b), n = by.length;
  return (by[(n - 1) >> 1] + by[n >> 1]) / 2;
}

/** One way up from `x`: what it tells of, and where it ends. */
function wayUp(
  ctx: MindContext,
  x: number,
  bound: number,
  draw: number,
): Above & { readonly end: number } {
  const { store } = ctx, few = chainReach(ctx.space.maxGroup);
  let ways = 1, contexts = 0, forms = 0;
  for (;;) {
    if (ctx.meter) ctx.meter.ancestorVisits++;
    // Only what was learnt whole bears an edge.
    if (store.learntWhole(x)) {
      forms += ways;
      contexts += ways *
        ((store.hasNext(x) ? 1 : 0) + store.prevCount(x, bound + 1));
    }
    const first = store.parentsFirst(x, few);
    if (first.length === 0) return { contexts, forms, end: x };
    const rows = first.length < few
      ? first.length
      : store.parentsCount(x, bound + 1);
    const at = mix(x, draw) % rows;
    ways *= rows;
    x = first[at] ?? store.parentAt(x, at);
  }
}

/** A number as good as drawn, the same for the same two. */
function mix(x: number, draw: number): number {
  let h = Math.imul(x ^ Math.imul(draw + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return (h ^ h >>> 16) >>> 0;
}
