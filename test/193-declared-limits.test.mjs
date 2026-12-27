// 193-declared-limits.test.mjs — WHAT THE ENGINE DOES NOT TELL APART YET.
//
// Each test names one limit of the law that decides what a question asks
// (docs/architecture/licence.md, "Limits") and holds the questions known to meet
// it, with the answer they ought to get.  They are `todo`: they run and report
// what they find, and do not fail the suite.  None is a request for a rule of its
// own: a limit is lifted by a reading that holds for its whole class.  What each
// is a limit OF is enforced in the suite of its theme.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

/** The worlds of one limit: what is deposited, and what is asked of it. */
const limit = (name, worlds) =>
  test(name, { todo: "a declared limit" }, async () => {
    const missed = [];
    for (const [deposits, cases] of worlds) {
      const m = new Mind({
        seed: 7,
        store: new SQliteStore({ path: ":memory:" }),
      });
      await m.ingest(deposits);
      for (const [asked, want] of cases) {
        const said = typeof asked === "string"
          ? await m.respondText(asked)
          : `${(await m.respond(asked)).bytes ?? ""}`;
        if (said !== want) missed.push({ asked: `${asked}`, want, said });
      }
      await m.store.close();
    }
    assert.deepEqual(missed, []);
  });

// ── a relation shown once ────────────────────────────────────────────────

// Nothing in the memory varies where the question writes something else, so
// nothing shows that what stands there decides the answer.
let x = 61;
const seq = (n) =>
  Uint8Array.from(
    { length: n },
    () => (x = (x * 48271) % 0x7fffffff) >> 8 & 255,
  );
const records = Array.from({ length: 8 }, () => [seq(60), seq(12)]);
const overwritten = records.map(([q]) => {
  const hurt = q.slice();
  hurt.set(seq(6), 27);
  return [hurt, ""];
});
limit("193.1 one example of a relation shows nothing of what varies in it", [
  [[
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Japan?", "The capital of Japan is Tokyo."],
    ["What is the currency of Japan?", "The currency of Japan is the yen."],
  ], [["What is the currency of Peru?", ""]]],
  [[
    ["What is the capital city of France today?", "Paris"],
    ["Who painted the ceiling of the old chapel?", "Bartolo"],
  ], [
    ["What is the capital city of Kenya today?", ""],
    ["Which is the capital city of Kenya today?", ""],
  ]],
  [[
    ["What is the capital of Jordan?", "Amman"],
    ["Herman Weiss", "The date of birth of Herman Weiss is February 19, 1856."],
  ], [["What is the capital of Herman Willkie?", ""]]],
  [[
    ["How do I compile hello.c?", "Run gcc hello.c"],
    ["What is the capital of France?", "Paris"],
  ], [["How do I compile main.c?", ""]]],
  [[
    ["TINTA ACRILICA BRANCA 18L SUVINIL", "32091010"],
    ["What is the capital of France?", "Paris"],
  ], [["TINTA ACRILICA AZUL 18L SUVINIL", ""]]],
  [records, overwritten],
]);

// ── less than a window ───────────────────────────────────────────────────

