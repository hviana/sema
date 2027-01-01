// asked.ts — the continuations a question's own words name, as read off the contexts that hold them.

import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
import { saysIn, type WindowIndex, windowIndex, witness } from "./evidence.js";
import { bytesEqual, indexOf, latin1 } from "../bytes.js";
import { cachedPrevCount, getStructCache } from "./traverse.js";
import {
  chainReach,
  phraseCap,
  sampleOf,
  significanceBar,
} from "../geometry.js";
import { cosine } from "../vec.js";
import { decodeText } from "./rationale.js";
import { heldEntity } from "./entities.js";
import { hubBound, readAllowance } from "./scale.js";
import { useOf, useShown } from "./substitution.js";
import { offsetCanon, sharedStretches } from "./align.js";
import { rNode } from "./trace.js";
import { read } from "./primitives.js";
import {
  clipped,
  type Span,
  unexplainedSpans,
  unionSpans,
  windowSpans,
} from "./derivation.js";
import { windowIds } from "./canonical.js";

/** A WHOLE FORM ANSWERS OTHER QUESTIONS TOO when it is the subject of several
 *  of them: each of its (first two) continuations is also established by a
 *  context that writes the form and more — `Ronald Neame` leads to his death
 *  date and his birth date, established by `Ronald Neame date of death` and
 *  `… date of birth`.  Asked with more than the form, the continuation chosen
 *  by popularity is the answer to whichever of those questions is retold
 *  most: `When was Ronald Neame born?` voiced the death date (four contexts
 *  against two, the extra two being suffixes of `date of death`).  A form with
 *  one continuation, or whose continuations it alone establishes, still
 *  answers the question it is in.  Reads at most `chainReach(W)` predecessors
 *  per continuation, and each only as far as the form. */
export function eachMoreSpecific(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
): boolean {
  if (nx.length < 2) return false;
  const form = read(ctx, id);
  const W = ctx.space.maxGroup;
  const reach = form.length + phraseCap(form.length, W);
  return nx.every((c) =>
    ctx.store.prevFirst(c, chainReach(W)).some((p) =>
      p !== id &&
      ctx.store.contentLen(p, form.length + 1) > form.length &&
      indexOf(read(ctx, p, reach), form, 0) >= 0
    )
  );
}

/** What is asked: the bytes of the question, and the windows of them asked still; of a
 *  walk, what of them its grounding left unexplained. */
export interface Asked {
  readonly bytes: Uint8Array;
  readonly index: WindowIndex;
  readonly several?: boolean;
  readonly left?: readonly Span[];
}

export interface AskedEntry {
  named: number[] | null;
  /** The establishing contexts the question witnesses whole, each where it stands:
   *  the one nearest the thing names, and every one is a form to propose. */
  contexts?: readonly number[];
  /** Per named continuation, the question spans that witnessed it. */
  spans: Map<number, Array<[number, number]>>;
  /** Named by a USE (halo company, `byUse`) rather than by the question's
   *  bytes: an approximate reading, which may PROPOSE the pick but whose spans
   *  are evidence only when the corpus licenses the use (`licensed`). */
  byUse?: true;
  /** No context names one, and the facts read themselves leave several. */
  several?: boolean;
  /** The use is licensed as an equivalence (`useShown`). */
  licensed?: true;
}

export const none = (): AskedEntry => ({ named: null, spans: new Map() });

/** THE QUESTION NAMES A STEP BY ITS USE — the exact tier's third
 *  reading, asked only where neither witnessing nor another instance names a
 *  continuation of `id`.  `In which town did Z pass away?` holds no window of
 *  `Z end`, and no instance spells its frame; but `pass away` is USED as
 *  ` end` is: the contexts holding each led to the same kind of fact.
 *
 *  The candidates are exact — `id`'s continuations, and the establishing
 *  contexts that hold `id`, whose remainder is the relation — and so is the
 *  answer; the use only RANKS them, below both exact readings:
 *  - the question's own bytes, whole or as what no product has restated yet
 *    (the walk's material) — and in the walk only a use the corpus licenses
 *    (`useShown`) names a step;
 *  - `id` the question's own thing (`heldEntity`, learnt whole, once the climb
 *    has shown its points), so it stands as the filler of those contexts —
 *    never a shorter name inside it, nor a fragment it inherited from;
 *  - a single continuation has nothing to be told apart from: the use names
 *    it only where the corpus licenses it, whole question or walk alike;
 *  - the question's runs of stored windows, outside `id` and what a product
 *    restated, common or rare (a word every other question uses is still used
 *    for something); the run that best tells the continuations apart ranks
 *    them, its best ahead of the next by `significanceBar` — a RANKING floor, not a test of
 *    chance: the bar's 3σ is the null of independent vectors, and uses are
 *    bundles of halos that share the corpus's common company (of
 *    four unrelated continuations the best clears the floor and the margin on a
 *    few percent of single contexts, and on more than one in ten of bundles).  So the use is
 *    evidence only where the corpus licenses it (`useShown`). */
