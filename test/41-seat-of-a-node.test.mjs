// 41-seat-of-a-node.test.mjs — what a comparison voices for each structure it
// compares (`seatOf`, cast.ts): the context that names it, else what it says
// itself, where that is told and is no question whose answer is the news.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { Held } from "../dist/src/mind/held.js";
import { seatOf } from "../dist/src/mind/mechanisms/cast.js";
import { resolve } from "../dist/src/mind/primitives.js";
import { contentOf } from "../dist/src/kernel.js";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => b && new TextDecoder().decode(b);

const FACTS = [
  ["The Iliad was written by Homer.", "Homer"],
  ["Homer", "Homer was an ancient Greek poet"],
  ["a generic template prompt", "the question"],
  ["the question", "the real answer"],
  ["known as", "the entity"],
];

const seat = async (of, said = []) => {
  const m = new Mind({ seed: 7 });
  await m.ingest(FACTS);
  const id = resolve(m, enc(of));
  assert.ok(id !== null, of);
  const out = seatOf(
    m,
    new Held(m, enc(of), null),
    id,
    contentOf(enc(of)),
    (b) => said.includes(dec(b)),
  );
  await m.store.close();
  return dec(out);
};

test("what names a thing establishes it", async () => {
  assert.equal(await seat("Homer"), "The Iliad was written by Homer.");
});

test("what only came before it says nothing of it", async () => {
  assert.equal(await seat("the entity"), "the entity");
});

test("what is only asked, or only hands the question back, seats nothing", async () => {
  assert.equal(await seat("the question"), null);
  assert.equal(await seat("the entity", ["the entity"]), null);
});

test("no seat goes past what the question asks", async () => {
  // Spain's record is an unlike fact, and Japan's is a stranger's: neither the
  // one's next question nor the other is voiced.
  const m = new Mind({ seed: 7 });
  await m.ingest([
    ["What is the capital of France?", "The capital of France is Paris."],
    ["some other prompt", "What is the capital of Japan? Tokyo is it."],
    ["What is the capital of Japan? Tokyo is it.", "Unrelated next question."],
  ]);
  const got = await m.respondText(
    "What is the capital of France? What is the capital of Spain?",
  );
  assert.match(got, /Paris/);
  assert.doesNotMatch(got, /Tokyo|Unrelated/);
  await m.store.close();
});
