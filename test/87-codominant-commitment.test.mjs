// 87-codominant-commitment.test.mjs — two anchors of one vote commit together.
//
// `commitVotes` (src/mind/attention.ts) proposes the DOMINANT anchor whatever it
// weighs and holds every later one to `consensusFloor(N) = ln N + 1/2`. In a corpus this small a runner-up seldom
// reaches that floor (1.599 at N = 3), so of two points the question says alike
// it would settle on the first by nothing but its place in a list.
//
// A vote is a sum of exact shares, so two are one vote when they differ by no
// more than the rounding of a sum of as many terms. The invariant, read from the
// trace and not from the answer: an anchor of the dominant's vote is never
// refused by a gate the dominant was exempt from. Any other may be, by what it
// says that no point before it does: nothing else the question holds has a say.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { commitVotes, poolVotes } from "../dist/src/mind/attention.js";
import { resolve } from "../dist/src/mind/primitives.js";
import { contentOf, saysOf } from "../dist/src/kernel.js";

const D = 1024;
const SEEDS = [1, 7, 8, 18, 20, 22, 23, 42];

// Forms of one length and nothing in common, two of them written whole and one
// after the other: where the cut parts both alike, the question says the one as
// it says the other.
const FIRST = ["redkites", "tallmast", "wildgoat", "pinkfish", "slowriot"];
const SECOND = ["bigbells", "deepwell", "dampmoss", "hardrock", "busyzoos"];
const PAIRS = FIRST.flatMap((a) => SECOND.map((b) => [a, b]));
const taught = ([a, b]) => [[a, "flies"], [b, "rings"], ["oldcamps", "sinks"]];

/** The climb's per-anchor commit record for one query. */
async function commitRecord(seed, train, query) {
  const store = new SQliteStore({ path: ":memory:", D });
  const mind = new Mind({ seed, store });
  await mind.ingest(train);
  let anchors = [];
  await mind.respondText(query, (s) => {
    if (s.mechanism[s.mechanism.length - 1] !== "climbConsensus") return;
    anchors = s.data?.anchors ?? anchors;
  });
  await store.close();
  return anchors;
}

/** What the rounding of the anchor's own sum may move its vote by. */
const roundingOf = (a, dom) =>
  Math.max(1, a.contributingVotes ?? 1) * Number.EPSILON * dom.pooledVote;

test("an anchor of the dominant's vote is never refused by the floor", async () => {
  let ties = 0;
  for (const [i, pair] of PAIRS.entries()) {
    const seed = SEEDS[i % SEEDS.length], query = pair.join("");
    const anchors = await commitRecord(seed, taught(pair), query);
    const dom = anchors.find((a) => a.commit?.dominant);
    assert.ok(dom !== undefined, `"${query}": no dominant anchor recorded`);
    const equal = anchors.filter((a) =>
      a !== dom && a.commit?.status !== "overlap" &&
      dom.pooledVote - a.pooledVote <= roundingOf(a, dom)
    );
    ties += equal.length;
    for (const a of equal) {
      assert.equal(
        a.commit?.status,
        "root",
        `"${query}": anchor #${a.anchor} has the dominant's vote and was ` +
          `refused for ${JSON.stringify(a.commit?.rejectionReasons)}`,
      );
    }
  }
  assert.ok(ties > 0, "the fixture must tie two");
});

test("an anchor admitted as tied has the dominant's vote", async () => {
  // WIDTH GUARD, recomputed from the trace's own numbers: where the two votes
  // part, the second must clear the gates by itself.
  let ties = 0, parted = 0;
  for (const [i, pair] of PAIRS.entries()) {
    const seed = SEEDS[i % SEEDS.length];
    for (const query of [pair.join(""), pair.join(" ")]) {
      const anchors = await commitRecord(seed, taught(pair), query);
      const dom = anchors.find((a) => a.commit?.dominant);
      for (const a of anchors) {
        if (a === dom) continue;
        const equal = dom.pooledVote - a.pooledVote <= roundingOf(a, dom);
        if (a.commit?.tiedWithDominant) {
          ties++;
          assert.ok(equal, `"${query}"`);
        } else if (!equal) parted++;
      }
    }
  }
  assert.ok(ties > 0 && parted > 0, `${ties} tied, ${parted} parted`);
});

