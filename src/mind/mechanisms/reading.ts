// Reading — the question read whole (reading.ts): what the chains of facts its things
// are told say of it together, as one answer.

import { twoQuanta } from "../../geometry.js";
import { spanBytes, unexplainedSpans } from "../derivation.js";
import { STEP } from "../graph-search.js";
import { type Reading, readWhole } from "../reading.js";
import { askedOfOthers } from "../relation.js";
import type { PipelineMechanism } from "../pipeline-mechanism.js";

/** The least a reading takes: a thing named, and a relation asked of it. */
const LEAST = 2 * STEP;

export const readingMechanism: PipelineMechanism = {
  name: "reading",
  provenance: "reading",
  floor: (_ctx, _query, pre) =>
    Promise.resolve(pre.rec.sites.length === 0 ? null : LEAST),
  async run(ctx, query, pre) {
    let reading = await readWhole(ctx, query);
    // What recognition names may be all the question asks; only where it is not are
    // the things of what is proposed looked for.
    if (query.length - spanBytes(reading.explained) >= ctx.space.maxGroup) {
      reading = await readWhole(ctx, query, [
        ...await pre.proposed(),
        ...askedOfOthers(
          ctx,
          query,
          unexplainedSpans(query.length, reading.explained),
        ),
      ]);
    }
    const { answer, explained, moves } = reading;
    if (
      answer === null && !isSilence(reading, query.length, ctx.space.maxGroup)
    ) return [];
    return [{
      bytes: answer ?? NOTHING,
      accounted: explained.map(([s, e]) => [s, e]),
      moves,
      whole: true,
      complete: true,
    }];
  },
};

const NOTHING = new Uint8Array(0);

/** WHAT A THING WAS NEVER TOLD IS AN ANSWER TOO, and says nothing: where the
 *  question asks it of the thing itself, and leaves nothing unread beside that but
 *  what joins it to the rest: more might lead to another (`the place of death of
 *  Juan's wife`). */
function isSilence(
  { chains, explained }: Reading,
  n: number,
  W: number,
): boolean {
  const left = unexplainedSpans(n, explained)
    .filter(([s, e]) => e - s >= twoQuanta(W));
  return chains.length > 0 &&
    chains.every(({ thing: [s, e], steps: [first] }) =>
      first.fact === undefined && !left.some(([a, b]) => a === e || b === s)
    );
}
