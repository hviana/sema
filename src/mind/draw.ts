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
 *  One experience that writes the node many times has many rows and is still one:
 *  how many of the ways end in a context no other ended in says how many of the
 *  rows are another's.  The draw is a function of the store, so the same question
 *  has the same answer.  What the first ways put `W` times past `bound` is past
 *  it, and no more are drawn. */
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
    surfaces.push({
      of: parents,
      rows: store.parentsFirst(id, held.rows.length > 0 ? W * 2 : size),
    });
  }
  let contexts = 0, forms = 0;
  for (const { of, rows } of surfaces) {
    const ends = new Set<number>();
    let led = 0, held = 0, ways = 0, each = 0;
    const past = (): boolean => Math.min(led, held) * each > W * bound;
    // One of each run of rows, then another of each.
    for (let from = 0; from < W && !past(); from++) {
      for (let at = from; at < rows.length; at += W) {
        const way = wayUp(ctx, rows[at], bound, at);
        led += way.contexts;
        held += way.forms;
        ends.add(way.end);
        ways++;
      }
      each = of / ways * ends.size / ways;
    }
    contexts += led * each;
    forms += held * each;
    if (past()) break;
  }
  return { contexts: Math.round(contexts), forms: Math.round(forms) };
}

/** One way up from `x`: what it tells of, and where it ends. */
function wayUp(
  ctx: MindContext,
  x: number,
  bound: number,
  draw: number,
): Above & { readonly end: number } {
  const { store } = ctx;
  let ways = 1, contexts = 0, forms = 0;
  for (;;) {
    if (ctx.meter) ctx.meter.ancestorVisits++;
    contexts += ways *
      ((store.hasNext(x) ? 1 : 0) + store.prevCount(x, bound + 1));
    if (store.learntWhole(x)) forms += ways;
    const rows = store.parentsFirst(x, chainReach(ctx.space.maxGroup));
    if (rows.length === 0) return { contexts, forms, end: x };
    ways *= rows.length < chainReach(ctx.space.maxGroup)
      ? rows.length
      : store.parentsCount(x, bound + 1);
    x = rows[mix(x, draw) % rows.length];
  }
}

/** A number as good as drawn, the same for the same two. */
function mix(x: number, draw: number): number {
  let h = Math.imul(x ^ Math.imul(draw + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return (h ^ h >>> 16) >>> 0;
}
