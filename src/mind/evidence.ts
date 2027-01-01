// evidence.ts — what of a stored form the material at hand WITNESSES.
//
// A stored form is WITNESSED by some material when every one of its bytes lies
// inside a W-window that occurs literally in that material — in any order, at
// any place.  It is the order-free reading of correspondence (`alignRuns` is
// its run-producing sibling, `junctionContainers(…, unordered)` its
// container-finding one): a learnt form is evidenced by bytes that hold all of
// its windows, whichever way the asker happened to arrange them.
//
// The material is a LIST of sources because what a derivation has at hand is
// more than the question: the node it stands on is material too.  A trained
// question `Edmond T. Gréville place of death` is in neither the asker's
// `Where was the place of death of the director of film Beat Girl?` nor the
// fact `The director of Beat Girl is Edmond T. Gréville.` the first hop reached
// — and both together hold every byte of it.  The witness records which source
// held each window, so a consumer can tell the question's share (what the asker
// SAID about the form) from what the derivation itself brought.
//
// Exact, deterministic and linear: one window index per source, one probe per
// window of the form.  Below one window a byte agreement is chance (the floor
// the site test draws too), so a form shorter than W
// is never witnessed.
//
// Layering: bytes, the kernel and the span algebra only — importable from
// every module that reads the store.

