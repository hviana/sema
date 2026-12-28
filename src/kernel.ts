// kernel.ts — the content fold's inner product, exactly, on the bytes.
//
// position.ts writes a span as a vector whose dot product ESTIMATES `inner`: to
// the order of 1/√D, to what neighbouring atoms resemble, and to what copies
// `FAR` apart still keep of one another, which is nothing here.  The vector
// proposes; this decides (exact-vs-approximate.md).  Two spans meet at every
// gram they share, of each scale, weighted by how new it is on either side and
// by how far apart the two copies stand.
import { FAR, REACH, SCALES } from "./position.js";
import { DEFAULT_CONFIG } from "./config.js";
import { LifeMemo } from "./memo.js";

const W = DEFAULT_CONFIG.geometry.maxGroup;
/** What two copies of a unit `d` positions apart keep of one another: the mean
 *  of cos(d/λ) over the fold's log-uniform wavelengths.  It is 1 at 0 and falls
 *  by (cos(d/W) − cos(d/FAR)) / (d · ln(FAR/W)), summed here by Simpson's rule,
 *  whose error a unit step leaves below 1e-6. */
const KEPT = (() => {
  const falls = (d: number): number =>
    d === 0
      ? 0
      : (Math.cos(d / W) - Math.cos(d / FAR)) / (d * Math.log(FAR / W));
  const kept = new Float64Array(FAR);
  kept[0] = 1;
  for (let d = 1; d < FAR; d++) {
    kept[d] = kept[d - 1] +
      (falls(d - 1) + 4 * falls(d - 0.5) + falls(d)) / 6;
  }
  return kept;
})();

/** Opens the key of a gram its span cut short: no byte. */
const CUT = "\u0100";
/** A gram's name: the number its bytes write where a double holds it exactly,
 *  else its bytes. */
type Gram = number | string;
/** The longest gram a double names. */
const NAMED = 6;

/** A span as the kernel reads it: per scale, where each gram ends and how new
 *  it is there; `mass` is its {@link inner} product with itself. */
export interface Content {
  n: number;
  grams: Array<Map<Gram, number[]>>;
  mass: number;
  /** Its own magnitude over its whole grams. */
  own: number;
}

/** What a content holds in memory, in bytes: per scale, at most one gram a byte
 *  — its name, its map entry and its list of places. */
export const contentSize = (c: Content): number =>
  c.n * SCALES.length * GRAM_BYTES;
const GRAM_BYTES = 110;

export function contentOf(bytes: Uint8Array): Content {
  const n = bytes.length;
  const grams = SCALES.map((m) => {
    const at = new Map<Gram, number[]>();
    for (let i = 0; i < n; i++) {
      // a gram the span's start cuts short is that start, and no gram else
      const whole = i >= m - 1;
      let key: Gram = !whole ? CUT : m <= NAMED ? 0 : "";
      for (let j = whole ? i - m + 1 : 0; j <= i; j++) {
        key = typeof key === "number"
          ? key * 256 + bytes[j]
          : key + String.fromCharCode(bytes[j]);
      }
      const l = at.get(key);
      // Most grams stand in one place, and an empty list that is pushed to sets
      // seventeen aside.
      if (l === undefined) at.set(key, [i, 1]);
      else l.push(i, 0);
    }
    for (const l of at.values()) {
      if (l.length === 2) continue; // new where it stands alone
      const next = novelty();
      for (let i = 0; i < l.length; i += 2) l[i + 1] = next(l[i]);
    }
    return at;
  });
  const c: Content = { n, grams, mass: 0, own: 0 };
  c.own = innerAt(c, c, 0);
  // Each gram the start cuts short is new, and meets itself alone.
  const cut = SCALES.reduce((sum, m) => sum + Math.min(m - 1, n), 0);
  c.mass = (c.own + cut) / SCALES.length;
  return c;
}

/** Places one step apart that weigh the same. */
interface Run {
  from: number;
  step: number;
  count: number;
  weight: number;
  /** What a copy of them keeps, summed over every distance of the step up to
   *  each: `sums[d] = KEPT[d] + KEPT[d − step] + …`. */
  sums: Float64Array;
}
const SUMS: Float64Array[] = [];
function sumsOf(step: number): Float64Array {
  if (SUMS[step] === undefined) {
    const sums = SUMS[step] = KEPT.slice();
    for (let d = step; d < FAR; d++) sums[d] += sums[d - step];
  }
  return SUMS[step];
}

