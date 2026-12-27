// 155-the-relation-read-off-another-instance.test.mjs — a question's relation
// is identified through ANOTHER INSTANCE of the same question.
//
// THE READING (traverse.ts, `byCoInstance`; evidence.md).  A stored context the
// question witnesses in every byte but ONE contiguous span is a CO-INSTANCE:
// the question's own frame around a different filler (`Where was Peter Jackson
// born?` against `Where was the director of film Beat Girl born?` leaves
// `Peter Jackson`).  The co-instance's continuation is established by other
// contexts too (`Peter Jackson place of birth`), and the one holding the filler
// spells the relation the way the corpus does — read only where two
// co-instances spell it alike, since one alignment agrees with nothing.
// Putting the node the
// derivation stands on where the filler was, and looking the result up by
// content, names that node's continuation for the same relation — `born`
// becomes `place of birth` without either equivalence or frame being stored.
//
// MEASURED on 2WikiMultihopQA: 58% of compositional questions phrase the
// second relation differently from its stored label.  With the evidence
// triples of 300 held-out rows plus 261 one-hop questions about OTHER entities
// (built from other rows by replacing the first hop's phrase with its
// referent), compositional answers went 35 → 65 of 133; no test entity had a
// one-hop question of its own.
//
// Pinned:
//   155.1 the second hop's relation is read off another instance of the frame;
//   155.2 without two instances that spell the relation alike nothing names
//         it, and the chain stops;
//   155.3 a frame the question shares only partly is no co-instance;
//   155.4 the same reading names the first hop when the entity is asked
//         directly;
//   155.5 another instance's own answer is never voiced: an attention point
//         that is a co-instance of the question is neither grounded (recall)
//         nor fused, and the pieces the instances share are no establishing
//         context of their facts;
//   155.6 a frame a product already said names no further step: `father`,
//         read off another instance for the second hop, does not name a third;
//   155.7 a record whose slot holds a description, not a thing the corpus
//         knows, is the same question about the frame's own subject;
//   155.8 fusion does not fuse a co-instance as a further topic;
//   155.9 a comparison's dominant that is a co-instance is not compared;
//   155.10 a form that only says more than the question — where the question
//         holds no thing of its own — is no other instance of it, and its
//         continuation answers;
//   155.11 a frame shared past the hub bound is read by a sample of its
//         instances.
//   155.12 no CAST schema transfers through a co-instance of the question;
//   155.13 a sample past the hub reads every side of the frame;
//   155.14 what makes the relation available is convergence: an instance and an
//         establishing context reaching ONE fact node, or, respelled on one
//         side (two nodes), a fact of the filler holding the instance's
//         answer (evidence.md);
//   155.15 a respelled answer names the relation only where no instance
//         contradicts it: an answer no fact holds names nothing, a
//         counterexample refutes a coincident relation, and a cohort leaving
//         two relations standing names none; spelled answer-first, or in
//         another case, too;
//   155.16 the other direction: the instances' restatements spell the
//         relation as a fact, naming a node no context states it of, under
//         the same contest.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

/** Deposit triples as the trainer does (wiki2.ts). */
function deposits(triples) {
  const items = [];
  for (const [s, r, o] of triples) {
    const fact = `The ${r} of ${s} is ${o}.`;
    items.push([`${s} ${r}`, fact], [s, fact]);
  }
  return items;
}

const TRIPLES = [
  ["Marius", "place of death", "Marseille"],
  ["Jinpa", "director", "Pema Tseden"],
  ["Le Guignolo", "director", "Georges Lautner"],
  ["Beat Girl", "director", "Edmond T. Gréville"],
  // The death fact first and poured twice below, so neither first insertion
  // nor popularity lands on the birth fact by accident.
  ["Edmond T. Gréville", "place of death", "Paris"],
  ["Edmond T. Gréville", "place of birth", "Nice"],
  ["Edmond T. Gréville", "date of birth", "20 June 1906"],
  // Other instances of the same relations.
  ["Peter Jackson", "place of death", "Auckland"],
  ["Peter Jackson", "place of birth", "Wellington"],
  ["Taika Waititi", "place of birth", "Raukokore"],
  ["Nicki Minaj", "place of birth", "Port of Spain"],
  ["Stan Rogers", "place of birth", "Hamilton"],
];

