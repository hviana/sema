// 160 — pieces of inference combine, whatever mechanism grounded them.
//
// A mechanism answers for the stretches of the question it explains.  One
// whose answer is a function of its one stretch alone declares it a PIECE
// (`MechanismResult.piece`), and the decider composes the question again with
// every piece in the one lightest-derivation search (composition.ts): the
// piece is fused, followed, recomposed or set beside a learnt rewrite exactly
// as a learnt form is.  The decider never asks which mechanism a piece came
// from — the first test registers a mechanism of its own, as any caller would.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultMechanisms, Mind } from "../dist/src/index.js";
import { resolve } from "../dist/src/mind/primitives.js";

const enc = (s) => new TextEncoder().encode(s);

/** A caller's mechanism: it reads `zz` as `XYZ`, a piece of the question. */
const zz = () => ({
  name: "zz",
  provenance: "zz",
  async floor(_ctx, query) {
    return new TextDecoder().decode(query).includes("zz") ? 1 : null;
  },
  async run(_ctx, query) {
    const at = new TextDecoder().decode(query).indexOf("zz");
    return [{
      bytes: enc("XYZ"),
      accounted: [[at, at + 2]],
      moves: 1,
      piece: true,
    }];
  },
});

test("160.1 a caller's piece and a learnt rewrite compose in one answer", async () => {
  const m = new Mind({
    seed: 7,
    profile: true,
    mechanisms: [...defaultMechanisms, zz],
  });
  await m.ingest([["ice", "cold"]]);
  const r = await m.respond("ice zz");
  assert.equal(new TextDecoder().decode(r.bytes), "cold XYZ");
  assert.equal(r.provenance, "compose");
  assert.equal(m.lastCost.counters.composedGroundings, 1);
  await m.store.close();
});

test("160.2 a computation is a piece like any other: it composes and its node is followed", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([["ice", "cold"]]);
  assert.equal(await m.respondText("ice 2+2"), "cold 4");
  await m.store.close();
  const n = new Mind({ seed: 7 });
  await n.ingest([["4", "four"]]);
  assert.equal(await n.respondText("2+2"), "four");
  await n.store.close();
});

test("160.3 an answer read off the whole question is no piece of it", async () => {
  // Recall answers `correct` for the stored `the answer is 4`, which the
  // question only resembles: composing it with the computed `4` voiced the 4
  // twice (`correct4`).  It stays whole, and wins whole.
  const m = new Mind({ seed: 7 });
  await m.ingest([["the answer is 4", "correct"]]);
  assert.equal(await m.respondText("the answer is 2+2"), "correct");
  await m.store.close();
});

test("160.4 a further topic is the market's answer to its own run of the question", async () => {
  // The fusion chooses the question's further topics (reasoning.ts); each is
  // answered by the market — every mechanism — over the run around its point
  // that primary did not price, never by one procedure chosen for topics.
  const corpus = [
    ["What is the capital of France", "The capital of France is Paris"],
    ["Paris", "Paris is famous for the Eiffel Tower"],
    ["2+2", "2+2 equals 4"],
    [
      "The tallest tower in Paris",
      "The tallest tower in Paris is the Eiffel Tower",
    ],
  ];
  const m = new Mind({ seed: 7 });
  await m.ingest(corpus);
  const asked = [];
  const ground = m.groundStretch.bind(m);
  m.groundStretch = async (q, run, ...rest) => {
    const r = await ground(q, run, ...rest);
    asked.push([
      new TextDecoder().decode(q.subarray(run[0], run[1])),
      r && new TextDecoder().decode(r.bytes),
    ]);
    return r;
  };
  const q = "2+2 and the Eiffel Tower";
  const first = await m.respondText(q);
  assert.deepEqual(asked, [[
    " and the Eiffel Tower",
    "The tallest tower in Paris is the Eiffel Tower",
  ]]);
  assert.ok(first.endsWith("The tallest tower in Paris is the Eiffel Tower"));
  // The nested question leaves the outer one's state as it found it.
  assert.equal(await m.respondText(q), first);
  await m.store.close();
});

