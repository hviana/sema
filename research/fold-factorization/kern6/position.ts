// position.ts — LAB. The fold's address algebra (novelty weight), composed from children.
//
//   g = sum_i  w_i · R(i) · C(context) · v(b_i)
//
// C: the affine coordinate maps x -> a x + z of the K bytes before i (non-commuting).
// R: plane h turns by i / lambda_h; even planes of a pair count from the left end, odd from the right.
// w: a scalar, 1/sqrt(N_i): N_i counts the occurrences of the W-gram that ends at i among the last REACH
//    bytes, the mean wavelength of R.  Occurrences that close add up in phase; so weighted, a gram has
//    unit energy per occurrence whatever its period.
//
// g is a function of the BYTES.  A parent is composed: each child's core (its units past its first K,
// whose context is whole) is turned to its place; the K units at every joint are written directly; and
// the units that count an occurrence across a joint, all within REACH of it, are reweighted.  Nothing else changes, so
// a node keeps its vector, its length and REACH + K bytes of either border.
import { rng, type Vec } from "./vec.js";
const W = 4, LO = W, HI = W ** 5, REACH = (HI - LO) / Math.log(HI / LO), K = W - 1, STEP = 64, EDGE = Math.ceil(REACH) + K;
interface Geometry { D: number; H: number; theta: Float64Array; A: Uint32Array; Z: Uint32Array; low: Float32Array[]; high: Map<number, Float32Array>; rot: Map<number, Float32Array>; heads: Map<number, Float32Array>; headsOf: Vec[] | null; scratch: Float32Array }
/** `head`/`tail`: the first and last min(n, EDGE) bytes; null when a leaf is no alphabet member */
export interface Extent { head: Uint8Array | null; tail: Uint8Array | null; n: number; vecs: Vec[] | null; core?: Vec }
export const extent = new WeakMap<Vec, Extent>();
const byteOf = new WeakMap<Vec, Extent>();
const geos = new Map<number, Geometry>();
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
export function registerAlphabet(vecs: Vec[]): void { vecs.forEach((v, b) => { const u = Uint8Array.of(b); byteOf.set(v, { n: 1, head: u, tail: u, vecs }); }); }
export function geometry(D: number): Geometry {
  let g = geos.get(D);
  if (g) return g;
  const H = D >> 2, r = rng((0x5e3a ^ Math.imul(+(process.env.SEMA_SALT ?? 0), 0x9e3779b1)) >>> 0), units: number[] = [];
  const theta = Float64Array.from({ length: H }, (_, h) => 1 / (LO * Math.pow(HI / LO, h / Math.max(1, H - 1))));
  for (let a = 1; a < D; a++) if (gcd(a, D) === 1) units.push(a);
  const A = Uint32Array.from({ length: 256 }, () => units[Math.floor(r() * units.length)]), Z = Uint32Array.from({ length: 256 }, () => Math.floor(r() * D));
  g = { D, H, theta, A, Z, low: [], high: new Map(), rot: new Map(), heads: new Map(), headsOf: null, scratch: new Float32Array(D) };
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
/** out += u · R · C · v(b[i]) */
function addPlain(g: Geometry, out: Float32Array, v: Vec, a: number, y: number, F: Float32Array, B: Float32Array, u: number): void {
  const D = g.D, mask = D - 1, H2 = 2 * g.H;
  if ((D & mask) === 0) {
    const a2 = 2 * a, a3 = 3 * a, a4 = 4 * a;
    for (let h = 0, o = 0; h < H2; h += 2, o += 4) {
      const x = v[y & mask], w = v[(y + a) & mask], x2 = v[(y + a2) & mask], w2 = v[(y + a3) & mask];
      y = (y + a4) & mask;
      let c = u * F[h], e = u * F[h + 1];
      out[o] += x * c - w * e; out[o + 1] += x * e + w * c;
      c = u * B[h]; e = u * B[h + 1];
      out[o + 2] += x2 * c - w2 * e; out[o + 3] += x2 * e + w2 * c;
    }
    return;
  }
  for (let h = 0, o = 0; h < H2; h += 2, o += 4) {
    const x = v[y]; if ((y += a) >= D) y -= D;
    const w = v[y]; if ((y += a) >= D) y -= D;
    const x2 = v[y]; if ((y += a) >= D) y -= D;
    const w2 = v[y]; if ((y += a) >= D) y -= D;
    let c = u * F[h], e = u * F[h + 1];
    out[o] += x * c - w * e; out[o + 1] += x * e + w * c;
    c = u * B[h]; e = u * B[h + 1];
    out[o + 2] += x2 * c - w2 * e; out[o + 3] += x2 * e + w2 * c;
  }
  for (let d = 2 * H2; d < D; d++) { out[d] += u * v[y]; if ((y += a) >= D) y -= D; }
}
/** out += the child's vector turned to its place */
function addTurned(g: Geometry, out: Float32Array, v: Vec, F: Float32Array, B: Float32Array): void {
  for (let h = 0, o = 0; o < 4 * g.H; h += 2, o += 4) {
    const c = F[h], s = F[h + 1], c2 = B[h], s2 = B[h + 1], x = v[o], w = v[o + 1], x2 = v[o + 2], w2 = v[o + 3];
    out[o] += x * c - w * s; out[o + 1] += x * s + w * c; out[o + 2] += x2 * c2 - w2 * s2; out[o + 3] += x2 * s2 + w2 * c2;
  }
  for (let d = 4 * g.H; d < g.D; d++) out[d] += v[d];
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
  for (let i = 0; i < m; i++) { address(g, b, i, i); addPlain(g, h, vecs[b[i]], at2[0], at2[1], rotation(g, i), rotation(g, m - 1 - i), 1); }
  if (g.heads.size >= 1024) g.heads.clear();
  g.heads.set(key, h);
  return h;
}
/** the weight of a gram's N-th occurrence within REACH */
const weight = process.env.SEMA_FORM === "inc" ? (N: number): number => Math.sqrt(N) - Math.sqrt(N - 1) : (N: number): number => 1 / Math.sqrt(N);
/** the last position of every gram: open addressing, emptied by stamp */
let slotKey = new Int32Array(1024), slotAt = new Int32Array(1024), slotEra = new Int32Array(1024), era = 0;
function open(entries: number): void {
  if (slotKey.length < 2 * entries) {
    const size = 1 << (33 - Math.clz32(2 * entries - 1));
    slotKey = new Int32Array(size); slotAt = new Int32Array(size); slotEra = new Int32Array(size); era = 0;
  }
  era++;
}
/** the entry `key` had (-1 when none), now `i` */
function seen(key: number, i: number): number {
  const mask = slotKey.length - 1;
  let h = Math.imul(key ^ key >>> 15, 0x9e3779b1) >>> 12 & mask;
  while (slotEra[h] === era && slotKey[h] !== key) h = h + 1 & mask;
  const p = slotEra[h] === era ? slotAt[h] : -1;
  slotEra[h] = era; slotKey[h] = key; slotAt[h] = i;
  return p;
}
const RUN = STEP, runAt = new Int32Array(RUN), runWeight = new Float64Array(RUN);
/** core and gist of the children's bytes, composed; `st[k].head`/`tail` are the only bytes read */
export function compose(D: number, vecs: Vec[], st: Extent[]): { gist: Vec; core: Vec; head: Uint8Array; tail: Uint8Array; n: number } {
  const g = geometry(D);
  let n = 0, wide = 0;
  for (const s of st) { n += s.n; wide += s.n > 2 * EDGE ? 2 * EDGE : s.n; }
  const core = new Float32Array(D), own = n <= STEP;
  // the borders end to end: text[k] is byte k + skip of the node, `skip` growing inside a long child
  const text = new Uint8Array(wide);
  let at = 0, w = 0, key = 0, ready = 0, first = 0, len = 0;
  const flush = (): void => {
    if (!len) return;
    const into = own ? core : g.scratch.fill(0), left = own ? first : 0, right = own ? n - first - len : 0;
    for (let k = 0; k < len; k++) {
      const x = runAt[k];
      address(g, text, x, K);
      addPlain(g, into, vecs[text[x]], at2[0], at2[1], g.low[left + k], g.low[right + len - 1 - k], runWeight[k]);
    }
    if (!own) addTurned(g, core, into, rotation(g, first), rotation(g, n - first - len));
    len = 0;
  };
  open(wide);
  const pos = new Int32Array(wide), prev = new Int32Array(wide);
  const last = st.length - 1;
  for (let c = 0; c <= last; c++) {
    const s = st[c], m = Math.min(s.n, EDGE), inner = at + K;
    if (s.n > K) addTurned(g, core, s.core!, rotation(g, at), rotation(g, n - at - s.n));
    text.set(s.head!, w);
    const lone = c === 0 && s.n > m; // a long first child: nothing before it, and its far border is read below
    if (lone) { w += m; ready = 0; }
    else for (let j = 0; j < m; j++, w++) {
      key = key << 8 | text[w];
      if (++ready <= K) continue;
      const i = at + j;
      let q = seen(key, w), all = 1, held = 1;
      pos[w] = i; prev[w] = q;
      for (; q >= 0 && i - pos[q] < REACH; q = prev[q]) { all++; if (pos[q] >= inner) held++; }
      if (j < K) { // a joint's unit: no child holds it
        if (len && (first + len !== i || len === RUN)) flush();
        if (!len) first = i;
        runAt[len] = w; runWeight[len++] = weight(all);
      } else if (all > held) { // it counts occurrences on the other side of the joint
        address(g, text, w, K);
        addPlain(g, core, vecs[text[w]], at2[0], at2[1], rotation(g, i), rotation(g, n - 1 - i), weight(all) - weight(held));
      }
    }
    at += s.n;
    if (s.n > m) { // the far border: what lies between is farther than REACH from either joint
      const t = s.tail!, skip = Math.max(0, 2 * EDGE - s.n);
      text.set(t.subarray(skip), w);
      w += EDGE - skip;
      if (skip === 0) ready = 0;
      if (c < last) for (let j = lone ? 0 : skip; j < EDGE; j++) { key = key << 8 | t[j]; if (++ready > K) { const o = w - EDGE + j; pos[o] = at - EDGE + j; prev[o] = seen(key, o); } }
    }
  }
  flush();
  const gist = Float32Array.from(core), m = Math.min(K, n);
  addTurned(g, gist, headOf(g, vecs, text, m), g.low[0], rotation(g, n - m));
  const e = Math.min(n, EDGE);
  return { gist, core, head: text.slice(0, e), tail: text.slice(w - e, w), n };
}
/** the gist of `b` as one row of its bytes */
export function foldBytes(D: number, vecs: Vec[], b: Uint8Array): Vec {
  return compose(D, vecs, Array.from(b, (x) => { const u = Uint8Array.of(x); return { n: 1, head: u, tail: u, vecs }; })).gist;
}
/** the parent's raw gist: a function of the bytes under it */
export function joinRow(D: number, row: Vec[]): Vec {
  const st = row.map((v) => extent.get(v) ?? byteOf.get(v) ?? null);
  let N = 0, vecs: Vec[] | null = null, known = true;
  for (const s of st) { N += s?.n ?? 1; if (!s?.head || (s.n > K && !s.core)) known = false; vecs ??= s?.vecs ?? null; }
  if (known && vecs) {
    const { gist, core, head, tail } = compose(D, vecs, st as Extent[]);
    extent.set(gist, { head, tail, n: N, vecs, core });
    return gist;
  }
  const g = geometry(D), out = new Float32Array(D); let at = 0;
  row.forEach((v, i) => { const n = st[i]?.n ?? 1; addTurned(g, out, v, rotation(g, at), rotation(g, N - at - n)); at += n; });
  extent.set(out, { head: null, tail: null, n: N, vecs });
  return out;
}
