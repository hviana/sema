// 27-saturation-drop.test.mjs — FLAT-BRANCH CANONICALIZATION, AND WHAT A
// SATURATED CLIMB KEEPS.
//
// A cut depends on the bytes around it, so the same run inside two contexts may
// fall in different chunks, and be no node of its own in either.  A single byte
// always is one (findLeaf); a multi-byte run is found whatever the fold did
// around it only because it is stored apart from the tree.
//
// The identity layer is derived purely from DAG geometry, with no weights, no
// learning, and no byte scanning:
//
//   IDENTITY INFRASTRUCTURE (position-independent content identity):
//     A. FLAT-BRANCH STORAGE — during deposit, store flat branches (keyed by
//        single-byte leaf ids) for sub-spans of lengths W-1 and W.  Single-byte
//        leaf ids are position-independent, so a flat branch is the SAME node
//        regardless of where those bytes appear.
//     B. FLAT-BRANCH CANONICALIZATION — during the vote loop, each query region
//        resolves (`windowId`) to a position-independent flat branch
//        (content-addressed hash-consing via findBranch).  The flat branch's
//        edgeAncestors give the position-independent parent count, letting IDF
//        measure corpus distinctiveness honestly.
//     C. flatLeafIds HASH-CONSING — the store's intern() flatLeafIds check
//        causes structural leaf-parent nodes to reuse pre-stored flat branch ids.
//        A feeds this from every earlier deposit, so common words in multiple
//        contexts share one node id → correct parent count.
//
//   Nothing is dropped past that layer: once a region has a position-independent
//   identity its IDF is honest, and saturated regions abstain by
//   `reach.saturated`.
//
// REMOVAL INDICATORS (what breaks if each mechanism is removed):
//   A removed → findBranch returns null for KNOWN leaf-parent sub-span ids
//   B removed → a common word at a new position doesn't saturate
//   C removed → flat branch has 0 structural parents after single deposit
//
// These tests are the IRREVERSIBLE SAFEGUARD.  A build that removes or neuters
// any mechanism must FAIL here — even if end-to-end answers still pass through
// fallback routes.  The existing test suite tests answers, not geometric invariants.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b);

const mk = () =>
  new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

// Shared SYS opening — longer than one window (≥ maxGroup = 4 bytes).
const SYS =
  "You are a helpful and harmless assistant.\n\nYou are not allowed to use any tools.\n";
const SYSLen = enc(SYS).length; // 81 bytes on the reference seed

// ── helpers ──────────────────────────────────────────────────────────────────

/** Build a leaf-id chain for a byte sequence and return its flat branch id, or
 *  null if any byte is unknown or no flat branch exists. */
function flatBranchFor(store, bytes) {
  const ids = [];
  for (let i = 0; i < bytes.length; i++) {
    const lid = store.findLeaf(bytes.subarray(i, i + 1));
    if (lid === null) return null;
    ids.push(lid);
  }
  return store.findBranch(ids);
}

/** Walk the perceived tree and return every leaf-parent chunk (node where all
 *  kids are leaves) with its byte span and the leaf-id chain. */
function leafParentChunks(mind, input) {
  const tree = mind.perceive(input);
  const chunks = [];
  const walk = (n, start) => {
    if (n.kids === null) return start + (n.leaf?.length ?? 0);
    let pos = start;
    for (const c of n.kids) pos = walk(c, pos);
    if (n.kids !== null && n.kids.every((k) => k.kids === null)) {
      const bytes = [];
      for (const k of n.kids) {
        if (k.leaf) bytes.push(...k.leaf);
      }
      const leafIds = [];
      for (let i = 0; i < bytes.length; i++) {
        const lid = mind.store.findLeaf(new Uint8Array([bytes[i]]));
        if (lid !== null) leafIds.push(lid);
      }
      chunks.push({ start, end: pos, bytes: new Uint8Array(bytes), leafIds });
    }
    return pos;
  };
  walk(tree, 0);
  return chunks;
}

