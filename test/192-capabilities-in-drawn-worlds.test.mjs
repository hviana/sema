// 192-capabilities-in-drawn-worlds.test.mjs — general capabilities, each asked in
// worlds drawn from a seed: invented relations, things and ways of asking, so
// that no word, language or phrase can carry an answer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultMechanisms, Mind } from "../dist/src/index.js";
import { readingMechanism } from "../dist/src/mind/mechanisms/reading.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { rng } from "../dist/src/vec.js";

/** What draws from a seed: one of some, a chance, and words never drawn twice. */
function drawing(seed) {
  const next = rng(seed), used = new Set();
  const pick = (xs) => xs[Math.floor(next() * xs.length)];
  const word = (n) => {
    for (;;) {
      const w = Array.from(
        { length: n },
        () =>
          pick([..."bcdfgklmnprstvz"]) + pick([..."aeiou"]) +
          (next() < 0.4 ? pick([..."nrlsm"]) : ""),
      ).join("");
      if (!used.has(w)) return used.add(w), w;
    }
  };
  return { next, pick, word };
}

/** A world: relations between things, told in one wording, and a second way of
 *  asking shown for the first three things each relation is told of.  In a `wide`
 *  one the things are many, more is said in the second way, and it is asked of
 *  each thing by itself too. */
function world(seed, { wide = false } = {}) {
  const { next, word } = drawing(seed);
  const name = () => `${word(2).toUpperCase()} ${word(2)}`;
  const relations = [word(3), word(3), word(3)];
  const things = Array.from({ length: wide ? 60 : 10 }, name);
  const [a, b, c, d, e] = [word(1), word(2), word(1), word(2), word(2)];
  const ask = (r, x) => `${a} ${b} ${r} ${c} ${x}?`;
  const askOtherwise = (r, x) => `${d} ${x} ${e} ${r}?`;
  const facts = relations.flatMap((r) =>
    things.filter(() => next() < 0.7).map((x) => {
      const value = word(3);
      return { r, x, value, fact: `${r} ${c} ${x} ${b} ${value}.` };
    })
  );
  const shown = relations.flatMap((r) =>
    facts.filter((f) => f.r === r).slice(0, 3)
  );
  return {
    facts,
    unshown: facts.filter((f) => !shown.includes(f)),
    askOtherwise,
    items: [
      ...facts.map(({ r, x, fact }) => [ask(r, x), fact]),
      ...shown.map(({ r, x, fact }, i) => [
        askOtherwise(r, x),
        wide && i % 3 > 0 ? `${fact} ${word(3)} ${word(2)} ${word(3)}.` : fact,
      ]),
      ...(wide ? things : []).map((x) => [`${d} ${x}?`, `${word(3)}.`]),
    ],
  };
}

/** A world of things told of one another, by their name and by what is told of
 *  them, and a third of it `asked` besides.  The relation stands `before` the thing, or after, and
 *  all end alike (`father`, `mother`).  With `twins` a third of it is told again of another thing
 *  of that name. */
function toldWorld(
  seed,
  { before, asked = false, spelled = null, twins = false },
) {
  const { next, pick, word } = drawing(seed);
  const things = Array.from({ length: 24 }, () => `${word(2)} ${word(3)}`);
  const end = word(2), relations = [1, 2, 3].map(() => word(2) + end);
  const [a, b, c] = [word(1), word(1), word(2)];
  const of = (r, x) => before ? `${r} ${a} ${x}` : `${x} ${a} ${r}`;
  // Names how everything is asked spells, what a question opens with and a relation
  // with what stands beside it; or how it is told, a piece of a relation.
  const names = {
    asked: [c, `${before ? b : a} ${relations[0]}`],
    told: [relations[1].slice(0, -2)],
  }[spelled] ?? [];
  things.push(...names);
  const facts = things.flatMap((x) =>
    relations.filter(() => next() < 0.7).map((r) => {
      const y = pick(things.filter((t) => t !== x));
      return { r, x, y, fact: `${of(r, x)} ${b} ${y}.` };
    })
  );
  for (const { r, x, y } of twins ? facts.filter((_, i) => i % 3 === 0) : []) {
    const other = pick(things.filter((t) => t !== x && t !== y));
    facts.push({ r, x, y: other, fact: `${of(r, x)} ${b} ${other}.` });
  }
  const ask = ({ r, x }) => `${c} ${b} ${of(r, x)}?`, and = word(1);
  // What a question says between a relation and its things, and nothing told does.
  const far = `${word(3)} ${word(2)} ${word(3)}`;
  return {
    facts,
    names,
    relations,
    ask,
    askBoth: (r, { r: s, x }) => ask({ r: `${r} ${and} ${s}`, x }),
    askOfBoth: (r, x, y) =>
      `${c} ${
        (before ? [r, far, `${x} ${and} ${y}`] : [`${x} ${and} ${y}`, far, r])
          .join(" ")
      }?`,
    askOf: (r, inner) => `${c} ${b} ${of(r, of(inner.r, inner.x))}?`,
    // Asked of what the turn before told, by the relation it was told of, or by none.
    referTo: (r, s) => [
      `${c} ${b} ${of(r, s)}?`,
      `${and} ${of(r, s)}?`,
      `${and} ${r}?`,
      `${r}`,
    ],
    // What two things lead to by one relation, asked another: in the words of one
    // thing, with words nothing told between, and with the first said of each.
    askOfBothOf: (r, s, x, y) => {
      const both = `${x} ${and} ${y}`, each = `${of(s, x)} ${and} ${of(s, y)}`;
      const asked = (parts) =>
        `${(before ? parts : parts.reverse()).join(" ")}?`;
      return [
        `${c} ${b} ${of(r, of(s, both))}?`,
        asked([r, far, s, far, both]),
        before ? `${far} ${each} ${far} ${r}?` : `${far} ${r} ${far} ${each}?`,
      ];
    },
    items: [
      ...facts.flatMap(({ r, x, fact }) => [[`${x} ${r}`, fact], [x, fact]]),
      ...(asked ? facts.filter((_, i) => i % 3 === 0) : [])
        .map((f) => [ask(f), f.fact]),
      // The last word of a name, said alone in some talk.
      ...(spelled ? things.slice(0, 24) : [])
        .map((x) => [`${x.split(" ")[1]}?`, `${word(2)} ${word(2)}!`]),
    ],
  };
}

