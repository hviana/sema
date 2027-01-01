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
//         keeps no other from its step;
//   195.5 of things asked one relation alike, the one told only another that is
//         worded in part like it is told nothing of, whichever comes first.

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

test("195.5 one that is told another relation than is asked takes no step", async () => {
  const said = (r, s, v) => `The ${r} of ${s} is ${v}.`;
  const told = (r, s, v) => [[`${s} ${r}`, said(r, s, v)], [s, said(r, s, v)]];
  const people = [
    ["Red Harbour", "Mira Osk", "March 3, 1901", "June 9, 1948"],
    ["Night Ferry", "Otto Quill", "May 12, 1913", undefined],
    ["Glass Orchard", "Tomas Vell", "August 7, 1899", "October 18, 1982"],
    ["Long Winter", "Sara Lind", "April 21, 1922", undefined],
    ["Paper Moon", "Ivo Brandt", "July 30, 1907", "January 4, 1971"],
    ["Silent Mill", "Nadia Crewe", "September 15, 1931", undefined],
    ["Copper Sky", "Hugo Pell", "February 11, 1888", "November 27, 1954"],
    ["Last Tram", "Greta Holm", "December 2, 1916", "April 6, 1999"],
  ];
  // Told a place and a country, and no date.
  const [film, person] = ["Idle Hands", "Edith Crane"];
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    ...told("director", film, person),
    ...told("place of birth", person, "Ostend"),
    ...told("country of citizenship", person, "Belgium"),
  ]);
  await m.ingest(people.flatMap(([film, person, birth, death]) => [
    ...told("director", film, person),
    ...told("date of birth", person, birth),
    ...(death === undefined ? [] : told("date of death", person, death)),
  ]));
  for (const [other, whose, birth] of people) {
    for (const both of [`${film} and ${other}`, `${other} and ${film}`]) {
      assert.equal(
        await m.respondText(
          `What is the date of birth of the director of ${both}?`,
        ),
        said("date of birth", whose, birth),
      );
    }
  }
  for (const one of people) {
    for (const two of people) {
      if (one === two) continue;
      const films = `the director of ${one[0]} and ${two[0]}?`;
      const answer = await m.respondText(
        `What is the date of death of ${films}`,
      );
      const deaths = [one, two].filter(([, , , death]) => death !== undefined);
      // What none of the two is told is no matter here.
      if (deaths.length > 0) {
        for (const [, person, , death] of deaths) {
          assert.ok(
            answer.includes(said("date of death", person, death)),
            answer,
          );
        }
        assert.ok(!answer.includes("birth"), answer);
      }
      const births = await m.respondText(
        `What is the date of birth of ${films}`,
      );
      for (const [, person, birth] of [one, two]) {
        assert.ok(
          births.includes(said("date of birth", person, birth)),
          births,
        );
      }
    }
  }
});
