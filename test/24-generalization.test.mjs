// 24-generalization.test.mjs — GENERALIZATION VIA THE REASONER.
//
// Sema is a RAG+reasoner mind. The RAG half is resonance search over the DAG;
// the reasoner half explores the DAG's STRUCTURE (the consensus climb, the
// alignment read, the multi-hop walk). The reasoner is the PRIMARY component,
// not a fallback: it must produce answers the retrieval half cannot reach at
// all — a value never stored, a LIST synthesized from an unseen sentence, a
// SUMMARY generated in a learnt shape, an answer that fuses SEVERAL distinct
// points of attention.
//
// GAP 1  — the reasoner is primary, not a fallback. A query whose answer is a
//          value NEVER stored (a generated list / summary) has no node to
//          retrieve; only structural reasoning can answer it. The produced
//          answer must therefore NOT be any stored node — proof it was derived,
//          not recalled.
//
// GAP 3.1 — the consensus climb must not resolve to a SINGLE point of attention. A
//          query naming K unrelated distinctive topics (K ≥ 2) decomposes into K
//          independent roots; the reasoner must sequence them by evidence and
//          combine all into one coherent answer — not silently drop any. (The
//          trace must also surface more than one ordered anchor.)  The forest
//          read-out is generic for any K: each point by what it says that
//          none before it does, span-disjoint.  Tests here cover
//          K = 2 (the minimum multi-root case).
//
// GAP 3.2 — extraction must read MULTIPLE pieces, not one span. A
//          skill whose answer is several NON-CONTIGUOUS spans of its context
//          (a list, a summary) must transfer to an unseen sentence: read every
//          analogous piece and synthesize them in the learnt shape — generating
//          something entirely new.
//
// The assertions are literal / marker-based and corpus-independent.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { climbAttentionAll } from "../dist/src/mind/attention.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = () =>
  new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
const ask = async (m, q) =>
  (await m.respondText(q)).replace(/\s+/g, " ").trim();

// ─────────────────────────────────────────────────────────────────────────
// GAP 3.2 — MULTI-PIECE EXTRACTION: generate a LIST from an unseen sentence.
//
// The skill: "The team includes X, Y, and Z." → "X, Y, Z". The answer is NOT a
// contiguous span of the context (the context has an "and" the answer drops), so
// it is THREE spans that must each be read from the query and re-joined in the
// learnt shape. Asked an unseen sentence, the mind must produce the analogous
// list — three values it was never told, assembled into a string never stored.
// ─────────────────────────────────────────────────────────────────────────
test("3.2 — a LIST skill generates an unseen list (multi-piece extraction)", async () => {
  const m = mk();
  const taught = [
    ["The team includes Alice, Bob, and Carol.", "Alice, Bob, Carol"],
    ["The team includes Dan, Eve, and Frank.", "Dan, Eve, Frank"],
    ["The team includes Gina, Hank, and Iris.", "Gina, Hank, Iris"],
    ["The team includes Jack, Kate, and Leo.", "Jack, Kate, Leo"],
  ];
  await m.ingest(taught);

  const got = await ask(m, "The team includes Mona, Nick, and Omar.");

  // Every unseen member must appear — the pieces were read from the QUESTION.
  for (const name of ["Mona", "Nick", "Omar"]) {
    assert.ok(
      got.includes(name),
      `list must contain the unseen member "${name}" — got "${got}"`,
    );
  }
  // It must be NEW: not a verbatim copy of any taught answer (proof it was
  // generated, not recalled — GAP 1).
  for (const [, ans] of taught) {
    assert.notEqual(
      got,
      ans,
      `answer "${got}" is a recalled exemplar, not generated`,
    );
  }
  // And it must NOT leak a taught member (a single-span read would return one
  // stored list wholesale).
  for (const stale of ["Alice", "Gina", "Jack", "Carol", "Iris", "Leo"]) {
    assert.ok(
      !got.includes(stale),
      `answer leaked a stored member "${stale}": "${got}"`,
    );
  }
  await m.store.close();
});

