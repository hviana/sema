// 86-cast-voices-committed.test.mjs — what CAST may speak of: a structure the
// climb settled on, or one the question names.
//
// A weave needs a committed point, and holds uncommitted ones beside it: that is
// what an analogy is.  Voicing one is another matter.  `France capital`, of which
// `What is the capital of the country of Eiffel Tower?` writes ` capital` alone,
// is asked nothing, and what the chain from the committed root reaches answers.
// The other half are tests 2 and 3: a structure the asker quotes is asked about,
// and an analogy transfers from a structure the climb settled on.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const CHAIN = [
  ["Eiffel Tower country", "The country of Eiffel Tower is France."],
  ["France capital", "The capital of France is Paris."],
  ["France", "The capital of France is Paris."],
];
const TWO_HOP = "What is the capital of the country of Eiffel Tower?";
// One filler opens with the question's `What is the`, and leads elsewhere by
// nothing else the question writes.
const filler = (i) => [
  i === 0 ? "What is the weather for today" : `Status of request ${i}?`,
  `I have token number ${i} waiting.`,
];

/** Run one query; collect the committed anchors and the structures CAST voiced. */
async function voicedVsCommitted(query, train) {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest(train);
  const committed = new Set();
  const voiced = [], weighed = [];
  const answer = await mind.respondText(query, (s) => {
    const name = s.mechanism[s.mechanism.length - 1];
    if (name === "decideGrounding") {
      weighed.push(
        ...(s.inputs ?? []).filter((i) => i.role.startsWith("cast")),
      );
    }
    if (name === "climbConsensus") {
      for (const o of s.outputs ?? []) {
        if (o.role === "anchor" && o.node !== undefined) committed.add(o.node);
      }
    }
    // What each schema transfers THROUGH: substitution voices the displaced
    // structure's tail plus its own continuation; redirection voices the named
    // substitute's own fact.
    if (name === "projectCounterfactual") {
      for (const i of s.inputs ?? []) {
        if (
          (i.role === "displaced-structure" || i.role === "substitute") &&
          i.node !== undefined
        ) voiced.push({ node: i.node, text: String(i.text ?? "") });
      }
    }
  });
  await store.close();
  return { committed, voiced, weighed, answer };
}

test("a structure the climb did not commit to answers nothing", async () => {
  const { committed, voiced, weighed, answer } = await voicedVsCommitted(
    TWO_HOP,
    [...CHAIN, ...Array.from({ length: 50 }, (_, i) => filler(i))],
  );
  assert.ok(
    committed.size > 0,
    "fixture no longer reaches the consensus climb",
  );
  assert.deepEqual(voiced.filter((v) => !committed.has(v.node)), []);
  assert.deepEqual(weighed.map((i) => i.text), []);
  assert.equal(answer, "The capital of France is Paris.");
});

test("a substitute the query NAMES may still be voiced", async () => {
  // OVER-CORRECTION GUARD, and the reason `voiceable` is a disjunction.
  // "what if the capital of France were Lyon?" names Lyon outright; the climb
  // need not have committed it for the asker to have asked about it. Gating on
  // commitment alone refuses this — it is test/29 B3, reproduced here so the
  // dependency is visible from the file that introduces the gate.
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest([
    ["what is the capital of France?", "Paris is the capital of France"],
    ["what is the capital of Italy?", "Rome is the capital of Italy"],
    ["Lyon is a city in France", "Lyon is known for its cuisine"],
  ]);
  const got = await mind.respondText(
    "what if the capital of France were Lyon?",
  );
  await store.close();
  assert.ok(
    /Lyon/i.test(got) && !/Paris/i.test(got),
    `the named substitute was refused — expected Lyon, not Paris: ${
      JSON.stringify(got)
    }`,
  );
});

test("a stored question quoted by its opening is not the substitute", async () => {
  // What the asker quotes is the opening of ANOTHER question about the same
  // thing: its answer goes on about nothing quoted, and is not what is asked.
  const mind = new Mind({ seed: 7 });
  await mind.ingest([
    ["Quem escreveu Zolipa?", "Marce Doy"],
    ["Quem escreveu Trevafo?", "Luki Pasto"],
    ["Quem escreveu Hanigo?", "Bexo Rul"],
    ["Xefoの人口は？", "Cetelfozo Hasiyire"],
    ["Nukeの人口は？", "Toce Kemo"],
    ["Drazowaの人口は？", "Strike Zogonke"],
    ["Wo liegt Vubano?", "Sige Lamu"],
    ["Wo liegt Pelustri?", "Kadi Tomu"],
  ]);
  for (const asked of ["Quem escreveu Xefo?", "Wo liegt Drazowa?"]) {
    assert.equal(await mind.respondText(asked), "", asked);
  }
  assert.equal(await mind.respondText("Xefoの人口は？"), "Cetelfozo Hasiyire");
  await mind.store.close();
});

test("an analogy still transfers from a structure the query never names", async () => {
  // THE CAPABILITY THE GATE MUST NOT COST. "steel is frigid" names neither the
  // water context nor its property; transferring from it is exactly what CAST
  // exists to do, and it is licensed here because the climb COMMITTED that
  // structure (test/29 D1 is the same assertion from the other direction).
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest([
    ["ice is cold so ice is brittle", "brittle"],
    ["steel is hard so steel is strong", "strong"],
    ["water is frigid so water is freezing", "freezing"],
  ]);
  const r = await mind.respond("steel is frigid");
  const got = new TextDecoder().decode(r.bytes ?? new Uint8Array());
  await store.close();
  assert.equal(
    r.provenance,
    "cast",
    `CAST must still fire — got ${r.provenance}`,
  );
  assert.ok(
    /freezing/i.test(got),
    `property transfer lost — expected "freezing", got ${JSON.stringify(got)}`,
  );
});

test("a question that writes two structures out displaces neither", async () => {
  // The second replaces nothing of the first: each is asked, and each answered.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Japan?", "The capital of Japan is Tokyo."],
    ["What is 2+2?", "4"],
  ]);
  assert.equal(
    await m.respondText("What is the capital of France? What is 2+2?"),
    "The capital of France is Paris. 4",
  );
  await m.store.close();
});

test("a question of another thing is no analog", async () => {
  // Bread, rice and scones are each asked several ways, never sugar of rice.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["How long does bread take to bake?", "Bread takes 40 minutes."],
    ["How long does rice take to cook?", "Rice takes 15 minutes."],
    ["How much salt goes in bread?", "Bread needs 10 grams per loaf."],
    ["How much water goes in rice?", "Rice needs two cups per cup."],
    ["How much sugar goes in scones?", "Scones need equal weights."],
    ["How long do scones take to rise?", "Scones rise overnight."],
  ]);
  for (
    const q of [
      "How much water goes in scones?",
      "How much sugar goes in rice?",
    ]
  ) {
    assert.equal(await m.respondText(q), "", q);
  }
  await m.store.close();
});
