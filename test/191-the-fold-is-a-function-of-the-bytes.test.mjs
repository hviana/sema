// 191 — the content fold (src/position.ts) and its exact kernel (src/kernel.ts).
//
//   191.1 any grouping of the same bytes gives the same vector: a node is
//         composed from its children's cores and borders, never read again;
//   191.2 over text, the vector's cosine estimates the kernel's within two noise units (1/√D);
//   191.3 a repeat counts for what it adds: ‖g‖² is the content that is new;
//   191.4 a question damaged in several places is its form, however few symbols
//         the forms are written in;
//   191.5 a vector no byte is known of is refused, never bound another way;
//   191.6 what a span weighs is what it says that is new, never its length;
//   191.7 a stretch holds and is held by the direction it is read in.
//   191.8 stretches of a span say, apart, what is new in each.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Alphabet } from "../dist/src/alphabet.js";
import { bindRow, sameNode } from "../dist/src/position.js";
import {
  contentOf,
  contrast,
  likeness,
  mutual,
  saysOf,
  shares,
} from "../dist/src/kernel.js";
import { cosine, normalize, randomUnit, rng } from "../dist/src/vec.js";
import { Mind } from "../dist/src/index.js";

const D = 1024;
const alphabet = new Alphabet(7, D);
const enc = (s) => new TextEncoder().encode(s);
const flat = (b) => bindRow(Array.from(b, (x) => alphabet.vecs[x]));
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
    e.slice(0, -1).map((from, i) => grouped(b.subarray(from, e[i + 1]), ri)),
  );
}

test("191.1 any grouping of the same bytes gives the same vector", () => {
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

test("191.2 over text the cosine estimates the exact kernel within two noise units", () => {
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

test("191.3 the magnitude is the content that is new", () => {
  const r = rng(3);
  const fresh = Uint8Array.from({ length: 600 }, () => Math.floor(r() * 256));
  const same = new Uint8Array(600).fill(65);
  assert.ok(Math.abs(norm(flat(fresh)) ** 2 / 600 - 1) < 0.1);
  assert.ok(norm(flat(same)) ** 2 / 600 < 0.1);
});

test("191.4 a question damaged in several places is its form, however few symbols it is written in", async () => {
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

test("191.5 composition is of content: a vector no byte is known of is refused", () => {
  const parts = [enc("melting "), enc("point")].map(flat);
  const whole = flat(enc("melting point"));
  const near = (v) => cosine(v, whole);
  assert.ok(near(bindRow(parts)) > 1 - 1e-6);
  // A copy or a normalized vector declared the same node composes the same: its
  // borders and magnitude are the bytes', not the array's.
  const copies = parts.map((v) => sameNode(normalize(Float32Array.from(v)), v));
  assert.ok(near(bindRow(copies)) > 1 - 1e-6);
  // An undeclared one, or one that is no content, has no borders to join.
  assert.throws(() => bindRow([Float32Array.from(parts[0]), parts[1]]));
  assert.throws(() => bindRow([parts[0], randomUnit(D, rng(4))]));
});

test("191.6 same length, other recurrence: a span weighs what it says that is new", () => {
  const text = "a quick brown fox jumps over it.", run = "=".repeat(32);
  const both = contentOf(enc(text + run));
  const [half, rest] = contrast(both, [[0, 32]]);
  assert.ok(half > 4 * rest, `text ${half}, run ${rest}`);
  // Diverse bytes are all equally new, wherever they stand.
  const plain = contentOf(enc("abcdefghijklmnopqrstuvwxyz012345"));
  const [head, middle, tail] = [0, 12, 24]
    .map((at) => contrast(plain, [[at, at + 8]])[0]);
  assert.ok(head === middle && middle === tail, `${head} ${middle} ${tail}`);
  // Near magnitudes, other lengths: the run three times as long says no more.
  const [short, long] = [32, 96].map((n) => contentOf(enc("=".repeat(n))));
  assert.ok(long.mass < 2 * short.mass, `${long.mass} against ${short.mass}`);
});

test("191.7 a stretch is held whole by what contains it, which it holds in part", () => {
  const part = contentOf(enc("largest ocean"));
  const whole = contentOf(enc("What is the largest ocean on this planet?"));
  const [ofPart, ofWhole] = shares(part, whole);
  assert.ok(ofPart > 0.95 && ofWhole < 0.5, `${ofPart}, ${ofWhole}`);
  assert.deepEqual(shares(whole, part), [ofWhole, ofPart]);
  assert.equal(mutual(part, whole), mutual(whole, part));
  assert.ok(Math.abs(mutual(part, part) - 1) < 1e-9);
});

test("191.8 stretches of a span say apart what is new in each, and together what they hold", () => {
  const record = "id=1042;", text = `${record.repeat(4)}Hans Steinhoff died.`;
  const says = saysOf(contentOf(enc(text)));
  const name = text.indexOf("Hans");
  // A repeat says less than the first of its kind, and less than what is new.
  assert.ok(says([[24, 32]]) < says([[0, 8]]) / 2);
  assert.ok(says([[24, 32]]) < says([[name, name + 8]]) / 2);
  // Apart they add up; what stands where two meet is of neither.
  const [a, b] = [[0, 8], [name, name + 8]];
  assert.equal(says([a, b]), says([a]) + says([b]));
  assert.ok(
    says([[name, name + 16]]) >
      says([[name, name + 8]]) + says([[name + 8, name + 16]]),
  );
  // It is the measure `contrast` reads of what is said.
  const all = contentOf(enc("Edvard Munch painted it"));
  assert.ok(
    Math.abs(saysOf(all)([[0, 12]]) - contrast(all, [[0, 12]])[0]) < 1e-9,
  );
});
