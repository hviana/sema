// 190-what-the-question-holds.test.mjs — a stored experience answers when the
// question HOLDS it (src/mind/held.ts), never because it is the nearest.
//
// The nearest form is always near: it shares the frame every question has.  What
// decides is whether the question says what TELLS the form from the others, read
// by the fold's own inner product on the bytes, and whether it writes what the
// experience is about.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { offsetCanon } from "../dist/src/mind/align.js";
import { textCanon } from "../dist/src/canon.js";
import { contentOf, likeness, standing } from "../dist/src/kernel.js";
import { defaultMechanisms } from "../dist/src/mechanisms.js";

async function mindOf(corpus, seed = 7) {
  const m = new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(corpus);
  return m;
}
async function asks(m, cases) {
  for (const [q, want] of cases) assert.equal(await m.respondText(q), want, q);
  await m.store.close();
}

const PLACES = [
  ["What is the capital of France?", "The capital of France is Paris."],
  ["What is the capital of Japan?", "The capital of Japan is Tokyo."],
  ["What is the currency of Japan?", "The currency of Japan is the yen."],
];

test("190.1 the frame every question shares holds nothing", async () => {
  const [PARIS] = PLACES.map(([, a]) => a);
  for (const sys of ["", "You are a helpful assistant. Answer briefly.\n\n"]) {
    const m = await mindOf([
      ...PLACES,
      ["How do plants make sugar from light?", "By photosynthesis."],
      ["Who painted the Mona Lisa?", "Leonardo da Vinci painted it."],
    ].map(([q, a]) => [sys + q, a]));
    await asks(m, [
      [sys + "Tell me what the capital of France is", PARIS],
      [sys + "What is the population of Brazil?", ""],
      [sys + "How do birds find their way home?", ""],
      [sys + "Who discovered penicillin?", ""],
    ]);
  }
});

test("190.2 another thing is no damage, and damage is no other thing", async () => {
  const YEN = PLACES[2][1];
  await asks(await mindOf(PLACES), [
    ["What is the currency of France?", ""],
    ["What is the currency of Jaoan?", YEN],
    ["the crrency of Jpan", YEN],
  ]);
});

test("190.3 parts of two forms are no form", async () => {
  await asks(
    await mindOf([
      ["What is the largest planet?", "The largest planet is Jupiter."],
      ["What is the hottest desert?", "The hottest desert is the Lut."],
      ["What is the deepest lake?", "The deepest lake is Baikal."],
    ]),
    [
      ["Name the hottest planet.", ""],
      ["Name the largest desert.", ""],
      ["Name the largest planet.", "The largest planet is Jupiter."],
    ],
  );
});

test("190.4 a near twin is an ambiguity only where the question lacks the difference", async () => {
  const at = (hour, dock) => [
    `The ferry of ${hour} leaves from dock ${dock} on every weekday morning`,
    `Gate ${dock}${dock}`,
  ];
  await asks(await mindOf([at("seven", "K"), at("eight", "Q")]), [
    ["The ferry of seven leaves from dock K on evry weekdy morning", "Gate KK"],
    ["The ferry of eight leaves from dock Q on evry weekdy morning", "Gate QQ"],
    ["leaves from dock  on every weekday morning", ""],
  ]);
});

test("190.5 what the question asks past is a start, not an answer", async () => {
  const m = await mindOf([
    ["Who wrote Belve", "Belve was written by Kabel"],
    ["Kabel", "Kabel was born in Tanmo"],
    ["Who wrote Dorta", "Dorta was written by Tanbel"],
    ["Tanbel", "Tanbel was born in Vegol"],
    ["Who wrote Mope", "Mope was written by Moriri"],
    // Nearer to the first question than the fact it starts from, and about
    // something else.
    ["What is the capital of Sobelve", "The capital of Sobelve is Mirbel"],
    ["Mirbel", "Mirbel is famous for the Fenveve tower"],
  ]);
  await asks(m, [
    ["Where was the writer of Dorta born", "Tanbel was born in Vegol"],
    // The chain breaks: the fact it starts from is not what was asked.
    ["Where was the writer of Mope born", ""],
    [
      "What is the capital of Sobelve famous for",
      "Mirbel is famous for the Fenveve tower",
    ],
  ]);
  // What stands between the two facts is a longer name than the question's.
  await asks(
    await mindOf([
      ["Who wrote Hamlet?", "Hamlet was written by William Shakespeare."],
      ["Who wrote Faust?", "Faust was written by Johann Goethe."],
      ["Where was Johann Goethe born?", "Johann Goethe was born in Frankfurt."],
    ]),
    [
      ["Who wrote Hamlet?", "Hamlet was written by William Shakespeare."],
      ["Where was the writer of Hamlet born?", ""],
      ["Where was the writer of Hamlet born", ""],
    ],
  );
  // Written in full inside the question, it is a start all the same.
  const painted = (x) => `Who painted the ceiling of ${x}?`;
  const grew = (x) =>
    `Where did the person who painted the ceiling of ${x} grow up?`;
  await asks(
    await mindOf([
      [painted("Norwick"), "Alan Reeve"],
      ["Alan Reeve", "Alan Reeve grew up in Dover."],
      [painted("Tilbury"), "Rosa Quinn"],
      ["Rosa Quinn", "Rosa Quinn grew up in Leeds."],
      [painted("Harlow"), "June Park"],
    ]),
    [
      [grew("Norwick"), "Alan Reeve grew up in Dover."],
      [painted("Harlow"), "June Park"],
    ],
  );
  // A statement others lead to rivals another as a question does.
  await asks(
    await mindOf([
      ["Хто керує містом Бахамгор?", "Рибасед"],
      ["Рибасед", "Рибасед виріс у місті Лифал."],
      ["Хто керує містом Лирифал?", "Седседвун"],
      ["Седседвун", "Седседвун виріс у місті Кохам."],
      ["Хто керує містом Токтесли?", "Фалгорли"],
    ]),
    [
      ["Де виріс керівник міста Бахамгор?", "Рибасед виріс у місті Лифал."],
      ["Де виріс керівник міста Лирифал?", "Седседвун виріс у місті Кохам."],
      ["Скажи, хто керує містом Токтесли", "Фалгорли"],
    ],
  );
  await asks(
    await mindOf([
      ["Who governs Ritokri?", "Palquotok"],
      ["Palquotok", "Palquotok grew up in Vungor."],
      ["Who governs Nequogor?", "Hambane"],
      ["Hambane", "Hambane grew up in Quomi."],
      ["Who governs Lirifal?", "Gorbriquo"],
    ]),
    [
      [
        "Where did the governor of Ritokri grow up?",
        "Palquotok grew up in Vungor.",
      ],
      ["Tell me who governs Lirifal", "Gorbriquo"],
    ],
  );
});

