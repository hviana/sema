// 89-completion-recursion.test.mjs — the completion recursion must be
// OUTPUT-SENSITIVE.
//
// bounded-reads.md: no per-query read grows with the corpus.  Each read is
// capped (nextFirst, bytesPrefix, …); this file pins their NUMBER.
// `recompleteNode` (src/mind/graph-search.ts) re-covers a produced node by
// calling `solve` recursively, and each nested solve builds its own agenda and
// chart.  "Distinct node ids are finite" would bound that by the corpus, which
// is the bound the law forbids: a short hub (`hi`) would re-enter itself through
// every opener that begins with it.
//
// 14-scaling.test.mjs asserts the same law, over disjoint corpora and a query
// whose tokens are substrings of no learnt form: such a query never enters the
// graph.  This file asks one that does.
//
// THE CORPUS.  Real English fragments taken from the repo's own code comments
// and recombined, plus the query deposited as a standalone context with several
// continuations (what makes a greeting a hub in real dialogue).  Synthetic
// generators do not reach the recursion: chains stop after two rungs, and dense
// graphs never reach a fixpoint.  Nothing is added to the tree for it.
//
// MEASURED on the deterministic public counters (mind.lastCost).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

// ── corpus ────────────────────────────────────────────────────────────────
// Deterministic scrambler: the suite forbids Math.random in fixtures, and the
// whole point of the counters is that two runs are diffable.
const mix = (x) => {
  x = (x ^ 61) ^ (x >>> 16);
  x = x + (x << 3);
  x = x ^ (x >>> 4);
  x = Math.imul(x, 0x27d4eb2d);
  return (x ^ (x >>> 15)) >>> 0;
};

/** Four-word windows of the repo's own prose, taken from the CODE's comments
 *  under src (TypeScript) and test (the suites) — never from documentation, to
 *  whose every edit the test would then be coupled.
 *
 *  Comment markers, code fences, inline code and link targets are stripped so
 *  what is left is language, which is where the fragment overlap lives. */
function fragments() {
  const out = [];
  const files = [];
  const walk = (dir, exts) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (
        e.name.startsWith(".") || e.name === "node_modules" || e.name === "dist"
      ) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p, exts);
      else if (exts.some((x) => e.name.endsWith(x))) files.push(p);
    }
  };
  walk(join(REPO, "src"), [".ts"]);
  walk(join(REPO, "test"), [".mjs"]);
  for (const f of files.sort()) {
    const text = readFileSync(f, "utf8");
    let t = "";
    for (const m of text.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g)) {
      t += " " + m[0];
    }
    t = t.toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ");
    const w = t.split(" ").filter(Boolean);
    for (let i = 0; i + 4 < w.length; i += 2) {
      out.push(w.slice(i, i + 4).join(" "));
    }
  }
  return out;
}

const FRAG = fragments();
const QUERY = "hi.";

const utter = (i) =>
  [
    FRAG[mix(i * 3 + 1) % FRAG.length],
    FRAG[mix(i * 5 + 2) % FRAG.length],
    FRAG[mix(i * 7 + 3) % FRAG.length],
  ].join(" ");

/** n recombined utterance pairs, plus the query as a standalone context with
 *  eight distinct continuations — the hub.  Every pair's answer is itself a
 *  context (multi-turn), so a completed form has somewhere to continue. */
function corpus(n) {
  const pairs = [];
  for (let k = 0; k < 8; k++) pairs.push([QUERY, utter(k * 101 + 7)]);
  for (let i = 0; i < n; i++) {
    pairs.push([utter(i), utter(i * 3 + 1)]);
    pairs.push([utter(i * 3 + 1), utter(i * 7 + 2)]);
  }
  return pairs;
}

/** Power-law exponent k in work ≈ c·n^k, by log–log least squares — the same
 *  statistic and the same k < 0.6 bar 14-scaling.test.mjs uses. */
