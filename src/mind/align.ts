// align.ts — the runs two byte strings share, and what they say as one.

import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
import {
  clipped,
  type Span,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import { bytesEqual, indexOf, latin1, sharedEnds } from "../bytes.js";
import { contentOf } from "../kernel.js";
import { survives } from "./evidence.js";

/** The response canonicalizer's reading of `bytes` when it keeps every offset
 *  — so a window found in the canonical bytes sits at the same place in the
 *  asker's.  Text canon is offset-preserving on ASCII without interior
 *  whitespace runs; where a stretch is not, that stretch is read raw and only a
 *  variant window of its own does not match: the bytes are halved until what
 *  moves the offsets stands alone, and the reading is kept only where it is the
 *  same content (one canonical form). */
export function offsetCanon(ctx: MindContext, bytes: Uint8Array): Uint8Array {
  const { canon } = ctx;
  if (canon === null) return bytes;
  const whole = canon(bytes);
  if (whole.length === bytes.length) return whole;
  const out = bytes.slice();
  const read = (s: number, e: number): void => {
    const c = canon(bytes.subarray(s, e));
    if (c.length === e - s) out.set(c, s);
    else if (e - s > 1) {
      const mid = (s + e) >> 1;
      read(s, mid);
      read(mid, e);
    }
  };
  const mid = bytes.length >> 1;
  read(0, mid);
  read(mid, bytes.length);
  return bytesEqual(canon(out), whole) ? out : bytes;
}

/** Where a continuation's answer lies past what every other instance's
 *  continuation shares with it at its two ends (the frame), as the lengths
 *  `[before, after]` to cut — or null when less than one window is left.
 *  A shared end shorter than `floor` is no frame: between two answers a
 *  letter shared by chance (`…way.`, `…bury.`) stays theirs. */
export function pastShared(
  a: Uint8Array,
  others: Uint8Array[],
  W: number,
  floor = W,
): [number, number] | null {
  let pre = a.length, suf = a.length;
  for (const o of others) {
    const [i, j] = sharedEnds(a, o);
    pre = Math.min(pre, i);
    suf = Math.min(suf, j);
  }
  if (pre < floor) pre = 0;
  if (suf < floor) suf = 0;
  return pre + suf < a.length && a.length - pre - suf >= W ? [pre, suf] : null;
}

/** How much every one of `all` opens with, and closes with, alike. */
export function endsOfAll(all: readonly Uint8Array[]): [number, number] {
  const [first, ...rest] = all;
  return rest.reduce(([open, close]: [number, number], o) => {
    const [a, b] = sharedEnds(first, o);
    return [Math.min(open, a), Math.min(close, b)];
  }, [first.length, first.length]);
}

/** The longest run that every one of `all` holds strictly inside itself, at
 *  least one window long, and where each does; null when there is none. */
export function innerRunOfAll(
  all: readonly Uint8Array[],
  W: number,
): { at: number[]; length: number } | null {
  const [first, ...rest] = all;
  // How long a run from each place every one read so far holds.
  const reach = new Array<number>(first.length).fill(first.length);
  for (const other of rest) {
    const held = new Array<number>(first.length).fill(0);
    for (const [a, , n] of sharedRuns(first, other, W)) {
      for (let k = 0; k < n; k++) held[a + k] = Math.max(held[a + k], n - k);
    }
    for (const [i, n] of held.entries()) reach[i] = Math.min(reach[i], n);
  }
  const length = Math.max(...reach);
  if (length < W) return null;
  const from = reach.indexOf(length);
  const run = first.subarray(from, from + length);
  return { at: all.map((bytes) => indexOf(bytes, run, 1)), length };
}

/** The runs two slots share strictly inside both — where a slot holding two
 *  things may part — as `[at in a, at in b, length]`, each at least one window
 *  long and as long as it can be there, longest first (earliest on a tie). */
export function sharedRuns(
  a: Uint8Array,
  b: Uint8Array,
  W: number,
): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  let prev = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] !== b[j - 1]) continue;
      const n = cur[j] = prev[j - 1] + 1;
      const ai = i - n, bj = j - n;
      // The longest strictly-inside run ending here; it is the whole run when
      // the next bytes differ, or would reach the end of a slot.
      if (
        n >= W && ai > 0 && bj > 0 && i < a.length && j < b.length &&
        (i + 1 === a.length || j + 1 === b.length || a[i] !== b[j])
      ) out.push([ai, bj, n]);
    }
    prev = cur;
  }
  return out.sort((x, y) => y[2] - x[2] || x[0] - y[0] || x[1] - y[1]);
}

