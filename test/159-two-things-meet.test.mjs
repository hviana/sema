// 159-two-things-meet.test.mjs — a question about TWO things whose instances
// agree on the derivation each thing takes to their answer is met where those
// derivations, replayed from the question's own things, end on one answer.
//
// THE READING (traverse.ts, `convergenceOf`, `instanceConvergence`,
// `convergenceMeets`; confluence.ts).  `Who is the shared grandfather of A and
// B?` answered `The answer is G.` is read as the question's frame around two
// things, parted where the two forms share a run (` and `), each a thing
// learnt whole.  Each thing's derivation is the shortest path of facts to one
// holding the answer (`· father → · father` from A, `· mother → · father` from
// B), and the bytes around the entity it stood on and the answer are that
// fact's answer frame.  Two instances spelling the same pair agree.  At the
// question, each derivation is replayed from its own thing, each last fact's
// answer read off its frame, and the two compared byte for byte.
//
// MEASURED on the constructed world gen6: with instances answered `The answer
// is E.`, every same-phrasing two-thing question (mother∧spouse, shared
// birthplace, shared grandfather) answered by the meet, the grandfather 0 → 3
// of 3, in both deposit orders; with the answers scrambled nothing changes; the
// 2Wiki fixtures change no answer and pay at most 0.5% more branch lookups.
//
// Pinned:
//   159.1 a two-step convergence meets at the shared grandfather, in either
//         deposit order;
//   159.2 the answer is met whole: two grandfathers sharing a first name do not
//         meet;
//   159.3 instances whose names share letters at the parting still agree;
//   159.4 an empty meet refutes nothing: a shared grandfather by another
//         route, or a meeting fact past the read bound, does not silence the
//         response, and the read the bound cut is metered;
//   159.5 instances answered with a fact holding two things teach the part of
//         it both sides reach, in either deposit order;
//   159.6 a frame word is not a thing: each side's thing is LEARNT WHOLE (on
//         the 2Wiki fixtures, without it, one-thing instances parted on `t's `
//         were read for about 0.5% more branch lookups and no answer);
//   159.7 the meet explains the frame the instances share, the parting and
//         the two things, and no more;
//   159.8 the entity met at holds what every instance's meeting entity holds:
//         of two shared grandparents, the surgeon every instance answered,
//         whichever side it stood on, in either deposit order;
//   159.9 …a fact they all hold by accident too — the limit of reading
//         instances, which concludes nothing;
//   159.10 a slot parts at the longest run both forms part into two things
//         at, not where their names share letters;
//   159.11 a co-instance's answer is never carried over to the question, not
//         even by the substitution bridge;
//   159.12 the cohort parts every instance's slot (a name sharing letters
//         with the question's is one form's coincidence) and refutes a
//         derivation an instance's own thing takes to a fact not holding its
//         answer; its instances read on to the shortest unrefuted one, and
//         with no counterexample nothing is met by it;
//   159.13 a derivation replays through a thing that states its facts with
//         no context spelling the step: the fact states the relation too, at
//         the meet as at a node;
//   159.14 …and through a thing that states a hop only as the instances'
//         things restate it, under the cohort's contest: a coincident
//         spelling a counterexample refutes is not read, and two standing
//         spellings meet nothing;
//   159.15 what the instances' answers are is what the facts write of them,
//         however they were told to close.
// Control: with the instances' answers scrambled, nothing meets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const FIRST = [
  "Aldric",
  "Beatrix",
  "Cedric",
  "Delphine",
  "Edmund",
  "Felicity",
  "Godfrey",
  "Harriet",
  "Ignatius",
  "Juliana",
  "Konrad",
  "Lavinia",
  "Mortimer",
];
const LAST = [
  "Fenwick",
  "Holloway",
  "Ashcombe",
  "Marlowe",
  "Thornbury",
  "Wetherby",
  "Locksley",
  "Pemberton",
  "Ravensworth",
];

function names() {
  let k = 0;
  return () => {
    const n = `${FIRST[k % FIRST.length]} ${
      LAST[Math.floor(k / FIRST.length) % LAST.length]
    }`;
    k += 5;
    return n;
  };
}