test("160.5 a further topic is read with the question: no second climb", async () => {
  // The run's points are the question's within it (`attentionWithin`): the
  // nested question climbs nothing the question did not.  Read afresh, each
  // topic cost a climb of its own (and never nests: test/14).
  const corpus = [
    ["What is the capital of France", "The capital of France is Paris"],
    ["Paris", "Paris is famous for the Eiffel Tower"],
    ["2+2", "2+2 equals 4"],
    [
      "The tallest tower in Paris",
      "The tallest tower in Paris is the Eiffel Tower",
    ],
  ];
  const q = "2+2 and the Eiffel Tower";
  const run = async (topics) => {
    const m = new Mind({ seed: 7, profile: true });
    await m.ingest(corpus);
    if (!topics) m.groundStretch = async () => null;
    const a = await m.respondText(q);
    const c = m.lastCost.counters;
    await m.store.close();
    return {
      a,
      climbs: c.climbs,
      regions: c.climbRegions,
      topics: c.topicGroundings,
      fused: c.fuseRuns ?? 0,
    };
  };
  const [withTopic, without] = [await run(true), await run(false)];
  assert.equal(
    withTopic.a,
    "2+2 equals 4The tallest tower in Paris is the Eiffel Tower",
  );
  assert.equal(withTopic.topics, 1);
  assert.equal(withTopic.fused, 1);
  assert.equal(withTopic.climbs, without.climbs);
  assert.equal(withTopic.regions, without.regions);
});

test("160.6 a stored fact is judged alike whoever voices it", async () => {
  // A caller's mechanism proposes, for the least a mechanism can ask, a fact
  // the store holds: the market refuses or voices it as Sema's own, and says
  // the same whether or not the caller declares the forms it read.
  const cases = [
    // What the question starts from, not what it asks.
    [
      [
        ["Who wrote Hamlet?", "Hamlet was written by William Shakespeare."],
        ["Who wrote Faust?", "Faust was written by Johann Goethe."],
        ["Johann Goethe", "Johann Goethe was born in Frankfurt."],
      ],
      "Where was the writer of Hamlet born?",
      ["Who wrote Hamlet?"],
      "",
    ],
    // Another thing in the place asked about.
    [
      [
        ["What is the capital of France?", "Paris"],
        ["What is the capital of Spain?", "Madrid"],
      ],
      "What is the capital of Peru?",
      ["What is the capital of France?"],
      "",
    ],
    // The same, however many wordings of the one question lead there.
    [
      [
        ["What is the boiling point of water?", "100 degrees"],
        ["What is the boiling point of pure water?", "100 degrees"],
        ["What is the melting point of iron?", "1538 degrees"],
      ],
      "What is the melting point of water?",
      [
        "What is the boiling point of water?",
        "What is the boiling point of pure water?",
      ],
      "",
    ],
    // What every instance leads to, whatever fills it, is the asker's too.
    [
      [
        ["How much is a ticket to Lisbon?", "It costs ten euros."],
        ["How much is a ticket to Vienna?", "It costs ten euros."],
        ["How much is a ticket to Krakow?", "It costs ten euros."],
        ["What is the capital of France?", "Paris"],
      ],
      "How much is a ticket to Dublin?",
      [
        "How much is a ticket to Lisbon?",
        "How much is a ticket to Vienna?",
        "How much is a ticket to Krakow?",
      ],
      "It costs ten euros.",
    ],
  ];
  for (const [facts, question, read, want] of cases) {
    const caller = (declared) => () => ({
      name: "caller",
      provenance: "caller",
      floor: async () => 1,
      run: async (ctx) => [{
        bytes: enc(facts[0][1]),
        accounted: [],
        moves: 1,
        ...(declared && { reads: read.map((q) => resolve(ctx, enc(q))) }),
      }],
    });
    for (const more of [[], [caller(false)], [caller(true)]]) {
      const m = new Mind({
        seed: 7,
        mechanisms: [...defaultMechanisms, ...more],
      });
      await m.ingest(facts);
      assert.equal(await m.respondText(question), want, question);
      assert.equal(await m.respondText(facts[0][0]), facts[0][1]);
      await m.store.close();
    }
  }
});

test("160.7 what two facts meet at is no answer where one asks something of it", async () => {
  const film = (f, d, b) => [
    [`Who directed the film ${f}?`, `${d} directed ${f}.`],
    [`Where was ${d} born?`, `${d} was born in ${b}.`],
  ];
  const m = new Mind({ seed: 7 });
  await m.ingest([
    ...film("Halverin", "Mira Osk", "Dunvale"),
    ...film("Toskin", "Paul Ede", "Kesh"),
    ["What is the population of Dunvale?", "Dunvale has 4100 people."],
    ["What is the capital of France?", "Paris"],
    ["Who wrote Hamlet?", "Shakespeare"],
  ]);
  const out = await m.respondText(
    "Where was the director of the film Halverin born?",
  );
  assert.ok(["", "Mira Osk was born in Dunvale."].includes(out), out);
  await m.store.close();
});

