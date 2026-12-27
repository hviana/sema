// 44-recognise-edge-whitespace.test.mjs — recognise() finds a stored form when the
// query's own chunk swallows a leading or trailing separator byte the trained form
// never had.
//
// In `…And what is the capital of Spain?` the fold may cut before the space, and
// edge whitespace belongs BETWEEN forms, never to one (canon.ts), so the padded
// chunk names nothing.  The sweep asks every span from every offset, so the form
// inside it is found whatever the cuts are.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind, SQliteStore } from "../dist/src/index.js";
import { textCanon } from "../dist/src/canon.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);

test("recognise(): a chunk that swallows a leading separator still finds the trained form after trimming", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Spain?", "Madrid is the capital of Spain."],
  ]);
  await m.buildCanonIndex(textCanon);
  m.canon = m._canonFor(textCanon);
  m.canonMemo = new Map();

  const query = enc(
    "What is the capital of France?The capital of France is Paris." +
      "And what is the capital of Spain?",
  );
  const expected = resolve(m, enc("What is the capital of Spain?"));
  assert.ok(
    expected !== null,
    "sanity: the trained fact must resolve standalone",
  );

  const rec = recognise(m, query);
  const hit = rec.sites.find((s) => s.payload === expected);
  assert.ok(
    hit,
    `expected a recognised site for the trained Spain fact, got sites: ` +
      JSON.stringify(
        rec.sites.map((s) => [s.start, s.end, s.payload]),
      ),
  );
  await m.store.close();
});

test("among the forms one spelling names, the one that leads somewhere is read", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  // The canonical spelling is stored and leads nowhere, and is older.
  await m.ingest("man at bath house");
  await m.ingest([["Man at Bath House", "directed by Christophe Honoré"]]);
  await m.buildCanonIndex(textCanon);
  assert.equal(
    await m.respondText("MAN AT BATH HOUSE"),
    "directed by Christophe Honoré",
  );
  await m.store.close();
});
