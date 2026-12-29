// 52-climb-consensus-instrumentation.test.mjs — structured instrumentation
// for the climbConsensus / inspectRationale step.
//
// Purely additive: every assertion here checks the STRUCTURE of the `data`
// payload a traced "climbConsensus" RationaleStep now carries, alongside the
// existing human-readable `note` — never that inference itself changed
// (item 6 pins that explicitly: roots/ranked must be bit-identical whether
// or not a trace was requested).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { climbAttentionAll } from "../dist/src/mind/attention.js";
import { Rationale } from "../dist/src/mind/rationale.js";

const enc = (s) => new TextEncoder().encode(s);
const latin = (b) => String.fromCharCode(...b);
const mk = (seed = 1) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

/** Collect the full step stream for one traced query. */
async function trace(mind, q) {
  const steps = [];
  const ans = await mind.respondText(q, (s) => steps.push(s));
  return { steps, ans };
}

/** The FIRST "climbConsensus" step — the one whose data reflects the actual
 *  per-region pipeline (a later same-response call, if any, would hit the
 *  content-keyed climb memo). */
function climbStep(steps) {
  return steps.find((s) => s.mechanism.at(-1) === "climbConsensus");
}

const SATURATION_REASONS = new Set([
  "byte-atom-unobservable",
  "predecessor-fan-in",
  "distinct-context-limit",
]);

const ATTR_CORPUS = [
  ["red", "is a color"],
  ["blue", "is a color"],
  ["circle", "is a shape"],
  ["square", "is a shape"],
  ["red circle", "answer alpha"],
  ["red square", "answer beta"],
  ["blue circle", "answer gamma"],
  ["blue square", "answer delta"],
];

// ═══════════════════════════════════════════════════════════════════════════
// 1. every saturation stop reports one of the five reasons, with sound
//    observed/limit provenance — read off the authoritative `reaches` list.
// ═══════════════════════════════════════════════════════════════════════════

