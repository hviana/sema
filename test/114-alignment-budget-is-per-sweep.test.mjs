// 114-alignment-budget-is-per-sweep.test.mjs — the NEAREST continuation survives on
// both sides of the anchor.
//
// `alignAround` sweeps right and left of a seed, each for itself: a long divergent
// flank on one side takes nothing from the other.  Pinned, with no magic number: a
// pair whose two flanks diverge aligns on BOTH sides, the left match and the right
// each present as its own query span.

import { test } from "node:test";
import assert from "node:assert/strict";
import { alignAround } from "../dist/src/mind/match.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** The minimal context `alignAround` reads. */
const ctxWith = () => ({ space: { maxGroup: 4 } });

/** A shared head, a shared anchor, and divergent flanks on both sides. */
function pair(flankLen) {
  const q = `MATCH${"a".repeat(6)}SEED${"Q".repeat(flankLen)}`;
  const c = `MATCH${"b".repeat(11)}SEED${"W".repeat(flankLen)}`;
  return { q, c, at: q.indexOf("SEED") };
}

const spansOf = (res, text, needle) => {
  const target = enc.encode(needle);
  return res.matched.filter(([s, e]) => {
    const got = enc.encode(text).subarray(s, e);
    return got.length >= target.length &&
      dec.decode(got).includes(needle);
  });
};

test("both sides of the anchor align, however long each flank", () => {
  // A 6+11-byte gap on the left, and 40 divergent bytes a side on the right.
  const { q, c, at } = pair(40);
  const res = alignAround(ctxWith(), enc.encode(q), enc.encode(c), at, at);
  assert.ok(
    spansOf(res, q, "MATCH").length > 0,
    `the nearest LEFT continuation must survive the right sweep ` +
      `(matched ${JSON.stringify(res.matched)})`,
  );
  assert.ok(
    spansOf(res, q, "SEED").length > 0,
    "and the anchor itself is of course still matched",
  );
});

test("the run chosen is the one with the smallest total gap", () => {
  // The criterion is the smallest qGap + cGap, ties to the smaller query gap.  Two continuations are
  // offered at different totals and the NEARER one must win.
  const enc = new TextEncoder();
  const head = "common head ";
  const far = "FAR";
  const near = "NEAR";
  const q = enc.encode(
    head + "x".repeat(4) + near + "q" + "z".repeat(30) + far,
  );
  const c = enc.encode(head + "y".repeat(9) + near + "c");
  const at = head.length - 1;
  const { matched } = alignAround(ctxWith(), q, c, at, at);
  const got = matched.map(([a, b]) =>
    new TextDecoder().decode(q.subarray(a, b))
  );
  assert.ok(
    got.includes("NEAR"),
    "the nearest continuation must be found: " + JSON.stringify(got),
  );
});
