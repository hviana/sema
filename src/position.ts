// position.ts — the content fold's algebra: where a unit stands, what it
// stands in, and how much of it is new (fold-contract.md).
//
//     g = Σᵢ  R(i) · Σₘ Pₘ · Cₘ(bᵢ₋ₘ₊₁ … bᵢ₋₁) · v(bᵢ) / Nₘ(i)
//
//   Pₘ  the planes given to gram length m: m runs over W/2, W, 2W, and the
//       lengths are interleaved over the planes, so each sees every wavelength;
//   Cₘ  the m−1 bytes before the unit, as affine maps of the coordinates of
//       its planes: a map is of a byte AND of how far back it stands, so the
//       ORDER of the context is kept, and two contexts are one only by chance;
//   R   plane h turned by i/λₕ, λ log-uniform over W … W⁵; two planes in four
//       coordinates, one counted from the left end and one from the right;
//   Nₘ  the occurrences of the m-gram ending at i among the last REACH bytes,
//       the mean wavelength: closer ones add up in phase, so a repeat counts
//       for what it adds.
//
// A byte alone has no context, stands at no distance from either end and is new:
// its fold is its atom.  So an atom is a node like any other.
//
// g is a function of the BYTES, linear in the units, and ‖g‖² is the amount of
// content the span holds that is not a repeat.  Its inner product estimates
// kernel.ts's `inner`, to the order of 1/√D between unlike atoms; neighbours of
// the alphabet resemble each other, and what they add is no shared content.
//
// COMPOSED, NEVER READ AGAIN.  A parent turns each child's core (its units
// whose context is whole) to its place and touches only the units within
// REACH of a joint: those whose context crosses it, and those that repeat a
// gram beyond it.  So a node keeps its core, its length and EDGE bytes of
// either border, whatever it covers.
import { normalize, rng, type Vec } from "./vec.js";
import { DEFAULT_CONFIG } from "./config.js";
import { LifeMemo } from "./memo.js";

const W = DEFAULT_CONFIG.geometry.maxGroup;
/** The gram lengths: half a window, the window, two.  The fold's own: the
 *  window a mind groups by (`geometry.maxGroup`) shapes the tree, never what a
 *  span's vector is. */
export const SCALES: readonly number[] = [W >> 1, W, 2 * W];
/** The shortest and the longest wavelength. */
const LO = W, HI = W ** 5;
/** The longest wavelength: two copies further apart keep nothing. */
export const FAR = HI;
/** The log-uniform law's mean wavelength: how far back a repeat is one. */
export const REACH = (HI - LO) / Math.log(HI / LO);
/** The longest context, and the border a node keeps of either end. */
const CONTEXT = 2 * W - 1, EDGE = Math.ceil(REACH) + CONTEXT;

/** The planes of a dimension: a function of D alone. */
interface Planes {
  D: number;
  H: number;
  theta: Float64Array;
  low: Float32Array[];
  high: Map<number, Float32Array>;
  turns: Map<number, Float32Array>;
}
/** What the atoms are read through: one draw per alphabet.  A scale has the
 *  `size` coordinates of its planes, `own`, and two numbers per byte and
 *  distance back, x → a·x + z. */
interface Medium {
  vecs: readonly Vec[];
  planes: Planes;
  scales: Array<
    { size: number; own: Uint32Array; a: Uint32Array; z: Uint32Array }
  >;
}
/** What composition needs of a node: the medium its bytes are read through, its
 *  length, its core and its borders. */
interface Extent {
  n: number;
  medium: Medium;
  head: Uint8Array;
  tail: Uint8Array;
  core: Vec | null;
}

const extents = new LifeMemo<Extent>();
const planesOf = new Map<number, Planes>();
/** Turns kept by offset; the two tables behind them make a miss one product. */
const TURNS = 512, STEP = 64;

