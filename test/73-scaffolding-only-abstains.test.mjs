// 73-scaffolding-only-abstains.test.mjs — a question that writes nothing but
// what every stored form writes names none of them, and must abstain.
//
// A form is found by the literal bytes the question shares with it; when all of
// those are corpus-global, picking one form is a fabrication, and a fabrication
// is worse than a gap: a gap is visible.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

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
  for (
    const q of ["capital of?", "What is the capital", "What is the capital of"]
  ) {
    assert.equal(await m.respondText(q), "", q);
  }
  assert.equal(
    await m.respondText("capital of Zortisu72"),
    "The capital is city504.",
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
