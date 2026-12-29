// 49-near-synonym.test.mjs — a question phrased through a near-synonym of a
// trained word (`Name the biggest planet.` against a corpus that says `largest
// planet`) reaches the trained fact when the corpus SHOWS the two stand for one
// another, and only then.
//
// Words are never nodes of their own: deposit interns whole streams and their
// W-1/W windows, and a word mid-sentence falls between the two.  The company of
// a byte span is therefore composed at read time, from the contexts that hold
// it; it proposes, and the corpus's minimal pairs decide (`substitutionGrade`).
// An equivalence so shown is part of how the question is read
// (`licensedReading`), before any form is weighed against it.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  conceptThreshold,
  cosine,
  defaultMechanisms,
  Mind,
  significanceBar,
} from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { licensedReading, spanHalo } from "../dist/src/mind/substitution.js";
import { Held } from "../dist/src/mind/held.js";
import { licence } from "../dist/src/mind/licence.js";
import { perceive, resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b).replace(/\0+$/, "");

// Parallel "X is the biggest/largest Y" constructions across several
// different nouns — real cross-sentence corroboration for the
// biggest~largest collocation pattern, not a single coincidental pairing.
const TRAIN = [
  [
    "What is the largest planet in our solar system?",
    "The largest planet is Jupiter.",
  ],
  ["What is the biggest ocean on Earth?", "The biggest ocean is the Pacific."],
  ["What is the largest country by area?", "The largest country is Russia."],
  [
    "What is the biggest mammal on Earth?",
    "The biggest mammal is the blue whale.",
  ],
  [
    "What is the largest desert in the world?",
    "The largest desert is the Sahara.",
  ],
  ["What is the biggest city in Japan?", "The biggest city is Tokyo."],
  ["What is the largest lake in Africa?", "The largest lake is Lake Victoria."],
  ["What is the biggest island on Earth?", "The biggest island is Greenland."],
];

/** How alike the contexts that hold two spans are. */
const companyOf = (m, a, b) => cosine(spanHalo(m, a), spanHalo(m, b));

test("bare synonym words remain unaddressable without a lexical unit index", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);
  // The capability composes meaning at read time; it deliberately does not
  // mint or index modality-specific word nodes.
  assert.equal(resolve(m, enc("biggest")), null);
  assert.equal(resolve(m, enc("largest")), null);
  await m.store.close();
});

// The corpus says once that the two stand for one another: the same question
// asked with either, and the same answer.  The words it never put side by side
// are other questions, however alike their frames: `Name the coldest planet.`
// and `Name the biggest planet.` are as many bytes from the stored one.
test("a trained fact is reachable through a near-synonym the corpus shows, and not through a word it tells apart", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ...TRAIN,
    ["What is the biggest country by area?", "The largest country is Russia."],
    ["What is the oldest city in Syria?", "The oldest city is Damascus."],
    ["What is the coldest town on Earth?", "The coldest town is Oymyakon."],
  ]);
  const ask = async (q) => dec((await m.respond(q)).bytes);
  assert.match(
    await ask("What is the largest planet in our solar system?"),
    /Jupiter/,
  );
  // Short and restructured, so no whole-question likeness carries it.
  assert.match(await ask("Name the biggest planet."), /Jupiter/);
  assert.match(await ask("Name the biggest desert."), /Sahara/);
  assert.match(await ask("Name the biggest lake."), /Victoria/);
  assert.equal(await ask("Name the coldest planet."), "");
  assert.equal(await ask("Name the oldest lake."), "");
  await m.store.close();
});

test("a casing/punctuation paraphrase reaches the trained fact", async () => {
  // `what is the capital of france` resonates straight to the trained question,
  // whose bytes differ by case and a missing mark.  The vector only proposes
  // it; read under the response's equivalence, its bytes are held.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Spain?", "The capital of Spain is Madrid."],
    ["What is the capital of Italy?", "The capital of Italy is Rome."],
    // Lowercase mid-sentence occurrences attest the case-folded windows
    // the substitution's corroboration gate requires — including the
    // frame-bearing " of france" the expansion absorbs into.
    ["He wrote of france and of spain.", "Then he flew home to italy."],
    ["She spoke of france in her diary.", "Her diary told of france."],
  ]);
  const r = await m.respond("what is the capital of france");
  assert.ok(
    dec(r.bytes).includes("Paris"),
    `expected the trained fact through its near-identical wording, got ${
      JSON.stringify(dec(r.bytes))
    }`,
  );
  await m.store.close();
});

