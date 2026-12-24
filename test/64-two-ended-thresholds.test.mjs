// 64-two-ended-thresholds.test.mjs — changing the coordinate frame must not
// silently retune the geometry's statistical and structural decision bars.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estimatorNoise,
  identityBar,
  mergeThreshold,
  reachByScale,
  reachThreshold,
  significanceBar,
} from "../dist/src/geometry.js";
import { fold } from "../dist/src/sema.js";
import { contentOf, likeness } from "../dist/src/kernel.js";
import { SCALES } from "../dist/src/position.js";
import { cosine, makeKeyring, randomUnit, rng } from "../dist/src/vec.js";

const D = 1024;
const W = 4;
const space = {
  D,
  seats: makeKeyring(D, 8, rng(1)),
  rand: rng(2),
  maxGroup: W,
};

const mean = (xs) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

test("the two-ended coordinate frame preserves the one-child overlap law", () => {
  const rand = rng(991);
  const replacements = [];
  const unrelated = [];

  for (let trial = 0; trial < 128; trial++) {
    const original = Array.from({ length: W }, () => randomUnit(D, rand));
    const changed = original.slice();
    changed[trial % W] = randomUnit(D, rand);
    const other = Array.from({ length: W }, () => randomUnit(D, rand));

    replacements.push(cosine(fold(space, original), fold(space, changed)));
    unrelated.push(cosine(fold(space, original), fold(space, other)));
  }

  const oneChildOverlap = 1 - 1 / W;
  assert.ok(
    Math.abs(mean(replacements) - oneChildOverlap) < estimatorNoise(D),
    "renaming seats must preserve the expected 1 - 1/W overlap",
  );
  assert.ok(
    Math.abs(mean(unrelated)) < estimatorNoise(D),
    "unrelated folds must remain centred on zero",
  );
  assert.ok(
    unrelated.every((score) => Math.abs(score) < significanceBar(D)),
    "the seeded unrelated sample must remain inside the 3-sigma noise band",
  );
});

test("identity, reach, and significance remain derived laws", () => {
  assert.equal(mergeThreshold(D), 1 - 1 / Math.sqrt(D));
  // A gram of m symbols survives when all of them do, so the bar is the mean
  // of (1 - 1/2W)^m over the scales the fold reads.
  assert.deepEqual(
    reachByScale(W),
    SCALES.map((m) => (1 - 1 / (2 * W)) ** m),
  );
  assert.equal(
    reachThreshold(W),
    reachByScale(W).reduce((a, b) => a + b, 0) / SCALES.length,
  );
  assert.equal(significanceBar(D), 3 / Math.sqrt(D));
  // One changed run of 64/sqrt(D) = 2 bytes breaks the 2 + m - 1 grams of m it
  // touches.
  assert.ok(
    Math.abs(
      identityBar(D, W, 64) -
        SCALES.reduce((sum, m) => sum + 1 - (m + 1) / 64, 0) / SCALES.length,
    ) < 1e-12,
  );

  const rand = rng(1234);
  const children = Array.from({ length: W }, () => randomUnit(D, rand));
  assert.ok(
    cosine(fold(space, children), fold(space, children)) >= mergeThreshold(D),
    "an identical structural form must still clear the identity floor",
  );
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
  const bar = reachThreshold(W);
  assert.ok(Math.abs(left(1 / (2 * W)) - bar) < estimatorNoise(D));
  assert.ok(left(1 / W) < bar - significanceBar(D));
});
