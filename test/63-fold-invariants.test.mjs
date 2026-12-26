// 63-fold-invariants.test.mjs — THE GEOMETRY OF THE FOLD, law by law.
//
// The complete contract of the representation: what the vector of a content IS,
// what it does not depend on, what can be read from it and what cannot.  It
// covers what the geometry PERMITS, whether or not the engine uses it yet.
//
// READ THIS BEFORE WRITING A RULE.  A need of the engine is very often a reading
// the geometry already gives, exactly or to a known precision, for every kind of
// bytes at once.  A rule written in its place covers the case it was written for.
//
//   what is needed                                            the law
//   ────────────────────────────────────────────────────────  ───────────────
//   compose, grow or cut a content without reading it again    3.1 3.2 3.3
//   the vector of any stretch, from a table of prefixes        3.3
//   what an edit does; undo it, move it, add it to another     3.4
//   what two instances of a form differ in, their frame gone   3.5
//   a is to b as c is to …                                     3.5
//   what is left once the known part is explained              3.6
//   whether a content starts, ends or stands inside another    4.1 4.2
//   where it stands, in an eighth of the places                4.2
//   fragments that overlap, joined                             4.8
//   a form with a gap of any length in it, as one question     4.9
//   order at one grain, mere presence at another               4.4
//   where in a content something was put in or taken out       4.5
//   whether a content repeats, and every how much              4.6
//   a region of an image, a volume or a grid                   4.7
//   damage all over, or one block replaced; how much of it     5.1
//   how much a content says, apart from how long it is         6.1 6.2 6.3
//   whether a content is a language of few symbols             6.5
//   many contents in one vector, asked for any of them         7.1
//   what the instances of a form have in common                7.2
//   what everything has in common, taken out                   7.5
//   the right one among very many                              7.6
//   the bytes back out of a vector, and whether they are right 7.3 7.4
//   more precision than one vector has                         8.1
//   the exact value of any of the above                        8.2 – 8.10
//   the parts of a RELATION, which is no content               9.1 9.2
//   what no reading of the vector can give                     11.1 – 11.6
//
// THE DEFINITION (src/position.ts):
//
//     g = Σᵢ  R(i) · Σₘ Pₘ · Cₘ(bᵢ₋ₘ₊₁ … bᵢ₋₁) · v(bᵢ) / Nₘ(i)
//
// A content is a SUM OF UNITS, one per byte.  A unit says, at three grains m, the
// gram of m bytes that ends there; it is turned by where it stands, counted from
// both ends of the content; and it weighs 1/N, being the N-th occurrence of its
// gram within reach.  Four elementary operators and nothing else: superposition,
// permutation (the context), rotation (the place) and one scalar (the novelty).
// Parts 1 to 7 follow from that line, which 1.1 writes a second time,
// independently, and holds the fold to; part 8 is its inner product without the
// noise, and part 10 the tree, which the vector does not depend on.
//
// THREE KINDS OF LAW, never mixed:
//   exact       holds to float32 rounding (ROUNDING), whatever the bytes, the
//               dimension or the alphabet; of the kernel, to TABLE.
//   estimated   a value the exact kernel (src/kernel.ts) or a closed form gives,
//               read from the vector to SURE times its noise.  The noise is a law
//               too (8.1), 1/√(coordinates read), and so is what it makes of an
//               energy: `noise` and `spread` below.  These laws are of the
//               geometry and not of a draw: other seeds and alphabets keep them.
//               What is of the alphabet in use says so: the
//               mean of 8.4 and the short runs of 6.4 and 8.7.
//   baseline    part 10: similarity floors measured on the corpora.  They catch
//               a silent trade; they are not the reason of anything.
//
// BYTE-AGNOSTIC.  Text is one case, not the case.  The exact laws run over
// seven kinds of bytes, six of which are not text: uniform random, sparse (mostly
// zero, like headers and bitmaps), two symbols, fixed-size records, smooth
// gradients and one byte repeated.  A generator varies per stream, or "unrelated"
// samples are one sample.
//
// NOT HERE: what the ENGINE does with the fold.  Cuts under shift are test/59's,
// the reuse of a grown prefix test/75's, naming a node by its bytes test/148's.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bytesToTree,
  contentBoundaries,
  damageLeaves,
  estimatorNoise,
  FOLD_ARITY,
  hilbertBytes,
  profileCapacity,
  reachThreshold,
  significanceBar,
} from "../dist/src/geometry.js";
import {
  contentOf,
  contrast,
  inner,
  likeness,
  mutual,
  placed,
  saidOnce,
  saysOf,
  shares,
  standing,
} from "../dist/src/kernel.js";
import { bindRow, FAR, REACH, sameNode, SCALES } from "../dist/src/position.js";
import { Alphabet } from "../dist/src/alphabet.js";
import { bindSeat } from "../dist/src/sema.js";
import {
  cosine,
  dot,
  makeKeyring,
  normalize,
  permute,
  randomUnit,
  rng,
} from "../dist/src/vec.js";

const D = 1024;
const W = 4;
const SEATS = FOLD_ARITY;
const mkSpace = (maxGroup = W) => ({
  D,
  seats: makeKeyring(D, SEATS, rng(1)),
  rand: rng(2),
  maxGroup,
});
const space = mkSpace();
const alphabet = new Alphabet(7, D, { roughness: 0.65, seedMask: 0xa1fa17 });
/** The same alphabet in four times the room, where a reading needs half the
 *  noise. */
const wide = new Alphabet(7, 4 * D);

/** What float32 leaves of an exact law, after some hundreds of sums. */
const ROUNDING = 1e-4;
/** One standard deviation of a cosine read over so many coordinates. */
const noise = (coordinates) => 1 / Math.sqrt(coordinates);
/** So many of them apart is no chance. */
const SURE = 5;
/** That, for an energy read over so many coordinates: E·√(2/coordinates). */
const spread = (of, coordinates) =>
  SURE * of * Math.sqrt(2) * noise(coordinates);
/** What the kernel's table of `kept` is off the integral it sums. */
const TABLE = 1e-5;

// ── vectors ──────────────────────────────────────────────────────────────
const E = (s) => new TextEncoder().encode(s);
const tree = (b) =>
  bytesToTree(space, alphabet, b instanceof Uint8Array ? b : E(b));
/** A content as perception gives it: a unit vector. */
const gist = (b) => tree(b).v;
/** A content as the algebra has it: raw, at the magnitude of what it says. */
const fold = (b, a = alphabet) => bindRow(Array.from(b, (x) => a.vecs[x]));
const plus = (...vs) =>
  Float64Array.from(vs[0], (_, i) => vs.reduce((s, v) => s + v[i], 0));
const minus = (a, b) => Float64Array.from(a, (x, i) => x - b[i]);
const times = (a, k) => Float64Array.from(a, (x) => x * k);
const energy = (v) => dot(v, v);
const mag = (v) => Math.sqrt(energy(v));
/** How far `a` is off `b`, as a share of `b`. */
const off = (a, b) => mag(minus(a, b)) / mag(b);
/** How much of `a` stands in `b`, 1 being all of it: magnitudes read apart, which
 *  a cosine cannot do. */
const held = (a, b) => dot(a, b) / energy(a);

const upto = (n) => Array.from({ length: n }, (_, k) => k);
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const rms = (xs) => Math.sqrt(mean(xs.map((x) => x * x)));
const med = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
};
const near = (got, want, slack, what) =>
  assert.ok(
    Math.abs(got - want) <= slack,
    `${what}: ${got.toFixed(4)}, the law says ${want.toFixed(4)} ± ${
      slack.toFixed(4)
    }`,
  );
const exact = (got, want, what) => {
  const o = off(got, want);
  assert.ok(o < ROUNDING, `${what}: off by ${o.toExponential(1)}`);
};

// ── the geometry, written a second time ──────────────────────────────────
//
// H = D/4 planes of four coordinates: two turned by the place counted from the
// LEFT end, two by the place counted from the RIGHT end.  Plane h turns once in
// 2πλₕ bytes, λ log-uniform over W … W⁵, and speaks for gram length SCALES[h % 3]:
// so every scale owns every wavelength, and a vector is a table
//
//     end (2)  ×  grain of content (3)  ×  grain of place (H)
//
// any slice of which is a vector of its own, with the noise of its size.
const LEFT = 0, RIGHT = 1;
const lambda = (D, h) => W * (FAR / W) ** (h / ((D >> 2) - 1));
/** R: a content moved `left` bytes from the left end and `right` from the right
 *  one.  Negative moves it back. */
function turned(v, left, right) {
  const out = new Float64Array(v.length);
  for (let h = 0; h < v.length >> 2; h++) {
    for (const [at, by] of [[4 * h, left], [4 * h + 2, right]]) {
      const c = Math.cos(by / lambda(v.length, h));
      const s = Math.sin(by / lambda(v.length, h));
      out[at] = v[at] * c - v[at + 1] * s;
      out[at + 1] = v[at] * s + v[at + 1] * c;
    }
  }
  return out;
}
/** The slice of a vector whose plane, end and scale pass. */
const only = (v, keep) =>
  Float64Array.from(
    v,
    (x, i) => keep(i >> 2, i & 2 ? RIGHT : LEFT, (i >> 2) % 3) ? x : 0,
  );
const side = (v, end) => only(v, (_, e) => e === end);
const scale = (v, s) => only(v, (_h, _e, of) => of === s);
/** The planes whose wavelength is under `most` bytes: fine place. */
const fine = (v, most) => only(v, (h) => lambda(v.length, h) < most);

/** THE UNIT OF ONE BYTE IN ITS CONTEXT, at no place and new at every scale: what a
 *  content gains by its last byte (3.2). */
function unit(context, b, a = alphabet) {
  const all = cat(context, Uint8Array.of(b));
  const last = context.length === 0 ? fold(all, a) : turned(
    minus(fold(all, a), turned(fold(context, a), 0, 1)),
    -context.length,
    0,
  );
  return last.map((x, i) => x * occurrence(all, all.length - 1, (i >> 2) % 3));
}
/** N: which occurrence of its gram the byte at `i` ends, within reach.  A gram the
 *  content's start cuts short is the start, and always the first. */
function occurrence(x, i, s) {
  const m = SCALES[s];
  if (i < m - 1) return 1;
  let count = 0;
  for (let j = i; j >= m - 1 && i - j < REACH; j--) {
    let k = 0;
    while (k < m && x[j - k] === x[i - k]) k++;
    if (k === m) count++;
  }
  return count;
}
/** κ: what a unit keeps of itself `d` bytes away, the mean of cos(d/λ) over all the
 *  wavelengths (4.3). */
const WAVES = upto(1 << 14).map((i) =>
  W * (FAR / W) ** ((i + 0.5) / (1 << 14))
);
const kept = (d) => mean(WAVES.map((l) => Math.cos(d / l)));
/** The bytes before it a unit reads: the longest gram's, less its own. */
const CONTEXT = Math.max(...SCALES) - 1;
/** How far from a joint, or from an edit, a content can feel it. */
const BORDER = Math.ceil(REACH) + CONTEXT;
/** The grams a content's start cuts short, over the scales. */
const CUT = SCALES.reduce((sum, m) => sum + m - 1, 0);

// ── contents ─────────────────────────────────────────────────────────────
const cat = (...xs) => {
  const o = new Uint8Array(xs.reduce((a, x) => a + x.length, 0));
  let k = 0;
  for (const x of xs) {
    o.set(x, k);
    k += x.length;
  }
  return o;
};
const random = (R, n, symbols = 256) =>
  Uint8Array.from({ length: n }, () => Math.floor(R() * symbols));
/** Bytes no two of which are alike in the alphabet, whose neighbours are. */
const strangers = (R, n) =>
  Uint8Array.from({ length: n }, () => 16 * Math.floor(R() * 16) + 5);
/** Contents that say nothing twice: no two bytes stand together more than once in
 *  all that one `fresh` writes, so every gram is new and the closed forms are
 *  exact.  A piece starts with a byte of its own, one of STARTS, so that also holds
 *  across the joints, in whatever order the pieces are put. */
const STARTS = 16;
function freshly(R) {
  const used = new Set();
  let pieces = 0;
  return (n) => {
    assert.ok(pieces < STARTS, "no start left for another piece");
    let last = pieces++;
    return Uint8Array.from({ length: n }, (_, i) => {
      if (i === 0) return last;
      let b;
      do b = STARTS + Math.floor(R() * (256 - STARTS)); while (
        used.has(last * 256 + b)
      );
      used.add(last * 256 + b);
      return last = b;
    });
  };
}
const reversed = (b) => b.slice().reverse();
const shuffled = (R, xs) => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