test("190.6 the law is of bytes", async () => {
  // Raw sequences over the whole byte range, from a fixed recurrence.
  let state = 20011;
  const byte = () =>
    (state = (state * 1103515245 + 12345) % 2147483648) >>> 16 & 255;
  const signal = (n) => Uint8Array.from({ length: n }, byte);
  const label = (i) => Uint8Array.of(200 + i, 7 * i, 255 - i, 31, i, 90 + i);
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  const stored = Array.from({ length: 12 }, (_, i) => [signal(90), label(i)]);
  for (const [q, a] of stored) await m.ingest(q, a);
  for (const [i, [q, a]] of stored.entries()) {
    const damaged = q.slice();
    for (const at of [11, 47, 80]) damaged[at] ^= 0x55;
    for (const asked of [damaged, q.slice(20, 65)]) {
      assert.deepEqual((await m.respond(asked)).bytes, a, `sequence ${i}`);
    }
  }
  for (let i = 0; i < 6; i++) {
    assert.equal((await m.respond(signal(90))).bytes.length, 0, "foreign");
  }
  await m.store.close();
});

test("190.7 a question that names a thing and asks another of it is not answered", async () => {
  // Each subject and each complaint is stored, never the two together.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    [
      "The user asked: my printer does not print",
      "Check that the printer is connected and has paper.",
    ],
    [
      "The user asked: my laptop does not charge",
      "Try another charger and inspect the charging port.",
    ],
    [
      "The user asked: my laptop overheats",
      "Clean the fans and place it on a hard surface.",
    ],
    [
      "The user asked: my phone does not charge",
      "Clean the phone's port and restart the phone.",
    ],
    [
      "The user asked: my wifi is slow",
      "Move closer to the router or change the channel.",
    ],
    [
      "The user asked: my screen flickers",
      "Update the graphics driver and check the refresh rate.",
    ],
  ]);
  const answers = [
    ["The user asked: my printer does not charge", ""],
    ["The user asked: my phone overheats", ""],
    // The same thing asked otherwise says nothing past the form.
    [
      "my printer is not printing",
      "Check that the printer is connected and has paper.",
    ],
    [
      "my laptop is not charging",
      "Try another charger and inspect the charging port.",
    ],
  ];
  await asks(m, answers);
  // …however short what stands in the form's place is.
  const heights = await mindOf([
    ["How tall is the Eiffel Tower?", "The Eiffel Tower is 330 metres tall."],
    ["How old is the Colosseum?", "The Colosseum is 1940 years old."],
  ]);
  await asks(heights, [["How old is the Eiffel Tower?", ""]]);
});

test("190.8 what stands beside a blank line is read as the rest is", async () => {
  // The equivalence closes the blank line up, which moves the offsets there and
  // nowhere else.
  const bytes = (s) => new TextEncoder().encode(s);
  const ctx = { canon: textCanon };
  for (let at = 0; at < 8; at++) {
    const head = "Be brief".slice(at) + ".\n\n";
    assert.deepEqual(
      offsetCanon(ctx, bytes(head + "You ARE Not Allowed Tools.")),
      bytes(head.toLowerCase() + "you are not allowed tools."),
    );
  }
});

test("190.9 a name never stored is not the one it is spelled most like", async () => {
  const SETS = [
    {
      ask: (n) => `What is the population of ${n}?`,
      say: (n, i) => `The population of ${n} is ${i} million.`,
      stored: ["China", "Egypt", "Norway", "Bolivia", "Kenya", "Finland"],
      absent: ["Cuba", "Ghana", "Libya", "Malta", "India", "Bulgaria"],
      slips: [["Chjna", 0], ["Norwaay", 2], ["Bolivja", 3], ["Fjnland", 5]],
    },
    {
      ask: (n) => `¿En qué año se fundó la ciudad de ${n}?`,
      say: (n, i) => `La ciudad de ${n} se fundó en ${1100 + i}.`,
      stored: ["Granada", "Toledo", "Lugo", "Zamora", "Bilbao", "Huesca"],
      absent: ["Lérida", "Segovia", "Oviedo", "Burgos", "Murcia"],
      slips: [["Granxda", 0], ["Tolledo", 1], ["Zamorra", 3], ["Hueska", 5]],
    },
    {
      ask: (n) => `В каком году основан город ${n}?`,
      say: (n, i) => `Город ${n} основан в ${1100 + i} году.`,
      stored: ["Тула", "Самара", "Псков", "Воронеж", "Казань", "Тверь"],
      absent: ["Калуга", "Липецк", "Пенза"],
      slips: [["Самхра", 1], ["Воронжеж", 3], ["Казаннь", 4]],
    },
    {
      ask: (n) => `${n}の首都はどこですか？`,
      say: (n, i) => `${n}の首都は第${i}市です。`,
      stored: ["中国", "ペルー", "イタリア", "トルコ", "カナダ", "ドイツ"],
      absent: ["タイ", "ロシア", "スイス", "ブラジル", "スペイン"],
      slips: [["イタツリア", 2]],
    },
  ];
  for (const { ask, say, stored, absent, slips } of SETS) {
    await asks(await mindOf(stored.map((n, i) => [ask(n), say(n, i)])), [
      ...absent.map((n) => [ask(n), ""]),
      ...slips.map(([n, i]) => [ask(n), say(stored[i], i)]),
    ]);
  }
});

test("190.10 a form that writes its own answer is about the rest of it", async () => {
  const SETS = [
    [
      [["Rubber", "elastic"], ["Honey", "sticky"], ["Glass", "brittle"], [
        "Steel",
        "hard",
      ]],
      (n, p) => `${n} is ${p}`,
      (n) => [`what about ${n.toLowerCase()}`, `tell me about ${n}`],
    ],
    [
      [["O chumbo", "pesado"], ["O vidro", "frágil"], ["O carvão", "preto"]],
      (n, p) => `${n} é ${p}`,
      (n) => [`O que é ${n.toLowerCase()}?`, `fale sobre ${n.toLowerCase()}`],
    ],
  ];
  for (const [things, say, asked] of SETS) {
    await asks(
      await mindOf(things.map(([n, p]) => [say(n, p), p])),
      things.flatMap(([n, p]) => asked(n).map((q) => [q, p])),
    );
  }
});