const fact = (s, r, o) => `The ${r} of ${s} is ${o}.`;
const deposit = (items, s, r, o) =>
  items.push([`${s} ${r}`, fact(s, r, o)], [s, fact(s, r, o)]);

/** Cousins x and y: x's father and y's mother share a father, `g` unless
 *  `apart` names the second grandfather. */
function cousins(items, nm, apart) {
  const x = nm(), y = nm(), fx = nm(), my = nm(), g = nm();
  const g2 = apart ? apart(g) : g;
  deposit(items, x, "father", fx);
  deposit(items, y, "mother", my);
  deposit(items, fx, "father", g);
  deposit(items, my, "father", g2);
  deposit(items, fx, "mother", nm());
  deposit(items, my, "mother", nm());
  return { x, y, fx, my, g, g2 };
}

const ask = (c) => `Who is the shared grandfather of ${c.x} and ${c.y}?`;

async function respond(items, q, reverse = false) {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store, profile: true });
  await mind.ingest(reverse ? [...items].reverse() : items);
  await mind.buildCanonIndex();
  const steps = [];
  const a = await mind.respondText(q, (s) => steps.push(s));
  const counters = { ...(mind.lastCost?.counters ?? {}) };
  await store.close();
  return {
    a,
    steps,
    counters,
    met: steps.some((s) => s.mechanism.at(-1) === "convergeDerivations"),
  };
}

/** Three instances answered with their grandfather, and the question's own
 *  cousins. */
function world(answer = (c) => c.g, apart, mutate, apartAll = false) {
  const nm = names();
  const items = [];
  const inst = [0, 1, 2].map(() => cousins(items, nm));
  inst.forEach((c, i) =>
    items.push([ask(c), `The answer is ${answer(c, i, inst)}.`])
  );
  const c = cousins(items, nm, apartAll ? () => nm() : apart);
  mutate?.(items, c, nm);
  return { items, c };
}

test("159.1 a two-step convergence meets at the shared grandfather", async () => {
  const { items, c } = world();
  for (const reverse of [false, true]) {
    const { a, met } = await respond(items, ask(c), reverse);
    assert.ok(met, `${reverse ? "reversed: " : ""}no meet`);
    assert.ok(
      a.includes(c.g) && !a.includes(c.fx) && !a.includes(c.my),
      `${reverse ? "reversed: " : ""}${a}`,
    );
  }
});

test("159.2 the answer is met whole: a shared first name is no meet", async () => {
  // The question's cousins have two grandfathers whose names share their
  // first word: the facts' answers differ, and nothing meets.
  const { items, c } = world(undefined, (g) => `${g.split(" ")[0]} Quill`);
  const { met, a } = await respond(items, ask(c));
  assert.ok(!met, `two grandfathers met: ${a}`);
});

test("159.3 instances whose names share letters at the parting still agree", async () => {
  // Against the question's `Aldric Holloway and …`, one instance parts on
  // `y and `, one on `lloway and `, one on ` and `: three partings, one
  // pair of things the instances are about.
  const nm = names();
  const items = [];
  const family = (x) => {
    const c = cousins(items, nm);
    const fx = c.fx;
    // Rename the cousin x: deposit x's own father fact under the given name.
    deposit(items, x, "father", fx);
    return { ...c, x };
  };
  const inst = ["Beatrix Ashby", "Cedric Galloway", "Delphine Marlowe"].map(
    family,
  );
  inst.forEach((c) => items.push([ask(c), `The answer is ${c.g}.`]));
  const c = family("Aldric Holloway");
  const { a, met } = await respond(items, ask(c));
  assert.ok(met && a.includes(c.g), a);
});