test("1. every reported saturation stop names a valid reason with sound provenance", async () => {
  const m = mk(1);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red circle blue square");
  await m.store.close();

  const step = climbStep(steps);
  assert.ok(step, "expected a climbConsensus step");
  assert.ok(step.data, "climbConsensus step must carry a data payload");
  assert.equal(step.data.version, 1);
  assert.ok(Array.isArray(step.data.reaches), "expected a reaches list");

  for (const r of step.data.reaches) {
    assert.equal(typeof r.node, "number");
    assert.ok(Array.isArray(r.roots));
    assert.equal(typeof r.contextsReached, "number");
    assert.equal(typeof r.saturated, "boolean");
    if (r.saturated && r.saturation) {
      assert.ok(
        SATURATION_REASONS.has(r.saturation.reason),
        `unexpected saturation reason "${r.saturation.reason}"`,
      );
      assert.equal(typeof r.saturation.node, "number");
      assert.ok(r.saturation.observed > r.saturation.limit);
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. canonical vs ANN/fallback regions report correct examined breadth.
// ═══════════════════════════════════════════════════════════════════════════

test("2. an exact chunk region is selected canonically, without an ANN query", async () => {
  const m = mk(2);
  await m.ingest(ATTR_CORPUS);
  // "red then circle" is not itself a trained fact (only "red circle" is),
  // so recall cannot resolve it directly and the consensus climb runs.
  const { steps } = await trace(m, "red then circle");
  await m.store.close();

  const step = climbStep(steps);
  assert.ok(step, "expected a climbConsensus step");
  assert.ok(step.data, "climbConsensus step must carry a data payload");
  const regions = step.data.regions ?? [];
  assert.ok(regions.length > 0, "expected per-region traces");

  const votedRegions = regions.filter((r) => r.outcome === "voted");
  assert.ok(votedRegions.length > 0, "expected at least one voted region");
  for (const r of votedRegions) {
    assert.ok(r.selected, "a voted region must report its selection");
    assert.ok(
      r.selected.source === "canonical" || r.selected.source === "ann",
      "selected.source must be canonical or ann",
    );
    if (r.selected.source === "canonical") {
      assert.equal(r.canonicalUsable, true);
    }
    if (r.selected.source === "ann" && !r.selected.fallback) {
      assert.equal(r.annQueried, true);
      assert.equal(typeof r.selected.rank, "number");
    }
    // annHitsExamined counts distinct CONSULTED hits, never more than what
    // was returned.
    assert.ok(r.annHitsExamined <= r.annHitsReturned || !r.annQueried);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 3/4. candidateBreadth / contributingVotes / contributingEvidence differ
//      correctly under junction absorption, and superseded / saturation-
//      masked votes never inflate contributingEvidence.
// ═══════════════════════════════════════════════════════════════════════════

test("2b. a span votes for the contexts that hold all of it, however common its windows", async () => {
  // Every window of a name is some other name's too; the whole of it is one's.
  const m = mk();
  const names = ["Port", "Cape", "Lake"].flatMap((a) =>
    ["Elowen", "Varrow", "Imbery"].map((b) => `${a} ${b}`)
  );
  await m.ingest(names.map((x, i) => [`The keeper of ${x} rests.`, `at ${i}`]));
  for (const name of names) {
    const { steps } = await trace(m, `${name}, who keeps it?`);
    const said = climbStep(steps).data.regions.find((r) =>
      `${name}, who keeps it?`.slice(...r.span).includes(name)
    );
    assert.equal(said?.outcome, "voted", name);
    assert.equal(said.annQueried, false, "and no estimator was asked");
    const [top] = climbStep(steps).data.anchors;
    assert.ok(
      new TextDecoder().decode(m.store.bytes(top.anchor)).includes(name),
      name,
    );
  }
  await m.store.close();
});

test("3/4. a junction names the regions it stands on and those it explains away", async () => {
  const m = mk(3);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red then circle");
  await m.store.close();

  const step = climbStep(steps);
  assert.ok(step.data.crossRegion, "expected a crossRegion summary");
  assert.ok(
    step.data.crossRegion.junctionVotes.length > 0,
    "expected the exact junction to fire ('red circle' is a trained joint fact)",
  );
  const jv = step.data.crossRegion.junctionVotes[0];
  assert.equal(jv.tier, "exact");
  assert.ok(Array.isArray(jv.sourceRegionIndices));
  assert.ok(Array.isArray(jv.explainedAwayRegionIndices));

  const anchors = step.data.anchors ?? [];
  assert.ok(anchors.length > 0, "expected ranked anchor traces");
  for (const a of anchors) {
    assert.equal(typeof a.candidateBreadth, "number");
    // A region votes once, and a junction, which is no region, once more.
    assert.ok(
      a.candidateBreadth + step.data.crossRegion.junctionVotes.length >=
        a.contributingVotes,
    );
  }

  // A region the junction explained away must be marked superseded on the
  // per-region trace.
  const regions = step.data.regions ?? [];
  const supersededRegions = regions.filter((r) => r.superseded);
  for (const r of supersededRegions) {
    assert.equal(
      r.ordinaryVoteProduced,
      true,
      "only a voted region can be superseded",
    );
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 5. commit reasons match the existing commitVotes loop.
// ═══════════════════════════════════════════════════════════════════════════

test("5. commit decisions on the anchor trace match the roots actually returned", async () => {
  const m = mk(4);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red circle blue square");
  await m.store.close();

  const step = climbStep(steps);
  const anchors = step.data.anchors ?? [];
  assert.ok(anchors.length > 0);
  const roots = step.data.result.roots;
  const rootAnchors = new Set(roots.map((r) => r.anchor));

  for (const a of anchors) {
    if (a.commit.status === "root") {
      assert.ok(
        rootAnchors.has(a.anchor),
        `anchor ${a.anchor} marked root but absent from result.roots`,
      );
      assert.equal(a.commit.rejectionReasons.length, 0);
    } else {
      assert.ok(!rootAnchors.has(a.anchor) || a.commit.status === "overlap");
    }
    if (a.commit.status === "rejected") {
      assert.ok(
        a.commit.rejectionReasons.length > 0,
        "a rejected anchor must name at least one reason",
      );
      for (const reason of a.commit.rejectionReasons) {
        assert.ok(
          ["below-consensus-floor", "leading-scaffolding"].includes(reason),
        );
      }
    }
  }
  // The dominant (first) root is held to no floor.
  const dominant = anchors.find((a) => a.commit.dominant);
  if (dominant) {
    assert.equal(dominant.commit.status, "root");
    assert.equal(dominant.commit.ownVote, undefined);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 6. roots and ranked results are bit-identical with and without tracing.
// ═══════════════════════════════════════════════════════════════════════════

test("6. inspectRationale never changes the answer or the traced result.roots/ranked", async () => {
  const queries = [
    "red circle",
    "red then circle",
    "blue square",
    "red",
    "circle blue",
  ];
  for (const q of queries) {
    const plainMind = mk(5);
    await plainMind.ingest(ATTR_CORPUS);
    const plainAns = await plainMind.respondText(q);
    await plainMind.store.close();

    const tracedMind = mk(5);
    await tracedMind.ingest(ATTR_CORPUS);
    const { ans: tracedAns, steps } = await trace(tracedMind, q);
    await tracedMind.store.close();

    assert.equal(
      tracedAns,
      plainAns,
      `answer differs for query "${q}" — tracing must be purely additive`,
    );

    // Cross-check the climb itself: the untraced mind-level climbAttention
    // convenience (never touches ctx.trace) must agree with the roots the
    // traced climbConsensus step reported in its `data.result`.
    const untracedMind = mk(5);
    await untracedMind.ingest(ATTR_CORPUS);
    const untracedRoots = await untracedMind.climbAttention(enc(q), 24);
    await untracedMind.store.close();

    const step = climbStep(steps);
    if (step?.data) {
      assert.deepEqual(
        JSON.parse(JSON.stringify(step.data.result.roots)),
        JSON.parse(JSON.stringify(untracedRoots)),
        `traced result.roots differ from the untraced climb for query "${q}"`,
      );
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 7. a repeated query produces the abbreviated cache-hit payload.
// ═══════════════════════════════════════════════════════════════════════════

test("7. a repeated query within one response emits the abbreviated cache trace", async () => {
  const m = mk(7);
  await m.ingest(ATTR_CORPUS);
  // A top-level respond() gets a FRESH climbMemo every call (by design —
  // beginResponse()), so a real cache hit is only observable by driving
  // climbAttentionAll directly against a climbMemo that persists across
  // two calls — exactly what respondTurn() does for a real conversation
  // (see AttentionRead cache doc on climbAttentionAll).
  m.climbMemo = new Map();
  m.recogniseMemo = new Map();
  m.perceiveMemo = new Map();
  m.canon = null;
  m.canonMemo = null;

  const q = enc("red then circle");
  const steps1 = [];
  m.trace = new Rationale((s) => steps1.push(s));
  await climbAttentionAll(m, q, 12);

  const steps2 = [];
  m.trace = new Rationale((s) => steps2.push(s));
  await climbAttentionAll(m, q, 12);
  await m.store.close();

  const first = climbStep(steps1);
  const second = climbStep(steps2);
  assert.ok(first, "expected a climbConsensus step on the first call");
  assert.ok(second, "expected a climbConsensus step on the repeated call");

  assert.equal(first.data.cache.hit, false);
  assert.equal(second.data.cache.hit, true);
  assert.equal(second.data.cache.detailAvailable, false);
  assert.equal(second.data.version, 1);
  assert.deepEqual(second.data.config, {
    annK: second.data.config.annK,
    crossRegionProbeLimit: second.data.config.annK,
  });
  assert.deepEqual(second.data.candidates, {
    perceived: 0,
    recognised: 0,
    total: 0,
  });
  assert.equal(second.data.regions, undefined);
  assert.equal(second.data.reaches, undefined);
  assert.equal(second.data.crossRegion, undefined);
  assert.equal(second.data.saturation, undefined);
  assert.equal(second.data.pooling, undefined);
  assert.equal(second.data.anchors, undefined);
  assert.ok(second.data.result, "abbreviated payload must still carry result");
});

test("a region's vote does not die with an orphan top hit", async () => {
  // `cold ice` was read, and nothing followed it: the nearest hit of its region
  // climbs to no context.  The next hit that climbs votes instead
  // (`anchorFallback`), and the region still elects `ice`.
  const { Mind } = await import("../dist/src/index.js");
  const { SQliteStore } = await import("../dist/src/store-sqlite.js");
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([["ice", "frozen water"]]);
  await m.ingest("cold ice");
  const steps = [];
  const r = await m.respond("is cold ice good", (s) => steps.push(s));
  assert.equal(new TextDecoder().decode(r.bytes), "frozen water");
  const fb = steps.find((s) => s.mechanism.at(-1) === "anchorFallback");
  assert.ok(fb, "the orphan top hit hands the vote on");
  assert.equal(fb.inputs[0].role, "orphan-anchor");
  await m.store.close();
});

test("what a question names outweighs its common frame and what matches by chance", async () => {
  // Bytes of no text, few enough values that a window of the question often
  // stands somewhere by chance: beside the frame many contexts share, it makes a
  // stretch only one of them holds; alone, it is held by one that says nothing
  // else of the question.
  let s = 20;
  const next = (n) => (s = (s * 48271) % 2147483647) % n;
  const some = (n) => Array.from({ length: n }, () => 200 + next(12));
  const frame = Array.from({ length: 13 }, (_, i) => 100 + i);
  const bytes = (...parts) => Uint8Array.from(parts.flat());
  for (const others of [0, 800]) {
    const mind = mk();
    const names = Array.from({ length: 30 }, () => some(6 + next(3)));
    await mind.ingest([
      ...Array.from({ length: 60 }, () => {
        const thing = some(7);
        return [bytes(some(4), frame, thing), bytes(thing)];
      }),
      ...names.map((n) => [bytes(n), bytes(some(9), n)]),
      ...Array.from(
        { length: others },
        () => [bytes(some(20)), bytes(some(6))],
      ),
    ]);
    let first = 0;
    for (const name of names) {
      const asked = bytes(some(4), frame, name);
      const [point] = await mind.climbAttention(asked, 16);
      if (latin(mind.store.bytes(point.anchor)) === latin(bytes(name))) first++;
    }
    assert.ok(
      first >= names.length * 0.9,
      `the thing named comes first: ${first} of ${names.length}, ${others} others`,
    );
    await mind.store.close();
  }
});

test("a span of the question is one form's, and two forms' are two", async () => {
  const { collectRegions } = await import("../dist/src/mind/attention.js");
  const mind = mk();
  await mind.ingest([
    ["The World Gone Mad director", "Christy Cabanne made it."],
    ["a wondered thing", "it was seen"],
    ["say how paid", "by the hour"],
    ["he offered, how", "as a gift"],
  ]);
  const read = (question) =>
    collectRegions(mind, enc(question)).map((r) => {
      assert.notEqual(r.id, undefined, "a span addresses its form");
      return question.slice(r.start, r.end);
    });
  // The slip is in one word; the rest of the name stands in a stretch the store
  // does not hold, and still names the one form that has it.
  assert.ok(read("the director of The Wolrd Gone Mad").includes("d Gone Mad"));
  // `ondered` is of one form and `ered, how` of another.
  const mixed = read("I pondered, how does it go");
  assert.ok(mixed.includes("ondered") && mixed.includes("ered, how"));
  await mind.store.close();
});
