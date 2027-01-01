// chains.ts — the chains of facts a question may be read by.
//
// A chain starts from a thing the question names and takes a fact it is told, by what
// the question writes of its relation; and goes on from what that fact reached, by
// what the question writes beside what was read last: `the place of death of the
// director of Winterborn`.  A form that says a fact lies on the question where both
// write the same between relation and thing, and how far it does not is what the
// chain leaves unsaid.

import { bytesEqual, indexOf, placesIn } from "../bytes.js";
import { chainReach, phraseCap, twoQuanta } from "../geometry.js";
import { clipped, meets, type Span, unexplainedSpans } from "./derivation.js";
import { read } from "./primitives.js";
import { recognise, thingsIn } from "./recognition.js";
import { type Form, Tellings, type Written } from "./tellings.js";
import { isShared } from "./traverse.js";
import type { MindContext } from "./types.js";
import { scaffoldSpans } from "./windows.js";

/** How a form lies on the question: where it says its relation, with what joins it
 *  to the thing where the question joins them so, and the bytes it leaves unsaid. */
interface Lie {
  readonly at: Span;
  readonly joined: boolean;
  /** Whether nothing of what joins the two is said beside either. */
  readonly loose: boolean;
  readonly silent: number;
}

/** One relation asked of one thing. */
export interface Step extends Lie {
  readonly relation: string;
  /** Whether the question writes all of the relation. */
  readonly whole: boolean;
  /** The thing, the fact it is told and what asks for it: no fact where others are
   *  told that relation and it never was. */
  readonly of: number;
  readonly fact?: number;
  readonly key?: number;
}

/** One step after another, each of what the one before reached; no step follows one
 *  that reached nothing but another of its kind. */
export interface Chain {
  readonly thing: Span;
  readonly steps: readonly Step[];
  /** What it reached, to go on from. */
  readonly reached: readonly number[];
  /** Where the question writes what any fact of it reached. */
  readonly met: readonly Span[];
}

/** Whether every step of a chain is a fact. */
export const isTold = ({ steps }: Chain): boolean =>
  steps.every(({ fact }) => fact !== undefined);

/** What of the question a chain says. */
export const spansOf = ({ thing, steps }: Chain): Span[] => [
  thing,
  ...steps.map(({ at }) => at),
];

/** A thing the question writes: where, and the node that is it. */
interface Named {
  readonly at: Span;
  readonly id: number;
}

/** Every chain `asked`, a question as it is read, may be read by. */
export class Chains {
  private readonly W: number;
  private readonly things: readonly Named[];

  /** @param proposed the forms proposed for the question: what they tell of is
   *  looked for in it too. */
  constructor(
    private readonly ctx: MindContext,
    private readonly query: Uint8Array,
    private readonly asked: Uint8Array,
    private readonly tellings: Tellings,
    proposed: readonly number[],
  ) {
    this.W = ctx.space.maxGroup;
    this.things = this.named(proposed);
  }

  all(): Chain[] {
    const seen = new Set<string>(), out: Chain[] = [];
    const take = (chain: Chain): void => {
      const key = `${chain.thing}|` +
        chain.steps.map(({ at, fact }) => `${at}:${fact}`).join();
      if (!seen.has(key)) seen.add(key), out.push(chain);
    };
    const starts = this.things.map(({ at, id }): Chain => ({
      thing: at,
      steps: [],
      reached: [id],
      met: [],
    }));
    for (const start of starts) this.told(start).forEach(take);
    for (let i = 0; i < out.length; i++) this.told(out[i]).forEach(take);
    const written = this.tellings.written();
    for (const c of [...starts, ...out]) this.untold(c, written).forEach(take);
    for (let i = 0; i < out.length; i++) {
      if (!isTold(out[i])) this.untold(out[i], written).forEach(take);
    }
    return this.askedWhole(out, written);
  }