/** One-hop questions about OTHER entities, answered with their facts. */
const INSTANCES = [
  [
    "Where was Peter Jackson born?",
    "The place of birth of Peter Jackson is Wellington.",
  ],
  [
    "Where was Taika Waititi born?",
    "The place of birth of Taika Waititi is Raukokore.",
  ],
  [
    "Where was Nicki Minaj (Nicki Minaj Song) born?",
    "The place of birth of Nicki Minaj is Port of Spain.",
  ],
  [
    "Where was Stan Rogers (Song) born?",
    "The place of birth of Stan Rogers is Hamilton.",
  ],
];

const WORDS =
  ("alpha bravo charlie delta echo foxtrot golf hotel india juliet " +
    "kilo lima mike november oscar papa quebec romeo sierra tango uniform " +
    "victor whiskey xray yankee zulu amber bronze copper dahlia ember fjord " +
    "gossamer harbour indigo jasmine kestrel lantern marigold nectar opal")
    .split(" ");
const RELATIONS = ["award received", "employer", "director", "performer"];
/** Lexically varied filler facts in the same template (test/154's recipe). */
function fillers(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const w = (k) => WORDS[(i * 7 + k * 13) % WORDS.length];
    out.push([
      `${w(0)} ${w(1)}`,
      RELATIONS[i % RELATIONS.length],
      `${w(2)} ${w(3)}`,
    ]);
  }
  return out;
}

async function fixture(instances = INSTANCES) {
  const mind = new Mind({
    seed: 7,
    profile: true,
    store: new SQliteStore({ path: ":memory:" }),
  });
  await mind.ingest(deposits(fillers(120)));
  await mind.ingest(deposits(TRIPLES));
  await mind.ingest([[
    "Edmond T. Gréville",
    "The place of death of Edmond T. Gréville is Paris.",
  ]]);
  if (instances.length > 0) await mind.ingest(instances);
  return mind;
}

async function ask(mind, question) {
  const steps = [];
  const answer = await mind.respondText(question, (st) => {
    const name = st.mechanism.at(-1);
    if (
      name === "askedByCoInstance" || name === "askedInOtherWords" ||
      name === "pivotStep"
    ) {
      steps.push({
        name,
        inputs: st.inputs.map((o) => o.text ?? ""),
        outputs: st.outputs.map((o) => o.text ?? ""),
      });
    }
  });
  return { answer, steps };
}

const BIRTH = "The place of birth of Edmond T. Gréville is Nice.";

test("155.1 the second hop's relation is read off another instance of the frame", async () => {
  const mind = await fixture();
  const { answer, steps } = await ask(
    mind,
    "Where was the director of film Beat Girl born?",
  );
  const named = steps.find((s) =>
    s.name === "askedByCoInstance" && s.inputs[0] === "Edmond T. Gréville"
  );
  assert.ok(named, "a co-instance names the hop");
  assert.match(
    named.inputs[1],
    /^Where was (Peter Jackson|Taika Waititi) born\?$/,
  );
  assert.equal(named.inputs[2], "Edmond T. Gréville place of birth");
  assert.deepEqual(named.outputs, [BIRTH]);
  const pivot = steps.find((s) => s.name === "pivotStep");
  assert.ok(pivot, "the chain steps past the first hop");
  assert.equal(pivot.outputs[0], BIRTH);
  // …and the instances themselves are never the answer: `born?`, the piece
  // of both one-hop questions, is no establishing context of either fact.
  assert.equal(answer, BIRTH);
  assert.doesNotMatch(answer, /Wellington/);
  assert.ok(mind.lastCost.counters.coInstanceNamings > 0);
  await mind.store.close();
});

test("155.2 without two instances that agree nothing names the relation", async () => {
  // None at all, and one alone: a single alignment agrees with nothing, so it
  // is no evidence of what the frame means.
  for (const instances of [[], INSTANCES.slice(0, 1)]) {
    const mind = await fixture(instances);
    const { answer, steps } = await ask(
      mind,
      "Where was the director of film Beat Girl born?",
    );
    assert.equal(
      steps.filter((s) => s.name === "askedByCoInstance").length,
      0,
      `${instances.length} instance(s)`,
    );
    assert.doesNotMatch(answer, /place of birth/);
    await mind.store.close();
  }
});