test("159.4 an empty meet refutes nothing", async () => {
  // A meet the replay does not find is no proof that the two things share no
  // answer: the shared grandfather may be reached by a route the instances
  // did not show, or the fact that meets may lie past the read bound.
  // Neither silences the response, and a read the bound cut is metered.
  const routed = world(undefined, undefined, (items, c, nm) => {
    // x's MOTHER's father is y's FATHER's father.
    const mx = nm(), fy = nm(), g = nm();
    deposit(items, c.x, "mother", mx);
    deposit(items, c.y, "father", fy);
    deposit(items, mx, "father", g);
    deposit(items, fy, "father", g);
  }, true);
  const far = world(undefined, undefined, (items, c) => {
    // Twenty-eight other fathers of y's mother are read before c.g.
    const K = ["Ravenmoor", "Glenhollow", "Marrowby", "Thistlecombe"];
    items.splice(
      items.findIndex(([ctx]) => ctx === `${c.my} father`),
      2,
    );
    for (let i = 0; i < 60; i++) {
      deposit(items, c.my, "father", `${K[i % 4]} Person${i}`);
    }
    deposit(items, c.my, "father", c.g);
  });
  for (
    const [label, w] of [["another route", routed], [
      "past the read bound",
      far,
    ]]
  ) {
    const { a, steps, counters } = await respond(w.items, ask(w.c));
    assert.ok(
      !steps.some((s) => s.mechanism.at(-1) === "convergenceRefutes"),
      `${label}: an empty meet was taken as a refutation`,
    );
    assert.notEqual(a.trim(), "", `${label}: the response was silenced`);
    assert.equal(
      (counters.derivationReadsSaturated ?? 0) > 0,
      w === far,
      `${label}: derivationReadsSaturated ${counters.derivationReadsSaturated}`,
    );
  }
});

test("159.5 instances answered with a fact: the answer is the part both sides reach", async () => {
  // `The father of B's mother is G.` holds the mother and G: no fact reached
  // from A holds all of it, and the answer is what a fact from each side
  // spells — ` is G.`.
  const nm = names();
  const fresh = [];
  const inst = [0, 1, 2].map(() => cousins(fresh, nm));
  inst.forEach((i) => fresh.push([ask(i), fact(i.my, "father", i.g)]));
  const q = cousins(fresh, nm);
  for (const reverse of [false, true]) {
    const { a, met } = await respond(fresh, ask(q), reverse);
    assert.ok(met && a.includes(q.g) && !a.includes(q.my), a);
  }
});

test("159.6 a frame word is not a thing: one thing is not read as two", async () => {
  // `Who is Edmund West's child-in-law?` parts against `Who is Godfrey
  // Hart's father-in-law?` on `t's `: ` child`, the tail of every `… child`
  // context, holds continuations by inheritance and no company of its own,
  // and the slot holds one thing.
  const nm = names();
  const items = [];
  for (let i = 0; i < 30; i++) {
    const p = nm(), c = nm();
    deposit(items, p, "child", c);
    deposit(items, c, "spouse", nm());
  }
  for (
    const [x, r, o] of [
      ["Edmund West", "child", "Ottoline Vane"],
      ["Ottoline Vane", "spouse", "Peregrine Mott"],
      ["Juliana West", "child", "Rowena Ellery"],
      ["Rowena Ellery", "spouse", "Silas Whitcombe"],
      ["Godfrey Hart", "spouse", "Tabitha Morland"],
      ["Tabitha Morland", "father", "Ulric Penhallow"],
    ]
  ) deposit(items, x, r, o);
  items.push(
    ["Who is Edmund West's child-in-law?", "The answer is Peregrine Mott."],
    ["Who is Juliana West's child-in-law?", "The answer is Silas Whitcombe."],
  );
  const { counters } = await respond(
    items,
    "Who is Godfrey Hart's father-in-law?",
  );
  assert.equal(counters.convergenceReads ?? 0, 0);
});

test("159.7 the meet explains the frame and the two things, nothing more", async () => {
  // A condition the instances never asked (`, the one who is a surgeon`) is
  // not explained by the meet: the join leaves exactly those bytes for the
  // market to price.
  const { items, c } = world();
  const tail = ", the one who is a surgeon";
  const q = `Who is the shared grandfather of ${c.x} and ${c.y}${tail}?`;
  const { steps } = await respond(items, q);
  const decision = steps.find((s) => s.mechanism.at(-1) === "decideGrounding");
  const join = decision?.data?.candidates?.find((x) => x.provenance === "join");
  assert.ok(join, "the meet is a candidate");
  assert.equal(join.unexplainedBytes, tail.length);
  const plain = await respond(items, ask(c));
  const decided = plain.steps.find((s) =>
    s.mechanism.at(-1) === "decideGrounding"
  )
    ?.data?.candidates?.find((x) => x.provenance === "join");
  assert.equal(
    decided?.unexplainedBytes,
    0,
    "the instances' own question is explained",
  );
});

