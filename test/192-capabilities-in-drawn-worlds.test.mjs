// 192-capabilities-in-drawn-worlds.test.mjs — general capabilities, each asked in
// worlds drawn from a seed: invented relations, things and ways of asking, so
// that no word, language or phrase can carry an answer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { rng } from "../dist/src/vec.js";

/** A world: relations between things, told in one wording, and a second way of
 *  asking shown for the first three things each relation is told of.  In a `wide`
 *  one the things are many, more is said in the second way, and it is asked of
 *  each thing by itself too. */
function world(seed, { wide = false } = {}) {
  const next = rng(seed), used = new Set();
  const pick = (xs) => xs[Math.floor(next() * xs.length)];
  const word = (n) => {
    for (;;) {
      const w = Array.from(
        { length: n },
        () =>
          pick([..."bcdfgklmnprstvz"]) + pick([..."aeiou"]) +
          (next() < 0.4 ? pick([..."nrlsm"]) : ""),
      ).join("");
      if (!used.has(w)) return used.add(w), w;
    }
  };
  const name = () => `${word(2).toUpperCase()} ${word(2)}`;
  const relations = [word(3), word(3), word(3)];
  const things = Array.from({ length: wide ? 60 : 10 }, name);
  const [a, b, c, d, e] = [word(1), word(2), word(1), word(2), word(2)];
  const ask = (r, x) => `${a} ${b} ${r} ${c} ${x}?`;
  const askOtherwise = (r, x) => `${d} ${x} ${e} ${r}?`;
  const facts = relations.flatMap((r) =>
    things.filter(() => next() < 0.7).map((x) => {
      const value = word(3);
      return { r, x, value, fact: `${r} ${c} ${x} ${b} ${value}.` };
    })
  );
  const shown = relations.flatMap((r) =>
    facts.filter((f) => f.r === r).slice(0, 3)
  );
  return {
    facts,
    unshown: facts.filter((f) => !shown.includes(f)),
    askOtherwise,
    items: [
      ...facts.map(({ r, x, fact }) => [ask(r, x), fact]),
      ...shown.map(({ r, x, fact }, i) => [
        askOtherwise(r, x),
        wide && i % 3 > 0 ? `${fact} ${word(3)} ${word(2)} ${word(3)}.` : fact,
      ]),
      ...(wide ? things : []).map((x) => [`${d} ${x}?`, `${word(3)}.`]),
    ],
  };
}

async function inWorlds(seeds, check, kind) {
  await Promise.all(seeds.map(async (seed) => {
    const w = world(seed, kind);
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest(w.items);
    await check(w, (question) => mind.respondText(question));
    await mind.store.close();
  }));
}

test("192.1 a way of asking shown by some things is understood of the others", async () => {
  await inWorlds([5, 17, 40], async (w, respond) => {
    assert.ok(w.unshown.length > 5);
    for (const { r, x, fact } of w.unshown.slice(0, 6)) {
      assert.equal(await respond(w.askOtherwise(r, x)), fact);
    }
  });
});

// Among many things those that show a way of asking are not the question's
// nearest: what it writes as they do folds as theirs did, and they stand above it.
test("192.2 a way of asking shown by a few of many things is understood of the others", async () => {
  await inWorlds([5, 17, 40], async (w, respond) => {
    for (const { r, x, fact } of w.unshown.slice(0, 12)) {
      assert.equal(await respond(w.askOtherwise(r, x)), fact);
    }
  }, { wide: true });
});
