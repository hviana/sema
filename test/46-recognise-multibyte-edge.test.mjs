// 46-recognise-multibyte-edge.test.mjs — recognise() recovers a trained form whose
// edges fall more than one byte from any cut of the query.
//
// Cuts are CONTENT-DEFINED (geometry.ts's contentBoundaries), so a form inside
// another context may start and end inside its chunks.  The sweep finds it: at the
// question's edges, in its interior, and longer than chainReach.  What it adds must
// not change what the structural walk already reads: overlapping duplicates of one
// form would let the derivation stitch a wrong answer out of them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind, SQliteStore } from "../dist/src/index.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b).replace(/\0+$/, "");

test("recognise(): a >1-byte edge misalignment still finds the trained form", async () => {
  // The query is the trained form behind a swallowed prefix.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([["cats meow", "yes they do"]]);

  const expected = resolve(m, enc("cats meow"));
  assert.ok(
    expected !== null,
    "sanity: the trained fact must resolve standalone",
  );

  // Two EXTRA leading spaces relative to the trained form — canon only
  // collapses interior whitespace, so this is a 2-byte edge offset, wider
  // than the shipped ±1 fallback covers.
  const query = enc("  cats meow");
  const rec = recognise(m, query);
  const hit = rec.sites.find((s) => s.payload === expected);
  assert.ok(
    hit,
    `expected a recognised site for the trained fact despite the 2-byte ` +
      `edge offset, got sites: ` +
      JSON.stringify(rec.sites.map((s) => [s.start, s.end, s.payload])),
  );
  await m.store.close();
});

test("recognise(): a wide edge trim does not corrupt an unrelated short-form answer", async () => {
  // A smaller subtree's own content, read again as a SEPARATE site at the
  // whole-query node, would let cover's derivation stitch two overlapping sites
  // into a wrong answer ("4+15" instead of "4").
  const TABLE = [
    ["1+2", "3"],
    ["2+2", "4"],
    ["2+3", "5"],
    ["3+3", "6"],
    ["3+5", "8"],
    ["4+3", "7"],
    ["2+5", "7"],
    ["1+5", "6"],
    ["6+1", "7"],
    ["4+1", "5"],
  ];
  const m = new Mind({ seed: 42 });
  await m.ingest(TABLE);
  const r = await m.respond("2+2 は何ですか");
  assert.equal(dec(r.bytes), "4");
});

test("recognise(): an INTERIOR form at a non-cut offset is recovered, not only an edge one", async () => {
  // A form that neither starts on a fold cut nor ends on a node edge: the object
  // inside a produced fact ("…is Gustaf Molander."), which is the site the pivot
  // chains on.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["x", "The director of Eva is Gustaf Molander."],
    ["Gustaf Molander", "The father of Gustaf Molander is Harald Molander."],
  ]);
  const expected = resolve(m, enc("Gustaf Molander"));
  assert.ok(expected !== null, "sanity: the entity must resolve standalone");

  const rec = recognise(m, enc("The director of Eva is Gustaf Molander."));
  const hit = rec.sites.find((s) => s.payload === expected);
  assert.ok(
    hit,
    `expected an interior site for the entity, got: ` +
      JSON.stringify(rec.sites.map((s) => [s.start, s.end, s.payload])),
  );
  assert.deepEqual([hit.start, hit.end], [23, 38]);
  await m.store.close();
});

test("recognise(): a form LONGER than chainReach is recovered past a trailing separator", async () => {
  // A 17-byte object (17 > chainReach(W) = 16) at the end of a sentence is
  // outside the interior pass's span bound, and it is not a suffix of the span
  // because a sentence-final separator (".") follows it — and the text
  // canonicalizer passes punctuation through, so the full-edge probe can never
  // match.  MEASURED on the pre-change tree: no site for the object (only the
  // shorter sub-form "Timur" surfaced); without the period the object WAS a
  // suffix and was found.  The edge tier now retries the trimmed edge on the
  // MISS path only, so the hit path pays nothing.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["xavier director", "The director of xavier is averyverylongname."],
    ["averyverylongname", "The spouse of averyverylongname is zoe."],
  ]);
  const expected = resolve(m, enc("averyverylongname"));
  assert.ok(
    expected !== null,
    "sanity: the object must resolve standalone",
  );
  assert.ok(
    "averyverylongname".length > 16,
    "sanity: the object must be longer than chainReach(W)=16",
  );

  const rec = recognise(m, enc("The director of xavier is averyverylongname."));
  assert.ok(
    rec.sites.some((s) => s.payload === expected),
    `expected a site for the >chainReach object past the trailing separator, got: ` +
      JSON.stringify(rec.sites.map((s) => [s.start, s.end])),
  );
  await m.store.close();
});
