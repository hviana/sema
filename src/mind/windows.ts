// windows.ts — how rare a window is, and what rarity says of a span: its holders, its frame, its scaffolding.

import { LifeMemo, RECORD_BYTES } from "../memo.js";
import type { MindContext } from "./types.js";
import { unexplainedSpans, unionSpans, windowSpans } from "./derivation.js";
import { chainReach, phraseCap } from "../geometry.js";
import { concatBytes, indexOf } from "../bytes.js";
import { corpusN, hubBound, readAllowance } from "./scale.js";
import {
  contextsOf,
  derivedTable,
  edgeAncestors,
  sharedReachMemo,
} from "./traverse.js";
import { holdersFrom } from "./holders.js";
import { offsetCanon } from "./align.js";
import { read } from "./primitives.js";
import { windowAt, windowIds } from "./canonical.js";

/** THE RARITY OF A WINDOW: how many places hold it, counted on BOTH
 *  structural surfaces — the chunks that contain it and the nodes it is a
 *  child of — each read up to `cap`.  The fold interns one window as a chunk
 *  of one form and as a run across chunks of another, so either surface alone
 *  under-counts (`'s dad` reached one of the two forms that spell it,
 *  test/157).  What one node alone holds stands wherever that node does: the
 *  opening `Wher` is one chunk's, `Where wa`, and that chunk is in every question
 *  that opens so.  The one reading behind every "rarest window" choice: the
 *  forms a question opens, a frame's siblings. */
export function windowRarity(
  ctx: MindContext,
  id: number,
  cap: number,
): number {
  // Counted once, up to the hub bound, whatever less a reader asks for.
  const most = Math.max(cap, hubBound(ctx) + 1);
  const memo = cap <= hubBound(ctx) + 1 ? placeCounts(ctx) : null;
  let places = memo?.get(id);
  if (places === undefined) {
    places = [0, 0];
    for (let x = id;;) {
      const spans = ctx.store.containersSlice(x, 0, most);
      const parents = ctx.store.parentsFirst(x, most);
      if (spans.length + parents.length === 0) break;
      places = [spans.length, parents.length];
      if (spans.length + parents.length > 1) break;
      x = spans[0] ?? parents[0];
    }
    memo?.set(id, places);
  }
  return Math.min(places[0], cap) + Math.min(places[1], cap);
}

const placeCounts = derivedTable<number, readonly [number, number]>(
  () => RECORD_BYTES,
  true,
);

/** THE WINDOW OF `bytes` THAT SINGLES THEM OUT: the one fewest experiences
 *  hold, and of those the one in fewest places, the first of equals — or null
 *  where each reaches more than `most`.  Every reader that climbs from one
 *  window of a span climbs from this one.  Read inside `spans`, at the offsets
 *  `free` admits. */
export function rarestWindow(
  ctx: MindContext,
  bytes: Uint8Array,
  most: number,
  spans: ReadonlyArray<readonly [number, number]> = [[0, bytes.length]],
  free: (offset: number) => boolean = () => true,
): number | null {
  const cap = Math.min(most, hubBound(ctx)) + 1;
  let best: number | null = null, least = cap + 1;
  // In fewest places first, so that a later one must be held by fewer, and its
  // climb ends where it is not.
  const windows = placedWindows(ctx, bytes, cap, spans, free)
    .sort(([, a], [, b]) => a - b);
  for (const [wid] of windows) {
    if (least === 0) break;
    const held = Math.min(cap, contextsOf(ctx, wid, least - 1));
    if (held <= most && held < least) [best, least] = [wid, held];
  }
  return best;
}

/** The windows of `bytes`, the one that singles them out best first
 *  ({@link rarestWindow}). */
export function rarestWindows(
  ctx: MindContext,
  bytes: Uint8Array,
  most: number,
): number[] {
  const cap = Math.min(most, hubBound(ctx)) + 1;
  return placedWindows(ctx, bytes, cap)
    .map(([wid, places]) => {
      return { wid, places, held: Math.min(cap, contextsOf(ctx, wid)) };
    })
    .filter(({ held }) => held <= most)
    .sort((a, b) => a.held - b.held || a.places - b.places)
    .map(({ wid }) => wid);
}

/** The windows of `bytes` that stand anywhere, and in how many places. */
function placedWindows(
  ctx: MindContext,
  bytes: Uint8Array,
  cap: number,
  spans: ReadonlyArray<readonly [number, number]> = [[0, bytes.length]],
  free: (offset: number) => boolean = () => true,
): Array<[number, number]> {
  const W = ctx.space.maxGroup, out = new Map<number, number>();
  for (const [s, e] of spans) {
    for (let o = s; o + W <= Math.min(e, bytes.length); o++) {
      const wid = free(o) ? windowAt(ctx, bytes, o) : null;
      if (wid === null || out.has(wid)) continue;
      const places = windowRarity(ctx, wid, cap);
      if (places > 0) out.set(wid, places);
    }
  }
  return [...out];
}