// GAP 3.2 (b) — SUMMARY generation: the answer is a SUBSET of the context's
// words (non-contiguous salient spans). The skill transfers to an unseen
// sentence, generating a summary of words drawn from the QUESTION itself.
test("3.2 — a SUMMARY skill generates an unseen summary from salient spans", async () => {
  const m = mk();
  await m.ingest([
    [
      "The report notes that revenue rose sharply across Europe.",
      "revenue rose Europe",
    ],
    [
      "The report notes that profit fell steeply across Asia.",
      "profit fell Asia",
    ],
    [
      "The report notes that output grew slowly across Africa.",
      "output grew Africa",
    ],
    [
      "The report notes that demand dropped quickly across America.",
      "demand dropped America",
    ],
  ]);

  const got = await ask(
    m,
    "The report notes that traffic surged massively across Oceania.",
  );

  // The generated summary must draw its salient words from the unseen sentence.
  const salient = ["traffic", "surged", "Oceania"];
  const present = salient.filter((w) => got.includes(w)).length;
  assert.ok(
    present >= 2,
    `summary must synthesize the unseen sentence's salient words ` +
      `(got ${present}/3 of ${salient.join(",")}) — "${got}"`,
  );
  // Not a recalled exemplar.
  assert.ok(
    !got.includes("revenue") && !got.includes("Europe") &&
      !got.includes("Asia"),
    `summary leaked stored words: "${got}"`,
  );
  await m.store.close();
});

// GAP 3.2 (c) — multi-piece extraction COMPOSES with a reasoning hop. Generating
// the list is one stage of a single pipeline, not an isolated branch.
test("3.2 — multi-piece extraction composes with a downstream hop", async () => {
  const m = mk();
  await m.ingest([
    ["The pair includes Alice and Bob.", "Alice and Bob"],
    ["The pair includes Dan and Eve.", "Dan and Eve"],
    ["The pair includes Gina and Hank.", "Gina and Hank"],
  ]);
  // A fact keyed on the exact string the skill will generate.
  await m.ingest(["Mona and Nick", "Mona and Nick lead the project"]);

  const got = await ask(m, "The pair includes Mona and Nick.");
  // The whole answer: no other pair is voiced beside it.
  assert.equal(got, "Mona and Nick lead the project");
  await m.store.close();
});

// ─────────────────────────────────────────────────────────────────────────
// GAP 3.1 — MULTIPLE ORDERED POINTS OF ATTENTION.
//
// A scaffolding-dominated corpus (17-intelligence's pathology). A query names TWO
// unrelated distinctive topics under the shared scaffolding. The consensus climb
// must not pick ONE: it must expose two independent roots, the reasoner grounds
// each and fuses both. The answer must carry a marker of BOTH records.
// ─────────────────────────────────────────────────────────────────────────
const SYS =
  "You are a helpful and harmless assistant.\n\nYou are not allowed to use any tools.\n";

/** A two-topic query that measures the MECHANISM, not a tiling coincidence.
 *
 *  Consensus counts one vote per REGION, and regions are the perceived tree's
 *  interior nodes — so how many votes a topic raises depends on how many
 *  pieces the content cuts happen to split its text into.  The previous query
 *  ("...gender equality at work, and also the 1992 Dream Team.") referred to
 *  each topic by a PARAPHRASE, and the two paraphrases tiled unequally: the
 *  first raised 9 regions, the second 2, for evidence that is otherwise
 *  comparable.  It committed two roots under one fold and one under another —
 *  it was measuring segmentation luck, and passing by it.
 *
 *  This query names both topics with their TRAINED phrases, in the same
 *  grammatical frame, so each contributes comparable evidence by
 *  construction.  {@link assertComparableEvidence} then checks that premise
 *  explicitly: if a future change unbalances the tiling, these tests say so
 *  in as many words instead of failing as a mysterious root count. */
const TWO_TOPIC_QUERY = SYS +
  "Tell me about gender equality in the workplace and about the 1992 " +
  "Dream Team basketball squad.";

/** A single-topic control for the same fixture — one topic must dominate. */
const ONE_TOPIC_QUERY = SYS +
  "Describe the importance of gender equality in the workplace.";