test("190.11 what the question writes beside a form is no evidence against it", async () => {
  const LANGS = [
    {
      made: (w, p) => [`Who composed ${w}?`, p],
      born: (p, c) => [p, `${p} was born in ${c}.`],
      ask: (w) => `Where was the composer of ${w} born?`,
      beside: ["What is the capital of Norway?", "Oslo."],
      works: ["The Grey Meadow", "Nine Lanterns", "Autumn Gate"],
    },
    {
      made: (w, p) => [`Quem pintou ${w}?`, p],
      born: (p, c) => [p, `${p} morreu em ${c}.`],
      ask: (w) => `Onde morreu o pintor de ${w}?`,
      beside: ["Qual é o preço da entrada?", "Oito euros."],
      works: ["O Campo Cinza", "Nove Lanternas", "Portão de Outono"],
    },
  ];
  const people = [["Marit Solheim", "Bergen"], ["Tomas Kubik", "Brno"], [
    "Ines Falcato",
    "Evora",
  ]];
  for (const { made, born, ask, beside, works } of LANGS) {
    for (const more of [[], [beside]]) {
      const m = await mindOf([
        ...works.flatMap((w, i) => [made(w, people[i][0]), born(...people[i])]),
        ...more,
      ]);
      await asks(m, [
        ...works.map((w, i) => [ask(w), born(...people[i])[1]]),
        [ask("Pebble Lane"), ""],
      ]);
    }
  }
});

test("190.12 one mark anywhere in a name still names it, half of it does not", async () => {
  const names = ["Vostrel", "Kaminup", "Dolbrag", "Zefirom", "Hugspen"];
  const ask = (n) => `Who runs the mill of ${n}?`;
  const m = await mindOf(names.map((n, i) => [ask(n), `Miller ${i} does.`]));
  const cases = [];
  names.forEach((n, i) => {
    for (let p = 0; p < n.length; p++) {
      cases.push([n.slice(0, p) + "q" + n.slice(p + 1), i]);
      if (p > 0 && p + 1 < n.length) {
        cases.push([n.slice(0, p) + n[p + 1] + n[p] + n.slice(p + 2), i]);
      }
    }
  });
  await asks(m, [
    ...cases.map(([n, i]) => [ask(n), `Miller ${i} does.`]),
    ...["Vosbang", "Kamyrte", "Dolfych"].map((n) => [ask(n), ""]),
  ]);

  // Raw sequences: a frame, a key and a close, two bytes of the key flipped.
  let x = 41;
  const seq = (n) =>
    Uint8Array.from(
      { length: n },
      () => (x = (x * 48271) % 0x7fffffff) >> 8 & 255,
    );
  const [open, close] = [seq(12), seq(6)];
  const facts = Array.from({ length: 6 }, () => {
    const key = seq(16);
    return [Uint8Array.from([...open, ...key, ...close]), seq(20)];
  });
  const raw = await mindOf(facts);
  for (const [q, a] of facts) {
    for (const [i, j] of [[1, 3], [3, 7], [8, 12], [9, 14]]) {
      const hurt = q.slice();
      hurt[12 + i] ^= 255;
      hurt[12 + j] ^= 255;
      assert.deepEqual((await raw.respond(hurt)).bytes, a, `${i} ${j}`);
    }
    const other = q.slice();
    other.set(seq(16), 12);
    assert.equal((await raw.respond(other)).bytes?.length ?? 0, 0);
  }
  await raw.store.close();
});

test("190.13 a question put in another order is the same question", async () => {
  const LANGS = [
    [
      (n) => `Who sweeps the ${n} tower?`,
      (n) => `the ${n} tower, who sweeps it?`,
    ],
    [(n) => `Quem limpa a torre ${n}?`, (n) => `a torre ${n}, quem limpa?`],
  ];
  const names = ["maple", "cedar", "birch", "aspen", "rowan", "hazel"];
  for (const [say, put] of LANGS) {
    for (const n of [1, names.length]) {
      const stored = names.slice(0, n);
      await asks(
        await mindOf(stored.map((x, i) => [say(x), `Sweeper ${i + 10}.`])),
        stored.map((x, i) => [put(x), `Sweeper ${i + 10}.`]),
      );
    }
  }
});

test("190.14 a form written in full is held in full, and no half of it is", async () => {
  // Every part is known, so the cover can always say the parts instead.
  const said = async (first, second, joints, cases) => {
    const m = await mindOf([
      ...first.map((p) => [p, "is one kind"]),
      ...second.map((p) => [p, "is another"]),
      ...joints,
    ]);
    for (const [q, want] of cases) {
      const got = await m.respondText(q);
      if (want !== null) assert.equal(got, want, q);
      else {for (const [, a] of joints) {
          assert.ok(!got.includes(a), `${q}: ${got}`);
        }}
    }
    await m.store.close();
  };
  await said(["red", "blue"], ["circle", "square"], [
    ["red circle", "code alpha"],
    ["red square", "code beta"],
    ["blue circle", "code gamma"],
  ], [
    ["red and also square", "code beta"],
    ["blue square", null],
  ]);
  // Parts below one window.
  await said(["lep", "mok"], ["set", "dun"], [
    ["lep dun", "code nun"],
    ["mok set", "code car"],
    ["mok dun", "code pol"],
  ], [
    ["mok with a set", "code car"],
    ["lep then dun", "code nun"],
    ["lep with a set", null],
  ]);
  await said(["红", "蓝"], ["圆", "方"], [
    ["红圆", "code one"],
    ["红方", "code two"],
    ["蓝圆", "code three"],
  ], [["蓝方", null]]);
});

test("190.15 a statement answers the question it is the answer to", async () => {
  const LANGS = [
    [
      (t, v) => `The ${t} is made of ${v}`,
      (t) => `What is the ${t} made of?`,
      [["kettle", "brass"], ["ladder", "oak"], ["basket", "tin"]],
      "saddle",
    ],
    [
      (t, v) => `La ${t} est faite de ${v}`,
      (t) => `De quoi est faite la ${t} ?`,
      [["marmite", "cuivre"], ["lampe", "verre"], ["porte", "fer"]],
      "statue",
    ],
    [
      (t, v) => `Мой ${t} сделан из ${v}`,
      (t) => `Из чего сделан мой ${t}?`,
      [["чайник", "меди"], ["фонарь", "стекла"], ["молоток", "дуба"]],
      "забор",
    ],
  ];
  const next = (v) => `${v[0].toUpperCase()}${v.slice(1)} it is, says Ann`;
  for (const [say, put, things, other] of LANGS) {
    for (const after of [(v) => v, next]) {
      await asks(
        await mindOf(things.map(([t, v]) => [say(t, v), after(v)])),
        [...things.map(([t, v]) => [put(t), after(v)]), [put(other), ""]],
      );
    }
  }
});

