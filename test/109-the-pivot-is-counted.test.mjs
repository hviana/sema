// 109-the-pivot-is-counted.test.mjs — how far the reasoner hopped is a
// BEHAVIOUR, so it is observable without a rationale: `meter.ts` counts the pivots
// (AGENTS §6).
//
// Pinned on the fixture where the multi-hop genuinely needs one (test/23's two-fact
// chain), untraced, as "at least one": how many hops a question takes is not this
// file's claim.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

/** test/23's two-fact chain: the pivot is what crosses the hop. */
async function pivotFixture() {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store, profile: true });
  await mind.ingest([
    ["What is the capital of France", "The capital of France is Paris"],
    ["Paris", "Paris is famous for the Eiffel Tower"],
  ]);
  return mind;
}

test("the pivot is counted, with no rationale attached", async () => {
  const mind = await pivotFixture();
  const out = await mind.respondText(
    "What is the capital of France famous for",
  );
  assert.ok(
    out.includes("Eiffel"),
    `the multi-hop must still chain, got ${JSON.stringify(out)}`,
  );
  assert.ok(
    (mind.lastCost?.counters.pivotSteps ?? 0) > 0,
    "the hop was taken, so it must be counted",
  );
  await mind.store.close();
});

test("a query that needs no hop counts none", async () => {
  const mind = await pivotFixture();
  await mind.respondText("What is the capital of France");
  assert.equal(
    mind.lastCost?.counters.pivotSteps ?? 0,
    0,
    "a directly answered question pivots nowhere",
  );
  await mind.store.close();
});
