// tellings.ts — what things are told, as far as a question asks it.
//
// A question asks a relation (relation.ts) where it writes it, or how it opens; and
// of its thing, as a form that says the fact writes the two.  What it states, and how
// the things it names are asked, it writes too, and asks nothing there.

import { bytesEqual, indexOf, latin1, placesIn, sharedEnds } from "../bytes.js";
import { phraseCap } from "../geometry.js";
import { offsetCanon } from "./align.js";
import { meets, type Span, spanBytes } from "./derivation.js";
import { indexedSpans, type WindowIndex, windowIndex } from "./evidence.js";
import { read } from "./primitives.js";
import { contextsOf, goesOn, relationOf } from "./relation.js";
import { hubBound } from "./scale.js";
import type { MindContext } from "./types.js";

/** A form that says what a thing is told, laid out: where it writes the thing, and
 *  what of the question asks for the fact. */
export interface Form {
  readonly bytes: Uint8Array;
  readonly thing: Span;
  readonly relation: Span;
}

/** A fact a thing is told, and what of the question asks for it. */
export interface Telling {
  readonly fact: number;
  /** The context that asks for it. */
  readonly key: number;
  /** The relation, one for all that write it but for less than a window. */
  readonly relation: string;
  /** What the question writes of it, and how much it does not. */
  readonly said: Uint8Array;
  readonly unsaid: number;
  readonly forms: readonly Form[];
}

/** A relation the question writes, of whatever things. */
export interface Written {
  readonly relation: string;
  readonly forms: Form[];
}

/** What the things a question names, and those their facts reach, are told that it
 *  asks; each thing read once. */
export class Tellings {
  private readonly told = new Map<number, readonly Telling[]>();
  /** What was heard of others, a fact at a time. */
  private readonly heard: Telling[] = [];
  private readonly relations: Uint8Array[] = [];
  /** What is told something by what asks for it, and not only led from. */
  private readonly things = new Set<number>();
  private readonly index: WindowIndex;
  private readonly cap: number;
  private readonly W: number;
  /** Where the question writes a fact whole, and the facts: told there, they ask
   *  nothing. */
  readonly stated: Span[] = [];
  readonly known = new Set<number>();
  /** Where it writes how the things read are asked. */
  readonly frames: Span[] = [];

  constructor(
    private readonly ctx: MindContext,
    private readonly asked: Uint8Array,
  ) {
    this.W = ctx.space.maxGroup;
    this.index = windowIndex(asked, this.W);
    this.cap = phraseCap(asked.length, this.W);
  }

  /** A form's bytes as the question is read. */
  form(id: number): Uint8Array {
    return offsetCanon(this.ctx, read(this.ctx, id, this.cap));
  }

  of(thing: number): readonly Telling[] {
    let told = this.told.get(thing);
    if (told === undefined) this.told.set(thing, told = this.read(thing));
    return told;
  }

  /** One fact of a thing the question need not name: how it is asked is how others
   *  are, and what else that thing is told is nothing to the question. */
  hear(thing: number, fact: number): void {
    if (!this.told.has(thing)) this.heard.push(...this.read(thing, [fact]));
  }

  /** Whether a form is a thing others ask of: a question learnt whole leads on, and
   *  names none. */
  isThing(id: number): boolean {
    this.of(id);
    return this.things.has(id);
  }

  /** Each relation read that the question writes. */
  written(): Written[] {
    const out = new Map<string, Written>();
    const all = [...this.told.values(), this.heard].flat();
    for (const { relation, unsaid, forms } of all) {
      if (unsaid > 0) continue;
      const known = out.get(relation);
      if (known === undefined) {
        out.set(relation, { relation, forms: [...forms] });
      } else known.forms.push(...forms);
    }
    return [...out.values()];
  }

  private read(
    thing: number,
    facts: readonly number[] = this.ctx.store.nextFirst(
      thing,
      hubBound(this.ctx),
    ),
  ): readonly Telling[] {
    const { W } = this, name = this.form(thing);
    const asks = this.askedOf(thing, facts);
    /** By what asks for them, the facts that write it nearest the thing: one that
     *  writes it nearer another is told of that one. */
    const nearest = new Map<number, { gap: number; told: Telling[] }>();
    for (const { fact, form, key, context, relation } of asks) {
      const piece = this.writtenOf(
        relation,
        Math.max(
          0,
          ...asks.filter((o) => !bytesEqual(o.relation, relation))
            .map((o) => sharedEnds(o.relation, relation)[0]),
        ),
      );
      if (piece === null) continue;
      const told = laid(form, name, relation, piece, W);
      const gap = Math.min(
        ...told.map(({ thing: [s, e], relation: [a, b] }) =>
          Math.max(s - b, a - e)
        ),
      );
      const near = nearest.get(key);
      if (gap === Infinity || near !== undefined && gap > near.gap) continue;
      const telling: Telling = {
        fact,
        key,
        relation: this.kindOf(relation),
        said: relation.subarray(...piece),
        unsaid: relation.length - spanBytes([piece]),
        forms: [...told, ...laid(context, name, relation, piece, W)],
      };
      if (near?.gap === gap) near.told.push(telling);
      else nearest.set(key, { gap, told: [telling] });
    }
    const told = [...nearest.values()].flatMap((n) => n.told);
    // A piece that another relation of the thing says too names neither.
    return told.filter((one) =>
      one.unsaid === 0 ||
      !told.some((two) =>
        two.relation !== one.relation &&
        two.forms.some(({ bytes }) => indexOf(bytes, one.said, 0) >= 0)
      )
    );
  }