test("159.C control: scrambled answers meet nothing", async () => {
  const { items, c } = world((_, i, inst) => inst[(i + 1) % 3].g);
  const { met } = await respond(items, ask(c));
  assert.ok(!met, "a scrambled answer was met");
});

/** Cousins x and y whose `father` and `mother` share BOTH their father g1 and
 *  their mother g2: two shared grandparents.  Instances ask which of them is a
 *  medic, answered with the surgeon, who stands on side 1 or 2 (`sides`), three
 *  instances a side, so the climb's points hold two of each; the question's
 *  surgeon is g1.  `accident` gives every instance's surgeon one more fact the
 *  question's lacks: the same one ("all"), or one of its own ("own"). */
function grandparents(sides, accident = null) {
  const people = [];
  for (const l of LAST) for (const f of FIRST) people.push(`${f} ${l}`);
  let k = 0;
  const nm = () => people[(k += 7) % people.length];
  const items = [];
  const q = (c) => `Which grandparent of both ${c.x} and ${c.y} is a medic?`;
  const family = () => {
    const c = { x: nm(), y: nm(), f: nm(), m: nm(), g1: nm(), g2: nm() };
    deposit(items, c.x, "father", c.f);
    deposit(items, c.y, "mother", c.m);
    for (const p of [c.f, c.m]) {
      deposit(items, p, "father", c.g1);
      deposit(items, p, "mother", c.g2);
    }
    return c;
  };
  for (const [i, side] of sides.entries()) {
    const c = family();
    const [medic, other] = side === 1 ? [c.g1, c.g2] : [c.g2, c.g1];
    deposit(items, medic, "occupation", "surgeon");
    deposit(items, other, "occupation", "lawyer");
    if (accident !== null) {
      const NATION = ["Velorian", "Ostrian", "Quellish", "Marrovan"];
      deposit(
        items,
        medic,
        "nationality",
        NATION[accident === "all" ? 0 : i % 4],
      );
    }
    items.push([q(c), `The answer is ${medic}.`]);
  }
  const c = family();
  deposit(items, c.g1, "occupation", "surgeon");
  deposit(items, c.g2, "occupation", "lawyer");
  return { items, q: q(c), surgeon: c.g1, lawyer: c.g2 };
}

test("159.8 the meet holds what every instance's meeting entity is", async () => {
  // No route fits every instance — the surgeon alternates sides — but every
  // instance's meeting entity is a surgeon: each side's pair of derivations
  // meets at both shared grandparents, and only the surgeon is what the
  // instances met at.  Each instance's surgeon also has a nationality of its
  // own: no instance's alone is a condition.
  for (const sides of [[1, 2, 1, 2, 1, 2], [1, 1, 1, 2, 2, 2]]) {
    const w = grandparents(sides, "own");
    for (const reverse of [false, true]) {
      const { a, met } = await respond(w.items, w.q, reverse);
      assert.ok(
        met && a.includes(w.surgeon) && !a.includes(w.lawyer),
        `${sides.join("")}${reverse ? " reversed" : ""}: ${a}`,
      );
    }
  }
});

test("159.9 a fact every instance's meeting entity holds by accident is required too", async () => {
  // The limit of reading instances (evidence.md): three surgeons who are all
  // Velorian cannot tell `surgeon` from `Velorian`, so the question's surgeon,
  // who is not, is not met — and nothing is concluded from that.
  const w = grandparents([1, 2, 1, 2, 1, 2], "all");
  const { met, steps } = await respond(w.items, w.q);
  assert.ok(!met, "an entity lacking the accidental fact was met");
  assert.ok(!steps.some((s) => /refut/i.test(s.mechanism.at(-1))));
});