test("190.16 a run the answer shares with the frame is not the subject", async () => {
  // `built`, `ange`, `main`: one form's answer says a piece of the frame again.
  await asks(
    await mindOf([
      ["When was Kenlor built?", "It was built in Mirtan."],
      ["When was Dursol built?", "Gelpa."],
      ["When was Fawotan built?", "Bremhes."],
      ["Que mange-t-on à Lyon ?", "Des oranges"],
      ["Que mange-t-on à Nice ?", "De la socca"],
      ["What is the main export of Ghana?", "It remains cocoa"],
      ["What is the main export of Chile?", "Copper"],
    ]),
    [
      ["When was Kenlor built?", "It was built in Mirtan."],
      ["When was Zoquir built?", ""],
      ["Que mange-t-on à Nice ?", "De la socca"],
      ["Que mange-t-on à Brest ?", ""],
      ["What is the main export of Peru?", ""],
    ],
  );
});

test("190.17 a topic written in full is answered beside one the store does not know", async () => {
  const known = [
    ["Когда основан музей Ненело?", "Барлотан Гелфа"],
    ["Когда основан музей Геллин?", "Кенкенгел Пару"],
    ["Когда основан музей Папа?", "Вифа Кенмир"],
    ["Кто управляет портом Барпа?", "Дурвитан Нефа"],
    ["Кто управляет портом Зогел?", "Зодурне Танви"],
    ["Какая река течёт через Фару?", "Гелпа Солдур"],
    ["Какая река течёт через Лосол?", "Панеру Таннело"],
  ];
  await asks(
    await mindOf(known),
    [
      "когда основан музей Линсолгел?",
      "кто управляет портом Жемчужный?",
      "какая река течёт через Быковец?",
    ].flatMap((unknown) =>
      known.filter((_, i) => i === 0 || i === 2 || i === 6)
        .map(([q, a]) => [`${q.slice(0, -1)} и ${unknown}`, a])
        // Asked alone, nothing is told of it.
        .concat([[unknown, ""]])
    ),
  );
});

test("190.18 a record with other codes in its fields is another record", async () => {
  const LAWS = [
    [
      ([k, n, c]) => `Bin of part ${k}, size ${n}, colour ${c}?`,
      [["AV5", 10, "GLA"], ["BX2", 12, "TOR"], ["CR8", 17, "MUV"], [
        "DN3",
        11,
        "PEL",
      ]],
      [["DC5", 14, "REP"], ["EK9", 13, "WIB"]],
    ],
    [
      ([k, n, c]) => `row;${k};qty;${n};unit;${c};state;ok`,
      [["583", 34, "to"], ["612", 27, "ka"], ["745", 58, "mi"]],
      [["587", 31, "zv"]],
    ],
  ];
  for (const [say, stored, others] of LAWS) {
    await asks(await mindOf(stored.map((r, i) => [say(r), `box ${i}`])), [
      ...stored.map((r, i) => [say(r), `box ${i}`]),
      ...others.map((r) => [say(r), ""]),
    ]);
  }
});

test("190.19 several damaged places are still one name", async () => {
  let x = 97;
  const byte = () => (x = (x * 48271) % 0x7fffffff) >> 8 & 255;
  const seq = (n) => Uint8Array.from({ length: n }, byte);
  const relations = [0, 1].map(() => [seq(12), seq(6)]);
  const facts = Array.from({ length: 8 }, () => seq(16)).flatMap((key) =>
    relations.map((
      [open, close],
    ) => [Uint8Array.from([...open, ...key, ...close]), seq(20)])
  );
  const m = await mindOf(facts);
  // In the key alone, and in what stands about it too.
  for (const places of [[14, 19, 25], [16, 23, 30], [8, 14, 32]]) {
    for (const [i, [q, a]] of facts.entries()) {
      const hurt = q.slice();
      for (const at of places) hurt[at] ^= 1 + byte() % 255;
      assert.deepEqual((await m.respond(hurt)).bytes, a, `${places} of ${i}`);
    }
  }
  await m.store.close();
});

test("190.20 a name known elsewhere is not a damaged one here", async () => {
  await asks(
    await mindOf([
      ["Quand a-t-on fondé Solbardur ?", "Solgel Gelzosol"],
      ["Que mange-t-on à Pagelne ?", "Xiru Linbarvi"],
    ]),
    [
      ["je veux savoir quand a-t-on fondé Solbardur", "Solgel Gelzosol"],
      ["je veux savoir que mange-t-on à Solbardur", ""],
    ],
  );
});

test("190.21 the index proposes and the bytes order what it proposes", async () => {
  const names = ["Belmor", "Belmar", "Bolmer", "Delmor", "Belnor", "Zukrit"];
  const question = "Who keeps the light of Belmer?";
  let hits = [];
  // A mechanism that only reads what every other one is given.
  const reader = () => ({
    name: "reader",
    provenance: "recall",
    floor: async (_ctx, _query, pre) => {
      hits = await pre.resonance();
      return null;
    },
    run: async () => [],
  });
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    mechanisms: [reader, ...defaultMechanisms],
  });
  await m.ingest(
    names.map((n, i) => [`Who keeps the light of ${n}?`, `Keeper ${i}.`]),
  );
  await m.respondText(question);
  assert.ok(hits.length > names.length);
  const own = contentOf(new TextEncoder().encode(question));
  const exact = hits.map(({ id }) =>
    likeness(own, contentOf(m.store.bytes(id)))
  );
  hits.forEach(({ score }, i) => {
    assert.ok(Math.abs(score - exact[i]) < 1e-9, `${score} is ${exact[i]}`);
    if (i > 0) assert.ok(exact[i - 1] >= exact[i]);
  });
  await m.store.close();
});

test("190.22 one part swapped or several is another question alike", async () => {
  await asks(
    await mindOf([
      ["What is the capital city of France today?", "Paris"],
      ["Who painted the ceiling of the old chapel?", "Bartolo"],
    ]),
    [
      ["Which is the capital city of France today?", "Paris"],
    ],
  );
  // A question that opens as another sentence asks past what it names: the
  // piece it words its own way is no swap.
  const born = (n, c) => `${n} nasceu em ${c}.`;
  await asks(
    await mindOf([
      ["Quem escreveu O Vale Azul?", "Ilse Brandtner"],
      ["Ilse Brandtner", born("Ilse Brandtner", "Graz")],
      ["Quem escreveu Noite de Sal?", "Pavel Dorosh"],
      ["Pavel Dorosh", born("Pavel Dorosh", "Lviv")],
    ]),
    [
      [
        "Onde nasceu o escritor de O Vale Azul?",
        born("Ilse Brandtner", "Graz"),
      ],
      ["Onde nasceu o escritor de Noite de Sal?", born("Pavel Dorosh", "Lviv")],
    ],
  );
  // Raw records, with slips in them.
  let x = 61;
  const seq = (n) =>
    Uint8Array.from(
      { length: n },
      () => (x = (x * 48271) % 0x7fffffff) >> 8 & 255,
    );
  const facts = Array.from({ length: 8 }, () => [seq(60), seq(12)]);
  const m = await mindOf(facts);
  for (const [q, a] of facts) {
    for (
      const [places, long, want] of [
        [[27], 3, a],
        [[10, 27, 44], 3, a],
      ]
    ) {
      const hurt = q.slice();
      for (const at of places) hurt.set(seq(long), at);
      const got = [...(await m.respond(hurt)).bytes ?? []];
      assert.deepEqual(got, [...want], `${places} by ${long}`);
    }
  }
  await m.store.close();
});