/** The premise the two-topic assertions rest on: BOTH topics must actually
 *  raise comparable evidence.  Two points of attention are only expected when
 *  the vote distribution has no dominant winner — that IS the mechanism under
 *  test, so the premise is asserted
 *  rather than assumed.  The bar is the fold's own quantum: a topic that
 *  out-votes the other by more than W is genuinely dominant, and one root
 *  would then be the CORRECT answer. */
async function assertComparableEvidence(m, query, W = 4) {
  // Read the RANKED CANDIDATES, not the committed roots: how many roots get
  // committed is the very thing under test, so checking the premise against
  // them would be circular.  climbAttentionAll exposes the distribution the
  // commit decision is made FROM.
  const { ranked } = await climbAttentionAll(
    m,
    new TextEncoder().encode(query),
    16,
  );
  assert.ok(
    ranked.length >= 2,
    "fixture premise: the query must raise at least two candidate anchors " +
      "for a two-topic reading to be possible at all",
  );
  const ratio = ranked[0].vote / ranked[1].vote;
  assert.ok(
    ratio < W,
    `fixture premise broken: the top topic out-votes the second by ` +
      `${ratio.toFixed(2)}x (bar ${W}x), so ONE root is the correct read and ` +
      `these tests are no longer measuring multi-topic attention.  Re-balance ` +
      `the fixture rather than relaxing the assertion.`,
  );
}

async function twoTopicMind() {
  const m = mk();
  await m.ingest([
    [
      SYS + "Describe the importance of gender equality in the workplace.",
      "Gender equality means equal chances to be hired and promoted.",
    ],
    [
      SYS + "Provide a summary of the 1992 Dream Team basketball squad.",
      "The Dream Team won gold in Barcelona in 1992.",
    ],
    [
      SYS + "Explain how photosynthesis converts sunlight into energy.",
      "Photosynthesis binds carbon dioxide and water into sugar.",
    ],
    [
      SYS + "Summarize the causes of the fall of the Western Roman Empire.",
      "The Western Roman Empire fell from overreach and migration.",
    ],
  ]);
  return m;
}

test("3.1 — a two-topic query fuses BOTH points of attention", async () => {
  const m = await twoTopicMind();
  await assertComparableEvidence(m, TWO_TOPIC_QUERY);
  const got = await ask(m, TWO_TOPIC_QUERY);
  await m.store.close();

  const hasEquality = /hired|promoted|equal chances/i.test(got);
  const hasDreamTeam = /Barcelona|gold|Dream Team/i.test(got);
  assert.ok(
    hasEquality && hasDreamTeam,
    `a two-topic query must answer BOTH points of attention — ` +
      `equality=${hasEquality} dreamTeam=${hasDreamTeam} — got "${got}"`,
  );
});

test("3.1 — the second topic is fused on its OWN wording, never on a sub-window anchor", async () => {
  // The trap: the region
  // `ace and ` — inside the OTHER topic's words, "workplace and about" — had a
  // saturated window replaced by its unsaturated 2-byte prefix `e `, that
  // sub-window anchor voted for the Dream Team context, and its position was
  // the "second cluster" the dispersion gate let the topic through on.  The
  // fusion passed on scaffolding.  Pinned here: the Dream Team root is a
  // committed point of attention no contributing region of which lies outside the
  // topic's own words, AND it is fused into the answer.
  const m = await twoTopicMind();
  let anchors = null;
  const got = await m.respondText(TWO_TOPIC_QUERY, (s) => {
    // The question's own climb — a further topic's market climbs its stretch,
    // in the stretch's coordinates, under a nested `think`.
    const outer = s.mechanism.filter((x) => x === "think").length === 1;
    if (outer && s.mechanism.at(-1) === "climbConsensus" && s.data?.anchors) {
      anchors = s.data.anchors;
    }
  });
  const topic = (a) =>
    new TextDecoder().decode(m.store.bytes(a.anchor)).includes("Dream Team");
  const root = anchors?.find((a) => a.commit.status === "root" && topic(a));
  await m.store.close();
  assert.ok(root, "the Dream Team context must be a committed root");
  const own = TWO_TOPIC_QUERY.indexOf(" the 1992 Dream Team");
  const foreign = root.contributingSpans.filter(([, e]) => e <= own);
  assert.deepEqual(
    foreign,
    [],
    `the Dream Team root is supported from outside its own words: ` +
      JSON.stringify(foreign.map(([s, e]) => TWO_TOPIC_QUERY.slice(s, e))),
  );
  assert.match(got, /Barcelona|gold|Dream Team/i);
});

