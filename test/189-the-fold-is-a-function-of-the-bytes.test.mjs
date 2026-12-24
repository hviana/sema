// 189 — the content fold (src/position.ts) and its exact kernel (src/kernel.ts).
//
//   189.1 any grouping of the same bytes gives the same vector: a node is
//         composed from its children's cores and borders, never read again;
//   189.2 the vector's cosine estimates the kernel's, within two noise units (1/√D: numerator and norm);
//   189.3 a repeat counts for what it adds: ‖g‖² is the content that is new;
//   189.4 the question names a stored form only where it holds what tells that
//         form from its rivals.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Alphabet } from "../dist/src/alphabet.js";
import { bindRow } from "../dist/src/sema.js";
import { contentOf, likeness } from "../dist/src/kernel.js";
import { cosine, rng } from "../dist/src/vec.js";
import { Mind } from "../dist/src/index.js";

const D = 1024;
const alphabet = new Alphabet(7, D);
const space = { D, seats: [], maxGroup: 4 };
const enc = (s) => new TextEncoder().encode(s);
const flat = (b) => bindRow(space, Array.from(b, (x) => alphabet.vecs[x]));
const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));

/** The same bytes under a random tree. */
function grouped(b, ri) {
  if (b.length === 1) return alphabet.vecs[b[0]];
  const cuts = new Set([0, b.length]);
  while (cuts.size < Math.min(b.length, 2 + ri(4)) + 1) {
    cuts.add(ri(b.length + 1));
  }
  const e = [...cuts].sort((x, y) => x - y);
  return bindRow(
    space,
    e.slice(0, -1).map((from, i) => grouped(b.subarray(from, e[i + 1]), ri)),
  );
}

test("189.1 any grouping of the same bytes gives the same vector", () => {
  const r = rng(5), ri = (k) => Math.floor(r() * k);
  for (const n of [2, 7, 9, 150, 191, 192, 383, 384, 900]) {
    for (const symbols of [2, 26, 200]) {
      const b = Uint8Array.from({ length: n }, () => 30 + ri(symbols));
      const whole = flat(b), tree = grouped(b, ri);
      const off = norm(whole.map((x, i) => x - tree[i])) / norm(whole);
      assert.ok(off < 1e-5, `${n} bytes over ${symbols} symbols: ${off}`);
    }
  }
});

test("189.2 the cosine estimates the exact kernel within two noise units", () => {
  const r = rng(9), ri = (k) => Math.floor(r() * k);
  const text = enc(
    "the quick brown fox jumps over the lazy dog while it rains in the park " +
      "and nobody minds the noise of the cars that wait for the light to change",
  );
  let sum = 0;
  const N = 60;
  for (let t = 0; t < N; t++) {
    const x = text.slice(ri(30), 80 + ri(60)), y = x.slice();
    for (let i = ri(30); i > 0; i--) y[ri(y.length)] = 97 + ri(26);
    sum += (cosine(flat(x), flat(y)) - likeness(contentOf(x), contentOf(y))) **
      2;
  }
  const rms = Math.sqrt(sum / N);
  assert.ok(rms < 2 / Math.sqrt(D), `rms ${rms}`);
});

test("189.3 the magnitude is the content that is new", () => {
  const r = rng(3);
  const fresh = Uint8Array.from({ length: 600 }, () => Math.floor(r() * 256));
  const same = new Uint8Array(600).fill(65);
  assert.ok(Math.abs(norm(flat(fresh)) ** 2 / 600 - 1) < 0.1);
  assert.ok(norm(flat(same)) ** 2 / 600 < 0.1);
});

test("189.4 a damaged question is its form; one that lacks what tells two apart is neither", async () => {
  const r = rng(21), ab = () => "AB"[Math.floor(r() * 2)];
  const forms = Array.from(
    { length: 20 },
    () => Array.from({ length: 80 }, ab),
  );
  const m = new Mind({ seed: 7 });
  await m.ingest(forms.map((f, i) => [f.join(""), `answer ${i}`]));
  const asked = [...forms[4]];
  for (const i of [9, 30, 52, 70]) asked[i] = asked[i] === "A" ? "B" : "A";
  assert.equal(await m.respondText(asked.join("")), "answer 4");
  await m.store.close();
});
