// relation.ts — what others are asked: the relation a context asks of its thing,
// and whether a question asks one that what was read for it does not tell.

import { indexOf, latin1, placesIn } from "../bytes.js";
import {
  AGREEMENT,
  chainReach,
  FOLD_ARITY,
  phraseCap,
  twoQuanta,
} from "../geometry.js";
import { offsetCanon } from "./align.js";
import { flatId } from "./canonical.js";
import {
  clipped,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import { indexedSpans, type WindowIndex, windowIndex } from "./evidence.js";
import { holdersFrom } from "./holders.js";
import { read, resolve } from "./primitives.js";
import { decodeText } from "./rationale.js";
import { readAllowance } from "./scale.js";
import { rItem, rNode } from "./trace.js";
import type { MindContext } from "./types.js";

/** A context, and the thing it asks something of. */
interface Asked {
  thing: Uint8Array;
  key: number;
  /** What the key says. */
  context: Uint8Array;
  /** Where the thing stands in it. */
  at: number;
  /** What the key and the thing alone were both told. */
  fact: number;
}

/** What a context asks of its thing. */
interface Relation extends Pick<Asked, "thing" | "key" | "fact"> {
  relation: Uint8Array;
}

/** The things of the context `id`, or, where it leads to nothing and is a fact, of
 *  the contexts told it: the fact is told of the thing alone too, and the context
 *  says a window more at least.  Any fact of a context shows that, so its first is
 *  read and none is chosen. */
function thingsOf(ctx: MindContext, id: number, cap: number): Asked[] {
  const W = ctx.space.maxGroup, [fact = id] = ctx.store.nextFirst(id, 1);
  const told = [
    ...new Set([
      ...(fact === id ? [] : [id]),
      ...ctx.store.prevFirst(fact, chainReach(W)),
    ]),
  ].filter((c) => ctx.store.contentLen(c, cap + 1) <= cap)
    .map((c) => ({ id: c, form: offsetCanon(ctx, read(ctx, c)) }));
  return told.flatMap((one, i) =>
    told.slice(i + 1).flatMap((two) => {
      if (fact !== id && one.id !== id) return [];
      const [thing, key] = two.form.length < one.form.length
        ? [two, one]
        : [one, two];
      const at = key.form.length - thing.form.length < W
        ? -1
        : indexOf(key.form, thing.form, 0);
      return at < 0
        ? []
        : [{ thing: thing.form, key: key.id, context: key.form, at, fact }];
    })
  );
}

/** What the context or the fact `id` shows asked of a thing: all a context says
 *  before it or past it, where the fact says that again.  `What is ` stands before
 *  anything, and no fact says it. */
function relationsOf(ctx: MindContext, id: number, cap: number): Relation[] {
  const W = ctx.space.maxGroup;
  return thingsOf(ctx, id, cap).flatMap(({ thing, key, context, at, fact }) => {
    if (at !== 0 && at !== context.length - thing.length) return [];
    const relation = at === 0
      ? context.subarray(thing.length)
      : context.subarray(0, at);
    const by = offsetCanon(ctx, read(ctx, fact, AGREEMENT * cap));
    const [said, ...more] = indexedSpans(relation, windowIndex(by, W), W);
    if (said === undefined || more.length > 0) return [];
    // Less than a window that joins it to its thing is no part of it, where the
    // fact leaves that out.
    const joint = at === 0 ? said[0] : relation.length - said[1];
    return joint < W && spanBytes([said]) === relation.length - joint
      ? [{ thing, key, fact, relation: relation.subarray(...said) }]
      : [];
  });
}

/** Where a fact writes what its contexts ask of its thing. */
export function relationsIn(ctx: MindContext, fact: Uint8Array): Span[] {
  const id = resolve(ctx, fact);
  if (id === null) return [];
  const form = offsetCanon(ctx, fact);
  return relationsOf(ctx, id, phraseCap(fact.length, ctx.space.maxGroup))
    .flatMap(({ relation }) => placesIn(form, relation));
}

/** Whether `by` says all of a relation, in windows of it. */
export function isSaidIn(
  relation: Uint8Array,
  by: Uint8Array,
  W: number,
): boolean {
  return spanBytes(indexedSpans(relation, windowIndex(by, W), W)) ===
    relation.length;
}

/** What was read for a question, and what that leaves of it. */
interface Reading {
  /** The forms proposed for it. */
  readonly proposed: readonly number[];
  /** The forms read, and what of the question they write. */
  readonly read: readonly number[];
  readonly written: readonly Span[];
  /** What is left, and whether a relation the question writes is. */
  readonly left: readonly Span[];
  readonly isLeft: (relation: Span) => boolean;
}

/** THE RELATIONS OTHERS ARE ASKED that a question writes, each of a thing it does
 *  not.
 *
 *  The forms proposed show it, where the question's gist met it; told of too many
 *  for the climb to propose, it is looked for too above the pieces of the question the memory shares with it, the longest first:
 *  the contexts that end in it, and the facts, which write it amid what the
 *  question does.  Past `readAllowance` forms a piece singles none out.  What
 *  stands above a piece is the question's, whatever was read for it: it is looked
 *  for once. */
export class AskedRelations {
  private readonly cap: number;
  private readonly index: WindowIndex;
  private readonly pieces: Array<{ at: Span; id: number }>;
  private readonly above = new Map<number, Relation[]>();
  private readonly tells = new Map<number, Relation[]>();

  constructor(
    private readonly ctx: MindContext,
    private readonly question: Uint8Array,
    /** The question under the response's equivalence. */
    private readonly asked: Uint8Array,
  ) {
    const W = ctx.space.maxGroup;
    this.cap = phraseCap(asked.length, W);
    this.index = windowIndex(asked, W);
    this.pieces = piecesOf(ctx, question);
  }

  /** Whether `id` asks of a thing the question does not write. */
  isOfAnother(id: number): boolean {
    const things = thingsOf(this.ctx, id, this.cap);
    return things.length > 0 &&
      things.every(({ thing }) => this.isUnwritten(thing));
  }

  /** Where the question writes what the fact `id` tells of its thing, and that
   *  thing. */
  placesOf(id: number): { relation: Span[]; thing: Span[] } {
    const tells = this.relationsOf(id);
    const at = (part: "relation" | "thing") =>
      unionSpans(tells.flatMap((t) => placesIn(this.asked, t[part])));
    return { relation: at("relation"), thing: at("thing") };
  }

  /** Whether the question asks of what a fact tells the relation it tells that of
   *  another by: it writes the one right beside the other, where the fact has its
   *  thing.  `The composer of Lover is Richard Rodgers.` answers of which film he is
   *  the composer, and not `the composer of Richard Rodgers`. */
  isTurned(id: number): boolean {
    const { ctx, asked } = this, W = ctx.space.maxGroup;
    return this.relationsOf(id).some(({ thing, relation, fact }) => {
      if (!this.isUnwritten(thing)) return false;
      const form = offsetCanon(ctx, read(ctx, fact, AGREEMENT * this.cap));
      const says = windowIndex(form, W);
      const tells = (at: number): boolean =>
        says.has(latin1(asked, at, at + W));
      return placesIn(form, thing).some(([s, e]) =>
        placesIn(form, relation).some(([a, b]) =>
          b <= s && s - b < twoQuanta(W)
            ? placesIn(asked, form.subarray(a, s)).some(([, end]) => tells(end))
            : e <= a && a - e < twoQuanta(W) &&
              placesIn(asked, form.subarray(e, b)).some(([at]) => tells(at - W))
        )
      );
    });
  }

  /** Whether the question leaves a window of `thing` at least unwritten. */
  private isUnwritten(thing: Uint8Array): boolean {
    const W = this.ctx.space.maxGroup;
    return unexplainedSpans(thing.length, indexedSpans(thing, this.index, W))
      .some((gap) => spanBytes([gap]) >= W);
  }

  /** Whether what a reading leaves is one of them; or, where what was read is one
   *  of them itself and no thing's, is the thing it is asked of: `Date of birth?`
   *  alone answers no `What is Des Clohessy's date of birth?`. */
  owes(reading: Reading): boolean {
    const { proposed, read, left, isLeft } = reading;
    const { ctx, asked, question } = this;
    if (left.length === 0) return false;
    const looked: string[] = [];
    const isOwed = ({ key, relation }: Relation): boolean =>
      !read.includes(key) && placesIn(asked, relation).some(isLeft);
    let owed = proposed.flatMap((id) => this.askedBy(id)).find(isOwed)?.key;
    for (const piece of this.pieces) {
      if (owed !== undefined) break;
      if (clipped([piece.at], left).length === 0) continue;
      looked.push(decodeText(question.subarray(...piece.at)));
      owed = this.askedAbove(piece.id).find(isOwed)?.key;
    }
    ctx.trace?.step(
      "askedOfOthers",
      [
        ...left.map((p) => rItem(question.subarray(...p), "left")),
        ...read.map((id) => rNode(ctx, id, "read")),
      ],
      owed === undefined ? [] : [rNode(ctx, owed, "key")],
      (owed === undefined
        ? "no context asks another thing what is left"
        : "what is left is a relation others are asked — it is owed") +
        `; looked for above ${looked.map((p) => JSON.stringify(p)).join(", ")}`,
    );
    return owed !== undefined || this.asksOfAThing(reading);
  }

  /** Whether the forms read say no more than a relation others are asked, beside
   *  two windows at least of what they leave. */
  private asksOfAThing({ read, written, left }: Reading): boolean {
    const { ctx, asked, question } = this, W = ctx.space.maxGroup;
    if (
      !left.some((s) => spanBytes([s]) >= twoQuanta(W)) ||
      read.some((id) => thingsOf(ctx, id, this.cap).length > 0)
    ) return false;
    const says = unionSpans([...written]);
    const key = this.pieces
      .filter(({ at }) => spanBytes(clipped([at], says)) === spanBytes([at]))
      .flatMap(({ id }) => this.askedAbove(id))
      .find(({ relation }) =>
        placesIn(asked, relation).some((at) =>
          spanBytes(clipped(says, unexplainedSpans(asked.length, [at]))) < W
        )
      )?.key;
    ctx.trace?.step(
      "askedOfAThing",
      [
        ...read.map((id) => rNode(ctx, id, "read")),
        ...left.map((p) => rItem(question.subarray(...p), "left")),
      ],
      key === undefined ? [] : [rNode(ctx, key, "key")],
      key === undefined
        ? "what was read is no thing others are asked of, nor only a relation"
        : "what was read says only a relation others are asked — whose it is, is owed",
    );
    return key !== undefined;
  }

  /** What a form shows asked of its thing, read once. */
  private relationsOf(id: number): Relation[] {
    let tells = this.tells.get(id);
    if (tells === undefined) {
      tells = relationsOf(this.ctx, id, this.cap);
      this.tells.set(id, tells);
    }
    return tells;
  }

  /** The relations the question writes that `id` shows asked of a thing it does
   *  not. */
  private askedBy(id: number): Relation[] {
    return this.relationsOf(id).filter(({ thing, relation }) =>
      indexOf(this.asked, relation, 0) >= 0 && this.isUnwritten(thing)
    );
  }

  /** The relations the question writes that contexts and facts above `piece` show
   *  asked of a thing it does not, the oldest of each. */
  private askedAbove(piece: number): Relation[] {
    const known = this.above.get(piece);
    if (known !== undefined) return known;
    const { ctx, cap, asked, index } = this, W = ctx.space.maxGroup;
    const met = new Map<string, Relation>(), tried = new Map<string, number>();
    holdersFrom(ctx, [piece], (bytes, key) => {
      if (ctx.store.contentLen(key, cap + 1) > cap) return null;
      // Whichever thing stands beside what both write, it is a relation or not: a
      // naming's reach of them tells.
      const form = offsetCanon(ctx, bytes());
      const both = indexedSpans(form, index, W)
        .map((run) => latin1(form, ...run)).join("\0");
      const times = tried.get(both) ?? 0;
      if (both === "" || times === chainReach(W)) return null;
      tried.set(both, times + 1);
      for (const asks of this.askedBy(key)) {
        const name = latin1(asks.relation);
        if (!met.has(name)) met.set(name, asks);
      }
      return null;
    }, {
      maxBytes: cap,
      budget: { n: readAllowance(ctx) },
      limit: 1,
      visits: "holderVisits",
    });
    const found = [...met.values()];
    this.above.set(piece, found);
    return found;
  }
}

/** The longest pieces of the question the memory holds a node of, past a window
 *  and within what the fold leaves in one, the longest first. */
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
