// 50-cast-analog-consensus-floor.test.mjs — CAST's comparison voices no analog
// the question does not name.
//
// "Tell me the name of the biggest planet orbiting our sun." shares only
// stopword scraps ("the", "our", generic bigrams) with an unrelated haiku
// exemplar.  Those scraps can still commit the exemplar as the FIRST root — the
// climb proposes its dominant anchor whatever it weighs — and a frame it shares
// with another form makes the two look analogous.  Neither is something the
// question names, so the honest answer is silence.
//
// The miniature: ~200 filler pairs whose LONG contexts (longer than the probe
// query) can never be direct analogs, so their short continuations arrive only
// through a continuation hop; the exemplar's distinctive words also occur
// across fillers, keeping its vote under consensusFloor(N).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const dec = (b) => new TextDecoder().decode(b).replace(/\0+$/, "");

const subjects = [
  "cat",
  "dog",
  "bird",
  "fish",
  "horse",
  "sheep",
  "goat",
  "duck",
  "frog",
  "deer",
  "wolf",
  "bear",
  "lion",
  "tiger",
  "mouse",
  "rabbit",
  "otter",
  "eagle",
  "shark",
  "whale",
];
const verbs = [
  "describes",
  "praises",
  "watches",
  "follows",
  "studies",
  "admires",
  "draws",
  "paints",
  "names",
  "sings",
];
const objects = [
  "freedom",
  "feeling",
  "titles",
  "songs",
  "times",
  "stories",
  "poems",
  "rivers",
  "shadows",
  "seasons",
];

const TRAIN = [];
for (const s of subjects) {
  for (const v of verbs) {
    const o =
      objects[(subjects.indexOf(s) + verbs.indexOf(v)) % objects.length];
    TRAIN.push([
      `The ${s} quietly ${v} the many ${o} it meets today in the wide green garden.`,
      `Indeed the ${s} ${v} ${o}.`,
    ]);
  }
}
TRAIN.push([
  "Create a haiku that describes the feeling of freedom.",
  "Winds of change blow free\nFeeling of lightness fills my soul",
]);

// SHORT filler contexts: continuations are directly ALIGNED points, so the
// junk analog arrives with frame-tier similarity as an aligned point, the shape
// of test/29 C1's legitimate comparison — but for the question naming it.
const SHORT_TRAIN = [];
for (const s of subjects) {
  for (const v of verbs) {
    const o =
      objects[(subjects.indexOf(s) + verbs.indexOf(v)) % objects.length];
    SHORT_TRAIN.push([
      `The ${s} ${v} the ${o} today.`,
      `Indeed the ${s} ${v} ${o}.`,
    ]);
  }
}
SHORT_TRAIN.push([
  "Create a haiku that describes the feeling of freedom.",
  "Winds of change blow free\nFeeling of lightness fills my soul",
]);

test("comparison refuses an aligned frame-tier analog the question does not name", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(SHORT_TRAIN);
  for (
    const q of [
      "Give me the title of the finest song describing our times.",
      "Tell me the name of the biggest planet orbiting our sun.",
    ]
  ) {
    const r = await m.respond(q);
    const t = dec(r.bytes);
    assert.equal(
      t,
      "",
      `expected honest silence for ${JSON.stringify(q)}, got ${
        JSON.stringify(t)
      }`,
    );
  }
  await m.store.close();
});

test("comparison refuses a hop-reached analog under a below-floor root", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);

  // Neither query names any trained fact — the corpus knows nothing about
  // songs, titles, or planets.  The only honest answer is silence.
  for (
    const q of [
      "Give me the title of the finest song describing our times.",
      "Tell me the name of the biggest planet orbiting our sun.",
    ]
  ) {
    const r = await m.respond(q);
    const t = dec(r.bytes);
    assert.ok(
      !t.includes("Winds of change"),
      `CAST voiced an unrelated exemplar's continuation off a below-floor ` +
        `root for ${JSON.stringify(q)}, got ${JSON.stringify(t)}`,
    );
    assert.equal(
      t,
      "",
      `expected honest silence for ${JSON.stringify(q)}, got ${
        JSON.stringify(t)
      }`,
    );
  }
  await m.store.close();
});
