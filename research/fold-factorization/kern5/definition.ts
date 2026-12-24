// definition.ts — LAB. The fold written straight from its definition (reference for eq.mjs).
//
//   g = sum_i  Phi(r_h(i)) · R(i) · C(context) · v(b_i)          every factor orthogonal
//
// C: the affine coordinate maps x -> a x + z of the k bytes before i (non-commuting).
// R: plane h turns by i / lambda_h; even planes of a pair count from the left end, odd from the right.
// Phi: the r-th occurrence of the same gram turns plane h by a pseudo-random angle; the count runs over
//      occurrences closer than one full turn of the plane (2 pi lambda_h): farther ones R already parts.
import { rng, type Vec } from "../base/dist/src/vec.js";
const W = 4, SCALES = 16, TABLE = 65536, TURN = 2 * Math.PI;
const [, CLS = "0", KS = ""] = (process.env.SEMA_FOLD ?? "f7").split(":");
const SHIFT = +CLS, K = KS ? +KS : W - 1;
interface Scale { at: number; to: number; reach: number }
interface Geometry { H: number; theta: Float64Array; A: Uint32Array; Z: Uint32Array; scales: Scale[]; pc: Float32Array; ps: Float32Array; rot: Map<number, Float32Array> }
export interface Extent { bytes: Uint8Array | null; n: number; vecs: Vec[] | null }
export const extent = new WeakMap<Vec, Extent>();
const byteOf = new WeakMap<Vec, Extent>();
const geos = new Map<number, Geometry>();
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
export function registerAlphabet(vecs: Vec[]): void { vecs.forEach((v, b) => byteOf.set(v, { n: 1, bytes: Uint8Array.of(b), vecs })); }
function geometry(D: number): Geometry {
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
  g = { H, theta, A, Z, scales, pc, ps, rot: new Map() };
  geos.set(D, g);
  return g;
}
function rotation(g: Geometry, o: number): Float32Array {
  let r = g.rot.get(o);
  if (r) return r;
  r = new Float32Array(2 * g.H);
  for (let h = 0; h < g.H; h++) { r[2 * h] = Math.cos(g.theta[h] * o); r[2 * h + 1] = Math.sin(g.theta[h] * o); }
  if (g.rot.size >= 8192) g.rot.clear();
  g.rot.set(o, r);
  return r;
}
/** the gist of `b`, by the definition */
export function foldBytes(D: number, vecs: Vec[], b: Uint8Array): Vec {
  const g = geometry(D), out = new Float32Array(D), n = b.length, { H, A, Z, scales, pc, ps } = g;
  const last = new Map<string, number>(), counts = scales.map(() => new Uint16Array(n));
  for (let i = 0; i < n; i++) {
    const v = vecs[b[i]], m = Math.min(K, i);
    let a = 1, z = 0, key = String.fromCharCode(m, b[i]);
    for (let j = m; j >= 1; j--) { const c = b[i - j] >> SHIFT; z = (A[c] * z + Z[c]) % D; a = (A[c] * a) % D; key += String.fromCharCode(c); }
    const p = last.get(key); last.set(key, i);
    const F = rotation(g, i), B = rotation(g, n - 1 - i);
    let y = z;
    for (let s = 0; s < scales.length; s++) {
      const q = scales[s];
      let r = 0;
      if (p !== undefined && i - p < q.reach) r = counts[s][i] = counts[s][p] + 1;
      for (let h = q.at, o = 4 * h; h < q.to; h++, o += 4) {
        let x = v[y]; if ((y += a) >= D) y -= D;
        let w = v[y]; if ((y += a) >= D) y -= D;
        let x2 = v[y]; if ((y += a) >= D) y -= D;
        let w2 = v[y]; if ((y += a) >= D) y -= D;
        if (r) {
          const t = (r * 40503 + 2 * h) % TABLE, u = (t + 1) % TABLE;
          let c = pc[t], e = ps[t], k = x * c - w * e; w = x * e + w * c; x = k;
          c = pc[u]; e = ps[u]; k = x2 * c - w2 * e; w2 = x2 * e + w2 * c; x2 = k;
        }
        let c = F[2 * h], e = F[2 * h + 1];
        out[o] += x * c - w * e; out[o + 1] += x * e + w * c;
        c = B[2 * h]; e = B[2 * h + 1];
        out[o + 2] += x2 * c - w2 * e; out[o + 3] += x2 * e + w2 * c;
      }
    }
    for (let d = 4 * H; d < D; d++) { out[d] += v[y]; if ((y += a) >= D) y -= D; }
  }
  return out;
}
/** the parent's raw gist: a function of the bytes under it */
export function joinRow(D: number, row: Vec[]): Vec {
  const st = row.map((v) => extent.get(v) ?? byteOf.get(v) ?? null);
  let N = 0, vecs: Vec[] | null = null, known = true;
  for (const s of st) { N += s?.n ?? 1; if (!s?.bytes) known = false; vecs ??= s?.vecs ?? null; }
  if (known && vecs) {
    const bytes = new Uint8Array(N); let at = 0;
    for (const s of st) { bytes.set(s!.bytes!, at); at += s!.n; }
    const out = foldBytes(D, vecs, bytes);
    extent.set(out, { bytes, n: N, vecs });
    return out;
  }
  const g = geometry(D), out = new Float32Array(D); let at = 0;
  row.forEach((v, i) => {
    const n = st[i]?.n ?? 1, F = rotation(g, at), B = rotation(g, N - at - n);
    for (let h = 0, o = 0; h < g.H; h++, o += 4) { const c = F[2 * h], s = F[2 * h + 1], c2 = B[2 * h], s2 = B[2 * h + 1]; out[o] += v[o] * c - v[o + 1] * s; out[o + 1] += v[o] * s + v[o + 1] * c; out[o + 2] += v[o + 2] * c2 - v[o + 3] * s2; out[o + 3] += v[o + 2] * s2 + v[o + 3] * c2; }
    at += n;
  });
  extent.set(out, { bytes: null, n: N, vecs });
  return out;
}
