// 102-production-composes-at-scale.test.mjs — a produced composite is
// decomposed by ITS OWN TREE, at every corpus size.
//
// `recompleteNode` re-covers a node an edge produced.  Above the `atomIsHub` flip
// the recognition of a produced span names the WHOLE and not its atoms, so the
// node's own kids seed the re-cover directly: they ARE its decomposition.
//
//     seed → "p q" → (p→r, q→s) → "r s" → "m n"
//
// The fixture ingests 4,400 filler pairs, past the flip, as test/99 does for the
// join.  Pinned: the answer above the flip EQUALS the one below it; above it,
// `fuse` and `recompose` appear in the rationale; and the chain ends where the
// graph ends ("m n").

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const CHAIN = [
  ["seed", "p q"],
  ["p", "r"],
  ["q", "s"],
  ["r s", "m n"],
];

const WORDS =
  ("alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima " +
    "mike november oscar papa quebec romeo sierra tango uniform victor whiskey " +
    "xray yankee zulu amber bronze copper dahlia ember fjord gossamer harbour " +
    "indigo jasmine kestrel lantern marigold nectar opal pewter quartz ripple " +
    "saffron thistle umber violet willow xenon yarrow").split(" ");

/** One store, ingested past the atomIsHub flip (N > 4 174). */
async function atScale(fillers = 4400) {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  const w = (i, n) => WORDS[(i * 7 + n * 13) % WORDS.length];
  await mind.ingest([
    ...CHAIN,
    ...Array.from({ length: fillers }, (_, i) => [
      `${w(i, 1)} ${w(i, 2)} ${w(i, 3)} ${i}`,
      `${w(i, 4)} ${w(i, 5)} ${w(i, 6)} ${w(i, 7)} ${i}`,
    ]),
  ]);
  return { store, mind };
}

/** The same chain BELOW the flip — the behaviour the scaled store must match. */
async function belowFlip() {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest(CHAIN);
  return { store, mind };
}

const text = (b) => b.replace(/\0+/g, "").trim();

test("a produced composite composes identically below and above the flip", async () => {
  const small = await belowFlip();
  const big = await atScale();
  const deep = text(await big.mind.respondText("seed"));
  const shallow = text(await small.mind.respondText("seed"));

  // The property: depth is a fact about the graph, not about the corpus size.
  assert.equal(deep, shallow, "scale must not change how deep the chain goes");
  assert.equal(
    deep,
    "m n",
    "and the graph ends at the composite's continuation",
  );
});

test("above the flip the composition is reported, not just performed", async () => {
  const { mind } = await atScale();
  const steps = [];
  await mind.respondText("seed", (s) => steps.push(s));
  const moves = new Set(steps.map((s) => s.mechanism.at(-1)));
  assert.ok(moves.has("fuse"), "the fused pair must appear in the rationale");
  assert.ok(
    moves.has("recompose"),
    "and the recomposition that names the deeper form",
  );
});

test("no depth is invented: the chain ends at the graph's end", async () => {
  const { mind } = await atScale();
  const answer = text(await mind.respondText("seed"));
  assert.notEqual(answer, "r s", "it must not stop at the parts it followed");
  assert.notEqual(answer, "z", "nor reach a form the graph never licensed");
});