test("155.3 a frame the question shares only partly is no co-instance", async () => {
  const mind = await fixture();
  // `When was … born?` asks for a date; `Where was Peter Jackson born?` leaves
  // `Where` and `Peter Jackson` unwitnessed — two residues, not one filler.
  const { answer, steps } = await ask(
    mind,
    "When was the director of film Beat Girl born?",
  );
  assert.equal(steps.filter((s) => s.name === "askedByCoInstance").length, 0);
  assert.doesNotMatch(answer, /Nice/);
  await mind.store.close();
});

test("155.4 the same reading names the first hop when the entity is asked directly", async () => {
  const mind = await fixture();
  const { answer, steps } = await ask(
    mind,
    "Where was Edmond T. Gréville born?",
  );
  assert.ok(
    steps.some((s) =>
      s.name === "askedByCoInstance" && s.outputs.includes(BIRTH) ||
      s.name === "askedInOtherWords" &&
        s.outputs.includes("Edmond T. Gréville place of birth")
    ),
    "the co-instances name the relation",
  );
  assert.equal(answer, BIRTH);
  // The co-instances come from the consensus climb, so the pick depends on
  // whether it has run — and an untraced response, which memoises picks, must
  // read exactly what a traced one does.
  const untraced = await fixture();
  assert.equal(
    await untraced.respondText("Where was Edmond T. Gréville born?"),
    BIRTH,
  );
  await untraced.store.close();
  await mind.store.close();
});

test("155.5 another instance's own answer is never voiced", async () => {
  const mind = await fixture();
  // Nothing is stored about the song `God`: the climb's best point is
  // `Where was Nicki Minaj (Nicki Minaj Song) born?` — the question's frame
  // around another filler.
  const notes = [];
  const answer = await mind.respondText(
    "Where was the performer of song God (John Lennon Song) born?",
    (st) => {
      const name = st.mechanism.at(-1);
      if (name === "coInstanceAnchor") {
        notes.push(name);
      }
    },
  );
  assert.ok(notes.includes("coInstanceAnchor"), "the anchor is refused");
  assert.doesNotMatch(
    answer,
    /Nicki|Port of Spain|Wellington|Raukokore|Hamilton/,
  );
  // …and where the question IS answerable, no instance rides along with it.
  const known = await mind.respondText(
    "Where was the director of film Beat Girl born?",
  );
  assert.equal(known, BIRTH);
  await mind.store.close();
});

test("155.6 a frame a product already said names no further step", async () => {
  const mind = await fixture();
  await mind.ingest(deposits([
    ["Edmond T. Gréville", "father", "Louis Gréville"],
    ["Louis Gréville", "father", "Henri Gréville"],
    ["Peter Jackson", "father", "Bill Jackson"],
    ["Taika Waititi", "father", "Taika Cohen"],
  ]));
  await mind.ingest([
    [
      "Who is the father of Peter Jackson?",
      "The father of Peter Jackson is Bill Jackson.",
    ],
    [
      "Who is the father of Taika Waititi?",
      "The father of Taika Waititi is Taika Cohen.",
    ],
  ]);
  // The second hop's relation is read off `Who is the father of …?`; the fact
  // it reaches says `father`, so the same frame cannot name the grandfather.
  const answer = await mind.respondText(
    "Who is the father of the director of film Beat Girl?",
  );
  assert.equal(answer, "The father of Edmond T. Gréville is Louis Gréville.");
  await mind.store.close();
});

test("155.7 a description in the slot is not another instance", {
  todo: "a declared limit (test/193): a wording no exchange showed",
}, async () => {
  const mind = await fixture();
  const fact =
    "Photosynthesis captures sunlight in chlorophyll to bind carbon dioxide and water into sugar.";
  await mind.ingest([
    [
      "Explain how photosynthesis converts sunlight into chemical energy.",
      fact,
    ],
    [
      "Explain how a rainbow forms after rain.",
      "Sunlight refracts in raindrops and splits into colours.",
    ],
  ]);
  // Same opening and close, different slot — but `converts sunlight into
  // chemical energy` is no stored context: the record is about the frame's
  // own subject, and answers.
  assert.equal(
    await mind.respondText("Explain how photosynthesis works."),
    fact,
  );
  await mind.store.close();
});