test("190.23 a known question keeps its answer beside one of a stranger in its frame", async () => {
  const towns = ["Coventry", "Lancaster", "Manchester", "Edinburgh"];
  const runs = ["Ada", "Bruno", "Celia", "Dov"];
  const market = (t) => `Who runs the market in ${t}?`;
  const bridge = (t) => `When was the bridge of ${t} rebuilt?`;
  await asks(
    await mindOf(towns.flatMap((t, i) => [
      [bridge(t), `The bridge of ${t} was rebuilt in ${1927 + i * 7}.`],
      [market(t), `The market in ${t} is run by ${runs[i]}.`],
    ])),
    [
      [bridge("Derby"), ""],
      ...towns.map((t, i) => [
        `${market(t)} ${bridge("Derby")}`,
        `The market in ${t} is run by ${runs[i]}.`,
      ]),
      ...towns.map((t, i) => [
        `${bridge(t)} ${market("Derby")}`,
        `The bridge of ${t} was rebuilt in ${1927 + i * 7}.`,
      ]),
    ],
  );
});

test("190.24 a chain is followed whatever the question opens with", async () => {
  const names = ["Oberbaum", "Augustus", "Karls", "Loschwitz", "Glienicke"];
  const people = ["Otto Stahn", "Wilhelm Kreis", "Jan Ottmar", "Claus Koepcke"];
  people.push("Eugen Hering");
  const towns = ["Berlin", "Eltville", "Speyer", "Borna", "Celle"];
  const grew = (p, t) => `${p} wuchs in ${t} auf.`;
  const built = (p, n) => `${p} entwarf die Brücke ${n}.`;
  const hop = (n) => `Wo wuchs der auf, der die Brücke ${n} entwarf?`;
  await asks(
    await mindOf([
      ...names.map((n, i) => [
        `Wer entwarf die Brücke ${n}?`,
        built(people[i], n),
      ]),
      ...people.slice(1).map((p, i) => [p, grew(p, towns[i + 1])]),
    ]),
    names.slice(1).map((n, i) => [hop(n), grew(people[i + 1], towns[i + 1])]),
  );
  // However many it is told of.
  const syllables = ["ba", "de", "mi", "nu", "ra", "si", "ta"];
  const name = (i) => {
    const said = [i, 3 * i + 1, i / 7 | 0].map((n) => syllables[n % 7]).join(
      "",
    );
    return said[0].toUpperCase() + said.slice(1);
  };
  for (const n of [8, 14, 24, 40]) {
    const all = Array.from(
      { length: n },
      (_, i) => [`${name(i)} Kreis`, name(2 * i + 50)],
    );
    await asks(
      await mindOf([
        ["Wer entwarf die Brücke Genstein?", built(all[3][0], "Genstein")],
        ...all.map(([p, t]) => [p, grew(p, t)]),
      ]),
      [
        [hop("Genstein"), grew(...all[3])],
        ["Wer entwarf die Brücke Genstein?", built(all[3][0], "Genstein")],
      ],
    );
  }
});

test("190.25 a form a rival repeats a piece of is still told from it", async () => {
  const river = (t) => `${t}の町を流れる川は何ですか？`;
  const says = (t, r) => `${t}を流れる川は${r}です。`;
  await asks(
    await mindOf([
      [river("ゆきしま"), says("ゆきしま", "みずしま")],
      [river("しまゆき"), says("しまゆき", "たにむら")],
    ]),
    [
      [river("しまゆき").slice(0, -1), says("しまゆき", "たにむら")],
      [river("ゆきしま").slice(0, -1), says("ゆきしま", "みずしま")],
    ],
  );
  await asks(
    await mindOf([
      [river("京都"), says("京都", "鴨川")],
      [river("東京"), says("東京", "隅田川")],
      [river("大津"), says("大津", "瀬田川")],
    ]),
    [
      [river("都"), says("京都", "鴨川")],
      [river("津"), says("大津", "瀬田川")],
    ],
  );
  // A piece with its bytes in another order puts nothing new there.
  const rio = (t) => `Qual rio atravessa a cidade de ${t}?`;
  await asks(
    await mindOf([
      [rio("Vescão"), "O rio Vesrãobra atravessa Vescão."],
      [rio("Lhorão"), "O rio Gargar atravessa Lhorão."],
    ]),
    [[rio("Vecsão"), "O rio Vesrãobra atravessa Vescão."]],
  );
  // What the form is about can be a word of its frame: the name tells it then.
  const fluss = (t) => `Welcher Fluss fließt durch die Stadt ${t}?`;
  await asks(
    await mindOf([
      [fluss("Tütüheim"), "Der Fluss Ruckzaustein fließt durch Tütüheim."],
      [fluss("Steinngentü"), "Der Fluss Ngenachruck fließt durch Steinngentü."],
    ]),
    [[fluss("Tüach"), ""]],
  );
});

test("190.26 what is asked of others is not answered with whom it is asked of", async () => {
  const people = ["Yarfen", "Delzin", "Vorzin", "Rushul", "Stentav", "Welquin"];
  const spans = ["Quinlom", "Bazin", "Rusfen", "Fenwel", "Jinlom", "Kesyar"];
  const built = (i) => `${people[i]} built the ${spans[i]} bridge.`;
  const raised = (i) => `${people[i]} was raised in ${spans[5 - i]}ton.`;
  await asks(
    await mindOf([
      ...spans.map((b, i) => [`Who built the ${b} bridge?`, built(i)]),
      ...people.map((p, i) => [p, raised(i)]),
      ...people.slice(2).map((p, i) => [
        `When did ${p} die?`,
        `${p} died in ${1830 + 9 * i}.`,
      ]),
    ]),
    [0, 1].flatMap((i) => [
      [`When did the one who built the ${spans[i]} bridge die?`, ""],
      [`Where was the one who built the ${spans[i]} bridge raised?`, raised(i)],
      [`Who built the ${spans[i]} bridge?`, built(i)],
    ]),
  );
});