function planes(D: number): Planes {
  let p = planesOf.get(D);
  if (p) return p;
  const H = D >> 2;
  p = {
    D,
    H,
    theta: Float64Array.from(
      { length: H },
      (_, h) => 1 / (LO * Math.pow(HI / LO, h / Math.max(1, H - 1))),
    ),
    low: [],
    high: new Map(),
    turns: new Map(),
  };
  for (let o = 0; o < STEP; o++) p.low.push(phasors(p, o));
  planesOf.set(D, p);
  return p;
}

function phasors(p: Planes, offset: number): Float32Array {
  const r = new Float32Array(2 * p.H);
  for (let h = 0; h < p.H; h++) {
    r[2 * h] = Math.cos(p.theta[h] * offset);
    r[2 * h + 1] = Math.sin(p.theta[h] * offset);
  }
  return r;
}

/** R(offset): a multiple of STEP times a remainder. */
function turn(p: Planes, offset: number): Float32Array {
  if (offset < STEP) return p.low[offset];
  let r = p.turns.get(offset);
  if (r) return r;
  const k = Math.floor(offset / STEP);
  let b = p.high.get(k);
  if (!b) {
    b = phasors(p, k * STEP);
    if (p.high.size >= TURNS) p.high.clear();
    p.high.set(k, b);
  }
  const a = p.low[offset % STEP];
  r = new Float32Array(2 * p.H);
  for (let h = 0; h < r.length; h += 2) {
    r[h] = a[h] * b[h] - a[h + 1] * b[h + 1];
    r[h + 1] = a[h] * b[h + 1] + a[h + 1] * b[h];
  }
  if (p.turns.size >= TURNS) p.turns.clear();
  p.turns.set(offset, r);
  return r;
}

const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b);

/** Draw the medium of an alphabet: per gram length, one affine map
 *  x → a·x + z for each byte at each distance back.  Every atom is a node of one
 *  byte from here on, and holds nothing where no plane is. */
export function registerAtoms(vecs: readonly Vec[], D: number, seed: number) {
  const r = rng(seed >>> 0), p = planes(D), S = SCALES.length;
  for (const v of vecs) normalize(v.fill(0, 4 * p.H));
  const medium: Medium = { vecs, planes: p, scales: [] };
  for (let s = 0; s < S; s++) {
    const size = 4 * Math.ceil(Math.max(0, p.H - s) / S);
    const units: number[] = [];
    for (let a = 1; a < size; a++) if (gcd(a, size) === 1) units.push(a);
    const maps = { length: vecs.length * (SCALES[s] - 1) };
    medium.scales.push({
      size,
      own: Uint32Array.from(
        { length: size },
        (_, y) => 4 * (s + S * (y >> 2)) + (y & 3),
      ),
      a: Uint32Array.from(maps, () => units[Math.floor(r() * units.length)]),
      z: Uint32Array.from(maps, () => Math.floor(r() * size)),
    });
  }
  vecs.forEach((v, b) => {
    const own = Uint8Array.of(b);
    extents.put(v, { n: 1, medium, head: own, tail: own, core: null });
  });
}

/** out += weight · R · Cₘ · v(text[x]), on the planes of scale `s`, the
 *  context being the `m` bytes before `x`. */
function addUnit(
  out: Float32Array,
  medium: Medium,
  s: number,
  text: Uint8Array,
  x: number,
  m: number,
  left: number,
  right: number,
  weight: number,
): void {
  const { planes: p, vecs } = medium, map = medium.scales[s];
  const { size: M, own } = map;
  if (M === 0) return;
  let a = 1, z = 0;
  for (let j = m; j >= 1; j--) {
    const c = (j - 1) * vecs.length + text[x - j];
    z = (map.a[c] * z + map.z[c]) % M;
    a = (map.a[c] * a) % M;
  }
  const v = vecs[text[x]], F = turn(p, left), B = turn(p, right);
  let y = z;
  for (let h = s; h < p.H; h += SCALES.length) {
    const x1 = v[own[y]];
    if ((y += a) >= M) y -= M;
    const y1 = v[own[y]];
    if ((y += a) >= M) y -= M;
    const x2 = v[own[y]];
    if ((y += a) >= M) y -= M;
    const y2 = v[own[y]];
    if ((y += a) >= M) y -= M;
    const o = 4 * h;
    const c = weight * F[2 * h], e = weight * F[2 * h + 1];
    const d = weight * B[2 * h], f = weight * B[2 * h + 1];
    out[o] += x1 * c - y1 * e;
    out[o + 1] += x1 * e + y1 * c;
    out[o + 2] += x2 * d - y2 * f;
    out[o + 3] += x2 * f + y2 * d;
  }
}

