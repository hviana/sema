// 195-a-step-is-taken-by-every-part.test.mjs — what a question names next of an
// answer it names of every part the answer tells side by side, and what the
// parts lead to is composed as the answer composed them.
//
//   195.1 each part of two or three is told, at every step of the chain,
//         whatever joins them;
//   195.2 what is composed may be learnt whole, and leads on where the question
//         names that step too;
//   195.3 nothing is taken from the parts that the question does not name;
//   195.4 a thing told of a part is no part, and one the memory tells nothing of
//         keeps no other from its step.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const PEOPLE = [
  ["Mira Osk", "Bergen", "Norway"],
  ["Tomas Vell", "Graz", "Austria"],
  ["Otto Quill", "Dover", "England"],
  ["Sara Lind", "Malmo", "Sweden"],
];
const born = (p) => `What is the place of birth of the director of ${p}?`;
const land = (p) =>
  `What is the country of the place of birth of the director of ${p}?`;

/** Each thing and each relation of it lead to the fact, a value or a sentence. */
async function taught(films, { said = (_r, _s, v) => v, more = [] } = {}) {
  const told = (s, r, v) => [[`${s} ${r}`, said(r, s, v)], [s, said(r, s, v)]];
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ...films.flatMap(([f, d]) => told(f, "director", d)),
    ...PEOPLE.flatMap(([p, town, country]) => [
      ...told(p, "place of birth", town),
      ...told(town, "country", country),
    ]),
    ...more,
  ]);
  return m;
}

test("195.1 every part of an answer takes the step the question names", async () => {
  for (const and of [" and ", " & ", ", ", " и "]) {
    const m = await taught([
      ["Red Harbour", ["Mira Osk", "Tomas Vell"].join(and)],
      ["Night Ferry", ["Otto Quill", "Mira Osk", "Sara Lind"].join(and)],
    ]);
    for (
      const [film, towns, countries] of [
        ["Red Harbour", ["Bergen", "Graz"], ["Norway", "Austria"]],
        ["Night Ferry", ["Dover", "Bergen", "Malmo"], [
          "England",
          "Norway",
          "Sweden",
        ]],
      ]
    ) {
      assert.equal(await m.respondText(born(film)), towns.join(and));
      assert.equal(await m.respondText(land(film)), countries.join(and));
    }
    await m.store.close();
  }
  // Facts told in sentences are taken the same way.
  const m = await taught([["Red Harbour", "Mira Osk and Tomas Vell"]], {
    said: (r, s, v) => `The ${r} of ${s} is ${v}.`,
  });
  assert.equal(
    await m.respondText(land("Red Harbour")),
    "The country of Bergen is Norway. and The country of Graz is Austria.",
  );
  await m.store.close();
});

test("195.2 what the parts compose leads on where the question names it", async () => {
  const m = await taught([["Red Harbour", "Mira Osk and Tomas Vell"]], {
    more: [
      ["Bergen and Graz distance", "1500 km"],
      ["Bergen and Graz", "1500 km"],
      ["Bergen and Graz", "two towns"],
    ],
  });
  assert.equal(await m.respondText(born("Red Harbour")), "Bergen and Graz");
  assert.equal(
    await m.respondText(
      "What is the distance between the place of birth of the director of Red Harbour?",
    ),
    "1500 km",
  );
  await m.store.close();
});

test("195.3 no step is taken from the parts that nobody asked", async () => {
  const m = await taught([["Red Harbour", "Mira Osk and Tomas Vell"]], {
    more: [
      ["seed", "alpha bravo"],
      ["alpha", "red"],
      ["bravo", "blue"],
      ["red blue", "the end"],
      ["Bergen and Graz", "two towns"],
    ],
  });
  assert.equal(await m.respondText("seed"), "alpha bravo");
  assert.equal(
    await m.respondText("Who is the director of Red Harbour?"),
    "Mira Osk and Tomas Vell",
  );
  assert.equal(await m.respondText(born("Red Harbour")), "Bergen and Graz");
  await m.store.close();
});

test("195.4 what is told of a part is no part, and an unknown one stops none", async () => {
  const m = await taught([
    ["Pale Moon", "Otto Quill, once a pupil of Mira Osk"],
    ["Low Tide", "Nils Hagen and Mira Osk and Tomas Vell"],
  ]);
  assert.equal(await m.respondText(born("Pale Moon")), "Dover");
  assert.equal(await m.respondText(born("Low Tide")), "Bergen and Graz");
  await m.store.close();
});
