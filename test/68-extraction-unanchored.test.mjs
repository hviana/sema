// 68-extraction-unanchored.test.mjs — an extraction that located NO frame of its
// exemplar in the query is not an extraction, and must not answer.
//
// extractBySkill's own contract says `accounted` carries "the located frames AND
// any read span BOUNDED by located frames on both sides", while an open-ended
// read "remains a guess about where the span stops — it stays unaccounted".
// EMPTY accounted is the degenerate case: no frame was located at all, so
// nothing ties the bytes just read to this question.  isSpanShaped is
// deliberately permissive (a sparse-subsequence check) and will accept an
// exemplar whose relation to the query is coincidental gap-matching; requiring
// at least one located frame is the structural evidence it leaves out.
//
// The other refusals are pinned beside it: a read under one window, an exemplar
// whose answer is cut under one, and an answer that is no part of its context.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { Precomputed } from "../dist/src/mind/pipeline-mechanism.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { extractBySkill } from "../dist/src/mind/mechanisms/extraction.js";
import { contentOf } from "../dist/src/kernel.js";

/** Answers of three bytes: under a window, what they embed in is chance. */
const TRAIN = [
  ["What is dll?", "dll"],
  ["What is api?", "api"],
  ["What is ram?", "ram"],
  ["What is cpu?", "cpu"],
  ["What is gpu?", "gpu"],
  ["What is ssd?", "ssd"],
];

test("1. an answer under one window is bound by its frame, not read as a span", async () => {
  for (const seed of [1, 7, 42]) {
    const m = new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });
    await m.ingest(TRAIN);
    // The binding form (reference.md) proposes it; what such an exemplar would
    // teach extraction is refused (7).
    let bound = false;
    const answer = await m.respondText("What is nvme?", (s) => {
      if (s.mechanism.at(-1) === "bindReferent") bound = true;
    });
    assert.equal(answer, "nvme", `seed ${seed}`);
    assert.ok(bound, "the frame's instances bind it");
    // No frame of the store's is asked, only two words of one.
    assert.equal(await m.respondText("Which colour is the deepest ocean?"), "");
    await m.store.close();
  }
});

test("2. the learnt skill still reads its own trained frame", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);
  assert.match(await m.respondText("What is dll?"), /dll/);
  await m.store.close();
});

test("3. gibberish stays silent — the gate adds refusal, never licence", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);
  for (const q of ["qq8f3kz9 vv2m1x7w?", "xyzzy plugh quux baz?"]) {
    assert.equal(await m.respondText(q), "", `expected silence for ${q}`);
  }
  await m.store.close();
});

// THE SPAN FOUND, NOT THE NEEDLE'S LENGTH.  A relaxed tier finds a query span
// that PLAYS the frame's part — here `é o autor de`, whose company is the
// exemplar frame `escreveu`'s — not the frame's bytes, so the border is that
// span's end, in the whole query's positions.  And what made the span correspond
// travels with it: an equivalence, priced as one (`exact: false`).
test("4. locate returns the span it found and whether its bytes are the needle's", async () => {
  const { locate } = await import("../dist/src/mind/match.js");
  const { recognise } = await import("../dist/src/mind/recognition.js");
  const enc = (s) => new TextEncoder().encode(s);
  const dec = (b) => new TextDecoder().decode(b);
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["Quem escreveu Dom Casmurro?", "Machado de Assis"],
    ["Quem é o autor de Iracema?", "José de Alencar"],
    ["escreveu", "relação de autoria"],
    ["é o autor de", "relação de autoria"],
    ["escreveu", "autoria de uma obra"],
    ["é o autor de", "autoria de uma obra"],
  ]);
  const hay = enc("Hoje: quem é o autor de Dom Casmurro?");
  const sites = recognise(m, hay).sites;
  const found = locate(m, hay, enc("escreveu"), 7, sites);
  assert.ok(found !== null);
  assert.equal(dec(hay.subarray(found.start, found.end)), "é o autor de");
  assert.equal(found.exact, false);
  // Past the span, nothing plays the part: no position is made up.
  assert.equal(locate(m, hay, enc("escreveu"), found.end, sites), null);
  // The exact tier is the needle's own bytes.
  const at = dec(hay).indexOf("Dom ") + 1; // one 2-byte letter before it
  const lit = locate(m, hay, enc("Dom "), 0, sites);
  assert.deepEqual(lit, { start: at, end: at + 4, exact: true });
  await m.store.close();
});