test("155.8 fusion does not fuse a co-instance as a further topic", async () => {
  // Two one-hop questions that happen to share an answer value: the question's
  // frame is `Where was Peter Jackson born?`'s, and fusing that form voiced his
  // birthplace beside the answer.
  const mind = await fixture([]);
  await mind.ingest(
    deposits([["Jane Campion", "place of birth", "Wellington"]]),
  );
  await mind.ingest([
    [
      "Where was Peter Jackson born?",
      "The place of birth of Peter Jackson is Wellington.",
    ],
    [
      "Where was Jane Campion born?",
      "The place of birth of Jane Campion is Wellington.",
    ],
  ]);
  const answer = await mind.respondText(
    "Where was the director of film Beat Girl born?",
  );
  assert.equal(answer, BIRTH);
  // The control: the instance answers its own question, and beside another it
  // is a topic, so it is the filler that refuses it above.
  const own = await mind.respondText("Where was Peter Jackson born?");
  assert.equal(own, "The place of birth of Peter Jackson is Wellington.");
  await mind.store.close();
});

test("155.9 a comparison's dominant that is a co-instance is not compared", async () => {
  const mind = await fixture();
  const singers = [
    ["Adele", "Tottenham"],
    ["Bjork", "Reykjavik"],
    ["Prince", "Minneapolis"],
    ["Sade", "Ibadan"],
    ["Shakira", "Barranquilla"],
    ["Rihanna", "Saint Michael"],
  ];
  await mind.ingest(
    deposits(singers.map(([s, o]) => [s, "place of birth", o])),
  );
  await mind.ingest(
    singers.map(([s, o]) => [
      `Where was ${s} (${s} Song) born?`,
      `The place of birth of ${s} is ${o}.`,
    ]),
  );
  await mind.ingest(deposits([
    ["Imagine", "performer", "John Lennon"],
    ["John Lennon", "place of birth", "Liverpool"],
  ]));
  // Nothing is stored about the song `God`.  The comparison used to set
  // `Where was Shakira (Shakira Song) born?` against `John Lennon` and voice
  // Shakira's birthplace.
  const answer = await mind.respondText(
    "Where was the performer of song God (Lennon Song) born?",
  );
  for (const [s, o] of singers) {
    assert.ok(!answer.includes(o), `${s}'s birthplace voiced: "${answer}"`);
  }
  await mind.store.close();
});

test("155.10 a form that only says more than the question is no other instance", async () => {
  // `Hey, buddy. What's up?` around `buddy` against `hey, what's up?`: the
  // question holds nothing where the form holds `buddy`, so the form is not
  // the question's frame around another filler.
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest([
    [
      "Hey, buddy. What's up?\nNot much, just enjoying the day.",
      "Yeah, it's a beautiful day out. Perfect for a walk.",
    ],
    [
      "Hey, Sam. What's up?\nNot much, just reading a book.",
      "Nice, which book are you reading?",
    ],
    ["buddy", "a close friend"],
    ["Sam", "a name"],
    ["What's the weather like?", "It is sunny today."],
  ]);
  await mind.buildCanonIndex();
  const a = await mind.respondText(
    "hey, what's up?\nnot much, just enjoying the day",
  );
  await store.close();
  assert.ok(a.includes("beautiful day"), a);
});

// THE INSTANCES THAT MAKE A FRAME A FRAME ARE COMMON BY CONSTRUCTION.  With 128
// instances of `Where was · born?` among 1128 entities, the frame's windows
// sit in more places than the hub bound (√N ≈ 50): read as a vote, the frame
// discriminates nothing and its reach proposes no sibling, so a new entity's
// question found no instance — and more experience made generalization
// worse.  Read as what it is, an enumeration whose members are checked
// exactly, the frame yields a sample of its oldest instances, and two that
// agree carry the relation.
test("155.11 a frame shared past the hub bound is read by a sample of its instances", async () => {
  const SYL = [
    "ba",
    "ko",
    "ri",
    "ten",
    "mar",
    "lo",
    "vi",
    "sun",
    "del",
    "ga",
    "pho",
    "zu",
    "nel",
    "tra",
    "qui",
    "dor",
    "ama",
    "ves",
    "lin",
    "cor",
  ];
  let i = 1;
  const name = () => {
    const n = i++;
    const [a, b, c] = [
      SYL[n % 20],
      SYL[Math.floor(n / 20) % 20],
      SYL[Math.floor(n / 400) % 20],
    ];
    return `${a[0].toUpperCase()}${a.slice(1)}${b} ${c[0].toUpperCase()}${
      c.slice(1)
    }wick`;
  };
  const places = [
    "Ashgrove",
    "Brindle",
    "Coldmere",
    "Dunmarsh",
    "Elmstead",
    "Farrowby",
  ];
  const fact = (s, r, o) => `The ${r} of ${s} is ${o}.`;
  const items = [];
  const deposit = (s, r, o) =>
    items.push([`${s} ${r}`, fact(s, r, o)], [s, fact(s, r, o)]);
  const k = 128, F = 1000;
  let ki = 0, fi = 0;
  for (let j = 0; j < k + F; j++) {
    if (ki < k && (fi >= F || ki * F <= fi * k)) {
      const y = name(), p = places[ki % 6];
      deposit(y, "place of birth", p);
      items.push([`Where was ${y} born?`, fact(y, "place of birth", p)]);
      ki++;
    } else {
      deposit(name(), "occupation", "mason");
      fi++;
    }
  }
  const targets = [];
  for (let t = 0; t < 4; t++) {
    const x = name(), p = `${places[t]} Vale`;
    deposit(x, "place of birth", p);
    deposit(x, "occupation", "weaver");
    targets.push([x, p]);
  }
  const m = new Mind({ seed: 7 });
  await m.ingest(items);
  for (const [x, p] of targets) {
    assert.match(await m.respondText(`Where was ${x} born?`), new RegExp(p));
  }
});

