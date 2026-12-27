// 74-prefix-trap-not-sprung-early.test.mjs — a query that is the OPENING of
// many trained forms must stay silent.
//
// A corpus of templated facts ("what is the value of <i>?") holds thousands of
// forms sharing one long opening.  Asked the opening alone, the corpus does not
// say which one is meant, so the only honest answer is none.
//
// A sub-quantum continuation is not voiced, but it still COUNTS: leaving it out
// of the uniqueness tally would turn "many readings, most unvoiceable" into
// "exactly one", and the uniqueness guard would pass vacuously.  The fixtures
// make the competing continuations sub-quantum and the survivor voiceable.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { prefixCompletion } from "../dist/src/mind/mechanisms/prefix-completion.js";
import { resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);

const dec = new TextDecoder();
const say = async (m, q) => {
  const r = await m.respond(q);
  return dec.decode((r?.bytes ?? new Uint8Array()).filter((b) => b !== 0));
};

test("sub-quantum continuations still count as competing readings", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

  // Continuations are " 0?", " 4?", " 8?" (3 bytes, sub-quantum at W=4) and
  // " 10?" (4 bytes, voiceable).  Dropping the short ones leaves exactly one
  // survivor — the vacuous uniqueness this test exists to prevent.
  const facts = [];
  for (let i = 0; i < 4300; i++) {
    facts.push([`what is the value of ${i}?`, `the value of ${i} is ${i * 2}`]);
  }
  await m.ingest(facts);

  const answer = await say(m, "what is the value of");
  assert.equal(
    answer,
    "",
    `forms opening with this query continue below one grouping window — ` +
      `they are competing readings, not absent ones; got ${
        JSON.stringify(answer.slice(0, 60))
      }`,
  );

  await m.store.close();
});

// THE GUARD IN ISOLATION: the mechanism called directly with several forms
// continuing below one grouping window and ONE continuing above it.
test("prefixCompletion refuses when dropped candidates were the disagreement", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

  // W = 4.  " 0?"/" 4?"/" 8?" are 3 bytes — sub-quantum; " 10?" is 4.
  await m.ingest([
    ["what is the value of 0?", "zero"],
    ["what is the value of 4?", "four"],
    ["what is the value of 8?", "eight"],
    ["what is the value of 10?", "ten"],
  ]);

  const query = enc("what is the value of");
  const ranked = ["0?", "4?", "8?", "10?"].map((v) =>
    m.store.findLeaf(enc(`what is the value of ${v}`)) ??
      resolveForm(m, `what is the value of ${v}`)
  );

  const hit = prefixCompletion(m, query, ranked.filter((x) => x !== null));
  assert.equal(
    hit,
    null,
    `three forms open with this query and continue sub-quantum while one ` +
      `continues perceivably; the corpus offers competing readings, so no ` +
      `completion is licensed`,
  );

  await m.store.close();
});

function resolveForm(mind, text) {
  return resolve(mind, enc(text));
}