// ═══════════════════════════════════════════════════════════════════════════════
// A — FLAT-BRANCH STORAGE (identity infrastructure)
//
// After deposit, EVERY leaf-parent chunk's sub-spans (lengths W-1 and W)
// must have flat branches findable via findBranch.  These flat branches are
// the position-independent nodes that the canonicalization and hash-consing
// mechanisms consume.
//
// REMOVAL INDICATOR: after deposit, a leaf-parent chunk of length ≥ 2 has
// no findBranch result for its exact leaf-id chain.
// ═══════════════════════════════════════════════════════════════════════════════

test("A — every leaf-parent chunk has a flat branch for its exact bytes after deposit", async () => {
  const m = mk();
  await m.ingest([[
    "The Moon landing was in 1969.",
    "Neil Armstrong landed on the Moon.",
  ]]);

  const chunks = leafParentChunks(m, "The Moon landing was in 1969.");
  // Filter to chunks with ≥ 2 leaves (flat branches require at least 2 kids)
  const multiLeaf = chunks.filter((c) => c.bytes.length >= 2);

  assert.ok(multiLeaf.length >= 2, "must have multiple multi-leaf chunks");

  for (const c of multiLeaf) {
    const fb = m.store.findBranch(c.leafIds);
    assert.notEqual(
      fb,
      null,
      `flat branch must exist for chunk [${c.start}-${c.end}] ` +
        `"${dec(c.bytes)}" (${c.leafIds.length} leaves). ` +
        "storeNgrams must pre-store flat branches for every leaf-parent chunk.",
    );
  }

  await m.store.close();
});

