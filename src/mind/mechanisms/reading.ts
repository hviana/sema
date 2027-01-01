// Reading — the question read whole (reading.ts): what the chains of facts its things
// are told say of it together, as one answer.

import { STEP } from "../graph-search.js";
import type { PipelineMechanism } from "../pipeline-mechanism.js";

/** The least a reading takes: a thing named, and a relation asked of it. */
const LEAST = 2 * STEP;

export const readingMechanism: PipelineMechanism = {
  name: "reading",
  provenance: "reading",
  floor: (_ctx, _query, pre) =>
    Promise.resolve(pre.rec.sites.length === 0 ? null : LEAST),
  async run(_ctx, _query, pre) {
    const { told, explained, moves } = await pre.reading();
    const bytes = await pre.productOf(told);
    return bytes === null ? [] : [{
      bytes,
      accounted: explained.map(([s, e]) => [s, e]),
      moves,
      used: new Set(told.flat().map(({ fact }) => fact)),
      steps: told,
    }];
  },
};