export function byUse(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: Asked,
): AskedEntry {
  const whole = ctx._edgeAsked;
  // The question, whole or as what no product has restated yet (the walk's
  // material): the same bytes, its index possibly narrowed.
  if (whole === null || asked.bytes !== whole.bytes || nx.length === 0) {
    return none();
  }
  const W = ctx.space.maxGroup;
  const q = whole.bytes;
  const node = offsetCanon(ctx, read(ctx, id, phraseCap(q.length, W)));
  // Asked with the whole question, the node is the question's own thing —
  // the longest the climb's points show it holding whole (`heldEntity`),
  // never a shorter name inside it — and its span is no evidence.  On the
  // walk the node was REACHED, not written (as for witnessing, the node's
  // bytes are material beside the question's): the unsaid runs are the
  // evidence, wherever they stand.
  let held: [number, number] = [q.length, q.length];
  if (asked === whole) {
    const h = heldEntity(ctx, true);
    if (h === null) return none();
    if (
      h[1] - h[0] !== node.length ||
      !bytesEqual(offsetCanon(ctx, q.subarray(h[0], h[1])), node)
    ) return none();
    held = [h[0], h[1]];
  }
  // A window is evidence of a use only where the corpus holds it: one no
  // deposit holds has no company to read and no holder for the licence.
  const inCorpus = windowIds(ctx, q);
  // What a product restated is no evidence, nor is a window that needs a byte
  // of it: such a window is the restated part's as much as the run's.
  const unsaid = (o: number): boolean =>
    asked === whole ||
    asked.index.has(latin1(offsetCanon(ctx, q.subarray(o, o + W))));
  const said: number[] = [];
  for (let o = 0; o + W <= q.length; o++) if (!unsaid(o)) said.push(o);
  const taken = [held, ...unionSpans(windowSpans(said, W), 0)];
  const evidence = [...inCorpus.keys()].filter((o) =>
    taken.every(([a, b]) => o + W <= a || o >= b)
  ).sort((a, b) => a - b);
  // THE BYTES BEFORE THE COMPANY.  What each continuation's establishing
  // contexts say beside the node, and the question's evidence runs, are read
  // first: where too few continuations have a span to rank (one alone, two
  // otherwise) or the question has no run, nothing is compared and no
  // company is read — the same verdict, for the reads of the bytes alone
  // (`Gaston Roudès`, established by its bare name: nothing beside the node).
  const alone = nx.length === 1;
  // Every continuation is read by as many of its contexts as any other, and
  // `sampleOf(W)` by all of them: how a continuation is used shows in a few.
  let budget = sampleOf(W);
  const each = Math.ceil(budget / nx.length);
  const sides: Array<
    { n: number; cb: Uint8Array; a: number; b: number }
  > = [];
  for (const n of nx) {
    if (budget <= 0) {
      if (ctx.meter) ctx.meter.askedReadsSaturated++;
      break;
    }
    for (const c of ctx.store.prevFirst(n, Math.min(each, budget))) {
      budget--;
      if (c === id) continue;
      const cb = offsetCanon(ctx, read(ctx, c, phraseCap(q.length, W)));
      const i = indexOf(cb, node, 0);
      if (i < 0) continue;
      for (const [a, b] of [[0, i], [i + node.length, cb.length]]) {
        if (b - a >= W) sides.push({ n, cb, a, b });
      }
    }
  }
  if (new Set(sides.map((x) => x.n)).size < (alone ? 1 : 2)) return none();
  // A run is consecutive evidence windows.
  const runs = unionSpans(windowSpans(evidence, W), 1 - W);
  if (runs.length === 0) return none();
  const uses = runs.flatMap((r) => {
    const u = useOf(ctx, q, r[0], r[1]);
    return u === null ? [] : [{ r, u }];
  });
  if (uses.length === 0) return none();
  // Per run, each continuation's best use over its establishing contexts,
  // and the stored span behind it — what the licence weighs the question's
  // run against.
  const perRun = uses.map(() => new Map<number, number>());
  const spanOf = uses.map(() => new Map<number, Uint8Array>());
  for (const { n, cb, a, b } of sides) {
    const ru = useOf(ctx, cb, a, b);
    if (ru === null) continue;
    uses.forEach(({ u }, k) => {
      const sc = cosine(u, ru);
      if (sc > (perRun[k].get(n) ?? -Infinity)) {
        perRun[k].set(n, sc);
        spanOf[k].set(n, cb.subarray(a, b));
      }
    });
  }
  // ONE CONTINUATION IS NOTHING TO RANK.  The run that reads most like its
  // establishing context is the evidence, and only the licence below can make
  // it so: `Where did the presenter of Tim Russert (Talk Show) die?` reaches
  // `Tim Russert`, whose one fact is established by `Tim Russert place of
  // death` — ` die` used as ` place of death` is the step the walk owes.
  const bar = significanceBar(ctx.store.D);
  const told = uses.flatMap(({ r }, k) => {
    const ranked = [...perRun[k].entries()].sort((x, y) => y[1] - x[1]);
    if (ranked.length < (alone ? 1 : 2)) return [];
    const [n, top] = ranked[0], next = alone ? 0 : ranked[1][1];
    return top >= bar && (alone || top - next >= bar)
      ? [{ run: r, best: n, top, next, stored: spanOf[k].get(n)! }]
      : [];
  }).sort((x, y) => (y.top - y.next) - (x.top - x.next));
  if (told.length === 0) return none();
  // THE USE PROPOSES; THE CORPUS DECIDES.  Licensed, the run is the
  // question's evidence for the step (`askedEvidence`, and the walk's
  // naming); unlicensed, it only ranks the continuations, for the whole
  // question alone — a walk names no step on a proposal.  Every run that tells
  // them apart is put to the corpus: how far one leads another is chance.
  // A use is a reading of COMPANY, so company cannot license it again: only
  // the corpus's relations can — a minimal pair, or two contexts, one holding
  // each, that lead to the same continuation (`useShown`).
  const shown = told.find(({ run: [s, e], stored }) =>
    useShown(ctx, stored, offsetCanon(ctx, q.subarray(s, e)), q)
  );
  const licensed = shown !== undefined;
  const { run, best, top, next } = shown ?? told[0];
  if (!licensed && (asked !== whole || alone)) return none();
  if (ctx.meter) ctx.meter.useNamings++;
  if (ctx.trace) {
    ctx.trace.step(
      "askedByUse",
      [
        rNode(ctx, id, "node"),
        {
          text: decodeText(q.subarray(run[0], run[1])),
          role: "question run",
          span: run,
        },
      ],
      [rNode(ctx, best, "named")],
      `${nx.length} continuations — no establishing context is witnessed and ` +
        `no instance names one; the question's run is used as one's ` +
        `establishing context is (${top.toFixed(3)} against ${
          next.toFixed(3)
        })`,
    );
  }
  return {
    named: [best],
    spans: new Map([[best, [run]]]),
    byUse: true,
    ...(licensed ? { licensed: true as const } : {}),
  };
}