test(
  "a proper-noun substitution must not voice a wrong fact when the true " +
    "answer leads nowhere",
  async () => {
    // `of Fra[nce]` is not `of Spain si[nce]`: two sentences that share a few
    // letters are no word swap, and Spain's fact is not France's.
    const m = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await m.ingest([
      ["What is the capital of France?", "The capital of France is Paris."],
      [
        "Madrid has been the capital of Spain since 1561.",
        "It was established as such by Philip III.",
      ],
    ]);
    const r = await m.respond("The capital of France is");
    assert.ok(
      !dec(r.bytes).includes("Spain"),
      `expected no wrong-entity substitution, got ${
        JSON.stringify(dec(r.bytes))
      }`,
    );
  },
);

test("VSA company grounds a differently-spelled synonym without a lexical unit index", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["A physician treats illness.", "A healer treats illness."],
    ["A doctor treats illness.", "A healer treats illness."],
    ["The physician named Alice works today.", "Alice is on duty."],
    ["Which physician is on duty?", "Alice is on duty."],
  ]);

  const doctor = enc(" doctor");
  const physician = enc(" physician");
  const geometric = cosine(
    perceive(m, doctor).v,
    perceive(m, physician).v,
  );
  const distributional = companyOf(m, doctor, physician);
  assert.ok(
    geometric < conceptThreshold(m.store.D),
    "the fixture must not pass through lexical/geometric similarity",
  );
  assert.ok(
    distributional >= significanceBar(m.store.D),
    "shared episode company must provide significant VSA synonym evidence",
  );

  // …and it answers end to end: the corpus shows a doctor for a physician
  // (both lead to the healer), and shows nothing of a nurse or a baker.
  await m.ingest([["Which nurse is on duty?", "Bob is on duty."]]);
  const ask = async (q) => dec((await m.respond(q)).bytes);
  assert.equal(await ask("Which doctor is on duty?"), "Alice is on duty.");
  assert.equal(await ask("Which nurse is on duty?"), "Bob is on duty.");
  assert.equal(await ask("Which baker is on duty?"), "");
  await m.store.close();
});

// A SPAN'S USE IS THE CONTEXTS THAT HOLD IT.  The climb from a window proposes
// holders — its containment rows are the chunks it OVERLAPS, so a context
// reached that way may not hold it — and the context's bytes decide.  Read
// without that decision, `biggest` and `largest` (no context holds both)
// bundled the SAME company: every superlative question reached through the
// shared chunks, a synonym strength of exactly 1 — vicinity counted as use,
// and the substitution licence vacuous.  A context holding only a WINDOW of the
// span is vicinity too (`gest`, `ied ` of `married` in every `died`): read by
// the contexts holding each span, the two share no company here (−0.02); the
// equivalence is the corpus's to show (the next test).
test("a span's distributional use reads only the contexts that hold it", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(TRAIN);
  const s = companyOf(m, enc("biggest"), enc("largest"));
  assert.ok(s < 0.99, `not the same company (got ${s})`);
  await m.store.close();
});

// A CO-HYPONYM IS NO SUBSTITUTE.  `ocean` keeps `planet`'s kind of company —
// each leads to a `The … is …` fact — and that is categorial, not
// equivalence: the ocean question is another question, not a paraphrase of
// the planet one.  The company is read where the spans part, not over the bytes
// they share (`est ocean ` against `est planet `), the swap is decided by the
// corpus's minimal pairs, one law for every reader — while `biggest` for
// `largest`, once shown, reaches its fact.
test("a co-hyponym is no substitute; a shown equivalence is", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ...TRAIN,
    ["What is the biggest country by area?", "The largest country is Russia."],
    ["What is the oldest city in Syria?", "The oldest city is Damascus."],
  ]);
  const ocean = dec(
    (await m.respond("What is the largest ocean in our solar system?")).bytes,
  );
  assert.ok(!ocean.includes("Jupiter"), `got ${JSON.stringify(ocean)}`);
  const biggest = dec(
    (await m.respond("What is the biggest planet in our solar system?")).bytes,
  );
  assert.ok(biggest.includes("Jupiter"), `got ${JSON.stringify(biggest)}`);
  await m.store.close();
});

// IDENTITY TOLERATES ONE WINDOW WHERE THE CORPUS NEVER TOLD THE POSITION
// APART.  `sea-level` for `sea level` is the same question spelled otherwise;
// `melting` for `boiling` is another question, though the parts are a window
// each — because the corpus holds `What is the freezing point …` beside `…
// boiling point …`: that position decides what the form says.  Read by
// tolerance alone, the melting point is answered with the boiling point's
// degrees.
test("one window of difference is identity only where the corpus never told the position apart", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ["Who wrote Romeo and Juliet?", "William Shakespeare"],
    ["What is the boiling point of water at sea level?", "100 degrees Celsius"],
    ["What is the freezing point of water at sea level?", "0 degrees Celsius"],
  ]);
  const ask = async (q) => dec((await m.respond(q)).bytes);
  assert.equal(
    await ask("What is the boiling point of water at sea-level?"),
    "100 degrees Celsius",
  );
  assert.ok(
    !(await ask("What is the melting point of water at sea level?")).includes(
      "100 degrees",
    ),
    "melting is not boiling where the corpus tells the position apart",
  );
  await m.store.close();
});