test("190.27 one window shared with a stored name is no topic and no analog", async () => {
  await asks(
    await mindOf([
      ["Which river crosses the city of Omsk?", "The Irtysh crosses Omsk."],
      ["Tellson", "Tellson grew up in Kent."],
    ]),
    [
      [
        "Tell me, which river crosses the city of Omsk",
        "The Irtysh crosses Omsk.",
      ],
      ["Tell me, ", ""],
      ["Texlson", "Tellson grew up in Kent."],
    ],
  );
  await asks(
    await mindOf([
      ["Какая река течёт через город Омск?", "Через Омск течёт Иртыш."],
      ["Глинка", "Глинка вырос в селе Новоспасское."],
    ]),
    [["Скажи, какая река течёт через город Омск", "Через Омск течёт Иртыш."]],
  );
});

test("190.28 a question of strangers is not repeated in its answer", async () => {
  const harbour = (x) => `When was the harbour of ${x} built?`;
  const language = (x) => `Which language do people speak in ${x}?`;
  const m = await mindOf([
    [harbour("Vorhuldel"), "In Vorhuldel it is Welgarquintav."],
    [language("Garmardelpol"), "In Garmardelpol it is Pollomvorrus."],
    [harbour("Tavzindel"), "In Tavzindel it is Delbavorquin."],
    [
      "Who governs the province of Poldelstenpol?",
      "In Poldelstenpol it is Corhulyar.",
    ],
    [language("Lomlompol"), "In Lomlompol it is Poltavtavjin."],
  ]);
  const asked = [
    language("Garlomjin"),
    harbour("Tavrusvor"),
    language("Hulhulmar"),
    harbour("Yarbajinfen"),
    language("Keslompol"),
    harbour("Tavlomlomrus"),
    harbour("Vortavzin"),
    harbour("Jinjindelrus"),
  ];
  const got = await m.respondText(asked.join(" "));
  await m.store.close();
  for (const q of asked) {
    assert.ok(got.split(q).length <= 2, `${q} said once at most: ${got}`);
  }
});

test("190.29 the question's own frame is no answer", async () => {
  const built = (x) => `Who built the bridge in the town of ${x}?`;
  const by = (x, y) => `The bridge in the town of ${x} was built by ${y}.`;
  const m = await mindOf([
    ["Whitby", "Hollis"],
    ["Durham", "Mercer"],
    ["Oxford", "Avery"],
    ["Exeter", "Quill"],
    ["Luton", "Dorn"],
  ].map(([x, y]) => [built(x), by(x, y)]));
  await asks(m, [
    ["who built the bridge in the town of Grimsby", ""],
    ["Who bulit the bridge in the town of Grimsby?", ""],
    ["Who built that old bridge in the town of Grimsby?", ""],
    ["Who bulit the bridge in the town of Oxford?", by("Oxford", "Avery")],
  ]);
});

test("190.30 what many forms say is no filler, and a chain is asked past it", async () => {
  const kim = (x) => `${x} bahçesine kim bakar?`;
  const learnt = (p, t) => `${p} mesleği ${t} şehrinde öğrendi.`;
  const asked = (x) => `${x} bahçesine bakan kişi mesleği nerede öğrendi?`;
  const known = [
    ["Köylü", "Karşen", "Yelöz"],
    ["Dağbay", "Tepgül", "Işıkar"],
    ["Özyel", "Çeşen", "Bayköy"],
    ["Gültep", "Lüdağ", "Şenbay"],
    ["Karöz", "Yelışı", "Gülçe"],
    ["Tepköy", "Bayşen", "Özdağ"],
    ["Çeyel", "Dağlü", "Köytep"],
    ["Işıgül", "Özkar", "Lüşen"],
  ];
  await asks(
    await mindOf(
      known.flatMap(([x, p, t]) => [[kim(x), p], [p, learnt(p, t)]]),
    ),
    known.map(([x, p, t]) => [asked(x), learnt(p, t)]),
  );
});

test("190.31 letters written in another order are the form's own, in any script", async () => {
  const f = [
    ["솔준의 시계는 어느 조합이 고치나요?", "해가 조합"],
    ["람람의 시계는 어느 조합이 고치나요?", "준도 조합"],
    ["ताबिनी की घड़ी कौन सा संघ ठीक करता है?", "गीगीमो संघ"],
    ["सूकामो की घड़ी कौन सा संघ ठीक करता है?", "देतासू संघ"],
  ];
  await asks(await mindOf(f), [
    ["솔준의 시계는 어느 조이합 고치나요?", f[0][1]],
    ["람람의 시계는 어느 조이합 고치나요?", f[1][1]],
    ["ताबिनी की घडी़ कौन सा संघ ठीक करता है?", f[2][1]],
    ["सूकामो की घडी़ कौन सा संघ ठीक करता है?", f[3][1]],
  ]);
});

test("190.32 a form a rival writes all of is told by what the question leaves out", async () => {
  const tends = (x) => `¿Quién cuida el jardín de ${x}?`;
  const learnt = (p, t) => `${p} aprendió el oficio en ${t}.`;
  const known = [
    ["Mosbra", "Guimosro", "Dénvimos"],
    ["Mosquebra", "Zalñez", "Lorlor"],
    ["Tarque", "Brallalla", "Rolla"],
  ];
  await asks(
    await mindOf(
      known.flatMap(([x, p, t]) => [[tends(x), p], [p, learnt(p, t)]]),
    ),
    known.map(([x, p, t]) => [
      `¿Dónde aprendió el oficio la persona que cuida el jardín de ${x}?`,
      learnt(p, t),
    ]),
  );
});

test("190.33 a frame begun for another subject is not completed from its instances", async () => {
  // The same law that keeps the capital of France from answering for Peru.
  const because = (x, y, z) => `because ${x} are ${y}, ${x} are ${z}`;
  await asks(
    await mindOf([
      because("wolves", "fierce", "feared"),
      because("sheep", "woolly", "shorn"),
      because("horses", "swift", "ridden"),
    ]),
    [["because goats are fierce, goats are", ""]],
  );
});