/** A world of works told who made them, and of makers told their land.  The names
 *  of the makers are long, and say most of what is told of either: a work and its
 *  maker keep one company. */
function makersWorld(seed) {
  const { pick, word } = drawing(seed);
  const [made, land, a, b] = [word(2), word(2), word(1), word(1)];
  const lands = [word(2), word(2), word(2)], what = word(2);
  const works = Array.from({ length: 12 }, () => {
    const x = word(3), y = `${word(3)} ${word(3)} ${word(3)}`;
    return {
      x,
      y,
      maker: `${made} ${a} ${x} ${b} ${y}.`,
      from: `${land} ${a} ${y} ${b} ${pick(lands)}.`,
    };
  });
  return {
    works,
    askMaker: ({ x }) => `${what} ${b} ${made} ${a} ${x}?`,
    askLand: ({ y }) => `${what} ${b} ${land} ${a} ${y}?`,
    askLandOfMaker: ({ x }) => `${what} ${b} ${land} ${a} ${made} ${a} ${x}?`,
    items: works.flatMap(({ x, y, maker, from }) => [
      [`${x} ${made}`, maker],
      [x, maker],
      [`${y} ${land}`, from],
      [y, from],
    ]),
  };
}

/** A world of things two others lead to alike, each by its own relation, and told a
 *  third of their own, which nobody asks. */
function meetingWorld(seed) {
  const { pick, word } = drawing(seed);
  const [r, s, own] = [word(3), word(3), word(2)];
  const [a, b, c, and] = [word(1), word(1), word(2), word(1)];
  const tell = (rel, x, y) => ({ rel, x, fact: `${rel} ${a} ${x} ${b} ${y}.` });
  const meetings = Array.from({ length: 12 }, (_, i) => {
    const n = 2 + i % 2,
      met = Array.from({ length: n }, () => word(n)).join(" ");
    const [one, other] = [r, s].map((rel) =>
      tell(rel, `${word(2)} ${word(3)}`, met)
    );
    return { met, one, other, its: tell(own, met, word(2)) };
  });
  return {
    meetings,
    asks: ({ one, other }) => [
      `${one.x} ${one.rel} ${and} ${other.x} ${other.rel}`,
      `${c} ${b} ${one.rel} ${a} ${one.x} ${and} ${other.rel} ${a} ${other.x}?`,
    ],
    items: meetings.flatMap(({ one, other, its }) =>
      [one, other, its].flatMap(({ rel, x, fact }) => [
        [`${x} ${rel}`, fact],
        [x, fact],
      ])
    ),
  };
}