/** Whether `form` goes on into the `own` it ends in where the question, by its
 *  windows, does. */
function writesOnto(
  form: Uint8Array,
  own: Uint8Array,
  asked: WindowIndex,
  W: number,
): boolean {
  const at = form.length - own.length;
  if (at <= 0 || !bytesEqual(form.subarray(at), own)) return false;
  for (let o = Math.max(0, at - W + 1); o < at && o + W <= form.length; o++) {
    if (!asked.has(latin1(form, o, o + W))) return false;
  }
  return true;
}

/** A RELATION IS ASKED OF WHAT IT IS WRITTEN WITH.  Of contexts (`by`) that
 *  `bytes` writes in different places, the one meant has the least said between it
 *  and the form `own`: `the mother of X and the birth date of Y` asks the first of
 *  X, and the second of Y.  A context stands where the longest run it shares
 *  beside `own` is.  All are kept where `own` is not written. */
function writtenWith<T extends { by: number; score: number }>(
  ctx: MindContext,
  readings: readonly T[],
  bytes: Uint8Array,
  own: Uint8Array,
): T[] {
  const saying = saysIn(bytes), W = ctx.space.maxGroup;
  const sites = sharedStretches(ctx, bytes, own)
    .filter(({ len }) => len === own.length)
    .map(({ qs, qe }): Span => [qs, qe]);
  if (sites.length === 0) return [...readings];
  const beside = unexplainedSpans(bytes.length, unionSpans(sites));
  const between = (at: Span): number =>
    Math.min(
      ...sites.map(([s, e]) =>
        saying([at[1] <= s ? [at[1], s] : [e, Math.max(e, at[0])]])
      ),
    );
  const placed = readings.map((of) => {
    const runs = sharedStretches(ctx, bytes, offsetCanon(ctx, read(ctx, of.by)))
      .flatMap(({ qs, qe }) => clipped([[qs, qe]], beside));
    const most = Math.max(...runs.map(([s, e]) => e - s));
    return runs.filter(([s, e]) => e - s === most)
      .map((at) => ({ of, at, far: between(at) }))
      .reduce((a, b) => b.far < a.far ? b : a, {
        of,
        at: sites[0],
        far: Infinity,
      });
  });
  const near = placed.reduce((a, b) =>
    b.far < a.far || b.far === a.far && b.of.score > a.of.score ? b : a
  );
  return placed.filter(({ at, far }) =>
    far === near.far || clipped([at], [near.at]).some(([s, e]) => e - s >= W)
  ).map(({ of }) => of);
}

