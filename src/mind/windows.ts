// windows.ts — how rare a window is, and what rarity says of a span: its holders, its frame, its scaffolding.

import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
import { unexplainedSpans, unionSpans, windowSpans } from "./derivation.js";
import { chainReach, phraseCap } from "../geometry.js";
import { indexOf, latin1 } from "../bytes.js";
import { corpusN, hubBound } from "./scale.js";
import {
  contextsOf,
  edgeAncestors,
  formsHolding,
  netAbove,
  rarestWindow,
  scaffolds,
  seedsOf,
  sharedReachMemo,
} from "./traverse.js";
import { holdersFrom, type Seed, Writers } from "./holders.js";
import { offsetCanon } from "./align.js";
import { read } from "./primitives.js";
import { windowAt, windowIds } from "./canonical.js";

/** Further instances of a frame a co-instance has shown: the contexts the
 *  question's RAREST frame window reaches.  A window every frame shares is held
 *  by every instance; the rarest one reaches the fewest contexts, and a
 *  saturated reach proposes nothing.  Past `allowance` they are its
 *  oldest. */
export function siblingInstances(
  ctx: MindContext,
  question: Uint8Array,
  frame: ReadonlyArray<[number, number]>,
  allowance: number,
  enumerate = false,
): number[] {
  const W = ctx.space.maxGroup;
  const bound = hubBound(ctx);
  const best = rarestWindow(
    ctx,
    question,
    bound,
    { spans: frame, free: (o) => !isHubAt(ctx, question, o) },
  );
  if (best === null) return [];
  const reach = edgeAncestors(ctx, best, corpusN(ctx), sharedReachMemo(ctx));
  if (!reach.saturated) return reach.roots.slice(0, allowance);
  if (!enumerate) return [];
  // The ENUMERATOR's window is a side's narrowest population, hub or not: a
  // hub is a voter's notion, and `orn?` (every `… born?`) names the frame's
  // instances better than the rarest non-hub window (`re w`, every `Where w…`).
  // EVERY SIDE IS SAMPLED, read alternately.  An instance holds the frame's
  // opening and its close, and either may be shared with another frame:
  // `In which town did · pass away?` opens like `… come into the world?`, and
  // the opening's oldest contexts were all the other frame's.  A window's
  // containers measure the fold's reuse, not the contexts it reaches, so no
  // side can be told narrower.  Past a hub each sample is the exact tier's
  // own floor — `chainReach(W)`, the size the question's own frame is refuted
  // at below — so the read is constant in the corpus, not √N.
  const samples = frame
    .map((side) => rarestWindow(ctx, question, Infinity, { spans: [side] }))
    .filter((x): x is number => x !== null)
    .map((x) => oldestContexts(ctx, x, chainReach(W)));
  if (samples.length === 0) {
    samples.push(oldestContexts(ctx, best, chainReach(W)));
  }
  const out: number[] = [];
  const taken = new Set<number>();
  for (let i = 0; samples.some((sm) => i < sm.length); i++) {
    for (const sm of samples) {
      if (i < sm.length && !taken.has(sm[i])) {
        taken.add(sm[i]);
        out.push(sm[i]);
      }
    }
  }
  if (ctx.meter) ctx.meter.siblingsSampled++;
  pastHub.add(out);
  return out;
}

/** Sibling lists read PAST a hub (`oldestContexts`) — what their readers
 *  stop reading once two instances agree. */
export const pastHub = new WeakSet<number[]>();

/** The oldest contexts `id` reaches, at most `allowance` of them out of the
 *  `allowance · W` oldest forms above it (bounded-reads.md).  Without `leadsOn`
 *  every form counts, the deposits that lead nowhere too: a continuation writes
 *  a form as much as a context does (role.ts).
 *  A voter abstains past a hub, because a hub's vote discriminates nothing;
 *  an ENUMERATOR of candidates that are then checked exactly reads what the
 *  bound allows. */
