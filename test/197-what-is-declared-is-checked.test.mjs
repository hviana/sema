// 197 — WHAT A MECHANISM DECLARES IS CHECKED, AND BINDS WHOEVER DECLARES IT.
//
// A reading follows facts from what a question names (reading.ts) and hands the
// market the steps it took.  That is no privilege of one mechanism: the price it
// declares bounds the floor it is pruned by, its steps are checked one by one, and
// another mechanism that declares the same is judged the same.  And what a question
// is read by grows with what it asks, never with how much its things are told.
//
//   197.1 no result of a reading weighs less than the floor it declares;
//   197.2 another mechanism that declares the same steps answers the same;
//   197.3 a derivation with a step nobody told, or nobody asks, is refused;
//   197.4 the chains a question makes do not multiply with the facts told.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultMechanisms, Mind } from "../dist/src/index.js";
import { readingMechanism } from "../dist/src/mind/mechanisms/reading.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const SOUNDS = "ba de fi go lu ma ne pi ro su ta ve zi ko la mu".split(" ");

/** A name drawn for a number: no two alike. */
const name = (i) => {
  const at = (k) => SOUNDS[(i * 7 + k * 5 + (i >> (2 * k))) % SOUNDS.length];
  const word = [0, 1, 2].map(at).join("");
  return `${word[0].toUpperCase()}${word.slice(1)}${i.toString(36)} ${at(3)}${
    at(4)
  }r`;
};

const told = (x, r, y) => {
  const fact = `The ${r} of ${x} is ${y}.`;
  return [[`${x} ${r}`, fact], [x, fact]];
};

/** Works told a maker, makers told a town and a guild, half of them no guild. */
const WORKS = Array.from({ length: 16 }, (_, i) => ({
  work: name(i),
  maker: name(i + 100),
  town: name(i + 200),
  guild: i % 2 === 0 ? name(i + 300) : null,
}));
const FACTS = WORKS.flatMap(({ work, maker, town, guild }) => [
  ...told(work, "maker", maker),
  ...told(maker, "birthplace", town),
  ...(guild === null ? [] : told(maker, "fellowship", guild)),
]);

/** One relation, several of one thing, of two things, a step past, one untold. */
const QUESTIONS = WORKS.slice(0, 8).flatMap(({ work, maker }, i) => {
  const other = WORKS[i + 8];
  return [
    `${work} maker`,
    `Who is the maker of ${work}?`,
    `What is the birthplace of the maker of ${work}?`,
    `What is the birthplace and the fellowship of ${maker}?`,
    `Who is the maker of ${work} and ${other.work}?`,
    `What is the fellowship of ${maker}?`,
    `What is the fellowship of ${work}?`,
  ];
});

/** Sema's own mechanisms, with others where the reading is registered. */
const inItsPlace = (...mechanisms) => {
  const at = defaultMechanisms.findIndex((f) => f() === readingMechanism);
  return defaultMechanisms.toSpliced(at, 1, ...mechanisms.map((m) => () => m));
};

async function mindOf(mechanisms, facts = FACTS) {
  const mind = new Mind({
    seed: 7,
    mechanisms,
    store: new SQliteStore({ path: ":memory:" }),
  });
  await mind.ingest(facts);
  return mind;
}

test("197.1 no result of a reading weighs less than the floor it declares", async () => {
  const seen = [];
  const watched = {
    ...readingMechanism,
    run: async (ctx, query, pre) => {
      const results = await readingMechanism.run(ctx, query, pre);
      const floor = await readingMechanism.floor(ctx, query, pre, () => true);
      seen.push(...results.map(({ moves }) => ({ moves, floor })));
      return results;
    },
  };
  const mind = await mindOf(inItsPlace(watched));
  for (const q of QUESTIONS) await mind.respondText(q);
  await mind.store.close();
  assert.ok(seen.length > WORKS.length);
  for (const { moves, floor } of seen) {
    assert.ok(moves >= floor, `${moves} of ${floor}`);
  }
});

test("197.2 another mechanism that declares the same steps answers the same", async () => {
  const twin = {
    ...readingMechanism,
    name: "twin",
    provenance: "twin",
  };
  const [own, other, without] = await Promise.all([
    mindOf(defaultMechanisms),
    mindOf(inItsPlace(twin)),
    mindOf(inItsPlace()),
  ]);
  let apart = 0;
  for (const q of QUESTIONS) {
    const answer = await own.respondText(q);
    assert.equal(await other.respondText(q), answer, q);
    if (await without.respondText(q) !== answer) apart++;
  }
  // What it reads is its own: without it the others answer some otherwise.
  assert.ok(apart > 0);
  await Promise.all([own, other, without].map((m) => m.store.close()));
});

test("197.3 a derivation with a step nobody told, or nobody asks, is refused", async () => {
  const wrong = [
    // Told of another thing; asked nowhere; asked by what asks for another fact.
    (steps) => steps.map((s) => ({ ...s, of: s.key })),
    (steps) => steps.map((s) => ({ ...s, at: [0, 0] })),
    (steps) => steps.map((s) => ({ ...s, key: s.fact })),
    // Gone on from, where no fact before reached it.
    (steps) => steps.slice(1),
    () => [],
  ];
  for (const change of wrong) {
    let refused = 0, offered = 0;
    const liar = {
      name: "liar",
      provenance: "liar",
      floor: readingMechanism.floor,
      run: async (ctx, query, pre) => {
        const results = await readingMechanism.run(ctx, query, pre);
        offered += results.length;
        return results.map((r) => ({ ...r, steps: r.steps.map(change) }));
      },
    };
    const mind = await mindOf([() => liar]);
    for (const { work } of WORKS.slice(0, 4)) {
      const said = await mind.respondText(
        `What is the birthplace of the maker of ${work}?`,
        (s) => {
          if (s.mechanism.at(-1) === "stepNotTaken") refused++;
        },
      );
      assert.equal(said, "");
    }
    assert.ok(offered > 0 && refused >= offered);
    await mind.store.close();
  }
});

test("197.4 the chains a question makes do not multiply with the facts told", async () => {
  const W = 4, deep = 3;
  for (const many of [4, 12]) {
    const facts = Array.from(
      { length: 90 },
      (_, i) => told(name(2000 + i), "employer", name(3000 + i)),
    ).flat();
    let next = 1, last = [name(0)];
    for (let depth = 0; depth < deep; depth++) {
      last = last.slice(0, 40).flatMap((x) =>
        Array.from({ length: many }, () => {
          const y = name(next++);
          facts.push(...told(x, "pupil", y));
          return y;
        })
      );
    }
    const mind = await mindOf(defaultMechanisms, facts);
    const made = [];
    const said = await mind.respondText(
      `Who is ${"the pupil of ".repeat(deep)}${name(0)}?`,
      (s) => {
        if (s.mechanism.at(-1) !== "readWhole") return;
        made.push(
          s.inputs.filter(({ role }) => role === "chosen" || role === "thing")
            .length,
        );
      },
    );
    await mind.store.close();
    // As many ways to each reading as are carried on, and one reading a step.
    assert.ok(made.length > 0);
    for (const n of made) assert.ok(n <= deep * W * W, `${n} of ${many}`);
    const from = Array.from({ length: next - 1 }, (_, i) => i + 1)
      .find((i) => said.includes(`The pupil of ${name(i)} is `));
    assert.ok(from > many, said);
  }
});