/** The runs of a list long enough to be a repetition's, or null.  Past REACH a
 *  periodic gram weighs the same at every place, so they are few however long
 *  the span is; steps go up to REACH, past which nothing is a repeat. */
const RUNS = new LifeMemo<Run[]>();
/** Fewer places than this are met one by one, to the same sum. */
const FEW = W ** 3;
const runsOf = (places: number[]): Run[] | null =>
  places.length < 2 * FEW ? null : RUNS.of(places, () => split(places));
function split(places: number[]): Run[] {
  const runs: Run[] = [];
  for (let i = 0; i < places.length;) {
    const from = places[i], weight = places[i + 1];
    const step = i + 2 < places.length ? places[i + 2] - from : 1;
    let j = i + 2;
    while (
      step < REACH && j < places.length && places[j + 1] === weight &&
      places[j] - places[j - 2] === step
    ) j += 2;
    const count = (j - i) / 2, by = count > 1 ? step : 1;
    runs.push({ from, step: by, count, weight, sums: sumsOf(by) });
    i = j;
  }
  return runs;
}

const lastOf = (r: Run): number => r.from + (r.count - 1) * r.step;

/** What a run says at `at`: its weight, by what is kept of each of its places
 *  from there. */
function keptOf(run: Run, at: number): number {
  const { from, step, count, weight, sums } = run;
  if (count === 1) {
    const d = Math.abs(at - from);
    return d < FAR ? weight * KEPT[d] : 0;
  }
  /** Over the distances `near`, `near + step` … up to `far`. */
  const over = (near: number, far: number): number => {
    if (near >= FAR) return 0;
    if (far >= FAR) far -= Math.ceil((far - FAR + 1) / step) * step;
    return sums[far] - (near >= step ? sums[near - step] : 0);
  };
  const last = lastOf(run);
  if (at >= last) return weight * over(at - last, at - from);
  if (at < from) return weight * over(from - at, last - at);
  const before = (at - from) % step;
  return weight * (over(before, at - from) + over(step - before, last - at));
}

/** Σ of the weights two lists of places share, the second moved by `shift`.
 *  Past the longest wavelength nothing is kept, so a place meets a window of
 *  the other list — and of a repetition, its few runs. */
function pairs(l: number[], r: number[], shift: number): number {
  const runs = runsOf(r);
  let sum = 0, from = 0;
  for (let i = 0; i < l.length; i += 2) {
    const at = l[i] - shift;
    let said = 0;
    if (runs !== null) {
      while (from < runs.length && lastOf(runs[from]) <= at - FAR) from++;
      for (let j = from; j < runs.length && runs[j].from < at + FAR; j++) {
        said += keptOf(runs[j], at);
      }
    } else {
      while (from < r.length && r[from] <= at - FAR) from += 2;
      for (let j = from; j < r.length && r[j] < at + FAR; j += 2) {
        said += r[j + 1] * KEPT[Math.abs(at - r[j])];
      }
    }
    sum += l[i + 1] * said;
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

/** Whether a gram stands whole inside its span; a cut-short one is the start of
 *  that span, and says nothing of what a stretch of it would hold. */
const isWhole = (gram: Gram): boolean =>
  typeof gram === "number" || !gram.startsWith(CUT);

/** ⟨g(x), T_shift g(y)⟩ over the grams that stand whole in both. */
function innerAt(x: Content, y: Content, shift: number): number {
  let sum = 0;
  for (const [s, grams] of x.grams.entries()) {
    let at = 0;
    for (const [gram, l] of grams) {
      const r = isWhole(gram) ? y.grams[s].get(gram) : undefined;
      if (r !== undefined) at += pairs(l, r, shift);
    }
    sum += at;
  }
  return sum;
}

/** WHAT TWO SPANS SAY TOGETHER, when either may stand anywhere in the other: the
 *  transported product at the shift it is largest at, of the few most new grams
 *  agree on.  A repeat proposes no place of its own, so a span of a period the
 *  fold sees as one costs its length. */
export function placed(x: Content, y: Content): number {
  const votes = new Map<number, number>();
  for (let s = 0; s < SCALES.length; s++) {
    for (const [gram, l] of x.grams[s]) {
      const r = isWhole(gram) ? y.grams[s].get(gram) : undefined;
      if (r === undefined) continue;
      for (let i = 0; i < l.length; i += 2) {
        if (l[i + 1] < 1) continue;
        for (let j = 0; j < r.length; j += 2) {
          if (r[j + 1] < 1) continue;
          const at = l[i] - r[j];
          votes.set(at, (votes.get(at) ?? 0) + 1);
        }
      }
    }
  }
  const shifts = [...votes].sort((a, b) =>
    b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]) || a[0] - b[0]
  ).slice(0, W);
  return Math.max(0, ...shifts.map(([shift]) => innerAt(x, y, shift)));
}

