// 40-choosenext-scale-guard.test.mjs — chooseNext's disambiguation must not
// be gated by consensusFloor(N) at corpus scale.
//
// `consensusFloor` prices POOLED, IDF-weighted CLIMB VOTES: each region is
// worth up to ln N, so a sum past ln N + 0.5 is more than any one region could
// say alone (thresholds.md).  The support of a continuation (`prevCount`) is
// another kind of quantity: how many training contexts independently predicted
// ONE destination, bounded by how many times that fact was retold and not by
// corpus size.  Gating an N-invariant count against an N-growing threshold must
// fail once N is large enough: at N≈325K the floor is ≈13.19, and "capital of
// France → Paris", supported 2 against 1/1/1, would be refused.  Strict
// dominance is the whole test; a tie leaves the first inserted.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { chooseNext } from "../dist/src/mind/choice.js";
import { resolve } from "../dist/src/mind/primitives.js";
import { contentOf } from "../dist/src/kernel.js";

const enc = (s) => new TextEncoder().encode(s);

test("chooseNext: a genuinely-dominant edge is trusted at large corpus scale", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

  // Push edgeSourceCount() well past atomIsHub's crossover (N > ~4096 at
  // the default maxGroup=4) with cheap, unrelated filler facts: at a small N
  // such a gate would be inert, and a test of it would say nothing.
  const filler = [];
  for (let i = 0; i < 4300; i++) filler.push([`filler-${i}`, `f${i}`]);
  await m.ingest(filler);

  // "trigger" has three continuations: "winner" is corroborated by TWO
  // distinct contexts ("trigger" itself and "also trigger"); the other two
  // by one each — an unambiguous, strictly-dominant winner.
  await m.ingest([
    ["trigger", "winner"],
    ["trigger", "loserA"],
    ["trigger", "loserB"],
    ["also trigger", "winner"],
  ]);

  const triggerId = resolve(m, enc("trigger"));
  const winnerId = resolve(m, enc("winner"));
  assert.ok(triggerId !== null && winnerId !== null, "corpus must resolve");

  const guide = contentOf(enc("trigger"));
  const picked = chooseNext(m, triggerId, guide);
  assert.equal(
    picked,
    winnerId,
    `expected chooseNext to trust the strictly-dominant edge (prevCount 2 ` +
      `vs 1/1/1) even at large corpus scale, got ${picked}`,
  );
  await m.store.close();
});
