// 64-derived-bars.test.mjs — the geometry's decision bars are derived laws.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  damageLeaves,
  estimatorNoise,
  reachThreshold,
  significanceBar,
} from "../dist/src/geometry.js";
import { contentOf, likeness } from "../dist/src/kernel.js";
import { SCALES } from "../dist/src/position.js";
import { rng } from "../dist/src/vec.js";

const D = 1024;
const W = 4;
const mean = (xs) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

test("identity, reach, and significance remain derived laws", () => {
  // A gram of m symbols survives when all of them do, so the bar is the mean
  // of (1 - 1/2W)^m over the scales the fold reads.
  assert.deepEqual(
    SCALES.map(damageLeaves),
    SCALES.map((m) => (1 - 1 / (2 * W)) ** m),
  );
  assert.equal(
    reachThreshold(),
    mean(SCALES.map(damageLeaves)),
  );
  assert.equal(significanceBar(D), 3 / Math.sqrt(D));
});

test("the reach bar is what one symbol damaged in every two quanta leaves", () => {
  // The law the bar is derived from, read on contents and not on its formula.
  // Damage at that rate leaves the bar; at one symbol a quantum it falls under.
  const rand = rng(77);
  const byte = () => Math.floor(rand() * 256);
  const left = (rate) =>
    mean(Array.from({ length: 256 }, () => {
      const a = Uint8Array.from({ length: 256 }, byte);
      const b = a.map((x) => rand() < rate ? (x + 1 + byte() % 255) % 256 : x);
      return likeness(contentOf(a), contentOf(b));
    }));
  const bar = reachThreshold();
  assert.ok(Math.abs(left(1 / (2 * W)) - bar) < estimatorNoise(D));
  assert.ok(left(1 / W) < bar - significanceBar(D));
});