/** The witnessing reading alone: the continuations of `id` one of whose
 *  establishing contexts the question (plus `id`'s bytes) holds whole, with
 *  the question bytes that witnessed the best — or null when the tier
 *  abstains outright (a saturated read, or a question that says nothing
 *  beyond the node). */
export function witnessedEntry(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: Asked,
): { entry: AskedEntry; score: number; contexts: number[] } | null {
  const none: AskedEntry = { named: null, spans: new Map() };
  const W = ctx.space.maxGroup;
  const saying = saysIn(asked.bytes);
  // A SATURATED READ IS NOT A CANDIDATE SET.  When the continuations came back
  // at the √N cap the read may have cut the named one off, so "none of these is
  // named" and "this is the named one" are both unfounded — and this is exactly
  // where witnessing would read most.  The tier abstains, metered, and the
  // distributional ladder decides.
  if (nx.length >= hubBound(ctx)) {
    if (ctx.meter) ctx.meter.askedReadsSaturated++;
    return null;
  }
  const cache = getStructCache(ctx);
  const ownCap = phraseCap(asked.bytes.length, W);
  const own = offsetCanon(ctx, read(ctx, id, ownCap));
  const ownIndex = windowIndex(own, W);
  // Naming needs the question to say at least one window the node does not:
  // when the node already holds every window of the question (the question IS
  // this context, or a piece of it), nothing can be named, and nothing is read.
  let beyond = false;
  for (const key of asked.index.keys()) {
    if (!ownIndex.has(key)) {
      beyond = true;
      break;
    }
  }
  if (!beyond) return null;
  const indexes = [asked.index, ownIndex];
  const formCap = asked.bytes.length + own.length;
  // BOUNDED READS (bounded-reads.md): the decision reads at most √N
  // establishing contexts — floored at the write side's own arity `chainReach(W)`
  // so a store too small for √N to cover one fact's questions still decides.
  // Candidates are asked CHEAPEST FIRST (fewest establishing contexts): a common
  // reply established by hundreds of contexts would otherwise spend the whole
  // allowance alone.  The order changes what is READ, never what wins: scores
  // are compared afterwards in the continuations' own order.
  const allowance = readAllowance(ctx);
  let budget = allowance;
  const heads = contextHeads.of(asked);
  const opens = (c: number): string | null => {
    if (ctx.meter) ctx.meter.askedOpeningsRead++;
    const opening = offsetCanon(ctx, read(ctx, c, W));
    return opening.length < W ? null : latin1(opening);
  };
  // A continuation only `id` establishes (support 1) has no other context
  // whose bytes could witness it, so it cannot score: it is not read.  The
  // decision is the same either way; the allowance is not, since the reads
  // go cheapest first and such facts would be read before any that can win.
  const order = nx
    .map((n, at) => ({ n, at, support: cachedPrevCount(ctx, n, cache) }))
    .filter((c) => c.support >= 2)
    .sort((a, b) => a.support - b.support || a.at - b.at);
  let scored: Array<
    {
      n: number;
      at: number;
      score: number;
      by: number;
      spans: Array<[number, number]>;
    }
  > = [];
  for (const { n, at, support } of order) {
    if (support > budget) {
      if (ctx.meter) ctx.meter.askedReadsSaturated++;
      break;
    }
    budget -= support;
    if (ctx.meter) ctx.meter.askedPredecessorReads += support;
    let score = 0;
    let by = -1;
    let spans: Array<[number, number]> = [];
    // What the node inherits was told of a longer context that ends in it, and is
    // asked where the question writes that one: bytes from two places of it make
    // up `The Honeymoon director`, and it asks of `Honeymoon`.
    let told = !ctx.store.inherited(id, n);
    for (const c of ctx.store.prevFirst(n, support)) {
      if (c === id) continue;
      // AN ESTABLISHING CONTEXT IS A DEPOSITED ONE, learnt whole, whatever
      // larger form holds it too: a mere piece would name every stranger's
      // birthplace.  The form's FIRST window decides most refusals: one short
      // prefix read before the whole form is reconstructed (a
      // conversation-length predecessor would otherwise be read in full to fail
      // on its opening).  It is the context's own, whichever node is asked
      // about: read once per question (`contextHeads`).
      let head = heads.get(c);
      if (head === undefined) {
        heads.set(c, head = ctx.store.learntWhole(c) ? opens(c) : null);
      }
      if (head === null) continue;
      if (!indexes.some((ix) => ix.has(head))) continue;
      const form = read(ctx, c, formCap + 1);
      if (form.length < W || form.length > formCap) continue;
      const stream = offsetCanon(ctx, form);
      const w = witness(stream, indexes, W);
      if (!w.complete || w.spans.length === 0) continue;
      told ||= writesOnto(stream, own, asked.index, W);
      // …AND A SUBJECT OF SEVERAL QUESTIONS NAMES NONE OF THEM.  `Webster
      // Campbell` establishes his birth date and his death date, each also
      // established by a context that says which (`… date of birth`); the
      // question holding the subject has said no more than whose fact it is.
      // Through the fragment `bell`, which inherited only the birth date,
      // witnessing the subject named it for `When did Webster Campbell die?`.
      if (eachMoreSpecific(ctx, c, ctx.store.nextFirst(c, 2))) continue;
      const said = saying(w.spans);
      if (said > score) {
        score = said;
        by = c;
        spans = w.spans;
      }
    }
    if (told && score > 0) scored.push({ n, at, score, by, spans });
  }
  const contexts = scored.map(({ by }) => by);
  if (scored.length > 1) scored = writtenWith(ctx, scored, asked.bytes, own);
  scored.sort((a, b) => a.at - b.at);
  let best: number[] = [];
  let most = 0;
  let witnessed: number | null = null;
  for (const { n, score, by } of scored) {
    if (score > most) {
      best = [n];
      most = score;
      witnessed = by;
    } else if (score === most) best.push(n);
  }
  if (best.length === 0) return { entry: none, score: 0, contexts };
  if (ctx.meter) ctx.meter.askedContinuations++;
  if (ctx.trace && witnessed !== null) {
    ctx.trace.step(
      "askedContinuation",
      [rNode(ctx, id, "node"), rNode(ctx, witnessed, "asked")],
      best.map((n) => rNode(ctx, n, "named")),
      `${nx.length} continuations — the question witnesses ` +
        `${best.length === 1 ? "one's" : `${best.length}'`} own establishing ` +
        `context (it says ${most.toFixed(1)} beyond the node)`,
    );
  }
  const evidence = new Map<number, Array<[number, number]>>();
  for (const c of scored) if (best.includes(c.n)) evidence.set(c.n, c.spans);
  return { entry: { named: best, spans: evidence }, score: most, contexts };
}

/** Per question material: the first window of each establishing context
 *  witnessing has read, under the response's equivalence — null where the
 *  context is shorter than one.  A dialogue's turns are continuations of
 *  every piece of it the question holds, so each node asked about reads the
 *  same contexts. */
const contextHeads = new LifeMemo<Map<number, string | null>>(() => new Map());
