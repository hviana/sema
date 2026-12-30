// 30-conflict-resolution.test.mjs — distributional-evidence disambiguation
// for conflicting continuations (chooseNext).
//
// When a context node has MULTIPLE learnt continuations (e.g. the same question
// was answered differently across training samples), chooseNext resolves the
// conflict by comparing each candidate's distributional evidence: the number of
// distinct contexts told it (toldCount).  This is the structural
// manifestation of the candidate's halo — each of them is a
// context whose signature was poured into the candidate's halo via pourHalo
// during ingestPair.
//
// A candidate predicted by more distinct contexts carries stronger support and
// wins regardless of insertion order.  When evidence is equal, first-inserted
// wins (backward compatible — insertion order is the correct default for equal
// support).  The gist-cosine comparison is NOT consulted here because for short
// answer candidates it is dominated by accidental byte-pattern correlations.
//
// These assertions pin the behaviour so it cannot silently regress:
//   • a single continuation still works (the common case — no overhead);
//   • equal evidence keeps first-inserted (backward compatible);
//   • MORE distributional evidence overrides insertion order;
//   • what a form inherits never displaces what it was told, nor is it a witness;
//   • the tiebreak is deterministic and seed-stable.

import { test } from "node:test";
import assert from "node:assert/strict";
import { rng } from "../dist/src/vec.js";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

// ── §1  Single continuation (the common case — must not regress) ─────────────

test("single continuation: unchanged", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([["fire", "hot"]]);
  assert.equal(await m.respondText("fire"), "hot");
});

test("single continuation with query wrapper", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([["ice", "cold"]]);
  assert.equal(await m.respondText("the nature of ice is known"), "cold");
});

// ── §2  Equal evidence — first-inserted wins (backward compatible) ──────────

test("equal evidence: first-inserted wins", async () => {
  const m = new Mind({ seed: 7 });
  // Both continuations have exactly ONE prev context each — equal support.
  await m.ingest([["x", "first"]]);
  await m.ingest([["x", "second"]]);
  assert.equal(await m.respondText("x"), "first");
});

test("equal evidence, reversed insertion order", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([["x", "second"]]);
  await m.ingest([["x", "first"]]);
  assert.equal(await m.respondText("x"), "second");
});

// ── §3  More distributional evidence overrides insertion order ───────────────

test("more corroborated answer wins despite being trained second", async () => {
  const m = new Mind({ seed: 7 });
  // Wrong answer, trained first — 1 context.
  await m.ingest([["a capital do Brasil é", "Rio de Janeiro"]]);
  // Correct answer, trained second — but 4 DISTINCT corroborating contexts.
  await m.ingest([["a capital do Brasil é", "Brasília"]]);
  await m.ingest([["qual a capital do Brasil?", "Brasília"]]);
  await m.ingest([["a capital brasileira é", "Brasília"]]);
  await m.ingest([["Brasil tem como capital", "Brasília"]]);

  assert.equal(await m.respondText("a capital do Brasil é"), "Brasília");
});

test("more corroborated answer wins with query wrapper", async () => {
  const m = new Mind({ seed: 7 });
  // The query must literally contain a trained context form so recognition
  // can find it — Sema's recognition is content-addressed, not semantic.
  await m.ingest([["speed of light is", "300 000 km/s"]]);
  await m.ingest([["speed of light is", "299 792 458 m/s"]]);
  await m.ingest([["light travels at", "299 792 458 m/s"]]);
  await m.ingest([["c equals", "299 792 458 m/s"]]);

  // "speed of light is" is a literal substring of this query.
  const r = await m.respondText("the speed of light is?");
  assert.ok(
    r.includes("299 792 458 m/s"),
    `expected answer to contain '299 792 458 m/s', got '${r}'`,
  );
});

test("corroboration from diverse formulations beats single-source wrong answer", async () => {
  const m = new Mind({ seed: 7 });
  // One source claims a wrong chemical symbol.
  await m.ingest([["water is", "Wo"]]);
  // Multiple diverse sources give the correct one.
  await m.ingest([["water is", "H2O"]]);
  await m.ingest([["the chemical formula for water is", "H2O"]]);
  await m.ingest([["water's molecular composition is", "H2O"]]);

  assert.equal(await m.respondText("water is"), "H2O");
});

// ── §4  Three-way conflict — most corroborated wins ─────────────────────────

test("three conflicting continuations: most evidenced wins", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([["answer is", "alpha"]]); // 1 context
  await m.ingest([["answer is", "beta"]]); // 1 context
  await m.ingest([["answer is", "gamma"]]); // 1 context
  await m.ingest([["the answer is", "beta"]]); // +1 for beta
  await m.ingest([["correct answer is", "beta"]]); // +1 for beta
  await m.ingest([["desired answer is", "beta"]]); // +1 for beta

  // Beta: 4 prev contexts. Alpha: 1. Gamma: 1. Beta wins.
  assert.equal(await m.respondText("answer is"), "beta");
});

