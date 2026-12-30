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
//   37.8 an answer is already said only where the bytes shared are evidence;
//   37.9 a stretch may leave to the rest of the question what it shares of it;
//   37.11 what nobody recognised between two topics is said by neither answer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { rng } from "../dist/src/vec.js";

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

test("37.9 a stretch may leave to the rest of the question what it shares of it", async () => {
  // Raw bytes: three forms of one opening and one close around a name.
  const some = (n, s) =>
    Uint8Array.from({ length: n }, (_, i) => (s + i * i * 37 + i * 11) & 255);
  const join = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));
  const [open, close, joint] = [some(14, 3), some(6, 90), some(3, 201)];
  const names = [some(9, 40), some(9, 127), some(9, 170)];
  const told = [some(12, 7), some(12, 66), some(12, 150)];
  const bytes = names.map((n, i) => [join(open, n, close), told[i]]);
  const en = (s) => new TextEncoder().encode(s);
  for (
    const [corpus, ...cases] of [
      [
        [
          ["Quem escreveu Dom Casmurro?", "Machado de Assis"],
          ["Quem escreveu Grande Sertão?", "Guimarães Rosa"],
          ["Quem pintou Abaporu?", "Tarsila do Amaral"],
        ].map((f) => f.map(en)),
        [
          en("Quem escreveu Dom Casmurro e Grande Sertão?"),
          [en("Machado de Assis"), en("Guimarães Rosa")],
        ],
        [
          en("Quem escreveu Grande Sertão e Dom Casmurro?"),
          [en("Guimarães Rosa"), en("Machado de Assis")],
        ],
        // What nothing stored writes is left unanswered.
        [
          en("Quem escreveu Dom Casmurro e Sagarana?"),
          [en("Machado de Assis")],
        ],
      ],
      [
        // The names come first: what the first leaves out stands after it.
        [
          ["北京的人口是多少？", "两千万"],
          ["呼和浩特的人口是多少？", "三百万"],
          ["天空是什么颜色？", "蓝色"],
        ].map((f) => f.map(en)),
        [en("北京和呼和浩特的人口是多少？"), [en("两千万"), en("三百万")]],
        // Each stands where its own name does, not where the shared close is.
        [en("呼和浩特和北京的人口是多少？"), [en("三百万"), en("两千万")]],
      ],
      [
        bytes,
        [join(open, names[0], joint, names[1], close), [told[0], told[1]]],
        [join(open, names[2], joint, names[0], close), [told[2], told[0]]],
      ],
    ]
  ) {
    const m = await mindOf(corpus);
    for (const [q, want] of cases) {
      assert.deepEqual([...(await m.respond(q)).bytes], [...join(...want)]);
    }
    await m.store.close();
  }
});

test("37.10 a topic other instances answer leaves the next one to be told", async () => {
  // What precedents agree on is a stored continuation, not a construction: the
  // question goes on past it, whichever of its topics comes first, and nothing
  // of one topic's words is voiced with the other's answer.
  for (
    const { of, seen, asked, same, other, fact } of [
      {
        of: (x) => `What tariff group covers a ${x} woollen blanket?`,
        seen: ["heavy", "striped", "quilted"],
        asked: "fringed",
        same: "T-7731",
        other: ["What tariff group covers a garden rake?", "K-2045"],
        fact: ["Where does the river Osmar end?", "Osmar ends at Lake Pell."],
      },
      {
        of: (x) => `Which shelf keeps the ${x} winter rope?`,
        seen: ["blue", "long", "waxed"],
        asked: "braided",
        same: "row nineteen",
        other: ["Which shelf keeps the copper bell?", "row four"],
        fact: [
          "Who painted the Harbour at Dusk?",
          "The Harbour at Dusk was painted by Oda Lind.",
        ],
      },
    ]
  ) {
    const m = await mindOf([...seen.map((x) => [of(x), same]), other, fact]);
    const [q1, a1] = [of(asked), same];
    const [q2, a2] = fact;
    for (
      const [q, want] of [[`${q1} ${q2}`, [a1, a2]], [`${q2} ${q1}`, [a2, a1]]]
    ) {
      const got = await m.respondText(q);
      assert.deepEqual(
        got.split(want[0]).map((x) => x.trim()),
        ["", want[1]],
        `${q} → ${got}`,
      );
    }
    await m.store.close();
  }
});

/** A drawn memory: things told by name and with an attribute, each of one
 *  answer, and attributes that lead somewhere of their own.  Every byte is drawn,
 *  so no language, script or separator can carry an answer. */
function drawnThings(seed, count, { symbols, joint }) {
  const next = rng(seed);
  const draw = (n) =>
    Array.from({ length: n }, () => symbols[Math.floor(next() * symbols.length)]);
  const join = (...parts) =>
    Uint8Array.from(parts.flatMap((p, i) => i > 0 ? [...joint, ...p] : p));
  const things = Array.from({ length: count }, () => ({
    name: draw(11),
    answer: draw(9),
  }));
  const [alone, beside, other] = [draw(9), draw(9), draw(9)];
  return {
    things,
    alone,
    join,
    unknown: draw(8),
    facts: [
      ...things.map(({ name, answer }) => [join(name), join(answer)]),
      [join(alone), join(draw(9))],
      // The memory tells the first thing together with that attribute.
      ...[beside, other].map((x) => [
        join(things[0].name, x, alone),
        join(things[0].answer),
      ]),
    ],
  };
}

test("37.11 what nobody recognised between two topics is said by neither answer", async () => {
  const letters = Array.from({ length: 26 }, (_, i) => 97 + i);
  const bytes = Array.from({ length: 256 }, (_, i) => i);
  for (
    const alphabet of [
      { symbols: letters, joint: [32] },
      { symbols: bytes, joint: [] },
    ]
  ) {
    for (const [seed, count] of [[3, 20], [11, 20], [29, 400]]) {
      const w = drawnThings(seed, count, alphabet);
      const m = await mindOf(w.facts);
      const [told, first, second] = w.things;
      const says = async (...parts) => [
        ...(await m.respond(w.join(...parts))).bytes,
      ];
      const which = `${alphabet.symbols.length} symbols, ${count} things`;
      assert.deepEqual(
        await says(first.name, w.unknown, second.name),
        [...first.answer, ...second.answer],
        `two topics, and nothing of what stands between them (${which})`,
      );
      // The control: what the memory tells together is one topic, answered once.
      assert.deepEqual(
        await says(told.name, w.unknown, w.alone),
        told.answer,
        `one topic (${which})`,
      );
      await m.store.close();
    }
  }
});
