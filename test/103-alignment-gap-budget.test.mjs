// 103-alignment-gap-budget.test.mjs — a learned frame's slot is as long as
// the PAIR makes it.
//
// A gap's LENGTH is how far two byte strings diverge, a fact about the pair, and
// no cap on work may stand for it.  So on a
// `Book a table at <filler> tonight.` → `Your table at <filler> is booked.`
// frame, a filler longer than `chainReach(W)` = W² still comes back as the ASKER'S
// own, never another instance's.  Beyond what the frame's own instances span the
// licence refuses to voice from one exemplar: that is `reference`'s gate, and is
// not asserted here.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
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

/** A frame whose continuation quotes its filler, plus the Mind options. */
async function frame(opts = {}, n = 60) {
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
const novel = (len) => "zephyr quartz lantern ".repeat(4).slice(0, len).trim();

const answer = async (mind, filler) =>
  (await mind.respondText(`Book a table at ${filler} tonight.`))
    .replace(/\0+/g, "").trim();

test("a long filler is spanned, and the answer quotes the ASKER's filler", async () => {
  const filler = novel(24);
  const { mind } = await frame();
  const got = await answer(mind, filler);
  assert.ok(
    got.includes(filler),
    "the pair's own extent must be reachable: the asker's bytes, not the corpus's",
  );
});

test("a slot just past W² is spanned too", async () => {
  const { mind } = await frame();
  for (const len of [18, 20, 24]) {
    const filler = novel(len);
    const got = await answer(mind, filler);
    assert.ok(got.includes(filler), `${len} B must be spanned`);
  }
});
