// told.ts — WHAT A QUESTION TELLS ALREADY.
//
// All of a fact the question writes is told: an earlier turn and its reply, or
// what the asker states.  One of less than two windows is told only after the
// form that leads to it, for it may be what is asked of.  What the question goes
// on to ask may be of a fact so told, and nothing in it asks.  Read off the bytes
// and the learnt link, so turns and one string are read alike.

import { placesIn } from "../bytes.js";
import type { Span } from "./derivation.js";

/** A form, the fact it leads to, and where the question asks the one. */
export interface Exchange {
  id: number;
  asked: readonly Span[];
  fact: Uint8Array;
}

/** The facts a question tells, and goes on from by `least` bytes or more, or that
 *  the `whole` it is cut from does. */
export class Told {
  private readonly facts: ReadonlyArray<{ id: number; at: Span }>;

  constructor(
    question: Uint8Array,
    exchanges: readonly Exchange[],
    least: number,
    whole?: Told,
  ) {
    this.facts = exchanges.flatMap(({ id, asked, fact }) =>
      fact.length === 0 ? [] : placesIn(question, fact)
        .filter(([s, e]) =>
          (fact.length >= least || asked.length > 0 && asked[0][0] < s) &&
          (e + least <= question.length || whole?.tells(id) === true)
        )
        .map((at) => ({ id, at }))
    );
  }

  get isEmpty(): boolean {
    return this.facts.length === 0;
  }

  /** Whether it tells the fact of a form. */
  tells(id: number): boolean {
    return this.facts.some((fact) => fact.id === id);
  }

  /** Whether a part of the question is all of a fact it tells. */
  isFact([s, e]: Span): boolean {
    return this.facts.some(({ at: [a, b] }) => a === s && e === b);
  }

  /** The form whose fact tells a part of the question, and more than it. */
  by([s, e]: Span): number | null {
    return this.facts.find(({ at: [a, b] }) =>
      a <= s && e <= b && e - s < b - a
    )?.id ?? null;
  }
}