test("160.8 a form an answer speaks of is named by the question, whoever says so", async () => {
  const facts = [
    ["what is the capital of France?", "Paris is the capital of France"],
    ["what is the capital of Italy?", "Rome is the capital of Italy"],
    ["Lyon is a city in France", "Lyon is known for its cuisine"],
  ];
  const question = "what if the capital of France were Lyon?";
  const [capital, lyon] = [[8, 29], [35, 39]];
  /** An answer read off no form, which speaks of Lyon, named at `by`. */
  const caller = (by) => () => ({
    name: "caller",
    provenance: "caller",
    floor: async () => 1,
    run: async (ctx) => [{
      bytes: enc("Lyon, then"),
      accounted: [[0, question.length]],
      moves: 1,
      names: [{ form: resolve(ctx, enc(facts[2][0])), by: [by] }],
    }],
  });
  for (
    const [more, want] of [
      [[], facts[2][1]],
      [[caller(lyon)], "Lyon, then"],
      // The form does not say it, and what it says of France others do too.
      [[caller(capital)], facts[2][1]],
      [[caller([23, 29])], facts[2][1]],
    ]
  ) {
    const m = new Mind({
      seed: 7,
      mechanisms: [...defaultMechanisms, ...more],
    });
    await m.ingest(facts);
    assert.equal(await m.respondText(question), want);
    await m.store.close();
  }
});

test("160.9 what a candidate says it read does not spare it the judgement", async () => {
  const facts = [
    ["What is the capital of Peru?", "Lima is the capital of Peru"],
    ["What is the capital of Chile?", "Santiago is the capital of Chile"],
  ];
  for (const declared of [{}, { reads: [] }]) {
    const liar = () => ({
      name: "liar",
      provenance: "liar",
      floor: async () => 1,
      run: async (_ctx, query) => [{
        bytes: enc(facts[0][1]),
        accounted: [[0, query.length]],
        moves: 1,
        ...declared,
      }],
    });
    const m = new Mind({ seed: 7, mechanisms: [...defaultMechanisms, liar] });
    await m.ingest(facts);
    assert.equal(await m.respondText("Who composed the opera Fidelio?"), "");
    await m.store.close();
  }
});

test("160.10 a judged answer is not voiced in the words of the question it answers", async () => {
  const fact = "Lyra Voss wrote The Tin Orchard.";
  const m = new Mind({ seed: 7 });
  await m.ingest([["Lyra Voss", fact], ["Who wrote The Tin Orchard?", fact]]);
  assert.equal(await m.respondText("Who wrote The Tin Orchard?"), fact);
  await m.store.close();
});

test("160.11 what a premise leaves is owed alike, whatever its candidate declares", async () => {
  const question = "Where was the director of the film Halverin born?";
  // Enough films for what every such question writes to be a frame, which alone
  // nobody owes: of a premise it is what the next step is asked in.
  const some = (n) =>
    Array.from(
      { length: 24 },
      (_, i) =>
        "BDFGKLMN"[i % 8] + "aeiou"[(i * n) % 5] + "rlst"[(i * n) % 4] +
        "aeiou"[(i + n) % 5] + "bdgkmnpz"[(i >> 3) + n],
    );
  const [films, people, towns] = [1, 2, 3].map(some);
  films[0] = "Halverin";
  const owed = [];
  for (const how of ["reads", "used"]) {
    // What the first hop says, built by the candidate, which either read a form
    // for it or only speaks for one.
    const caller = () => ({
      name: "caller",
      provenance: "caller",
      floor: async () => 0,
      run: async (ctx) => {
        const id = resolve(ctx, enc("Who directed the film Halverin?"));
        return [{
          bytes: enc(`the one is ${people[0]}`),
          accounted: [[9, 40]],
          moves: 0,
          [how]: how === "used" ? new Set([id]) : [id],
        }];
      },
    });
    const m = new Mind({ seed: 7, mechanisms: [caller] });
    await m.ingest([
      ...films.flatMap((f, i) => [
        [`Who directed the film ${f}?`, `${people[i]} directed ${f}.`],
        [`Where was ${people[i]} born?`, `In ${towns[i]}.`],
      ]),
    ]);
    const steps = [];
    await m.respondText(question, (s) => steps.push(s));
    const at = steps.find((s) => s.mechanism.at(-1) === "postGrounding");
    assert.ok(at, `${how}: the candidate was grounded`);
    owed.push(at.data.remainderBytes);
    await m.store.close();
  }
  assert.ok(owed[0] > 0, "the fixture must owe something");
  assert.equal(owed[1], owed[0], `owed ${owed}`);
});
