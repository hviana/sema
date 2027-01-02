// 119-the-work-does-not-grow-with-the-corpus.test.mjs — the derivation's work
// must be FLAT in the corpus for a byte-identical answer.
//
// THE LAW.  bounded-reads.md forbids per-query work that grows with N: a bigger
// store may answer differently (a better derivation can exist), but it must not
// buy arbitrary COMPUTATION for the same answer.  test/89 measures this for the
// completion recursion against real prose, test/14 for recall reads; this one
// for the derivation as a whole.
//
// THE BARS are test/89's: `k < 0.6` for `searches` (nested solve() calls) and
// `k < 1`, outright linear growth being the forbidden case, for agenda pops.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { sampleOf } from "../dist/src/geometry.js";

/** Power-law exponent k in t ≈ c·n^k, by log–log least squares.
 *  k≈0 flat · k≈1 linear · k≈2 quadratic.  (test/14's helper.) */
function logLogSlope(sizes, times) {
  const n = sizes.length;
  const xs = sizes.map(Math.log), ys = times.map(Math.log);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return num / den;
}

const WORDS =
  ("alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima " +
    "mike november oscar papa").split(" ");

/** A three-fact chain the query closes through (test/110's LINKS), plus `n`
 *  unrelated pairs so the corpus grows without touching the derivation. */
const QUERY = "What is the capital of France famous for";

async function measure(n) {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store, profile: true });
  const pairs = [
    ["What is the capital of France", "The capital of France is Paris"],
    ["Paris", "Paris is famous for the Eiffel Tower"],
    ["the Eiffel Tower", "the Eiffel Tower is in Paris"],
  ];
  for (let i = 0; i < n; i++) {
    pairs.push([
      `note ${i} about ${WORDS[i % 16]} ${WORDS[(i * 3) % 16]}`,
      `the ${WORDS[i % 16]} of ${WORDS[(i * 5) % 16]} is ${
        WORDS[(i * 7) % 16]
      } ${i}`,
    ]);
  }
  await mind.ingest(pairs);
  const answer = String(await mind.respondText(QUERY)).trim();
  const c = mind.lastCost.counters;
  await store.close();
  return { answer, pops: c.searchPops ?? 0, searches: c.searches ?? 0 };
}

test("a bigger corpus does not buy more work for the same answer", async () => {
  const base = 250;
  const sizes = [];
  const pops = [];
  const searches = [];
  const answers = [];
  for (const mult of [1, 2, 4, 8]) {
    const n = base * mult;
    const r = await measure(n);
    sizes.push(n);
    pops.push(r.pops);
    searches.push(r.searches);
    answers.push(r.answer);
    console.log(
      `    N=${n} → pops ${r.pops}, searches ${r.searches}, ` +
        `answer "${r.answer.slice(0, 32)}"`,
    );
  }

  // The answer is the CONTROL: same answer, eight times the corpus.  Without
  // this the exponents below could be flat because the query stopped being
  // answered at all.
  assert.equal(
    new Set(answers).size,
    1,
    `the answer must not move with the corpus (got ${JSON.stringify(answers)})`,
  );

  const kSearches = logLogSlope(sizes, searches);
  const kPops = logLogSlope(sizes, pops);
  console.log(
    `    growth exponents over N→8N: searches k=${kSearches.toFixed(2)}, ` +
      `pops k=${kPops.toFixed(2)}`,
  );

  assert.ok(
    kSearches < 0.6,
    `nested searches grew with exponent k=${kSearches.toFixed(2)} in corpus ` +
      `size (${searches.join(" → ")}) for a byte-identical answer`,
  );
  assert.ok(
    kPops < 1,
    `agenda pops grew with exponent k=${kPops.toFixed(2)} in corpus size ` +
      `(${
        pops.join(" → ")
      }) for a byte-identical answer — k≈1 is work LINEAR ` +
      `in the corpus, which bounded-reads.md forbids outright`,
  );
});

// How common a window is costs a climb, so it is asked where a decision turns on
// it: of the question's windows, and of a candidate until one refutes it.  What a
// candidate says where the question says nothing of the kind is no evidence, and
// asking of it all the same paid for every window of every candidate read.
test("a candidate is asked how common only what decides it", async () => {
  const words =
    ("amber birch cedar dahlia elder fennel ginger hazel iris juniper kelp " +
      "lotus maple nettle olive poppy quince rowan sorrel tulip").split(" ");
  const told = (i) =>
    [0, 1, 2].map((j) =>
      words[(i * 7 + j * (3 + i % 5)) % 20] + ((i * 31 + j * 17) % 97)
    ).join(" ");
  const question = "In which town was Zed Quux born and raised?";
  for (const n of [10, 20, 40]) {
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
      profile: true,
    });
    await mind.ingest(
      Array.from({ length: n }, (_, i) => [
        `In which town was ${told(i)} born and raised?`,
        `town ${words[i % 20]}${i}`,
      ]),
    );
    await mind.respondText(question);
    const { formCounts, coInstanceReads } = mind.lastCost.counters;
    await mind.store.close();
    assert.ok(coInstanceReads >= 10, "the instances are read");
    assert.ok(
      formCounts <= question.length + coInstanceReads,
      `${n} candidates: ${formCounts} counts for ${coInstanceReads} read`,
    );
  }
});

