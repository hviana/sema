// 78-atom-hub-recognition-cliff.test.mjs — recognition must not LOSE interior
// sites when the corpus crosses the atomIsHub threshold.
//
// `atomIsHub` flips past N = 4096 edge sources: atomReach = ⌈N·W/256⌉ = ⌈N/64⌉
// exceeds boundFor = √N there (W = 4).  Past it, a stored run starting off the
// fold's own cuts is read only when it can lead somewhere.  Asking only where it
// starts would silently lose, at 4097, the interior forms recognised at 4095.
// So the discriminating assertion is: past the flip, an interior form that
// BEARS A CONTINUATION EDGE is still a recognised site.
//
// WHY THIS IS SLOW AND MUST STAY SO.  The threshold is a property of corpus
// scale, so the only honest fixture is one that actually crosses it — 4300
// deposits, ~6 s. A cheaper store would sit below the flip and say nothing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { corpusN } from "../dist/src/mind/scale.js";
import { atomIsHub } from "../dist/src/geometry.js";

const CHAIN = [
  ["Eiffel Tower country", "The country of Eiffel Tower is France."],
  ["France capital", "The capital of France is Paris."],
  // The PIVOT: a bare entity that bears a continuation edge, and which occurs
  // INSIDE hop 1's answer at an offset the fold did not choose as a cut.
  ["France", "The capital of France is Paris."],
];
const ANSWER = "The country of Eiffel Tower is France.";

// Lexically VARIED filler. A single repeated template ("filler 12 alpha") folds
// to a handful of shared chunks and leaves the query almost uncontested, which
// makes the behavioural test non-discriminating. Real
// corpora are lexically diverse, so the filler must be too.
const WORDS =
  ("alpha bravo charlie delta echo foxtrot golf hotel india juliet " +
    "kilo lima mike november oscar papa quebec romeo sierra tango uniform " +
    "victor whiskey xray yankee zulu amber bronze copper dahlia ember fjord " +
    "gossamer harbour indigo jasmine kestrel lantern marigold nectar opal " +
    "pewter quartz ripple saffron thistle umber violet willow xenon yarrow")
    .split(" ");
const filler = (i) => {
  const w = (n) => WORDS[(i * 7 + n * 13) % WORDS.length];
  return [
    `${w(1)} ${w(2)} ${w(3)} ${i}`,
    `${w(4)} ${w(5)} ${w(6)} ${w(7)} ${i}`,
  ];
};

/** One store, ingested past the atomIsHub flip. */
async function pastTheFlip() {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest(CHAIN);
  await mind.ingest(Array.from({ length: 4300 }, (_, i) => filler(i)));
  return { store, mind };
}

const dec = new TextDecoder();
const textOf = (store, id) =>
  dec.decode(store.bytes(id).filter((x) => x !== 0));

test("the fixture really is past the atomIsHub threshold", async () => {
  const { store, mind } = await pastTheFlip();
  const n = corpusN(mind);
  assert.ok(n > 4096, `fixture must cross N=4096, got ${n}`);
  assert.equal(
    atomIsHub(n, mind.space.maxGroup),
    true,
    "atoms must read as hubs, or this file tests nothing",
  );
});

test("an edge-bearing interior form is still recognised past the flip", async () => {
  const { store, mind } = await pastTheFlip();
  mind.beginResponse?.();
  const rec = recognise(mind, new TextEncoder().encode(ANSWER));
  mind.endResponse?.();
  const texts = rec.sites.map((s) => textOf(store, s.payload));
  assert.ok(
    texts.includes("France"),
    `interior form "France" was not recognised past the flip; sites = ${
      JSON.stringify(texts)
    }`,
  );
});

test("the interior form is reachable as a pivot, so the chain composes", async () => {
  // The behavioural consequence: reason() pivots on the longest unconsumed
  // learnt context the grounded answer CONTAINS. Lose the site and the hop is
  // structurally unreachable, whatever the rest of the pipeline does.
  const { mind } = await pastTheFlip();
  const steps = [];
  const out = await mind.respondText(
    "What is the capital of the country of Eiffel Tower?",
    (s) => steps.push(s.mechanism[s.mechanism.length - 1]),
  );
  assert.ok(
    steps.includes("pivotStep"),
    `no pivotStep past the flip; answer was ${JSON.stringify(out)}`,
  );
  assert.ok(
    out.includes("Paris"),
    `two-hop chain did not compose past the flip: ${JSON.stringify(out)}`,
  );
});

test("a fragment that leads nowhere is still NOT recognised", async () => {
  // The other half of the contract: no opportunistic byte-atom chain.
  // "owe" occurs inside "Eiffel Tower country" but was never deposited as a
  // form of its own, so it bears no edge and no halo.
  const { store, mind } = await pastTheFlip();
  mind.beginResponse?.();
  const rec = recognise(mind, new TextEncoder().encode(ANSWER));
  mind.endResponse?.();
  for (const s of rec.sites) {
    const t = textOf(store, s.payload);
    assert.ok(
      t.length >= 4,
      `sub-window fragment ${JSON.stringify(t)} was admitted as a site`,
    );
  }
  // And pure noise must still ground to nothing.
  assert.equal(await mind.respondText("qq8f3kz9 zzxq wvbn"), "");
});

test("past the atom-hub scale, a one-byte question is still the question", async () => {
  // Atoms stop being sites once the corpus passes the atom-hub scale, but a
  // span covering the WHOLE question is not a fragment of anything: a learnt
  // one-byte fact answers at any corpus size, and a byte nobody asked about
  // stays silent.
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  const items = [["7", "seven"]];
  for (let i = 0; i < 5000; i++) {
    items.push([`record number ${i} of the registry`, `entry ${i} is filed`]);
  }
  for (let i = 0; i < items.length; i += 500) {
    await m.ingest(items.slice(i, i + 500));
  }
  assert.ok(atomIsHub(m.store.edgeSourceCount(), 4), "past the hub scale");
  assert.equal(await m.respondText("7"), "seven");
  assert.equal(await m.respondText("d"), "");
  await m.store.close();
});