test("155.12 no CAST schema transfers through a co-instance of the question", async () => {
  // Minimised from a two-hop world: substitution took `Where was Rilo Vesga
  // born?` as its subject and voiced its opening before the first hop —
  // `Where was fatherThe father of Trapho Quiko is Quipho Kodel.`
  const m = new Mind({ seed: 7 });
  await m.ingest([
    ["Gaba Viten occupation", "The occupation of Gaba Viten is potter."],
    ["Rilo Vesga", "The place of birth of Rilo Vesga is Brindle."],
    [
      "Where was Rilo Vesga born?",
      "The place of birth of Rilo Vesga is Brindle.",
    ],
    ["Sunpho Nelcor", "The father of Sunpho Nelcor is Delpho Corvi."],
    ["Gapho Vitra father", "The father of Gapho Vitra is Phopho Traba."],
    ["Trapho Quiko father", "The father of Trapho Quiko is Quipho Kodel."],
    ["Quipho Kodel", "The place of birth of Quipho Kodel is Gallowmere Vale."],
  ]);
  const answer = await m.respondText(
    "Where was the father of Trapho Quiko born?",
  );
  assert.ok(!answer.includes("Where was"), `frame voiced: "${answer}"`);
  assert.match(answer, /Gallowmere Vale/);
});

test("155.13 a sample past the hub reads every side of the frame", async () => {
  // Two phrasings open alike — `In which town did · come into the world?` and
  // `… pass away?` — and the opening's oldest contexts are all the first's:
  // sampled from one side, the close's instances were never read.
  const SYL = [
    "ba",
    "ko",
    "ri",
    "ten",
    "mar",
    "lo",
    "vi",
    "sun",
    "del",
    "ga",
    "pho",
    "zu",
    "nel",
    "tra",
    "qui",
    "dor",
    "ama",
    "ves",
    "lin",
    "cor",
  ];
  const name = (n) => {
    const [a, b, c, d] = [
      SYL[n % 20],
      SYL[(7 * n + 3) % 20],
      SYL[(Math.floor(n / 20) + 11 * n) % 20],
      SYL[(13 * n + 5) % 20],
    ];
    return `${a[0].toUpperCase()}${a.slice(1)}${b} ${c[0].toUpperCase()}${
      c.slice(1)
    }${d}`;
  };
  const towns = ["Ashgrove", "Brindle", "Coldmere", "Dunmarsh", "Elmstead"];
  const origin = (x, t) => `${x} — origin: ${t}.`;
  const end = (x, t) => `${x} — end: ${t}.`;
  const items = [];
  let n = 1;
  for (let i = 0; i < 40; i++) {
    const x = name(n++), o = towns[i % 5], e = towns[(i * 3 + 2) % 5];
    items.push([x, origin(x, o)], [x, end(x, e)]);
    items.push([`${x} origin`, origin(x, o)], [`${x} end`, end(x, e)]);
    items.push([`In which town did ${x} come into the world?`, origin(x, o)]);
    items.push([`In which town did ${x} pass away?`, end(x, e)]);
  }
  const targets = [];
  for (let i = 0; i < 4; i++) {
    const x = name(n++), o = `${towns[i]} Vale`, e = `${towns[i + 1]} Vale`;
    items.push([x, origin(x, o)], [x, end(x, e)]);
    items.push([`${x} origin`, origin(x, o)], [`${x} end`, end(x, e)]);
    targets.push([x, e]);
  }
  const m = new Mind({ seed: 7 });
  await m.ingest(items);
  for (const [x, e] of targets) {
    assert.match(
      await m.respondText(`In which town did ${x} pass away?`),
      new RegExp(e),
    );
  }
});

