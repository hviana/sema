// 73-scaffolding-only-abstains.test.mjs — a question that writes nothing but
// what every stored form writes names none of them, and must abstain.
//
// A form is found by the literal bytes the question shares with it; when all of
// those are corpus-global, picking one form is a fabrication, and a fabrication
// is worse than a gap: a gap is visible.  Measured on the trained store: "What
// is the capital of" answered with an unrelated context about an integral.
//
// The bytes alone do not say it at fixture scale, since the fold interns a
// repeated chunk once and its windows then have few containers.  How many FORMS
// a window climbs to does.  The store double below supplies the saturated
// condition for the predicate that counts places; it inflates containment only,
// and the padding is a real container id, so nothing downstream reads a fiction.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import {
  allWindowsAreScaffolding,
  hubBound,
} from "../dist/src/mind/traverse.js";

const enc = (s) => new TextEncoder().encode(s);

/** Report every window as corpus-global: the real containers, padded with an
 *  id that is genuinely among them, up to past the hub bound.  Only `.length`
 *  drives the gate, and padding with a real container keeps every other reader
 *  truthful. */
function saturateContainment(mind) {
  const store = mind.store;
  const real = store.containersSlice.bind(store);
  const bound = hubBound(mind);
  store.containersSlice = (child, off, limit) => {
    const got = real(child, off, limit);
    if (got.length === 0) return got;
    const out = got.slice();
    while (out.length < Math.min(limit, bound + 1)) out.push(got[0]);
    return out;
  };
  return () => {
    store.containersSlice = real;
  };
}

test("a question of nothing but the shared frame names no form", async () => {
  // One form of the hundred is nearest and proposed alone: no rival is there to
  // tell it apart from, and the frame the question writes is every form's.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  const heads = ["Zor", "Bel", "Kan", "Mur", "Tal", "Vex"];
  const tails = ["dia", "nor", "tis", "gra", "lum"];
  await m.ingest(Array.from({ length: 120 }, (_, i) => {
    const name = heads[i % 6] + tails[i % 5] +
      String.fromCharCode(97 + i % 26) + i;
    return [`What is the capital of ${name}?`, `The capital is city${i * 7}.`];
  }));
  for (const q of ["capital of?", "What is the capital", "What is the capital of"]) {
    assert.equal(await m.respondText(q), "", q);
  }
  assert.equal(await m.respondText("capital of Zortisu72"), "The capital is city504.");
  await m.store.close();
});

// The predicate that counts places.  It fabricated for the same reason: "What is
// the capital " answered "Colombo is the commercial capital of Sri Lanka…" on
// breadth 0.667 / clusters 1, every window a hub ("What":572).
//
// DISPERSION WAS TRIED THERE FIRST AND FALSIFIED — recorded here because the
// falsification is the reason this predicate is shared rather than local: the
// fabrication and the no-punctuation robustness probe "what is the capital of
// france" have the IDENTICAL profile (breadth 0.667, clusters 1), so requiring
// clusters >= 2 silenced the good probe too and cost the battery a probe.
// Window saturation separates them cleanly where dispersion cannot
// ("f fr":248 vs all-saturated).
test("scaffolding-only is a property of the query, not of one mechanism", async () => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

  const facts = [];
  for (let i = 0; i < 600; i++) {
    facts.push([
      `case ${i}: what is the qty${i} of item${i}?`,
      `it is ${i * 2}`,
    ]);
  }
  await m.ingest(facts);

  const query = enc("case 7: what is the qty7 of item7?");

  // With real containment the query HAS discriminating windows.
  assert.equal(
    allWindowsAreScaffolding(m, query),
    false,
    "a query with a discriminating window must not read as scaffolding-only",
  );

  // With every window corpus-global it does not.
  const restore = saturateContainment(m);
  try {
    assert.equal(
      allWindowsAreScaffolding(m, query),
      true,
      "a query whose every stored window is a hub must read as scaffolding-only",
    );
  } finally {
    restore();
  }

  // A query the store has never seen has no evidence EITHER WAY, and must not
  // be mistaken for scaffolding — its callers refuse it on their own terms.
  assert.equal(
    allWindowsAreScaffolding(m, enc("zzqx vvwy jjkl")),
    false,
    "a query with no stored window at all is not scaffolding-only",
  );

  await m.store.close();
});

test("a window's places are counted on both surfaces: a shared opening is scaffolding", async () => {
  // `Wher` opens 54 questions, each folding it as its first chunk: ONE chunk
  // overlaps it, and it is the child of 54 forms.  Counted by containers
  // alone it read as rare (1 place); the places a window is held are both
  // surfaces, as `windowRarity` counts them, so it is frame.
  const { hubWindows } = await import("../dist/src/mind/traverse.js");
  const towns = ["Ashgrove", "Brindle", "Coldmere", "Dunmarsh", "Elmstead"];
  const items = [];
  for (let i = 0; i < 60; i++) {
    const x = `Person${i}`;
    items.push([`Where was ${x} born?`, `${x} was born in ${towns[i % 5]}.`]);
  }
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(items);
  const hub = hubWindows(
    m,
    new TextEncoder().encode("Where was Person61 born?"),
  );
  assert.equal(hub[0], 1, "the shared opening is scaffolding");
  await m.store.close();
});
