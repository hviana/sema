// 192-capabilities-in-drawn-worlds.test.mjs — general capabilities, each asked in
// worlds drawn from a seed: invented relations, things and ways of asking, so
// that no word, language or phrase can carry an answer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { rng } from "../dist/src/vec.js";

/** A world: relations between things, told in one wording, and a second way of
 *  asking shown for the first three things each relation is told of. */
function world(seed) {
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
  const things = Array.from({ length: 10 }, name);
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
      ...shown.map(({ r, x, fact }) => [askOtherwise(r, x), fact]),
    ],
  };
}

async function inWorlds(seeds, check) {
  await Promise.all(seeds.map(async (seed) => {
    const w = world(seed);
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