test("155.14 the relation is available where an instance and a context reach one node", async () => {
  // The instances' facts are about other people: what changes between the
  // three stores is only whether `Where was Y born?` and `Y place of birth`
  // lead to the same bytes.
  const people = ["Rira Balaz", "Defo Kumyta"];
  const places = ["Gelmford", "Hosumere"];
  const others = Array.from(
    { length: 20 },
    (
      _,
      i,
    ) => [`Lokem Tavu${String.fromCharCode(97 + i)}`, "occupation", "cooper"],
  );
  const x = "Pezo Zofub";
  const target = deposits([[x, "place of birth", "Wadeford"], [
    x,
    "place of death",
    "Lumere",
  ], [x, "occupation", "weaver"]]);
  const store = async (mode) => {
    const items = [...deposits(others)];
    people.forEach((y, i) => {
      const fact = `The place of birth of ${y} is ${places[i]}.`;
      const alt = `${y} was born in ${places[i]}.`;
      items.push(...deposits([[y, "occupation", "mason"]]));
      const triple = mode === "respell" ? alt : fact;
      items.push([`${y} place of birth`, triple], [y, triple]);
      items.push([`Where was ${y} born?`, mode === "full" ? fact : alt]);
    });
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest([...items, ...target]);
    named.byInstance = false;
    const a = await mind.respondText(`Where was ${x} born?`, (s) => {
      const by = s.mechanism.at(-1);
      named.byInstance ||= by === "askedByCoInstance" ||
        by === "askedInOtherWords";
    });
    await mind.store.close();
    return a;
  };
  const named = { byInstance: false };
  const fact = `The place of birth of ${x} is Wadeford.`;
  assert.equal(await store("full"), fact, "one node: available");
  assert.equal(named.byInstance, true, "one node: the instances name it");
  assert.equal(
    await store("respell"),
    fact,
    "one node, another spelling: available",
  );
  // Two nodes, the same participants: the instances are read by what they
  // answer — a fact of the filler holding it (`relationFrames`).
  assert.equal(
    await store("split"),
    fact,
    "two nodes, same participants: available",
  );
  assert.equal(named.byInstance, true, "two nodes: named by the answer");
});