/** HOW MUCH OF EACH OF TWO SPANS THE OTHER HOLDS, 0 to 1, wherever the one
 *  stands in the other. */
export function shares(x: Content, y: Content): [number, number] {
  const said = placed(x, y);
  return [x, y].map((c) => {
    return c.own > 0 ? Math.min(1, said / c.own) : 0;
  }) as [number, number];
}

/** What a window adds to what stands before it: a new gram a scale for each of
 *  its symbols.  Less tells no two readings apart. */
export const WINDOW_MASS = W * SCALES.length;

/** WHAT STANDS ON `parts` OF A SPAN, and what of it survives where another span
 *  writes the runs `said`: `held`, the novelty of the whole grams that touch the
 *  parts and that one run writes, and `owed`, what `left` leaves of all that
 *  touch them, by how many of a gram's symbols are inside.
 *
 *  Novelty, 1/N a gram, counts GRAMS and not bytes: two parts of a span hold less
 *  than the span, which has besides them the grams that stand on where they meet
 *  (fold-contract.md), and more, where one repeats the other.  So what is held
 *  and what is lost are no two parts: the lost is what the whole adds to the
 *  held, and the held is as new as it is among what is held, whichever repeat of
 *  it that is.  The magnitude ‖g‖², whose repeats meet in pairs, weighs a whole
 *  span ({@link inner}).
 *
 *  Of a gram that goes past the parts only its piece of them is judged: where
 *  that is written and the rest not, it counts for neither.  One pass over the
 *  span, however many the parts and the runs. */
export function standing(
  x: Content,
  parts: ReadonlyArray<readonly [number, number]>,
  said: ReadonlyArray<readonly [number, number]>,
  left: (inside: number) => number = () => 1,
): { held: number; owed: number } {
  const on = new Uint8Array(x.n), run = new Int32Array(x.n);
  for (const [a, b] of parts) on.fill(1, a, b);
  said.forEach(([a, b], r) => run.fill(r + 1, a, b));
  let held = 0, owed = 0;
  x.grams.forEach((grams, s) => {
    const m = SCALES[s],
      leaves = Array.from({ length: m + 1 }, (_, k) => left(k));
    for (const [gram, places] of grams) {
      if (!isWhole(gram)) continue;
      const [all, kept] = places.length === 2
        ? [alone, alone]
        : [novelty(), novelty()];
      for (let i = 0; i < places.length; i += 2) {
        const to = places[i], from = to + 1 - m;
        let inside = 0, first = 0, last = 0;
        for (let k = from; k <= to; k++) {
          if (on[k] === 0) continue;
          if (inside++ === 0) first = k;
          last = k;
        }
        if (inside === 0) continue;
        const r = run[first], written = r > 0 && r === run[last];
        const whole = written && r === run[from] && r === run[to];
        if (written && !whole) continue;
        if (whole) held += kept(to);
        owed += leaves[inside] * all(to);
      }
    }
  });
  return { held, owed };
}

/** What one gram is of a span of `length` bytes: two contents that hold it alike
 *  to within that are told apart by a coincidence. */
export function gramShare(length: number): number {
  return 1 / (SCALES.length * Math.max(1, length));
}

/** WHAT `said` HOLDS OF A SPAN, or of some `parts` of it, AND WHAT THE REST OF
 *  THEM ADDS TO IT: the novelty of the grams whole in one of its runs, and that
 *  of those whole in one run of the rest, where a repeat of what is said counts
 *  for as little as any repeat.  What stands where the two meet is of neither. */
