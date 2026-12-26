// 48-recognise-turn-connective.test.mjs — recognise() must find a trained
// form even when the asker prepends a real discourse connective ("And ")
// to a follow-up turn — not boundary noise, a genuine extra word.
//
// Traced live (analyze_training.ts, dialogue D geography thread):
// "What is the capital of France?" then "And what is the capital of
// Spain?" answered with an unrelated CAST analog (Japan/Moon) instead of
// "Madrid is the capital of Spain." — root-caused directly against the
// live store: the turn "And what is the capital of Spain?" canon-misses as
// ONE 33-byte node (turn/segment scale); canonResolve on the WHOLE turn
// fails because "and " is real content, not an equivalence the injected
// canonicalizer folds away.  The shipped ±1/k-trim fallbacks are bounded to
// chunk-scale (<= W²) specifically to avoid rediscovering a smaller
// subtree's own content as a duplicate, overlapping site at root scale
// (see test/46's regression case) — but that bound also blocked recovering
// this turn, which is naturally larger than one chunk.
//
// Recognition reads every span under the equivalence, so the form is found
// wherever the turn puts it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind, SQliteStore } from "../dist/src/index.js";
import { textCanon } from "../dist/src/canon.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b).replace(/\0+$/, "");

test("recognise(): a real leading connective word ('And ') still finds the trained follow-up form", async () => {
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
    `expected a recognised site for the trained Spain fact despite the ` +
      `leading "And " connective, got sites: ` +
      JSON.stringify(rec.sites.map((s) => [s.start, s.end, s.payload])),
  );
  await m.store.close();
});

test("multi-turn: a follow-up turn prefixed with a real connective word grounds the NEW fact, not a CAST analog", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Spain?", "Madrid is the capital of Spain."],
    [
      "some other prompt",
      "What is the capital of Japan? Tokyo is the capital of Japan.",
    ],
  ]);
  // The live store builds this at training time; respondTurn's own
  // automatic canon wiring (_canonFor) only wraps the canonicalizer
  // function — the INDEX canonResolve searches is a separate, opt-in
  // build step, same as test 44/46.
  await m.buildCanonIndex(textCanon);

  const conv = m.beginConversation();
  await m.respondTurn(conv, "What is the capital of France?");
  const r2 = await m.respondTurn(conv, "And what is the capital of Spain?");
  const got = dec(r2.response.bytes);

  assert.ok(
    got.includes("Madrid") && got.includes("Spain"),
    `expected the NEW Spain fact to ground the answer, got ${
      JSON.stringify(got)
    } (provenance: ${r2.response.provenance})`,
  );
  assert.ok(
    !got.includes("Japan") && !got.includes("Tokyo"),
    `must not fall back to an unrelated CAST analog, got ${
      JSON.stringify(got)
    }`,
  );

  m.endConversation(conv);
  await m.store.close();
});