test("3.1 — the trace surfaces MORE THAN ONE ordered anchor for a two-topic query", async () => {
  const m = await twoTopicMind();
  const steps = [];
  await assertComparableEvidence(m, TWO_TOPIC_QUERY);
  await m.respondText(TWO_TOPIC_QUERY, (s) => steps.push(s));
  await m.store.close();

  // The consensus climb must expose the attention forest — more than one ordered
  // anchor — not a single winner. (Emitted as the outputs of the climb step.)
  const climbs = steps.filter((s) => s.mechanism.at(-1) === "climbConsensus");
  assert.ok(climbs.length > 0, "no climbConsensus step was traced");
  const maxAnchors = Math.max(...climbs.map((s) => s.outputs.length));
  assert.ok(
    maxAnchors >= 2,
    `climbConsensus resolved a single point of attention ` +
      `(max anchors ${maxAnchors}); the reasoner must order MULTIPLE`,
  );

  // The fusion of the further point must itself be traced (traceability, I10).
  assert.ok(
    steps.some((s) => s.mechanism.at(-1) === "fuseAttention"),
    "the multi-root fusion was not surfaced in the rationale",
  );

  // …and the multi-root path must keep the rationale a SOUND, rooted DAG (no
  // dangling / forward / self edges introduced by the new mechanisms).
  const byIndex = new Map();
  const emitPos = new Map();
  steps.forEach((s, pos) => {
    byIndex.set(s.index, s);
    emitPos.set(s.index, pos);
  });
  for (const s of steps) {
    if (s.parent !== -1) {
      assert.ok(
        byIndex.has(s.parent) && s.parent < s.index,
        `bad parent @${s.index}`,
      );
    }
    for (const d of s.dependsOn) {
      assert.ok(
        d !== s.index && byIndex.has(d) && d < s.index,
        `bad dep @${s.index}`,
      );
      if (d !== s.parent) {
        assert.ok(
          emitPos.get(d) < emitPos.get(s.index),
          `bad emit order @${s.index}`,
        );
      }
    }
  }
  const root = byIndex.get(0);
  assert.deepEqual(root.mechanism, ["respond"], "root is not respond");
  assert.equal(root.parent, -1, "root has a parent");
});

// GAP 3.1 — a SINGLE-topic query must still resolve to ONE answer (no spurious
// second root injected). The multi-root machinery must be dominance-gated so it
// never degrades the scaffolding-dominated single-topic case that 17-intelligence pins.
test("3.1 — a single-topic query is not fragmented", async () => {
  const m = await twoTopicMind();
  // A single distinctive topic (resolves cleanly at baseline). The multi-root
  // machinery must NOT drag in an unrelated second record.
  const got = await ask(
    m,
    SYS + "the importance of gender equality in the workplace",
  );
  await m.store.close();
  assert.ok(
    /hired|promoted|equal chances/i.test(got),
    `single topic lost: "${got}"`,
  );
  // Must not have dragged in an unrelated record.
  assert.ok(
    !/Barcelona|photosynthesis|Roman/i.test(got),
    `single topic fragmented: "${got}"`,
  );
});

