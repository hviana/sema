// told.ts — WHAT A QUESTION TELLS ALREADY.
//
// All of a fact the question writes is told: an earlier turn and its reply, or
// what the asker states.  One of less than two windows is told only after the
// form that leads to it, for it may be what is asked of.  What the question goes
// on to ask may be of a fact so told, and nothing in it asks.  Read off the bytes
// and the learnt link, so turns and one string are read alike.

import { placesIn } from "../bytes.js";
import { clipped, type Span } from "./derivation.js";

/** A form, the fact it leads to, and where the question asks the one. */
export interface Exchange {
  id: number;
  asked: readonly Span[];
  fact: Uint8Array;
}

/** The facts a question tells, or what of them stands in a stretch of it. */
export class Told {
  private constructor(
    private readonly facts: ReadonlyArray<
      { id: number; at: Span; length: number; asked: readonly Span[] }
    >,
  ) {}

  /** Those of the `exchanges` a question tells, and goes on from by `least` bytes
   *  or more. */
  static by(
    question: Uint8Array,
    exchanges: readonly Exchange[],
    least: number,
  ): Told {
    return new Told(
      exchanges.flatMap(({ id, asked, fact: { length }, fact }) =>
        length === 0 ? [] : placesIn(question, fact)
          .filter(([s, e]) =>
            (length >= least || asked.length > 0 && asked[0][0] < s) &&
            e + least <= question.length
          )
          .map((at) => ({
            id,
            at,
            length,
            asked: asked.filter((q) => q[1] <= at[0]),
          }))
      ),
    );
  }

  /** What is told in the stretch of `length` bytes that starts `from` there. */
  in(from: number, length: number): Told {
    const here = (spans: readonly Span[]) =>
      clipped(spans, [[from, from + length]])
        .map(([s, e]): Span => [s - from, e - from]);
    return new Told(
      this.facts.flatMap((fact) =>
        here([fact.at]).map((at) => ({ ...fact, at, asked: here(fact.asked) }))
      ),
    );
  }

  get isEmpty(): boolean {
    return this.facts.length === 0;
  }

  /** Where the question tells them, and asks what they answer. */
  get spans(): Span[] {
    return this.facts.flatMap(({ at, asked }) => [...asked, at]);
  }

  /** Whether a part of the question is all of a fact it tells. */
  isFact([s, e]: Span): boolean {
    return this.facts.some(({ at: [a, b] }) => a === s && e === b);
  }

  /** The form whose fact tells a part of the question, and more than it. */
  of([s, e]: Span): number | null {
    return this.facts.find(({ at: [a, b], length }) =>
      a <= s && e <= b && e - s < length
    )?.id ?? null;
  }
}
