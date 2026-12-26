// 35-attention-confidence.test.mjs — a byte alone commits no point of attention,
// however large the store: an echo of one stored form in another cannot form.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const enc = (s) => new TextEncoder().encode(s);
const mk = (seed) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

const ARITH_CORPUS = [
  ["1+2", "3"],
  ["2+2", "4"],
  ["2+3", "5"],
  ["3+3", "6"],
  ["3+5", "8"],
  ["4+3", "7"],
  ["2+5", "7"],
  ["1+5", "6"],
  ["6+1", "7"],
  ["4+1", "5"],
  ["3+4", "7"],
  ["5+2", "7"],
  ["1+1", "2"],
  ["5+3", "8"],
  ["7+1", "8"],
];

/** Asked `2+2 equals what?`, the one point of attention is the form it writes
 *  whole, never one its bytes alone (`2`, `+`) stand in; asked by a byte, none.
 *  A byte atom's containment is UNKNOWN (atoms have no parent or containment
 *  rows), so an atom never votes, at any corpus size (traverse.ts
 *  `edgeAncestors`): the echo of `1+1` is not committed at all. */
async function noEcho(m) {
  const roots = await m.climbAttention(enc("2+2 equals what?"), 24);
  assert.deepEqual(
    roots.map((r) => new TextDecoder().decode(m.store.bytes(r.anchor))),
    ["2+2"],
  );
  assert.equal((await m.climbAttention(enc("2 is what?"), 24)).length, 0);
}

test("single-byte regions commit no point of attention — the echo cannot form", async () => {
  const m = mk(1);
  await m.ingest(ARITH_CORPUS);
  await noEcho(m);
  await m.store.close();
});

test("the same holds as the corpus grows (scale invariance)", async () => {
  // A byte's vote no longer depends on how many unrelated experiences the store
  // holds: it was withheld only past N > 4096 contexts (a uniform expectation
  // N·W/256), so the same byte voted on a small store and abstained on a large
  // one.  More arithmetic facts change nothing.
  const bigArith = [...ARITH_CORPUS];
  for (let a = 1; a <= 9; a++) {
    for (let b = 1; b <= 9; b++) {
      bigArith.push([`${a}x${b}`, String(a * b)]);
    }
  }
  const m = mk(1);
  await m.ingest(bigArith);
  await noEcho(m);
  await m.store.close();
});
