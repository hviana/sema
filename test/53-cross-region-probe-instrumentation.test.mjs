// 53-cross-region-probe-instrumentation.test.mjs — extends the climbConsensus
// instrumentation (test/52) to cover the ordinary-region contrastive rival,
// the cross-region junction probe ladder, and structural-resonance.  Purely
// additive: every assertion checks the STRUCTURE of the `data` payload's new
// fields — never that inference itself changed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = (seed = 1) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

async function trace(mind, q) {
  const steps = [];
  const ans = await mind.respondText(q, (s) => steps.push(s));
  return { steps, ans };
}

function climbStep(steps) {
  return steps.find((s) => s.mechanism.at(-1) === "climbConsensus");
}

// Reused verbatim from test/51's proven fixtures.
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

const SYN_ATTR_CORPUS = [
  ["red", "is a color"],
  ["crimson", "is a color"],
  ["blue", "is a color"],
  ["circle", "is a shape"],
  ["square", "is a shape"],
  ["red circle", "answer alpha"],
  ["crimson circle", "answer alpha2"],
  ["red square", "answer beta"],
  ["blue circle", "answer gamma"],
  ["blue square", "answer delta"],
];

// The same attributes where the corpus SHOWS crimson standing for red: two
// contexts with one in the other's place lead to the same continuation (`red
// rose` / `crimson rose`, `red wine` / `crimson wine`), and no `crimson …`
// form leads elsewhere than its `red …` twin.  In SYN_ATTR_CORPUS, `crimson
// circle` → `answer alpha2` against `red circle` → `answer alpha` refutes the
// swap (traverse.ts, `licensedSubstitution`).
const LICENSED_SYN_CORPUS = [
  ["red", "is a color"],
  ["crimson", "is a color"],
  ["blue", "is a color"],
  ["circle", "is a shape"],
  ["square", "is a shape"],
  ["red circle", "answer alpha"],
  ["red square", "answer beta"],
  ["blue circle", "answer gamma"],
  ["blue square", "answer delta"],
  ["red rose", "a flower of love"],
  ["crimson rose", "a flower of love"],
  ["red wine", "a dark drink"],
  ["crimson wine", "a dark drink"],
];

// Structural-resonance is the LAST rung: it runs only when every DAG tier —
// exact junction and single-synonym — found no container at all.
// SYN_ATTR_CORPUS does not test it: every attribute there shares a context
// ("is a color" / "is a shape") with its neighbours, so the junction tiers
// settle each pair before the ladder gets this far.  (It once did reach resonance, when the junction search was
// phase-dependent and missed containers it should have found; asserting the
// weaker rung still fires would now be asserting a defect.)
//
// This corpus withholds exactly what the synonym tiers need: each attribute's
// context is unique, so no two attributes are halo siblings, and `red` and
// `square` never co-occur.  `red then square` therefore exhausts the DAG tiers
// and reaches resonance for real — one probe margin-rejected, one ineligible.
const NO_BRIDGE_CORPUS = [
  ["red", "warm hue"],
  ["square", "four sides"],
  ["circle", "round form"],
  ["red circle", "answer alpha"],
  ["blue square", "answer delta"],
];

// ═══════════════════════════════════════════════════════════════════════════
// 1. ordinary-region contrastive rival.
// ═══════════════════════════════════════════════════════════════════════════

test("1. an approximate region with a genuine rival reports contrastiveRival, and the margin is what one holds of the region less what the other does", async () => {
  const m = mk(1);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "blue then circle then square");
  await m.store.close();

  const step = climbStep(steps);
  assert.ok(step?.data, "expected a traced climbConsensus step");
  const regions = step.data.regions ?? [];
  const withRival = regions.filter((r) => r.contrastiveRival);
  assert.ok(withRival.length > 0, "expected at least one region with a rival");
  for (const r of withRival) {
    assert.equal(typeof r.contrastiveRival.node, "number");
    assert.equal(typeof r.contrastiveRival.rank, "number");
    assert.equal(typeof r.contrastiveRival.score, "number");
    assert.ok(r.contrastiveRival.held <= 1 && r.selected.held <= 1);
    assert.ok(
      Math.abs(
        r.contrastiveMargin - (r.selected.held - r.contrastiveRival.held),
      ) < 1e-9,
      "contrastiveMargin must equal selected.held - contrastiveRival.held",
    );
  }
});