test("190.34 a letter wrong in a name is that name, whatever is told of it", async () => {
  const towns = [
    ["France", "Paris"],
    ["Norway", "Oslo"],
    ["Hungary", "Budapest"],
    ["Kenya", "Nairobi"],
    ["Denmark", "Copenhagen"],
  ];
  const asked = (x) => `What is the capital of ${x}?`;
  const slips = towns.flatMap(([x, c]) =>
    [1, x.length >> 1, x.length - 1].map((p) => [
      asked(`${x.slice(0, p)}z${x.slice(p + 1)}`),
      c,
    ])
  );
  await asks(
    await mindOf(towns.flatMap(([x, c]) => [
      [asked(x), c],
      [x, `${x} has a long history.`],
    ])),
    // …and a stranger's name in its place is not.
    [...slips, [asked("Peru"), ""]],
  );
});

test("190.35 a scrap of a name is no form the question writes in full", async () => {
  const f = [
    ["What is the capital of Switzerland?", "Paris"],
    ["What is the capital of Spain?", "Madrid"],
    ["What is the capital of Italy?", "Rome"],
    ["What is the capital of Norway?", "Oslo"],
    ["Tell me the king from Switzerland", "king fact number 4."],
    ["Tell me the flag from Switzerland", "flag fact number 4."],
  ];
  await asks(await mindOf(f), [["Switzerland, what is the capital?", "Paris"]]);
});

test("190.36 what a rival writes in the form's place is the rival's", async () => {
  await asks(
    await mindOf([
      ["status of order 1042", "shipped"],
      ["current status of order 1042", "shipped"],
      ["status of order 1077", "pending"],
      ["What is the capital of France?", "Paris"],
      ["Who wrote Hamlet?", "Shakespeare"],
    ]),
    [
      ["current status of order 1042", "shipped"],
      ["current status of order 1077", "pending"],
    ],
  );
});

test("190.37 a part that several things of the store have names none of them", async () => {
  const OTTO = "The father of Karl von Habsburg is Otto.";
  const m = await mindOf([
    ["Karl von Habsburg", OTTO],
    ["Rothesay Castle", "The director of Rothesay Castle is Bruce Mann."],
  ]);
  const said = async (cases) => {
    for (const [q, want] of cases) {
      assert.equal(await m.respondText(q), want, q);
    }
  };
  const always = [
    ["Tell me about Karl von Habsbrg", OTTO],
    // Nobody tells where any of them was born.
    ["Where was Habsburg born?", ""],
  ];
  await said([["Tell me about von Habsburg", OTTO], ...always]);
  await m.ingest([
    ["Gabriela von Habsburg", "The mother of Gabriela von Habsburg is Regina."],
  ]);
  await said([
    ["Tell me about von Habsburg", ""],
    ["Tell me about Habsburg", ""],
    ...always,
  ]);
  await m.store.close();
});

test("190.38 what is held weighs the same whichever repeat of it that is", () => {
  const whole = contentOf(new Uint8Array(32));
  const [first, second] = [[0, 16], [16, 32]].map((half) =>
    standing(whole, [[0, 32]], [half]).held
  );
  assert.ok(first > 0);
  assert.equal(first, second);
});

test("190.39 what only damage separates from the question is meant over what leaves a window out", async () => {
  const works = [
    ["Romeo and Juliet", "William Shakespeare"],
    ["The Time Machine", "Herbert Wells"],
  ];
  const facts = works.flatMap(([w, by]) => [
    [`Who wrote about ${w} in an essay?`, `A critic of ${w} did.`],
    [`Who wrote "${w}"?`, ` ${by} wrote it.`],
  ]);
  await asks(
    await mindOf(facts),
    works.map(([w, by]) => [`Who wrote ${w}?`, ` ${by} wrote it.`]),
  );
  // Of two it lacks as little of, it names neither.
  await asks(
    await mindOf([
      ["door code of Room 12", "alpha"],
      ["door code of Room 13", "beta"],
    ]),
    [["door code of Room 1", ""]],
  );
});

test("190.40 how others are asked of is no debt of this question", async () => {
  const fact = (n, at) => `The place of birth of ${n} is ${at}.`;
  const OSLO = fact("Aldo Krane", "Oslo");
  const others = [["Berta Sund", "Turin"], ["Cyril Moss", "Lyon"], [
    "Dora Finch",
    "Graz",
  ]].map((
    [n, at],
  ) => [[n, fact(n, at)], [`Where was ${n} born?`, fact(n, at)]]);
  for (const known of [0, 1, 2, 3]) {
    await asks(
      await mindOf([["Aldo Krane", OSLO], ...others.slice(0, known).flat()]),
      [["Where was Aldo Krane born?", OSLO]],
    );
  }
});

test("190.41 two parts put each in the other's place ask another thing, a part that moved does not", async () => {
  const pairs = [["Ana Duarte", "Bruno Lima"], ["Carla Reis", "Dora Paz"], [
    "Edgar Voss",
    "Fiona Marsh",
  ]];
  const m = await mindOf(
    pairs.map(([a, b], i) => [`Did ${a} defeat ${b}?`, `Yes, in game ${i}.`]),
  );
  await asks(m, [
    ...pairs.map((
      [a, b],
      i,
    ) => [`Did ${a} defeat ${b}?`, `Yes, in game ${i}.`]),
    ...pairs.map(([a, b]) => [`Did ${b} defeat ${a}?`, ""]),
    ["Defeat Bruno Lima, did Ana Duarte?", "Yes, in game 0."],
  ]);
});

test("190.45 a word every question opens with is asked by none, and a piece under a window shows no skill", async () => {
  const m = await mindOf([
    ["What", "What is a song by Melinda Marx"],
    ...Array.from(
      { length: 60 },
      (_, i) => [`What colour is item number ${i * 79 % 997}?`, `colour ${i}`],
    ),
  ]);
  await asks(m, [
    ["What time is it?", ""],
    ["What zzqj?", ""],
    ["What", "What is a song by Melinda Marx"],
    ["What colour is item number 79?", "colour 1"],
  ]);
});

test("190.46 a name written without its middle is that name, and of no one else", async () => {
  const of = (name, father) => [
    name,
    `The father of ${name} is ${father}.`,
  ];
  const died = (
    name,
    town,
  ) => [name, `The place of death of ${name} is ${town}.`];
  const NATHAN = of('Nathan "Nate" Phelps', "Fred Phelps");
  const MARIA = of('Maria "Mia" Santos', "Rui Santos");
  const FRED = died("Fred Phelps", "Topeka");
  await asks(
    await mindOf([NATHAN, FRED, MARIA, died("Robert the Bruce", "Cardross")]),
    [
      ["Who is the father of Nathan Phelps?", NATHAN[1]],
      ["Who is the father of Maria Santos?", MARIA[1]],
      ["Where was the place of death of Nathan Phelps's father?", FRED[1]],
      ["Who is the father of Nathan Santos?", ""],
    ],
  );
});