function logLogSlope(sizes, ys) {
  const n = sizes.length;
  const xs = sizes.map(Math.log), ly = ys.map((v) => Math.log(Math.max(v, 1)));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ly.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ly[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return num / den;
}

// `corpus(n)` emits two pairs per turn plus the eight hub pairs.
const SIZES = [750, 1000, 1500];

test("completion recursion: per-query work does not grow with the corpus", async () => {
  assert.ok(
    FRAG.length > 4000,
    `only ${FRAG.length} prose fragments found in the source comments — this ` +
      `test draws its corpus from src/**/*.ts and test/**/*.mjs; with the ` +
      `comments gone it can no longer exercise the completion recursion at all`,
  );

  const searches = [], pops = [], answers = [], secs = [];

  for (const n of SIZES) {
    const store = new SQliteStore({ path: ":memory:", D: 1024 });
    const mind = new Mind({ seed: 7, store, profile: true });
    await mind.ingest(corpus(n));

    const t0 = performance.now();
    const answer = String(await mind.respondText(QUERY));
    secs.push((performance.now() - t0) / 1000);

    const c = mind.lastCost.counters;
    searches.push(c.searches ?? 0);
    pops.push(c.searchPops ?? 0);
    answers.push(answer);
    await store.close();
  }

  console.log("    completion recursion vs corpus size (fixed 3-byte query):");
  SIZES.forEach((n, i) =>
    console.log(
      `      pairs=${String(n * 2 + 8).padStart(5)}  searches=${
        String(searches[i]).padStart(5)
      }  pops=${String(pops[i]).padStart(8)}  ${secs[i].toFixed(2)}s`,
    )
  );

  // NON-VACUITY.  If the corpus stopped reaching the recursion, every counter
  // would be flat at zero and the growth assertions below would pass while
  // proving nothing.  A test that can go green by not exercising the code is
  // worse than no test, so this fails loudly instead.
  assert.ok(
    searches.every((s) => s > 0),
    `the graph search never ran (searches=${JSON.stringify(searches)}) — the ` +
      `corpus no longer engages cover(), so this file is not testing anything`,
  );

  // NO OUTPUT CONFOUND — WITHOUT DEMANDING A CONSTANT ANSWER.  A bigger corpus
  // legitimately licenses a different derivation, so the answer may move.  The
  // confound to remove is "the work grew because the answer grew", and dividing
  // the work by the answer it produced removes it.
  // BYTES, not UTF-16 code units: this law is priced per byte (PASS/byte,
  // bounded-reads.md), so the denominator is the answer's own byte length even
  // though respondText hands back a string.
  const answerBytes = answers.map((a) => new TextEncoder().encode(a).length);
  const perByte = pops.map((p, i) => p / Math.max(1, answerBytes[i]));
  const kPerByte = logLogSlope(SIZES, perByte);
  console.log(
    `      answer-normalised pops/byte: ${
      perByte.map((v) => v.toFixed(2)).join(" → ")
    } · k ≈ ${kPerByte.toFixed(2)}`,
  );
  assert.ok(
    kPerByte < 1,
    `answer-normalised work grew with exponent k=${kPerByte.toFixed(2)} in ` +
      `corpus size — dividing by the answer's own length already removes the ` +
      `output confound, so growth beyond that is work the answer never asked ` +
      `for (bounded-reads.md)`,
  );

  const kSearches = logLogSlope(SIZES, searches);
  const kPops = logLogSlope(SIZES, pops);
  console.log(
    `      growth exponent k ≈ ${kSearches.toFixed(2)} (nested searches), ${
      kPops.toFixed(2)
    } (agenda pops) — target ≪ 1 (sublinear in the corpus)`,
  );

  // THE LAW.  k ≈ 0 is flat, k ≈ 1 is linear in the corpus — the bound
  // bounded-reads.md forbids outright.  `searches` counts nested solve() calls,
  // which is the recursion itself and nothing else, so it gets
  // 14-scaling.test.mjs's stricter 0.6 bar.
  assert.ok(
    kSearches < 0.6,
    `nested searches grew with exponent k=${kSearches.toFixed(2)} in corpus ` +
      `size (${searches.join(" → ")}) — each ` +
      `nested solve() builds its own agenda and chart, so this is the ` +
      `completion recursion doing work the answer never asked for`,
  );
  // A LOOSER BAR, FOR A REASON. `searchPops` aggregates the TOP-LEVEL cover's
  // agenda too, and that one legitimately carries some corpus sensitivity: a
  // bigger store recognises more sites inside the same query, so more items are
  // admissible. Only outright linear growth is the forbidden case
  // (bounded-reads.md), so this asserts the law itself, k < 1.
  assert.ok(
    kPops < 1,
    `agenda pops grew with exponent k=${kPops.toFixed(2)} in corpus size (${
      pops.join(" → ")
    }) — k≈1 is work LINEAR in the corpus, which ` +
      `is the bound bounded-reads.md forbids outright`,
  );
});
