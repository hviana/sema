// 56-bridge-identity-admission.test.mjs — a question that parts from a stored
// form only by material that does not change what it SAYS is that form, and
// answers through its own edge (src/mind/held.ts).
//
// `Who wrote Romeo and Juliet?` against the trained `Who wrote "Romeo and
// Juliet"?`: two marks taken out move everything after them, so the two are read
// byte by byte, wherever each part stands, and never in place.
//
// The prefix trap stands beside it: a question that is a strict byte-PREFIX of
// several forms holds none of what each goes on to say, and nothing corroborates
// picking one continuation over another.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = () =>
  new Mind({ seed: 1, store: new SQliteStore({ path: ":memory:" }) });

/** The phrasing family, not one isolated sentence: what tells each form from the
 *  others is stored too. */
const TRAIN = [
  ['Who wrote "Romeo and Juliet"?', " William Shakespeare wrote it."],
  ['Who wrote "Hamlet"?', " William Shakespeare wrote it."],
  ['Who wrote "Macbeth"?', " William Shakespeare wrote it."],
  ["Who wrote the opera Carmen?", " Georges Bizet wrote it."],
  ["Who wrote about Romeo and Juliet in an essay?", " A critic did."],
];

async function trained() {
  const mind = mk();
  await mind.ingest(TRAIN);
  return mind;
}

test("1. a query differing only by typographic glue reaches the trained form", async () => {
  const mind = await trained();
  // Same form as the trained question, minus the two quote characters.
  const a = await mind.respondText("Who wrote Romeo and Juliet?");
  assert.match(
    a,
    /Shakespeare/,
    `expected the trained continuation, got ${JSON.stringify(a)}`,
  );
  await mind.store.close();
});

test("2. the exact trained form still answers (no path was displaced)", async () => {
  const mind = await trained();
  const a = await mind.respondText('Who wrote "Romeo and Juliet"?');
  assert.match(a, /Shakespeare/);
  await mind.store.close();
});

test("3. a DIFFERENT trained question is not answered by its neighbour", async () => {
  const mind = await trained();
  const a = await mind.respondText("Who wrote the opera Carmen?");
  assert.match(
    a,
    /Bizet/,
    "the identity admission must not let a near neighbour stand in",
  );
  await mind.store.close();
});

test("4. PREFIX TRAP: a strict prefix of several candidates is still refused", async () => {
  const mind = mk();
  // Three facts sharing one prefix, each continuing differently.  A query
  // that IS that prefix has no corroboration for any single completion: what a
  // form says past it is exactly the answer that would be invented.
  await mind.ingest([
    ["The capital city of France is Paris.", " It sits on the Seine."],
    ["The capital city of Spain is Madrid.", " It sits on the Manzanares."],
    ["The capital city of Italy is Rome.", " It sits on the Tiber."],
  ]);
  const a = await mind.respondText("The capital city of");
  // Whatever the pipeline does with this, it must not manufacture a
  // country: an answer naming one of the three would be the invented
  // completion the trap describes.
  const named = ["Paris", "Madrid", "Rome"].filter((c) => a.includes(c));
  assert.ok(
    named.length !== 1 || a.includes("capital city of"),
    `a single completion (${named[0]}) was invented for a bare prefix: ` +
      JSON.stringify(a),
  );
  await mind.store.close();
});

test("5. honest silence survives — an unrelated query still grounds nothing", async () => {
  const mind = await trained();
  const a = await mind.respondText("What is the zorblatt frequency?");
  assert.equal(
    a.length,
    0,
    `expected silence, got ${JSON.stringify(a)} — the identity admission ` +
      `must not lower the bar for unrelated content`,
  );
  await mind.store.close();
});

test("6. determinism: the admission is byte-exact, not scored", async () => {
  const a = await trained();
  const b = await trained();
  const x = await a.respondText("Who wrote Romeo and Juliet?");
  const y = await b.respondText("Who wrote Romeo and Juliet?");
  assert.equal(x, y);
  await a.store.close();
  await b.store.close();
});

test("8. EXACT query coverage — a sub-quantum query-side difference is NOT glue", async () => {
  const mind = mk();
  // A trained arithmetic fact, and a query differing from it only inside a
  // sub-quantum span — but that span is DIGITS, and digits are content.
  await mind.ingest([
    ["what is 2+2?", " 2+2 is 4."],
    ["what is 3+3?", " 3+3 is 6."],
    ["what is 5+5?", " 5+5 is 10."],
  ]);
  const a = await mind.respondText("what is 2^10?");
  assert.ok(
    !a.includes("4."),
    `answered a DIFFERENT arithmetic question: ${JSON.stringify(a)} — the ` +
      `identity admission must require covered === query.length, with no ` +
      `sub-quantum slack on the query side`,
  );
  await mind.store.close();
});