/** out += a child's vector, turned to its place. */
function addTurned(
  out: Float32Array,
  p: Planes,
  v: Vec,
  left: number,
  right: number,
): void {
  const F = turn(p, left), B = turn(p, right);
  for (let h = 0, o = 0; h < 2 * p.H; h += 2, o += 4) {
    const c = F[h], s = F[h + 1], d = B[h], t = B[h + 1];
    const x = v[o], w = v[o + 1], x2 = v[o + 2], w2 = v[o + 3];
    out[o] += x * c - w * s;
    out[o + 1] += x * s + w * c;
    out[o + 2] += x2 * d - w2 * t;
    out[o + 3] += x2 * t + w2 * d;
  }
}

/** Names for grams, by doubling: a gram of 2k bytes is the pair of its two
 *  halves' names.  Open addressing, emptied by stamp. */
let pairA = new Int32Array(4096), pairB = new Int32Array(4096);
let pairName = new Int32Array(4096), pairEra = new Int32Array(4096);
let era = 0, names = 0;
function openNames(entries: number): void {
  if (pairA.length < 2 * entries) {
    const size = 1 << (32 - Math.clz32(2 * entries));
    pairA = new Int32Array(size);
    pairB = new Int32Array(size);
    pairName = new Int32Array(size);
    pairEra = new Int32Array(size);
    era = 0;
  }
  if (++era > 0x7fffffff) {
    pairEra.fill(0);
    era = 1;
  }
  names = 256;
}
function nameOf(a: number, b: number): number {
  const mask = pairA.length - 1;
  let h = Math.imul(Math.imul(a, 0x9e3779b1) ^ b, 0x85ebca6b) >>> 11 & mask;
  while (pairEra[h] === era) {
    if (pairA[h] === a && pairB[h] === b) return pairName[h];
    h = (h + 1) & mask;
  }
  pairEra[h] = era;
  pairA[h] = a;
  pairB[h] = b;
  return pairName[h] = names++;
}