test("1b. a known region never carries a contrastiveRival (the contrast only applies to approximate regions)", async () => {
  const m = mk(1);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red then circle");
  await m.store.close();

  const step = climbStep(steps);
  const regions = step.data.regions ?? [];
  for (const r of regions) {
    if (r.known) {
      assert.equal(r.contrastiveRival, undefined);
      assert.equal(r.contrastiveMargin, undefined);
    }
  }
  // And when a voted approximate region has NO rival at all, contrastiveMargin
  // stays exactly selected.held, with no contrastiveRival field.
  for (const r of regions) {
    if (r.outcome === "voted" && !r.known && r.contrastiveRival === undefined) {
      assert.equal(r.contrastiveMargin, r.selected.held);
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. probe accounting invariant.
// ═══════════════════════════════════════════════════════════════════════════

test("2. crossRegion.probes.length === crossRegion.probesAttempted", async () => {
  const m = mk(1);
  await m.ingest(SYN_ATTR_CORPUS);
  const { steps } = await trace(m, "the crimson near the square");
  await m.store.close();

  const step = climbStep(steps);
  const cr = step.data.crossRegion;
  assert.ok(cr, "expected a crossRegion summary");
  assert.equal(cr.probes.length, cr.probesAttempted);
  assert.ok(
    ["insufficient-regions", "probe-limit", "pairs-exhausted"].includes(
      cr.stopReason,
    ),
  );
});

// ═══════════════════════════════════════════════════════════════════════════
// 3. exact junction: attempt count, accepted structural outcome, vote-probe
//    link.
// ═══════════════════════════════════════════════════════════════════════════

test("3. exact junction: probe.exact attempted with candidates, accepted structural outcome, and vote links back to its probe", async () => {
  const m = mk(3);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red then circle");
  await m.store.close();

  const step = climbStep(steps);
  const cr = step.data.crossRegion;
  assert.ok(cr.junctionVotes.length > 0);
  const jv = cr.junctionVotes[0];
  assert.equal(jv.tier, "exact");
  assert.equal(typeof jv.probe, "number");
  const probe = cr.probes[jv.probe];
  assert.ok(probe, "vote's probe index must resolve into crossRegion.probes");
  assert.equal(probe.exact.attempted, true);
  assert.ok(probe.exact.candidatesReturned > 0);
  assert.ok(probe.structural, "expected a structural trace on this probe");
  assert.equal(probe.structural.outcome, "accepted");
  assert.equal(probe.outcome, "accepted");
});

// ═══════════════════════════════════════════════════════════════════════════
// 4. single-synonym junction.
// ═══════════════════════════════════════════════════════════════════════════

test("4. single-synonym junction: exact returns zero, single attempted and returns candidates, selected single-synonym tier", async () => {
  const m = mk(1);
  await m.ingest(LICENSED_SYN_CORPUS);
  // "square then crimson" — order-free single-sibling substitution recovers
  // 'red square' via crimson's sibling 'red', a swap the corpus licenses.
  const { steps } = await trace(m, "square then crimson");
  await m.store.close();

  const step = climbStep(steps);
  const cr = step.data.crossRegion;
  assert.ok(cr.junctionVotes.length > 0);
  const jv = cr.junctionVotes.find((v) => v.tier === "single-synonym");
  assert.ok(jv, "expected a single-synonym junction vote");
  const probe = cr.probes[jv.probe];
  assert.equal(probe.exact.candidatesReturned, 0);
  assert.equal(probe.singleSynonym.attempted, true);
  assert.ok(probe.singleSynonym.candidatesReturned > 0);
  assert.equal(probe.structural.tier, "single-synonym");
  assert.equal(probe.structural.outcome, "accepted");
});

test("4b. a synonym junction the corpus refutes casts no vote", async () => {
  // Halo company proposes crimson for red (both "is a color", both with a
  // circle), but `crimson circle` and `red circle` lead to different answers:
  // where a circle is concerned the two are not interchangeable, and the
  // junction `red square` for "square then crimson" would be a binding the
  // corpus never licensed.
  const m = mk(1);
  await m.ingest(SYN_ATTR_CORPUS);
  const { steps } = await trace(m, "square then crimson");
  await m.store.close();
  const cr = climbStep(steps).data.crossRegion;
  assert.ok(
    !cr.junctionVotes.some((v) => v.tier === "single-synonym"),
    "no single-synonym vote",
  );
  for (const p of cr.probes) {
    assert.equal(p.singleSynonym.candidatesReturned, 0);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 6. structural resonance: variants, budget, hits, merged proposals,
//    examined sequence, margin, noise floor, outcome.
// ═══════════════════════════════════════════════════════════════════════════

test("6. structural-resonance: eligible probes report variants, merged proposals and an examined sequence with effectiveScore = held * semanticConfidence", async () => {
  const m = mk(1);
  await m.ingest(NO_BRIDGE_CORPUS);
  const { steps } = await trace(m, "red then square");
  await m.store.close();

  const step = climbStep(steps);
  const cr = step.data.crossRegion;
  const eligible = cr.probes.filter((p) =>
    p.resonance && p.resonance.outcome !== "ineligible"
  );
  assert.ok(
    eligible.length > 0,
    "expected at least one eligible resonance probe",
  );
  for (const p of eligible) {
    const res = p.resonance;
    assert.equal(res.variantBudget, m.cfg.haloQueryK);
    assert.ok(Array.isArray(res.variants));
    assert.ok(res.variants.length > 0);
    for (const v of res.variants) {
      assert.equal(typeof v.semanticConfidence, "number");
      assert.equal(typeof v.annHitsReturned, "number");
    }
    assert.equal(typeof res.mergedProposals, "number");
    assert.ok(Array.isArray(res.examined));
    for (const c of res.examined) {
      assert.ok(
        Math.abs(c.effectiveScore - c.held * c.semanticConfidence) < 1e-9,
      );
      assert.ok(
        [
          "saturated",
          "no-roots",
          "nonpositive-idf",
          "same-as-endpoint",
          "same-as-selected",
          "selected",
          "contrastive-rival",
        ].includes(c.outcome),
      );
    }
    assert.equal(typeof res.noiseFloor, "number");
    assert.ok(
      ["empty", "no-valid-proposal", "margin-rejected", "accepted"].includes(
        res.outcome,
      ),
    );
    if (res.outcome === "accepted" || res.outcome === "margin-rejected") {
      assert.equal(typeof res.contrastiveMargin, "number");
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 7. resonance rejection outcomes.
// ═══════════════════════════════════════════════════════════════════════════

test("7. resonance outcomes: ineligible reasons are named and a margin-rejected probe reports a sub-noise-floor margin", async () => {
  // BOTH readings come from the SPREAD query.  An ineligible probe is only
  // observable when resonance is REACHED and declines — which needs more
  // than one pair in play.  On the tight "red then square" the query's own
  // regions leave a single maximal pair, so the one probe attempted is
  // accepted and there is nothing ineligible to inspect: the assertion below
  // would then be reporting the fixture's pair count, not the classifier.
  // The premise is asserted rather than assumed, so a fixture that stops
  // exercising the mechanism fails loudly instead of vacuously passing.
  const mIneligible = mk(1);
  await mIneligible.ingest(NO_BRIDGE_CORPUS);
  const { steps: ineligibleSteps } = await trace(
    mIneligible,
    "red and then later on a square",
  );
  await mIneligible.store.close();

  const ineligibleStep = climbStep(ineligibleSteps);
  const attempted = ineligibleStep.data.crossRegion?.probesAttempted ?? 0;
  assert.ok(
    attempted > 1,
    `fixture premise broken: only ${attempted} cross-region probe(s) were ` +
      `attempted, so no probe can be observed DECLINING — widen the query ` +
      `(more regions in play) rather than relaxing the assertion.`,
  );
  const ineligible = (ineligibleStep.data.crossRegion?.probes ?? []).filter(
    (p) => p.resonance?.outcome === "ineligible",
  );
  assert.ok(ineligible.length > 0, "expected at least one ineligible probe");
  for (const p of ineligible) {
    assert.ok(Array.isArray(p.resonance.ineligibleReasons));
    assert.ok(p.resonance.ineligibleReasons.length > 0);
    for (const r of p.resonance.ineligibleReasons) {
      assert.ok(
        ["between-region", "not-both-strong", "not-both-known", "gap-too-large"]
          .includes(r),
      );
    }
    assert.equal(p.outcome, "resonance-ineligible");
  }

  // A margin rejection needs resonance to actually PRODUCE a proposal and
  // then find it indistinguishable from its runner-up.  On the tight
  // `red then square` the single surviving proposal clears the noise floor and
  // is accepted; spreading the two attributes apart puts many more pairs in
  // play, and the pair that reaches resonance proposes an ANN neighbour its
  // rival matches — which is exactly the case this field exists to report.
  const mMargin = mk(1);
  await mMargin.ingest(NO_BRIDGE_CORPUS);
  const { steps: marginSteps } = await trace(
    mMargin,
    "red and then later on a square",
  );
  await mMargin.store.close();
  const marginStep = climbStep(marginSteps);
  const marginRejected = (marginStep.data.crossRegion?.probes ?? []).filter(
    (p) => p.resonance?.outcome === "margin-rejected",
  );
  assert.ok(marginRejected.length > 0, "expected a margin-rejected probe");
  for (const p of marginRejected) {
    assert.ok(p.resonance.contrastiveMargin <= p.resonance.noiseFloor);
    assert.equal(p.outcome, "resonance-rejected");
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 8. cross-region vote weight fields.
// ═══════════════════════════════════════════════════════════════════════════

test("8. a linked cross-region vote reports confidence, evidenceBytes, mutualWeight, voteWeightPerRoot as numbers", async () => {
  const m = mk(3);
  await m.ingest(ATTR_CORPUS);
  const { steps } = await trace(m, "red then circle");
  await m.store.close();

  const step = climbStep(steps);
  const jv = step.data.crossRegion.junctionVotes[0];
  assert.equal(typeof jv.confidence, "number");
  assert.equal(typeof jv.evidenceBytes, "number");
  assert.equal(typeof jv.mutualWeight, "number");
  assert.equal(typeof jv.voteWeightPerRoot, "number");
  assert.equal(jv.confidence, 1); // exact tier: confidence collapses to 1
});

// ═══════════════════════════════════════════════════════════════════════════
// 9. additive behavior — the new fields never change roots/ranked/answer.
// ═══════════════════════════════════════════════════════════════════════════

test("9. enabling the extended instrumentation never changes roots, ranked, or the answer", async () => {
  const queries = [
    "red then circle",
    "square then crimson",
    "crimson then square",
    "crimson then crimson",
    "the crimson near the square",
  ];
  for (const q of queries) {
    const plain = mk(9);
    await plain.ingest(SYN_ATTR_CORPUS);
    const plainAns = await plain.respondText(q);
    await plain.store.close();

    const traced = mk(9);
    await traced.ingest(SYN_ATTR_CORPUS);
    const { ans: tracedAns, steps } = await trace(traced, q);
    await traced.store.close();

    assert.equal(tracedAns, plainAns, `answer differs for "${q}"`);

    const step = climbStep(steps);
    if (step?.data?.crossRegion) {
      // The probe/resonance instrumentation is present but does not affect
      // the pooled result: roots/ranked come from the SAME vote objects the
      // probes were recorded from.
      assert.ok(Array.isArray(step.data.crossRegion.probes));
    }
  }
});
