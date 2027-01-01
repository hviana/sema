// Reading — the question read whole (reading.ts): what the chains of facts its things
// are told say of it together, as one answer.

import { isTold } from "../chains.js";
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
    const { chains, answer, explained, moves } = await pre.reading();
    const told = chains.filter(isTold).map(({ steps }) =>
      steps.map(({ of, fact, key, at }) => ({
        of,
        fact: fact!,
        key: key!,
        at,
      }))
    );
    return answer === null ? [] : [{
      bytes: answer,
      accounted: explained.map(([s, e]) => [s, e]),
      moves,
      used: new Set(told.flat().map(({ fact }) => fact)),
      steps: told,
    }];
  },
};
