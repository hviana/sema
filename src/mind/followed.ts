// followed.ts — what follows from facts taken one from another: whether the steps a
// mechanism declares stand, and what they lead to say.
//
// One answer to each, for whoever declares steps: a mechanism says what
// {@link productOf} says its steps lead to, and the market asks the same of it.

import { concatBytes, indexOf } from "../bytes.js";
import { phraseCap } from "../geometry.js";
import { offsetCanon } from "./align.js";
import { indexedSpans, windowIndex } from "./evidence.js";
import type { Span } from "./derivation.js";
import { isNamedSo, misspeltIn } from "./misspelt.js";
import { read } from "./primitives.js";
import { joinWithBridge } from "./resonance.js";
import { leadsTo } from "./traverse.js";
import type { MindContext } from "./types.js";

/** A fact told of a thing, and the context that asks for it where the question does. */
export interface FactStep {
  readonly of: number;
  readonly fact: number;
  readonly key: number;
  readonly at: Span;
}

/** Facts followed one from another. */
export type Derivation = readonly FactStep[];

/** Whether derivations stand as declared, N of them, each of as many steps as it takes:
 *  the question writes the thing each starts at, but for damage (misspelt.ts),
 *  each fact is told both of its thing and of the context that asks for it, each later
 *  thing is one the fact before says, and the question writes, where it is said to, a
 *  window of what that context asks. */
export function follows(
  ctx: MindContext,
  query: Uint8Array,
  chains: readonly Derivation[],
): boolean {
  const W = ctx.space.maxGroup, asked = offsetCanon(ctx, query);
  const form = (id: number) =>
    offsetCanon(ctx, read(ctx, id, phraseCap(asked.length, W)));
  const stands = (steps: Derivation): boolean => {
    let from = asked;
    return steps.length > 0 && steps.every(({ of, fact, key, at }) => {
      const thing = form(of), relation = asked.subarray(...at);
      const isReached = indexOf(from, thing, 0) >= 0 ||
        from === asked &&
          misspeltIn(ctx, asked, thing).some((place) =>
            isNamedSo(ctx, thing, place, relation)
          );
      from = form(fact);
      return isReached && thing.length >= W && leadsTo(ctx, of, fact) &&
        leadsTo(ctx, key, fact) &&
        indexedSpans(relation, windowIndex(form(key), W), W)
            .length > 0;
    });
  };
  return chains.length > 0 && chains.every(stands);
}

/** One question, of those an answer answers: the forms read for it, and where it asks. */
export interface Question {
  readonly read: readonly number[];
  readonly at?: Span;
}

/** The questions derivations answer.  Those asked a step in one place (`the maker of A
 *  and B`) answer one; else each answers its own. */
export function questionsOf(derivations: readonly Derivation[]): Question[] {
  const questions: FactStep[][] = [];
  for (const steps of derivations) {
    const own = [...steps];
    for (const other of questions.splice(0)) {
      const isOne = other.some(({ at: [s, e] }) =>
        steps.some(({ at }) => at[0] === s && at[1] === e)
      );
      if (isOne) own.push(...other);
      else questions.push(other);
    }
    questions.push(own);
  }
  return questions.map((steps) => ({
    read: [...new Set(steps.map(({ key }) => key))],
    at: [
      Math.min(...steps.map(({ at }) => at[0])),
      Math.max(...steps.map(({ at }) => at[1])),
    ],
  }));
}

/** WHAT DERIVATIONS SAY: the fact each ends in, once, in the order they stand in;
 *  joined as the fact that reached several things joins them, or as the corpus joins
 *  two answers.  Null of none. */
export async function productOf(
  ctx: MindContext,
  derivations: readonly Derivation[],
): Promise<Uint8Array | null> {
  const ends = new Map<number, Derivation>();
  for (const steps of derivations) {
    const { fact } = steps.at(-1)!;
    if (!ends.has(fact)) ends.set(fact, steps);
  }
  const parts: Uint8Array[] = [];
  let last: Derivation | null = null;
  for (const [fact, steps] of ends) {
    const bytes = read(ctx, fact);
    if (last !== null) {
      const before = parts.at(-1)!;
      parts.push(
        jointOf(ctx, last, steps) ??
          (await joinWithBridge(ctx, before, bytes))
            .subarray(before.length, -bytes.length),
      );
    }
    parts.push(bytes);
    last = steps;
  }
  return parts.length === 0 ? null : concatBytes(parts);
}

/** What stands between the two things one fact reached, where two chains part. */
function jointOf(
  ctx: MindContext,
  a: Derivation,
  b: Derivation,
): Uint8Array | null {
  const k = a.findIndex(({ of }, i) => of !== b[i]?.of);
  if (k < 1 || b[k] === undefined) return null;
  const from = read(ctx, a[k - 1].fact);
  const one = read(ctx, a[k].of), two = read(ctx, b[k].of);
  const at = indexOf(from, one, 0), to = indexOf(from, two, at + one.length);
  return at < 0 || to < 0 ? null : from.subarray(at + one.length, to);
}