/** Where a stream writes each of its grams of one length: kept as long as the
 *  stream is, which one question reads against many forms. */
const SEEDS = new LifeMemo<Map<number, Map<string, number[]>>>(() => new Map());

function seedsOf(query: Uint8Array, quantum: number): Map<string, number[]> {
  const kept = SEEDS.of(query);
  let seeds = kept.get(quantum);
  if (seeds !== undefined) return seeds;
  kept.set(quantum, seeds = new Map());
  for (let i = 0; i + quantum <= query.length; i++) {
    const gram = latin1(query, i, i + quantum);
    const bucket = seeds.get(gram);
    if (bucket === undefined) seeds.set(gram, [i]);
    else bucket.push(i);
  }
  return seeds;
}

/** Every maximal stretch the two streams share, longest first, by
 *  seed-and-extend over windows of `space.maxGroup`. */
export function sharedStretches(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
): Array<{ qs: number; qe: number; cs: number; len: number }> {
  if (ctx.meter) {
    ctx.meter.alignments++;
    // The alignment family's honest unit: the seed index is O(|query|) but
    // the run extension is O(|query|·|ct|) in the worst case, and a weave
    // that starts scanning conversation-length contexts shows up HERE long
    // before it shows up in a call count.
    ctx.meter.alignCells += query.length * ct.length;
  }
  // Seeded at W, not at the W − 1 the write side also interns: that floor lets a
  // LOOKUP reach a form cut elsewhere, while two streams compared byte by byte
  // agree on three bytes by chance.
  const quantum = Math.min(ctx.space.maxGroup, ct.length);
  if (quantum < 1 || query.length < quantum) return [];
  const seeds = seedsOf(query, quantum);
  const found: Array<{ qs: number; qe: number; cs: number; len: number }> = [];
  for (let j = 0; j + quantum <= ct.length; j++) {
    const bucket = seeds.get(latin1(ct, j, j + quantum));
    if (bucket === undefined) continue;
    for (const i of bucket) {
      if (i > 0 && j > 0 && query[i - 1] === ct[j - 1]) continue;
      let len = quantum;
      while (
        i + len < query.length && j + len < ct.length &&
        query[i + len] === ct[j + len]
      ) len++;
      found.push({ qs: i, qe: i + len, cs: j, len });
    }
  }
  return found.sort((a, b) => b.len - a.len);
}

/** The longest stretch two streams share, or null when they share none. */
export function longestRun(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
): { qs: number; qe: number; cs: number } | null {
  return sharedStretches(ctx, query, ct)[0] ?? null;
}

/** The runs two streams share in ONE order: the longest stretch they share, of
 *  those as long the one the query says most by (`says`, else the first), and the
 *  same of what stands before it on both sides and of what stands after.  A
 *  stretch that reaches into one already kept is cut there, not dropped: two
 *  parts often share the byte they meet at. */
