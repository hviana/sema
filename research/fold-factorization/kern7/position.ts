// position.ts — LAB. The fold by its definition, from the bytes of every node (no composition: slow, exact).
//   g = sum_i nu_m(i) R(i) C_m(b_{i-1}..b_{i-m+1}) v(b_i) on the planes of gram length m; lengths interleaved over the planes.
import { rng, type Vec } from "./vec.js";
const W = 4, LO = W, HI = W ** 5, REACH = (HI - LO) / Math.log(HI / LO);
const MS = (process.env.SEMA_MS ?? "2-4-8-16").split("-").map(Number), FORM = process.env.SEMA_FORM ?? "new";
const wf = FORM === "new" ? (N: number): number => N === 1 ? 1 : 0 : FORM === "one" ? (N: number): number => 1 / N : (N: number): number => 1 / Math.sqrt(N);
interface Group { m: number; hs: number[]; M: number; at: number; A: Uint32Array; Z: Uint32Array }
interface Geometry { H: number; theta: Float64Array; p: Uint32Array; G: Group[]; cs: Map<number, Float32Array> }
export interface Extent { bytes: Uint8Array | null; n: number; vecs: Vec[] | null }
export const extent = new WeakMap<Vec, Extent>();
const byteOf = new WeakMap<Vec, Extent>(), geos = new Map<number, Geometry>();
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
export function registerAlphabet(vecs: Vec[]): void { vecs.forEach((v, b) => { byteOf.set(v, { n: 1, bytes: Uint8Array.of(b), vecs }); }); }
export function geometry(D: number): Geometry {
  let g = geos.get(D); if (g) return g;
  const H = D >> 2, r = rng((0x5e3a ^ Math.imul(+(process.env.SEMA_SALT ?? 0), 0x9e3779b1)) >>> 0);
  const theta = Float64Array.from({ length: H }, (_, h) => 1 / (LO * Math.pow(HI / LO, h / Math.max(1, H - 1))));
  const p = Uint32Array.from({ length: D }, (_, i) => i);
  for (let i = D - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  let at = 0;
  const G = MS.map((m, j) => {
    const hs: number[] = [], units: number[] = []; for (let h = j; h < H; h += MS.length) hs.push(h);
    const M = 4 * hs.length; for (let a = 1; a < M; a++) if (gcd(a, M) === 1) units.push(a);
    const q = { m, hs, M, at, A: Uint32Array.from({ length: 256 }, () => units[Math.floor(r() * units.length)]), Z: Uint32Array.from({ length: 256 }, () => Math.floor(r() * M)) };
    at += M; return q;
  });
  g = { H, theta, p, G, cs: new Map() }; geos.set(D, g); return g;
}
function cs(g: Geometry, o: number): Float32Array {
  let r = g.cs.get(o); if (r) return r;
  r = new Float32Array(2 * g.H);
  for (let h = 0; h < g.H; h++) { r[2 * h] = Math.cos(g.theta[h] * o); r[2 * h + 1] = Math.sin(g.theta[h] * o); }
  if (g.cs.size > 8000) g.cs.clear();
  g.cs.set(o, r); return r;
}
export function foldBytes(D: number, vecs: Vec[], b: Uint8Array): Vec {
  const g = geometry(D), n = b.length, out = new Float32Array(D);
  for (const { m, M, hs, at, A, Z } of g.G) {
    const seen = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      let k = ""; for (let j = Math.max(0, i - m + 1); j <= i; j++) k += String.fromCharCode(b[j]);
      let l = seen.get(k); if (!l) seen.set(k, l = []);
      while (l.length && i - l[0] >= REACH) l.shift();
      l.push(i);
      const u = wf(l.length); if (!u) continue;
      let a = 1, y = 0; for (let j = Math.min(m - 1, i); j >= 1; j--) { const c = b[i - j]; y = (A[c] * y + Z[c]) % M; a = A[c] * a % M; }
      const v = vecs[b[i]], F = cs(g, i), E = cs(g, n - 1 - i), p = g.p;
      for (const h of hs) {
        const o = 4 * h; const x = v[p[at + y]] * u; y += a; if (y >= M) y -= M; const w = v[p[at + y]] * u; y += a; if (y >= M) y -= M;
        const X = v[p[at + y]] * u; y += a; if (y >= M) y -= M; const Y = v[p[at + y]] * u; y += a; if (y >= M) y -= M;
        const c = F[2 * h], e = F[2 * h + 1], c2 = E[2 * h], e2 = E[2 * h + 1];
        out[o] += x * c - w * e; out[o + 1] += x * e + w * c; out[o + 2] += X * c2 - Y * e2; out[o + 3] += X * e2 + Y * c2;
      }
    }
  }
  return out;
}
export function joinRow(D: number, row: Vec[]): Vec {
  const st = row.map((v) => extent.get(v) ?? byteOf.get(v) ?? null); let N = 0, vecs: Vec[] | null = null, known = true;
  for (const s of st) { N += s?.n ?? 1; if (!s?.bytes) known = false; vecs ??= s?.vecs ?? null; }
  if (known && vecs) {
    const b = new Uint8Array(N); let at = 0; for (const s of st) { b.set(s!.bytes!, at); at += s!.n; }
    const g = foldBytes(D, vecs, b); extent.set(g, { bytes: b, n: N, vecs }); return g;
  }
  const g = geometry(D), out = new Float32Array(D); let at = 0;
  row.forEach((v, i) => {
    const n = st[i]?.n ?? 1, F = cs(g, at), E = cs(g, N - at - n);
    for (let h = 0, o = 0; h < g.H; h++, o += 4) { const c = F[2 * h], s = F[2 * h + 1], c2 = E[2 * h], s2 = E[2 * h + 1], x = v[o], w = v[o + 1], x2 = v[o + 2], w2 = v[o + 3]; out[o] += x * c - w * s; out[o + 1] += x * s + w * c; out[o + 2] += x2 * c2 - w2 * s2; out[o + 3] += x2 * s2 + w2 * c2; }
    at += n;
  });
  extent.set(out, { bytes: null, n: N, vecs }); return out;
}
