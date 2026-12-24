// kernel.ts — the content fold's inner product, exactly, on the bytes.
//
// position.ts writes a span as a vector whose dot product ESTIMATES `inner`,
// to the order of 1/√D.  The vector proposes; this decides (exact-vs-approximate.md).  Two
// spans meet at every gram they share, of each scale, weighted by how new it is
// on either side and by how far apart the two copies stand.
import { FAR, REACH, SCALES } from "./position.js";
import { DEFAULT_CONFIG } from "./config.js";

const W = DEFAULT_CONFIG.geometry.maxGroup;
/** What two copies of a unit `d` positions apart keep of one another: the mean
 *  of cos(d/λ) over the fold's log-uniform wavelengths, by quadrature. */
const RATES = Array.from(
  { length: 64 },
  (_, h) => 1 / (W * Math.pow(W ** 4, (h + 0.5) / 64)),
);
const KEPT = Float64Array.from({ length: FAR }, (_, d) => {
  let s = 0;
  for (const r of RATES) s += Math.cos(r * d);
  return s / RATES.length;
});

/** A span as the kernel reads it: per scale, where each gram ends and how new
 *  it is there; `mass` is the span's own ‖g‖². */
export interface Content {
  n: number;
  grams: Array<Map<string, number[]>>;
  mass: number;
}

export function contentOf(bytes: Uint8Array): Content {
  const n = bytes.length;
  const grams = SCALES.map((m) => {
    const at = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      // a gram the span's start cuts short is that start, and no gram else
      let key = i < m - 1 ? "^" : "";
      for (let j = Math.max(0, i - m + 1); j <= i; j++) {
        key += String.fromCharCode(bytes[j]);
      }
      let l = at.get(key);
      if (l === undefined) at.set(key, l = []);
      let N = 1;
      for (let t = l.length - 2; t >= 0 && i - l[t] < REACH; t -= 2) N++;
      l.push(i, 1 / N);
    }
    return at;
  });
  const c: Content = { n, grams, mass: 0 };
  c.mass = inner(c, c);
  return c;
}

/** Σ of the weights two lists of places share, the second moved by `shift`.
 *  Past the longest wavelength nothing is kept, so a place meets a window of
 *  the other list and a long repetitive span costs its length. */
function pairs(l: number[], r: number[], shift: number): number {
  let sum = 0, from = 0;
  for (let i = 0; i < l.length; i += 2) {
    const at = l[i] - shift;
    while (from < r.length && r[from] <= at - FAR) from += 2;
    for (let j = from; j < r.length && r[j] < at + FAR; j += 2) {
      sum += l[i + 1] * r[j + 1] * KEPT[Math.abs(at - r[j])];
    }
  }
  return sum;
}

/** ⟨g(x), g(y)⟩. */
export function inner(x: Content, y: Content): number {
  let sum = 0;
  for (let s = 0; s < SCALES.length; s++) {
    const swap = x.grams[s].size > y.grams[s].size;
    const [a, b] = swap ? [y, x] : [x, y];
    for (const [gram, l] of a.grams[s]) {
      const r = b.grams[s].get(gram);
      if (r === undefined) continue;
      sum += (pairs(l, r, 0) + pairs(l, r, a.n - b.n)) / 2;
    }
  }
  return sum / SCALES.length;
}

/** The cosine of two spans. */
export function likeness(x: Content, y: Content): number {
  const m = x.mass * y.mass;
  return m > 0 ? inner(x, y) / Math.sqrt(m) : 0;
}