  /** What asks something of a thing, and the `facts` it is told for it; and what of
   *  the question is such a fact, or how one is asked. */
  private askedOf(thing: number, facts: readonly number[]): Asked[] {
    const { ctx, index, W } = this, name = this.form(thing), out: Asked[] = [];
    for (const fact of facts) {
      const form = this.form(fact), met = indexedSpans(form, index, W);
      if (met.length === 0 && this.things.has(thing)) continue;
      if (
        spanBytes(met) === form.length && form.length - name.length >= W &&
        indexOf(form, name, 0) >= 0
      ) this.state(fact, form);
      const contexts = contextsOf(ctx, fact, this.cap);
      for (const one of contexts) {
        const { id: key, bytes: context } = one;
        if (key === thing || contexts.some((o) => goesOn(o, one, W))) continue;
        const relation = relationOf(context, name, form, W);
        if (relation === null) continue;
        this.things.add(thing);
        for (const { bytes } of contexts) {
          laid(bytes, name, relation, [0, relation.length], W)
            .forEach((form) => this.frame(form));
        }
        out.push({ fact, form, key, context, relation });
      }
    }
    return out;
  }

  private state(fact: number, form: Uint8Array): void {
    const at = placesIn(this.asked, form);
    if (at.length === 0) return;
    this.stated.push(...at);
    this.known.add(fact);
  }

  /** What a context says before the thing and what it asks of it, and past them, is
   *  how things are asked, where the question writes both so. */
  private frame({ bytes, thing: [s, e], relation: [a, b] }: Form): void {
    const places = [
      bytes.subarray(0, Math.min(s, a)),
      bytes.subarray(Math.max(e, b)),
    ]
      .filter((part) => part.length > 0)
      .map((part) => placesIn(this.asked, part));
    if (places.every((at) => at.length > 0)) this.frames.push(...places.flat());
  }

  /** What the question writes of a relation: all of it, but for less than a window, or
   *  how it opens, past one window, which is chance (` cou`, of ` country`, opens
   *  `could you` too).  Past its first byte, only where a question opens: at its
   *  start, or past what it states;
   *  and then past no more, but for less than a window, than `joint`, what opens the
   *  relations of its thing alike. */
  private writtenOf(relation: Uint8Array, joint: number): Span | null {
    const { asked, index, W } = this, [met] = indexedSpans(relation, index, W);
    if (met === undefined || met[0] >= joint + W) return null;
    const [from] = met, opening = relation.subarray(from, from + W);
    if (
      from > 0 &&
      ![0, ...this.stated.map(([, e]) => e)].some((at) =>
        bytesEqual(asked.subarray(at, at + W), opening)
      )
    ) return null;
    // Windows that overlap here may stand apart in the question.
    let to = from + W;
    while (
      to < met[1] && indexOf(asked, relation.subarray(from, to + 1), 0) >= 0
    ) to++;
    return to - from > W || relation.length - (to - from) < W
      ? [from, to]
      : null;
  }

  private kindOf(relation: Uint8Array): string {
    const { W, relations } = this;
    let kind = relations.find((o) => {
      const [less, more] = o.length < relation.length
        ? [o, relation]
        : [relation, o];
      return more.length - less.length < W && indexOf(more, less, 0) >= 0;
    });
    if (kind === undefined) relations.push(kind = relation);
    return latin1(kind);
  }
}

/** A relation asked of a thing: by what, and of which fact. */
interface Asked {
  readonly fact: number;
  readonly form: Uint8Array;
  readonly key: number;
  readonly context: Uint8Array;
  readonly relation: Uint8Array;
}

/** Where a form writes a thing and, beside it, the `piece` of a relation: all of the
 *  relation, but for less than a window at its ends. */
function laid(
  bytes: Uint8Array,
  name: Uint8Array,
  relation: Uint8Array,
  [from, to]: Span,
  W: number,
): Form[] {
  const places = placesIn(bytes, relation), opens = places.map(([s]) => s);
  for (let cut = 1; cut < W && relation.length - cut >= W; cut++) {
    for (const open of [cut, 0]) {
      const part = relation.subarray(open, open + relation.length - cut);
      for (const at of placesIn(bytes, part)) {
        if (places.some((p) => meets(p, at))) continue;
        places.push(at);
        opens.push(at[0] - open);
      }
    }
  }
  return placesIn(bytes, name).flatMap((thing) =>
    places.flatMap((at, i): Form[] =>
      meets(at, thing) ? [] : [{
        bytes,
        thing,
        relation: [
          Math.max(at[0], opens[i] + from),
          Math.min(at[1], opens[i] + to),
        ],
      }]
    )
  );
}
