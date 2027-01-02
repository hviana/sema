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
//   197.4 the chains a question makes do not multiply with the facts told;
//   197.5 what its steps explain is weighed as it was priced, however common it is;
//   197.6 what is said is what the steps declared lead to, and nothing else;
//   197.7 several derivations say what they lead to together, each fact once;
//   197.8 what one does to the bytes it is given is done to no one else's;
//   197.9 what its steps leave asked is owed by it as by any other.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultMechanisms, Mind } from "../dist/src/index.js";
import { PASS } from "../dist/src/mind/graph-search.js";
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

// In a store of any size what asks for a fact (`director`) is written everywhere, and
// of a candidate that only holds it explains nothing.  A step that was checked was
// asked by it: dropped there, the reading of two things lost to one that tells half.
test("197.5 what its steps explain is weighed as it was priced, however common it is", async () => {
  const many = Array.from({ length: 150 }, (_, i) => [
    ...told(name(4000 + i), "maker", name(5000 + i)),
    ...told(name(5000 + i), "birthplace", name(6000 + i)),
    // Talk, which writes what asks for a fact and asks for none.
    [
      name(7000 + i),
      `${name(8000 + i)} and all have the makers from one birthplace?`,
    ],
  ]).flat();
  const priced = [], weighed = [];
  const watched = {
    ...readingMechanism,
    run: async (ctx, query, pre) => {
      const results = await readingMechanism.run(ctx, query, pre);
      for (const { accounted, moves } of results) {
        const by = new Uint8Array(query.length);
        for (const [s, e] of accounted) by.fill(1, s, e);
        priced.push(moves + PASS * by.filter((b) => b === 0).length);
      }
      return results;
    },
  };
  const mind = await mindOf(inItsPlace(watched), [...FACTS, ...many]);
  for (const [i, { work }] of WORKS.slice(0, 8).entries()) {
    const other = WORKS[i + 8].work;
    for (
      const q of [
        `Who is the maker of ${work} and ${other}?`,
        `Do both works: ${work} and ${other} have the makers from one birthplace?`,
        `Is it so that ${work} and ${other} had one maker?`,
      ]
    ) {
      const from = priced.length;
      await mind.respondText(q, (s) => {
        if (s.mechanism.at(-1) !== "decideGrounding") return;
        weighed.push(
          ...s.data.candidates.filter((c) => c.provenance === "reading")
            .map(({ weight }) => ({ q, weight, of: priced.slice(from) })),
        );
      });
    }
  }
  await mind.store.close();
  assert.ok(weighed.length >= 16);
  for (const { q, weight, of } of weighed) {
    assert.ok(of.includes(weight), `${q} ${weight} of ${of}`);
  }
});

/** The reading's results as `change` makes them: the only mechanism of its mind. */
const changed = (change) => {
  const counted = { offered: 0, refused: 0 };
  const mechanism = {
    name: "changed",
    provenance: "changed",
    floor: readingMechanism.floor,
    run: async (ctx, query, pre) => {
      const results = await readingMechanism.run(ctx, query, pre);
      const read = (id) => ctx.store.bytes(id);
      return results.flatMap((r) => {
        const made = change(r, read);
        if (made === null) return [];
        counted.offered++;
        return [{ ...r, ...made }];
      });
    },
  };
  const watch = (s) => {
    if (s.mechanism.at(-1) === "stepNotTaken") counted.refused++;
  };
  return { mechanism, counted, watch };
};

const bytesOf = (...parts) => new Uint8Array(Buffer.concat(parts));

// Steps that stand say nothing of bytes that are not theirs: what a mechanism says
// beside them is as unfounded as what it would say with none.
test("197.6 what is said is what the steps declared lead to, and nothing else", async () => {
  const other = Buffer.from(FACTS.at(-1)[1]), W = 4;
  const ends = ({ steps }, read) => steps.map((d) => read(d.at(-1).fact));
  const several = (make) => (r, read) => {
    const facts = ends(r, read);
    return facts.length < 2 ? null : make(r, facts);
  };
  const wrong = {
    "another fact": () => ({ bytes: other }),
    "nothing but a piece": ({ bytes }) => ({ bytes: bytes.subarray(0, -W) }),
    "one byte of it": ({ bytes }) => {
      const made = bytes.slice();
      made[made.length >> 1] ^= 1;
      return { bytes: made };
    },
    "more after it": ({ bytes }) => ({ bytes: bytesOf(bytes, other) }),
    "more before it": ({ bytes }) => ({ bytes: bytesOf(other, bytes) }),
    "one byte more": ({ bytes }) => ({
      bytes: bytesOf(bytes, Buffer.from(" ")),
    }),
    "it twice": ({ bytes }) => ({ bytes: bytesOf(bytes, bytes) }),
    "a step before the last": ({ steps }, read) =>
      steps[0].length < 2 ? null : { bytes: read(steps[0][0].fact) },
    "one of several": several((_r, [one]) => ({ bytes: one })),
    "several in another order": several((r, facts) => ({
      bytes: bytesOf(...facts.toReversed()),
    })),
    "more between two": several(({ bytes }, [one]) => ({
      bytes: bytesOf(one, other, bytes.subarray(one.length)),
    })),
    "one its steps leave out": several(({ steps }) => ({
      steps: steps.slice(1),
    })),
  };
  for (const [what, change] of Object.entries(wrong)) {
    const { mechanism, counted, watch } = changed(change);
    const mind = await mindOf([() => mechanism]);
    for (const q of QUESTIONS.slice(0, 21)) {
      const said = await mind.respondText(q, watch);
      assert.equal(counted.refused, counted.offered, `${what}: ${q} ${said}`);
    }
    assert.ok(counted.offered >= 3, `${what}: offered ${counted.offered}`);
    await mind.store.close();
  }
});

