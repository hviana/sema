// position.ts — LAB. The fold's address algebra (candidate 7), composed from children.
//
//   g = sum_i  Phi(r_h(i)) · R(i) · C(context) · v(b_i)          every factor orthogonal
//
// C: the affine coordinate maps x -> a x + z of the K bytes before i (non-commuting).
// R: plane h turns by i / lambda_h; even planes of a pair count from the left end, odd from the right.
// Phi: the r-th occurrence of the same gram turns plane h by a pseudo-random angle; the count runs over
//      occurrences closer than one full turn of the plane (2 pi lambda_h): farther ones R already parts.
//
// g is a function of the BYTES.  A parent is composed: each child's core (its units past its first K,
// whose context is whole) is turned to its place; the K units at every joint, and the units whose
// occurrence count a joint changes, are written directly.
import { rng, type Vec } from "./vec.js";
const W = 4, SCALES = 16, TABLE = 65536, TURN = 2 * Math.PI, K = W - 1, STEP = 64;
interface Scale { at: number; to: number; reach: number }
interface Geometry { D: number; H: number; theta: Float64Array; A: Uint32Array; Z: Uint32Array; scales: Scale[]; pc: Float32Array; ps: Float32Array; low: Float32Array[]; high: Map<number, Float32Array>; rot: Map<number, Float32Array>; heads: Map<number, Float32Array>; headsOf: Vec[] | null; last: Map<number, number>; scratch: Float32Array }
export interface Extent { bytes: Uint8Array | null; n: number; vecs: Vec[] | null; core?: Vec; counts?: Uint16Array | null }
export const extent = new WeakMap<Vec, Extent>();
const byteOf = new WeakMap<Vec, Extent>();
const geos = new Map<number, Geometry>();
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
export function registerAlphabet(vecs: Vec[]): void { vecs.forEach((v, b) => byteOf.set(v, { n: 1, bytes: Uint8Array.of(b), vecs })); }
export function geometry(D: number): Geometry {
  let g = geos.get(D);
  if (g) return g;
  const H = D >> 2, r = rng((0x5e3a ^ Math.imul(+(process.env.SEMA_SALT ?? 0), 0x9e3779b1)) >>> 0), units: number[] = [];
  const theta = Float64Array.from({ length: H }, (_, h) => 1 / (W * Math.pow(W ** 4, h / Math.max(1, H - 1))));
  for (let a = 1; a < D; a++) if (gcd(a, D) === 1) units.push(a);
  const A = Uint32Array.from({ length: 256 }, () => units[Math.floor(r() * units.length)]), Z = Uint32Array.from({ length: 256 }, () => Math.floor(r() * D));
  const pc = new Float32Array(TABLE), ps = new Float32Array(TABLE);
  for (let i = 0; i < TABLE; i++) { const t = TURN * r(); pc[i] = Math.cos(t); ps[i] = Math.sin(t); }
  const scales: Scale[] = [];
  for (let s = 0; s < SCALES; s++) { const at = Math.round(s * H / SCALES), to = Math.round((s + 1) * H / SCALES); if (to > at) scales.push({ at, to, reach: TURN / theta[(at + to) >> 1] }); }
  g = { D, H, theta, A, Z, scales, pc, ps, low: [], high: new Map(), rot: new Map(), heads: new Map(), headsOf: null, last: new Map(), scratch: new Float32Array(D) };
  for (let o = 0; o < STEP; o++) g.low.push(phasors(g, o));
  geos.set(D, g);
  return g;
}
function phasors(g: Geometry, o: number): Float32Array {
  const r = new Float32Array(2 * g.H);
  for (let h = 0; h < g.H; h++) { r[2 * h] = Math.cos(g.theta[h] * o); r[2 * h + 1] = Math.sin(g.theta[h] * o); }
  return r;
}
/** R(o), as the product of a multiple of STEP and a remainder: two small tables instead of cosines. */
function rotation(g: Geometry, o: number): Float32Array {
  if (o < STEP) return g.low[o];
  let r = g.rot.get(o);
  if (r) return r;
  const k = (o / STEP) | 0;
  let b = g.high.get(k);
  if (!b) { b = phasors(g, k * STEP); if (g.high.size >= 512) g.high.clear(); g.high.set(k, b); }
  const a = g.low[o % STEP];
  if (o % STEP === 0) return b;
  r = new Float32Array(2 * g.H);
  for (let h = 0; h < r.length; h += 2) { const c = a[h], s = a[h + 1], d = b[h], t = b[h + 1]; r[h] = c * d - s * t; r[h + 1] = c * t + s * d; }
  if (g.rot.size >= 512) g.rot.clear();
  g.rot.set(o, r);
  return r;
}
/** out += R · C · v(b[i]), without phase */
function addPlain(g: Geometry, out: Float32Array, v: Vec, a: number, y: number, F: Float32Array, B: Float32Array): void {
  const D = g.D, mask = D - 1, H2 = 2 * g.H;
  if ((D & mask) === 0) {
    const a2 = 2 * a, a3 = 3 * a, a4 = 4 * a;
    for (let h = 0, o = 0; h < H2; h += 2, o += 4) {
      const x = v[y & mask], w = v[(y + a) & mask], x2 = v[(y + a2) & mask], w2 = v[(y + a3) & mask];
      y = (y + a4) & mask;
      let c = F[h], e = F[h + 1];
      out[o] += x * c - w * e; out[o + 1] += x * e + w * c;
      c = B[h]; e = B[h + 1];
      out[o + 2] += x2 * c - w2 * e; out[o + 3] += x2 * e + w2 * c;
    }
    return;
  }
  for (let h = 0, o = 0; h < H2; h += 2, o += 4) {
    const x = v[y]; if ((y += a) >= D) y -= D;
    const w = v[y]; if ((y += a) >= D) y -= D;
    const x2 = v[y]; if ((y += a) >= D) y -= D;
    const w2 = v[y]; if ((y += a) >= D) y -= D;
    let c = F[h], e = F[h + 1];
    out[o] += x * c - w * e; out[o + 1] += x * e + w * c;
    c = B[h]; e = B[h + 1];
    out[o + 2] += x2 * c - w2 * e; out[o + 3] += x2 * e + w2 * c;
  }
  for (let d = 2 * H2; d < D; d++) { out[d] += v[y]; if ((y += a) >= D) y -= D; }
}
/** the multiple-of-STEP phasor table for offset `o` */
function highOf(g: Geometry, o: number): Float32Array {
  const k = (o / STEP) | 0;
  if (k === 0) return g.low[0];
  let b = g.high.get(k);
  if (!b) { b = phasors(g, k * STEP); if (g.high.size >= 512) g.high.clear(); g.high.set(k, b); }
  return b;
}
/** out += (Phi(now) - Phi(was)) · R(i) · C · v on one scale's planes */
function addPhase(g: Geometry, out: Float32Array, v: Vec, a: number, z: number, f0: Float32Array, f1: Float32Array, b0: Float32Array, b1: Float32Array, q: Scale, was: number, now: number): void {
  const { D, pc, ps } = g, M = TABLE - 1, to = q.to;
  let y = (z + a * 4 * q.at) % D, t = (now * 40503 + 2 * q.at) & M, u = (was * 40503 + 2 * q.at) & M;
  const un = was ? 0 : 1;
  for (let h = q.at, o = 4 * h; h < to; h++, o += 4) {
    const x = v[y]; if ((y += a) >= D) y -= D;
    const w = v[y]; if ((y += a) >= D) y -= D;
    const x2 = v[y]; if ((y += a) >= D) y -= D;
    const w2 = v[y]; if ((y += a) >= D) y -= D;
    const h2 = 2 * h;
    let p = un ? pc[t] - 1 : pc[t] - pc[u], r = un ? ps[t] : ps[t] - ps[u];
    let c0 = f0[h2], e0 = f0[h2 + 1], c1 = f1[h2], e1 = f1[h2 + 1], c = c0 * c1 - e0 * e1, e = c0 * e1 + e0 * c1;
    let k = p * c - r * e, l = p * e + r * c;
    out[o] += x * k - w * l; out[o + 1] += x * l + w * k;
    t = (t + 1) & M; u = (u + 1) & M;
    p = un ? pc[t] - 1 : pc[t] - pc[u]; r = un ? ps[t] : ps[t] - ps[u];
    c0 = b0[h2]; e0 = b0[h2 + 1]; c1 = b1[h2]; e1 = b1[h2 + 1]; c = c0 * c1 - e0 * e1; e = c0 * e1 + e0 * c1;
    k = p * c - r * e; l = p * e + r * c;
    out[o + 2] += x2 * k - w2 * l; out[o + 3] += x2 * l + w2 * k;
    t = (t + 1) & M; u = (u + 1) & M;
  }
}
/** out += the child's vector turned to its place */
function addTurned(g: Geometry, out: Float32Array, v: Vec, F: Float32Array, B: Float32Array): void {
  for (let h = 0, o = 0; o < 4 * g.H; h += 2, o += 4) {
    const c = F[h], s = F[h + 1], c2 = B[h], s2 = B[h + 1], x = v[o], w = v[o + 1], x2 = v[o + 2], w2 = v[o + 3];
    out[o] += x * c - w * s; out[o + 1] += x * s + w * c; out[o + 2] += x2 * c2 - w2 * s2; out[o + 3] += x2 * s2 + w2 * c2;
  }
  for (let d = 4 * g.H; d < g.D; d++) out[d] += v[d];
}
/** occurrence counts of `b`, SCALES per position; null when no gram repeats */
function countsOf(g: Geometry, b: Uint8Array): Uint16Array | null {
  const { last, scales } = g, S = scales.length, n = b.length, far = scales[S - 1].reach;
  let out: Uint16Array | null = null, key = n > 2 ? (b[0] << 8 | b[1]) << 8 | b[2] : 0;
  last.clear();
  for (let i = K; i < n; i++) {
    key = key << 8 | b[i];
    const p = last.get(key); last.set(key, i);
    if (p === undefined || i - p >= far) continue;
    out ??= new Uint16Array(n * S);
    for (let s = S - 1; s >= 0 && i - p < scales[s].reach; s--) out[i * S + s] = out[p * S + s] + 1;
  }
  return out;
}
const at2 = new Int32Array(2);
function address(g: Geometry, b: Uint8Array, i: number, m: number): void {
  const { D, A, Z } = g; let a = 1, z = 0;
  for (let j = m; j >= 1; j--) { const c = b[i - j]; z = (A[c] * z + Z[c]) % D; a = (A[c] * a) % D; }
  at2[0] = a; at2[1] = z;
}
/** the first `m` <= K units of a node, whose context its own start cuts short: a function of those bytes
 *  (even planes from the left, odd ones counted from the m-th byte) */