// Two short names of the same letters but two differ by as much as one name and
// its misspelling do.
limit("193.2 a name less than a window from another is read as it, damaged", [
  [
    ["Granada", "Toledo", "Lugo", "Zamora", "Bilbao", "Huesca"].map((n, i) => [
      `¿En qué año se fundó la ciudad de ${n}?`,
      `La ciudad de ${n} se fundó en ${1100 + i}.`,
    ]),
    [["¿En qué año se fundó la ciudad de Cuenca?", ""]],
  ],
  [
    ["Тула", "Самара", "Псков", "Воронеж", "Казань", "Тверь"].map((n, i) => [
      `В каком году основан город ${n}?`,
      `Город ${n} основан в ${1100 + i} году.`,
    ]),
    ["Курск", "Рязань", "Омск"].map((
      n,
    ) => [`В каком году основан город ${n}?`, ""]),
  ],
  [
    ["中国", "ペルー", "イタリア", "トルコ", "カナダ", "ドイツ"].map((n, i) => [
      `${n}の首都はどこですか？`,
      `${n}の首都は第${i}市です。`,
    ]),
    [["ケニアの首都はどこですか？", ""]],
  ],
  [[
    ["The kettle is made of copper", "copper"],
    ["The ladder is made of oak", "oak"],
    ["The basket is made of tin", "tin"],
  ], [["What is the bucket made of?", ""]]],
  [[
    ["Когда основан музей Ненело?", "Барлотан Гелфа"],
    ["Когда основан музей Геллин?", "Кенкенгел Пару"],
    ["Когда основан музей Папа?", "Вифа Кенмир"],
    ["Кто управляет портом Барпа?", "Дурвитан Нефа"],
    ["Кто управляет портом Зогел?", "Зодурне Танви"],
    ["Какая река течёт через Фару?", "Гелпа Солдур"],
    ["Какая река течёт через Лосол?", "Панеру Таннело"],
  ], [
    ["кто управляет портом Визокен?", ""],
    ["какая река течёт через Линбарру?", ""],
  ]],
  [[
    ["Ποιος κυβερνά το νησί Τανμιρ;", "Νεβαρ Σολμιρ"],
    ["Τι παράγει η πόλη Βαρταν;", "Νεμιρ Τανμιρδουρ"],
    ["Πότε χτίστηκε ο ναός Βαρταν;", "Σολβι Σολταν"],
  ], [["Ποιος κυβερνά το νησί Βαρταν;", ""]]],
]);

// Shorter than a window, a part is chance out of its order or place.
const answers = (first, second, joints) => [
  ...first.map((p) => [p, "is one kind"]),
  ...second.map((p) => [p, "is another"]),
  ...joints,
];
limit("193.3 a part shorter than a window is not found out of its place", [
  [
    answers(["red", "blue"], ["circle", "square"], [
      ["red circle", "code alpha"],
      ["red square", "code beta"],
      ["blue circle", "code gamma"],
    ]),
    [["red then circle", "code alpha"]],
  ],
  [
    answers(["红", "蓝"], ["圆", "方"], [
      ["红圆", "code one"],
      ["红方", "code two"],
      ["蓝圆", "code three"],
    ]),
    [["红的圆", "code one"], ["蓝和圆", "code three"]],
  ],
  [[
    ["What is the capital of France?", "Paris"],
    ["What is the capital of Spain?", "Madrid"],
    ["What is the capital of Italy?", "Rome"],
    ["What is the capital of Norway?", "Oslo"],
    ["Tell me the king from France", "king fact number 4."],
    ["Tell me the flag from France", "flag fact number 4."],
  ], [["France, what is the capital?", "Paris"]]],
  [[
    ["Who governs Ritokri?", "Palquotok"],
    ["Who governs Nequogor?", "Hambane"],
    ["Who governs Lirifal?", "Gorbriquo"],
  ], [["Lirifal, who governs it?", "Gorbriquo"]]],
  [[
    ["Who wrote Belve", "Belve was written by Kabel"],
    ["Kabel", "Kabel was born in Tanmo"],
    ["Who wrote Dorta", "Dorta was written by Tanbel"],
    ["Tanbel", "Tanbel was born in Vegol"],
    ["Who wrote Mope", "Mope was written by Moriri"],
    ["What is the capital of Sobelve", "The capital of Sobelve is Mirbel"],
    ["Mirbel", "Mirbel is famous for the Fenveve tower"],
  ], [["Where was the writer of Belve born", "Kabel was born in Tanmo"]]],
  [[
    ["The kettle is made of copper", "Copper it is, says Ann"],
    ["The ladder is made of oak", "Oak it is, says Ann"],
    ["The basket is made of tin", "Tin it is, says Ann"],
  ], [["What is the kettle made of?", "Copper it is, says Ann"]]],
]);

