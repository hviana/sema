// relation.ts — what a context asks of its thing.
//
// A fact is told of a thing by what leads to it: of the contexts of one fact, one is
// the thing and another the thing and what ASKS for the fact (`Winterborn director`),
// which the fact says again beside the thing.  That is the RELATION, a run of bytes
// like any other.

import { bytesEqual, indexOf, placesIn } from "../bytes.js";
import { chainReach, FOLD_ARITY, phraseCap, sampleOf } from "../geometry.js";
import { offsetCanon } from "./align.js";
import { flatId } from "./canonical.js";
import { meets, type Span, spanBytes } from "./derivation.js";
import { indexedSpans, windowIndex } from "./evidence.js";
import { holdersFrom } from "./holders.js";
import { read, resolve } from "./primitives.js";
import type { MindContext } from "./types.js";

/** What leads to a fact. */
export interface Context {
  readonly id: number;
  /** As the question is read. */
  readonly bytes: Uint8Array;
}

/** The contexts of a fact no longer than `cap`. */
export function contextsOf(
  ctx: MindContext,
  fact: number,
  cap: number,
): Context[] {
  return ctx.store.prevFirst(fact, chainReach(ctx.space.maxGroup))
    .filter((id) => ctx.store.contentLen(id, cap + 1) <= cap)
    .map((id) => ({ id, bytes: offsetCanon(ctx, read(ctx, id)) }));
}

/** Whether one context goes on from another, a window at least: that one is the
 *  thing, and asks nothing. */
export function goesOn(
  { bytes: one }: Context,
  { bytes: from }: Context,
  W: number,
): boolean {
  return one.length - from.length >= W &&
    (bytesEqual(one.subarray(0, from.length), from) ||
      bytesEqual(one.subarray(one.length - from.length), from));
}

/** What a context asks of the thing it opens or ends with: what else it says, which
 *  the fact says again, but for less than a window that joins the two.  `What is `
 *  stands before anything, and no fact says it. */
export function relationOf(
  context: Uint8Array,
  thing: Uint8Array,
  fact: Uint8Array,
  W: number,
): Uint8Array | null {
  const at = indexOf(context, thing, 0), end = context.length - thing.length;
  if (at !== 0 && at !== end || end < W) return null;
  const rest = at === 0
    ? context.subarray(thing.length)
    : context.subarray(0, at);
  const [said, ...more] = indexedSpans(rest, windowIndex(fact, W), W);
  return said === undefined || more.length > 0 ||
      rest.length - spanBytes([said]) >= W
    ? null
    : rest.subarray(...said);
}

/** Where a fact writes what its contexts ask of its thing. */
export function relationsIn(ctx: MindContext, fact: Uint8Array): Span[] {
  const id = resolve(ctx, fact);
  if (id === null) return [];
  const W = ctx.space.maxGroup, form = offsetCanon(ctx, fact);
  const contexts = contextsOf(ctx, id, phraseCap(fact.length, W));
  return contexts
    .filter((c) => !contexts.some((other) => goesOn(other, c, W)))
    .flatMap((c) =>
      contexts.filter((thing) =>
        goesOn(c, thing, W) && indexOf(form, thing.bytes, 0) >= 0
      ).flatMap((thing) => {
        const relation = relationOf(c.bytes, thing.bytes, form, W);
        return relation === null ? [] : placesIn(form, relation);
      })
    );
}

/** WHO IS ASKED what is `left` of a question: of each piece of it the memory holds a
 *  node of, the longest first, a context that asks a relation the question writes.
 *  How many forms stand above a piece is the corpus's; what it is shows in the first
 *  of them, so a sample is read. */
export function askedOfOthers(
  ctx: MindContext,
  question: Uint8Array,
  left: readonly Span[],
): number[] {
  const W = ctx.space.maxGroup, asked = offsetCanon(ctx, question);
  const cap = phraseCap(question.length, W), out: number[] = [];
  const asks = (fact: number): boolean => {
    const form = offsetCanon(ctx, read(ctx, fact, cap));
    const contexts = contextsOf(ctx, fact, cap);
    return contexts.some((key) =>
      contexts.some((thing) => {
        const relation = goesOn(key, thing, W)
          ? relationOf(key.bytes, thing.bytes, form, W)
          : null;
        return relation !== null && indexOf(asked, relation, 0) >= 0;
      })
    );
  };
  /** Of each fact met, whether it is asked so: many forms lead to one. */
  const met = new Map<number, boolean>();
  const isAsked = (id: number): boolean => {
    const [fact = id] = ctx.store.nextFirst(id, 1);
    // What is asked of a thing is what one context says past another.
    if (
      ctx.store.prevCount(fact, 2) < 2 ||
      ctx.store.contentLen(id, cap + 1) > cap
    ) return false;
    if (!met.has(fact)) met.set(fact, asks(fact));
    return met.get(fact)!;
  };
  const known: Span[] = [];
  for (const { at, id } of piecesOf(ctx, question)) {
    if (!left.some((part) => meets(part, at))) continue;
    if (known.some((more) => meets(more, at))) continue;
    const { found } = holdersFrom(
      ctx,
      [id],
      (_bytes, form) => isAsked(form) ? form : null,
      {
        maxBytes: cap,
        budget: { n: sampleOf(W) },
        limit: 1,
        visits: "holderVisits",
      },
    );
    if (found.length > 0) known.push(at);
    out.push(...found);
  }
  return out;
}

/** The longest pieces of a question the memory holds a node of, past a window and
 *  within what the fold leaves in one, the longest first. */
function piecesOf(
  ctx: MindContext,
  question: Uint8Array,
): Array<{ at: Span; id: number }> {
  const W = ctx.space.maxGroup, pieces: Array<{ at: Span; id: number }> = [];
  const nodeOf = ctx.store.flatSpans?.(question) ??
    ((s: number, e: number) => flatId(ctx, question.subarray(s, e)));
  for (let s = 0, end = 0; s + W < question.length; s++) {
    const last = Math.min(question.length, s + FOLD_ARITY);
    for (let e = last; e > Math.max(end, s + W); e--) {
      const id = nodeOf(s, e);
      if (id === null) continue;
      pieces.push({ at: [s, e], id });
      end = e;
    }
  }
  return pieces.sort((x, y) => spanBytes([y.at]) - spanBytes([x.at]));
}