// GAP 3.1 — the TOPIC count is the data's own answer, not a tuned threshold: a
// question of K topics gets exactly K answers, in its order.  What an answer
// leaves unexplained of the question is asked again (closure.md), so the count
// is no reading of the votes: they rank the topics first, and may go on to
// scraps no topic explains.
test("3.1 — the number of topics is read from the question, not a constant", async () => {
  const m = await twoTopicMind();
  const climb = async (q) =>
    (await m.climbAttention(new TextEncoder().encode(q), 16)).length;
  await assertComparableEvidence(m, TWO_TOPIC_QUERY);

  assert.equal(
    await climb(ONE_TOPIC_QUERY),
    1,
    "a single-topic query must yield exactly one root (no fragmentation)",
  );
  // The topics come first, whatever scraps come after them.
  const said = new Set(
    (await m.climbAttention(new TextEncoder().encode(TWO_TOPIC_QUERY), 16))
      .slice(0, 2)
      .map((r) => new TextDecoder().decode(m.store.bytes(r.anchor)))
      .map((t) => /gender equality/.test(t) ? 0 : /Dream Team/.test(t) ? 1 : 2),
  );
  assert.deepEqual([...said].sort(), [0, 1]);

  const topics = [
    [
      "gender equality in the workplace",
      "Gender equality means equal chances to be hired and promoted.",
    ],
    [
      "the 1992 Dream Team basketball squad",
      "The Dream Team won gold in Barcelona in 1992.",
    ],
    [
      "how photosynthesis converts sunlight into energy",
      "Photosynthesis binds carbon dioxide and water into sugar.",
    ],
    [
      "the fall of the Western Roman Empire",
      "The Western Roman Empire fell from overreach and migration.",
    ],
  ];
  for (let k = 1; k <= topics.length; k++) {
    const asked = topics.slice(0, k);
    const got = await ask(
      m,
      `${SYS}Tell me about ${asked.map(([t]) => t).join(" and about ")}.`,
    );
    assert.equal(got, asked.map(([, a]) => a).join(""), `K = ${k}`);
  }
  await m.store.close();
});

test("3.1 — a topic is what the question spells out: two are two, a stray word is none", async () => {
  // Names share no part, so a word of one is a word of one context.
  const syl = "bar cel dor fen gul hap jin kor lum mav nis pol".split(" ");
  const name = (i) =>
    [0, 5].map((d) => syl[(i + d) % 12] + syl[(i * 5 + d + 3) % 12] + (i % 7))
      .join(" ");
  const facts = Array.from({ length: 60 }, (_, i) => [
    `Who is the keeper of ${name(i)}?`,
    `answer ${i}`,
  ]);
  const m = mk();
  await m.ingest(facts);
  const topics = async (q) =>
    (await m.climbAttention(new TextEncoder().encode(q), 16)).map((r) =>
      new TextDecoder().decode(m.store.bytes(r.anchor))
    );
  const holds = (found, i) => found.some((t) => t.includes(name(i)));
  let both = 0, stray = 0;
  for (let i = 0; i < 24; i++) {
    const j = i + 24;
    const two = await topics(`keeper of ${name(i)}, and that of ${name(j)}`);
    if (holds(two, i) && holds(two, j)) both++;
    const one = await topics(
      `about ${name(i)} and its keeper, ${name(j).split(" ")[0]}`,
    );
    assert.ok(one[0].includes(name(i)), `${name(i)} is the topic`);
    if (one.length > 1) stray++;
  }
  assert.ok(both >= 22, `both topics found in ${both} of 24`);
  assert.ok(stray <= 2, `a stray word became a topic in ${stray} of 24`);
  await m.store.close();
});

// ─────────────────────────────────────────────────────────────────────────
// GAP 1 — the reasoner is PRIMARY: the produced answer is DERIVED, not recalled.
// The generated list is not any stored node — retrieval literally cannot return
// it, so the answer proves the reasoner is doing the work.
// ─────────────────────────────────────────────────────────────────────────
test("1 — the generated answer is not a stored node (derived, not retrieved)", async () => {
  const m = mk();
  await m.ingest([
    ["The team includes Alice, Bob, and Carol.", "Alice, Bob, Carol"],
    ["The team includes Dan, Eve, and Frank.", "Dan, Eve, Frank"],
    ["The team includes Gina, Hank, and Iris.", "Gina, Hank, Iris"],
  ]);
  const got = await ask(m, "The team includes Mona, Nick, and Omar.");

  // If this exact string were retrievable, it would resolve to a node; it must
  // not — it was assembled by the reasoner from the query's own bytes.
  const node = m.store.findLeaf?.(new TextEncoder().encode(got)) ?? null;
  assert.equal(
    node,
    null,
    `the generated answer "${got}" is a stored leaf — not derived`,
  );
  assert.ok(
    got.includes("Mona") && got.includes("Omar"),
    `not generated: "${got}"`,
  );
  await m.store.close();
});