test("band admissions are bounded by the QUERY, not by the corpus", async () => {
  // THE COST CONTRACT. The band's direct cost is O(1) per anchor, but admitting
  // a root is not free downstream: the weave, the schemas and fusion all read
  // `roots`. So the question that matters is whether the number of admissions
  // can grow with the corpus. It cannot, and the bound is structural rather
  // than a cap: an anchor overlapping one already placed is ABSORBED before any
  // vote gate is consulted, so rivals elected from the same query span can
  // never all commit — the ceiling is the query's own count of pairwise
  // non-overlapping spans.
  //
  // Adversarial fixture: K structures made near-identical with respect to the
  // query, so their votes cluster inside each other's bands. Measured at
  // K = 1, 2, 4, 8, 16 over seeds 1/7/42 — committed roots never exceeded 2 and
  // did not rise with K; the extra candidates came back `overlap`, or never
  // entered the ranked list at all.
  const SUBJ = [
    "water",
    "juice",
    "milk",
    "cider",
    "broth",
    "syrup",
    "cream",
    "nectar",
    "brine",
    "tonic",
    "lager",
    "cocoa",
    "gravy",
    "toddy",
    "mead",
    "punch",
  ];
  const PROP = [
    "freezing",
    "icy",
    "cold",
    "chilled",
    "frosty",
    "numbing",
    "glacial",
    "bitter",
    "raw",
    "biting",
    "harsh",
    "sharp",
    "stinging",
    "crisp",
    "keen",
    "brisk",
  ];
  const rootsAt = async (K) => {
    const train = [["steel is hard so steel is strong", "strong"]];
    for (let i = 0; i < K; i++) {
      train.push([
        `${SUBJ[i]} is frigid so ${SUBJ[i]} is ${PROP[i]}`,
        PROP[i],
      ]);
    }
    const anchors = await commitRecord(7, train, "steel is frigid");
    return anchors.filter((a) => a.commit?.status === "root").length;
  };
  const small = await rootsAt(1);
  for (const K of [2, 4, 8, 16]) {
    const n = await rootsAt(K);
    assert.ok(
      n <= Math.max(small, 2),
      `${K} near-tied rivals produced ${n} committed roots — admissions are ` +
        `growing with the corpus, not with the query`,
    );
  }
});

test("the band does not admit a clearly separated anchor", async () => {
  // OVER-CORRECTION GUARD. The band is about indistinguishability, not
  // generosity. Measured on this fixture the climb commits ONE root at vote
  // 8.13 while its rivals sit at 0.57 and 0.15 — separations of 240s and 255s.
  // If this ever commits more than one root, the band has become a blanket
  // admission.
  const chain = [
    ["Eiffel Tower country", "The country of Eiffel Tower is France."],
    ["France capital", "The capital of France is Paris."],
    ["France", "The capital of France is Paris."],
  ];
  const filler = Array.from({ length: 50 }, (_, i) => [
    `What is the status of my request ${i}?`,
    `I have token number ${i} waiting.`,
  ]);
  const anchors = await commitRecord(
    7,
    [...chain, ...filler],
    "What is the capital of the country of Eiffel Tower?",
  );
  const roots = anchors.filter((a) => a.commit?.status === "root");
  assert.equal(
    roots.length,
    1,
    `expected the clearly dominant anchor alone; got ${
      roots.map((r) => `#${r.anchor}@${Number(r.pooledVote).toFixed(3)}`).join(
        ", ",
      )
    }`,
  );
  assert.ok(
    !roots[0].commit?.tiedWithDominant,
    "the dominant root must not be marked as tied with itself",
  );
});

/** The points the votes elect, over a store of as many contexts as places. */
async function elected(votesOf) {
  const says = saysOf(contentOf(enc(PLACES.join(" "))));
  const mind = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
  });
  await mind.ingest(PLACES.map((p) => [p, `about ${p}`]));
  const votes = votesOf(PLACES.map((p) => resolve(mind, enc(p))));
  const { ranked, roots } = commitVotes(
    mind,
    says,
    poolVotes(mind, says, votes),
    [],
    [],
    1000,
  );
  await mind.store.close();
  return { voted: ranked.map(({ vote }) => vote), roots: roots.length };
}
const enc = (s) => new TextEncoder().encode(s);
const PLACES = ["redkites", "bigbells", "oldboats", "newlamps"];
/** A vote of weight `w` for `root`, read on bytes `[from, to)` of place `at`. */
const vote = (root, at, w, from = 0, to = 8) => ({
  start: at * 9 + from,
  end: at * 9 + to,
  roots: [root],
  w,
});

test("a point weaker than another does not decide whether that one is a point", async () => {
  const three = (ids) => [13, 8.4, 8].map((w, i) => vote(ids[i], i, w));
  assert.equal((await elected(three)).roots, 3);
  assert.equal(
    (await elected((ids) => [...three(ids), vote(ids[3], 3, 0.4)])).roots,
    3,
  );
});

test("a further vote takes no evidence away, and a second for the same place adds none", async () => {
  const pieces = ([id]) =>
    [[0, 3], [3, 6], [5, 8]].map(([a, b]) => vote(id, 0, 3, a, b));
  const [apart] = (await elected(pieces)).voted;
  assert.ok(Math.abs(apart - 9) < 1e-9, `${apart}`);
  const [withWhole] =
    (await elected((ids) => [...pieces(ids), vote(ids[0], 0, 3.1)])).voted;
  assert.ok(withWhole >= apart);
  const [twice] =
    (await elected((ids) => [...pieces(ids), ...pieces(ids)])).voted;
  assert.ok(Math.abs(twice - apart) < 1e-9, `${twice}`);
});
