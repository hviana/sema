// relation.ts — what others are asked: the relation a context asks of its thing,
// and whether a question asks one that what was read for it does not tell.

import { bytesEqual, indexOf, latin1, placesIn } from "../bytes.js";
import {
  AGREEMENT,
  chainReach,
  FOLD_ARITY,
  phraseCap,
  sampleOf,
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
import { rItem, rNode } from "./trace.js";
import type { MindContext } from "./types.js";
import { framing } from "./windows.js";

/** A context, and the thing it asks something of. */
interface Asked {
  thing: Uint8Array;
  /** The thing alone, as a context. */
  alone: number;
  key: number;
  /** What the key says. */
  context: Uint8Array;
  /** Where the thing stands in it. */
  at: number;
  /** What the key and the thing alone were both told. */
  fact: number;
}

/** What a context asks of its thing. */
interface Relation extends Asked {
  relation: Uint8Array;
}

/** The contexts told what `id` is, or `id` where it leads to nothing and is a fact,
 *  each with its thing: the fact is told of the thing alone too, and the context
 *  says a window more at least.  Any fact of a context shows that, so its first is
 *  read and none is chosen. */
function askedWith(ctx: MindContext, id: number, cap: number): Asked[] {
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
      const [thing, key] = two.form.length < one.form.length
        ? [two, one]
        : [one, two];
      const at = key.form.length - thing.form.length < W
        ? -1
        : indexOf(key.form, thing.form, 0);
      return at < 0 ? [] : [{
        thing: thing.form,
        alone: thing.id,
        key: key.id,
        context: key.form,
        at,
        fact,
      }];
    })
  );
}

/** Whether `id` is what was asked, its thing, or the fact both were told. */
const isOf = (id: number) => ({ key, alone, fact }: Asked): boolean =>
  key === id || alone === id || fact === id;

/** What the context or the fact `id` shows asked of a thing: all a context says
 *  before it or past it, where the fact says that again and writes the thing.
 *  `What is ` stands before anything, and no fact says it.  What others are asked
 *  of is a thing itself: `The Secret`, of whose `director` the fact tells, asks no
 *  `The ` of a `Secret` told the same. */