function headOf(g: Geometry, vecs: Vec[], b: Uint8Array, m: number): Float32Array {
  if (g.headsOf !== vecs) { g.heads.clear(); g.headsOf = vecs; }
  let key = m;
  for (let i = 0; i < m; i++) key = key * 256 + b[i];
  let h = g.heads.get(key);
  if (h) return h;
  h = new Float32Array(g.D);
  for (let i = 0; i < m; i++) { address(g, b, i, i); addPlain(g, h, vecs[b[i]], at2[0], at2[1], rotation(g, i), rotation(g, m - 1 - i)); }
  if (g.heads.size >= 1024) g.heads.clear();
  g.heads.set(key, h);
  return h;
}
/** core and gist of the bytes under `st`, composed */
export function compose(D: number, vecs: Vec[], st: Extent[], b: Uint8Array): { gist: Vec; core: Vec; counts: Uint16Array | null } {
  const g = geometry(D), { scales, low } = g, n = b.length, S = scales.length, core = new Float32Array(D), counts = countsOf(g, b);
  // 1. cores to their places
  let at = 0;
  for (const s of st) { if (s.n > K) addTurned(g, core, s.core!, rotation(g, at), rotation(g, n - at - s.n)); at += s.n; }
  // 2. the units no child holds whole — runs of positions outside every core — in the run's own frame
  at = 0;
  let run = -1;
  const flush = (to: number): void => {
    for (let from = run; from < to; from += STEP) {
      const end = Math.min(to, from + STEP), local = from < STEP && n <= STEP, into = local ? core : g.scratch.fill(0);
      for (let i = from; i < end; i++) { address(g, b, i, K); addPlain(g, into, vecs[b[i]], at2[0], at2[1], low[local ? i : i - from], low[local ? n - 1 - i : end - 1 - i]); }
      if (!local) addTurned(g, core, into, rotation(g, from), rotation(g, n - end));
    }
    run = -1;
  };
  for (const s of st) {
    const from = Math.max(K, at), to = at + Math.min(K, s.n);
    if (from < to && run < 0) run = from;
    if (s.n > K) { if (run >= 0) flush(to); }
    at += s.n;
  }
  if (run >= 0) flush(n);
  // 3. the occurrence counts this joint changed
  if (counts) {
    at = 0;
    for (const s of st) {
      for (let j = 0, i = at; j < s.n; j++, i++) {
        const now = i * S, was = j * S, old = j >= K ? s.counts : null;
        let q = 0;
        while (q < S && counts[now + q] === (old ? old[was + q] : 0)) q++;
        if (q === S) continue;
        address(g, b, i, K);
        const a = at2[0], z = at2[1], v = vecs[b[i]], f0 = low[i % STEP], f1 = highOf(g, i), k = n - 1 - i, b0 = low[k % STEP], b1 = highOf(g, k);
        for (; q < S; q++) { const x = counts[now + q], y = old ? old[was + q] : 0; if (x !== y) addPhase(g, core, v, a, z, f0, f1, b0, b1, scales[q], y, x); }
      }
      at += s.n;
    }
  }
  const gist = Float32Array.from(core), m = Math.min(K, n);
  addTurned(g, gist, headOf(g, vecs, b, m), low[0], rotation(g, n - m));
  return { gist, core, counts };
}
export function foldBytes(D: number, vecs: Vec[], b: Uint8Array): Vec { return compose(D, vecs, Array.from(b, () => ({ n: 1, bytes: null, vecs: null })), b).gist; }
/** the parent's raw gist: a function of the bytes under it */
export function joinRow(D: number, row: Vec[]): Vec {
  const st = row.map((v) => extent.get(v) ?? byteOf.get(v) ?? null);
  let N = 0, vecs: Vec[] | null = null, known = true;
  for (const s of st) { N += s?.n ?? 1; if (!s?.bytes || (s.n > K && !s.core)) known = false; vecs ??= s?.vecs ?? null; }
  if (known && vecs) {
    const bytes = new Uint8Array(N); let at = 0;
    for (const s of st) { bytes.set(s!.bytes!, at); at += s!.n; }
    const { gist, core, counts } = compose(D, vecs, st as Extent[], bytes);
    extent.set(gist, { bytes, n: N, vecs, core, counts });
    return gist;
  }
  const g = geometry(D), out = new Float32Array(D); let at = 0;
  row.forEach((v, i) => { const n = st[i]?.n ?? 1; addTurned(g, out, v, rotation(g, at), rotation(g, N - at - n)); at += n; });
  extent.set(out, { bytes: null, n: N, vecs });
  return out;
}
