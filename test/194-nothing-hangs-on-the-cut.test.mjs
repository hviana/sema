// 194-nothing-hangs-on-the-cut.test.mjs — where the fold cuts is read off the
// bytes beside the cut, and nothing the memory says of a form is read off the cut.
//
//   194.1 a cut is its neighbourhood's: what stands before or after a stretch
//         moves none inside it, periodic data included, and none is owed to a
//         count — no node is longer than the reach;
//   194.2 a window reaches the forms learnt that write it, all and only,
//         wherever each was cut;
//   194.3 what no deposit learnt whole inherits nothing;
//   194.4 a bare experience leads nowhere, nor does any piece of it;
//   194.5 what the climb weighs of a question is every longest span of it that
//         one context holds, and nothing else;
//   194.6 a stretch no deposit learnt whole weighs the same whether or not the
//         cut left it as a piece.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { contentBoundaries } from "../dist/src/geometry.js";
import { edgeAncestors } from "../dist/src/mind/traverse.js";
import { windowIds } from "../dist/src/mind/canonical.js";
import { corpusN } from "../dist/src/mind/scale.js";
import {
  collectRegions,
  computeAttention,
} from "../dist/src/mind/attention.js";
import { rng } from "../dist/src/vec.js";

const enc = (s) => new TextEncoder().encode(s);
const newMind = () =>
  new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });

test("194.1 a cut is its neighbourhood's, and none is owed to a count", () => {
  const next = rng(3), REACH = 8;
  const drawn = (n, of) => Uint8Array.from({ length: n }, () => next() * of);
  const cycle = drawn(11, 256);
  const kinds = {
    bytes: drawn(600, 256),
    few: drawn(600, 4),
    text: enc("The keeper of the lamp was born in Ravenmoor. ".repeat(9)),
    periodic: Uint8Array.from({ length: 600 }, (_, i) => cycle[i % 11]),
  };
  for (const [kind, data] of Object.entries(kinds)) {
    const cuts = contentBoundaries(data);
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
        inside(contentBoundaries(around), n),
        inside(cuts, 0),
        `${kind}: ${n} more bytes around`,
      );
    }
  }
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

test("194.4 a bare experience leads nowhere, nor does any piece of it", async () => {
  const next = rng(5);
  const m = newMind();
  for (const n of [1, 3, 9, 40, 300]) {
    await m.ingest(Uint8Array.from({ length: n }, () => next() * 256));
  }
  await m.ingest("the crystal river rose two feet by noon and the gate held");
  assert.ok(m.store.nodeCount() > 60, `${m.store.nodeCount()} nodes`);
  for (let id = 0; id < m.store.nodeCount(); id++) {
    assert.ok(!m.store.hasNext(id), `node ${id}`);
  }
  await m.store.close();
});

test("194.5 the climb weighs every longest span one context holds, all and only", async () => {
  const next = rng(11);
  const drawn = (n, of) => Array.from({ length: n }, () => next() * of | 0);
  for (const of of [256, 26]) {
    const m = newMind();
    const W = m.space.maxGroup;
    const facts = Array.from({ length: 40 }, () => drawn(30, of));
    await m.ingest(
      facts.map((x, i) => [Uint8Array.from(x), `answer ${i}`]),
    );
    const holds = (fact, q, s, e) => {
      const text = fact.join(), last = e - W;
      for (let o = s; o <= last; o++) {
        if (!`,${text},`.includes(`,${q.slice(o, o + W).join()},`)) {
          return false;
        }
      }
      return true;
    };
    let read = 0;
    for (let i = 0; i < 40; i++) {
      // Stretches of three facts, unknown bytes between two of them.
      const cut = () => {
        const at = next() * 12 | 0;
        return facts[next() * 40 | 0].slice(at, at + 5 + (next() * 13 | 0));
      };
      const q = [...cut(), ...cut(), ...drawn(5, of), ...cut()];
      const spans = new Set();
      for (const fact of facts) {
        for (let s = 0; s + W <= q.length; s++) {
          if (!holds(fact, q, s, s + W)) continue;
          let e = s + W;
          while (e < q.length && holds(fact, q, e + 1 - W, e + 1)) e++;
          spans.add(`${s}:${e}`);
          s = e - W;
        }
      }
      const longest = [...spans].map((x) => x.split(":").map(Number))
        .filter(([s, e], _, all) =>
          !all.some(([a, b]) => a <= s && e <= b && b - a > e - s)
        );
      const regions = collectRegions(m, Uint8Array.from(q));
      assert.deepEqual(
        regions.map(({ start, end }) => [start, end]),
        longest.sort(([a], [b]) => a - b),
      );
      read += regions.length;
    }
    assert.ok(read >= 100, `${read} spans read`);
    await m.store.close();
  }
});

test("194.6 a stretch weighs the same whether or not the cut left it as a piece", async () => {
  const next = rng(21);
  const drawn = (n, from, of) =>
    Array.from({ length: n }, () => from + (next() * of | 0));
  const units = Array.from({ length: 60 }, () => drawn(3 + next() * 6, 0, 200));
  const cores = Array.from(
    { length: 60 },
    () => Array.from({ length: 5 }, () => units[next() * 60 | 0]).flat(),
  );
  // The same facts twice: only what stands before each differs, and the cuts.
  const minds = [];
  for (const n of [1, 3]) {
    const m = newMind();
    await m.ingest(
      cores.map((x, i) => [
        Uint8Array.from([...drawn(n, 200, 56), ...x]),
        `answer ${i}`,
      ]),
    );
    minds.push(m);
  }
  const weighed = async (m, q) =>
    (await computeAttention(m, q, 8)).ranked.map(({ anchor, vote }) => {
      const said = m.store.bytes(anchor).join();
      return [cores.findIndex((x) => said.endsWith(x.join())), vote];
    });
  const asked = new Set();
  let moved = 0;
  for (const m of minds) {
    for (let id = 0; id < m.store.nodeCount(); id++) {
      const q = m.store.bytes(id), key = q.join();
      if (
        q.length <= m.space.maxGroup || m.store.learntWhole(id) ||
        asked.has(key) || !cores.some((x) => `,${x},`.includes(`,${key},`))
      ) continue;
      asked.add(key);
      const [a, b] = minds.map((x) => x.resolve(q) !== null);
      if (a === b) continue;
      moved++;
      const [x, y] = [await weighed(minds[0], q), await weighed(minds[1], q)];
      assert.ok(x.length > 0, key);
      assert.deepEqual(x, y, key);
    }
  }
  assert.ok(moved > 20, `${moved} pieces of one memory and not of the other`);
  for (const m of minds) await m.store.close();
});