test("a question read in other words keeps its places, both ways", async () => {
  // `most sizable` is as long again as `largest`: past it, no place of the one
  // is the same place of the other.
  const question = "Name the most sizable planet of them all.";
  const stored = "What is the largest planet in our solar system?";
  let seen = 0;
  const reader = () => ({
    name: "reader",
    provenance: "reader",
    floor: async () => 0,
    run: async (ctx) => {
      const as = licensedReading(ctx, enc(stored));
      if (as === null) return [];
      seen++;
      const said = dec(as.bytes);
      assert.equal(said, question.replace("most sizable", "largest"));
      for (const word of ["Name", "planet", "them all."]) {
        const [there, here] = [said, question].map((s) => {
          const at = s.indexOf(word);
          return [at, at + word.length];
        });
        assert.deepEqual(as.back(there), here, word);
        assert.deepEqual(as.onto(here), there, word);
      }
      return [];
    },
  });
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    mechanisms: [reader],
  });
  await m.ingest([
    ...TRAIN.map((pair) =>
      pair.map((s) => s.replace("biggest", "most sizable"))
    ),
    [
      "What is the most sizable country by area?",
      "The largest country is Russia.",
    ],
  ]);
  await m.respond(question);
  assert.ok(seen > 0, "the corpus shows the two stand for one another");
  await m.store.close();
});

test("a stretch read in other words is still of the question it is cut from", async () => {
  // What the whole question denies or asks of a form is read of its stretches
  // (licence.md), in whatever words they are read.
  const stretch = enc("Name the biggest planet");
  let told = null, within;
  const reader = () => ({
    name: "reader",
    provenance: "reader",
    floor: async () => 0,
    run: async (ctx) => {
      const id = resolve(ctx, enc(TRAIN[0][0]));
      within = new Held(
        ctx,
        enc("Name the biggest planet and the oldest city"),
      );
      within.proposed = [id];
      const held = new Held(ctx, stretch, null, within);
      told = licence(ctx, stretch, { held, within }, id, [id]);
      assert.ok(told !== null && told.held !== held, "read in other words");
      return [];
    },
  });
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    mechanisms: [reader],
  });
  await m.ingest([
    ...TRAIN,
    ["What is the biggest country by area?", "The largest country is Russia."],
  ]);
  await m.respond(stretch);
  assert.ok(told.held.within === within, "it is still cut from it");
  await m.store.close();
});

test("where the question writes a form is a place of the question, however it is read", async () => {
  // The question says the form twice: once in other words, once with a part left
  // out, and it is there that the form is placed (`heldPoints`).  Past the other
  // words, a place of the question is not the same place of the reading.
  const form = "What is the one largest planet?";
  const written = "What is the planet?";
  const reworded = form.replace("largest", "most sizable");
  const seen = [];
  const reader = () => ({
    name: "reader",
    provenance: "reader",
    floor: async () => 0,
    run: async (ctx, query, pre) => {
      await pre.attention();
      const id = resolve(ctx, enc(form));
      const as = licensedReading(ctx, enc(form));
      const told = await pre.licence(id);
      if (as === null || told === null) return [];
      const [span] = told.accounted;
      seen.push([
        dec(query),
        dec(query.subarray(...span)),
        dec(as.bytes.subarray(...told.onto(span))),
      ]);
      return [];
    },
  });
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    mechanisms: [...defaultMechanisms, reader],
  });
  await m.ingest([
    [form, "Jupiter is the largest planet."],
    ...["country", "city", "lake", "river", "desert", "island"].flatMap((
      x,
      i,
    ) =>
      ["largest", "most sizable"].map((
        size,
      ) => [`What is the one ${size} ${x}?`, `It is number ${i}.`])
    ),
  ]);
  const questions = [`${reworded} ${written}`, `${written} ${reworded}`];
  for (const question of questions) await m.respond(enc(question));
  // What of a question is asked again on its own is another question.
  assert.deepEqual(
    seen.filter(([asked]) => questions.includes(asked)),
    questions.map((q) => [q, written, written]),
  );
  await m.store.close();
});