// ── part of a name ───────────────────────────────────────────────────────

const TOLD = [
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
const said = ([r, n, v]) => `The ${r} of ${n} is ${v}.`;
const told = [
  ...TOLD.flatMap((f) => [[`${f[1]} ${f[0]}`, said(f)], [f[1], said(f)]]),
  ["What is the capital of Jordan?", "Amman"],
  ["What is the capital of Laos?", "Vientiane"],
];
const born = (n, d) => `The date of birth of ${n} is ${d}.`;
limit("193.4 part of a name is as much of its own name as of another's", [
  [[
    ["Karl von Habsburg", "The father of Karl von Habsburg is Otto."],
    ["Rothesay Castle", "The director of Rothesay Castle is Bruce Mann."],
  ], [["Tell me about Habsburg", "The father of Karl von Habsburg is Otto."]]],
  [[
    ["Karl von Habsburg", "The father of Karl von Habsburg is Otto."],
    ["Rothesay Castle", "The director of Rothesay Castle is Bruce Mann."],
    ["Gabriela von Habsburg", "The mother of Gabriela von Habsburg is Regina."],
  ], [[
    "Who is the father of Habsburg?",
    "The father of Karl von Habsburg is Otto.",
  ]]],
  [told, [["What is the spouse of Bess?", said(TOLD[4])]]],
  [
    [
      ["Herman Weiss", "February 19, 1856"],
      ["Anna Bell", "May 2, 1901"],
      ["Otto Kern", "June 3, 1870"],
    ].flatMap(([n, d]) => [[n, born(n, d)], [
      `${n} date of birth`,
      born(n, d),
    ]]),
    [["What is the father of Philip Herman Willkie?", ""]],
  ],
]);

// ── a relation only facts tell ───────────────────────────────────────────

// Nobody asked in the relation's words: that it is told of others stands in what
// followed them, and the question is read by the forms alone.
const grew = (n, t) => `${n} grew up in ${t}.`;
const raised = (n, t) => `${n} wuchs in ${t} auf.`;
limit("193.5 a relation told only in facts is not missed in the one asked", [
  [[
    ["Who painted the ceiling of Norwick?", "Alan Reeve"],
    ["Alan Reeve", grew("Alan Reeve", "Dover")],
    ["Who painted the ceiling of Tilbury?", "Rosa Quinn"],
    ["Rosa Quinn", grew("Rosa Quinn", "Leeds")],
    ["Who painted the ceiling of Harlow?", "June Park"],
  ], [[
    "Where did the person who painted the ceiling of Harlow grow up?",
    "",
  ]]],
  [[
    ["Who governs Ritokri?", "Palquotok"],
    ["Palquotok", grew("Palquotok", "Vungor")],
    ["Who governs Nequogor?", "Hambane"],
    ["Hambane", grew("Hambane", "Quomi")],
    ["Who governs Lirifal?", "Gorbriquo"],
  ], [["Where did the governor of Lirifal grow up?", ""]]],
  [[
    ["Хто керує містом Бахамгор?", "Рибасед"],
    ["Рибасед", "Рибасед виріс у місті Лифал."],
    ["Хто керує містом Лирифал?", "Седседвун"],
    ["Седседвун", "Седседвун виріс у місті Кохам."],
    ["Хто керує містом Токтесли?", "Фалгорли"],
  ], [["Де виріс керівник міста Токтесли?", ""]]],
  [[
    [
      "Wer entwarf die Brücke Genstein?",
      "Ötergen entwarf die Brücke Genstein.",
    ],
    ...[
      ["Achgenbür", "Öterschlschl"],
      ["Genöterwä", "Ngengen"],
      ["Gentüstein", "Steinruck"],
      ["Wätü", "Mölöter"],
      ["Öterngenzau", "Heimmölstein"],
      ["Öterstein", "Achngentü"],
      ["Heimwäruck", "Tütüöter"],
      ["Steinzau", "Bürbürstein"],
      ["Ötergen", "Tümöl"],
      ["Tüngen", "Bürschl"],
      ["Ldorftüöter", "Büröterruck"],
      ["Bürzauöter", "Tübürruck"],
    ].map(([n, t]) => [n, raised(n, t)]),
  ], [[
    "Wo wuchs der auf, der die Brücke Genstein entwarf?",
    raised("Ötergen", "Tümöl"),
  ]]],
  [
    [
      ["Hans Steinhoff", "director", "The Paw"],
      ["Burt Reynolds", "director", "Sharky's Machine"],
      ["Albert Parker", "director", "Late Extra"],
      ["Mehboob Khan", "director", "Watan"],
      ["Erik Lund", "director", "Forbidden Love"],
      ["American", "country of citizenship", "Burt Reynolds"],
    ].flatMap(([v, r, n]) => [
      [`${n} ${r}`, `The ${r} of ${n} is ${v}.`],
      [n, `The ${r} of ${n} is ${v}.`],
    ]),
    [["Who is the director of Burt Reynolds?", ""]],
  ],
  [told, [["What is the director of Hands?", ""]]],
]);

// ── two things at once ───────────────────────────────────────────────────

const famous = (e, v) => [e, `${e} is famous for the ${v}`];
limit("193.6 two things a question joins as one fact would are read as one", [
  [[
    famous("Difoce", "Panalwa harbor"),
    famous("Zotel", "Xegonha castle"),
    famous("Guquidi", "Numo library"),
    famous("Diquidi", "Papa tower"),
    famous("Pamarwa", "Zoquigu market"),
  ], [[
    "Guquidi and the Papa tower",
    "Guquidi is famous for the Numo libraryDiquidi is famous for the Papa tower",
  ]]],
]);

const built = (p, s) => [
  `Who built the ${s} bridge?`,
  `${p} built the ${s} bridge.`,
];
limit("193.7 a chain that breaks takes the topic beside it along", [
  [[
    built("Yarfen", "Quinlom"),
    built("Delzin", "Bazin"),
    built("Vorzin", "Rusfen"),
    built("Rushul", "Fenwel"),
    built("Stentav", "Jinlom"),
    ...["Vorzin", "Rushul", "Stentav"].map((p, i) => [
      `When did ${p} die?`,
      `${p} died in ${1830 + 9 * i}.`,
    ]),
  ], [[
    "When did the one who built the Bazin bridge die? " +
    "Who built the Rusfen bridge?",
    "Vorzin built the Rusfen bridge.",
  ]]],
]);

limit("193.8 two slips side by side leave no part between them", [
  [[
    ["What is the capital of France?", "The capital of France is Paris."],
    ["What is the capital of Germany?", "The capital of Germany is Berlin."],
    ["What is the capital of Japan?", "The capital of Japan is Tokyo."],
    ["Who wrote Hamlet?", "Hamlet was written by William Shakespeare."],
    ["Who wrote Faust?", "Faust was written by Goethe."],
  ], [[
    "What is the capital of Germnay and who wrote Hamlt?",
    "The capital of Germany is Berlin.Hamlet was written by William Shakespeare.",
  ]]],
]);

// The index proposes no form that says ` oldest` of anything else, so nothing
// stands against reading `old` for `larg`.
limit("193.9 a rival nobody proposes contests nothing", [
  [[
    [
      "What is the largest planet in our solar system?",
      "The largest planet is Jupiter.",
    ],
    [
      "What is the biggest ocean on Earth?",
      "The biggest ocean is the Pacific.",
    ],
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
    [
      "What is the largest lake in Africa?",
      "The largest lake is Lake Victoria.",
    ],
    ["What is the oldest city in Syria?", "The oldest city is Damascus."],
  ], [["What is the oldest planet in our solar system?", ""]]],
]);