export function oldestContexts(
  ctx: MindContext,
  id: number,
  allowance: number,
  leadsOn = true,
): number[] {
  // One climb per node per response: the store is read-only while a response
  // is in flight, and the licence asks the same holders once per stored span
  // it weighs a run against.  Keyed by the response's lifecycle object, as the
  // licence's own memo is.  Callers only read the list.
  const life = ctx.climbMemo;
  let memo: Map<string, number[]> | undefined;
  const key = `${id}:${allowance}:${leadsOn}`;
  if (life !== null) {
    memo = oldestMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = oldestContextsOf(ctx, id, allowance, leadsOn);
  memo?.set(key, out);
  return out;
}

const oldestMemo = new LifeMemo<Map<string, number[]>>(() => new Map());

function oldestContextsOf(
  ctx: MindContext,
  id: number,
  allowance: number,
  leadsOn: boolean,
): number[] {
  return holdersFrom(
    ctx,
    [id],
    (_bytes, x) => x !== id && (!leadsOn || ctx.store.hasNext(x)) ? x : null,
    {
      maxBytes: Infinity,
      budget: { n: allowance * ctx.space.maxGroup },
      limit: allowance,
      visits: "holderVisits",
    },
  ).found;
}

/** Whether a span of the question is HELD ELSEWHERE, with all of `beside`: by a
 *  context that is neither `point` nor `voiced`, holds neither, lies in neither
 *  and leads to neither.  No index says who holds a span longer
 *  than a window, so holders are proposed by climbing and decided by their
 *  bytes, under the response's equivalence.  The climb starts from the rarest
 *  window of each spelling — the question's, its canonical form, `point`'s own —
 *  since the holders under the equivalence are their union.  At most
 *  `max(√N, W²)` forms to each window climbed from, the oldest: any left unread
 *  past them are commonness past the hub, which singles nothing out
 *  (saturation.md); shared, two windows below it would exhaust one net.
 *
 *  `told` asks who SAYS it instead: a holder is what somebody else led to, for
 *  what is told is told of something.
 *
 *  THREE ANSWERS, NOT TWO: `held` (a holder was found), `apart` (the net was
 *  read to its end and none was), `saturated` (the budget ran out first).
 *  Exhaustion is not a found competitor, and a caller decides what it does
 *  with it. */
export function heldElsewhere(
  ctx: MindContext,
  question: Uint8Array,
  span: readonly [number, number],
  point: number,
  voiced: number,
  beside: ReadonlyArray<readonly [number, number]> = [],
  told = false,
): "held" | "apart" | "saturated" {
  const W = ctx.space.maxGroup;
  const cap = phraseCap(question.length, W);
  const form = (id: number): Uint8Array => offsetCanon(ctx, read(ctx, id, cap));
  const pB = form(point);
  const vB = form(voiced);
  const raws = [span, ...beside].map(([s, e]) => question.subarray(s, e));
  const all = raws.map((raw) => offsetCanon(ctx, raw));
  const pRaw = read(ctx, point, cap);
  const own = all.map((sp) => {
    const at = indexOf(pB, sp, 0);
    return at >= 0 && pRaw.length === pB.length
      ? pRaw.subarray(at, at + sp.length)
      : sp;
  });
  const seeds = new Map(
    [raws, all, own].flatMap((spelt) => seedsOf(ctx, spelt))
      .map((seed) => [seed.id, seed]),
  );
  const apart = (t: Uint8Array): boolean =>
    indexOf(t, pB, 0) < 0 && indexOf(pB, t, 0) < 0 &&
    indexOf(t, vB, 0) < 0 && indexOf(vB, t, 0) < 0;
  const isOther = (y: number): boolean => {
    const next = ctx.store.nextFirst(y, hubBound(ctx));
    const bears = told ? ctx.store.prevFirst(y, 1).length : next.length;
    if (bears === 0 || next.includes(point) || next.includes(voiced)) {
      return false;
    }
    const t = form(y);
    return apart(t) && all.every((sp) => indexOf(t, sp, 0) >= 0);
  };
  const writers = writersAbove(ctx, [...seeds.values()]);
  for (let i = 0;; i++) {
    const y = writers.at(i);
    if (y === undefined) return writers.exhausted ? "saturated" : "apart";
    if (isOther(y)) return "held";
  }
}

/** The forms that write one of the spans `seeds` are of, under the response's
 *  equivalence, met once a response. */
function writersAbove(ctx: MindContext, seeds: readonly Seed[]): Writers {
  const met = ctx.climbMemo === null
    ? new Map<string, Writers>()
    : writersMemo.of(ctx.climbMemo);
  const key = seeds.map(({ id, at, span }) => `${id}:${at}:${latin1(span)}`)
    .join("\0");
  let writers = met.get(key);
  if (writers === undefined) {
    writers = new Writers(
      ctx,
      seeds,
      { n: netAbove(ctx, seeds.map(({ id }) => id)) },
      (bytes) => offsetCanon(ctx, bytes),
    );
    met.set(key, writers);
  }
  return writers;
}

const writersMemo = new LifeMemo<Map<string, Writers>>(() => new Map());

/** Per offset of `bytes`: 1 when the W-window there is one more than
 *  `readAllowance` learnt forms hold ({@link scaffolds}), else 0.  Memoised per
 *  byte array while the store is unwritten. */
export function hubWindows(ctx: MindContext, bytes: Uint8Array): Uint8Array {
  const memo = hubWindowMemo.of(ctx._structMemoKey);
  const hit = memo.get(bytes);
  if (hit !== undefined) return hit;
  const hub = new Uint8Array(
    Math.max(0, bytes.length - ctx.space.maxGroup + 1),
  );
  for (let o = 0; o < hub.length; o++) if (isHubAt(ctx, bytes, o)) hub[o] = 1;
  memo.set(bytes, hub);
  return hub;
}

/** {@link hubWindows} at one offset: what a reader asks who needs few of them, for
 *  each is a count of forms. */
export function isHubAt(
  ctx: MindContext,
  bytes: Uint8Array,
  offset: number,
): boolean {
  const id = windowAt(ctx, bytes, offset);
  return id !== null && scaffolds(ctx, id);
}

/** Per store state (`_structMemoKey`), then per byte array: a write makes the
 *  reading of the same bytes another one. */
const hubWindowMemo = new LifeMemo<WeakMap<Uint8Array, Uint8Array>>(() =>
  new WeakMap()
);

/** Whether the store holds every window of `bytes`, fewer than `least` but for,
 *  and each climbs to more contexts than a hub may: common to too many, it tells
 *  none, though no other is proposed; nor does less than a window.  What many lead
 *  to and one form alone holds is told, and frames nothing. */
export function framing(
  ctx: MindContext,
  bytes: Uint8Array,
  least = 1,
): boolean {
  const n = bytes.length - ctx.space.maxGroup + 1, ids = windowIds(ctx, bytes);
  // Those no deposit wrote are known without a climb.
  let told = n - ids.size;
  for (const id of ids.values()) {
    if (told >= least) return false;
    if (contextsOf(ctx, id) < Infinity || formsHolding(ctx, id, 1) <= 1) told++;
  }
  return told < Math.min(least, n);
}

/** The bytes of `n` that no window stands on but those at `among`: every byte
 *  lies under some window, so what the others do not reach. */
function coreSpans(
  n: number,
  W: number,
  among: ReadonlySet<number>,
): Array<[number, number]> {
  const others: number[] = [];
  for (let o = 0; o + W <= n; o++) if (!among.has(o)) others.push(o);
  return among.size === 0 ? [] : unexplainedSpans(n, windowSpans(others, W));
}

/** The query's SCAFFOLDING CORE, as spans: the bytes every W-window over which
 *  is a hub (see {@link hubWindows}) — what is nothing but frame, where
 *  {@link scaffoldExtents} is what a frame window reaches. */
export function scaffoldSpans(
  ctx: MindContext,
  query: Uint8Array,
): Array<[number, number]> {
  const W = ctx.space.maxGroup;
  const hub = hubWindows(ctx, query);
  const among = new Set<number>();
  hub.forEach((is, o) => is && among.add(o));
  return coreSpans(query.length, W, among);
}

/** The EXTENTS of the query's SCAFFOLDING windows, merged: every byte some
 *  W-window reaches that is a hub —
 *  corpus-global commonality (commonality.md), the "hub" reading of {@link
 *  hubWindows}.  A window the store never saw is NOT scaffolding.  The extent,
 *  not the core, is what a coverage test needs: a span that still holds one hub
 *  window can be "carried" by any fact that holds that window. */
export function scaffoldExtents(
  ctx: MindContext,
  query: Uint8Array,
): Array<[number, number]> {
  const W = ctx.space.maxGroup;
  const hub = hubWindows(ctx, query);
  const at: number[] = [];
  for (let o = 0; o < hub.length; o++) if (hub[o]) at.push(o);
  return unionSpans(windowSpans(at, W));
}

// ── THE PREFIX SUPPLY ───────────────────────────────────────────────────────
//
// A RETRIEVAL capability, not a grounding one: "which trained forms does this
// byte run OPEN?"  It reads the write side's own leaf-id window index and
// answers a question about the STORE, so any mechanism may ask it.

/** Trained forms the query may OPEN, proposed from the write side's own
 *  leaf-id window index.
 *
 *  WHY RESONANCE IS NOT ENOUGH.  It cannot rank a proper prefix: a form is as
 *  near as the share of it the question writes, so the longer what it goes on
 *  to say, the further it stands, behind every short form that shares a piece
 *  of the opening — on GEOMETRY, so no k and no re-ranking recovers it.
 *
 *  WHY THIS ROUTE WORKS WHERE THE FOLD DOES NOT.  A query's own fold is
 *  useless here: content addressing is not phrase-position-invariant, so a
 *  standalone prefix folds to a DIFFERENT node than the same bytes sitting
 *  inside a longer deposit, and neither the prefix's own node nor its
 *  ancestors lead to the deposit.  Leaf ids ARE position-invariant — they are
 *  content-addressed on single bytes — and `indexSubSpans` already interns a
 *  flat branch over every canonical WINDOW of a deposit's leaf-id stream, with
 *  a containment edge to the smallest node that holds it.  A query that is a
 *  prefix therefore shares those window nodes exactly, and reaches the deposit
 *  by climbing containment then parents.  Nothing is added to the write side;
 *  this reads an index training already built.
 *
 *  BOUNDED (bounded-reads.md), AND WITH NO NEW THRESHOLD. The window fewest
 *  experiences hold carries the most evidence, and one saturated at `hubBound`
 *  carries none — that is the same √N reading of "hub" the rest of the mind
 *  uses, not a tuned knob. The upward walk reads at most `hubBound` forms, and a
 *  hub query enumerates nothing, so the caller stays silent rather than guessing
 *  (INVARIANTS.md).
 *
 *  These are PROPOSALS only. Every candidate still faces the caller's byte-exact
 *  prefix compare, so a wrong proposal costs one bounded read and can never be
 *  voiced (exact-vs-approximate.md). */
export function formsOpenedBy(
  ctx: MindContext,
  query: Uint8Array,
): number[] {
  const W = ctx.space.maxGroup;
  // The widest canonical window (W) is the most discriminative one the write
  // side ever interned; a query too short to spell one carries no window
  // evidence.
  const bound = hubBound(ctx);

  // A hub's containment discriminates nothing: it is no evidence.
  const best = rarestWindow(ctx, query, bound);
  if (best === null) return [];

  // The forms learnt whole above the rarest window, proposed by the one ascent
  // (`holdersFrom`); the prefix guards decide them by their bytes.
  return holdersFrom(ctx, [best], (_bytes, id) => id, {
    maxBytes: Infinity,
    budget: { n: bound },
    limit: Infinity,
    visits: "holderVisits",
  }).found;
}