function gen(kind, R, n) {
  const b = new Uint8Array(n);
  if (kind === "uniform") {
    for (let i = 0; i < n; i++) b[i] = Math.floor(R() * 256);
  } else if (kind === "sparse") {
    for (let i = 0; i < n; i++) {
      b[i] = R() < 0.15 ? Math.floor(R() * 256) : 0;
    }
  } else if (kind === "lowent") {
    for (let i = 0; i < n; i++) {
      b[i] = R() < 0.5 ? 0x41 : 0x42;
    }
  } else if (kind === "records") {
    const tag = Math.floor(R() * 256);
    for (let i = 0; i < n; i++) {
      b[i] = (i % 8 === 0) ? tag : (i % 4) * 17 + Math.floor(R() * 4);
    }
  } else if (kind === "ramp") {
    const step = 1 + Math.floor(R() * 13), phase = Math.floor(R() * 256);
    for (let i = 0; i < n; i++) b[i] = (phase + i * step) & 0xff;
  }
  return b;
}
const SENTENCES = [
  "The owl is named Sage and lives in the old barn",
  "Michelangelo sculpted the David from a single block of marble",
  "Photosynthesis converts light energy into chemical energy in plants",
  "The treaty was signed after three years of difficult negotiation",
  "Quicksort partitions an array around a chosen pivot element",
  "Volcanic ash drifted across the island for several weeks",
  "She repaired the bicycle chain with a small steel link",
  "Neutron stars rotate hundreds of times every single second",
  "The bakery on Fifth Street closes early on Sundays",
  "Chess engines evaluate millions of positions before moving",
  "Antarctic ice cores preserve a record of ancient climate",
  "He translated the poem without losing its original meter",
];
const PREFIX = ["Well, ", "Actually, ", "I think ", "Listen, "];
const SUFFIX = [" indeed.", " you know.", " of course.", " really."];
const CORPORA = ["text", "uniform", "sparse", "lowent", "records", "ramp"];

/** Twelve base streams plus a prefix/suffix generator, per corpus. */
function corpus(kind, seed = 9, len = 60) {
  const R = rng(seed);
  const base = kind === "text"
    ? SENTENCES.map(E)
    : Array.from({ length: 12 }, () => gen(kind, R, len));
  return {
    base,
    pre: () =>
      kind === "text" ? E(PREFIX[Math.floor(R() * 4)]) : gen(kind, R, 6),
    post: () =>
      kind === "text" ? E(SUFFIX[Math.floor(R() * 4)]) : gen(kind, R, 6),
  };
}
/** One long stream of each kind, for the laws that need room. */
const long = (kind, n, seed = 11) =>
  kind === "text"
    ? cat(
      ...Array.from(
        { length: Math.ceil(n / 500) },
        () => E(SENTENCES.join(". ")),
      ),
    )
      .subarray(0, n)
    : gen(kind, rng(seed), n);
/** Every kind of bytes, and the most repetitive one. */
const KINDS = [...CORPORA, "run"];
const stream = (kind, n, seed) =>
  kind === "run" ? new Uint8Array(n).fill(65) : long(kind, n, seed);

// ═══════════════════════════════════════════════════════════════════════════
// PART 1 — WHAT THE VECTOR IS
// ═══════════════════════════════════════════════════════════════════════════

/** The definition, unit by unit: what each byte says, turned to its place, one
 *  N-th of it where it is a repeat. */
function defined(x, a, novelty = occurrence) {
  const n = x.length, units = new Map();
  let g = new Float64Array(a.vecs[0].length);
  for (let i = 0; i < n; i++) {
    const context = x.subarray(Math.max(0, i - CONTEXT), i);
    const key = `${context}|${x[i]}`;
    if (!units.has(key)) units.set(key, unit(context, x[i], a));
    const u = turned(units.get(key), i, n - 1 - i);
    const N = SCALES.map((_, s) => novelty(x, i, s));
    g = g.map((sum, c) => sum + u[c] / N[(c >> 2) % 3]);
  }
  return g;
}

test("1.1 the fold is its definition: units turned to their places, each 1/N of new", () => {
  // The one law all others follow from, on every kind of bytes and in any
  // dimension, a multiple of four or not.
  const small = new Alphabet(3, 250);
  for (const kind of KINDS) {
    const x = stream(kind, 260);
    exact(defined(x, alphabet), fold(x), kind);
    exact(defined(x, small), fold(x, small), `${kind}, 250 dimensions`);
  }
  // Each part of it is needed: a repeat counted whole is another vector.
  const run = stream("run", 260);
  assert.ok(off(defined(run, alphabet, () => 1), fold(run)) > 1);
});

test("1.2 the wavelengths are read off the vectors: log-uniform over W … W⁵, both ends alike", () => {
  // The same unit at two places differs, plane by plane, by one angle.  With the
  // left end it is the bytes before it, with the right end the bytes after.
  const d = 4 * 257, a = new Alphabet(7, d), fresh = freshly(rng(12));
  const word = fresh(CONTEXT), b = fresh(1)[0], before = fresh(40);
  /** The unit, `left` bytes after the start. */
  const at = (left) => {
    const all = cat(before.subarray(0, left), word);
    return minus(
      fold(cat(all, Uint8Array.of(b)), a),
      turned(fold(all, a), 0, 1),
    );
  };
  const angle = (u, from, h, end) => {
    const [x, y, p, q] = [u, u, from, from].map((v, i) =>
      v[4 * h + 2 * end + (i & 1)]
    );
    return Math.atan2(y * p - x * q, x * p + y * q);
  };
  const home = at(0), six = at(6), twelve = at(12);
  for (let h = 0; h < d / 4; h++) {
    near(angle(six, home, h, LEFT), 6 / lambda(d, h), 1e-4, `plane ${h}`);
    // Seen from the right end nothing moved.
    near(angle(six, home, h, RIGHT), 0, 1e-4, `plane ${h}, right`);
  }
  // The right end counts what comes after, by the same wavelengths.  An edit, with
  // nothing or six bytes put at the end of both contents:
  const edit = (tail) => {
    const [x, y] = [word, reversed(word)].map((c) => cat(c, before, tail));
    return minus(fold(x, a), fold(y, a));
  };
  const [closed, open] = [edit(E("")), edit(fresh(6))];
  for (let h = 0; h < d / 4; h++) {
    near(angle(open, closed, h, RIGHT), 6 / lambda(d, h), 1e-3, `plane ${h}`);
    near(angle(open, closed, h, LEFT), 0, 1e-3, `plane ${h}, left`);
  }
  // SELF-SIMILAR: places twice as far read as the same places some planes along.
  // log₂(FAR/W) octaves over the planes; a dilation is a slide.
  const octave = (d / 4 - 1) / Math.log2(FAR / W);
  assert.ok(Number.isInteger(octave));
  for (let h = octave; h < d / 4; h++) {
    near(
      angle(twelve, home, h, LEFT),
      angle(six, home, h - octave, LEFT),
      1e-4,
      `plane ${h}, twice the distance`,
    );
  }
});

test("1.3 a unit is its byte in its context: each scale reads its own length of it, and in order", () => {
  const R = rng(13), stranger = SURE * noise(D / 3), count = 40;
  const swapped = (word, i) => {
    const w = word.slice();
    [w[i], w[i + 1]] = [w[i + 1], w[i]];
    return w;
  };
  /** The scales in which the unit of a word is another, two of its bytes swapped. */
  const others = SCALES.map(() => 0);
  for (let t = 0; t < count; t++) {
    const word = random(R, CONTEXT), u = unit(word, 9);
    const by = (v) =>
      SCALES.map((_, s) => Math.abs(cosine(scale(u, s), scale(v, s))));
    // What stands further back than a scale reads does not exist for it: exactly.
    const [two, four] = by(unit(swapped(word, 0), 9));
    assert.ok(
      two > 1 - ROUNDING && four > 1 - ROUNDING,
      "a scale reads past itself",
    );
    // Nearer, the context's order is all of it (1.6).
    by(unit(swapped(word, CONTEXT - 2), 9)).forEach((c, s) => {
      if (c < stranger) others[s]++;
    });
  }
  for (const n of others) assert.ok(n >= count - 1, `${others} of ${count}`);
});

test("1.4 the byte is graded by the alphabet, its context is not", () => {
  // Neighbours of the alphabet resemble each other, and so do the units of either
  // in one context.  As CONTEXT a neighbour is as other as any byte: a gram is
  // the same one or another.
  const R = rng(14), alike = [], other = [];
  const word = random(R, CONTEXT);
  for (let b = 0; b < 256; b += 4) {
    alike.push(
      cosine(unit(word, b), unit(word, b + 1)) -
        cosine(alphabet.vecs[b], alphabet.vecs[b + 1]),
    );
    const beside = word.slice();
    beside[CONTEXT - 1] = b;
    const mine = unit(beside, 9);
    beside[CONTEXT - 1] = b + 1;
    other.push(cosine(mine, unit(beside, 9)));
  }
  // Over many bytes, two units of one context are alike by what their atoms are.
  near(mean(alike), 0, SURE * noise(D * alike.length), "likeness of siblings");
  near(mean(other), 0, SURE * noise(D * other.length), "contexts of siblings");
});

test("1.5 a context permutes: it moves what a byte says and takes nothing from it", () => {
  // Orthogonal maps: the energy of a unit at each scale is its byte's own,
  // whatever stands before it.  So nothing decays, however long the content.
  const R = rng(15);
  for (let t = 0; t < 8; t++) {
    const b = Math.floor(R() * 256);
    const [one, two] = [unit(random(R, 7), b), unit(random(R, 7), b)];
    SCALES.forEach((_, s) =>
      near(
        energy(scale(one, s)) / energy(scale(two, s)),
        1,
        ROUNDING,
        `byte ${b}, scale ${s}`,
      )
    );
    near(energy(one), 1, ROUNDING, "a unit is a unit");
  }
});

