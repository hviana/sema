// 101-alignment-gap-bound.test.mjs — the aligner bridges a divergence of
// any length.
//
// `alignAround` matches a query against a stored context by finding the next run
// of ≥ W bytes both hold.  Its work is proportional to the bytes a run spans, so
// nothing caps the gap between two runs: a divergence far longer than
// `chainReach(W)` = W² is one substitution, of the pair's own extent.  The control
// asserts what that buys: a frame quotes the asker's own filler back.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { alignAround } from "../dist/src/mind/match.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const WORDS =
  ("alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima " +
    "mike november oscar papa quebec romeo sierra tango uniform victor whiskey " +
    "xray yankee zulu amber bronze copper dahlia ember fjord gossamer harbour " +
    "indigo jasmine kestrel lantern marigold nectar opal pewter quartz ripple " +
    "saffron thistle umber violet willow xenon yarrow").split(" ");

const short = (i) => `${WORDS[i % 50]}${i}`;
const long = (i) =>
  `${WORDS[i % 50]} ${WORDS[(i * 3) % 50]} ${WORDS[(i * 7) % 50]} street ${i}`;

/** The frame whose continuation quotes its filler, with mixed filler widths. */
async function frame(n = 60, opts = {}) {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store, ...opts });
  const pairs = [];
  for (let i = 0; i < n; i++) {
    const f = i % 3 === 0 ? long(i) : short(i);
    pairs.push([
      `Book a table at ${f} tonight.`,
      `Your table at ${f} is booked.`,
    ]);
  }
  await mind.ingest(pairs);
  return { store, mind };
}

/** A novel filler of exactly `len` bytes, never ingested. */
const novel = (len) => "zephyr quartz lantern ".repeat(3).slice(0, len).trim();

// Straight on the aligner: a divergence far past chainReach(W) = 16.
test("a divergence far past chainReach is bridged, not truncated", () => {
  const enc = new TextEncoder();
  const head = "the common head of the frame ";
  const tail = " and the common tail of the frame";
  const q = enc.encode(head + "a".repeat(60) + tail);
  const c = enc.encode(head + "b".repeat(60) + tail);
  const at = head.length - 1; // the seed: the shared head's own boundary
  const { matched, gaps } = alignAround(
    { space: { maxGroup: 4 } },
    q,
    c,
    at,
    at,
  );
  assert.equal(
    matched.length,
    2,
    "both common runs must be found: " + JSON.stringify(matched),
  );
  assert.equal(gaps.length, 1, "with exactly one substitution between them");
  const g = gaps[0];
  assert.ok(
    g.qe - g.qs >= 60 && g.ce - g.cs >= 60,
    "the substitution's extent is the pair's own: " + JSON.stringify(g),
  );
});

test("control: a short filler is quoted back, and the fixture is live", async () => {
  const filler = novel(12);
  const { mind } = await frame();
  const answer = (await mind.respondText(
    `Book a table at ${filler} tonight.`,
  )).replace(/\0+/g, "").trim();
  assert.ok(
    answer.includes(filler),
    "the frame binds the asker's own filler",
  );
});