// What every experience writes singles none out, and a question is made of it:
// counted one by one up to what a hub may have, `√N`, each window of it cost more
// links the more there was to read, for a verdict that never changed.
test("what everyone shares is found common at one cost, however many share it", async () => {
  const says = "ka lo mi ru te sa vo ne pi du ba ze".split(" ");
  const links = [
    "parentReads",
    "parentProbes",
    "prevReads",
    "prevProbes",
    "edgeReads",
    "edgeProbes",
    "wholeProbes",
    "containerReads",
    "containerProbes",
  ];
  const sizes = [4_500, 13_500], read = [], answers = [];
  for (const size of sizes) {
    let seed = 1;
    const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const name = () => Array.from({ length: 5 }, () => says[pick(12)]).join("");
    const facts = Array.from({ length: size }, () => [name(), name()]);
    const store = new SQliteStore({ path: ":memory:" });
    const mind = new Mind({ seed: 7, store, profile: true });
    await mind.ingest(facts.map(([who, place]) => [`Where is ${who}?`, place]));
    let n = 0;
    for (const at of [3, 200, 500, 900]) {
      const said = await mind.respondText(`where is ${facts[at][0]}?`);
      answers.push(said === facts[at][1]);
      const { counters } = mind.lastCost;
      for (const link of links) n += counters[link] ?? 0;
    }
    await store.close();
    read.push(n);
  }
  assert.ok(answers.every(Boolean), "each is answered by what was told of it");
  const k = logLogSlope(sizes, read);
  console.log(`    N=${sizes} -> links ${read}, k=${k.toFixed(2)}`);
  assert.ok(k < 0.25, `links read grew as N^${k.toFixed(2)}: ${read}`);
});

// A form has as many facts as were told of it, and by chance a question writes a
// scrap of each: laid each on every other, to say which the question asks, what is
// told of one thing costs its square, and of a common form the corpus.
test("the facts told of one form are not each laid on every other", async () => {
  let seed = 5;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const word = (n) =>
    Array.from(
      { length: n },
      () => "bdfgklmnprstvz"[pick(14)] + "aeiou"[pick(5)],
    )
      .join("");
  const kinds = Array.from({ length: 40 }, () => word(9));
  const facts = kinds.map((kind) => `the ${kind} of Mira Vale is ${word(3)}`);
  const others = Array.from({ length: 1700 }, () => [word(5), word(5)]);
  const scraps = kinds.map((kind) => kind.slice(7, 13));
  const asked = async (n, question) => {
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
      profile: true,
    });
    await mind.ingest([
      ...facts.slice(0, n).map((fact) => ["Mira Vale", fact]),
      ...others,
    ]);
    const answer = await mind.respondText(question);
    const { alignments } = mind.lastCost.phases.facts.counters;
    await mind.store.close();
    return { answer, alignments };
  };
  // Of all of them a scrap, and none is asked.
  const sizes = [10, 20, 40], laid = [];
  for (const n of sizes) {
    laid.push((await asked(n, `Mira Vale: ${scraps.join(" ")}?`)).alignments);
  }
  const k = logLogSlope(sizes, laid);
  assert.ok(
    k < 1.3,
    `alignments ${laid.join(" → ")}: exponent ${k.toFixed(2)}`,
  );
  // One is, beside a scrap of each other.
  scraps.splice(7, 1);
  const { answer } = await asked(
    40,
    `what is the ${kinds[7]} of Mira Vale, ${scraps.join(" ")}?`,
  );
  assert.equal(answer, facts[7]);
});

/** A hundred things, each asked of in the same words, and as many exchanges that
 *  end in one reply, in a store of more than their square: so many are no hub,
 *  which is read by a sample of its own. */
async function hundredAlike() {
  const store = new SQliteStore({ path: ":memory:" });
  const mind = new Mind({ seed: 7, store, profile: true });
  let s = 7919;
  const next = (n) => {
    s = Math.imul(s, 1103515245) + 12345 >>> 0;
    return (s >>> 8) % n;
  };
  const word = (n) =>
    Array.from({ length: n }, () => "bcdfghjklmnpqrstvwxz"[next(20)]).join("");
  const things = Array.from({ length: 100 }, () => word(8));
  const asked = (x) => `Where was ${x} last seen?`;
  const told = new Map(things.map((x) => [x, `${word(9)} ${word(7)}`]));
  const reply = "Much obliged.", said = things.map(() => word(12));
  const pairs = [
    ...things.flatMap((x) => [[asked(x), told.get(x)], [x, word(10)]]),
    ...said.map((x) => [x, reply]),
  ];
  while (pairs.length < 10_500) pairs.push([word(5), word(5)]);
  await mind.ingest(pairs);
  assert.ok(Math.sqrt(store.edgeSourceCount()) > things.length);
  return { mind, things, asked, told, reply, said };
}

test("what many share is read off a few of them, however many they are", async () => {
  const { mind, things, asked, told, reply, said } = await hundredAlike();
  const few = sampleOf(mind.space.maxGroup);
  const ask = async (q) => String(await mind.respondText(q)).trim();

  // How a question is asked: no two are answered by a fact of their thing, so no
  // relation stands to be found, and what tells it is not that all were read.
  for (const x of things.slice(0, 3)) {
    // One letter more, so that it is no form the store knows.
    assert.equal(await ask(asked(x + "y")), told.get(x));
    const { coInstanceSiblings: read } = mind.lastCost.counters;
    assert.ok(read > 0, "the siblings of the frame are read");
    assert.ok(read <= few, `${read} of ${things.length} read, not ${few}`);
  }

  // What a reply followed: the reply itself tells none of them from another.
  assert.ok(said.includes(await ask(reply)));
  const { byteReads } = mind.lastCost.phases["recall.run"].counters;
  assert.ok(byteReads <= few + 2, `${byteReads} read, not ${few} and two`);
  await mind.store.close();
});
