// 123 — the derived formulas the house writes PER SIDE have to agree.
//
// `atomIsHub`/`atomReach`, `leadsSomewhere` and the interior's phrase scale are
// read on more than one side.
// `graph-search.ts` is *host-based* on purpose (it does not know
// `MindContext`), so the formula repeats — and a repeated formula drifts (the
// hub bound once did, on its `Math.max(2, …)` floor).  The hub bound has one
// home instead, `geometry.ts`'s `boundFor`, which both sides import.
//
// A pair test cannot call both homes (one is private), but it CAN read the
// code — as `test/88-dependency-footprint` reads imports.  Each pair is
// extracted by its own pattern, and if the extraction finds no formula the
// test FAILS: finding nothing would leave the pair comparing against nothing,
// the vacuous-pass class `prefix-completion.ts` names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SRC = (p) =>
  readFileSync(new URL(`../dist/src/${p}`, import.meta.url), "utf8");

test("123. the duplicated derived formulas agree, home by home", () => {
  // ── (1) hubBound = ⌈√max(2, N)⌉ has ONE home: geometry.ts's `boundFor`.
  // Neither side that reads it spells it again.
  const SHAPE = /Math\.ceil\(Math\.sqrt\(Math\.max\(2,\s*[^)]*\)\)\)/;
  assert.ok(
    SHAPE.test(SRC("geometry.js")),
    `could not find the hub-bound formula in geometry.js (pattern: ${SHAPE})`,
  );
  for (const file of ["mind/traverse.js", "mind/graph-search.js"]) {
    assert.ok(
      !SHAPE.test(SRC(file)),
      `${file} spells the hub bound again instead of importing \`boundFor\``,
    );
  }

  // ── (2) atomReach = max(1, ⌈N·W/256⌉) has ONE home too: geometry.ts.  It
  // was spelled in traverse.ts and graph-search.ts and pinned equal here; now
  // both read the one definition, and neither may spell it again.
  const REACH = /Math\.max\(1,\s*Math\.ceil\([^;]*\/\s*256\)\)/;
  assert.ok(
    REACH.test(SRC("geometry.js")),
    "atomReach must live in geometry.js",
  );
  for (const file of ["mind/traverse.js", "mind/graph-search.js"]) {
    assert.ok(
      !REACH.test(SRC(file)),
      `${file} spells the atom-reach formula again instead of importing it`,
    );
  }

  // ── (4) the phrase-scale allowance `len·W` has ONE home: geometry.ts's
  // `phraseCap`, which both sides of a junction read.
  const SCALE = /[lL]ength\s*\)?\s*\*\s*[A-Za-z_.]*maxGroup/;
  for (
    const [file, name] of [
      ["mind/resonance.js", "maxInterior"],
      ["mind/attention.js", "maxSiblingBytes"],
    ]
  ) {
    assert.match(
      SRC(file),
      new RegExp(`${name}\\s*=[^;]*phraseCap\\(`),
      `${name} in ${file} does not read \`phraseCap\``,
    );
    assert.doesNotMatch(
      SRC(file),
      SCALE,
      `${file} spells the phrase scale again instead of importing it`,
    );
  }
});
