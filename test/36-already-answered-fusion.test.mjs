// 36-already-answered-fusion.test.mjs — a point of attention whose own
// learnt continuation is ALREADY present in the query must not be fused in again.
//
// In a conversation the greeting is a genuine point of attention, and what it leads
// to ("Hello! How can I assist you today?") is already there: it was the reply.
// Re-surfacing it is redundant.
//
// The check is turn-agnostic: the multi-turn API is a computational optimization
// (incremental fold reuse), never something inference depends on for correctness.
// A query that embeds its own prior exchange, via respondTurn() or a transcript
// pasted into one respond() call, is treated identically.
//
// (A coincidental echo of a short, generic current-turn phrase against unrelated
// content is a separate matter: test/37.2.)

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { closeOver } from "../dist/src/mind/derivation.js";
import { fusionLayer } from "../dist/src/mind/reasoning.js";
import { Held } from "../dist/src/mind/held.js";

/** The fusion alone, as one layer of the closure engine. */
const fuse = (m, q, state, pre) =>
  closeOver(state, q, m.space.maxGroup, [fusionLayer(m, q, pre)]);

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) =>
  new TextDecoder().decode(b.filter((x) => x !== 0)).replace(/\s+/g, " ")
    .trim();

// "greet" leads to "reply-greet" — a learnt exchange the query embeds BOTH
// halves of, exactly the shape addTurn produces (ask, then the system's own
// reply, concatenated raw).  "red circle" is a genuine, unrelated second
// topic (test/34's own binding corpus) whose own continuation is nowhere
// in the query — the ordinary multi-topic case, which must still fuse.
const CORPUS = [
  ["greet", "reply-greet"],
  ["red", "is a color"],
  ["blue", "is a color"],
  ["circle", "is a shape"],
  ["square", "is a shape"],
  ["red circle", "answer alpha"],
  ["red square", "answer beta"],
  ["blue circle", "answer gamma"],
  ["blue square", "answer delta"],
  ["scarlet pentagon", "answer epsilon"],
];

const mk = (seed) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

/** Fusion alone: `primary` stands on `at`, and what it leaves is owed. */
async function fused(m, q, primary, at) {
  m.beginResponse();
  const state = {
    product: enc(primary),
    accounted: [at],
    remainder: [],
    cost: 0,
  };
  const out = dec(
    (await fuse(m, q, state, {
      held: new Held(m, q),
      proposed: async () => [],
    }, [at])).product,
  );
  m.endResponse();
  return out;
}

test("fusion: a stretch whose continuation is already answered in the query is excluded", async () => {
  const m = mk(1);
  await m.ingest(CORPUS);
  // The ask and its answer both stand in the question, exactly like a
  // conversation's own turn + reply, and are owed: only the reading of what the
  // question goes on to say can refuse `reply-greet`.  Around the other side of
  // primary, a genuine further topic with no embedded answer.
  const text = "greet reply-greet then OTHER scarlet then pentagon";
  const at = text.indexOf("then OTHER");
  const out = await fused(m, enc(text), "PRIMARYANCHORTEXT", [at, at + 10]);
  assert.ok(
    !out.includes("reply-greet"),
    `an ask already answered in the query must not fuse in, got "${out}"`,
  );
  assert.ok(
    out.includes("answer epsilon"),
    `a genuine further topic with no embedded answer must still fuse in, got "${out}"`,
  );
  await m.store.close();
});

test("fusion: what stands before an ask is no answer to it", async () => {
  // The control: the same bytes the other way round.  The question says
  // `reply-greet` and THEN asks, so nothing it goes on to say answers it.
  const m = mk(1);
  await m.ingest([...CORPUS, ["hello there", "reply-greet"]]);
  const text = "reply-greet then OTHER hello there";
  const at = text.indexOf("then OTHER");
  const out = await fused(m, enc(text), "PRIMARYANCHORTEXT", [at, at + 10]);
  assert.ok(out.includes("reply-greet"), `the ask is answered, got "${out}"`);
  await m.store.close();
});

test("a close shared with an unrelated question is no further topic", async () => {
  // Measured on the 2Wiki fixture with inference questions: the region `)?`
  // closing `… film Kathputli (1971 Film)?` voted, rarely and so heavily, for a
  // stored `Who is the uncle of Auberon Herbert (Landowner)?`, and the fusion
  // appended that question's answer.
  const m = mk(1);
  const uncle = "The sibling of Aubrey Herbert is George Herbert.";
  await m.ingest([
    ["Kathputli", "The director of Kathputli is Brij."],
    ["Who is the uncle of Auberon Herbert (Landowner)?", uncle],
  ]);
  const out = dec(
    (await m.respond(
      enc("Who is the director of film Kathputli (1971 Film)?"),
    )).bytes,
  );
  assert.ok(out.includes("Brij"), `the question is answered, got "${out}"`);
  assert.ok(!out.includes(uncle), `the close voiced the uncle, got "${out}"`);
  await m.store.close();
});