  /** The things the question writes, and no piece of how everything is asked (`What`,
   *  a song). */
  private named(proposed: readonly number[]): Named[] {
    const { ctx, query, asked, tellings, W } = this;
    const own = unexplainedSpans(query.length, scaffoldSpans(ctx, query));
    const out = new Map<string, Named>();
    const take = (at: Span, id: number): void => {
      if (
        at[1] - at[0] >= W && ctx.store.hasNext(id) &&
        ctx.store.learntWhole(id) &&
        (!isShared(ctx, id) || clipped([at], own).length > 0) &&
        tellings.isThing(id)
      ) out.set(`${at}:${id}`, { at, id });
    };
    for (const bytes of [query, asked]) {
      for (const { start, end, payload } of recognise(ctx, bytes).sites) {
        if (payload >= 0) take([start, end], payload);
      }
    }
    for (const id of proposed) {
      for (const fact of [id, ...ctx.store.nextFirst(id, 1)]) {
        for (const thing of ctx.store.prevFirst(fact, chainReach(W))) {
          // What is asked of it is a relation others are asked.
          tellings.of(thing);
          for (const at of this.written(thing)) take(at, thing);
        }
      }
    }
    return [...out.values()];
  }

  /** A chain and one more fact: of each told of what it reached, where the question
   *  asks it. */
  private told(chain: Chain): Chain[] {
    return chain.reached.flatMap((of) =>
      this.tellings.of(of).flatMap((telling) => {
        const { fact, key, relation, said, unsaid, forms } = telling;
        if (chain.steps.some((step) => step.fact === fact)) return [];
        const whole = unsaid === 0, reached = this.reachedBy(fact, of);
        const met = [
          ...chain.met,
          ...reached.flatMap((id) => this.written(id)),
        ];
        return this.lies(chain, said, forms).map((lie): Chain => ({
          thing: chain.thing,
          steps: [...chain.steps, {
            ...lie,
            silent: lie.silent + unsaid,
            relation,
            whole,
            of,
            fact,
            key,
          }],
          reached,
          met,
        }));
      })
    );
  }

  /** WHAT OTHERS ARE ASKED, ASKED OF WHAT WAS NEVER TOLD IT: it says its part of the
   *  question, and tells nothing, so that part is no other thing's.  How one opens is
   *  how many do, and only a fact says which; and who asks it far from the thing
   *  asks something else.  Of a thing it is asked anywhere; of what one leads to,
   *  where it goes straight on. */
  private untold(chain: Chain, written: readonly Written[]): Chain[] {
    const of = chain.reached[0] ?? chain.steps.at(-1)!.of;
    return written.flatMap(({ relation, forms }): Chain[] => {
      const [{ bytes, relation: part }] = forms, said = bytes.subarray(...part);
      // One it is told in more words is no other.
      if (
        chain.reached.some((id) =>
          this.tellings.of(id).some((t) =>
            t.relation === relation || indexOf(t.said, said, 0) >= 0
          )
        )
      ) return [];
      return this.lies(chain, said, forms)
        .filter(({ joined, silent }) =>
          joined || chain.steps.length === 0 && silent <= twoQuanta(this.W)
        )
        .map((lie): Chain => ({
          thing: chain.thing,
          steps: [...chain.steps, { ...lie, relation, whole: true, of }],
          reached: [],
          met: chain.met,
        }));
    });
  }

  /** Where the question writes a thing. */
  private written(id: number): Span[] {
    const { ctx, asked, W } = this, n = asked.length;
    return ctx.store.contentLen(id, n + 1) > n
      ? []
      : placesIn(asked, this.tellings.form(id)).filter(([s, e]) => e - s >= W);
  }

  /** Where the question asks a relation of a chain, nearest what it read last or all
   *  it read, and how lightly a form that says it lies there. */
  private lies(chain: Chain, said: Uint8Array, forms: readonly Form[]): Lie[] {
    const out = new Map<string, Lie>();
    for (const  of of[lastRead(chain), reach(chain)]) {
      for (const at of this.placesBeside(said, of, chain)) {
        const lie = this.lightest(forms, at, of), known = out.get(`${at}`);
        if (known === undefined || lie.silent < known.silent) {
          out.set(`${at}`, lie);
        }
      }
    }
    return [...out.values()];
  }

  /** Where the question writes what asks for a fact nearest what it is asked of, on
   *  either side; and, where that is a piece of a thing's name, nearest outside.  What
   *  it states it asks nowhere. */
  private placesBeside(said: Uint8Array, of: Span, chain: Chain): Span[] {
    const taken = [...this.tellings.stated, ...spansOf(chain)];
    const all = placesIn(this.asked, said)
      .filter((at) => !taken.some((other) => meets(other, at)));
    const near = beside(all, of);
    const outside = beside(
      all.filter((at) => !this.things.some((t) => isWithin(at, t.at))),
      of,
    );
    return [...near, ...outside.filter((at) => !near.includes(at))];
  }