export function orderedRuns(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
  says: (run: Span) => number = () => 0,
): Array<{ qs: number; qe: number; cs: number }> {
  type Stretch = { qs: number; cs: number; len: number };
  const runs: Array<{ qs: number; qe: number; cs: number }> = [];
  const least = Math.min(ctx.space.maxGroup, ct.length);
  const said = ({ qs, len }: Stretch): number => says([qs, qs + len]);
  /** Where the query writes a run of the other that it writes several times: of
   *  those before `end`, the one the next run of the other stands nearest after;
   *  the first, where nothing tells. */
  const nearest = (
    all: readonly Stretch[],
    { qs, cs, len }: Stretch,
    end: number,
  ): number => {
    let at = qs, least = Infinity;
    for (const same of all) {
      if (same.cs > cs || same.cs + same.len < cs + len) continue;
      const from = same.qs + cs - same.cs;
      if (from < qs || from + len > end) continue;
      for (const next of all) {
        // One that reaches into the run is cut there.
        const cut = Math.max(0, from + len - next.qs, cs + len - next.cs);
        const gap = next.qs + cut - from - len;
        if (cut < next.len && gap < least) [at, least] = [from, gap];
      }
    }
    return at;
  };
  /** The runs of one part of both, `all` the longest first and, of those as
   *  long, the first of the query first.  A stretch the query writes several
   *  times stands where what the other goes on to is nearest ({@link nearest}).
   *  What stands before a run is read inside and what stands after it next, so a
   *  stretch that ends before the part is done with. */
  const within = (
    all: readonly Stretch[],
    [q0, q1]: [number, number],
    [c0, c1]: [number, number],
  ): void => {
    let done = 0;
    while (Math.min(q1 - q0, c1 - c0) >= least) {
      let best: Stretch | null = null;
      for (let i = done; i < all.length; i++) {
        const { qs, cs, len } = all[i];
        // Cut to the part a stretch only shortens.
        if (best !== null && len < best.len) break;
        if (qs + len - q0 < least || cs + len - c0 < least) {
          if (i === done) done++;
          continue;
        }
        const from = Math.max(0, q0 - qs, c0 - cs);
        const cut: number = Math.min(len, q1 - qs, c1 - cs) - from;
        if (cut < least) continue;
        const run = { qs: qs + from, cs: cs + from, len: cut };
        if (
          best === null ||
          (cut - best.len || said(run) - said(best) || best.qs - run.qs) > 0
        ) best = run;
      }
      if (best === null) return;
      const { cs, len } = best;
      const qs = nearest(all, best, q1);
      if (Math.min(qs - q0, cs - c0) >= least) {
        within(
          all.slice(done).filter((r) => r.qs < qs && r.cs < cs),
          [q0, qs],
          [c0, cs],
        );
      }
      runs.push({ qs, qe: qs + len, cs });
      [q0, c0] = [qs + len, cs + len];
    }
  };
  within(
    sharedStretches(ctx, query, ct)
      .sort((a, b) => b.len - a.len || a.qs - b.qs),
    [0, query.length],
    [0, ct.length],
  );
  return runs;
}

/** WHAT OF THE `parts` OF `bytes` THE `products` HAVE NOT SAID.  The longest run of
 *  any is laid first, whatever order they came in, and each says each of its bytes
 *  once: `The mother of X is Y.` says the one `mother` of `the mother of the mother
 *  of X`, and nothing of the `father` in `the father of the mother of X`. */
export function unspoken(
  ctx: MindContext,
  bytes: Uint8Array,
  products: readonly Uint8Array[],
  parts: readonly Span[] = [[0, bytes.length]],
): Span[] {
  const W = ctx.space.maxGroup;
  const runs = products.flatMap((product) => {
    const said = offsetCanon(ctx, product);
    const own = { free: [[0, said.length]] as Span[], length: said.length };
    return sharedStretches(ctx, bytes, said).map((run) => ({ ...run, own }));
  }).sort((a, b) => b.len - a.len);
  return runs.reduce((left: Span[], { qs, cs, len, own }) => {
    const by = qs - cs;
    const open = left.map(([s, e]): Span => [s - by, e - by]);
    const said = clipped(clipped([[cs, cs + len]], own.free), open)
      .filter(([s, e]) => e - s >= W);
    own.free = clipped(own.free, unexplainedSpans(own.length, said));
    return clipped(
      left,
      unexplainedSpans(bytes.length, said.map(([s, e]) => [s + by, e + by])),
    );
  }, [...parts]);
}

/** WHETHER ONE FORM IS THE OTHER WRITTEN DIFFERENTLY: laid on one another in one
 *  order, each writes all of the other but the damage a form tolerates
 *  ({@link survives}), the reading by which a question writes a stored form. */
export function isWrittenAs(
  ctx: MindContext,
  a: Uint8Array,
  b: Uint8Array,
): boolean {
  const [open, close] = sharedEnds(a, b);
  const [inA, inB] = [a, b].map((x) => x.subarray(open, x.length - close));
  const runs = orderedRuns(ctx, inA, inB);
  const said = (x: Uint8Array, at: (r: typeof runs[0]) => number): Span[] =>
    unionSpans([
      [0, open],
      ...runs.map((r): Span => [open + at(r), open + at(r) + r.qe - r.qs]),
      [x.length - close, x.length],
    ].filter(([s, e]) => e > s) as Span[]);
  const W = ctx.space.maxGroup;
  return survives(W, contentOf(a), [[0, a.length]], said(a, (r) => r.qs), 0) &&
    survives(W, contentOf(b), [[0, b.length]], said(b, (r) => r.cs), 0);
}