function relationsOf(ctx: MindContext, id: number, cap: number): Relation[] {
  const W = ctx.space.maxGroup;
  const asks = askedWith(ctx, id, cap).flatMap((asked) => {
    const { thing, context, at, fact } = asked;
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
    return joint < W && spanBytes([said]) === relation.length - joint &&
        indexOf(by, thing, 0) >= 0
      ? [{ ...asked, relation: relation.subarray(...said) }]
      : [];
  });
  const things = new Set(asks.map(({ alone }) => alone));
  return asks.filter((a) => !things.has(a.key) && isOf(id)(a));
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

/** Where a question writes a thing, with what it asks of it. */
interface Standing {
  readonly thing: Span;
  readonly whole: Span;
  /** Which way from the thing what is asked stands: before it, past it, or 0. */
  readonly way: number;
}

/** What was read for a question, and what that leaves of it. */
interface Reading {
  /** The forms proposed for it. */
  readonly proposed: readonly number[];
  /** The forms read, and what of the question they write. */
  readonly read: readonly number[];
  readonly written: readonly Span[];
  /** The facts they were told. */
  readonly of: readonly number[];
  /** What is left, and whether a relation the question writes is. */
  readonly left: readonly Span[];
  readonly isLeft: (relation: Span) => boolean;
}

/** THE RELATIONS OTHERS ARE ASKED that a question writes, each of a thing it does
 *  not.
 *
 *  The forms proposed show it, where the question's gist met it; told of too many
 *  for the climb to propose, it is looked for too above the pieces of the question
 *  the memory shares with it, the longest first: the contexts that end in it, and
 *  the facts, which write it amid what the question does.  Above each `sampleOf(W)`
 *  forms are read, for what others are asked in it most of them show.  What stands above a piece is the question's,
 *  whatever was read for it: it is looked for once. */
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
    const things = askedWith(this.ctx, id, this.cap).filter(isOf(id));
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

  /** Whether the question writes what a fact is told of: more than a window, or one
   *  that is no frame of its own, as `What`, a song, is. */
  isAskedOf(fact: number): boolean {
    const W = this.ctx.space.maxGroup;
    return this.placesOf(fact).thing.some(([s, e]) =>
      e - s > W ||
      e - s === W && !framing(this.ctx, this.question.subarray(s, e))
    );
  }

  /** Whether a relation the question writes `at` a place is asked of what one of
   *  the facts `others` tells, and of none of `facts`: fewer windows stand between,
   *  or as many and it goes on outward from that one alone, past its relation as
   *  that is past its thing.  `the place of death of the director of B`, after
   *  `the director of A?`, is asked of who directed B; `A's director's birthplace`
   *  is of who directed A, whatever comes next. */
  isNearer(
    at: Span,
    facts: readonly number[],
    others: readonly number[],
  ): boolean {
    const W = this.ctx.space.maxGroup, size = at[1] - at[0];
    // A thing that only shares a piece with it is none it is asked of.
    const isPiece = ({ thing: [s, e] }: Standing): boolean =>
      s < at[1] && at[0] < e &&
      !(s <= at[0] && at[1] <= e && e - s - size >= W);
    const standing = (ids: readonly number[]): Standing[] =>
      ids.flatMap((id) => {
        const stands = this.standsOf(id);
        return stands.some(isPiece) ? [] : stands;
      });
    /** The least windows between, and the same but for one that goes outward. */
    const reach = (ids: readonly number[]): number =>
      Math.min(
        ...standing(ids).map(({ whole, way }) => {
          const before = whole[0] - at[1], after = at[0] - whole[1];
          const side = before >= 0 ? -1 : after >= 0 ? 1 : 0;
          return 2 * Math.floor(Math.max(0, before, after) / W) +
            (side === 0 || side === way ? 0 : 1);
        }),
      );
    return reach(others) < reach(facts);
  }

  /** Whether a span of `form`, the bytes of the fact `id`, is what the fact reached:
   *  none of the relation it tells, nor of its thing. */
  isReached(id: number, form: Uint8Array, [from, to]: Span): boolean {
    return this.relationsOf(id).some(({ relation, thing, fact }) =>
      fact === id &&
      [relation, thing].flatMap((part) => placesIn(form, part))
        .every(([s, e]) => to <= s || e <= from)
    );
  }

  /** Where the question writes the thing a fact is told of, each place with the
   *  relation told of it that is nearest, less than two windows away. */
  standsOf(fact: number): Standing[] {
    const { relation, thing } = this.placesOf(fact);
    return thing.map(([s, e]) => {
      const gap = ([a, b]: Span) => Math.max(s - b, a - e);
      const [near] = relation
        .filter((r) =>
          gap(r) >= 0 && gap(r) < twoQuanta(this.ctx.space.maxGroup)
        )
        .sort((p, q) => gap(p) - gap(q));
      return near === undefined ? { thing: [s, e], whole: [s, e], way: 0 } : {
        thing: [s, e],
        whole: [Math.min(s, near[0]), Math.max(e, near[1])],
        way: near[0] < s ? -1 : 1,
      };
    });
  }

  /** How the question asks of the things `facts` are told of the one relation they
   *  all tell: where it writes the things, and whether it goes on outward from them
   *  `before` or `after`, which a relation said once past them all does neither way.
   *  Null where they are not asked it alike, or another relation that one of the
   *  forms `proposed` tells stands between it and a thing. */
  private alike(
    facts: readonly number[],
    proposed: readonly number[],
  ): { things: Span; before: boolean; after: boolean } | null {
    const told = facts.map((id) => this.placesOf(id)), { relation } = told[0];
    const isSame = (o: readonly Span[]): boolean =>
      o.length === relation.length &&
      o.every(([s, e], i) => s === relation[i][0] && e === relation[i][1]);
    if (
      relation.length === 0 ||
      !told.every((o) => isSame(o.relation) && o.thing.length > 0)
    ) return null;
    const things = told.map((o) => o.thing[0]).sort((a, b) => a[0] - b[0]);
    const from = things[0][0], to = things[things.length - 1][1];
    const isInTurns = (a: readonly Span[], b: readonly Span[]): boolean =>
      a.length === b.length &&
      a.every(([, e], i) =>
        e <= b[i][0] && (i + 1 === a.length || b[i][1] <= a[i + 1][0])
      );
    const before = isInTurns(relation, things);
    const after = isInTurns(things, relation);
    if (
      !before && !after && relation.some(([s, e]) => e > from && s < to)
    ) return null;
    const between = before || after
      ? relation.map((at, i): Span => {
        const thing = things[i];
        return before ? [at[1], thing[0]] : [thing[1], at[0]];
      })
      : relation.map(([s, e]): Span => e <= from ? [e, from] : [to, s]);
    const others = proposed.flatMap((id) => this.placesOf(id).relation);
    return others.some(([s, e]) => between.some(([a, b]) => a <= s && e <= b))
      ? null
      : { things: [from, to], before, after };
  }

  /** Whether two facts tell one relation, each of its thing. */
  tellAlike(one: number, other: number): boolean {
    return this.relationsOf(one).some((a) =>
      this.relationsOf(other).some((b) => bytesEqual(a.relation, b.relation))
    );
  }

  /** Whether `fact` tells a relation the question writes no more than a piece of,
   *  and one of `facts` another that it writes whole: `date of birth`, asked the
   *  `date of death`. */
  tellsAnother(fact: number, facts: readonly number[]): boolean {
    const tells = this.relationsOf(fact), W = this.ctx.space.maxGroup;
    const isWritten = ({ relation }: Relation): boolean =>
      isSaidIn(relation, this.asked, W);
    return tells.length > 0 && !tells.some(isWritten) &&
      facts.some((other) => this.relationsOf(other).some(isWritten));
  }

  /** Whether the question asks one relation of all the things `facts` are told of,
   *  beside each or once past them all: `the director of A and the director of B`,
   *  `the directors of A and B`. */
  areAlike(facts: readonly number[], proposed: readonly number[]): boolean {
    return this.alike(facts, proposed) !== null;
  }

  /** Whether it asks what is `left` of it of all of them too: it stands past them
   *  all, and none goes on outward to it.  `the director of A and the director of B
   *  … country` asks a country of both directors; `the director of A? the country
   *  of the director of B?`, of one. */
  areTogether(
    facts: readonly number[],
    left: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const at = this.alike(facts, proposed);
    return at !== null &&
      left.every(([s, e]) =>
        e <= at.things[0] && !at.before || s >= at.things[1] && !at.after
      );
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

  /** Whether what a reading leaves is one of them, asked of a thing the question
   *  does not write, or of one it writes elsewhere ({@link isNearer}); or, where
   *  what was read is one of them itself and no thing's, is the thing it is asked
   *  of: `Date of birth?` alone answers no `What is Des Clohessy's date of
   *  birth?`. */
  owes(reading: Reading): boolean {
    const { proposed, read, of, left, isLeft } = reading;
    const { ctx, asked, question } = this;
    if (left.length === 0) return false;
    const looked: string[] = [];
    const isOwed = ({ key, relation, thing, fact }: Relation): boolean =>
      placesIn(asked, relation).some((at) =>
        isLeft(at) &&
        (!read.includes(key) && this.isUnwritten(thing) ||
          this.isNearer(at, [fact], of))
      );
    let owed = proposed.flatMap((id) => this.relationsOf(id)).find(isOwed);
    for (const piece of this.pieces) {
      if (owed !== undefined) break;
      if (clipped([piece.at], left).length === 0) continue;
      looked.push(decodeText(question.subarray(...piece.at)));
      owed = this.askedAbove(piece.id).find(isOwed);
    }
    ctx.trace?.step(
      "askedOfOthers",
      [
        ...left.map((p) => rItem(question.subarray(...p), "left")),
        ...read.map((id) => rNode(ctx, id, "read")),
      ],
      owed === undefined
        ? []
        : [rNode(ctx, owed.key, "key"), rItem(owed.relation, "asks")],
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
      read.some((id) => askedWith(ctx, id, this.cap).some(isOf(id)))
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
      if (bytes().length > cap) return null;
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
      budget: { n: sampleOf(W) },
      limit: Infinity,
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
