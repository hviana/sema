// 95-wide-resonance-removed.test.mjs — recall and prefix completion must propose
// from BOUNDED sources, never from the exhaustive-√N ANN scan that
// `Precomputed.wideResonance()` used to run (removed; see pipeline-mechanism.ts's
// REMOVED note).
//
// This is a PERFORMANCE regression test, not a behaviour test: the wide list
// was
// a PROPOSAL source whose consumers byte-verify every candidate
// (exact-vs-approximate.md), so removing it is byte-identical wherever the
// bounded sources supply the same candidate set — and the meter's phase map is
// the only observable that says whether the exhaustive machinery still exists.
// Red-on-revert: re-adding wideResonance re-creates the `wideResonance` phase
// (and, when the query's top hit clears conceptThreshold, a full-index ANN scan
// inside it), so the phase-absence assertion below fails.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const dec = (b) => new TextDecoder().decode(b).replace(/\0+$/, "");

// "what is the capital of france" resonates STRAIGHT to the trained "What is the
// capital of France?" (its top hit clears conceptThreshold — the exact condition
// that made the old wideResonance go exhaustive), and a question the store
// cannot answer takes the refusal path, where the scan used to run.
const CORPUS = [
  ["What is the capital of France?", "The capital of France is Paris."],
  ["What is the capital of Spain?", "The capital of Spain is Madrid."],
  ["What is the capital of Italy?", "The capital of Italy is Rome."],
  ["He wrote of france and of spain.", "Then he flew home to italy."],
  ["She spoke of france in her diary.", "Her diary told of france."],
];

test("neither recall nor its refusal descends the exhaustive-√N ANN scan", async () => {
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    profile: true,
  });
  await m.ingest(CORPUS);

  const answered = await m.respond("what is the capital of france");
  assert.ok(dec(answered.bytes).includes("Paris"), dec(answered.bytes));
  const refused = async () => {
    const r = await m.respond("what is the capital of zamunda");
    assert.equal(dec(r.bytes), "");
    return m.lastCost;
  };
  for (const c of [m.lastCost, await refused()]) {
    assert.ok(c.phases["recall.run"], "the fixture must run recall");
    assert.equal(
      c.phases["wideResonance"],
      undefined,
      "wideResonance (the exhaustive √N scan) must be removed from the response",
    );
  }

  await m.store.close();
});

test("prefix completion proposes from the write-side window index, not the ANN", async () => {
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    profile: true,
  });
  await m.ingest(CORPUS);

  // A strict byte-prefix of the trained answer form.  Its gist cannot rank its
  // own continuation (cos falls below reachThreshold), so the content-addressed
  // window walk is the correct proposal source — and the one prefix-completion
  // now tries FIRST.
  const r = await m.respond("The capital of France is");
  assert.ok(
    dec(r.bytes).includes("Paris"),
    `expected the trained form through the content-addressed prefix supply, got ${
      JSON.stringify(dec(r.bytes))
    }`,
  );

  const c = m.lastCost;
  assert.equal(
    c.phases["wideResonance"],
    undefined,
    "wideResonance (the exhaustive √N scan) must be removed from the response",
  );

  await m.store.close();
});
