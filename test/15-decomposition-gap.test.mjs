// 15-decomposition-gap.test.mjs — validation of the node-graph rewrite.
//
// The old gap: a deposit was one opaque "whole"; its parts were invisible and
// equal deposits never merged. The rewrite removes "the whole" entirely. Memory
// is now a content-addressed node graph where every node — leaf, interior, or
// root, with no distinction — is interned by RESONANCE: a new subtree reuses an
// existing node when their gist vectors are within τ. So equal (and similar)
// subtrees collapse to one shared node, a former root becomes an interior child
// of a larger deposit by reference, and every span is individually addressable.
//
// These assertions are the old GAP assertions, flipped: what used to be silence
// / opacity is now sharing / addressability.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = () =>
  new Mind({
    seed: 7,
  });

// ── 1. Equal parts merge — exact repeats cost nothing ────────────────────
test("identical content is stored once (compaction)", async () => {
  const m = mk();
  await m.ingest("the quick brown fox jumps over the lazy dog");
  const after = m.store.nodeCount();
  assert.ok(
    after > 1,
    "a deposit decomposes into many nodes, not one opaque whole",
  );
  await m.ingest("the quick brown fox jumps over the lazy dog"); // exact repeat
  assert.equal(
    m.store.nodeCount(),
    after,
    "an exact repeat must add zero nodes",
  );
  await m.store.close();
});

// ── 2. A larger deposit REUSES a contained deposit's nodes (real sharing) ─
test("a larger deposit reuses a contained deposit's nodes", async () => {
  const W = 4; // the river-fold quantum (space.maxGroup)
  const SHORT = "the quick brown fox";
  const LONG = "the quick brown fox jumps over the lazy dog";

  // Measure each deposit's footprint in isolation, then together.
  const a = mk();
  await a.ingest(SHORT);
  const cShort = a.store.nodeCount();
  await a.store.close();

  const b = mk();
  await b.ingest(LONG);
  const cLong = b.store.nodeCount();
  await b.store.close();

  const c = mk();
  await c.ingest(SHORT);
  await c.ingest(LONG);
  const cBoth = c.store.nodeCount();
  await c.store.close();

  // If parts were opaque wholes (the old design), the two deposits would cost
  // their full sum. Sharing means LONG absorbs SHORT's subtree by reference, so
  // the combined store is far smaller than the sum — and barely more than LONG
  // alone, since SHORT's nodes already live inside it.
  assert.ok(
    cBoth < cShort + cLong,
    `sharing: combined ${cBoth} must beat the opaque-whole sum ${cShort}+${cLong}=${
      cShort + cLong
    }`,
  );
  // "Almost nothing" is stated as a FRACTION of what SHORT costs on its own,
  // not as a fixed slack of 2.  What SHORT can still add atop LONG is its own
  // ROOT plus the nodes on its RIGHT SPINE — the groupings that end where
  // SHORT ends and therefore cannot exist inside LONG, which groups straight
  // through that boundary ("ck brown fox" in SHORT is "ck brown fox jumps
  // over " in LONG).  That spine is as deep as the tree, so a constant 2 was
  // only ever right for one particular segmentation; under content-defined
  // cuts the depth is a property of the content.  The bound below is the same
  // 1/W the honesty-density and site-length rules already use, and it states
  // the actual claim: SHORT's incremental cost is a small fraction of its
  // standalone cost.  If sharing broke outright the delta would be ~cShort
  // and this fails loudly.
  const added = cBoth - cLong;
  assert.ok(
    added * W < cShort,
    `SHORT adds almost nothing atop LONG: ${added} new node(s) against its ` +
      `${cShort} standalone, which is not under the 1/W (${
        (cShort / W).toFixed(1)
      }) share — its parts are NOT being reused`,
  );
});

// ── 3. Similar (not identical) parts merge via semantic merge ────────────
test("near-variant merges into base via semantic merge", async () => {
  const base = "the quick brown fox jumps";
  const variant = "the quick brown foxx jumps"; // one byte off

  const m = mk();
  await m.ingest(base);
  const n0 = m.store.nodeCount();
  await m.ingest(variant);
  const added = m.store.nodeCount() - n0;

  // The near-variant shares most structure with the base. Semantic merge
  // collapses similar subtrees, so the added node count is small.
  assert.ok(
    added < n0,
    `near-variant must merge heavily (base has ${n0} nodes, added only ${added})`,
  );
  await m.store.close();
});

// ── 4. Every part is individually addressable (the gap, fixed) ───────────
test("interior parts of a deposit are stored and addressable", async () => {
  const m = mk();
  await m.ingest("the quick brown fox jumps over the lazy dog");

  // The perceived tree's interior child is a real, retrievable node.
  const tree = m.perceive("the quick brown fox jumps over the lazy dog");
  assert.ok(
    tree.kids && tree.kids.length > 1,
    "the deposit has interior structure",
  );
  const child = tree.kids[0];
  const [hit] = await m.store.resonate(child.v, 1);
  assert.ok(hit, "an interior part resonates to a stored node");
  assert.ok(hit.score >= 0.99, "the interior part IS a stored node (identity)");

  // And its bytes are reconstructable from its id — the id is a handle to bytes.
  const bytes = m.store.bytes(hit.id);
  assert.ok(bytes.length > 0, "the part's bytes are reconstructable by id");
  await m.store.close();
});

// ── 5. Recall still works, now as edge traversal over node ids ───────────
test("facts recall through continuation edges", async () => {
  const m = mk();
  await m.ingest([["ice", "cold"], ["fire", "hot"], ["2+2", "4"]]);
  assert.equal(await m.respondText("ice"), "cold");
  assert.equal(await m.respondText("fire"), "hot");
  assert.equal(await m.respondText("2+2"), "4");
  await m.store.close();
});