  /** How the form that lies lightest does; where none has the two in the order of
   *  the question, nothing it says between them is said. */
  private lightest(forms: readonly Form[], at: Span, of: Span): Lie {
    return forms.flatMap((form) => this.lie(form, at, of) ?? [])
      .sort((p, q) => p.silent - q.silent)[0] ??
      { at, joined: false, loose: true, silent: twoQuanta(this.W) };
  }

  /** How a form lies where the question writes its relation at `at`, and the thing,
   *  or what was read last, at `of`; null where it writes them the other way round. */
  private lie(
    { bytes, thing, relation: [a, b] }: Form,
    [s, e]: Span,
    of: Span,
  ): Lie | null {
    const { asked, W } = this, isBefore = b <= thing[0];
    if (isBefore !== e <= of[0]) return null;
    // What stands between the two, in the form and, from the relation on, in both.
    const joint = isBefore
      ? bytes.subarray(b, thing[0])
      : bytes.subarray(thing[1], a);
    const k = joint.length;
    let both = 0;
    while (
      both < k &&
      (isBefore
        ? joint[both] === asked[e + both]
        : joint[k - 1 - both] === asked[s - 1 - both])
    ) both++;
    // What joins them said, less than a window more parts nothing; where nothing
    // does, they touch.  Either way both may write what is between.
    const gap = (isBefore ? of[0] - e : s - of[1]) - both;
    if (both === k && gap > -W && gap < (k > 0 ? W : 1)) {
      return {
        at: isBefore ? [s, of[0]] : [of[1], e],
        joined: true,
        loose: false,
        silent: 0,
      };
    }
    const isBeside = isBefore
      ? of[0] - k >= e && bytesEqual(asked.subarray(of[0] - k, of[0]), joint)
      : of[1] + k <= s && bytesEqual(asked.subarray(of[1], of[1] + k), joint);
    return {
      at: [s, e],
      joined: false,
      loose: both === k || !isBeside,
      silent: both === k ? twoQuanta(W) : isBeside ? 1 : k,
    };
  }

  /** The things a fact reached: none that is a piece of another, nor what it is told
   *  of. */
  private reachedBy(fact: number, of: number): number[] {
    const bytes = read(this.ctx, fact, phraseCap(this.asked.length, this.W));
    const things = thingsIn(this.ctx, bytes)
      .filter(({ id, span: [s, e] }) => id !== fact && e - s < bytes.length);
    return things.filter(({ id, span }) =>
      id !== of && !things.some((other) => isWithin(span, other.span))
    ).map(({ id }) => id);
  }

  /** The chains but those that stand on a piece of a relation where the question
   *  writes more, of another: `date of birth`, asked the `date of death`. */
  private askedWhole(
    chains: readonly Chain[],
    written: readonly Written[],
  ): Chain[] {
    const places = written.flatMap(({ forms: [{ bytes, relation }] }) =>
      placesIn(this.asked, bytes.subarray(...relation))
    );
    return chains.filter(({ steps }) =>
      steps.every(({ whole, at }) =>
        whole || !places.some((more) => isWithin(at, more))
      )
    );
  }
}

/** Whether a span is a piece of another. */
const isWithin = ([s, e]: Span, [a, b]: Span): boolean =>
  a <= s && e <= b && b - a > e - s;

/** All a chain was read over. */
export function reach(chain: Chain): Span {
  const spans = spansOf(chain);
  return [
    Math.min(...spans.map(([s]) => s)),
    Math.max(...spans.map(([, e]) => e)),
  ];
}

/** What a chain read last, and all that is linked to it: where it goes on from. */
function lastRead({ thing, steps }: Chain): Span {
  return steps.reduce<Span>(
    ([s, e], { loose, at: [a, b] }) =>
      loose ? [a, b] : [Math.min(s, a), Math.max(e, b)],
    thing,
  );
}

/** The nearest of some places before a span and past it. */
function beside(places: readonly Span[], [s, e]: Span): Span[] {
  const before = places.filter(([, b]) => b <= s).at(-1);
  const after = places.find(([a]) => a >= e);
  return [before, after].filter((at): at is Span => at !== undefined);
}