test("155.15 a respelled answer names the relation only where no instance contradicts it", async () => {
  // Every instance is answered `Y was born in P.` while `Y place of birth`
  // establishes `The place of birth of Y is P.`: two nodes, the same
  // participants.  `Y residence` may establish a fact holding P too — a
  // relation that only coincides.  The target's residence is deposited BEFORE
  // its birth fact, so a tie broken by deposit order voices the residence.
  const people = ["Rira Balaz", "Defo Kumyta", "Sulo Tamev"];
  const places = ["Gelmford", "Hosumere", "Pankridge"];
  const x = "Pezo Zofub";
  const others = Array.from(
    { length: 12 },
    (
      _,
      i,
    ) => [`Lokem Tavu${String.fromCharCode(97 + i)}`, "occupation", "cooper"],
  );
  const ask = async (mode) => {
    const items = [...deposits(others)];
    people.forEach((y, i) => {
      items.push(...deposits([[y, "occupation", "mason"]]));
      // correlated: the last instance lives elsewhere — a counterexample;
      // confounded: every instance lives where it was born.
      if (mode === "correlated" || mode === "confounded") {
        const lives = mode === "correlated" && i === people.length - 1
          ? "Ostwick"
          : places[i];
        items.push(...deposits([[y, "residence", lives]]));
      }
      if (mode === "first") {
        // The corpus spells the answer FIRST: what every answer shares at its
        // end (`.`) is frame, not part of the place.
        const f = `${places[i]} is the birthplace of ${y}.`;
        items.push([`${y} birthplace`, f], [y, f]);
      } else items.push(...deposits([[y, "place of birth", places[i]]]));
      // scrambled: the answer names a place no fact of Y holds; case: the
      // same place in another case (the response's equivalence).
      const p = mode === "scrambled"
        ? ["Quarnby", "Velstead", "Ombrook"][i]
        : mode === "case"
        ? places[i].toLowerCase()
        : places[i];
      items.push([`Where was ${y} born?`, `${y} was born in ${p}.`]);
    });
    items.push(...deposits([[x, "residence", "Lumere"]]));
    if (mode === "first") {
      const f = `Wadeford is the birthplace of ${x}.`;
      items.push([`${x} birthplace`, f], [x, f]);
    } else items.push(...deposits([[x, "place of birth", "Wadeford"]]));
    items.push(...deposits([[x, "occupation", "weaver"]]));
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest(items);
    let byInstance = false;
    const a = await mind.respondText(`Where was ${x} born?`, (s) => {
      if (s.mechanism.at(-1) === "askedByCoInstance") byInstance = true;
    });
    await mind.store.close();
    return { a, byInstance };
  };
  const birth = `The place of birth of ${x} is Wadeford.`;
  const lives = `The residence of ${x} is Lumere.`;
  const split = await ask("split");
  assert.equal(split.a, birth, "the respelled answer names the relation");
  assert.equal(split.byInstance, true, "named by the instances");
  const first = await ask("first");
  assert.equal(
    first.a,
    `Wadeford is the birthplace of ${x}.`,
    "an answer the corpus spells first",
  );
  assert.equal(first.byInstance, true, "named by the instances too");
  const lower = await ask("case");
  assert.equal(lower.a, birth, "an answer equal under the equivalence");
  const scrambled = await ask("scrambled");
  assert.equal(scrambled.byInstance, false, "an answer no fact holds: none");
  const correlated = await ask("correlated");
  assert.equal(correlated.a, birth, "the counterexample refutes residence");
  assert.equal(correlated.byInstance, true, "and the instances name birth");
  const confounded = await ask("confounded");
  assert.equal(confounded.byInstance, false, "two relations stand: none named");
  assert.notEqual(confounded.a, lives, "a coincidence is never voiced");
});

test("155.16 a node is named by its fact spelled as the instances restate theirs", async () => {
  // Each instance is answered `The place of birth of Y is P.` — one node with
  // `Y place of birth` — and Y also states `Y was born in P.`.  The target
  // states its birth only that way: no context spells the relation around it.
  const people = ["Rira Balaz", "Defo Kumyta", "Sulo Tamev"];
  const places = ["Gelmford", "Hosumere", "Pankridge"];
  const x = "Pezo Zofub";
  const ask = async (mode) => {
    const items = [];
    people.forEach((y, i) => {
      items.push(...deposits([[y, "occupation", "mason"]]));
      if (mode !== "plain") {
        const lives = mode === "correlated" && i === people.length - 1
          ? "Ostwick"
          : places[i];
        items.push(...deposits([[y, "residence", lives]]));
      }
      items.push(...deposits([[y, "place of birth", places[i]]]));
      items.push([y, `${y} was born in ${places[i]}.`]);
      items.push([
        `Where was ${y} born?`,
        `The place of birth of ${y} is ${places[i]}.`,
      ]);
    });
    // The coincident relation first: a tie broken by deposit order voices it.
    if (mode !== "plain") items.push(...deposits([[x, "residence", "Lumere"]]));
    items.push([x, `${x} was born in Wadeford.`]);
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest(items);
    let byInstance = false;
    const a = await mind.respondText(`Where was ${x} born?`, (s) => {
      if (s.mechanism.at(-1) === "askedByCoInstance") byInstance = true;
    });
    await mind.store.close();
    return { a, byInstance };
  };
  const born = `${x} was born in Wadeford.`;
  const plain = await ask("plain");
  assert.equal(plain.a, born, "the fact spelled as the instances restate");
  assert.equal(plain.byInstance, true, "named by the instances");
  const correlated = await ask("correlated");
  assert.equal(correlated.a, born, "the counterexample refutes residence");
  assert.equal(correlated.byInstance, true, "and the instances name birth");
  // The instances cannot tell the two spellings apart and name none; what
  // the approximate readings then voice is theirs, not the instances'.
  const confounded = await ask("confounded");
  assert.equal(confounded.byInstance, false, "two spellings stand: none");
});