// ── 6. DECOMPOSE → RECOMPOSE, alternating to a fixpoint ──────────────────
// Completion must not dead-end at a node boundary. A context "seed" leads to the
// composite "p1 p2"; that whole bears no further edge, but its PARTS each
// continue (p1→R1, p2→R2) and their continuations RECOMPOSE into a learned form
// that itself leads on ("R1 R2"→FINAL). The search must alternate decomposition
// and recomposition until it settles — answering "FINAL", not the intermediate
// "p1 p2". This exercises the deep re-completion of a terminal node.
test("completion alternates decompose and recompose to a fixpoint", async () => {
  const m = mk();
  await m.ingest([
    ["seed", "p1 p2"], // one edge to a composite that bears no further whole-edge
    ["p1", "R1"], // …but each part continues…
    ["p2", "R2"],
    ["R1 R2", "FINAL"], // …and their recomposition leads on
  ]);
  assert.equal(await m.respondText("seed"), "FINAL");
  await m.store.close();
});

// ── 7. Re-completion fires ONLY into a learned whole, never an over-expansion ─
// The decomposition step must not re-fire a contained form's own edge inside an
// already-complete answer. "hielo"→"ice" (concept), "ice"→"ice is cold": the
// answer "ice is cold" CONTAINS "ice", whose edge, re-applied, would balloon it
// to "ice is cold is cold". Re-completion is gated on the recomposition naming a
// LEARNED node, which the over-expansion does not — so the answer stays clean.
test("re-completion does not over-expand a contained form", async () => {
  const m = mk();
  await m.ingest([["ice", "ice is cold"], ["hielo", "ice"]]);
  assert.equal(await m.respondText("hielo"), "ice");
  const r = await m.respondText("ice");
  // "ice is cold" exactly — not "ice is cold is cold".
  assert.equal(r.replace(/\0+/g, ""), "ice is cold");
  await m.store.close();
});

// ── 8. A genuine terminal stays terminal (no spurious deepening) ─────────
test("a terminal answer with no learned recomposition is left untouched", async () => {
  const m = mk();
  await m.ingest([["greeting", "hello world"]]);
  assert.equal(await m.respondText("greeting"), "hello world");
  await m.store.close();
});

// =========================================================================
// FREE DECOMPOSITION / RECOMPOSITION — parts interact with TOTAL flexibility
// =========================================================================
//
// Rewriting is not a fixed "alternate once" dance. Independently-rewritten parts
// must be able to INTERACT: two sibling rewrites may recompose into one larger
// learned form (which itself continues), a part may decompose several times, the
// whole may recompose several times, in ANY order. The search must find whatever
// chain of decompositions and recompositions the graph licenses, not a single
// hard-coded shape. These cases each fail under a rigid single-node re-cover.

// ── 9. Two SIBLING rewrites recompose into one learned whole ─────────────
// The crux the rigid version misses: "a"→D and "e"→E are INDEPENDENT parts of
// the query "ae"; once rewritten, D and E sit side by side, and the graph learned
// "DE"→F. The two rewritten siblings must fuse and continue to F — not stand
// apart as "DE". (This is interaction BETWEEN rewritten parts, not re-completion
// WITHIN one part.)
test("two sibling rewrites recompose into a learned whole, then continue", async () => {
  const m = mk();
  await m.ingest([["a", "D"], ["e", "E"], ["DE", "F"]]);
  assert.equal(await m.respondText("ae"), "F");
  await m.store.close();
});

// ── 10. The user's example: decompose, recompose, recompose again ────────
//   input  : a e
//   a → "b c"            (a decomposes)
//   "b c" → d            (its parts recompose to d)        ⇒ d e
//   "d e" → f            (d recomposes with sibling e)     ⇒ f
// The answer must be f — the rewrite of one part (a→…→d) then interacts with the
// untouched sibling (e) to recompose once more.
test("rewritten part interacts with a sibling to recompose again (a e → f)", async () => {
  const m = mk();
  await m.ingest([
    ["a", "b c"],
    ["b c", "d"],
    ["d e", "f"],
  ]);
  assert.equal(await m.respondText("a e"), "f");
  await m.store.close();
});

// ── 11. Deep, multi-step on BOTH sides, then a final recompose ───────────
// Each part rewrites several times independently, and the two results recompose
// into a learned whole. Decomposition depth and recomposition count are both > 1,
// in no fixed alternation.
test("both parts rewrite deeply, then recompose into one whole", async () => {
  const m = mk();
  await m.ingest([
    ["x", "x1"],
    ["x1", "x2"], // x → x1 → x2  (two steps)
    ["y", "y1"],
    ["y1", "y2"], // y → y1 → y2  (two steps)
    ["x2 y2", "GOAL"], // the two deep results recompose
  ]);
  assert.equal(await m.respondText("x y"), "GOAL");
  await m.store.close();
});

// ── 12. Recompose, then the WHOLE continues, then recompose with a sibling ─
// Three parts; the first two recompose and continue, and that result recomposes
// with the third — a recomposition feeding a further recomposition.
test("a recomposition feeds a further recomposition", async () => {
  const m = mk();
  await m.ingest([
    ["p", "P"],
    ["q", "Q"],
    ["r", "R"],
    ["P Q", "PQ"], // first two recompose…
    ["PQ R", "DONE"], // …and that whole recomposes with the third
  ]);
  assert.equal(await m.respondText("p q r"), "DONE");
  await m.store.close();
});
