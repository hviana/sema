// 36-already-answered-fusion.test.mjs — a point of attention whose own
// learnt continuation is ALREADY present later in the query must not be
// fused in again.
//
// This is Category A of a two-part defect found while investigating a
// multi-turn dialogue's garbled fusion ("Thank you very much!" fused with
// unrelated points of attention).  One of those points (root "Hello",
// anchor of the greeting) traced back to substantial, genuine regions —
// not noise — and its learnt continuation ("Hello! How can I assist you
// today?") was found to be VERBATIM present earlier in the query, because
// it was Sema's own prior reply, appended by addTurn the same way any turn
// is appended.  Re-surfacing it is redundant: the query has already spoken
// its own answer.
//
// Deliberately turn-agnostic and Mind-bookkeeping-free: Mind's multi-turn
// API is strictly a computational optimization (incremental fold reuse) —
// it must never be the thing inference depends on for correctness.  This
// check uses only what already exists for ANY accumulated byte stream,
// single-shot or multi-turn: `follow()` (the same content-addressed
// continuation walk's own echo guard already uses,
// `ctx.store.prevCount(qId) > 0`, just applied per-candidate-root instead
// of to the whole query) and plain byte containment.  A query that embeds
// its own prior exchange — via real respondTurn(), or a caller manually
// pasting a transcript into one respond() call — is caught identically.
//
// (Category B — coincidental echo of a short, generic CURRENT-turn phrase
// against unrelated corpus content, unrelated to staleness — is a SEPARATE
// matter: test/37.2.)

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