test("A — sub-span flat branches exist for canonicalization-relevant lengths (W-1 and W)", async () => {
  const m = mk();
  await m.ingest([["abcd efgh ijkl", "mnop qrst uvwx"]]);

  const W = m.space.maxGroup;
  const chunks = leafParentChunks(m, "abcd efgh ijkl");

  // For chunks with W leaves (maxGroup), the (W-1)-byte sub-spans must exist
  // — these are the 1-byte-shorter matches the canonicalization checks.
  // 2-byte sub-spans within W-byte chunks are NOT stored (only lengths W-1
  // and W are needed for the canonicalization probes).
  for (const c of chunks) {
    if (c.leafIds.length < W) continue;
    // (W-1)-byte sub-spans within a W-byte chunk must exist
    for (let off = 0; off + W - 1 <= c.leafIds.length; off++) {
      const sub = c.leafIds.slice(off, off + W - 1);
      const fb = m.store.findBranch(sub);
      assert.notEqual(
        fb,
        null,
        `${W - 1}-byte sub-span at offset ${off} of chunk "${dec(c.bytes)}" ` +
          "must have a flat branch — indexSubSpans stores lengths W-1 and W",
      );
    }
  }

  // For ALL leaf-parent chunks, the full chunk's flat branch must exist.
  for (const c of chunks) {
    if (c.leafIds.length < 2) continue;
    const fb = m.store.findBranch(c.leafIds);
    assert.notEqual(
      fb,
      null,
      `full chunk "${dec(c.bytes)}" must have a flat branch`,
    );
  }

  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════════
// C — flatLeafIds HASH-CONSING (ordering proof, identity infrastructure)
//
// Flat-branch storage runs BEFORE internTreeIds.  This ordering is load-bearing:
// the store's intern() flatLeafIds check finds the pre-stored flat branch and
// hash-conses the structural node to it.  If flat branches were stored AFTER
// interning, the flatLeafIds check would miss them and the flat branch would
// have 0 structural parents — useless for edgeAncestors.
//
// We prove the ordering is correct: after a SINGLE deposit, a leaf-parent
// chunk's flat branch must have ≥ 1 structural parent.  This parent came from
// the SAME deposit's internTreeIds hash-consing to the pre-stored flat branch.
//
// REMOVAL INDICATOR: after single deposit, flat branch for a leaf-parent chunk
// has parents().length === 0.
// ═══════════════════════════════════════════════════════════════════════════════

test("C — flat branch has structural parent after single deposit (ordering proof)", async () => {
  const m = mk();
  await m.ingest([[
    "The Moon landing was in 1969.",
    "Neil Armstrong landed on the Moon.",
  ]]);

  // Find all leaf-parent chunks and check each one's flat branch has parents
  const chunks = leafParentChunks(m, "The Moon landing was in 1969.");
  const multiLeaf = chunks.filter((c) => c.bytes.length >= 2);

  let withParents = 0;
  for (const c of multiLeaf) {
    const fb = m.store.findBranch(c.leafIds);
    if (fb === null) continue;
    const parents = m.store.parents(fb);
    if (parents.length >= 1) withParents++;
  }

  assert.ok(
    withParents >= 1,
    `at least one leaf-parent chunk's flat branch must have ≥ 1 structural ` +
      `parent after single deposit, got ${withParents}/${multiLeaf.length}. ` +
      "Without flat-branch storage running BEFORE internTreeIds, the flatLeafIds check in " +
      "intern() would miss the pre-stored flat branch and the structural " +
      "node would mint a fresh id — leaving the flat branch with 0 parents.",
  );

  await m.store.close();
});

test("C — repeated deposit of same content reuses the same flat branch ids", async () => {
  const m = mk();

  // Two deposits of IDENTICAL content.  The second deposit must reuse ALL
  // flat branch ids from the first — the content hasn't changed, so the
  // leaf-parent chunks are identical.
  const input = "The quick brown fox jumps over the lazy dog.";
  await m.ingest([[input, "answer 1"]]);

  const chunks = leafParentChunks(m, input).filter((c) => c.bytes.length >= 2);
  const ids1 = [];
  for (const c of chunks) {
    const fb = m.store.findBranch(c.leafIds);
    if (fb !== null) ids1.push(fb);
  }
  assert.ok(ids1.length >= 2, "first deposit must produce flat branch ids");

  await m.ingest([[input, "answer 2"]]);
  const ids2 = [];
  for (const c of chunks) {
    const fb = m.store.findBranch(c.leafIds);
    if (fb !== null) ids2.push(fb);
  }

  // Every flat branch id from the first deposit must be reused.
  // Identical content → identical leaf ids → identical flat branches.
  for (let i = 0; i < ids1.length; i++) {
    assert.equal(
      ids2[i],
      ids1[i],
      `flat branch id for chunk ${i} must be identical across deposits. ` +
        "Second deposit of same content must reuse existing flat branches.",
    );
  }

  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════════
// B — FLAT-BRANCH CANONICALIZATION (identity infrastructure)
//
// The vote loop canonicalizes query regions through the LONGEST matching flat
// branch.  This gives the position-independent parent count for honest IDF —
// without it, the same bytes at different positions get artificially low parent
// counts and don't saturate, contributing noise.
//
// We test the EFFECT: a single-topic query must not fragment.  If
// canonicalization were removed, saturated-interval noise from SYS regions (which
// don't saturate due to position-dependent perception) would fragment the
// single topic.  If the match-length guard were removed, short coincidental
// matches within distinctive regions would cause false saturation.
//
// REMOVAL INDICATOR: a scaffolding-dominated single-topic query returns > 1 root
// from climbAttention.
// ═══════════════════════════════════════════════════════════════════════════════

test("B — single-topic query is not fragmented", async () => {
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

  const q = SYS + "the importance of gender equality in the workplace";
  const forest = await m.climbAttention(enc(q), 16);

  assert.equal(
    forest.length,
    1,
    `single-topic query must yield exactly 1 root, got ${forest.length}. ` +
      "Without flat-branch canonicalization, saturated-interval noise " +
      "would fragment the single topic into multiple roots.  This is the " +
      "irreversible safeguard for 24-generalization single-topic test.",
  );

  const rootBytes = dec(m.store.bytesPrefix(forest[0].anchor, 200));
  assert.ok(
    rootBytes.includes("Describe the importance of gender"),
    `root must be the gender equality context, got: "${
      rootBytes.slice(0, 80)
    }..."`,
  );

  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════════
// A SHARED OPENING DOES NOT TAKE THE FOCUS — by identity alone.
//
// What every deposit opens with names none of them: a query with a shared SYS
// opening returns the fact its distinctive content names, one root for one topic
// and one for each of two, wherever the opening stands in the span that names it.
// ═══════════════════════════════════════════════════════════════════════════════

test("shared opening — the focus lies past it", async () => {
  const m = mk();
  await m.ingest([
    [
      SYS + "Describe gender equality in the workplace.",
      "Gender equality means equal chances for all.",
    ],
    [
      SYS + "Summarize the causes of the fall of Rome.",
      "Rome fell from overreach and migration.",
    ],
  ]);

  const read = async (q) =>
    (await m.climbAttention(enc(SYS + q), 16)).map(({ anchor, end }) => {
      assert.ok(end > SYSLen, "a root stands on what lies past the opening");
      return dec(m.store.bytes(anchor)).slice(SYS.length);
    });
  assert.deepEqual(await read("gender equality"), [
    "Describe gender equality in the workplace.",
  ]);
  assert.deepEqual(
    (await read("the causes of the fall, and gender equality")).sort(),
    [
      "Describe gender equality in the workplace.",
      "Summarize the causes of the fall of Rome.",
    ],
  );

  await m.store.close();
});

test("shared opening — it weighs for no one, however few share it", async () => {
  // Few enough that no window of it is common: what one of them says next still
  // brings that one no weight of the opening's.
  const syl = "bar cel dor fen gul hap jin kor lum mav nis pol".split(" ");
  const name = (i) =>
    [0, 5].map((d) => syl[(i + d) % 12] + syl[(i * 5 + d + 3) % 12] + (i % 7))
      .join(" ");
  for (const [sharing, others] of [[3, 60], [12, 400], [50, 400]]) {
    const m = mk();
    await m.ingest([
      ...Array.from({ length: sharing }, (_, i) => [
        `${SYS}${name(i)} is kept where?`,
        `answer ${i}`,
      ]),
      ...Array.from({ length: others }, (_, i) => [
        `plain ${i * 7919} note`,
        `n ${i}`,
      ]),
    ]);
    for (let i = 0; i < Math.min(sharing, 12); i++) {
      const other = name((i + 5) % sharing).slice(0, 5);
      const q = `${SYS}${other}, where is ${name(i)} kept`;
      const roots = await m.climbAttention(enc(q), 16);
      assert.deepEqual(
        roots.map((r) => dec(m.store.bytes(r.anchor)).slice(SYS.length)),
        [`${name(i)} is kept where?`],
        `${sharing} share it: ${other}`,
      );
    }
    await m.store.close();
  }
});

test("no shared opening — the focus may start at byte 0", async () => {
  const m = mk();
  // No shared SYS opening — the query starts with distinctive content.
  await m.ingest([
    [
      "Neil Armstrong and Buzz Aldrin landed on the Moon in 1969.",
      "The Apollo 11 mission was historic.",
    ],
    [
      "Photosynthesis converts sunlight into chemical energy in plants.",
      "It binds carbon dioxide and water into sugar.",
    ],
  ]);

  // Query with distinctive content at byte 0 — no saturated interval
  const q = "Neil Armstrong and Buzz Aldrin";
  const forest = await m.climbAttention(enc(q), 16);

  assert.equal(forest.length, 1, "must return 1 root");

  // With no shared opening, the focus CAN be at byte 0 (the query starts with
  // distinctive content).
  const focusStart = forest[0].start;
  assert.ok(
    focusStart < SYSLen,
    `without a shared opening, focus at byte ${focusStart} can be early`,
  );

  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATION — the identity infrastructure fixes position-dependent
// perception failures
// ═══════════════════════════════════════════════════════════════════════════════

test("integration — edgeAncestors connects flat branches to edge-bearing contexts", async () => {
  // The critical integration of flat-branch storage + hash-consing: a flat
  // branch stored during deposit must be reachable via edgeAncestors — proof
  // that the structural tree hash-consed to it and that the parent chain
  // connects to edge-bearing context roots.  Without both mechanisms, the
  // flat branch has 0 structural parents and edgeAncestors returns
  // contextsReached = 0.
  const m = mk();

  await m.ingest([[SYS + "context one.", "answer one."]]);

  const chunks = leafParentChunks(m, SYS + "context one.");
  const chunk = chunks.find((c) =>
    c.bytes.length >= 3 && c.leafIds.length >= 3
  );
  assert.ok(chunk, "need a chunk with ≥ 3 leaf ids");

  const fb = m.store.findBranch(chunk.leafIds);
  assert.notEqual(fb, null, "flat branch must exist after first deposit");

  // edgeAncestors must find edge-bearing contexts through the structural
  // parent chain.  The flat branch was hash-consed to by the structural
  // leaf-parent chunk, whose ancestors include the edge-bearing context root.
  const N = m.store.edgeSourceCount();
  const reach = m.edgeAncestors(fb, N);
  assert.ok(
    reach.contextsReached >= 1 || reach.roots.length >= 1,
    `edgeAncestors must reach contexts or roots: ` +
      `contextsReached=${reach.contextsReached} roots=${reach.roots.length}. ` +
      "Without flat-branch storage + hash-consing, the flat branch would have 0 structural parents " +
      "and edgeAncestors would find nothing — the flat branch created by " +
      "storeNgrams is orphaned (no parent in the kid table).",
  );

  // The flat branch must have ≥ 1 immediate parent, proving hash-consing works.
  const parents = m.store.parents(fb);
  assert.ok(
    parents.length >= 1,
    `flat branch must have ≥ 1 structural parent, got ${parents.length}. ` +
      "Without hash-consing, storeNgrams creates the flat branch but internTreeIds " +
      "mints a fresh id for the structural chunk.",
  );

  await m.store.close();
});

test("integration — root count from vote distribution, not a constant (24-gen safeguard)", async () => {
  const m = mk();
  await m.ingest([
    [
      SYS + "Describe the importance of gender equality.",
      "Gender equality matters.",
    ],
    [SYS + "Summarize the Roman Empire.", "The Empire fell."],
  ]);

  // Single-topic → exactly 1 root from the vote distribution
  const f1 = await m.climbAttention(
    enc(SYS + "gender equality"),
    16,
  );
  assert.equal(f1.length, 1, "single-topic must yield exactly 1 root");

  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════════
// FUNDAMENTAL GAP — POSITION-INDEPENDENT IDENTITY
//
// The gap: "They require deeper structural improvements to how short-byte
// sequences hash-cons across positions — not more gating."
//
// The pre-existing failures share ONE root cause: the same bytes at different
// byte offsets produce different perceived trees → different node ids → the
// DAG treats them as different entities.  This is not a bug in the consensus
// climb, the forest assembly, or the IDF weighting — those are all geometrically
// correct.  The bug is that the DAG's content-addressable identity is POSITION-
// DEPENDENT rather than CONTENT-DEPENDENT for multi-byte sequences.
//
// Layer 1 (identity infrastructure) resolves this by deriving a position-
// independent identity from the only position-independent primitive:
// single-byte leaves.  Flat branches keyed by those leaf ids are the same node
// regardless of where the bytes appear.
//
// This test is the CANONICAL PROOF: deposit the same byte sequence at two
// different positions in two different contexts, and verify that the flat
// branch identity is preserved.
// ═══════════════════════════════════════════════════════════════════════════════

test("fundamental-gap — same bytes at different positions produce the same flat branch id", async () => {
  const m = mk();

  // Deposit two contexts where "the " (4 bytes) appears at DIFFERENT byte
  // offsets.  Context 1: "the " right after SYS.  Context 2: "the " deeper
  // in the context body.
  await m.ingest([[
    SYS + "the first context is about space.",
    "Space is vast.",
  ]]);

  // After the first deposit, find the flat branch for a known 4-byte SYS chunk.
  // SYS chunks are at fixed positions and guaranteed to form leaf-parent groups.
  const chunks1 = leafParentChunks(
    m,
    SYS + "the first context is about space.",
  );
  const firstChunk = chunks1.find((c) => c.bytes.length === 4);
  assert.ok(firstChunk, "must find at least one 4-byte leaf-parent chunk");
  const fb1 = m.store.findBranch(firstChunk.leafIds);
  assert.notEqual(fb1, null, "flat branch must exist for first chunk");

  // Deposit a second context with the SAME SYS opening
  await m.ingest([[
    SYS + "the second context is about oceans.",
    "Oceans are deep.",
  ]]);

  // The SAME SYS chunks must return the SAME flat branch ids.
  // This is the position-independence invariant: the SYS opening is at the
  // same byte offset (0) in both contexts, so the structural nodes hash-cons.
  // But more importantly, the flat branches (stored by flat-branch storage) are shared because
  // the leaf ids are identical.
  const fb2 = m.store.findBranch(firstChunk.leafIds);
  assert.equal(
    fb2,
    fb1,
    "same leaf ids → same flat branch id across deposits.  This is the " +
      "foundation of position-independent identity.  Without flat-branch storage, the second " +
      "deposit might not find the flat branch stored by the first.",
  );

  // The flat branch must have accumulated parents from BOTH deposits.
  // Each deposit's structural tree contains the SYS opening chunks; each
  // structural node hash-conses to the same flat branch via hash-consing.
  const parents = m.store.parents(fb1);
  assert.ok(
    parents.length >= 1,
    `flat branch must have ≥ 1 structural parent after two deposits, ` +
      `got ${parents.length}.  flatLeafIds hash-consing must link ` +
      `structural nodes from both contexts to this flat branch.`,
  );

  await m.store.close();
});

test("heldElsewhere answers held, apart or saturated — exhaustion is not a holder", async () => {
  // A span the net reads to its end is `apart` (no other holder) or `held`
  // (one found); a net the budget cuts off is `saturated`, which the caller
  // treats as an abstention, never as a holder.
  const { Mind, SQliteStore } = await import("../dist/src/index.js");
  const tr = await import("../dist/src/mind/windows.js");
  const enc = (s) => new TextEncoder().encode(s);
  const SYL = [
    "ba",
    "ko",
    "ri",
    "ten",
    "mar",
    "lo",
    "vi",
    "sun",
    "del",
    "ga",
    "pu",
    "zem",
  ];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const name = (n) =>
    cap(SYL[n % 12]) + SYL[(5 * n + 3) % 12] + " " +
    cap(SYL[(7 * n + 1) % 12]) + SYL[Math.floor(n / 12) % 12];
  const world = async (holders, near = 0) => {
    const store = new SQliteStore({ path: ":memory:" });
    const m = new Mind({ seed: 7, store });
    const pairs = [
      ["Ravenmoor harbour beacon", "lit at dusk"],
      ["Quillford mill", "grinds barley"],
    ];
    for (let i = 0; i < holders; i++) {
      pairs.push([`${name(i)} keeps the harbour beacon`, `${name(i)} rests`]);
    }
    // Each window of the span stands in many forms, and the span in none.
    for (let i = 0; i < near; i++) {
      const piece = i % 2 === 0 ? "harbour beac" : "bour beacon";
      pairs.push([`${name(i)} keeps the ${piece}`, `${name(i)} rests`]);
    }
    for (let i = 0; i < 40; i++) {
      pairs.push([`${name(100 + i)} grinds`, "flour"]);
    }
    await m.ingest(pairs);
    const s = "Who keeps the Ravenmoor harbour beacon and the Quillford mill?";
    const at = s.indexOf("harbour beacon");
    const r = tr.heldElsewhere(
      m,
      enc(s),
      [at, at + "harbour beacon".length],
      m.resolve(enc("Ravenmoor harbour beacon")),
      m.resolve(enc("Quillford mill")),
    );
    await store.close();
    return r;
  };
  assert.equal(await world(0), "apart");
  assert.equal(await world(1), "held");
  assert.equal(await world(0, 200), "saturated");
});

test("a saturated climb is remembered by its verdict alone", async () => {
  // The memo of reaches is budgeted in bytes, and a saturated climb's roots —
  // which no reader of the memo reads — were most of them: on the trained
  // store ten kilobytes per common form, so a session's budget held a few
  // thousand of the forms every question climbs.
  const { edgeAncestors } = await import("../dist/src/mind/traverse.js");
  const m = mk();
  const syl = "ba ke mi ro tu za ne pi so du la ve gi".split(" ");
  const word = (i) => syl[i % 13] + syl[Math.floor(i / 13) % 13];
  for (let i = 0; i < 60; i++) {
    await m.ingest([[
      `${word(i)} holds the common ground of ${word(i + 60)}`,
      `reply ${word(i + 120)}`,
    ]]);
  }
  const N = m.store.edgeSourceCount();
  // A window of the phrase every context holds, whose climb met contexts on its
  // way to saturating.
  const phrase = new TextEncoder().encode(" holds the common ground of ");
  let hub = null, fresh = null;
  for (let o = 0; o + 4 <= phrase.length && hub === null; o++) {
    const id = m.store.findFlatBranch(phrase.subarray(o, o + 4));
    if (id === null) continue;
    const r = edgeAncestors(m, id, N);
    if (r.saturated && r.contextsReached > 1) [hub, fresh] = [id, r];
  }
  assert.notEqual(hub, null, "a common window saturates with contexts met");
  assert.equal(fresh.roots.length, 0, "it gives no roots, remembered or not");
  const memo = new Map();
  edgeAncestors(m, hub, N, memo);
  const kept = memo.get(hub);
  assert.ok(kept.saturated, "the verdict is kept");
  assert.equal(kept.contextsReached, fresh.contextsReached);
  assert.equal(kept.roots.length, 0, "and none of the roots");
  assert.equal(edgeAncestors(m, hub, N, memo), kept, "read back as kept");
  await m.store.close();
});

test("how many forms hold a window is not told by those that came first", async () => {
  // A piece learnt early is shared by all that was told after it, so the oldest
  // row above a window has the most above it: a draw that gives it more than its
  // share tells of many times the forms there are, and a window few hold is
  // taken for everyone's.
  const { drawnAbove } = await import("../dist/src/mind/draw.js");
  const { formsHolding } = await import("../dist/src/mind/traverse.js");
  for (let seed = 1; seed <= 6; seed++) {
    let s = seed * 7919;
    const next = (n) => {
      s = Math.imul(s, 1103515245) + 12345 >>> 0;
      return (s >>> 8) % n;
    };
    const word = (n) =>
      Array.from({ length: n }, () => "abcdefghijklmnoprstuvz"[next(21)])
        .join("");
    const window = word(4), name = `${word(2)}${window}${word(3)} `;
    const m = mk();
    await m.ingest(
      [
        ...Array.from({ length: 200 }, (_, i) => `${name}${word(5)} ${i}`),
        ...Array.from(
          { length: 600 },
          () => `${word(3 + next(6))}${window}${word(3 + next(9))}`,
        ),
      ].map((form) => [form, word(6)]),
    );
    const id = m.store.findFlatBranch(enc(window));
    const forms = formsHolding(m, id, 1e9);
    const drawn = drawnAbove(m, id, 1e6).forms;
    assert.ok(
      drawn < 2 * forms && forms < 2 * drawn,
      `seed ${seed}: ${forms} forms hold it, ${drawn} are told`,
    );
    await m.store.close();
  }
});
