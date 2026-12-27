// 104-composition-is-reported.test.mjs — every composition of an answer is
// VISIBLE in the rationale.
//
// `joinWithBridge` (resonance.ts) is the composition step every out-of-search
// assembly shares: it asks the corpus for a learnt connector between two pieces,
// and on a miss joins them BARE and emits a `bridgeMiss` step.  The rule is not
// "never join bare", it is "joined bare, and REPORTED", so that a reader of the
// rationale sees the seam and its pieces.
//
// On the fixture below the join IS a miss (this tiny corpus attests no connector
// between the two pieces), so the step must exist and name BOTH pieces.  The
// answer must still USE the followed content, which test/39 pins.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

/** test/29's corpus (B1): a projection whose two pieces the corpus never joins. */
async function fixture() {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest([
    ["Ice is cold", "cold"],
    ["Fire is hot", "hot"],
    ["Steel is hard", "hard"],
    ["If ice were hot, it would melt", "melt"],
  ]);
  return mind;
}

const text = (resp) => new TextDecoder().decode(resp.bytes).replace(/\0+/g, "");

test("a composed seam is reported: the miss names its two pieces", async () => {
  const mind = await fixture();
  const steps = [];
  const answer = text(
    await mind.respond("What if steel were hot?", (s) => steps.push(s)),
  );

  const misses = steps.filter((s) => s.mechanism.at(-1) === "bridgeMiss");
  assert.ok(
    misses.length > 0,
    "the composition must be visible: the shared joiner reports a miss",
  );
  // What the mechanism itself put together names its two pieces as they were
  // BEFORE: the thing, and the form whose seat it takes.
  const internal = steps.some((s) => {
    if (s.mechanism.at(-1) !== "projectCounterfactual") return false;
    const parts = (s.inputs ?? []).map((i) => String(i.text));
    return parts.some((t) => t.trim() === "Steel") &&
      parts.some((t) => t === "If ice were hot, it would melt");
  });
  assert.ok(internal, "the internal seam must be named, pre-join");
  // Reporting, not refusing: the composition is still the answer.
  assert.ok(
    answer.includes("Steel were hot, it would melt"),
    `the composition must still be used, got "${answer}"`,
  );
  await mind.store.close();
});

test("an in-search composition keeps its own trace (no report invented)", async () => {
  // A query the corpus answers directly composes nothing that needs a bridge:
  // cover's own steps are the report, so no `bridgeMiss` is fabricated.
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest([["Ice is cold", "Water is wet"]]);
  const steps = [];
  await mind.respond("Ice is cold", (s) => steps.push(s));
  const misses = steps.filter((s) => s.mechanism.at(-1) === "bridgeMiss");
  assert.equal(misses.length, 0, "a stored answer is not a composition");
  assert.ok(
    steps.some((s) => s.mechanism.at(-1) === "ground"),
    "and the derivation that did answer is still traced",
  );
  await mind.store.close();
});