/** Compose the node over `row`, whose every byte is an atom of `medium`. */
function compose(medium: Medium, row: readonly Extent[]): Vec {
  const p = medium.planes, S = SCALES.length;
  let n = 0, wide = 0;
  for (const s of row) {
    n += s.n;
    wide += Math.min(s.n, 2 * EDGE);
  }
  const core = new Float32Array(p.D);
  // The borders end to end.  `place[w]` is where byte w of `text` stands in the
  // node; `run` how many bytes before it are its true neighbours.
  const text = new Uint8Array(wide), place = new Int32Array(wide);
  // `gram[d]`: the names of the grams of 2^(d+1) bytes ending at each byte
  const depth = Math.log2(SCALES[S - 1]), first = Math.log2(SCALES[0]) - 1;
  const gram = Array.from({ length: depth }, () => new Int32Array(wide));
  const back = Array.from({ length: S }, () => new Int32Array(wide));
  const last = new Int32Array(256 + depth * wide).fill(-1);
  openNames(depth * wide);
  let w = 0, run = 0, at = 0;
  /** Read one byte: name the grams it ends, link each to the one before. */
  const read = (b: number, where: number): void => {
    text[w] = b;
    place[w] = where;
    run++;
    let right = b;
    for (let d = 0; d < depth; d++) {
      const half = 1 << d;
      const id = run >= 2 * half
        ? nameOf(d === 0 ? text[w - 1] : gram[d - 1][w - half], right)
        : -1;
      gram[d][w] = right = id;
      const s = d - first;
      if (s >= 0) {
        back[s][w] = id < 0 ? -1 : last[id];
        if (id >= 0) last[id] = w;
      }
    }
    w++;
  };

  row.forEach((s, c) => {
    const { head, tail, core: own } = s;
    if (own !== null) addTurned(core, p, own, at, n - at - s.n);
    const long = s.n > EDGE;
    // a long first child has nothing before it: only its far border matters
    if (c > 0 || !long) {
      for (let j = 0; j < head.length; j++) {
        read(head[j], at + j);
        const x = w - 1, i = at + j;
        for (let k = 0; k < S; k++) {
          const m = SCALES[k];
          if (gram[k + first][x] < 0) continue; // the node's own start cuts it short
          let all = 1, held = 1;
          for (
            let q = back[k][x];
            q >= 0 && i - place[q] < REACH;
            q = back[k][q]
          ) {
            all++;
            if (place[q] >= at + m - 1) held++;
          }
          // a unit whose context crosses the joint was in no child's core;
          // any other is there already, at the weight its child knew
          const weight = j < m - 1 ? 1 / all : 1 / all - 1 / held;
          if (weight !== 0) {
            addUnit(core, medium, k, text, x, m - 1, i, n - 1 - i, weight);
          }
        }
      }
    }
    if (long && c < row.length - 1) {
      // the far border, what the next child's units may look back on
      const from = c === 0 ? 0 : Math.max(0, 2 * EDGE - s.n);
      if (from === 0) run = 0;
      for (let j = from; j < tail.length; j++) {
        read(tail[j], at + s.n - tail.length + j);
      }
    }
    at += s.n;
  });

  // what the node's own start cuts short: read in every node, held by no core
  const head = border(row, n, true), tail = border(row, n, false);
  const gist = Float32Array.from(core);
  for (let k = 0; k < S; k++) {
    for (let i = 0; i < Math.min(SCALES[k] - 1, n); i++) {
      addUnit(gist, medium, k, head, i, i, i, n - 1 - i, 1);
    }
  }
  extents.put(gist, { n, medium, head, tail, core });
  return gist;
}

/** The first or the last min(n, EDGE) bytes of a row. */
function border(row: readonly Extent[], n: number, first: boolean): Uint8Array {
  const out = new Uint8Array(Math.min(n, EDGE));
  let left = out.length;
  for (let c = 0; left > 0; c++) {
    const { head, tail } = row[first ? c : row.length - 1 - c];
    if (first) {
      const part = head.subarray(0, left);
      out.set(part, out.length - left);
      left -= part.length;
    } else {
      const part = tail.subarray(Math.max(0, tail.length - left));
      left -= part.length;
      out.set(part, left);
    }
  }
  return out;
}

/** THE FOLD'S ONE BINDING, unnormalized: the gist of the bytes under a row,
 *  whatever the grouping.  A segment's gist is this over its bytes, a group's
 *  over its items (geometry.ts), a stored node's over its kids
 *  (`storedGist`).
 *
 *  Composition needs what no vector carries — each child's length and the bytes
 *  at its borders — so a vector no byte is known of has no place here, and is
 *  refused: bound any other way it would name content it does not hold.  What
 *  covers no bytes (a halo, a signature) is bound to a SEAT (sema.ts,
 *  `bindSeat`). */
export function bindRow(row: ArrayLike<Vec>): Vec {
  const ext: Extent[] = [];
  for (let k = 0; k < row.length; k++) {
    const e = extents.peek(row[k]);
    if (e === undefined || e.medium !== ext[0]?.medium && k > 0) {
      throw new Error(
        `bindRow: child ${k} covers no byte of the row's alphabet`,
      );
    }
    ext.push(e);
  }
  if (ext.length === 0) throw new Error("bindRow: an empty row");
  return compose(ext[0].medium, ext);
}

/** A copy of a node's vector is the same node. */
export function sameNode(copy: Vec, of: Vec): Vec {
  const e = extents.peek(of);
  if (e !== undefined) extents.put(copy, e);
  return copy;
}