test("159.10 a slot parts where both forms hold two things, not where names share letters", async () => {
  // `Konrad Marlowe and Edmund Thornbury` and the question's `Godfrey
  // Thornbury and Aldric Wetherby` share ` Thornbu`, longer than ` and `:
  // parted there, the question holds no two things and the instance would
  // read nothing — and with two instances a side, its pair would go unmet.
  for (const sides of [[1, 1, 2, 2], [1, 2, 1, 2]]) {
    const w = grandparents(sides);
    for (const reverse of [false, true]) {
      const { a, met } = await respond(w.items, w.q, reverse);
      assert.ok(
        met && a.includes(w.surgeon) && !a.includes(w.lawyer),
        `${sides.join("")}${reverse ? " reversed" : ""}: ${a}`,
      );
    }
  }
});

/** Names drawn as a family's: a shared surname, first names a few bytes
 *  apart (`Cedric Fenwick`, `Aldric Fenwick`). */
function familyNames() {
  const first = [
    "Aldric",
    "Beatrix",
    "Cedric",
    "Delphine",
    "Edmund",
    "Felicity",
    "Godfrey",
    "Harriet",
    "Ignatius",
    "Juliana",
    "Konrad",
    "Lavinia",
    "Mortimer",
    "Nerissa",
    "Oswin",
    "Prudence",
    "Quentin",
  ];
  const last = [
    "Fenwick",
    "Holloway",
    "Ashcombe",
    "Marlowe",
    "Thornbury",
    "Wetherby",
    "Locksley",
    "Pemberton",
    "Ravensworth",
    "Kettering",
    "Blackwood",
  ];
  let k = 0;
  return () => {
    const n = `${first[k % first.length]} ${
      last[Math.floor(k / first.length) % last.length]
    }`;
    k += 7;
    return n;
  };
}

test("159.11 a co-instance's answer is never carried over to the question", async () => {
  // The meeting fact lies past the read bound, so nothing meets; another
  // instance — `… of Aldric Fenwick and Harriet Fenwick?` — differs from the
  // question by two names of one family, and substituting them would voice
  // that instance's grandfather as the question's.
  const nm = familyNames();
  const items = [];
  const shared = (x, y) => `Who is the shared grandfather of ${x} and ${y}?`;
  const instances = [];
  for (let i = 0; i < 3; i++) {
    const x = nm(),
      y = nm(),
      fx = nm(),
      my = nm(),
      g = nm(),
      mx = nm(),
      fy = nm();
    deposit(items, x, "father", fx);
    deposit(items, x, "mother", mx);
    deposit(items, y, "mother", my);
    deposit(items, y, "father", fy);
    deposit(items, fx, "father", g);
    deposit(items, my, "father", g);
    deposit(items, mx, "father", nm());
    deposit(items, fy, "father", nm());
    items.push([shared(x, y), `The answer is ${g}.`]);
    instances.push(g);
  }
  const x = nm(), y = nm(), fx = nm(), my = nm(), g = nm();
  deposit(items, x, "father", fx);
  deposit(items, y, "mother", my);
  for (let i = 0; i < 60; i++) deposit(items, fx, "father", nm());
  deposit(items, fx, "father", g);
  deposit(items, my, "father", g);
  const { a } = await respond(items, shared(x, y));
  assert.ok(
    !instances.some((o) => a.includes(o)),
    `a co-instance's answer: ${a}`,
  );
});

test("159.12 the cohort refutes a derivation one instance's own things contradict", async () => {
  // At every instance but the last, x's patron IS the shared grandfather: the
  // shortest derivation from x to the answer is `· patron`.  The last
  // instance's patron is someone else — its x takes `· patron` to a fact not
  // holding its answer, a counterexample — so the cohort refutes `· patron`
  // and its instances read on to `· father → · father`.  The question's own
  // patron is someone else again, deposited first.  With no counterexample
  // (every patron the grandfather) the instances cannot tell the two, and no
  // meet is concluded from `· patron`.
  const run = async (counterexample) => {
    const nm = names();
    const items = [];
    const inst = [0, 1, 2, 3].map(() => cousins(items, nm));
    inst.forEach((c, i) =>
      deposit(items, c.x, "patron", counterexample && i === 3 ? nm() : c.g)
    );
    inst.forEach((c) => items.push([ask(c), `The answer is ${c.g}.`]));
    const qx = nm(), qy = nm(), qf = nm(), qm = nm(), qg = nm();
    deposit(items, qx, "patron", nm());
    deposit(items, qx, "father", qf);
    deposit(items, qy, "mother", qm);
    deposit(items, qf, "father", qg);
    deposit(items, qm, "father", qg);
    deposit(items, qf, "mother", nm());
    deposit(items, qm, "mother", nm());
    return { ...(await respond(items, ask({ x: qx, y: qy }))), qg };
  };
  const refuted = await run(true);
  assert.ok(
    refuted.met && refuted.a.includes(refuted.qg),
    `the counterexample refutes the patron: ${refuted.a}`,
  );
  const confounded = await run(false);
  assert.ok(!confounded.met, "no counterexample: nothing is met by it");
});