export function contrast(
  x: Content,
  said: ReadonlyArray<readonly [number, number]>,
  parts: ReadonlyArray<readonly [number, number]> = [[0, x.n]],
): [number, number] {
  const run = new Int32Array(x.n + 1);
  // The runs of the rest, each its own, below 0; what is of no part is 0.
  for (const [a, b] of parts) run.fill(-1, a, b);
  said.forEach(([a, b], r) => run.fill(r + 1, a, b));
  for (let i = 0; i < x.n; i++) {
    if (run[i] < 0) run[i] = i > 0 && run[i - 1] < 0 ? run[i - 1] : -1 - i;
  }
  const ends = new Int32Array(x.n + 1);
  for (let i = x.n - 1; i >= 0; i--) {
    ends[i] = run[i] === run[i + 1] ? ends[i + 1] : i;
  }
  let held = 0, adds = 0;
  x.grams.forEach((grams, s) => {
    const m = SCALES[s];
    for (const [gram, places] of grams) {
      if (!isWhole(gram)) continue;
      if (places.length === 2) {
        const to = places[0], from = to + 1 - m;
        if (ends[from] < to || run[from] === 0) continue;
        if (run[from] > 0) held++;
        else adds++;
        continue;
      }
      const kept: number[] = [], rest: number[] = [];
      for (let i = 0; i < places.length; i += 2) {
        const to = places[i], from = to + 1 - m;
        if (ends[from] < to || run[from] === 0) continue;
        (run[from] > 0 ? kept : rest).push(to);
      }
      const [first, then] = [novelty(), novelty()];
      for (const to of kept) held += first(to);
      let k = 0, near = 0;
      for (const to of rest) {
        while (k < kept.length && kept[k] < to + REACH) k++;
        while (near < k && kept[near] <= to - REACH) near++;
        adds += 1 / (1 / then(to) + k - near);
      }
    }
  });
  return [held, adds];
}

/** What stretches of a span say, apart: the novelty of the grams whole in one of
 *  them, as new as each is in the span. */
export type Says = (parts: ReadonlyArray<readonly [number, number]>) => number;
/** One pass over the span, and each stretch is read in a step. */
export function saysOf(x: Content): Says {
  const upTo = x.grams.map((grams, s) => {
    const sums = new Float64Array(x.n + 1);
    for (const [gram, places] of grams) {
      if (!isWhole(gram)) continue;
      for (let i = 0; i < places.length; i += 2) {
        sums[places[i] + 1] = places[i + 1];
      }
    }
    for (let i = 1; i <= x.n; i++) sums[i] += sums[i - 1];
    return { from: SCALES[s] - 1, sums };
  });
  return (parts) =>
    parts.reduce((all, [a, b]) =>
      upTo.reduce(
        (sum, { from, sums }) =>
          b - a > from ? sum + sums[b] - sums[a + from] : sum,
        all,
      ), 0);
}

/** What each next stretch says that none before it did: a gram whole in two of
 *  them is said once, one that only two together hold by neither. */
export function saidOnce(
  says: Says,
): (part: readonly [number, number]) => number {
  // In order, none inside another: a gram whole in several is whole in what each
  // two neighbours share.
  const read: Array<readonly [number, number]> = [];
  const both = (
    [a, b]: readonly [number, number],
    [c, d]: readonly [number, number],
  ): [number, number] => [Math.max(a, c), Math.min(b, d)];
  return (part) => {
    let from = read.findIndex((r) => r[1] > part[0]);
    if (from < 0) from = read.length;
    let to = from;
    const held: Array<[number, number]> = [];
    const twice: Array<[number, number]> = [];
    for (; to < read.length && read[to][0] < part[1]; to++) {
      const here = both(read[to], part);
      if (held.length > 0) twice.push(both(held[held.length - 1], here));
      held.push(here);
    }
    const said = says([part]) - says(held) + says(twice);
    while (from < to && read[from][0] < part[0]) from++;
    while (to > from && read[to - 1][1] > part[1]) to--;
    const inside = from > 0 && read[from - 1][1] >= part[1] ||
      to < read.length && read[to][0] <= part[0];
    if (!inside) read.splice(from, to - from, part);
    return said;
  };
}

/** How new each next occurrence of a gram is: 1/N of those within reach. */
function novelty(): (at: number) => number {
  const seen: number[] = [];
  let near = 0;
  return (at) => {
    while (near < seen.length && at - seen[near] >= REACH) near++;
    seen.push(at);
    return 1 / (seen.length - near);
  };
}

/** {@link novelty} of a gram that stands in one place. */
const alone = (): number => 1;

/** WHAT TWO SPANS EXPLAIN OF ONE ANOTHER, 0 to 1: the one share times the other.
 *  Where they stand in place it is the square of their cosine over whole grams;
 *  {@link likeness} counts the grams their ends cut short too. */
export function mutual(x: Content, y: Content): number {
  const [ofX, ofY] = shares(x, y);
  return ofX * ofY;
}

/** The cosine of two spans. */
export function likeness(x: Content, y: Content): number {
  const m = x.mass * y.mass;
  return m > 0 ? inner(x, y) / Math.sqrt(m) : 0;
}