// ── §5  Single shared context, diverging answers ────────────────────────────

test("shared prefix with diverging continuations resolved by evidence", async () => {
  const m = new Mind({ seed: 7 });

  // "Paris is the capital of" has two continuations.  The wrong one (Germany)
  // slips in first with a single source.  The correct one (France) is
  // corroborated by multiple formulations that ALL predict "France".
  await m.ingest([["Paris is the capital of", "Germany"]]); // wrong, 1 source
  await m.ingest([["Paris is the capital of", "France"]]); // correct
  await m.ingest([["the capital of this country is", "France"]]); // corroboration
  await m.ingest([["which country has Paris? It is", "France"]]); // corroboration

  assert.equal(await m.respondText("Paris is the capital of"), "France");
});

// ── §6  Seed stability ──────────────────────────────────────────────────────

test("same result with different seeds", async () => {
  for (const seed of [7, 42, 123]) {
    const m = new Mind({ seed });
    await m.ingest([["color is", "red"]]);
    await m.ingest([["color is", "blue"]]);
    await m.ingest([["favorite color is", "blue"]]);
    await m.ingest([["preferred color is", "blue"]]);

    assert.equal(await m.respondText("color is"), "blue");
  }
});

// ── §7  Multi-hop chain with a conflicting intermediate node ────────────────

test("a conflict at the middle of a chain is resolved by corroboration", async () => {
  const m = new Mind({ seed: 7 });

  // Wrong chain: A → wrong_intermediate
  await m.ingest([["start", "wrong middle"]]);
  // Correct chain: A → correct_intermediate → final_answer
  await m.ingest([["start", "correct middle"]]);
  await m.ingest([["correct middle", "final answer"]]);
  // Additional corroboration for the correct intermediate
  await m.ingest([["begin here", "correct middle"]]);
  await m.ingest([["the starting point is", "correct middle"]]);

  // The more corroborated middle answers, and leads on when it is asked itself.
  assert.equal(await m.respondText("start"), "correct middle");
  assert.equal(await m.respondText("correct middle"), "final answer");
});

// ── §9  What a form was told, and what it inherits ─────────────────────────

const orders = (facts) =>
  facts.length < 2 ? [facts] : facts.flatMap((fact, i) =>
    orders(facts.toSpliced(i, 1)).map((rest) => [fact, ...rest])
  );
const drawing = (seed) => {
  const next = rng(seed);
  return (n) => Uint8Array.from({ length: n }, () => Math.floor(next() * 256));
};
const join = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));

test("what a form was told stands before what it inherits, whatever the order", async () => {
  // A deposit hands its continuation down to the forms it ends with.  However
  // many contexts lead to that continuation, none of them was told of the form:
  // popularity chooses among what the form itself was told, and nothing else.
  // What it was told is a matter of the deposits, never of the order they came
  // in or of how often.  Drawn bytes, so nothing else tells the two apart; the
  // crowd grows far past any bounded read of who leads to an answer.
  for (const crowd of [30, 1000]) {
    const draw = drawing(crowd), popular = draw(9);
    const m = new Mind({ seed: 7 });
    await m.ingest(Array.from({ length: crowd }, () => [draw(18), popular]));
    const histories = [];
    // The lengths: too short to inherit, or from too short a context, too.
    for (const [part, whole] of [[12, 22], [3, 12], [4, 7]]) {
      for (const told of [false, true]) {
        const deposits = told ? ["own", "longer", "popular"] : ["own", "longer"];
        for (const order of orders(deposits)) {
          for (const times of [1, 2]) {
            const form = draw(part), own = draw(9);
            const facts = {
              own: [form, own],
              popular: [form, popular],
              longer: [join(draw(whole - part), form), popular],
            };
            for (let t = 0; t < times; t++) {
              await m.ingest(order.map((name) => facts[name]));
            }
            histories.push([form, told ? popular : own, `${order} x${times}`]);
          }
        }
      }
    }
    for (const [form, expected, history] of histories) {
      const { bytes } = await m.respond(form);
      assert.deepEqual([...bytes], [...expected], `${form.length}: ${history}`);
    }
    await m.store.close();
  }
});

test("one deposit is one witness, however many forms inherit what it told", async () => {
  // Two contexts were told each answer, so the first taught stands.  Whether the
  // ends of one of those contexts were forms already is no evidence of its
  // answer: they were told something else.
  for (const seed of [1, 2, 3]) {
    const draw = drawing(seed);
    const form = draw(12), first = draw(9), second = draw(9), other = draw(9);
    const ends = [draw(8)];
    for (let i = 0; i < 3; i++) ends.push(join(draw(5), ends[i]));
    const m = new Mind({ seed: 7 });
    await m.ingest([
      ...ends.map((end) => [end, other]),
      [form, first],
      [draw(12), first],
      [form, second],
      [join(draw(5), ends[3]), second],
    ]);
    const { bytes } = await m.respond(form);
    assert.deepEqual([...bytes], [...first]);
    await m.store.close();
  }
});