test("159.13 a derivation replays through facts no context spells", async () => {
  // The question's cousins state their family bare (`[x, "The father of x is
  // f."]`, no `x father`): the frame's lookup finds no context, and the fact
  // itself opens with the relation (`The father of ` + x) — the rung a node's
  // naming reads, now the replay's too.
  const nm = names();
  const items = [];
  const inst = [0, 1, 2, 3].map(() => cousins(items, nm));
  inst.forEach((c) => items.push([ask(c), `The answer is ${c.g}.`]));
  const qx = nm(), qy = nm(), qf = nm(), qm = nm(), qg = nm();
  const bare = (s, r, o) => items.push([s, fact(s, r, o)]);
  bare(qx, "father", qf);
  bare(qy, "mother", qm);
  bare(qf, "father", qg);
  bare(qm, "father", qg);
  bare(qf, "mother", nm());
  bare(qm, "mother", nm());
  const r = await respond(items, ask({ x: qx, y: qy }));
  assert.ok(r.met && r.a.includes(qg), `met at the grandfather: ${r.a}`);
});

test("159.14 a derivation replays through the spelling its instances restate a hop in", async () => {
  // Every instance's x also says `x is a child of f.` beside `The father of x
  // is f.`; the question's x says only that.  `ward` coincides with the
  // father at every instance but the last (refuted), or at all (a tie).
  const said = (items, s, t, o) => items.push([s, `${s} is a ${t} of ${o}.`]);
  const run = async (mode) => {
    const nm = names();
    const items = [];
    const inst = [0, 1, 2, 3].map(() => cousins(items, nm));
    inst.forEach((c, i) => {
      said(items, c.x, "child", c.fx);
      if (mode !== "plain") {
        said(items, c.x, "ward", mode === "refuted" && i === 3 ? nm() : c.fx);
      }
    });
    inst.forEach((c) => items.push([ask(c), `The answer is ${c.g}.`]));
    const qx = nm(), qy = nm(), qf = nm(), qm = nm(), qg = nm();
    if (mode !== "plain") said(items, qx, "ward", nm());
    said(items, qx, "child", qf);
    deposit(items, qy, "mother", qm);
    deposit(items, qf, "father", qg);
    deposit(items, qm, "father", qg);
    deposit(items, qf, "mother", nm());
    deposit(items, qm, "mother", nm());
    return { ...(await respond(items, ask({ x: qx, y: qy }))), qg };
  };
  for (const mode of ["plain", "refuted"]) {
    const r = await run(mode);
    assert.ok(
      r.met && r.a.includes(r.qg),
      `${mode}: met at the grandfather: ${r.a}`,
    );
  }
  assert.ok(!(await run("tie")).met, "two standing spellings meet nothing");
});

test("159.15 however the instances' answers close, the facts say where each ends", async () => {
  // Their closings share bytes the names end with by chance too (`k`), and
  // bytes no fact writes: neither belongs to what is met.
  for (const close of ["", ". ", " .", ".\n", ". Yes.", ". That is it"]) {
    const { items, c } = world();
    const told = items.map(([q, a]) => [
      q,
      a.startsWith("The answer is ") ? a.slice(0, -1) + close : a,
    ]);
    const { a, met } = await respond(told, ask(c));
    assert.ok(met, `${JSON.stringify(close)}: no meet`);
    assert.equal(a.replace(/\.$/, ""), c.g, JSON.stringify(close));
  }
});
