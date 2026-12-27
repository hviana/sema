// 107-the-join-is-counted.test.mjs — the join's outcome is observable WITHOUT a
// rationale.
//
// Every refusal of the fact join is a missing KEY: a key that leads nowhere is not
// the relation at all, so the scan moves on.  The outcomes are counted in
// `meter.ts`, the one home of a counter name (AGENTS §6), and published in the
// cost report with no rationale attached.
//
// Pinned: the counters exist, a join that fires is counted as fired, and a query
// whose join does not fire says WHY in them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const F1 = "The director of Eva is Gustaf Molander.";
const F2 = "The country of Gustaf Molander is Sweden.";
const F3 = "The capital of Sweden is Stockholm.";

async function chain() {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store, profile: true });
  await mind.ingest([
    ["eva", F1],
    ["eva director", F1],
    ["gustaf molander", F2],
    ["gustaf molander country", F2],
    ["sweden", F3],
    ["sweden capital", F3],
  ]);
  return mind;
}

const counters = (mind) => mind.lastCost?.counters ?? {};

test("a join that fires is counted, with no rationale attached", async () => {
  const mind = await chain();
  await mind.respondText("eva director country"); // no inspectRationale
  const c = counters(mind);
  assert.ok(
    (c.joinFired ?? 0) > 0,
    "the join reached the second fact, so it must be counted as fired",
  );
  await mind.store.close();
});

test("a query whose join does not fire reports WHY, untraced", async () => {
  const mind = await chain();
  await mind.respondText("eva director country capital"); // no rationale
  const c = counters(mind);
  const refusals = (c.joinNoKey ?? 0) + (c.joinNoEntity ?? 0);
  assert.ok(
    refusals > 0,
    "a join that did not fire must say so in the counters",
  );
  await mind.store.close();
});

test("the counters are deterministic across identical calls", async () => {
  const a = await chain();
  const b = await chain();
  await a.respondText("eva director country capital");
  await b.respondText("eva director country capital");
  assert.deepEqual(
    counters(a),
    counters(b),
    "same query + same store ⇒ same counted work",
  );
  await a.store.close();
  await b.store.close();
});
