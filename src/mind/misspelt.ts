// misspelt.ts — WHERE A QUESTION WRITES A NAME BUT FOR DAMAGE.
//
// A name is known by its bytes, and a slip leaves most of them.  It is read wherever a
// window of it stands, as many times and of as many names as the question misspells:
// nothing here is of one name alone.  A short name bears little damage by itself; what
// is asked of it bears it too, as the whole form that says both would.

import { concatBytes, placesIn } from "../bytes.js";
import { contentOf } from "../kernel.js";
import { laidAlike } from "./align.js";
import { type Span, unexplainedSpans } from "./derivation.js";
import { indexedSpans, survives, windowIndex } from "./evidence.js";
import type { MindContext } from "./types.js";

/** A place a name is written in, and what of the name stands there. */
export interface Misspelt {
  readonly at: Span;
  readonly said: readonly Span[];
}

/** Each place the question may misspell a name in, less than a window of it missing at a
 *  time. */
export function misspeltIn(
  ctx: MindContext,
  asked: Uint8Array,
  name: Uint8Array,
): Misspelt[] {
  const W = ctx.space.maxGroup, { length } = name;
  const starts = new Set(
    indexedSpans(name, windowIndex(asked, W), W).flatMap(([s, e]) =>
      placesIn(asked, name.subarray(s, e)).map(([at]) => at - s)
    ),
  );
  return [...starts]
    .filter((s) => s >= 0 && s + length <= asked.length)
    .map((s): Misspelt => ({
      at: [s, s + length],
      said: laidAlike(ctx, asked.subarray(s, s + length), name)[1],
    }))
    .filter(({ said }) =>
      unexplainedSpans(length, said).every(([a, b]) => b - a < W)
    );
}

/** Whether what is said of a name is the name, asked the `relation` of. */
export function isNamedSo(
  ctx: MindContext,
  name: Uint8Array,
  { said }: Misspelt,
  relation: Uint8Array,
): boolean {
  const whole = concatBytes([name, relation]);
  return survives(ctx.space.maxGroup, contentOf(whole), [[0, whole.length]], [
    ...said,
    [name.length, whole.length],
  ], 0);
}