test("190.47 what the memory varies at a place is what is asked there", async () => {
  const idioms = [
    ["belum beranak sudah berbesan", "membahagi untung yang belum di tangan"],
    ["air muka", "wajah seseorang"],
    ["buah tangan", "hadiah dari perjalanan"],
    ["panjang tangan", "suka mencuri"],
  ];
  const means = (x) => `Apakah maksud "${x}"?`;
  const words = [
    ["found nowhere in this world", "otherworldly"],
    ["that no eye can see", "invisible"],
    ["living for only a day", "ephemeral"],
  ];
  const word = (x) => `Give one word for the phrase: ${x}`;
  const m = await mindOf([
    ...idioms.map(([x, a]) => [means(x), a]),
    ...words.map(([x, a]) => [word(x), a]),
    [
      "Explain how photosynthesis turns sunlight into energy.",
      "By photosynthesis plants store light as sugar.",
    ],
    [
      "Explain how neighborhood watches keep a street safe.",
      "Neighborhood watches put more eyes on a street.",
    ],
    [
      "Explain how glaciers carve a valley.",
      "The glaciers grind the rock they slide on.",
    ],
  ]);
  await asks(m, [
    ...idioms.map(([x, a]) => [means(x), a]),
    [means("belum tentu hilir mudiknya"), ""],
    [word("too great to be imagined"), ""],
    // What is named whole is that thing, whatever is written beside it.
    [
      "Explain how photosynthesis works.",
      "By photosynthesis plants store light as sugar.",
    ],
  ]);
  await m.store.close();
});

test("190.48 what is told of one thing answers no question of another, nor another question of it", async () => {
  const facts = [
    ["performer", "Hands", "Mike Perry"],
    ["performer", "Blue Rain", "Nora Quist"],
    ["director", "Third Street", "Otto Kemp"],
    ["director", "Pale Harbour", "Lena Voss"],
    ["spouse", "Bess Taffel", "Robert Boyle"],
    ["spouse", "Adele of Paris", "Louis Horn"],
    ["date of death", "Ismael Rodríguez", "7 August 2004"],
    ["date of birth", "Carl Benz", "25 November 1844"],
    ["date of birth", "Nora Quist", "3 May 1901"],
    ["date of birth", "Otto Kemp", "9 June 1870"],
  ];
  const said = ([r, x, y]) => `The ${r} of ${x} is ${y}.`;
  const m = await mindOf([
    ...facts.flatMap((f) => [[`${f[1]} ${f[0]}`, said(f)], [f[1], said(f)]]),
    ["What is the capital of Jordan?", "Amman"],
    ["What is the capital of Laos?", "Vientiane"],
  ]);
  await asks(m, [
    ...facts.map((f) => [`What is the ${f[0]} of ${f[1]}?`, said(f)]),
    // Another's name that starts as one told of.
    ["What is the date of birth of Ismael Moreno?", ""],
  ]);
  await m.store.close();
});

test("190.49 a relation told of others and not of this thing is owed, not answered with what it was told", async () => {
  const syllables = [..."bcdfghjklmnpqrstvwxz"]
    .flatMap((c) => [..."aeiou"].map((v) => c + v));
  // The thing stands first in the context that asks of it, or last.
  for (const opens of [true, false]) {
    for (let seed of [5, 77, 123]) {
      const drawn = (n) => {
        seed = Number((BigInt(seed) * 1103515245n + 12345n) % 2147483648n);
        return Math.floor(seed / 65536) % n;
      };
      const word = (k) =>
        Array.from(
          { length: k },
          () =>
            syllables[drawn(syllables.length)] + "bdfgklmnprstvz"[drawn(14)],
        ).join("");
      const used = new Set();
      const name = () => {
        const n = [word(2), word(3)]
          .map((s) => s[0].toUpperCase() + s.slice(1)).join(" ");
        return used.has(n) ? name() : (used.add(n), n);
      };
      const said = (s, r, o) => `The ${r} of ${s} is ${o}.`;
      const deposits = [];
      const tell = (s, r, o) =>
        deposits.push(
          [opens ? `${s} ${r}` : `${r} ${s}`, said(s, r, o)],
          [s, said(s, r, o)],
        );
      // Three relations that share a part.  Each thing is told two of them, is
      // itself what a work was told in a relation of its own, and what it is told
      // is a thing too, told a relation that opens as the one it was not.
      const shared = word(3), own = word(3);
      const relations = [0, 1, 2].map(() => `${word(3)} of ${shared}`);
      const opening = relations.map((r) => r.slice(0, 5) + word(2));
      const things = Array.from({ length: 36 }, name), told = new Map();
      things.forEach((s, i) =>
        relations.forEach((r, j) => {
          if (i % 3 === j) return;
          const o = name();
          told.set(`${s} ${r}`, said(s, r, o));
          tell(s, r, o);
          if (i % 7 === 0) tell(o, opening[i % 3], name());
        })
      );
      const works = things.map((s) => {
        const w = name();
        tell(w, own, s);
        return w;
      });
      // One relation is asked alone too, of nobody.
      deposits.push([`${relations[0]}?`, "Tell me your name first."]);
      // What only opens a question is no relation, however many it is asked of.
      for (let i = 0; i < 12; i++) {
        const z = name(), is = `${z} is a ${word(3)}.`;
        deposits.push([`What is ${z}?`, is], [`${z}?`, is]);
        const [s, r] = [things[i * 3], relations[1]];
        deposits.push([`What is the ${r} of ${s}?`, told.get(`${s} ${r}`)]);
      }
      const cases = [[`What is the ${relations[0]} of ${name()}?`, ""]];
      for (let i = 0; i < things.length; i += 7) {
        for (const r of relations) {
          cases.push([
            `What is the ${r} of ${things[i]}?`,
            told.get(`${things[i]} ${r}`) ?? "",
          ]);
        }
        // Nor is it told by the work's thing, which was not told it either.
        cases.push([`What is the ${relations[i % 3]} of ${works[i]}?`, ""]);
      }
      await asks(await mindOf(deposits), cases);
    }
  }
});

test("190.50 a piece of what a form says is no better reading of it", async () => {
  const kinds = [["red", "blue", "green"], ["circle", "square", "hexagon"]];
  const both = kinds[0].flatMap((a) =>
    kinds[1].map((b) => [`${a} ${b}`, `code ${a[0]}${b[0]}`])
  );
  await asks(
    await mindOf([
      ...kinds[0].map((a) => [a, "is one kind"]),
      ...kinds[1].map((b) => [b, "is another"]),
      ...both,
    ]),
    both.flatMap(([form, code]) => [
      [form.replace(" ", " then "), code],
      [form.replace(" ", " and a "), code],
    ]),
  );
});
