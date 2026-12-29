// 194-nothing-hangs-on-the-cut.test.mjs — where the fold cuts is read off the
// bytes beside the cut, and nothing the memory says of a form is read off the cut.
//
//   194.1 a cut is its neighbourhood's: what stands before or after a stretch
//         moves none inside it, periodic data included, and none is owed to a
//         count — no node is longer than the reach;
//   194.2 a window reaches the forms learnt that write it, all and only,
//         wherever each was cut;
//   194.3 what no deposit learnt whole inherits nothing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { contentBoundaries } from "../dist/src/geometry.js";
import { edgeAncestors } from "../dist/src/mind/traverse.js";
import { windowIds } from "../dist/src/mind/canonical.js";
import { corpusN } from "../dist/src/mind/scale.js";
import { rng } from "../dist/src/vec.js";

const enc = (s) => new TextEncoder().encode(s);
const newMind = () =>
  new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

test("194.1 a cut is its neighbourhood's, and none is owed to a count", async () => {
  const m = newMind(), next = rng(3), REACH = 8;
  const drawn = (n, of) => Uint8Array.from({ length: n }, () => next() * of);
  const cycle = drawn(11, 256);
  const kinds = {
    bytes: drawn(600, 256),
    few: drawn(600, 4),
    text: enc("The keeper of the lamp was born in Ravenmoor. ".repeat(9)),
    periodic: Uint8Array.from({ length: 600 }, (_, i) => cycle[i % 11]),
  };
  for (const [kind, data] of Object.entries(kinds)) {
    const cuts = contentBoundaries(m.space, data);
    let last = 0;
    for (const at of [...cuts, data.length]) {
      assert.ok(at - last <= REACH, `${kind}: a node of ${at - last}`);
      last = at;
    }
    for (const n of [1, 3, 7, 20]) {
      const around = Uint8Array.from([
        ...drawn(n, 256),
        ...data,
        ...drawn(n, 256),
      ]);
      const inside = (cs, by) =>
        cs.map((c) => c - by)
          .filter((c) => c > REACH && c < data.length - REACH);
      assert.deepEqual(
        inside(contentBoundaries(m.space, around), n),
        inside(cuts, 0),
        `${kind}: ${n} more bytes around`,
      );
    }
  }
  await m.store.close();
});

/** Contexts that share stretches, each after an opening of its own. */
const NAMES = ["Aldric", "Beatrix", "Cedric", "Delphine", "Edmund", "Felicity"];
const PLACES = ["Ravenmoor", "Coldmere", "Ashgrove"];
const PAIRS = NAMES.map((x, i) => [
  `${"since then ".slice(0, i)}${x} keeps the lamp of ${PLACES[i % 3]}`,
  `${x} rests`,
]);

test("194.2 a window reaches the forms learnt that write it, all and only", async () => {
  const m = newMind();
  await m.ingest(PAIRS);
  // Forms that share nothing with them, so that no window of theirs is a hub.
  await m.ingest(
    Array.from({ length: 60 }, (_, i) => [`#${i * 7919}`, `${i}`]),
  );
  const N = corpusN(m), forms = PAIRS.flat();
  let read = 0;
  for (const form of forms) {
    for (const [at, id] of windowIds(m, enc(form))) {
      const window = form.slice(at, at + m.space.maxGroup);
      const said = forms.filter((x) => x.includes(window));
      const { roots, saturated } = edgeAncestors(m, id, N, new Map());
      assert.equal(saturated, false, window);
      assert.deepEqual(
        roots.map((r) => new TextDecoder().decode(m.store.bytes(r))).sort(),
        said.sort(),
        JSON.stringify(window),
      );
      read++;
    }
  }
  assert.ok(read > 100, `${read} windows read`);
  await m.store.close();
});

test("194.3 what no deposit learnt whole inherits nothing", async () => {
  const m = newMind();
  await m.ingest([["the lamp of Ravenmoor", "a beacon"], ...PAIRS]);
  let pieces = 0;
  for (let id = 0; id < m.store.nodeCount(); id++) {
    if (m.store.learntWhole(id)) continue;
    pieces++;
    const said = new TextDecoder().decode(m.store.bytes(id));
    assert.ok(!m.store.hasNext(id), said);
  }
  assert.ok(pieces > 20, `${pieces} pieces`);
  // What a deposit did learn whole has what the contexts it ends led to.
  const led = m.store.next(m.resolve(enc("the lamp of Ravenmoor")));
  const ended = PAIRS.filter(([x]) => x.endsWith("the lamp of Ravenmoor"));
  assert.equal(led.length, 1 + ended.length);
  await m.store.close();
});