test("1.6 the order of a context is in the map of each byte, which is of its distance too", () => {
  // The permutation of a byte is another at each distance back, so the order of a
  // context does not hang on two permutations failing to commute, which one pair
  // of bytes in a hundred would.  What is left is chance, the same as between any
  // two contexts: to draw one pair of numbers, one in M·φ(M) for the M coordinates
  // of a scale, 43 thousand here; or numbers that agree on a share of them.
  const R = rng(16), pairs = upto(4000).map(() => random(R, 2));
  const alike = [1, 2].map(() => 0);
  let blind = 0;
  for (const [c, d] of pairs) {
    if (c === d) continue;
    const [one, two] = [[c, d], [d, c]].map((pair) =>
      unit(Uint8Array.of(1, ...pair), 9)
    );
    [1, 2].forEach((s, k) => {
      const said = cosine(scale(one, s), scale(two, s));
      if (said > 0.99) blind++;
      if (said > SURE * noise(D / 3)) alike[k]++;
    });
  }
  assert.ok(blind <= 2, `${blind} of ${pairs.length} have no order`);
  for (const n of alike) assert.ok(n < pairs.length / 100, `${alike}`);
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 2 — WHAT IT DOES NOT DEPEND ON
// ═══════════════════════════════════════════════════════════════════════════

test("2.1 determinism: identical bytes fold to an identical tree, on every byte type", () => {
  for (const kind of CORPORA) {
    for (const b of corpus(kind).base) {
      assert.deepEqual(Array.from(gist(b)), Array.from(gist(b)), kind);
      assert.deepEqual(
        contentBoundaries(space, b),
        contentBoundaries(space, b),
        kind,
      );
    }
  }
  // Nor on what was folded before, by whom, or with which copy of the alphabet.
  const x = stream("text", 300), before = Array.from(fold(x));
  for (const kind of KINDS) fold(stream(kind, 400, 21));
  const again = new Alphabet(7, D, { roughness: 0.65, seedMask: 0xa1fa17 });
  assert.deepEqual(Array.from(fold(x, again)), before);
});

test("2.2 the grouping is no part of it: every tree over the same bytes gives the same vector", () => {
  // A row, a spine to either side, pairs, and the trees minds with other windows
  // build.  So a tree may be cut for whatever serves (reuse, recognition, cost)
  // and the vector never pays for it.
  const atoms = (x) => Array.from(x, (b) => alphabet.vecs[b]);
  const pairs = (row) => {
    while (row.length > 1) {
      row = Array.from(
        { length: Math.ceil(row.length / 2) },
        (_, i) => bindRow(row.slice(2 * i, 2 * i + 2)),
      );
    }
    return row[0];
  };
  for (const kind of KINDS) {
    const x = stream(kind, 420), whole = fold(x);
    exact(pairs(atoms(x)), whole, `${kind}, pairs`);
    exact(
      atoms(x).reduce((a, v) => bindRow([a, v])),
      whole,
      `${kind}, left spine`,
    );
    exact(
      atoms(x).reduceRight((a, v) => bindRow([v, a])),
      whole,
      `${kind}, right spine`,
    );
    for (const window of [3, W, 6]) {
      const { v } = bytesToTree(mkSpace(window), alphabet, x);
      exact(
        v,
        normalize(Float32Array.from(whole)),
        `${kind}, window ${window}`,
      );
    }
  }
  // Nor does length wear it: a book, folded by the page.
  for (const kind of ["text", "run"]) {
    const book = stream(kind, 20000), pages = [];
    for (let i = 0; i < book.length; i += 700) {
      pages.push(fold(book.subarray(i, i + 700)));
    }
    exact(bindRow(pages), fold(book), `${kind}, 20000 bytes`);
  }
  // A node over one child is that child.
  const one = fold(E("one"));
  exact(bindRow([one]), one, "a row of one");
});

test("2.3 a node's gist does not depend on its ROLE: it is the fold of its bytes", () => {
  // A stored form appearing inside a longer stream is the same direction as the
  // form alone, whatever node of whatever tree covers it.
  const R = rng(5);
  const streams = [
    E("The owl is named Sage."),
    E("Michelangelo sculpted David."),
    gen("uniform", R, 50),
    gen("records", R, 48),
  ];
  const bytesOf = (n) => n.kids === null ? n.leaf : cat(...n.kids.map(bytesOf));
  for (const stream of streams) {
    const walk = (n) => {
      const alone = gist(bytesOf(n));
      assert.ok(
        cosine(n.v, alone) > 0.999,
        `an inner node must be the fold of its bytes: cos ${
          cosine(n.v, alone).toFixed(5)
        }`,
      );
      (n.kids ?? []).forEach(walk);
    };
    walk(bytesToTree(space, alphabet, stream));
  }
});

test("2.4 the public fold and the perceived fold share ONE positional algebra", () => {
  // A synthetic or canonical fold must agree with perception, or composed gists
  // match nothing perception produces.
  for (let n = 2; n <= SEATS; n++) {
    const bytes = new Uint8Array(n).fill(97);
    if (contentBoundaries(space, bytes).length !== 0) continue; // only flat cases
    assert.deepEqual(
      Array.from(gist(bytes)),
      Array.from(normalize(fold(bytes))),
      `flat ${n}-item nodes must have one geometry`,
    );
  }
});

test("2.5 what covers no known bytes has no place in a content, and is refused", () => {
  // Composition needs a child's length and borders, which no array of numbers
  // carries.  A guess would name a content that nobody wrote.
  const [a, b] = [E("melting "), E("point")].map((x) => fold(x));
  assert.throws(() => bindRow([]));
  assert.throws(() => bindRow([a, randomUnit(D, rng(4))]));
  assert.throws(
    () => bindRow([a, plus(a, b)]),
    "a sum of contents is no content",
  );
  assert.throws(() => bindRow([a, turned(a, 3, 0)]), "nor is a content turned");
  assert.throws(() => bindRow([a, new Alphabet(8, D).vecs[1]]), "one alphabet");
  // A copy declared the same node is that node, whatever its magnitude.
  const copy = sameNode(normalize(Float32Array.from(a)), a);
  assert.deepEqual(Array.from(bindRow([copy, b])), Array.from(bindRow([a, b])));
});

test("2.6 a byte is a content of one: its atom is its fold, in the same coordinates", () => {
  // Nothing before it, no distance to either end, and new.  So there is no smallest
  // case to treat apart: a byte alone is compared, summed and composed as any
  // content is, and resembles the ones that hold it by what the kernel says.
  for (const a of [alphabet, wide, new Alphabet(3, 250)]) {
    a.vecs.forEach((v, b) => {
      assert.deepEqual(fold([b], a), v);
      near(energy(v), 1, ROUNDING, `byte ${b}`);
    });
  }
  const said = upto(256).map((b) => {
    const one = Uint8Array.of(b), more = Uint8Array.of(b, b ^ 0x90, b ^ 0x35);
    assert.deepEqual(gist(one), alphabet.vecs[b]);
    return cosine(gist(one), gist(more)) -
      likeness(contentOf(one), contentOf(more));
  });
  assert.ok(rms(said) < noise(D), `${rms(said)} off the kernel`);
  assert.ok(Math.abs(mean(said)) < noise(D) / 2, `it leans ${mean(said)}`);
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 3 — COMPOSITION: contents add, move and subtract
// ═══════════════════════════════════════════════════════════════════════════

/** Δ: what a whole says that its two parts, put in their places, do not. */
const joint = (x, y) =>
  minus(
    fold(cat(x, y)),
    plus(turned(fold(x), 0, y.length), turned(fold(y), x.length, 0)),
  );

test("3.1 a whole is its parts put in their places, and what stands on the joint", () => {
  // g(XY) = T·g(X) + T·g(Y) + Δ, and Δ knows only the borders: the same Δ, moved,
  // for whatever stands beyond BORDER bytes of the joint, and however much.
  for (const kind of KINDS) {
    const x = stream(kind, 700, 31), y = stream(kind, 500, 32);
    const [xs, ys] = [x.subarray(-BORDER), y.subarray(0, BORDER)];
    const moved = turned(joint(xs, ys), 700 - BORDER, 500 - BORDER);
    const wrong = mag(minus(moved, joint(x, y))) / mag(fold(cat(x, y)));
    assert.ok(wrong < ROUNDING, `${kind}: Δ reads past the borders, ${wrong}`);
  }
  // What it weighs: between contents that repeat nothing of each other, the CUT
  // grams the second no longer starts with and the CUT that now cross, a third of
  // a unit each.  A word or a book, the joint is the same.
  const energies = Array.from({ length: 24 }, (_, i) => {
    const fresh = freshly(rng(300 + i));
    return energy(joint(fresh(20 + 20 * i), fresh(500 - 20 * i)));
  });
  const law = 2 * CUT / 3;
  near(mean(energies), law, spread(law, 24 * D), "energy of a joint");
});

test("3.2 the past is never rewritten: a byte more is one unit more, weighing 1/N", () => {
  // g(xb) = T·g(x) + the unit of b, alone.  So a stream is folded as it comes, a
  // table of its prefixes is a table of sums (3.3), and how new a byte was is read
  // back from what it added: 1/N of a unit, a scale at a time.
  for (const kind of KINDS) {
    const x = stream(kind, 230, 33), i = x.length - 1;
    const added = minus(fold(x), turned(fold(x.subarray(0, i)), 0, 1));
    const whole = unit(x.subarray(i - CONTEXT, i), x[i]);
    SCALES.forEach((_, s) =>
      near(
        mag(scale(added, s)) / mag(scale(whole, s)),
        1 / occurrence(x, i, s),
        1e-4,
        `${kind}, scale ${s}: what the last byte added`,
      )
    );
  }
});

test("3.3 every stretch is the difference of two prefixes", () => {
  // The integral image of a content: n prefixes kept, any of its n² stretches is
  // one subtraction away, at its place.  A sliding window is the same thing.
  /** The stretch i … j of x, from the folds of what ends at either. */
  const stretch = (x, i, j) =>
    minus(fold(x.subarray(0, j)), turned(fold(x.subarray(0, i)), 0, j - i));
  for (const kind of KINDS) {
    const x = stream(kind, 600, 34), [i, j] = [300, 420], from = i - BORDER;
    // It is the units of those bytes as the content wrote them: nothing further
    // back than BORDER had a say, so it is the same stretch in any other content.
    exact(
      turned(stretch(x.subarray(from), i - from, j - from), from, 0),
      stretch(x, i, j),
      `${kind}, a stretch`,
    );
  }
  // Beside the same bytes folded alone it is the same but for how it starts.
  const energies = Array.from({ length: 24 }, (_, k) => {
    const x = freshly(rng(320 + k))(500), i = 40 + 10 * k, j = i + 20 + 6 * k;
    return energy(
      minus(stretch(x, i, j), turned(fold(x.subarray(i, j)), i, 0)),
    );
  });
  const law = 2 * CUT / 3;
  near(mean(energies), law, spread(law, 24 * D), "what its start weighs");
});

test("3.4 an edit is a vector: it knows its surroundings only, moves with them, and adds to others", () => {
  for (const kind of KINDS) {
    const x = stream(kind, 900, 35);
    const put = (...edits) => {
      const y = x.slice();
      for (const [at, by] of edits) y[at] ^= by;
      return y;
    };
    const change = (...edits) => minus(fold(put(...edits)), fold(x));
    // The same change of the same surroundings, wherever they stand.
    const at = 400, [from, to] = [at - BORDER, at + BORDER];
    const alone = minus(
      fold(put([at, 0x55]).subarray(from, to)),
      fold(x.subarray(from, to)),
    );
    exact(turned(alone, from, 900 - to), change([at, 0x55]), `${kind}, moved`);
    // Two edits that do not see each other add; so either is undone by itself.
    const far = at + BORDER;
    exact(
      plus(change([at, 0x55]), change([far, 0x33])),
      change([at, 0x55], [far, 0x33]),
      `${kind}, added`,
    );
  }
  // What one weighs in a content that repeats nothing: its own unit and the CUT
  // grams it stands in, taken out and put in.  Not a function of the length.
  const energies = Array.from({ length: 24 }, (_, i) => {
    const fresh = freshly(rng(340 + i)), x = fresh(100 + 20 * i), y = x.slice();
    y[50] = STARTS - 1; // a byte that stands nowhere else
    return energy(minus(fold(y), fold(x)));
  });
  const law = 2 * (3 + CUT) / 3;
  near(mean(energies), law, spread(law, 24 * D), "energy of an edit");
});

test("3.5 what two instances differ in has no frame left in it, and carries over: a − b + c", () => {
  const R = rng(36);
  const [f, g, a, b, end, close] = [60, 90, 20, 20, 30, 50].map(freshly(R));
  const change = (l, r) => minus(fold(cat(l, a, r)), fold(cat(l, b, r)));
  // The frame cancels exactly, but for the CONTEXT it lends at the two seams.
  // (What a filler repeats of its frame weighs less in it: 6.3.)
  const seam = change(f.subarray(-CONTEXT), end.subarray(0, CONTEXT));
  exact(
    turned(seam, f.length - CONTEXT, end.length - CONTEXT),
    change(f, end),
    "a frame cancels",
  );
  // So it can be put in another frame, at another place: f·a is to f·b as WHAT is
  // to g·b.  Against near answers, which share g and miss a.
  const guess = plus(
    fold(cat(g, b, close)),
    turned(change(f, end), g.length - f.length, close.length - end.length),
  );
  const said = (w) => cosine(guess, fold(cat(g, w, close)));
  const others = Array.from({ length: 60 }, () => said(random(R, 20)));
  assert.ok(
    said(a) > Math.max(...others, said(b)) + noise(D),
    `the analogy says ${said(a)}, another ${Math.max(...others)}`,
  );
});

test("3.6 what is known is taken away, and what is left names the rest", () => {
  // Superposition subtracts.  Of a content whose frame is known, the residue is
  // what stands in the slot: all of it but the grams on the seams, and nothing
  // else.
  const R = rng(37);
  const [head, gap, tail] = [60, 24, 40].map((n) => random(R, n));
  const n = 124, whole = fold(cat(head, gap, tail));
  const rest = minus(
    whole,
    plus(turned(fold(head), 0, n - 60), turned(fold(tail), 84, 0)),
  );
  const said = (w) => held(turned(fold(w), 60, 40), rest);
  const others = Array.from({ length: 200 }, () => said(random(R, 24)));
  near(said(gap), 1 - CUT / (3 * 24), SURE * noise(D), "the missing part");
  assert.ok(
    said(gap) > 2 * Math.max(...others),
    `${said(gap)}, ${Math.max(...others)}`,
  );
  // In the whole it was one part of five, under all the others.
  assert.ok(energy(rest) < energy(whole) / 3);
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 4 — PLACE: where things stand is in the vector, and can be asked
// ═══════════════════════════════════════════════════════════════════════════

/** The shift, of those `shifts` names, at which `part` stands best in `whole`. */
function scan(part, whole, shifts) {
  let best = { score: -Infinity };
  for (const [left, right] of shifts) {
    const score = held(turned(part, left, right), whole);
    if (score > best.score) best = { score, left, right };
  }
  return best;
}

test("4.1 a content that starts another is read from the left end, one that ends it from the right", () => {
  // Either half of the planes is a referential of its own, and nothing is
  // searched: the part is held whole at no turn at all.  A cosine cannot say it,
  // it measures the rest too.
  const R = rng(41), x = random(R, 400), F = (b) => fold(b, wide), whole = F(x);
  const at = (part) =>
    [LEFT, RIGHT].map((end) => held(side(F(part), end), side(whole, end)));
  // What the other units of the whole add to a reading of 60.
  const slack = SURE * Math.sqrt(400 / 60) * noise(2 * D);
  const starts = at(x.subarray(0, 60));
  const ends = at(x.subarray(340));
  const other = at(random(R, 60));
  near(starts[LEFT], 1, slack, "what starts it, from the left");
  near(ends[RIGHT], 1 - CUT / 180, slack, "what ends it, from the right");
  for (const no of [starts[RIGHT], ends[LEFT], ...other]) {
    assert.ok(no < 1 / 2, `held where it does not stand: ${no}`);
  }
});

test("4.2 a part is found where it stands, from the two vectors alone", () => {
  // Turning is diagonal, so every place is tried at the cost of a product.  What
  // is found there, to within the window, is how much of the part is there: all but
  // the grams its own start cut short.  (What repeats stands wherever it repeats:
  // 4.6.)
  const R = rng(42), F = (b) => fold(b, wide);
  for (const kind of ["text", "uniform"]) {
    const n = 500, x = kind === "text" ? long(kind, n) : gen(kind, R, n);
    for (const at of [37, 210, 431]) {
      const m = 48, part = x.subarray(at, at + m), g = F(part);
      const found = scan(g, F(x), upto(n - m).map((k) => [k, n - m - k]));
      assert.ok(
        Math.abs(found.left - at) <= W,
        `${kind}: stands at ${at}, found at ${found.left}`,
      );
    }
  }
  const x = random(R, 500), whole = F(x), part = x.subarray(200, 248);
  const there = held(turned(F(part), 200, 252), whole);
  near(
    there,
    1 - CUT / (3 * 48),
    SURE * Math.sqrt(500 / 48) * noise(4 * D),
    "held",
  );
  // The ends are read apart, so its two distances come without the length known.
  const from = (end) =>
    scan(side(F(part), end), whole, upto(400).map((k) => [k, k])).left;
  assert.ok(Math.abs(from(LEFT) - 200) <= W);
  assert.ok(Math.abs(from(RIGHT) - 252) <= W);
  // Place fades slowly near itself (4.3), so one place in every 2W is enough to
  // come beside it, and the few around the best one to settle it.
  const F1 = F(part), places = (ks) => ks.map((k) => [k, 452 - k]);
  const rough = scan(
    F1,
    whole,
    places(upto(452 / (2 * W)).map((k) => 2 * W * k)),
  );
  assert.ok(Math.abs(rough.left - 200) <= 2 * W, `coarse, at ${rough.left}`);
  const settled = scan(
    F1,
    whole,
    places(upto(4 * W).map((k) => rough.left - 2 * W + k)),
  );
  assert.ok(Math.abs(settled.left - 200) <= W, `fine, at ${settled.left}`);
  // Places do not run out: the waves that have turned many times still name one, to
  // the step it is asked at.
  const book = random(R, 6000), step = 2 * W;
  const far = scan(
    F(book.subarray(4321, 4621)),
    F(book),
    upto(5700 / step).map((k) => [step * k, 5700 - step * k]),
  );
  assert.ok(Math.abs(far.left - 4321) <= step, `far, at ${far.left}`);
  // And what stands nowhere is found nowhere.
  const none = F(random(R, 48));
  const best = scan(none, whole, upto(452).map((k) => [k, 452 - k]));
  assert.ok(best.score < there / 2, `a stranger found at ${best.score}`);
});

test("4.3 place fades as distance is felt: by the ratio, not by the bytes", () => {
  // What a unit keeps of itself d bytes away is κ(d), the mean of cos(d/λ), and λ
  // is log-uniform.  So past the window it falls as a logarithm,
  //
  //     κ(d) = (ln(FAR/d) − γ) / ln(FAR/W),        γ = 0.5772…
  //
  // the same for every doubling: a byte is a lot between neighbours and nothing
  // across a page.
  const u = unit(random(rng(43), CONTEXT), 77);
  for (const d of [1, 5, 40, 300]) {
    near(
      cosine(u, turned(u, d, d)),
      kept(d),
      SURE * noise(D),
      `${d} bytes away`,
    );
  }
  const gamma = 0.5772156649;
  for (let d = 3 * W; d <= FAR / 2; d *= 2) {
    const law = (Math.log(FAR / d) - gamma) / Math.log(FAR / W);
    near(kept(d), law, noise(D), `the logarithm at ${d}`);
  }
  assert.ok(kept(1) > 0.99);
  // The kernel knows place the same way, and from both ends: with bytes put after
  // it, or before, a content is in place for one end and moved for the other.
  // This is all that a shift costs.
  const fresh = freshly(rng(430)), x = fresh(60), rest = fresh(FAR);
  const c = contentOf(x);
  for (const d of [0, 3, 30, 300, FAR - 1]) {
    const more = rest.subarray(0, d), share = (1 + kept(d)) / 2;
    const [after, before] = [cat(x, more), cat(more, x)].map(contentOf);
    near(inner(c, after) / 60, share, TABLE, `${d} after`);
    const whole = d === 0 ? 60 : 60 - CUT / 3;
    near(inner(c, before) / whole, share, TABLE, `${d} before`);
  }
  // FAR away the moved half keeps nothing, and the other keeps all.
  assert.equal(inner(c, contentOf(cat(x, rest))), 60 / 2);
});

test("4.4 one vector holds the sequence and the bag: the wavelength says which is read", () => {
  // Words put in the opposite order.  Planes that turn within a word's distance
  // see another content; planes that hardly turn over the whole see the same
  // words.  Each band says how much, by the law of 4.3.
  const R = rng(44), words = upto(16).map(() => random(R, 12));
  const F = (ws) => fold(cat(...ws), wide), H = 4 * D >> 2; // its planes
  const [a, b] = [F(words), F(words.toReversed())];
  const whole = (12 * 3 - CUT) / (12 * 3); // the grams that cross two words are gone
  const read = upto(4).map((q) => {
    const band = (h) => Math.floor(4 * h / H) === q;
    const planes = upto(H).filter(band);
    const law = mean(
      words.map((_, w) =>
        mean(planes.map((h) => Math.cos(12 * (15 - 2 * w) / lambda(4 * D, h))))
      ),
    );
    const got = cosine(only(a, band), only(b, band));
    near(got, whole * law, SURE * noise(D), `band ${q}`);
    return got;
  });
  assert.ok(Math.abs(read[0]) < 0.2, "the finest planes hold the order");
  assert.ok(read[3] > 0.6, "the longest ones hold what is there");
});

test("4.5 what is put in or taken out is located by the two ends", () => {
  // From the left end all is in place up to the change, from the right end all of
  // it from there on: each says its share, and the two make a whole.  A change
  // that keeps the length is in place for both.
  const R = rng(45),
    n = 600,
    x = random(R, n),
    F = (b) => fine(fold(b, wide), 4 * W);
  const slack = SURE * noise(D / 2);
  const ends = (b) =>
    [LEFT, RIGHT].map((end) =>
      dot(side(F(x), end), side(b, end)) / energy(side(F(x), end))
    );
  const lefts = [60, 300, 540].map((at) => {
    const more = F(cat(x.subarray(0, at), random(R, 64), x.subarray(at)));
    const [left, right] = ends(more);
    near(left, at / n, slack, `put in at ${at}, from the left`);
    near(right, 1 - at / n, slack, `put in at ${at}, from the right`);
    const less = F(cat(x.subarray(0, at), x.subarray(at + 50)));
    near(ends(less)[LEFT], at / n, slack, `taken out at ${at}`);
    return left;
  });
  assert.ok(lefts[0] < lefts[1] && lefts[1] < lefts[2]);
  const put = x.slice();
  put.set(random(R, 180), 60);
  for (const s of ends(F(put))) near(s, 0.7, slack, "a block replaced");
});

test("4.6 a content that repeats says so, and every how much", () => {
  // Moved by its own period a content meets itself again.  Read on the planes
  // that turn within the content: the others see no distance at all.  A period p
  // stands on the wavelength p/2π and its overtones, so one shorter than 2πW, 25
  // bytes, has no plane of its own.
  const R = rng(46);
  for (const period of [55, 90, 111, 160]) {
    const once = random(R, period), n = 10 * period;
    const g = fold(
      Uint8Array.from({ length: n }, (_, i) => once[i % period]),
      wide,
    );
    const turning = fine(g, n / (4 * Math.PI)), all = energy(turning);
    const met = upto(Math.ceil(1.5 * period)).map((d) =>
      dot(turned(turning, d, -d), turning) / all
    );
    // past what a short distance keeps by itself (4.3)
    const apart = met.findIndex((m) => m < 0.2);
    let at = apart;
    for (let d = apart; d < met.length; d++) if (met[d] > met[at]) at = d;
    assert.ok(
      Math.abs(at - period) <= 1,
      `repeats every ${period}, read ${at}`,
    );
  }
});

test("4.7 geometry is a reading order: a region of a grid is a stretch, found like any other", () => {
  // Hilbert's curve fills one quadrant before it enters the next, so a quadrant of
  // an image is a stretch of its bytes, and all the laws of stretches are laws of
  // regions, in any number of dimensions.
  const R = rng(47), edge = 16;
  const image = {
    width: edge,
    height: edge,
    channels: 1,
    data: Uint8Array.from({ length: edge * edge }, (_, i) => i),
  };
  const order = hilbertBytes(image), quarter = order.length / 4;
  for (let q = 0; q < 4; q++) {
    const cells = order.subarray(q * quarter, (q + 1) * quarter);
    const where = new Set(
      Array.from(cells, (c) => `${c % edge >> 3},${c >> 4 >> 3}`),
    );
    assert.equal(where.size, 1, `stretch ${q} leaves its quadrant`);
  }
  for (let i = 1; i < order.length; i++) {
    const [a, b] = [order[i - 1], order[i]];
    const steps = Math.abs(a % edge - b % edge) + Math.abs((a >> 4) - (b >> 4));
    assert.equal(steps, 1, "neighbours on the curve are neighbours");
  }
  // A volume the same, by its octants.
  const cube = hilbertBytes({
    ...image,
    dims: [4, 4, 4],
    data: Uint8Array.from({ length: 64 }, (_, i) => i),
  });
  const at = (c) => [c >> 4, c >> 2 & 3, c & 3];
  for (let i = 0; i < 64; i++) {
    const [here, first, before] = [cube[i], cube[i - i % 8], cube[i - 1] ?? 0]
      .map(at);
    assert.deepEqual(here.map((x) => x >> 1), first.map((x) => x >> 1));
    const steps = here.reduce((sum, x, k) => sum + Math.abs(x - before[k]), 0);
    if (i > 0) assert.equal(steps, 1);
  }
  const picture = { ...image, data: random(R, edge * edge) };
  const read = hilbertBytes(picture), n = read.length;
  const patch = fold(read.subarray(2 * quarter, 3 * quarter), wide);
  const found = scan(
    patch,
    fold(read, wide),
    upto(4).map((q) => [q * quarter, n - (q + 1) * quarter]),
  );
  assert.equal(found.left, 2 * quarter);
});

test("4.8 fragments that overlap are joined where they overlap", () => {
  // Neither holds the other and nothing marks the seam.  The product of the two,
  // moved, is largest where the end of one is the start of the other, and its size
  // there is how much they share.
  const R = rng(48), all = random(R, 260), cut = [100, 170];
  const [one, two] = [all.subarray(0, cut[1]), all.subarray(cut[0])];
  const [g, h] = [one, two].map((b) => fold(b, wide));
  let best = { shared: -Infinity };
  for (let k = 0; k < one.length; k++) {
    // `two` starting at byte k of `one`: it ends past it, on the other side
    const shared = dot(turned(h, k, one.length - k - two.length), g);
    if (shared > best.shared) best = { shared, k };
  }
  assert.ok(Math.abs(best.k - cut[0]) <= W, `joined at ${best.k}`);
  const slack = SURE * Math.sqrt(one.length * two.length) * noise(4 * D);
  near(best.shared, cut[1] - cut[0] - CUT / 3, slack, "what they share");
});

test("4.9 a form with a gap of any length is one vector, and one product", () => {
  // The head is read from the left end, the tail from the right one, so what stands
  // between them moves neither: "head … tail" is asked at once of contents of every
  // length.  Asked as one content, head next to tail, the gap costs it by 4.3.
  const R = rng(49), [head, tail] = [random(R, 40), random(R, 40)];
  const F = (b) => fold(b, wide);
  const form = plus(side(F(head), LEFT), side(F(tail), RIGHT));
  const next = F(cat(head, tail));
  for (const gap of [0, 7, 60, 400]) {
    const n = 80 + gap, slack = SURE * Math.sqrt(n / 40) * noise(4 * D);
    const between = random(R, gap);
    const whole = F(cat(head, between, tail));
    // all but the grams the tail's own start cut short, in its half
    near(held(form, whole), 1 - CUT / (6 * 40), slack, `a gap of ${gap}`);
    const other = F(cat(random(R, 40), between, tail));
    near(held(form, other), 1 / 2 - CUT / (6 * 40), slack, "another head");
    // Each end holds one part in place and the other a gap away, and the grams
    // that cross the joint are nowhere.
    const law = (1 + kept(gap)) / 2 * (gap === 0 ? 1 : 1 - CUT / (3 * 80));
    near(held(next, whole), law, slack, `one content, a gap of ${gap}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 5 — THE KIND OF A CHANGE IS IN ITS SPECTRUM
// ═══════════════════════════════════════════════════════════════════════════

test("5.1 damage all over and one block replaced are told apart by the three scales", () => {
  // Of a gram of m bytes scattered damage leaves (1 − e)^m, so each scale keeps
  // the square of the one before.  One block takes the same share of every scale.
  // Three numbers of two vectors say which it was, and how much.
  const R = rng(51), n = 1500, x = random(R, n), g = fold(x, wide);
  const slack = SURE * noise(4 * D / 3);
  const left = (y) =>
    SCALES.map((_, s) => cosine(scale(g, s), scale(fold(y, wide), s)));
  for (const e of [0.05, 0.1, 0.2]) {
    const y = x.map((b) => R() < e ? (b + 1 + Math.floor(R() * 255)) % 256 : b);
    const [two, four, eight] = left(y);
    near(two, (1 - e) ** 2, slack, `scattered ${e}, two bytes`);
    near(four, two ** 2, slack, `scattered ${e}, four`);
    near(eight, four ** 2, slack, `scattered ${e}, eight`);
    near(1 - Math.sqrt(two), e, slack / 2, "the rate read back");
  }
  for (const share of [0.1, 0.3, 0.5]) {
    const y = x.slice();
    y.set(random(R, share * n), 200);
    for (const k of left(y)) near(k, 1 - share, slack, `a block of ${share}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 6 — MAGNITUDE: how much a content says
// ═══════════════════════════════════════════════════════════════════════════

/** What two contents say of each other when bytes are as alike as their atoms (1.4)
 *  and not the same one or another: the inner product the vector estimates. */
function graded(x, y, a) {
  const alike = (b, c) => b === c ? 1 : dot(a.vecs[b], a.vecs[c]);
  const [N, M] = [x, y].map((c) =>
    Array.from(c, (_, i) => SCALES.map((_, s) => occurrence(c, i, s)))
  );
  let sum = 0;
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < y.length; j++) {
      let back = 0; // how far the two contexts are one
      while (
        back < CONTEXT && i - back > 0 && j - back > 0 &&
        x[i - back - 1] === y[j - back - 1]
      ) back++;
      const starts = i === back && j === back;
      let said = 0;
      SCALES.forEach((m, s) => {
        if (back >= m - 1 || starts) said += 1 / (N[i][s] * M[j][s]);
      });
      if (said === 0) continue;
      const [left, right] = [i - j, x.length - i - (y.length - j)];
      sum += said * alike(x[i], y[j]) *
        (place(Math.abs(left)) + place(Math.abs(right))) / (2 * SCALES.length);
    }
  }
  return sum;
}
const places = [];
const place = (d) => places[d] ??= kept(d);

test("6.1 magnitude: an interior gist stays raw, at what its bytes say that is new, and only the root is normalized", () => {
  // Same length, any recurrence: the norm is the kernel's own mass, never the
  // span's length, so nothing that reads one may stand in for the other.  (With
  // bytes as alike as their atoms: neighbours in one context say some of the same.)
  const R = rng(6);
  let worst = 0, apart = 0;
  const streams = ["uniform", "lowent", "records", "ramp"]
    .map((k) => gen(k, R, 400));
  for (const stream of [...streams, new Uint8Array(4000).fill(65)]) {
    const root = tree(stream);
    assert.ok(
      Math.abs(mag(root.v) - 1) < 1e-5,
      "the root, and only the root, is normalized",
    );
    const bytesOf = (n) => n.kids ? cat(...n.kids.map(bytesOf)) : n.leaf;
    const walk = (n) => {
      if (!n.kids) return;
      const own = mag(n.v), bytes = bytesOf(n);
      worst = Math.max(
        worst,
        Math.abs(own / Math.sqrt(massOf(bytes)) - 1),
      );
      apart = Math.max(apart, Math.abs(own / Math.sqrt(bytes.length) - 1));
      n.kids.forEach(walk);
    };
    // one byte has no neighbour in it: the kernel's mass, and no n² to pay
    const massOf = (b) =>
      stream.every((x) => x === stream[0])
        ? contentOf(b).mass
        : graded(b, b, alphabet);
    root.kids.forEach(walk);
  }
  assert.ok(
    worst < SURE * noise(D),
    `|v| drifts by ${worst.toFixed(4)} off the mass`,
  );
  assert.ok(apart > 0.7, "length is not what the norm reads");
});

test("6.2 what repeats nothing weighs its bytes, and such contents add up", () => {
  const fresh = freshly(rng(62)), [x, y] = [fresh(700), fresh(500)];
  const mass = (b) => contentOf(b).mass;
  near(mass(x), 700, 1e-6, "mass");
  near(mass(cat(x, y)), mass(x) + mass(y), 1e-6, "mass of two");
  near(
    energy(fold(x, wide)) / 700,
    1,
    SURE * noise(4 * D),
    "read from the vector",
  );
});

test("6.3 a repeat weighs what it adds: within reach less than a first time, far away as much", () => {
  // The k-th occurrence is written at 1/k.  A copy within REACH stands at half a
  // unit and in phase with the first, by what its distance keeps; one past FAR is
  // another content.  Per unit repeated: 1/4 + kept(d) more than the one there is,
  // then 1 + 2·kept(d), then 1.
  const F = (b) => contentOf(b);
  const units = 60,
    adds = (d) => {
      const fresh = freshly(rng(63)),
        word = fresh(units),
        rest = fresh(d - units);
      // what the second copy brings, over the filler and its own seam
      const all = F(cat(word, rest, word)).mass - F(cat(word, rest)).mass;
      return (all - CUT / 3) / (units - CUT / 3);
    };
  for (const d of [80, 170]) {
    near(adds(d), 1 / 4 + kept(d), TABLE, `${d} bytes on`);
  }
  for (const d of [200, 600]) {
    near(adds(d), 1 + 2 * kept(d), TABLE, `${d} bytes on`);
  }
  assert.equal(adds(FAR + units), 1);
  // So a run says little however long, and always more than a shorter one.
  const run = (n) => F(new Uint8Array(n).fill(7)).mass;
  for (let n = 8; n < 8192; n *= 2) assert.ok(run(2 * n) > run(n));
  assert.ok(run(8192) < 8192 / 100, `a run of 8192 weighs ${run(8192)}`);
});

test("6.4 repetition is not erased: a repeated unit differs from the unit", () => {
  // normalize(n·v) = v̂ for every n, so a plain superposition cannot see repeats
  // and would intern "ab" as the same node as "abab".  Runs this short are few
  // units, so how far below the bar they stand is of the alphabet in use.
  const bar = 1 - estimatorNoise(D);
  const pairs = [["ab", "abab"], ["aaaa", "aaaaaaaa"], ["aaaa", "aaaaaa"], [
    "xyz",
    "xyzxyz",
  ]];
  for (const [a, b] of pairs) {
    const c = cosine(gist(a), gist(b));
    assert.ok(
      c < bar,
      `"${a}" vs "${b}": cos ${c.toFixed(5)} ≥ 1 − 1/√D = ${
        bar.toFixed(4)
      } — interned as ONE node`,
    );
  }
  const u = Uint8Array.of(7, 200, 19, 4);
  const c = cosine(gist(u), gist(cat(u, u)));
  assert.ok(c < bar, `binary unit vs its repetition: cos ${c.toFixed(5)}`);
});

test("6.5 the energy is a spectrum: which grain of a content repeats, and how far apart", () => {
  // At a plane of wavelength λ and grain m a content weighs, of each of its grams,
  // |Σ e^(i·at/λ) / N|² over the places it stands at.  So a stream of sixteen
  // symbols has used its pairs up at once and its runs of four hardly ever, and
  // one that says nothing twice is as new at every grain.  Read from one vector,
  // with nothing counted.
  const R = rng(65), n = 1200;
  /** What the content weighs at each plane of scale s, all new being 1. */
  const law = (x, s) => {
    const m = SCALES[s], grams = new Map();
    for (let i = 0; i < n; i++) {
      const gram = `${x.subarray(Math.max(0, i + 1 - m), i + 1)}`;
      const places = grams.get(gram) ?? [];
      grams.set(gram, places);
      places.push([i, occurrence(x, i, s)]);
    }
    return upto(D).filter((h) => h % 3 === s).map((h) => {
      let sum = 0;
      for (const places of grams.values()) {
        let [re, im] = [0, 0];
        for (const [i, N] of places) {
          re += Math.cos(i / lambda(4 * D, h)) / N;
          im += Math.sin(i / lambda(4 * D, h)) / N;
        }
        sum += re * re + im * im;
      }
      return sum / n;
    });
  };
  const profile = (x) => {
    const g = fold(x, wide);
    return SCALES.map((_, s) => {
      const planes = law(x, s), all = mean(planes);
      // four coordinates to a plane, each an estimate of its own
      const slack = SURE * Math.sqrt(mean(planes.map((e) => e * e)) / 2) *
        noise(planes.length);
      const got = energy(scale(g, s)) / (n * planes.length / D);
      near(got, all, slack, `grain ${SCALES[s]}`);
      return got;
    });
  };
  profile(freshly(R)(n));
  const [two, four] = profile(strangers(R, n));
  assert.ok(two < four, `${two}, ${four}`);
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 7 — SUPERPOSITION: many contents in one vector, and back out of it
// ═══════════════════════════════════════════════════════════════════════════

test("7.1 a sum of contents answers for each of them, within the capacity √D", () => {
  // The product with a sum is the sum of the products, so one vector is a set that
  // is asked in one product, and forgotten by subtracting.  What the others add is
  // √(M/D) of a member: a sixth with √D of them, here, and far past it no member
  // stands clear of what was never put in.
  const R = rng(71),
    items = upto(4 * profileCapacity(D)).map(() => random(R, 40));
  const vs = items.map((x) => normalize(fold(x)));
  const others = upto(64).map(() => normalize(fold(random(R, 40))));
  const ask = (M) => {
    const all = plus(...vs.slice(0, M));
    return {
      all,
      least: Math.min(...vs.slice(0, M).map((v) => dot(v, all))),
      most: Math.max(...others.map((v) => dot(v, all))),
      noise: Math.sqrt(mean(others.map((v) => dot(v, all) ** 2))),
    };
  };
  const full = ask(profileCapacity(D) / 2);
  assert.ok(
    full.least > full.most,
    `member ${full.least}, stranger ${full.most}`,
  );
  near(full.noise, Math.sqrt(profileCapacity(D) / 2 / D), 1 / 16, "the others");
  const over = ask(4 * profileCapacity(D));
  assert.ok(over.least < over.most, "a vector has a capacity");
  const [gone] = vs;
  assert.ok(Math.abs(dot(gone, minus(full.all, gone))) < full.least);
});

test("7.2 what the instances of a form share stands out of their sum, and what fills it fades", () => {
  // Two instances alike by s; the sum of M is alike to one never seen by
  // s / √(s + (1 − s)/M), up to √s: the form itself, with no slot marked, no
  // alignment and no rule about what a slot is.
  const R = rng(72), [head, tail] = [random(R, 40), random(R, 40)];
  const instance = () => normalize(fold(cat(head, random(R, 40), tail), wide));
  const [M, seen, fresh] = [16, upto(16).map(instance), upto(8).map(instance)];
  const s = mean(fresh.flatMap((f) => seen.map((v) => cosine(f, v))));
  near(s, 2 / 3 - CUT / (3 * 120), SURE * noise(4 * D), "two instances");
  const sum = plus(...seen);
  const form = mean(fresh.map((f) => cosine(f, sum)));
  near(form, s / Math.sqrt(s + (1 - s) / M), SURE * noise(4 * D), "the form");
  // And the form, taken from an instance, leaves its filler clear, at its place.
  const filler = random(R, 40);
  const mine = normalize(fold(cat(head, filler, tail), wide));
  const left = minus(mine, times(sum, 1 / M));
  const at = turned(fold(filler, wide), 40, 40);
  const [before, after] = [mine, left].map((v) => cosine(at, v));
  assert.ok(after > before + SURE * noise(4 * D), `${before}, then ${after}`);
});

/** Reads a content of `n` bytes back out of its vector: at each place the byte
 *  that explains most of what is left, whose unit is then taken away. */
function readBack(g, n, a) {
  let rest = Float64Array.from(g), said = new Uint8Array(0), before = null;
  for (let i = 0; i < n; i++) {
    let best = { gain: -Infinity };
    for (let b = 0; b < 256; b++) {
      const next = cat(said, Uint8Array.of(b)), all = fold(next, a);
      const u = before === null ? all : minus(all, turned(before, 0, 1));
      const at = turned(u, 0, n - 1 - i);
      const gain = 2 * dot(rest, at) - energy(at);
      if (gain > best.gain) best = { gain, next, at, all };
    }
    rest = minus(rest, best.at);
    [said, before] = [best.next, best.all];
  }
  return { said, left: mag(rest) / mag(g) };
}

test("7.3 a content is read back out of its vector, and what is left over says whether it was", () => {
  // The vector is no hash: up to its capacity it can be opened.  And the reading
  // checks itself, with no reference: right, nothing is left; wrong anywhere, much.
  const R = rng(73), small = new Alphabet(7, 64);
  const open = (x, a) => {
    const { said, left } = readBack(fold(x, a), x.length, a);
    const right = said.every((b, i) => b === x[i]);
    assert.ok(right ? left < ROUNDING : left > 0.2, `${right}, left ${left}`);
    return right;
  };
  assert.ok(open(random(R, 14), alphabet), "14 free bytes");
  assert.ok(open(E("Sage the owl."), alphabet), "text");
  assert.ok(!open(random(R, 20), small), "20 free bytes in 64 dimensions");
  // Siblings that keep coming back are the hard case of this greedy reader: right
  // or wrong, what is left says which.
  open(gen("lowent", R, 14), alphabet);
});

test("7.4 it is read in whatever pieces one knows, and further with larger ones", () => {
  // Capacity counts what must be told apart, not bytes: 48 bytes that are four of
  // 64 known words are read where 48 free ones are not.  The best place first, on
  // the planes that tell a word's place from the next one's (4.4).
  const R = rng(74), size = 12, count = 4, n = size * count;
  const words = upto(64).map(() => random(R, size)),
    gs = words.map((w) => fold(w, wide));
  const fines = gs.map((g) => fine(g, 4 * W));
  for (let t = 0; t < 4; t++) {
    const said = upto(count).map(() => Math.floor(R() * 64));
    const write = (ws) => fold(cat(...ws.map((w) => words[w])), wide);
    const got = new Array(count).fill(-1);
    let rest = write(said);
    while (got.includes(-1)) {
      let best = { score: -Infinity };
      got.forEach((g, k) => {
        if (g >= 0) return;
        const home = turned(rest, -size * k, -(n - size * (k + 1)));
        fines.forEach((v, w) => {
          const score = dot(v, home);
          if (score > best.score) best = { score, k, w };
        });
      });
      got[best.k] = best.w;
      rest = minus(
        rest,
        turned(gs[best.w], size * best.k, n - size * (best.k + 1)),
      );
    }
    assert.deepEqual(got, said);
    exact(write(got), write(said), "the words, folded again");
  }
});

test("7.5 what all contents share adds up like a content, and is taken out like one", () => {
  // Contents of few symbols share grams by chance.  It is little in each, but a sum
  // of M of them holds it M times and their own noise only √M: a set of texts soon
  // answers for any text.  The mean of some others is that common part, and without
  // it the set answers for its members again (it is 7.2, turned around).
  const R = rng(75), text = () => normalize(fold(random(R, 40, 8), wide));
  const [set, others, some] = [16, 64, 64].map((n) => upto(n).map(text));
  const common = times(plus(...some), 1 / some.length), all = plus(...set);
  const share = mean(others.map((v) => dot(v, all))) / set.length;
  assert.ok(share > SURE * noise(4 * D), `they share ${share}`);
  const clear = minus(all, times(common, set.length));
  const ask = (v) => dot(minus(v, common), clear);
  const [ours, theirs] = [set, others].map((vs) => vs.map(ask));
  assert.ok(
    Math.min(...ours) > Math.max(...theirs),
    `${Math.min(...ours)}, ${Math.max(...theirs)}`,
  );
  assert.ok(Math.abs(mean(theirs)) < share * set.length / 4);
});

test("7.6 one is told among M by √(2 ln M / D): the store may grow, the bar hardly does", () => {
  // The nearest of M unrelated contents is chance, and chance has a law: so many
  // times more contents cost a constant.  What is nearer than that is no accident,
  // and a form damaged well past the tolerance (8.5) still is.
  const R = rng(76), n = 80, asked = random(R, n), g = fold(asked);
  const strangers = upto(2000).map(() =>
    Math.abs(cosine(g, fold(random(R, n))))
  );
  for (const M of [20, 200, 2000]) {
    const best = Math.max(...strangers.slice(0, M));
    const law = Math.sqrt(2 * Math.log(M)) * noise(D);
    assert.ok(
      best < 1.5 * law,
      `the best of ${M} is ${best}, by chance ${law}`,
    );
  }
  const damaged = asked.map((b, i) => i % 5 === 2 ? b ^ 0x55 : b);
  assert.ok(cosine(g, fold(damaged)) > 1.5 * Math.max(...strangers));
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 8 — THE ESTIMATE AND THE EXACT: the vector proposes, the kernel decides
// ═══════════════════════════════════════════════════════════════════════════

/** Pairs of contents from alike to unrelated, with what the kernel says of them. */
function damagedMore(R, count, n) {
  return upto(count).map((i) => {
    const x = strangers(R, n), y = x.slice();
    for (let k = 0; k < 2 * i; k++) y[Math.floor(R() * n)] = strangers(R, 1)[0];
    return { x, y, says: likeness(contentOf(x), contentOf(y)) };
  });
}

test("8.1 the vector says what the kernel says, to 1/√D; and independent vectors add their precision", () => {
  const pairs = damagedMore(rng(81), 40, 80);
  const errors = (a) =>
    pairs.map(({ x, y, says }) => cosine(fold(x, a), fold(y, a)) - says);
  for (const d of [256, 1024, 4096]) {
    const wrong = upto(4).flatMap((s) => errors(new Alphabet(100 + s, d)));
    near(rms(wrong) / noise(d), 1, 1 / 3, `noise units at ${d} dimensions`);
    // an estimate: it errs to either side, and leans by less than it errs
    assert.ok(
      Math.abs(mean(wrong)) < noise(d),
      `it leans ${mean(wrong)}`,
    );
  }
  // Any slice of the vector is a vector of its own, at the noise of its size.
  const R = rng(810), vs = upto(40).map(() => fold(freshly(R)(60)));
  const slices = {
    "one end": (_h, end) => end === LEFT,
    "one scale": (_h, _e, s) => s === 1,
    "one band": (h) => h < D / 16,
    "one scale of one end": (_h, end, s) => end === RIGHT && s === 2,
  };
  for (const [name, keep] of Object.entries(slices)) {
    const parts = vs.map((v) => only(v, keep));
    const size = upto(D).filter((i) =>
      keep(i >> 2, i & 2 ? RIGHT : LEFT, (i >> 2) % 3)
    ).length;
    const chance = parts.flatMap((v, i) =>
      parts.slice(0, i).map((w) => cosine(v, w))
    );
    near(rms(chance) / noise(size), 1, 1 / 3, `noise units of ${name}`);
  }
  // Precision is bought by room, in one vector or in several: sixteen draws of
  // the alphabet are sixteen readings of the same two contents, and would err a
  // quarter as much but for what the small dimension leans.
  const draws = upto(16).map((s) => errors(new Alphabet(200 + s, 256)));
  const together = pairs.map((_, i) => mean(draws.map((e) => e[i])));
  assert.ok(rms(together) < 0.6 * rms(draws.flat()), `${rms(together)}`);
});

test("8.2 the kernel is an inner product: symmetric, bounded, and positive on contents up to FAR", () => {
  // So everything that holds in a space of vectors holds for contents, exactly:
  // projections, residues, means, a triangle inequality.  (Longer ones: 11.5.)
  const R = rng(82);
  const contents = KINDS.flatMap((k) => [30, 90].map((n) => stream(k, n, n)))
    .concat(upto(6).map(() => random(R, 40, 2))).map(contentOf);
  const G = contents.map((x) => contents.map((y) => inner(x, y)));
  contents.forEach((x, i) => {
    near(G[i][i], x.mass, 1e-6, "mass is the product with itself");
    contents.forEach((y, j) => {
      near(G[i][j], G[j][i], 1e-9, "symmetry");
      assert.ok(G[i][j] ** 2 <= x.mass * y.mass * (1 + 1e-9), "Cauchy-Schwarz");
    });
  });
  // Cholesky: no combination of contents has a negative square.
  const L = G.map((row) => row.map(() => 0));
  for (let i = 0; i < G.length; i++) {
    for (let j = 0; j <= i; j++) {
      const s = upto(j).reduce((s, k) => s - L[i][k] * L[j][k], G[i][j]);
      if (i === j) assert.ok(s > -1e-6, `a negative square, ${s}`);
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
    }
  }
});

test("8.3 bytes are names: written in any other code, contents say the same of each other", () => {
  // The kernel reads which bytes are equal and never what they are worth: no
  // letter, digit, space or zero is special to it.  A rule that names one breaks
  // this law.
  const code = shuffled(rng(83), upto(256));
  const written = (b) => b.map((x) => code[x]);
  const other = (b, c) =>
    likeness(...[b, c].map((x) => contentOf(E("..").fill(x, 1))));
  for (let b = 0; b < 256; b++) {
    for (const c of [b ^ 1, b ^ 0x20, b ^ 0x7f, 255 - b]) {
      assert.equal(other(b, c), other(0, 1), `${b} and ${c}`);
    }
  }
  for (const kind of CORPORA) {
    const { base: [x, y], pre } = corpus(kind);
    for (const [a, b] of [[x, y], [x, cat(pre(), x)]]) {
      near(
        likeness(contentOf(written(a)), contentOf(written(b))),
        likeness(contentOf(a), contentOf(b)),
        1e-9,
        kind,
      );
      const moved = placed(contentOf(written(a)), contentOf(written(b)));
      near(moved, placed(contentOf(a), contentOf(b)), 1e-9, `${kind}, placed`);
    }
  }
});

test("8.4 separation: unrelated streams stay inside the noise the derived bars assume", () => {
  // The bars are functions of D assuming a noise of σ = 1/√D about the likeness
  // two streams really have.  Streams of one format do share grams (`records`
  // repeats its fields), and symbols that are neighbours of the alphabet are alike
  // by design, so that likeness is the kernel's with bytes as alike as their atoms.
  // On every kind of bytes there is nothing else in it.  (A stream that is mostly
  // one symbol is few units, and all its pairs share their noise: how far inside
  // the mean of those stands is of the alphabet in use.)
  for (const kind of CORPORA) {
    const { base } = corpus(kind);
    const vs = base.map(gist);
    const own = base.map((b) => graded(b, b, alphabet));
    const wrong = [];
    for (let i = 0; i < vs.length; i++) {
      for (let j = i + 1; j < vs.length; j++) {
        const says = graded(base[i], base[j], alphabet) /
          Math.sqrt(own[i] * own[j]);
        wrong.push(cosine(vs[i], vs[j]) - says);
      }
    }
    const error = mean(wrong.map(Math.abs));
    assert.ok(
      error < 2 * estimatorNoise(D),
      `${kind}: mean error ${error.toFixed(4)} ≥ 2σ ${
        (2 * estimatorNoise(D)).toFixed(4)
      }`,
    );
  }
  // Without the likeness of neighbours it is the kernel itself.
  const [x, y] = corpus("records").base, far = new Alphabet(7, D);
  far.vecs.forEach((v, b) => v.fill(0)[b] = 1);
  near(graded(x, y, far), inner(contentOf(x), contentOf(y)), 1e-3, "kernel");
});

test("8.5 the derived bars stay derived — no tuned constants creep in", () => {
  const left = (of) => mean(SCALES.map(of));
  assert.equal(reachThreshold(), left((m) => (1 - 1 / (2 * W)) ** m));
  assert.equal(estimatorNoise(D), 1 / Math.sqrt(D));
  assert.equal(significanceBar(D), 3 / Math.sqrt(D));
  // The scales are half the window, the window and two; the reach is the mean
  // wavelength, a repeat's as far as its place is felt; one node holds the
  // longest gram.
  assert.deepEqual(SCALES, [W / 2, W, 2 * W]);
  assert.equal(FAR, W ** 5);
  assert.equal(REACH, (FAR - W) / Math.log(FAR / W));
  assert.equal(FOLD_ARITY, Math.max(...SCALES));
});

test("8.6 order-bearing: permuting children changes the gist, for bytes as well as prose", () => {
  // A plain superposition is commutative and makes a stream equal its own
  // reversal.  Checked at three grains: segments, clauses, and whole halves.
  const segSwap = cosine(
    gist(Uint8Array.of(0, 64, 0, 0, 0, 0, 0, 0)),
    gist(Uint8Array.of(0, 0, 0, 0, 0, 64, 0, 0)),
  );
  const clause = cosine(
    gist("Steel is hard. Ice is cold."),
    gist("Ice is cold. Steel is hard."),
  );
  const R = rng(7);
  const x = gen("uniform", R, 24), y = gen("uniform", R, 24);
  const halves = cosine(gist(cat(x, y)), gist(cat(y, x)));
  for (
    const [name, c] of [["segment", segSwap], ["clause", clause], [
      "halves",
      halves,
    ]]
  ) {
    assert.ok(
      c < 0.99,
      `${name} permutation left the gist unchanged (cos ${c.toFixed(4)})`,
    );
  }
});

test("8.7 every change is seen, and costs what it touches", () => {
  // One symbol of n, in a content that repeats nothing, takes its own three grams
  // and the 1 + 3 + 7 that stand on it after it, of the 3n there are.  The last
  // one has nothing after it, and to drop it or to add one is the least a change
  // can be: half a unit, and a step of place seen from the right.
  const fresh = freshly(rng(87)), n = 90, x = fresh(n);
  const b = STARTS - 1; // a byte that stands nowhere else
  const c = contentOf(x);
  const put = (i) => {
    const y = x.slice();
    y[i] = b;
    return y;
  };
  const cost = (y) => 1 - likeness(c, contentOf(y));
  near(cost(put(40)), (3 + CUT) / (3 * n), 1e-9, "one symbol inside");
  near(cost(put(0)), (3 + CUT) / (3 * n), 1e-9, "the first");
  near(cost(put(n - 1)), 1 / n, 1e-9, "the last");
  const step = Math.sqrt((n - 1) / n) * (1 + kept(1)) / 2;
  near(cost(x.subarray(0, n - 1)), 1 - step, TABLE, "the last, dropped");
  for (let i = 0; i < n; i++) {
    const swap = x.slice();
    [swap[i], swap[(i + 1) % n]] = [swap[(i + 1) % n], swap[i]];
    const less = cat(x.subarray(0, i), x.subarray(i + 1));
    const more = cat(x.subarray(0, i), Uint8Array.of(b), x.subarray(i));
    for (const y of [put(i), swap, less, more]) {
      if (`${y}` === `${x}`) continue; // two equal symbols swapped
      assert.ok(cost(y) > 1 / (2 * n), `at ${i} a change costs ${cost(y)}`);
    }
  }
  // Two places hold two keys, and so do two lengths of one byte.  A run hardly
  // changes as it grows (11.6), so these stand near the bar, and which side of it
  // the vector puts them on is of the alphabet in use.
  const a = Uint8Array.of(1, 1, 1, 3, 1), moved = Uint8Array.of(1, 1, 3, 1, 1);
  assert.ok(
    cosine(gist(a), gist(moved)) < 1 - estimatorNoise(D),
    "a positional swap is not geometric identity",
  );
  for (const [m, n] of [[4, 8], [3, 6], [5, 7]]) {
    const same = cosine(
      gist(new Uint8Array(m).fill(97)),
      gist(new Uint8Array(n).fill(97)),
    );
    assert.ok(
      same < 1 - estimatorNoise(D),
      `${m} vs ${n} equal bytes collapsed (cos ${same.toFixed(5)})`,
    );
  }
});

test("8.8 what one content holds of another is directed, wherever it stands", () => {
  // `placed` is the product at the best place, `shares` its share of either, and
  // `mutual` the two shares together.
  const fresh = freshly(rng(88)), whole = fresh(300);
  const [c, part] = [whole, whole.subarray(110, 170)].map(contentOf);
  const [ofPart, ofWhole] = shares(part, c);
  assert.equal(placed(part, c), part.own);
  assert.equal(ofPart, 1);
  near(ofWhole, (3 * 60 - CUT) / (3 * 300 - CUT), 1e-9, "of the whole");
  assert.deepEqual(shares(c, part), [ofWhole, ofPart]);
  assert.equal(mutual(part, c), ofPart * ofWhole);
  assert.equal(mutual(c, c), 1);
  assert.deepEqual(shares(part, contentOf(fresh(60))), [0, 0]);
  // Where it stands changes nothing of it, which a likeness in place cannot say.
  const elsewhere = contentOf(
    cat(fresh(200), whole.subarray(110, 170), fresh(9)),
  );
  assert.equal(placed(part, elsewhere), part.own);
  assert.ok(likeness(part, elsewhere) < 0.3);
  // In place, over whole grams, the two shares together are the cosine squared.
  const y = whole.slice();
  [40, 90, 91, 200].forEach((at, k) => y[at] = STARTS - 1 - k); // all new
  const damaged = contentOf(y);
  near(
    mutual(c, damaged),
    placed(c, damaged) ** 2 / (c.own * damaged.own),
    1e-9,
    "mutual",
  );
  // The one arrow in it is novelty, the first time whole and the next ones less.
  // What repeats nothing says the same read backwards.
  const back = [whole, y].map((b) => contentOf(reversed(b)));
  near(placed(...back), placed(c, damaged), 1e-9, "read backwards");
  // A word whose first half came before it is said, there, half as new; read
  // backwards the word comes first, and it is what follows that is.
  const word = fresh(60), before = 110, q = 3 * 30 - CUT;
  const half = cat(word.subarray(0, 30), fresh(before - 30), word);
  const [on, against] = [(b) => b, reversed].map((way) =>
    placed(contentOf(way(word)), contentOf(way(half)))
  );
  const all = 3 * 60 - CUT, apart = kept(before);
  near(on, all - q / 2 + q * apart, 1e-3, "one way");
  near(against, all + q * apart / 2, 1e-3, "the other");
});

test("8.9 what stretches of a content say is a measure: it adds, and nothing is said twice", () => {
  const R = rng(89), n = 240;
  for (const kind of KINDS) {
    const c = contentOf(stream(kind, n, 89)), says = saysOf(c);
    const all = says([[0, n]]);
    for (let t = 0; t < 60; t++) {
      const [a, m, b] = upto(3).map(() => Math.floor(R() * (n + 1)))
        .sort((x, y) => x - y);
      // Two stretches that meet say less than their union, by the grams on the
      // joint: never more than CUT, whatever the lengths.
      const seam = says([[a, b]]) - says([[a, m]]) - says([[m, b]]);
      assert.ok(
        seam > -1e-9 && seam < CUT + 1e-9,
        `${kind}: a joint of ${seam}`,
      );
      // Read together they are their sum.
      near(
        says([[a, m], [m, b]]),
        says([[a, m]]) + says([[m, b]]),
        1e-9,
        `${kind}, a sum`,
      );
    }
    // The same measure by the reader that takes what is written, and by the one
    // that takes what is owed.
    near(contrast(c, [[0, n]])[0], all, 1e-9, `${kind}, contrast`);
    near(standing(c, [[0, n]], []).owed, all, 1e-9, `${kind}, standing`);
    // Windows that overlap by a context say, in any order, the whole once.
    const windows = upto(Math.ceil(n / 9)).map((
      k,
    ) => [9 * k, Math.min(n, 9 * k + 9 + CONTEXT)]);
    for (
      const order of [
        windows,
        windows.toReversed(),
        shuffled(R, windows),
      ]
    ) {
      const once = saidOnce(says);
      near(order.reduce((s, w) => s + once(w), 0), all, 1e-6, `${kind}, once`);
    }
    // What is written and what is owed: nothing is owed twice, nothing held that
    // is not there.
    const parts = [[30, 120]];
    const { owed } = standing(c, parts, []);
    const none = standing(c, parts, []), whole = standing(c, parts, [[0, n]]);
    const some = standing(c, parts, [[0, 80]]);
    assert.equal(none.held, 0);
    near(whole.held, owed, 1e-9, `${kind}, all of it written`);
    assert.ok(some.held > 0 && some.held < owed, `${kind}, part of it`);
  }
});

test("8.10 what is not written adds what is new in it, and damage owes a gram by its length", () => {
  const fresh = freshly(rng(810)), n = 200, x = fresh(n), c = contentOf(x);
  const grams = (len) => 3 * len - CUT; // whole ones, of that many bytes
  // Of what is written and of the rest, each says its own grams; the CUT on the
  // seam are of neither.
  const [says, adds] = contrast(c, [[0, 80]]);
  near(says, grams(80), 1e-9, "written");
  near(adds, grams(120), 1e-9, "the rest");
  // What the rest repeats of it is worth half, as in any content (6.3).
  const word = fresh(60), twice = contentOf(cat(word, word));
  const [once, again] = contrast(twice, [[0, 60]]);
  near(once, grams(60), 1e-9, "a word");
  near(again, grams(60) / 2, 1e-9, "the word again");
  assert.deepEqual(contrast(twice, []), [0, saysOf(twice)([[0, 120]])]);
  // Whichever of the two is written, and only within REACH of each other.
  for (const between of [90, 130]) {
    const m = 60 + between, n = m + 60;
    const c = contentOf(cat(word, fresh(between), word));
    const known = m < REACH ? grams(60) / 2 : 0;
    const [, after] = contrast(c, [[0, 60]]),
      [, before] = contrast(c, [[m, n]]);
    near(after, grams(m) - known, 1e-9, `the second one, ${m} bytes on`);
    near(before, grams(m) - known, 1e-9, `the first one, ${m} bytes before`);
  }
  // A gram owes what damage leaves of as many of its symbols as are asked about.
  const { owed } = standing(c, [[0, n]], [], damageLeaves);
  const law = SCALES.reduce((s, m) => s + (n + 1 - m) * damageLeaves(m), 0);
  near(owed, law, 1e-9, "owed, damaged");
  const one = standing(c, [[100, 101]], [], damageLeaves).owed;
  near(one, (3 + CUT) * damageLeaves(1), 1e-9, "one symbol, in all its grams");
  // A gram half written is held by neither side.
  const { held } = standing(c, [[0, n]], [[0, 80], [80, n]]);
  near(held, grams(80) + grams(120), 1e-9, "two runs");
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 9 — A RELATION IS NOT A PLACE
// ═══════════════════════════════════════════════════════════════════════════

test("9.1 places add and commute; seats do neither, and that is what each is for", () => {
  // Moving by a and then by b is moving by a + b: a content has no other address
  // than where it stands, so any grouping agrees (2.2).  A seat is the reverse: an
  // address is a path, "0 inside 1" is not "1 inside 0".  Bytes that follow one
  // another are placed; the parts of a relation are seated.
  const v = fold(random(rng(91), 40));
  exact(turned(turned(v, 5, 2), 30, 11), turned(v, 35, 13), "places add");
  exact(turned(turned(v, 35, 13), -35, -13), v, "and are taken back");
  near(mag(turned(v, 700, 3)), mag(v), 1e-4, "a place takes nothing away");
  // What two contents are to each other does not depend on where both stand.
  const w = fold(random(rng(910), 40)),
    both = [v, w].map((x) => turned(x, 90, 7));
  near(cosine(...both), cosine(v, w), ROUNDING, "moved together");
  const seat = (x, s) => bindSeat(space, x, s);
  const free = (x, s) => permute(x, space.seats[s].inv);
  assert.deepEqual(
    free(seat(v, 3), 3),
    v,
    "a seat gives back what it was given",
  );
  const bar = SURE * noise(D);
  for (let a = 0; a < SEATS; a++) {
    for (let b = 0; b < a; b++) {
      assert.ok(
        Math.abs(cosine(seat(v, a), seat(v, b))) < bar,
        "one seat, two",
      );
      const [ab, ba] = [seat(seat(v, a), b), seat(seat(v, b), a)];
      assert.ok(Math.abs(cosine(ab, ba)) < bar, "a path is its order");
    }
  }
});

test("9.2 the parts of a relation are asked for by role, and never read as content", () => {
  const R = rng(92);
  const [who, what, whom] = upto(3).map(() => normalize(fold(random(R, 30))));
  const fact = plus(...[who, what, whom].map((v, s) => bindSeat(space, v, s)));
  const asked = (s) => permute(fact, space.seats[s].inv);
  const bar = SURE * noise(D);
  [who, what, whom].forEach((v, s) => {
    near(dot(asked(s), v), 1, bar * Math.sqrt(2), `role ${s}`);
    assert.ok(Math.abs(dot(asked((s + 1) % 3), v)) < bar * Math.sqrt(3));
    // A vector out of its seat is no content's place in a row (2.5).
    assert.throws(() => bindRow([bindSeat(space, v, s), alphabet.vecs[0]]));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 10 — SEGMENTATION AND MEASURED BASELINES.  Floors and ceilings with slack.
// ═══════════════════════════════════════════════════════════════════════════

/** The fold's measured baseline.  `lead` is the
 *  cosine between a stream and a PREFIXED copy of itself — the shift-invariance
 *  this fold exists to provide; `trail` the same for an APPENDED copy;
 *  `unrelMax` the most similar unrelated stream in the corpus.  Floors sit
 *  ~0.08 under the measurement, ceilings ~0.08 over, well outside run-to-run
 *  spread (medians of 48 pairs).  The streams of `lowent` and `ramp` share
 *  symbols, so their ceilings are high; what matters there is the distance to
 *  the lead, held by the test below. */
const BASELINE = {
  //          lead≥   trail≥  unrelMax≤
  text: [0.74, 0.77, 0.27],
  uniform: [0.77, 0.82, 0.15],
  sparse: [0.79, 0.85, 0.58],
  lowent: [0.85, 0.89, 0.87],
  records: [0.79, 0.84, 0.31],
  ramp: [0.78, 0.83, 0.51],
};

function shiftProfile(kind) {
  const { base, pre, post } = corpus(kind);
  const vs = base.map(gist);
  const L = [], T = [], U = [];
  base.forEach((b, i) => {
    for (let k = 0; k < 4; k++) L.push(cosine(vs[i], gist(cat(pre(), b))));
    for (let k = 0; k < 4; k++) T.push(cosine(vs[i], gist(cat(b, post()))));
    for (let j = i + 1; j < base.length; j++) U.push(cosine(vs[i], vs[j]));
  });
  return { lead: med(L), trail: med(T), unrelMax: Math.max(...U) };
}

test("10.1 shift invariance holds its measured baseline on every byte type", () => {
  const worst = { lead: 1, trail: 1 };
  for (const kind of CORPORA) {
    const { lead, trail, unrelMax } = shiftProfile(kind);
    const [leadFloor, trailFloor, unrelCeil] = BASELINE[kind];
    assert.ok(
      lead >= leadFloor,
      `${kind}: lead ${lead.toFixed(3)} fell below the pinned ${leadFloor}`,
    );
    assert.ok(
      trail >= trailFloor,
      `${kind}: trail ${trail.toFixed(3)} fell below the pinned ${trailFloor}`,
    );
    assert.ok(
      unrelMax <= unrelCeil,
      `${kind}: unrelated max ${
        unrelMax.toFixed(3)
      } rose above the pinned ${unrelCeil}`,
    );
    worst.lead = Math.min(worst.lead, lead);
    worst.trail = Math.min(worst.trail, trail);
  }
  // The headline pair.  A change may trade between corpora; it may not lower
  // the worst case, which is what "works on all byte types" means.
  assert.ok(
    worst.lead >= 0.74,
    `worst-case lead across byte types: ${worst.lead.toFixed(3)}`,
  );
  assert.ok(
    worst.trail >= 0.77,
    `worst-case trail across byte types: ${worst.trail.toFixed(3)}`,
  );
});

test("10.2 a shifted copy is more similar than any unrelated stream — the usable bar", () => {
  // What a floor is worth depends on what stands under it: every corpus clears
  // its own unrelated maximum.
  for (const kind of CORPORA) {
    const { lead, unrelMax } = shiftProfile(kind);
    assert.ok(
      lead > unrelMax,
      `${kind}: lead ${lead.toFixed(3)} ≤ unrelated max ${
        unrelMax.toFixed(3)
      } — a shifted copy is unrecognisable`,
    );
  }
});

test("10.3 content cuts re-synchronise after an insertion, on every byte type", () => {
  // The cut rule reads a bounded window, so a prepend can only disturb
  // boundaries until the window clears.  A rule with a longer memory, or one that
  // counts from the previous cut, locks its phase instead and never recovers.
  const FLOOR = {
    text: 0.90,
    uniform: 0.88,
    sparse: 0.78,
    lowent: 0.84,
    records: 0.87,
    ramp: 0.88,
  };
  for (const kind of CORPORA) {
    const { base, pre } = corpus(kind);
    let sum = 0;
    for (const b of base) {
      const p = pre();
      const A = contentBoundaries(space, b);
      const B = contentBoundaries(space, cat(p, b)).map((c) => c - p.length)
        .filter((c) => c > 0);
      let k = 0;
      while (
        k < Math.min(A.length, B.length) &&
        A[A.length - 1 - k] === B[B.length - 1 - k]
      ) k++;
      sum += A.length ? k / A.length : 1;
    }
    const frac = sum / base.length;
    assert.ok(
      frac >= FLOOR[kind],
      `${kind}: only ${frac.toFixed(3)} of cuts re-aligned (pinned ${
        FLOOR[kind]
      })`,
    );
  }
});

test("10.4 segments keep their scale, and never exceed one node", () => {
  // Segment SCALE is load-bearing: the mechanisms downstream are fitted to
  // this distribution, and a rule that halves it costs more than the
  // structural purity it buys.  The bound is the longest gram a vector
  // reads, so one flat node says a segment whole.
  for (const kind of CORPORA) {
    const lens = [];
    for (const b of corpus(kind, 9, 120).base) {
      let prev = 0;
      for (const c of contentBoundaries(space, b)) {
        lens.push(c - prev);
        prev = c;
      }
      lens.push(b.length - prev);
    }
    const mean = lens.reduce((a, x) => a + x, 0) / lens.length;
    assert.ok(
      Math.max(...lens) <= SEATS,
      `${kind}: a ${
        Math.max(...lens)
      }-byte segment exceeds the ${SEATS} bytes a node holds`,
    );
    assert.ok(
      mean >= 3.5 && mean <= 7.5,
      `${kind}: mean segment ${mean.toFixed(2)} left the 3.5–7.5 band`,
    );
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// PART 11 — WHAT IT CANNOT SAY.  Limits of the geometry, held here so that no
// one builds on what is not in the vector, nor tunes a bar to find it.
// ═══════════════════════════════════════════════════════════════════════════

test("11.1 it cannot tell another word from a damaged one: only what is known can", () => {
  const fresh = freshly(rng(111));
  const [head, own, tail] = [30, 6, 44].map(fresh);
  const put = (w) =>
    likeness(contentOf(cat(head, own, tail)), contentOf(cat(head, w, tail)));
  const [word, damage] = [fresh(6), fresh(6)];
  near(put(word), put(damage), 1e-12, "any six other bytes");
});

test("11.2 it cannot see a value move: what is one more everywhere is another content", () => {
  // 8.3 from its other side.  Signals that differ by an offset share no gram: what
  // is to be invariant to values must be written so before it is folded (canon.ts).
  const x = freshly(rng(112))(200).map((b) => b & 0xfe),
    y = x.map((b) => b + 1);
  assert.equal(inner(contentOf(x), contentOf(y)), 0);
  assert.ok(Math.abs(cosine(fold(x), fold(y))) < SURE * noise(D));
});

test("11.3 between neighbours of the alphabet the vector sees more likeness than there is", () => {
  // Units of sibling bytes in one context are alike (1.4), and the kernel says no
  // gram of theirs is.  With few symbols, close in the alphabet, that is no noise
  // and no room removes it: the kernel decides.
  const beyond = (d, symbols) =>
    mean(
      upto(6).map((draw) => {
        const R = rng(113 + draw), a = new Alphabet(1130 + draw, d);
        const some = () => random(R, 60, 2).map((b) => symbols[b]);
        return mean(
          upto(12).map(() => {
            const [x, y] = [some(), some()];
            return cosine(fold(x, a), fold(y, a)) -
              likeness(contentOf(x), contentOf(y));
          }),
        );
      }),
    );
  const siblings = [0x41, 0x42], strangers = [0x41, 0xc2];
  for (const d of [D, 4 * D]) {
    assert.ok(
      beyond(d, siblings) > 2 * Math.abs(beyond(d, strangers)),
      `at ${d}`,
    );
  }
  near(
    beyond(4 * D, siblings),
    beyond(D, siblings),
    0.04,
    "four times the room",
  );
});

test("11.4 a cosine in place is not containment: ask at the place, or the kernel", () => {
  // The middle of a content, laid against it as it is, has moved from both ends.
  const R = rng(115), x = random(R, 600), part = x.subarray(200, 400);
  const [g, whole] = [part, x].map((b) => fold(b, wide));
  const share = Math.sqrt(1 / 3); // the cosine of a third with its whole
  const slack = SURE * noise(4 * D);
  near(cosine(turned(g, 200, 200), whole), share, 2 * slack, "at its place");
  assert.ok(cosine(g, whole) < share / 2, "as it is");
  assert.ok(shares(contentOf(part), contentOf(x))[0] > 0.99);
});

test("11.5 place has a horizon: past FAR the kernel meets nothing, and the vector an echo", () => {
  // Two copies further apart than the longest wave are two contents for the kernel,
  // and the waves still beat a little for the vector: there it says up to a tenth
  // that is not so.
  for (let d = FAR; d < 8 * FAR; d += 97) {
    assert.ok(Math.abs(kept(d)) < 0.12, `${d} bytes away it keeps ${kept(d)}`);
  }
  // The kernel's cut is no wave's, so it is an inner product within FAR only (8.2):
  // a gram at every tenth place, for and against in turn, over many times FAR.
  const fresh = freshly(rng(116)), x = fresh(60), rest = fresh(FAR), step = 10;
  const c = contentOf(x), places = 8 * FAR / step;
  let square = 1;
  for (let k = 1; k * step < FAR; k++) {
    const more = contentOf(cat(x, rest.subarray(0, k * step)));
    const meets = 2 * inner(c, more) / 60 - 1;
    square += 2 * (1 - k / places) * (k % 2 ? -1 : 1) * meets;
  }
  assert.ok(square < 0, `the square of that combination is ${square}`);
});

test("11.6 nearest is not the same: no likeness, however high, is identity", () => {
  // A change costs what it touches of what is there (8.7), so it can be made as
  // small as one likes: in a longer content, or in one that repeats.  Two contents
  // are one when their bytes are, and nothing else says it.
  const cost = (x, y) => 1 - likeness(contentOf(x), contentOf(y));
  const all = freshly(rng(117))(2000);
  for (const n of [50, 200, 2000]) {
    const x = all.subarray(0, n), y = x.slice();
    y[n - 1] ^= 0x80;
    near(cost(x, y), 1 / n, 1e-9, `the last symbol of ${n}`);
  }
  const run = (n) => new Uint8Array(n).fill(5);
  const more = cost(run(4000), run(4001));
  assert.ok(more > 0 && more < 1e-3, `one more of the same costs ${more}`);
});