async function inWorlds(seeds, check, kind, draw = world, mechanisms) {
  await Promise.all(seeds.map(async (seed) => {
    const w = draw(seed, kind);
    const mind = new Mind({
      seed: 7,
      mechanisms,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest(w.items);
    await check(w, async (question, turns = []) => {
      if (turns.length === 0) return mind.respondText(question);
      const talk = mind.beginConversation();
      for (const turn of turns) mind.addTurn(talk, turn);
      const { response } = await mind.respondTurnText(talk, question);
      mind.endConversation(talk);
      return response;
    });
    await mind.store.close();
  }));
}

test("192.1 a way of asking shown by some things is understood of the others", async () => {
  await inWorlds([5, 17, 40], async (w, respond) => {
    assert.ok(w.unshown.length > 5);
    for (const { r, x, fact } of w.unshown.slice(0, 6)) {
      assert.equal(await respond(w.askOtherwise(r, x)), fact);
    }
  });
});

// Among many things those that show a way of asking are not the question's
// nearest: what it writes as they do folds as theirs did, and they stand above it.
test("192.2 a way of asking shown by a few of many things is understood of the others", async () => {
  await inWorlds([5, 17, 40], async (w, respond) => {
    for (const { r, x, fact } of w.unshown.slice(0, 12)) {
      assert.equal(await respond(w.askOtherwise(r, x)), fact);
    }
  }, { wide: true });
});

// Each question is asked of its own thing with its own relation, though one
// question writes both; and the two answers are all that is said.
test("192.3 two questions in one are answered each of its own thing", async () => {
  for (const before of [true, false]) {
    await inWorlds(
      [5, 17, 40],
      async ({ facts, ask }, respond) => {
        const pairs = facts.slice(0, 12).flatMap((f, k) => {
          const g = facts[(k * 3 + 17) % facts.length];
          return f.r === g.r || new Set([f.x, f.y, g.x, g.y]).size < 4
            ? []
            : [[f, g]];
        });
        assert.ok(pairs.length > 4);
        for (const [f, g] of pairs) {
          assert.equal(await respond(`${ask(f)} ${ask(g)}`), f.fact + g.fact);
        }
      },
      { before },
      toldWorld,
    );
  }
});

// A name put for another by the company they keep makes the answer false.
test("192.4 what an answer reaches keeps its name beside what it was asked of", async () => {
  await inWorlds(
    [5, 17, 40],
    async (w, respond) => {
      for (const [k, work] of w.works.entries()) {
        assert.equal(await respond(w.askLandOfMaker(work)), work.from);
        const other = w.works[(k + 1) % w.works.length];
        assert.equal(
          await respond(`${w.askMaker(work)} ${w.askLand(other)}`),
          work.maker + other.from,
        );
      }
    },
    {},
    makersWorld,
  );
});

// What is asked twice has to be said twice, and a word says nothing of another
// that only ends like it: `the father of the father of X`, `the father of the
// mother of X`.  Nor is what the first thing was told of its own what is asked:
// `the father of ` is written there, and goes on with another than X.
test("192.5 a relation of a relation is asked of what the first one reaches", async () => {
  for (const before of [true, false]) {
    await inWorlds(
      [5, 17, 40],
      async ({ facts, askOf }, respond) => {
        const told = (r, x) => facts.find((f) => f.r === r && f.x === x);
        let same = 0, own = 0;
        for (const inner of facts.slice(0, 16)) {
          for (const { r, x, y, fact } of facts) {
            if (x !== inner.y || y === inner.x) continue;
            if (r === inner.r) same++;
            else if (told(r, inner.x)) own++;
            assert.equal(await respond(askOf(r, inner)), fact);
          }
        }
        assert.ok(same > 0 && own > 0);
      },
      { before, asked: before },
      toldWorld,
    );
  }
});

test("192.6 two relations asked of one thing are both told, in the order they are asked", async () => {
  for (const before of [true, false]) {
    for (const asked of [true, false]) {
      await inWorlds(
        [5, 17],
        async ({ facts, askBoth }, respond) => {
          let both = 0;
          for (const f of facts) {
            for (const g of facts.filter((o) => o.x === f.x && o.r !== f.r)) {
              if (both === 20) return;
              both++;
              assert.equal(await respond(askBoth(f.r, g)), f.fact + g.fact);
            }
          }
          assert.ok(both > 10);
        },
        { before, asked },
        toldWorld,
      );
    }
  }
});

// A relation told is asked no more, whichever side of the thing it is asked on, and
// however like it another relation ends: `X's father` is not the father's father.
test("192.7 what a question asks once is told once", async () => {
  for (const before of [true, false]) {
    await inWorlds(
      [5, 17, 40],
      async ({ facts, ask }, respond) => {
        for (const f of facts.slice(0, 20)) {
          assert.equal(await respond(ask(f)), f.fact);
        }
      },
      { before, asked: true },
      toldWorld,
    );
  }
});

// A piece of how everything is asked, or told, is no thing for being some thing's
// whole name: `What`, a song; `The Place`, a film, in `the place of birth of`;
// `The Public` in `The publication date of X is 1991.`; nor is `Grande?`, somebody's
// turn, asked in `Rio Grande?`.
test("192.8 a name that how others are asked spells is asked only where it is the thing", async () => {
  for (
    const kind of [
      { before: true, spelled: "asked" },
      { before: false, spelled: "asked" },
      { before: true, spelled: "told" },
    ]
  ) {
    await inWorlds(
      [5, 17, 40],
      async ({ facts, names, relations, ask }, respond) => {
        const told = (x) => facts.filter((f) => f.x === x);
        const its = names.flatMap(told);
        assert.ok(its.length > 0);
        for (const f of its) {
          if (f.r.startsWith(f.x)) continue;
          assert.equal(await respond(ask(f)), f.fact);
        }
        const others = facts.filter((f) => !names.includes(f.x));
        for (const f of others.slice(0, 16)) {
          assert.equal(await respond(ask(f)), f.fact);
          const own = told(f.x),
            r = relations.find((r) => !own.some((g) => g.r === r));
          if (r === undefined || own.some((g) => names.includes(g.y))) continue;
          const said = await respond(ask({ r, x: f.x }));
          assert.ok(!said.includes("!"), said);
          // Where the thing stands before it, the name is all of what follows.
          if (!kind.before) continue;
          for (const g of its) assert.ok(!said.includes(g.fact), said);
        }
      },
      { asked: true, ...kind },
      toldWorld,
    );
  }
});

// What a thing was never told is not told of what it leads to (`the child of
// Pythias`, of her husband Aristotle), nor by another relation of it, nor by the
// fact it is itself the answer of (`The composer of Lover is Richard Rodgers.`).
test("192.9 a relation a thing was never told is asked of nothing else", async () => {
  for (
    const kind of [
      { before: true },
      { before: true, asked: true },
      { before: false, asked: true },
    ]
  ) {
    await inWorlds(
      [5, 17],
      async ({ facts, relations, ask }, respond) => {
        for (const x of new Set(facts.map((f) => f.x))) {
          for (const r of relations) {
            if (facts.some((f) => f.x === x && f.r === r)) continue;
            assert.equal(await respond(ask({ r, x })), "");
          }
        }
      },
      kind,
      toldWorld,
    );
  }
});

// What a question asks of what one thing leads to is asked of that thing alone:
// beside another question it is no debt of the other, whichever comes first, and
// two such chains are each walked from its own.
test("192.10 a relation of a relation is asked of its own thing beside another question", async () => {
  await inWorlds(
    [5, 17, 40],
    async (w, respond) => {
      for (const [n, k] of w.works.entries()) {
        const o = w.works[(n + 5) % w.works.length];
        const maker = [w.askMaker(o), o.maker];
        const land = [w.askLandOfMaker(k), k.from];
        const other = [w.askLandOfMaker(o), o.from];
        for (const two of [[maker, land], [land, maker], [other, land]]) {
          assert.equal(
            await respond(two.map(([asked]) => asked).join(" ")),
            two.map(([, told]) => told).join(""),
          );
        }
      }
    },
    {},
    makersWorld,
  );
});

// Where the things asked of are told several relations each, what the chain asks is
// shown by the very thing beside it, and is asked of what the chain reaches: nine
// in ten at least, where no fact tells the two things the same.
test("192.11 a relation told of one thing too is asked of what another leads to", async () => {
  for (const before of [true, false]) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40],
      async ({ facts, ask, askOf }, respond) => {
        const told = (x) => facts.filter((f) => f.x === x);
        // What is asked beside: another relation, or the last of the chain again.
        const pairsOf = (again) =>
          facts.flatMap((f) =>
            told(f.y).filter(({ r }) => r !== f.r).map((g, n) => {
              const beside = facts.filter((t) =>
                (t.r === g.r) === again && told(t.x).some(({ r }) =>
                  r === g.r
                ) &&
                new Set([t.x, t.y, f.x, f.y, g.y]).size === 5 &&
                !told(t.x).some(({ y }) => told(f.x).some((h) => h.y === y))
              );
              return {
                t: beside[(facts.indexOf(f) + n) % beside.length],
                f,
                g,
              };
            })
          ).filter(({ t }) => t !== undefined).slice(0, 10);
        for (const { t, f, g } of [false, true].flatMap(pairsOf)) {
          for (const first of [true, false]) {
            const two = [[ask(t), t.fact], [askOf(g.r, f), g.fact]];
            if (!first) two.reverse();
            const answer = await respond(two.map(([q]) => q).join(" "));
            asked++;
            if (answer === two.map(([, fact]) => fact).join("")) right++;
          }
        }
      },
      { before },
      toldWorld,
    );
    assert.ok(10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// One relation said once of two things, on either side of both: nearer to one, it is
// asked of the other no less.
test("192.12 a relation said once of two things is told of each", async () => {
  for (const before of [true, false]) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40],
      async ({ facts, askOfBoth }, respond) => {
        for (const [n, f] of facts.entries()) {
          const g = [...facts.slice(n + 1), ...facts.slice(0, n)].find((g) =>
            g.r === f.r && new Set([f.x, f.y, g.x, g.y]).size === 4
          );
          if (g === undefined) continue;
          const answer = await respond(askOfBoth(f.r, f.x, g.x));
          const said = facts.filter(({ fact }) => answer.includes(fact));
          asked++;
          if (said.length === 2 && said.includes(f) && said.includes(g)) {
            right++;
          }
        }
      },
      { before },
      toldWorld,
    );
    assert.ok(10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// What two things are asked alike goes on from both: the last fact of each, and no
// other.  Of a thing told the last relation too it is asked as well where that is said
// next to it, past what is asked of each: that wording is for the others.
test("192.13 what two things lead to alike is asked one relation of together", async () => {
  for (const before of [true, false]) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40, 61],
      async ({ facts, askOfBothOf }, respond) => {
        const told = (x) => facts.filter((f) => f.x === x);
        const chains = facts.flatMap((f) =>
          told(f.y).filter(({ r }) => r !== f.r).map((g) => ({ f, g }))
        );
        let pairs = 0;
        for (const [n, one] of chains.entries()) {
          if (pairs === 10) break;
          const two = chains.slice(n + 1).find(({ f, g }) =>
            f.r === one.f.r && g.r === one.g.r &&
            new Set([f, g, one.f, one.g].flatMap(({ x, y }) => [x, y])).size ===
              6
          );
          if (two === undefined) continue;
          pairs++;
          const x = [one.f.x, two.f.x];
          const isTold = x.some((x) => told(x).some(({ r }) => r === one.g.r));
          const asks = askOfBothOf(one.g.r, one.f.r, ...x);
          for (const q of isTold ? asks.slice(0, 2) : asks) {
            const answer = await respond(q);
            const said = facts.filter(({ fact }) => answer.includes(fact));
            asked++;
            if (
              said.length === 2 && said.includes(one.g) && said.includes(two.g)
            ) right++;
          }
        }
      },
      { before },
      toldWorld,
    );
    assert.ok(10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// What a turn told is asked another relation in the next, and not named there: the
// answer named it, where several other facts tell of it too, and whatever things are
// called what a question opens with, or a piece of a relation.
test("192.14 what the turn before told is asked of in the next", async () => {
  for (
    const kind of [
      { before: true },
      { before: false },
      { before: true, asked: true },
      { before: false, asked: true },
    ]
  ) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40, 61],
      async ({ facts, ask, referTo }, respond) => {
        const told = (x) => facts.filter((f) => f.x === x);
        const turns = facts.flatMap((f) =>
          facts.filter((g) => g.y === f.y).length < 3 ||
            told(f.y).some(({ y }) => y === f.x)
            ? []
            : told(f.y).filter(({ r }) =>
              r !== f.r && !told(f.x).some((g) => g.r === r)
            ).slice(0, 1).map((g) => ({ f, g }))
        );
        for (const { f, g } of turns.slice(0, 5)) {
          for (const q of referTo(g.r, f.r)) {
            const answer = await respond(q, [ask(f), f.fact]);
            asked++;
            if (answer === g.fact) right++;
          }
        }
      },
      kind,
      toldWorld,
    );
    assert.ok(asked >= 40 && 10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// Two things of one name are told apart by what one of them leads to, where the
// question writes that too: what is asked past it is asked of that one.
test("192.15 of two things of one name, the one meant is the one that leads to what is written", async () => {
  for (const before of [true, false]) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40, 61],
      async ({ facts, askOf }, respond) => {
        for (const f of facts) {
          const twin = facts.find((g) =>
            g !== f && g.x === f.x && g.r === f.r && g.y !== f.y
          );
          // Each leads on by the relation asked, and once.
          const past = (x) => facts.filter((g) => g.x === x && g.r !== f.r);
          const g = twin &&
            past(f.y).find(({ r, x }) =>
              [x, twin.y].every((t) =>
                facts.filter((h) => h.x === t && h.r === r).length === 1
              )
            );
          if (!g || g.y === f.x) continue;
          asked++;
          if (await respond(`${askOf(g.r, f)} (${f.y})`) === g.fact) right++;
        }
      },
      { before, twins: true },
      toldWorld,
    );
    assert.ok(asked >= 10 && 10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// A question asks a thing what it was told and what only others were: the first is
// told, and the other is answered with nobody else's.  Where what it was
// told leads to was told the other, the bytes do not say which is asked (reading.md).
test("192.16 what was told is told beside what never was", async () => {
  for (const before of [true, false]) {
    let asked = 0, right = 0;
    await inWorlds(
      [5, 17, 40],
      async ({ facts, relations, askBoth }, respond) => {
        for (const f of facts) {
          const untold = relations.find((r) =>
            !facts.some((g) => [f.x, f.y].includes(g.x) && g.r === r)
          );
          if (untold === undefined) continue;
          asked++;
          if (await respond(askBoth(untold, f)) === f.fact) right++;
        }
      },
      { before },
      toldWorld,
    );
    assert.ok(asked >= 15 && 10 * right >= 9 * asked, `${right} of ${asked}`);
  }
});

// Asked what it was never told, a thing is not told what it was: whichever side of it
// the question asks on, whether or not anything was asked so before, and whoever
// answers (the judgement is one, and no mechanism's).
test("192.17 a relation a thing was never told is not answered by another it was", async () => {
  const at = defaultMechanisms.findIndex((f) => f() === readingMechanism);
  const unread = defaultMechanisms.toSpliced(at, 1);
  for (const before of [true, false]) {
    for (const asked of [true, false]) {
      for (const mechanisms of [defaultMechanisms, unread]) {
        let never = 0;
        await inWorlds(
          [101, 102, 103],
          async ({ facts, relations, ask }, respond) => {
            for (const x of new Set(facts.map((f) => f.x))) {
              const its = facts.filter((f) => f.x === x);
              for (const r of relations) {
                if (its.some((f) => f.r === r)) continue;
                never++;
                const question = ask({ r, x }), said = await respond(question);
                for (const { fact } of its) {
                  assert.ok(!said.includes(fact), `${question} ${said}`);
                }
              }
            }
          },
          { before, asked },
          toldWorld,
          mechanisms,
        );
        assert.ok(never > 50);
      }
    }
  }
});

// What two things lead to alike answers both, as the thing or as what tells it of
// each, under its own name: nothing asks what it is told of its own, and what asks
// for it is no name of it.
test("192.18 what two things lead to alike is where the answer ends", async () => {
  await inWorlds(
    [5, 17, 40, 301, 302, 733],
    async (w, respond) => {
      for (const meeting of w.meetings) {
        for (const question of w.asks(meeting)) {
          const said = await respond(question);
          const { met, one, other } = meeting;
          if (said === met) continue;
          assert.ok(said.startsWith(one.fact), `${question} ${said}`);
          assert.ok(said.endsWith(other.fact), `${question} ${said}`);
          assert.ok(said.length < `${one.fact}${other.fact}`.length + 8, said);
        }
      }
    },
    {},
    meetingWorld,
  );
});

// A window of a relation written by chance asks for nothing: `could you` opens as
// ` country` does, and nobody asked the land of what the question leads to.
test("192.19 what writes one window of a relation does not ask it", async () => {
  for (const before of [true, false]) {
    await inWorlds(
      [5, 17, 40],
      async (w, respond) => {
        let n = 0;
        for (const f of w.facts) {
          const next = w.facts.find(({ r, x }) => x === f.y && r !== f.r);
          if (next === undefined) continue;
          const aside = `${next.r.slice(0, 3)}qhu zqe`;
          assert.equal(await respond(`zqe ${aside} ${w.ask(f)}`), f.fact);
          if (++n === 8) break;
        }
        assert.ok(n > 4);
      },
      { before, asked: true },
      toldWorld,
    );
  }
});

/** Whether every case a world draws is answered as it says. */
async function asDrawn(seeds, draw) {
  await inWorlds(
    seeds,
    async ({ cases }, respond) => {
      for (const [asked, want] of cases) {
        assert.equal(await respond(asked), want, asked);
      }
    },
    undefined,
    draw,
  );
}

/** Things asked of one by one, each answered with a name; and what most of those
 *  names are told, which nobody asked. */
function toldOnlyInFacts(seed) {
  const { word } = drawing(seed);
  const name = () => `${word(2)} ${word(3)}`;
  const [who, role, tells, where] = [word(1), word(3), word(4), word(2)];
  const facts = Array.from({ length: 6 }, (_, i) => {
    const x = name(), n = name();
    return { x, n, fact: i < 4 ? `${n} ${tells} ${name()}.` : "" };
  });
  const ask = (x) => `${who} ${role} ${x}?`;
  return {
    items: facts.flatMap(({ x, n, fact }) => [
      [ask(x), n],
      ...(fact === "" ? [] : [[n, fact]]),
    ]),
    cases: facts.flatMap(({ x, n, fact }) => [
      [`${where} ${tells} ${who} ${role} ${x}?`, fact],
      // What no fact tells asks nothing more.
      [`${word(3)}, ${ask(x)}`, n],
    ]),
  };
}

test("192.20 what others like it are told only in facts is missed of the one never told it", async () => {
  await asDrawn([41, 42, 43, 44], toldOnlyInFacts);
});

/** Things each made by someone, and when each of those died, but of one. */
function brokenChain(seed) {
  const { word } = drawing(seed);
  const [who, did, when, the, end, one, died] = [1, 2, 2, 1, 2, 1, 3].map(word);
  const made = Array.from({ length: 5 }, () => [word(3), word(3)]);
  const ask = ([x]) => `${who} ${did} ${the} ${x} ${end}?`;
  const said = ([x, n]) => `${n} ${did} ${the} ${x} ${end}.`;
  const [lost, ...known] = made;
  const chain = `${when} ${one} ${ask(lost).slice(0, -1)} ${died}?`;
  return {
    items: [
      ...made.map((m) => [ask(m), said(m)]),
      ...known.map(([, n]) => [
        `${when} ${n} ${died}?`,
        `${n} ${died} ${word(3)}.`,
      ]),
    ],
    cases: known.flatMap((m) => [
      [`${chain} ${ask(m)}`, said(m)],
      [`${ask(m)} ${chain}`, said(m)],
    ]),
  };
}

test("192.21 a chain that breaks is silent, and leaves the question beside it its answer", async () => {
  await asDrawn([41, 42, 43], brokenChain);
});

/** Things asked of in two ways, and two of them at once, each misspelled where its
 *  question closes. */
function twoSlips(seed) {
  const { word } = drawing(seed), and = word(1);
  const slip = (x) => x.slice(0, -3) + x.at(-2) + x.at(-3) + x.at(-1);
  const [ones, others] = [0, 1].map(() => {
    const frame = `${word(2)} ${word(1)} ${word(3)}`;
    return Array.from({ length: 3 }, () => {
      const x = word(4);
      return { frame, x, said: `${x} ${word(3)}.` };
    });
  });
  return {
    items: [...ones, ...others].map(({ frame, x, said }) => [
      `${frame} ${x}?`,
      said,
    ]),
    cases: ones.flatMap((p) =>
      others.map((q) => [
        `${p.frame} ${slip(p.x)} ${and} ${q.frame} ${slip(q.x)}?`,
        p.said + q.said,
      ])
    ),
  };
}

test("192.22 a slip at the end of each of two things asked at once loses neither", async () => {
  await asDrawn([51, 52, 53], twoSlips);
});

/** Two relations of some things, each asked with the thing before all else. */
function asksOfWhatOpens(seed) {
  const { word } = drawing(seed);
  const [what, of, lost] = [word(2), word(1), word(3)];
  const relations = [word(3), word(3)];
  const things = Array.from({ length: 4 }, () => word(3));
  const facts = relations.flatMap((r) =>
    things.map((x) => ({ r, x, said: `${word(3)} ${word(2)}.` }))
  );
  return {
    items: facts.map(({ r, x, said }) => [`${what} ${r} ${of} ${x}?`, said]),
    cases: [
      ...facts.map(({ r, x, said }) => [`${x}, ${what} ${r}?`, said]),
      ...relations.map((r) => [`${lost}, ${what} ${r}?`, ""]),
    ],
  };
}

test("192.23 a thing named before what is asked of it is the one it is asked of", async () => {
  await asDrawn([1, 2, 3, 4], asksOfWhatOpens);
});

/** Things each told by a kind of them, the kinds alike but for less than a window;
 *  none is another with bytes left out, which is how damage writes it. */
function kindsOfThings(seed) {
  const { word } = drawing(seed);
  const [what, the, like, end] = [word(2), word(1), word(1), word(1)];
  const isWithin = (a, b) => {
    let at = 0;
    for (const c of b) if (c === a[at]) at++;
    return at === a.length;
  };
  const kinds = [];
  while (kinds.length < 3) {
    const kind = word(1) + like;
    if (!kinds.some((k) => isWithin(k, kind) || isWithin(kind, k))) {
      kinds.push(kind);
    }
  }
  const things = Array.from({ length: 9 }, (_, i) => {
    const [x, kind] = [word(3), kinds[i % 3]];
    return { x, kind, said: `${the} ${kind} ${x} ${word(3)}.` };
  });
  const ask = (kind, x) => `${what} ${the} ${kind} ${x} ${end}?`;
  const slip = (k) => `${k.slice(0, 1)}${k[2]}${k[1]}${k.slice(3)}`;
  return {
    items: things.map(({ x, kind, said }) => [ask(kind, x), said]),
    cases: things.flatMap(({ x, kind, said }) => [
      ...kinds.map((k) => [ask(k, x), k === kind ? said : ""]),
      [ask(slip(kind), x), said],
    ]),
  };
}

test("192.24 what another is told by, asked of this one, is no slip of its own", async () => {
  await asDrawn([201, 202, 203, 204], kindsOfThings);
});

/** Names a syllable from one another: of one what is asked was told, and of the
 *  other something else, which asks of it or opens with it. */
function namesApart(seed) {
  const { word } = drawing(seed);
  const [what, tells, of, where, does, is] = [2, 3, 1, 2, 3, 1].map(word);
  const ask = (x) => `${what} ${tells} ${of} ${x}?`;
  const pairs = Array.from({ length: 4 }, () => {
    const [open, rest] = [word(1), word(2)];
    let other = word(1);
    // Of one length: a longer one may be the other with a byte more.
    while (other.length !== open.length || other[0] === open[0]) {
      other = word(1);
    }
    const x = open + rest;
    return { x, near: other + rest, said: `${x} ${tells} ${word(3)}.` };
  });
  const slip = (x) => x.slice(0, -3) + x.at(-2) + x.at(-3) + x.at(-1);
  return {
    items: pairs.flatMap(({ x, near, said }, i) => [
      [ask(x), said],
      [
        i % 2 === 0
          ? `${near} ${is} ${word(3)}.`
          : `${where} ${does} ${of} ${near}?`,
        `${word(3)}.`,
      ],
    ]),
    cases: pairs.flatMap(({ x, near, said }) => [
      [ask(near), ""],
      [ask(x), said],
      [ask(slip(x)), said],
    ]),
  };
}

test("192.25 a name known for something else is no slip of the one beside it", async () => {
  await asDrawn([301, 302, 303, 304], namesApart);
});

/** Two relations of some things, where what one thing leads to by the first is
 *  what the next leads to by the second. */
function meetingAside(seed) {
  const { word } = drawing(seed);
  const [what, the, of, and, is] = [2, 1, 1, 1, 1].map(word);
  const [asked, aside] = [word(3), word(3)];
  const things = Array.from({ length: 4 }, () => `${word(2)} ${word(2)}`);
  const reached = things.map(() => `${word(2)} ${word(3)}`);
  const said = (r, x, v) => `${the} ${r} ${of} ${x} ${is} ${v}.`;
  const fact = (i) => said(asked, things[i], reached[i]);
  const before = (i) => reached[(i + things.length - 1) % things.length];
  return {
    items: things.flatMap((x, i) => [
      [`${what} ${the} ${asked} ${of} ${x}?`, fact(i)],
      [`${what} ${the} ${aside} ${of} ${x}?`, said(aside, x, before(i))],
    ]),
    cases: things.slice(1).map((x, i) => [
      `${what} ${the} ${asked} ${of} ${
        things[i]
      } ${and} ${the} ${asked} ${of} ${x}?`,
      fact(i) + fact(i + 1),
    ]),
  };
}

test("192.26 two things asked one relation do not meet by another nobody asked", async () => {
  await asDrawn([401, 402, 403, 404], meetingAside);
});

/** Who made each of some things, and what a thing named by a common word leads
 *  to: the word is what is spoken of in the next turn. */
function spokenOfAgain(seed) {
  const { word } = drawing(seed);
  const [who, did, the, of, is, when, was, born] = [2, 3, 1, 1, 1, 2, 1, 2]
    .map(word);
  const role = word(3), named = `${the} ${role}`;
  const made = Array.from({ length: 4 }, () => [word(3), word(3)]);
  const said = ([x, n]) => `${named} ${of} ${x} ${is} ${n}.`;
  return {
    items: [
      ...made.map((m) => [`${who} ${did} ${m[0]}?`, said(m)]),
      [named, `${named} ${of} ${the} ${is} ${word(3)}.`],
      ...Array.from({ length: 3 }, () => {
        const x = word(3);
        return [`${when} ${was} ${x} ${born}?`, `${x} ${born} ${word(2)}.`];
      }),
    ],
    cases: made.map((m) => [
      `${who} ${did} ${m[0]}?${said(m)}${when} ${was} ${named} ${born}?`,
      "",
    ]),
  };
}

test("192.27 what a turn told is no answer to what is asked of it next", async () => {
  await asDrawn([501, 502, 503, 504], spokenOfAgain);
});

/** Two relations, each asked of a thing whole or with two of its bytes changed
 *  about, anywhere in it; and things known by a saying of their own, put where the
 *  answer to one of those would stand. */
function slipsAnywhere(seed) {
  const { next, word } = drawing(seed);
  const slip = (x) => {
    const i = 1 + Math.floor(next() * (x.length - 3));
    return x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2);
  };
  const [what, is, of, and] = [2, 1, 1, 1].map(word);
  const [supposed, were, kind] = [1, 2, 2].map(word);
  const [ones, others] = [0, 1].map(() => {
    const role = word(3);
    return Array.from({ length: 3 }, () => {
      const x = word(4), said = `${word(3)} ${word(2)}.`;
      return { of: (y) => `${what} ${is} ${of} ${role} ${y}`, role, x, said };
    });
  });
  const put = Array.from({ length: 2 }, () => {
    const y = word(4);
    return [`${y} ${is} ${kind} ${word(3)}`, `${y} ${were} ${word(3)}.`, y];
  });
  const written = (p) => [p.x, slip(p.x)].map((x) => [p.of(x), p.said]);
  return {
    items: [
      ...[...ones, ...others].map((p) => [`${p.of(p.x)}?`, p.said]),
      ...put.map(([form, said]) => [form, said]),
    ],
    cases: [
      ...ones.flatMap((p, i) =>
        written(p).flatMap(([a, said]) =>
          written(others[i]).flatMap(([b, other]) => [
            [`${a} ${and} ${b}?`, said + other],
            [`${b} ${and} ${a}?`, other + said],
          ])
        )
      ),
      // One nobody was told of leaves the other its answer.
      ...others.map((p) => [
        `${ones[0].of(word(4))} ${and} ${p.of(p.x)}?`,
        p.said,
      ]),
      // What stands in the place of an answer displaces it.
      ...ones.flatMap((p) =>
        put.map(([, said, y]) => [
          `${what} ${supposed} ${of} ${p.role} ${p.x} ${were} ${y}?`,
          said,
        ])
      ),
    ],
  };
}

test("192.28 a slip in either of two things asked at once displaces neither", async () => {
  await asDrawn([801, 802, 803, 804], slipsAnywhere);
});

/** Who made each of some things, when each maker was born, and a fact of the words
 *  a maker is spoken of by: turns told, what is asked next, and its answer. */
function askedAfterTold(seed) {
  const { word } = drawing(seed);
  const [who, did, the, of, is, when, was, born] = [2, 3, 1, 1, 1, 2, 1, 2]
    .map(word);
  const named = `${the} ${word(3)}`;
  const made = Array.from({ length: 4 }, () => {
    const x = word(3), n = word(3);
    return {
      asked: `${who} ${did} ${x}?`,
      said: `${named} ${of} ${x} ${is} ${n}.`,
      n,
      fact: `${n} ${born} ${word(2)}.`,
    };
  });
  const birth = (x) => `${when} ${was} ${x} ${born}?`;
  const other = `${named} ${of} ${the} ${is} ${word(3)}.`;
  return {
    items: [
      ...made.flatMap((m) => [[m.asked, m.said], [birth(m.n), m.fact]]),
      [named, other],
    ],
    cases: made.flatMap((m, i) => {
      const next = made[(i + 1) % made.length], told = [m.asked, m.said];
      return [
        [told, birth(named), m.fact],
        [told, birth(m.n), m.fact],
        [told, birth(next.n), next.fact],
        [told, next.asked, next.said],
        [[m.said], birth(next.n), next.fact],
        [[...told, next.asked, next.said], birth(m.n), m.fact],
        [[...told, birth(m.n), m.fact], next.asked, next.said],
        // What is asked of each for itself is answered of each.
        [told, birth(next.n) + next.asked, next.fact + next.said],
      ];
    }).concat([[[made[0].asked, made[0].said], named, other]]),
  };
}

test("192.29 what turns told fills what is asked next, and asks nothing", async () => {
  await inWorlds(
    [801, 804, 905],
    async ({ cases }, respond) => {
      for (const [turns, asked, want] of cases) {
        const at = [...turns, asked].join(" | ");
        assert.equal(await respond(asked, turns), want, at);
        assert.equal(await respond(turns.join("") + asked), want, at);
      }
    },
    undefined,
    askedAfterTold,
  );
});

/** Things told who made each, makers told where each was born, and one question met,
 *  that asks otherwise of one maker: what it asks of no other thing was ever told. */
function metOfOne(seed) {
  const { word } = drawing(seed);
  const [the, of, is, open, close] = [1, 1, 1, 4, 3].map(word);
  const [maker, birth] = [word(3), word(3)];
  const made = Array.from({ length: 6 }, (_, i) => ({
    x: `${word(1 + i % 3)} ${word(2)}`,
    n: `${word(2)} ${word(1 + i % 4)}`,
    at: word(3),
  }));
  const said = (r, x, v) => `${the} ${r} ${of} ${x} ${is} ${v}.`;
  const told = (r, x, v) => [[`${x} ${r}`, said(r, x, v)], [x, said(r, x, v)]];
  const ask = (x) => `${open} ${x} ${close}?`;
  const [met, ...others] = made;
  const its = said(birth, met.n, met.at);
  return {
    items: [
      ...made.flatMap(({ x, n, at }) => [
        ...told(maker, x, n),
        ...told(birth, n, at),
      ]),
      [ask(met.n), its],
    ],
    cases: [
      [ask(met.n), its],
      ...others.flatMap(({ x, n }) => [
        [ask(n), ""],
        [ask(x), ""],
        // Longer than the name it stands for, and told what it is all the same.
        [ask(`${the} ${maker} ${of} ${x}`), ""],
      ]),
    ],
  };
}

test("192.30 what stands for the thing a question was met of is read whole, however long", async () => {
  await asDrawn([1001, 1002, 1003, 1004], metOfOne);
});

/** Things told who made each and what each is called, makers told where each was born:
 *  from two to eight topics in one question, chains alone and beside plain ones. */
function manyTopics(seed) {
  const { word } = drawing(seed);
  const [what, the, of, is] = [2, 1, 1, 1].map(word);
  const [maker, birth, called] = [word(3), word(3), word(3)];
  const made = Array.from({ length: 8 }, () => ({
    x: `${word(2)} ${word(2)}`,
    n: `${word(2)} ${word(2)}`,
    at: word(3),
    as: word(3),
  }));
  const said = (r, x, v) => `${the} ${r} ${of} ${x} ${is} ${v}.`;
  const told = (r, x, v) => [[`${x} ${r}`, said(r, x, v)], [x, said(r, x, v)]];
  const ask = (r, x) => `${what} ${the} ${r} ${of} ${x}?`;
  const chain = ({ x, n, at }) => [
    ask(birth, `${the} ${maker} ${of} ${x}`),
    said(birth, n, at),
  ];
  const plain = ({ x, as }) => [ask(called, x), said(called, x, as)];
  const joined = (topics) => [
    topics.map(([asked]) => asked).join(" "),
    topics.map(([, fact]) => fact).join(""),
  ];
  return {
    items: made.flatMap(({ x, n, at, as }) => [
      ...told(maker, x, n),
      ...told(called, x, as),
      ...told(birth, n, at),
      [ask(birth, n), said(birth, n, at)],
      [ask(called, x), said(called, x, as)],
    ]),
    cases: [2, 3, 5, 8].map((k) => made.slice(0, k)).flatMap((topics) => [
      joined(topics.map(chain)),
      joined(topics.map((t, i) => (i % 2 ? chain : plain)(t))),
    ]),
  };
}

test("192.31 as many topics as are asked are answered, chains or not", async () => {
  await asDrawn([1101, 1102, 1103, 1104], manyTopics);
});

/** Things told several relations, in facts of their own or only where each was asked, and
 *  what is asked of N of them at once, N from two to eight: every other one never told of;
 *  each after as many turns told it another relation; each name with two bytes changed. */
function asManyAsAsked(seed, { told }) {
  const { word } = drawing(seed);
  const [what, the, of, is] = [2, 1, 1, 1].map(word);
  const relations = Array.from({ length: 4 }, () => word(3));
  const things = Array.from({ length: 10 }, () => {
    const x = `${word(2)} ${word(2)}`;
    return {
      x,
      facts: relations.map((r) =>
        `${the} ${r} ${of} ${x} ${is} ${word(2)} ${word(2)}.`
      ),
    };
  });
  const ask = (i, x) => `${what} ${the} ${relations[i]} ${of} ${x}?`;
  const slip = (x) => x.slice(0, 2) + x[3] + x[2] + x.slice(4);
  return {
    facts: things.flatMap(({ facts }) => facts),
    items: things.flatMap(({ x, facts }) =>
      facts.flatMap((fact, i) => [
        [ask(i, x), fact],
        ...(told ? [[`${x} ${relations[i]}`, fact], [x, fact]] : []),
      ])
    ),
    cases: [2, 3, 4, 5, 6, 8].flatMap((n) => {
      const topics = things.slice(0, n);
      const known = topics.filter((_, i) => i % 2 === 0);
      return [
        {
          asked: topics.map(({ x }, i) =>
            ask(i % 4, i % 2 === 0 ? x : `${word(2)} ${word(3)}`)
          ),
          want: known.map(({ facts }, i) => facts[2 * i % 4]),
        },
        {
          turns: topics.flatMap(({ x, facts }) => [ask(1, x), facts[1]]),
          asked: topics.map(({ x }) => ask(2, x)),
          want: topics.map(({ facts }) => facts[2]),
        },
        {
          asked: topics.map(({ x }, i) => ask(i % 3, slip(x))),
          want: topics.map(({ facts }, i) => facts[i % 3]),
        },
      ];
    }),
  };
}

test("192.32 of N things asked at once each is answered, whatever is not known of the rest", async () => {
  for (const told of [true, false]) {
    await inWorlds(
      [1201, 1202, 1203],
      async ({ facts, cases }, respond) => {
        for (const { turns, asked, want } of cases) {
          const question = asked.join(" "),
            answer = await respond(question, turns);
          assert.deepEqual(
            facts.filter((fact) => answer.includes(fact)).sort(),
            [...want].sort(),
            question,
          );
        }
      },
      { told },
      asManyAsAsked,
    );
  }
});