test("5. a skill every learnt form shows is read off any of them", async () => {
  // Every form shares the frame, so none is what the question is about: the
  // skill is theirs all the same, and the question writes its frame in full.
  for (const seed of [1, 7, 42]) {
    const m = new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });
    await m.ingest([
      ["The painter of Night Watch is Rembrandt.", "Rembrandt"],
      ["The painter of Guernica is Picasso.", "Picasso"],
      ["The painter of Sunflowers is Vincent.", "Vincent"],
    ]);
    const weighed = [];
    const r = await m.respond(
      "The painter of The Scream is Edvard Munch.",
      (s) => {
        if (s.mechanism.at(-1) === "decideGrounding") weighed.push(...s.inputs);
      },
    );
    assert.equal(new TextDecoder().decode(r.bytes), "Edvard Munch");
    assert.ok(
      weighed.some((c) =>
        c.role.startsWith("extract") && c.text === "Edvard Munch"
      ),
    );
    await m.store.close();
  }
});

test("6. an extraction accounts for all of the frame it aligned", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["The painter of Guernica is Pablo Picasso.", "Pablo Picasso"],
    ["The painter of Mona Lisa is Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The painter of Sunflowers is Vincent van Gogh.", "Vincent van Gogh"],
  ]);
  // The frame stands on both sides of what no exemplar holds.
  assert.equal(
    await m.respondText("The painter of The Scream is Edvard Munch."),
    "Edvard Munch",
  );
  await m.store.close();
});

test("7. each gate refuses the read it is for, and the next exemplar is tried", async () => {
  const enc = (s) => new TextEncoder().encode(s);
  const dec = (b) => new TextDecoder().decode(b);
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);
  /** What the skill reads of `question` off these exemplars, in this order. */
  const read = async (question, exemplars) => {
    const q = enc(question);
    m.beginResponse(undefined, null);
    try {
      m._edgeGuide = contentOf(q);
      const pre = new Precomputed(m, q, recognise(m, q), m._edgeGuide);
      pre.attention = async () => ({
        ranked: exemplars.map((_, anchor) => ({ anchor })),
      });
      pre.proposed = async () => [];
      pre.spanShapedOf = async (i) =>
        exemplars[i] && {
          contextBytes: enc(exemplars[i][0]),
          answerBytes: enc(exemplars[i][1]),
        };
      const r = await extractBySkill(m, q, pre);
      return r && {
        text: dec(r.bytes),
        explains: r.accounted.map(([s, e]) => dec(q.subarray(s, e))),
      };
    } finally {
      m.endResponse(q.length);
    }
  };
  const ASKED = "The Scream was painted by Edvard Munch.";
  const PAINTED = [
    "The Mona Lisa was painted by Leonardo da Vinci.",
    "Leonardo da Vinci",
  ];
  const bounded = await read(ASKED, [PAINTED]);
  assert.equal(bounded.text, "Edvard Munch");
  assert.ok(bounded.explains.includes("Edvard Munch"));

  for (
    const [gate, exemplar] of [
      // Its two pieces embed in order; the question writes no border of either.
      ["no frame located", ["Blue-gray sky-high", "Blue sky-high"]],
      ["a piece under a window", ["The Mona Lisa was painted by Leo.", "Leo"]],
      ["no exemplar", null],
    ]
  ) {
    assert.equal(await read(ASKED, [exemplar]), null, gate);
    assert.deepEqual(await read(ASKED, [exemplar, PAINTED]), bounded, gate);
  }
  // The read itself is under a window.
  assert.equal(await read("The Scream was painted by Ana.", [PAINTED]), null);

  // Read to the question's end, the span is said and not explained.
  const open = await read(ASKED, [[PAINTED[0].slice(0, -1), PAINTED[1]]]);
  assert.equal(open.text, "Edvard Munch.");
  assert.ok(open.explains.length > 0);
  assert.ok(!open.explains.some((s) => s.includes("Munch")));
  await m.store.close();
});
