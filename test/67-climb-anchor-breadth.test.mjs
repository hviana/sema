// 67-climb-anchor-breadth.test.mjs — how much of the question corroborates a
// climb anchor (Attention.breadth) neither grounds an answer nor is needed for
// one.
//
//   1. On a one-context store every region corroborates the only anchor there
//      is: breadth is 1 and says nothing.
//   2. In a question split evenly between two topics no anchor has half of the
//      regions, and both topics are answered.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = () =>
  new Mind({ seed: 1, store: new SQliteStore({ path: ":memory:" }) });

test("1. a one-context store never grounds an unrelated query (breadth alone must not decide)", async () => {
  // Every region corroborates the only anchor there is, and it says nothing:
  // its IDF is 0.
  const m = new Mind({ seed: 7 });
  await m.ingest([["what is a cat?", "a cat is a small feline"]]);
  const r = await m.respond("explain quantum chromodynamics");
  assert.equal(
    r.v,
    null,
    "a lone low-IDF anchor must not ground a foreign query",
  );
  assert.equal(r.provenance, undefined);
});

test("2. an evenly-split multi-topic query still fuses (breadth must not be required)", async () => {
  // No root in a real N-way split can hold more than half the query's regions.
  const m = mk();
  await m.ingest([
    ["ice", "cold"],
    ["fire", "hot"],
    ["what is ice?", "ice is frozen water"],
    ["what is fire?", "fire is rapid oxidation"],
  ]);
  const a = await m.respondText("ice fire");
  assert.ok(a.length > 0, "a two-topic query must still ground something");
  await m.store.close();
});

test("3. honest silence survives on an unrelated corpus", async () => {
  const m = mk();
  await m.ingest([
    ["what is the capital of France?", "The capital of France is Paris."],
    ["what is the capital of Spain?", "Madrid is the capital of Spain."],
    ["what is the capital of Italy?", "Rome is the capital of Italy."],
  ]);
  for (const q of ["xyzzy plugh quux baz?", "qq8f3kz9 vv2m1x7w?"]) {
    const a = await m.respondText(q);
    assert.equal(a, "", `gibberish must stay silent, got ${JSON.stringify(a)}`);
  }
  await m.store.close();
});

test("4. a trained fact still answers beside the refusals", async () => {
  const m = mk();
  await m.ingest([
    ["what is the capital of France?", "The capital of France is Paris."],
    ["what is the capital of Spain?", "Madrid is the capital of Spain."],
  ]);
  assert.match(
    await m.respondText("what is the capital of France?"),
    /Paris/,
  );
  await m.store.close();
});