import { latin1 } from "../bytes.js";
import { DAMAGE, damageLeaves } from "../geometry.js";
import {
  type Content,
  contentOf,
  contrast,
  saidOnce,
  type Says,
  saysOf,
  standing,
} from "../kernel.js";
import { LifeMemo } from "../memo.js";
import {
  clipped,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";

/** Where each W-window of one source, or of some `parts` of it, first occurs.
 *  Built once per source and reused across every form asked against it. */
export type WindowIndex = Map<string, number>;

export function windowIndex(
  bytes: Uint8Array,
  W: number,
  parts: readonly Span[] = [[0, bytes.length]],
): WindowIndex {
  const index: WindowIndex = new Map();
  for (const [s, e] of parts) {
    for (let o = s; o + W <= e; o++) {
      const key = latin1(bytes, o, o + W);
      if (!index.has(key)) index.set(key, o);
    }
  }
  return index;
}

/** The windows of `index` (over `bytes`) that `spoken` does not hold — what
 *  of the question no product of the derivation has restated yet.  The keys
 *  keep their positions in `bytes`, so a witnessing span still names the
 *  asker's bytes. */
export function unspoken(
  index: WindowIndex,
  spoken: ReadonlyArray<WindowIndex>,
): WindowIndex {
  const out: WindowIndex = new Map();
  for (const [key, at] of index) {
    if (!spoken.some((s) => s.has(key))) out.set(key, at);
  }
  return out;
}

/** The spans of `bytes` whose windows `index` holds. */
export function indexedSpans(
  bytes: Uint8Array,
  index: WindowIndex,
  W: number,
): Array<[number, number]> {
  const held: Array<[number, number]> = [];
  for (let o = 0; o + W <= bytes.length; o++) {
    if (index.has(latin1(bytes, o, o + W))) held.push([o, o + W]);
  }
  return unionSpans(held);
}

/** How a form is witnessed by a list of sources. */
export interface Witnessing {
  /** Every byte of the form lies in a window some source holds. */
  complete: boolean;
  /** The windows SOURCE 0 alone supplied — windows no later source holds — as
   *  merged spans of source 0.  With the question as source 0, this is what the
   *  asker said about the form that the derivation did not already have, and
   *  weighs by what they say ({@link saysIn}). */
  spans: Array<[number, number]>;
  /** The form's own bytes no source witnesses, as merged spans of the FORM —
   *  empty exactly when `complete`.  ONE residue span is the shape of a
   *  co-instance: the same frame around a different filler (`When was Peter
   *  Jackson born?` read against `When was the director of film Jinpa
   *  born?` leaves `Peter Jackson`). */
  residue: Array<[number, number]>;
}

/** Witness `form` against `sources` (their window indexes, same order).  A
 *  window is credited to the LAST source holding it — so source 0 is credited
 *  only with what nothing else at hand supplies. */
export function witness(
  form: Uint8Array,
  indexes: ReadonlyArray<WindowIndex>,
  W: number,
): Witnessing {
  if (form.length < W || indexes.length === 0) {
    return {
      complete: false,
      spans: [],
      residue: form.length > 0 ? [[0, form.length]] : [],
    };
  }
  const covered: Array<[number, number]> = [];
  const own: Array<[number, number]> = [];
  for (let o = 0; o + W <= form.length; o++) {
    const key = latin1(form, o, o + W);
    let at = -1;
    let from = -1;
    for (let s = indexes.length - 1; s >= 0; s--) {
      const p = indexes[s].get(key);
      if (p !== undefined) {
        at = p;
        from = s;
        break;
      }
    }
    if (from < 0) continue;
    covered.push([o, o + W]);
    if (from === 0) own.push([at, at + W]);
  }
  const residue = unexplainedSpans(form.length, covered);
  return { complete: residue.length === 0, spans: unionSpans(own), residue };
}

/** What readings of a stream say for one thing, each a weight spread over what its
 *  parts say. */
export interface Reading {
  parts: ReadonlyArray<readonly [number, number]>;
  weight: number;
}

/** WHAT READINGS OF A STREAM ADD UP TO.  What it says is evidence once: each gram
 *  counts by the reading that weighs it most.  So a further reading never takes
 *  any away, and neither the order of them nor the cut they came from tells: what
 *  `spoken`, the places something else already stands on, says is nobody's here. */
export function evidenceOf(
  says: Says,
  readings: readonly Reading[],
  spoken: Reading["parts"] = [],
): number {
  const over = (next: ReturnType<typeof saidOnce>, parts: Reading["parts"]) =>
    parts.reduce((sum, part) => sum + next(part), 0);
  const next = saidOnce(says);
  over(next, spoken);
  return readings.map(({ parts, weight }) => {
    const said = over(saidOnce(says), parts);
    return { parts, each: said > 0 ? weight / said : 0 };
  }).sort((a, b) => b.each - a.each)
    .reduce((sum, { parts, each }) => sum + each * over(next, parts), 0);
}

const SAYS = new LifeMemo<Says>();

/** WHAT PARTS OF A STREAM SAY, the one measure by which two readings of it are
 *  compared: the novelty of the grams whole in one of them ({@link saysOf}).  A
 *  long part every gram of which came before says less than a short new one. */
export function saysIn(
  bytes: Uint8Array,
): (parts: ReadonlyArray<readonly [number, number]>) => number {
  const says = SAYS.of(bytes, () => saysOf(contentOf(bytes)));
  // Two readings of the same grams differ by no rounding.
  return (parts) => Math.fround(says(parts));
}

/** WHETHER `said` EXPLAINS MOST OF A STREAM: what it holds against what the rest
 *  adds to it ({@link contrast}).  What is nothing but `frame` neither explains
 *  nor is owed. */
export function explainsMost(
  bytes: Uint8Array,
  said: readonly Span[],
  frame: readonly Span[] = [],
): boolean {
  const content = contentOf(bytes);
  const [held, left] = contrast(content, unionSpans([...said, ...frame]));
  const idle = frame.length > 0 ? contrast(content, unionSpans(frame))[0] : 0;
  return held - idle >= left;
}

/** WHETHER A PART OF A FORM IS WRITTEN, but for the damage a form tolerates: of
 *  what stands on `parts` the runs `said` hold what {@link damageLeaves}; or no
 *  more symbols are missing than the damage itself ({@link DAMAGE}), which leaves
 *  that only on the mean of the places it may fall on, and which of a window or
 *  more is one symbol at the `least`, or none where nothing else testifies. */
export function survives(
  W: number,
  content: Content,
  parts: readonly Span[],
  said: readonly Span[],
  least = 1,
): boolean {
  const all = spanBytes(parts);
  const { held, owed } = standing(content, parts, said, damageLeaves);
  return held > 0 &&
    (held >= owed ||
      (all >= W && all - spanBytes(clipped(parts, said)) <=
          Math.max(least, all * DAMAGE)));
}

/** Whether `by` says all of `bytes`, in windows of it. */
export function isSaidIn(
  bytes: Uint8Array,
  by: Uint8Array,
  W: number,
): boolean {
  return spanBytes(indexedSpans(bytes, windowIndex(by, W), W)) === bytes.length;
}