/** Further instances of a frame a co-instance has shown: the contexts the
 *  question's RAREST frame window reaches.  A window every frame shares is held
 *  by every instance; the rarest one reaches the fewest contexts, and a
 *  saturated reach proposes nothing.  The fold interns one window as a chunk
 *  of one form and as a run across chunks of another, so rows are counted, and
 *  climbed, on BOTH surfaces: by containers alone, `'s dad` reached one of the
 *  two forms that spell it (test/157). */
export function siblingInstances(
  ctx: MindContext,
  question: Uint8Array,
  frame: ReadonlyArray<[number, number]>,
  allowance: number,
  enumerate = false,
): number[] {
  const W = ctx.space.maxGroup;
  const bound = hubBound(ctx);
  const hub = hubWindows(ctx, question);
  const best = rarestWindow(ctx, question, bound, frame, (o) => !hub[o]);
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
    .map((side) => rarestWindow(ctx, question, Infinity, [side]))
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

/** The oldest contexts `id` reaches — through the chunks it overlaps, so its
 *  neighbourhood; a reader that needs holders checks their bytes
 *  (`heldElsewhere`): its parents and containers climbed by
 *  LIMITed reads (bounded-reads.md), at most `allowance` of them, reading at
 *  most `allowance · W` rows in all — the junction walk's net.  Depth first,
 *  oldest first: each place is climbed to the contexts above it before the
 *  next is read, so the rows go to reaching contexts, not to a wide frontier.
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
  // The forms learnt whole above `id`, oldest first, by the one ascent
  // (`holdersFrom`).  Without `leadsOn`, every one is taken, the
  // deposits that lead nowhere too: a continuation writes a form as much as a
  // context does (role.ts).
  return holdersFrom(
    ctx,
    [id],
    (_bytes, x) =>
      x !== id && (!leadsOn || ctx.store.hasNext(x)) && ctx.store.learntWhole(x)
        ? x
        : null,
    {
      containers: true,
      order: "dfs",
      maxDepth: Infinity,
      maxBytes: Infinity,
      fan: allowance,
      hub: false,
      budget: { n: allowance * ctx.space.maxGroup },
      limit: allowance,
      visits: "holderVisits",
    },
  ).found;
}

/** Whether a span of the question is HELD ELSEWHERE, with all of `beside`: by a
 *  context that is neither `point` nor `voiced`, holds neither, lies in neither
 *  and leads to neither.  No index says who holds a span — a window's
 *  containment rows are the chunks it OVERLAPS (`indexSubSpans`), so a climb
 *  from it proposes contexts that may not hold it — so holders are proposed by
 *  climbing and decided by their bytes, under the response's equivalence.  The climb starts from the
 *  smallest node of `point`'s own tree that holds the span (every context
 *  above it does too) and from the rarest window of each spelling — the
 *  question's, its canonical form, `point`'s own — since the holders under
 *  the equivalence are their union.  Breadth first, at most
 *  `max(√N, W²)·W` nodes: a frontier left unread past them is commonness past
 *  the hub, which singles nothing out (saturation.md).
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
  const budget = readAllowance(ctx) * W;
  const cap = phraseCap(question.length, W);
  const form = (id: number): Uint8Array => offsetCanon(ctx, read(ctx, id, cap));
  const pB = form(point);
  const vB = form(voiced);
  const raws = [span, ...beside].map(([s, e]) => question.subarray(s, e));
  const all = raws.map((raw) => offsetCanon(ctx, raw)), [sp] = all;
  const seen = new Set<number>();
  const frontier: number[] = [];
  const push = (x: number): void => {
    if (!seen.has(x)) {
      seen.add(x);
      frontier.push(x);
    }
  };
  let x = point;
  for (;;) {
    const next = ctx.store.get(x)?.kids?.find((k) =>
      indexOf(form(k), sp, 0) >= 0
    );
    if (next === undefined) break;
    x = next;
  }
  if (indexOf(form(x), sp, 0) >= 0) {
    seen.add(x);
    for (const p of ctx.store.parentsFirst(x, budget)) push(p);
  }
  const pRaw = read(ctx, point, cap);
  const own = all.map((sp) => {
    const at = indexOf(pB, sp, 0);
    return at >= 0 && pRaw.length === pB.length
      ? pRaw.subarray(at, at + sp.length)
      : sp;
  });
  for (const spelt of [raws, all, own]) {
    let end = 0;
    const seed = rarestWindow(
      ctx,
      concatBytes(spelt),
      Infinity,
      spelt.map((b): [number, number] => [end, end += b.length]),
    );
    if (seed === null || seen.has(seed)) continue;
    seen.add(seed);
    for (const p of ctx.store.parentsFirst(seed, budget)) push(p);
    for (const c of ctx.store.containersSlice(seed, 0, budget)) push(c);
  }
  const apart = (t: Uint8Array): boolean =>
    indexOf(t, pB, 0) < 0 && indexOf(pB, t, 0) < 0 &&
    indexOf(t, vB, 0) < 0 && indexOf(vB, t, 0) < 0;
  // Proposed by the climb, decided by the bytes (`holdersFrom`).
  const { found, exhausted } = holdersFrom(
    ctx,
    frontier,
    (bytes, y) => {
      const next = ctx.store.nextFirst(y, hubBound(ctx));
      const bears = told ? ctx.store.prevFirst(y, 1).length : next.length;
      if (bears === 0 || next.includes(point) || next.includes(voiced)) {
        return null;
      }
      const t = offsetCanon(ctx, bytes().subarray(0, cap));
      return apart(t) && all.every((sp) => indexOf(t, sp, 0) >= 0) ? y : null;
    },
    {
      containers: false,
      order: "bfs",
      maxDepth: Infinity,
      maxBytes: cap,
      prune: false,
      fan: budget,
      hub: false,
      budget: { n: budget },
      limit: 1,
      skip: seen,
      visits: "holderVisits",
    },
  );
  return found.length > 0 ? "held" : exhausted ? "saturated" : "apart";
}

/** Per offset of `bytes`: 1 when the W-window there is a stored form in more
 *  than `readAllowance` places — its {@link windowRarity}, both surfaces, as
 *  every "places" reading counts them (scaffolding) — else 0.  Memoised
 *  per byte array while the store is unwritten. */
export function hubWindows(ctx: MindContext, bytes: Uint8Array): Uint8Array {
  const memo = hubWindowMemo.of(ctx._structMemoKey);
  const hit = memo.get(bytes);
  if (hit !== undefined) return hit;
  const W = ctx.space.maxGroup;
  // Floored at the write side's arity: inside ONE deposit's fold a window is
  // already contained by up to `chainReach(W)` chunks and branches, so on a
  // store of a few facts the √N reading would call every window frame — that
  // is fold structure, not corpus commonality.
  const bound = readAllowance(ctx);
  const hub = new Uint8Array(Math.max(0, bytes.length - W + 1));
  for (const [o, id] of windowIds(ctx, bytes)) {
    if (windowRarity(ctx, id, bound + 1) > bound) hub[o] = 1;
  }
  memo.set(bytes, hub);
  return hub;
}

/** Per store state (`_structMemoKey`), then per byte array: a write makes the
 *  reading of the same bytes another one. */
const hubWindowMemo = new LifeMemo<WeakMap<Uint8Array, Uint8Array>>(() =>
  new WeakMap()
);

/** Whether the store holds every window of `bytes`, and each climbs to more forms
 *  than a hub may: common to too many, it tells none, though no other is
 *  proposed; nor does less than a window. */
export function framing(
  ctx: MindContext,
  bytes: Uint8Array,
  least = 1,
): boolean {
  const W = ctx.space.maxGroup, common = commonWindows(ctx, bytes);
  return common.length > 0 && bytes.length - W + 1 - common.length < least;
}

/** Where the windows of `bytes` stand that climb to more forms than a hub may.
 *  What many lead to and one form alone holds is told, and frames nothing. */
function commonWindows(ctx: MindContext, bytes: Uint8Array): number[] {
  return [...windowIds(ctx, bytes)]
    .filter(([, id]) =>
      contextsOf(ctx, id) === Infinity && windowRarity(ctx, id, 2) > 1
    )
    .map(([at]) => at);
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
 *  containment edges to the chunks that window spans.  A query that is a
 *  prefix therefore shares those window nodes exactly, and reaches the deposit
 *  by climbing containment then parents.  Nothing is added to the write side;
 *  this reads an index training already built.
 *
 *  BOUNDED (bounded-reads.md), AND WITH NO NEW THRESHOLD. The window whose
 *  containment is SMALLEST carries the most evidence, and one saturated at
 *  `hubBound` carries none — that is the same √N reading of "hub" the rest of
 *  the mind uses, not a tuned knob. The upward walk spends a budget of
 *  `hubBound` nodes and fans out by W, so a hub query enumerates nothing and the
 *  caller stays silent rather than guessing (INVARIANTS.md).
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
  return holdersFrom(
    ctx,
    [best],
    (_bytes, id) => ctx.store.learntWhole(id) ? id : null,
    {
      containers: true,
      order: "bfs",
      maxDepth: Infinity,
      maxBytes: Infinity,
      fan: W,
      hub: false,
      budget: { n: bound },
      limit: Infinity,
      visits: "holderVisits",
    },
  ).found;
}
