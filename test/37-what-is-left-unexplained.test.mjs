// 37-what-is-left-unexplained.test.mjs — a further topic is what the answer
// leaves unexplained of the question, and nothing else.
//
// Votes measure evidence FOR a stored form, and cannot tell a genuine topic
// from a coincidental echo: "Thank you very much!" closes many exchanges, and
// its votes are as many as a topic's.  Explaining-away asks the question
// instead: the stretches the answer's own grounding does not price are grounded
// as the whole was, by the one law recall answers by (held.ts), and what THEY
// leave by the same rule.
//
//   37.1 every topic answers, once, in the order the question poses them,
//        however many there are;
//   37.2 a stretch that is a small part of a form asks nothing of it: the
//        coincidental closing phrase is no topic, and a form said whole is;
//   37.3 a stretch is judged by the question it is part of: what the whole asks
//        of something else, its stretch does not answer;
//   37.4 the answer owes what it left, not what damage broke up: a damaged
//        question about one thing is answered once;
//   37.5 a shared preamble, in the store or in the question, is no topic;
//   37.6 an answer is told though the question names what it speaks of;
//   37.7 a fact the asker states is not asked, and neither is what it answers;
//   37.8 an answer is already said only where the bytes shared are evidence.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const CORPUS = [
  ["What is the capital of France?", "The capital of France is Paris."],
  ["What is the capital of Japan?", "The capital of Japan is Tokyo."],
  ["What is the currency of Japan?", "The currency of Japan is the yen."],
  ["Who wrote Hamlet?", "Shakespeare wrote Hamlet."],
  ["Where was Cervantes born?", "Cervantes was born in Alcala."],
  [
    "My printer keeps jamming on page two and nothing I tried from the " +
    "manual helps at all. Thank you very much!",
    "Clean the rollers with a damp cloth.",
  ],
];
const SYS =
  "You are a helpful and harmless assistant.\n\nYou are not allowed " +
  "to use any tools.\n\n";

async function mindOf(corpus = CORPUS, seed = 7) {
  const m = new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(corpus);
  return m;
}

/** The answers of CORPUS a reply voices, in the order it voices them. */
const voiced = (reply, corpus = CORPUS) =>
  corpus.map(([, a]) => a)
    .filter((a) => reply.includes(a))
    .sort((a, b) => reply.indexOf(a) - reply.indexOf(b));

const [PARIS, TOKYO, YEN, HAMLET, ALCALA] = CORPUS.map(([, a]) => a);

test("37.1 every topic is answered once, in the question's order", async () => {
  const m = await mindOf();
  for (
    const [q, want] of [
      ["What is the capital of France and who wrote Hamlet?", [PARIS, HAMLET]],
      [
        "What is the capital of France and the currency of Japan?",
        [PARIS, YEN],
      ],
      [
        "What is the capital of Japan, who wrote Hamlet, and where was Cervantes born?",
        [TOKYO, HAMLET, ALCALA],
      ],
    ]
  ) {
    const got = await m.respondText(q);
    assert.deepEqual(voiced(got), want, `${q} → ${got}`);
    assert.equal(got, want.join(""), "and nothing else is voiced");
  }
  await m.store.close();
});

test("37.2 a coincidental closing phrase is no topic", async () => {
  const m = await mindOf();
  const got = await m.respondText("Who wrote Hamlet? Thank you very much!");
  assert.deepEqual(voiced(got), [HAMLET], got);
  await m.store.close();
  // The control: the same phrase, learnt as a form of its own, is said whole.
  const c = await mindOf([...CORPUS, [
    "Thank you very much!",
    "At your service.",
  ]]);
  const both = await c.respondText("Who wrote Hamlet? Thank you very much!");
  assert.ok(
    both.includes(HAMLET) && both.includes("At your service."),
    `the control answers both, got ${both}`,
  );
  await c.store.close();
});

test("37.3 a stretch is judged by the question it is part of", async () => {
  const m = await mindOf();
  for (
    const q of [
      "What is the capital of France and the currency of Peru?",
      "What is the capital of France and its currency?",
    ]
  ) {
    const got = await m.respondText(q);
    assert.deepEqual(voiced(got), [PARIS], `${q} → ${got}`);
  }
  await m.store.close();
});

test("37.4 what damage broke up is not another topic", async () => {
  const rec = (limit, code) =>
    `{"device": "motor-366", "site": 17, "limit": ${limit}, "code": "${code}"}`;
  const corpus = [
    [rec(5996, "g1n53n"), "marble harbor"],
    [rec(1996, "g1n53n"), "nectar opal"],
    [rec(4120, "zz81qk"), "cobalt amber"],
  ];
  const m = await mindOf(corpus);
  const got = await m.respondText(
    rec(5996, "agm1n53n").replace("motor", "qmotor"),
  );
  assert.equal(got, "marble harbor");
  await m.store.close();
});

test("37.5 a shared preamble is no topic", async () => {
  const deposits = CORPUS.map(([q, a]) => [SYS + q, a]);
  for (const ask of [SYS, ""]) {
    const m = await mindOf(deposits);
    const got = await m.respondText(
      `${ask}What is the capital of Japan, and who wrote Hamlet?`,
    );
    assert.equal(got, TOKYO + HAMLET, `asked ${ask ? "with" : "without"} it`);
    await m.store.close();
  }
});

test("37.6 an answer that names another topic of the question is still told", async () => {
  // Every word of each answer stands in the question, but nowhere as that fact.
  const tutor = (a, b) => [
    `Who is the tutor of ${a}?`,
    `The tutor of ${a} is ${b}.`,
  ];
  const facts = [
    tutor("Marcus", "Helena"),
    tutor("Helena", "Viktor"),
    tutor("Viktor", "Marcus"),
  ];
  const m = await mindOf(facts);
  for (const asked of [facts, [...facts].reverse()]) {
    const got = await m.respondText(asked.map(([q]) => q).join(" "));
    assert.equal(got, asked.map(([, a]) => a).join(" "));
  }
  await m.store.close();
});

test("37.7 a stated fact is no topic, nor is the question it answers", async () => {
  // Each fact is a stored answer: what leads to it is the question it replies to.
  const facts = [
    ["When was the Eiffel Tower built?", "The Eiffel Tower was built in 1889."],
    ["Where is the Colosseum?", "The Colosseum is in Rome."],
    ["How do I reset my password?", "Click the forgot password link."],
    [
      "What does photosynthesis do?",
      "Photosynthesis turns light into chemical energy.",
    ],
  ];
  const m = await mindOf(facts);
  for (const [i, [, stated]] of facts.entries()) {
    const [asked, answer] = facts[(i + 1) % facts.length];
    assert.equal(await m.respondText(`${stated} ${asked}`), answer);
  }
  await m.store.close();
});

test("37.8 a short answer inside another is another answer", async () => {
  const m = await mindOf([
    ["How many legs does a dog have?", "4"],
    ["How many days are in a fortnight?", "14"],
    ["Who painted the Mona Lisa?", "Leonardo da Vinci"],
    ["What colour is the sky?", "blue"],
  ]);
  assert.equal(
    await m.respondText(
      "How many legs does a dog have and how many days are in a fortnight?",
    ),
    "414",
  );
  await m.store.close();
});