// The same check refuses nothing of what does follow: chains side by side, in the
// order asked, two that end in one fact, and what the question states left unsaid.
test("197.7 several derivations say what they lead to together, each fact once", async () => {
  const { mechanism, counted, watch } = changed((r) => ({
    bytes: r.bytes.slice(),
    steps: r.steps.map((d) => d.map((step) => ({ ...step }))),
  }));
  const shared = [name(900), name(901), name(902), name(903)];
  const [a, b, maker, town] = shared;
  const facts = [
    ...FACTS,
    ...told(a, "maker", maker),
    ...told(b, "maker", maker),
    ...told(maker, "birthplace", town),
  ];
  const mind = await mindOf([() => mechanism], facts);
  const says = async (q) => await mind.respondText(q, watch);
  const many = (said) => said.split("The ").length - 1;
  for (const [i, one] of WORKS.slice(0, 6).entries()) {
    const two = WORKS[i + 8];
    const first = await says(
      `Who is the maker of ${one.work} and ${two.work}?`,
    );
    const makers = [one, two].map((w) =>
      `The maker of ${w.work} is ${w.maker}.`
    );
    assert.ok(makers.every((m) => first.includes(m)), first);
    assert.ok(first.indexOf(makers[0]) < first.indexOf(makers[1]), first);
    // Stated by the question, a fact is not said again.
    const next = await says(
      `${makers[0]} What is the birthplace of ${one.maker}?`,
    );
    assert.equal(next, `The birthplace of ${one.maker} is ${one.town}.`);
  }
  const once = await says(
    `What is the birthplace of the maker of ${a} and ${b}?`,
  );
  assert.equal(many(once), 1, once);
  assert.ok(once.includes(town), once);
  assert.ok(counted.offered > 12);
  assert.equal(counted.refused, 0);
  await mind.store.close();
});

// What derivations say is told once a response, to all who ask: the bytes handed out
// are the asker's own, and what is done to them changes neither what the judgement
// holds them to nor what another is told.
test("197.8 what one does to the bytes it is given is done to no one else's", async () => {
  const { mechanism, counted, watch } = changed((r) => {
    r.bytes[0] ^= 1;
    return {};
  });
  const alone = await mindOf([() => mechanism]);
  for (const q of QUESTIONS.slice(0, 21)) {
    assert.equal(counted.refused, counted.offered, q);
    await alone.respondText(q, watch);
  }
  assert.ok(counted.offered > 12);
  assert.equal(counted.refused, counted.offered);
  await alone.store.close();
  // Before the reading or after it, it leaves what the reading says as it was.
  const [whole, before, after] = await Promise.all([
    mindOf(defaultMechanisms),
    mindOf(inItsPlace(mechanism, readingMechanism)),
    mindOf(inItsPlace(readingMechanism, mechanism)),
  ]);
  for (const q of QUESTIONS.slice(0, 21)) {
    const said = await whole.respondText(q);
    assert.equal(await before.respondText(q), said, q);
    assert.equal(await after.respondText(q), said, q);
  }
  await Promise.all([whole, before, after].map((m) => m.store.close()));
});

// A question goes on past what its steps tell, in words one thing alone was ever
// asked in: what they ask is known to be asked and not known what.  The fact the
// steps end in is where the question starts, and no answer to it.  Two things asked
// so show what is asked, and none that anything is.  (They are worded in less than the
// things they ask of say: else one alone is read as the question itself, test/193.1.)
test("197.9 what its steps leave asked is owed by it as by any other", async () => {
  const WAYS = [["zu gar", "mefil"], ["sobi la", "tur neva"], [
    "kalo ri",
    "tupe",
  ]];
  for (const [i, [open, close]] of WAYS.entries()) {
    const ask = (x) => `${open} ${x} ${close}?`;
    const { work, maker, town } = WORKS[i];
    const first = `The maker of ${work} is ${maker}.`;
    const last = `The birthplace of ${maker} is ${town}.`;
    for (const [met, expected] of [[0, first], [1, ""], [2, last]]) {
      const mind = await mindOf(undefined, [
        ...FACTS,
        ...WORKS.slice(8, 8 + met).map((w) => [
          ask(w.maker),
          `The birthplace of ${w.maker} is ${w.town}.`,
        ]),
      ]);
      assert.equal(
        await mind.respondText(ask(`the maker of ${work}`)),
        expected,
        `${met} met, ${open} · ${close}`,
      );
      await mind.store.close();
    }
  }
});
