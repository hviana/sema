// substitution.ts — when one form may stand for another: shown in context before company alone.

import { LifeMemo, RECORD_BYTES } from "../memo.js";
import { type Span, unexplainedSpans } from "./derivation.js";
import type { MindContext } from "./types.js";
import { addInto, cosine, dot, normalize, Vec, zeros } from "../vec.js";
import {
  bytesEqual,
  bytesKey,
  concatBytes,
  indexOf,
  sharedEnds,
} from "../bytes.js";
import { canonResolve, read, resolve } from "./primitives.js";
import {
  chainReach,
  conceptThreshold,
  dominates,
  instanceCap,
  significanceBar,
  twoQuanta,
} from "../geometry.js";
import { contextCap, hubBound } from "./scale.js";
import { derivedTable } from "./traverse.js";
import { flatId, keyEnds, windowAt, windowIds } from "./canonical.js";
import { hubWindows, oldestContexts, rarestWindow } from "./windows.js";
import { isWrittenAs, offsetCanon, orderedRuns } from "./align.js";

const questionUses = new LifeMemo<Map<string, Vec | null>>(() => new Map());

const usesKept = derivedTable<string, Vec | null>(
  (v) => RECORD_BYTES + 4 * (v?.length ?? 0),
);

/** THE USE OF A SPAN: what the learnt CONTEXTS that hold it whole led to —
 *  their halos, poured at the seat of what a context leads to, bundled.
 *  Continuations' halos keep the other seat and are left out, so the two
 *  seats do not blur.  At most W windows, evenly spaced (`spanHalo`'s
 *  reading), each read by its `chainReach(W)` oldest contexts
 *  (`oldestContexts`), common or rare: a sample constant in the corpus.  Null
 *  where nothing keeps company.  A stored span's use is kept for the session
 *  (`derivedTable`), a question's for the question. */
export function useOf(
  ctx: MindContext,
  bytes: Uint8Array,
  from: number,
  to: number,
  owner: { context: number } | { question: object },
): Vec | null {
  const memo = "context" in owner
    ? usesKept(ctx)
    : questionUses.of(owner.question);
  const key = "context" in owner
    ? `${owner.context}:${from}:${to}`
    : `${from}:${to}`;
  const hit = memo?.get(key);
  if (hit !== undefined) return hit;
  const use = spanHalo(ctx, bytes, from, to);
  memo?.set(key, use);
  return use;
}

/** The windows a span is READ by: at most W of them, evenly spaced from its
 *  first to its last — the span's own sample, shared by every reader that
 *  asks what a span is in the corpus (its company, its holders). */
function sampledWindows(from: number, to: number, W: number): number[] {
  const windows = to - from - W + 1;
  if (windows <= 0) return [];
  const samples = Math.min(W, windows);
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    out.push(
      from +
        (samples === 1 ? 0 : Math.floor((i * (windows - 1)) / (samples - 1))),
    );
  }
  return out;
}

/** THE COMPANY OF A SPAN — the one reading of what a span of bytes is USED
 *  for: the halos of the learnt contexts that hold it whole and lead on,
 *  bundled.  At most W windows, evenly spaced, propose them, each by its
 *  `chainReach(W)` oldest contexts (`oldestContexts`), common or rare — a
 *  sample constant in the corpus, so a common window is read, not abstained
 *  on.  Components are normalized before bundling, so one context's mass is
 *  not a weight on the span.  Null where nothing keeps company.  It is the
 *  query-time counterpart of the write-side halo pours: the use of a run a step
 *  is named by (`useOf`), a swap's licence (`licensed`) and the analog
 *  tests read this one object. */
export function spanHalo(
  ctx: MindContext,
  bytes: Uint8Array,
  from = 0,
  to = bytes.length,
): Vec | null {
  return ctx.meter
    ? ctx.meter.timeSync("spanHalo", () => spanHaloOf(ctx, bytes, from, to))
    : spanHaloOf(ctx, bytes, from, to);
}

function spanHaloOf(
  ctx: MindContext,
  bytes: Uint8Array,
  from: number,
  to: number,
): Vec | null {
  const W = ctx.space.maxGroup;
  if (to - from < W) return null;
  if (ctx.meter) ctx.meter.spanHalos++;
  const out = zeros(ctx.store.D);
  const span = bytes.subarray(from, to);
  const seen = new Set<number>();
  let found = false;
  for (const o of sampledWindows(from, to, W)) {
    if (ctx.meter) ctx.meter.spanHaloWindows++;
    const w = windowAt(ctx, bytes, o);
    if (w === null) continue;
    // The window's climb PROPOSES holders, and the context's bytes DECIDE:
    // only a context that holds the whole SPAN is its use.  A window alone is a
    // piece of other words — `ied ` of `married` is held by every `… died …` —
    // and lent the span their company.
    for (const c of oldestContexts(ctx, w, chainReach(W))) {
      if (seen.has(c) || !ctx.store.hasNext(c)) continue;
      seen.add(c);
      if (indexOf(read(ctx, c, contextCap(ctx)), span, 0) < 0) continue;
      const h = ctx.store.halo(c);
      if (h === null) continue;
      const n = Math.sqrt(dot(h, h));
      if (n === 0) continue;
      addInto(out, h, 1 / n);
      found = true;
    }
  }
  return found ? normalize(out) : null;
}

/** THE LICENCE OF A SUBSTITUTION.  Halo company PROPOSES that `asked` may
 *  stand where the corpus holds `stored`; the corpus's relations DECIDE.  The
 *  contexts holding `stored` — proposed by the climb from its first window,
 *  decided by their bytes, contexts that lead on, at most `chainReach(W)` —
 *  are each read with `asked` in `stored`'s place.  Where that swapped
 *  context is itself a stored form leading on, the corpus has already said
 *  what the swap does there (a MINIMAL PAIR):
 *
 *  - `refuted` — the two lead nowhere in common: `crimson circle` → `answer
 *    alpha2` against `red circle` → `answer alpha`; crimson is not red where
 *    a circle is concerned, however alike their company.  One refutation
 *    refuses.
 *  - `shown` — they share a continuation: `A doctor treats illness.` and `A
 *    physician treats illness.` both lead to `A healer treats illness.` — the
 *    equivalence in a context, which company beyond chance may then carry.
 *  - `unread` — the corpus never made the swap: company alone stands, and it
 *    must be company enough to claim equivalence (the synonym tiers' bar).
 *
 *  Exact decides: every read is the holders' own bytes, every pair a
 *  content-addressed lookup.  Bounded: one climb, `chainReach(W)` holders. */
export function licensedSubstitution(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
): "shown" | "refuted" | "unread" {
  // One reading per pair per response: the store is read-only while a
  // response is in flight and the equivalence is the response's, and the
  // readers ask the same pair again.  Keyed by
  // the response's lifecycle object, as the sibling memo is.
  const life = ctx.climbMemo;
  let memo: Map<string, "shown" | "refuted" | "unread"> | undefined;
  let key = "";
  if (life !== null) {
    memo = licenceMemo.of(life);
    key = bytesKey(stored, asked);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = ctx.meter
    ? ctx.meter.timeSync("licence", () => licenceOf(ctx, stored, asked))
    : licenceOf(ctx, stored, asked);
  memo?.set(key, out);
  return out;
}

const licenceMemo = new LifeMemo<
  Map<string, "shown" | "refuted" | "unread">
>(() => new Map());

function licenceOf(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
): "shown" | "refuted" | "unread" {
  if (bytesEqual(stored, asked)) return "shown";
  // A MINIMAL PAIR BELONGS TO BOTH SIDES, so it is looked for from the
  // holders of each: a climb proposes holders, and one that reaches a pair
  // from one side may miss it from the other (`circle` reached none of the
  // `… circle` forms that `square` reached `… square` from).
  const one = minimalPairs(ctx, stored, asked);
  if (one === "refuted") return one;
  const two = minimalPairs(ctx, asked, stored);
  if (two === "refuted") return two;
  if (one === "shown" || two === "shown") return "shown";
  return convergent(ctx, asked, stored).next().done ? "unread" : "shown";
}

/** A holder's bytes as the licence reads them — raw, or under the response's
 *  offset-keeping equivalence — once per response: every pair the licence
 *  weighs climbs to the same holders (`oldestContexts`, memoised alike). */
function licenceBytes(
  ctx: MindContext,
  id: number,
  canon: boolean,
): Uint8Array {
  const life = ctx.climbMemo;
  const key = `${canon ? "c" : "r"}${id}`;
  let memo: Map<string, Uint8Array> | undefined;
  if (life !== null) {
    memo = licenceBytesMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const raw = read(ctx, id, contextCap(ctx));
  const out = canon ? offsetCanon(ctx, raw) : raw;
  memo?.set(key, out);
  return out;
}

const licenceBytesMemo = new LifeMemo<Map<string, Uint8Array>>(() => new Map());

/** A node's first continuations (`n`) or establishing contexts (`p`), as the
 *  licence reads them — once per response, like its holders and their bytes:
 *  a run weighed against several stored spans walks the same edges. */
function licenceEdges(
  ctx: MindContext,
  side: "n" | "p",
  id: number,
  limit: number,
): number[] {
  const life = ctx.climbMemo;
  const key = `${side}${id}:${limit}`;
  let memo: Map<string, number[]> | undefined;
  if (life !== null) {
    memo = licenceEdgeMemo.of(life);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
  }
  const out = side === "n"
    ? ctx.store.nextFirst(id, limit)
    : ctx.store.prevFirst(id, limit);
  memo?.set(key, out);
  return out;
}

const licenceEdgeMemo = new LifeMemo<Map<string, number[]>>(() => new Map());

/** CONVERGENCE — the equivalence shown across two frames: a context holding
 *  `asked` and another holding `stored`, saying the same of the same thing
 *  besides, lead to the SAME continuation.
 *  `Did X pass away in E?` and `X end` both lead to `X — end: E.`: for X the
 *  two phrasings say one thing.  (`Who is the mother of Y?` and `Y father`
 *  never lead to one fact — co-hyponyms keep the same company, never the same
 *  continuation.)  Holders of `asked` proposed by the climb from its rarest
 *  window and decided by their bytes; each continuation's establishing
 *  contexts read for `stored`, all at the hub bound; each a frame around its
 *  span, as for minimal pairs.  Yields each context holding `asked` with the
 *  continuation it shares. */
function* convergent(
  ctx: MindContext,
  asked: Uint8Array,
  stored: Uint8Array,
): Generator<readonly [context: number, to: number]> {
  const W = ctx.space.maxGroup;
  if (asked.length < W || stored.length < W) return;
  const bound = hubBound(ctx);
  const win = rarestWindow(ctx, asked, Infinity);
  if (win === null) return;
  // A context is a frame around its span — the bare form leading to its own
  // fact (`blue`, `crimson` → `is a color`) shows a category, not a role.
  for (const c of oldestContexts(ctx, win, chainReach(W))) {
    if (!ctx.store.hasNext(c)) continue;
    // …and each holds its own span WITHOUT the other's: a context holding
    // both (`Who is the father of X?` holds `who is` and ` father`) shows
    // nothing standing in for anything.
    const cb = licenceBytes(ctx, c, true);
    if (cb.length <= asked.length || indexOf(cb, asked, 0) < 0) continue;
    if (indexOf(cb, stored, 0) >= 0) continue;
    reading:
    for (const n of licenceEdges(ctx, "n", c, bound)) {
      for (const p of licenceEdges(ctx, "p", n, bound)) {
        if (p === c) continue;
        const pb = licenceBytes(ctx, p, true);
        const at = indexOf(pb, stored, 0);
        if (pb.length <= stored.length || at < 0) continue;
        if (indexOf(pb, asked, 0) >= 0) continue;
        // …about the SAME thing: what the stored context says besides its
        // span is said by the other too (`X end` less ` end` is `X`, held by
        // `Did X pass away in E?`); `F mother` and `Who is the paternal
        // grandmother of X?` reach one fact about different people.
        const rest = [pb.subarray(0, at), pb.subarray(at + stored.length)]
          .filter((r) => r.length > 0);
        if (!rest.every((r) => indexOf(cb, r, 0) >= 0)) continue;
        // …and the asked span STANDS WHERE the stored one stands: after what
        // the stored context says before its span, before what it says after.
        // One pair is several spans' evidence otherwise — `Where was W born?`
        // and `W place of birth` licensed `Where was ` as much as ` born?`
        // for ` place of birth`.
        const before = pb.subarray(0, at);
        const after = pb.subarray(at + stored.length);
        const from = before.length === 0
          ? 0
          : indexOf(cb, before, 0) + before.length;
        const to = after.length === 0 ? cb.length : indexOf(cb, after, from);
        for (
          let x = indexOf(cb, asked, from);
          x >= 0;
          x = indexOf(cb, asked, x + 1)
        ) {
          if (x + asked.length > to) continue;
          yield [c, n];
          continue reading;
        }
      }
    }
  }
}

/** THE LICENCE OF A USE that names a step of `question`: the corpus shows it
 *  (`licensedSubstitution`), and where two frames do, of two things at least —
 *  one alone agrees with nothing — in contexts the question does not write
 *  otherwise. */
export function useShown(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
  question: Uint8Array,
): boolean {
  if (licensedSubstitution(ctx, stored, asked) !== "shown") return false;
  let first: number | undefined, framed = false;
  for (const [c, to] of convergent(ctx, asked, stored)) {
    framed = true;
    if (to === first || writtenOtherwise(ctx, question, c, to)) continue;
    if (first !== undefined) return true;
    first = to;
  }
  return !framed;
}

/** Whether `question` writes something else in the place of what the context `c`
 *  says besides what it is about, which its continuation `to` says again:
 *  `When was · born?` in the place of `Where was · born?`. */
function writtenOtherwise(
  ctx: MindContext,
  question: Uint8Array,
  c: number,
  to: number,
): boolean {
  const W = ctx.space.maxGroup;
  const form = licenceBytes(ctx, c, true), fact = licenceBytes(ctx, to, true);
  let [q, f] = [0, 0];
  for (
    const { qs, qe, cs } of [
      ...orderedRuns(ctx, question, form),
      { qs: question.length, qe: 0, cs: form.length },
    ]
  ) {
    const part = form.subarray(f, cs);
    if (
      qs - q >= W && part.length >= W &&
      unexplainedSpans(
        part.length,
        orderedRuns(ctx, part, fact).map(({ qs, qe }): Span => [qs, qe]),
      ).some(([s, e]) => e - s >= W)
    ) return true;
    [q, f] = [qe, cs + qe - qs];
  }
  return false;
}

/** One side of {@link licensedSubstitution}: the contexts holding `from`,
 *  each read with `to` in its place. */
function minimalPairs(
  ctx: MindContext,
  from: Uint8Array,
  to: Uint8Array,
): "shown" | "refuted" | "unread" {
  const W = ctx.space.maxGroup;
  // The climb proposes holders from `from` itself when it is a stored form,
  // and from its RAREST sampled window (`windowRarity`) — a form's node reaches
  // the holders whose fold reuses it, a window the ones holding its bytes
  // under another cut.  A PAIR IS A FRAME AROUND THE SWAP: the two bare forms
  // leading to the same fact (`blue` and `crimson` → `is a color`) share a
  // category, and to different facts (a synonym's own definition) refute
  // nothing — so a holder that is the span itself is no pair.
  const bound = hubBound(ctx);
  if (ctx.meter) ctx.meter.substitutionLicences++;
  let shown = false;
  const read_ = new Set<number>();
  // One climb's holders, each read with `to` in `from`'s place.
  const pairs = (start: number): "refuted" | undefined => {
    for (const c of oldestContexts(ctx, start, chainReach(W))) {
      if (read_.has(c)) continue;
      read_.add(c);
      if (pairOf(c) === "refuted") return "refuted";
    }
  };
  const pairOf = (c: number): "refuted" | "shown" | undefined => {
    if (!ctx.store.hasNext(c)) return;
    const h = licenceBytes(ctx, c, false);
    if (h.length <= from.length) return;
    const at = indexOf(h, from, 0);
    if (at < 0) return;
    // The swapped context is looked up as the response reads it — under its
    // equivalence (an asker's `17Th Earl Of` is the corpus's `17th Earl of`).
    const swapped = concatBytes([
      h.subarray(0, at),
      to,
      h.subarray(at + from.length),
    ]);
    const twin = resolve(ctx, swapped) ?? canonResolve(ctx, swapped);
    if (twin === null || twin === c || !ctx.store.hasNext(twin)) return;
    // Read one past the bound, so a page that came back full is known to be
    // one: two complete lists that share nothing refute; a shared
    // continuation shows, wherever it was read; but absence inside a cut read
    // is no evidence that the corpus holds none (saturation.md).
    const mine = licenceEdges(ctx, "n", c, bound + 1);
    const yours = licenceEdges(ctx, "n", twin, bound + 1);
    const theirs = new Set(yours);
    if (mine.some((n) => theirs.has(n))) {
      shown = true;
      return "shown";
    }
    if (mine.length > bound || yours.length > bound) {
      if (ctx.meter) ctx.meter.licenceReadsSaturated++;
      return;
    }
    if (ctx.meter) ctx.meter.substitutionsRefuted++;
    return "refuted";
  };
  // From the form itself first; where that decides nothing, from its rarest
  // window — a common first window (`John`) is held by more contexts than
  // one climb reads.
  const self = resolve(ctx, from);
  if (self !== null && pairs(self) === "refuted") return "refuted";
  if (!shown) {
    const win = rarestWindow(ctx, from, Infinity);
    if (win !== null && win !== self && pairs(win) === "refuted") {
      return "refuted";
    }
  }
  return shown ? "shown" : "unread";
}

/** The company of the bytes where two spellings PART: the span halo of
 *  `[s, e)`, or, below one window, of the windows that touch it.  The bytes the
 *  two share are left out, because so is their company: read in, a shared `est `
 *  lent `est ocean ` the company of `est planet `. */
function partingHalo(
  ctx: MindContext,
  bytes: Uint8Array,
  s: number,
  e: number,
): Vec | null {
  const W = ctx.space.maxGroup;
  if (e - s >= W) return spanHalo(ctx, bytes, s, e);
  const a = Math.max(0, s - W + 1);
  const b = Math.min(bytes.length, Math.max(e + W - 1, a + W));
  return spanHalo(ctx, bytes, a, b);
}

/** How far `asked` may stand where the corpus holds `stored`, given the
 *  `company` the two keep (`partingHalo`'s cosine): 0 — never; 1 — on the
 *  company alone; 2 — shown in context.  Company beyond chance PROPOSES, and
 *  the corpus's minimal pairs decide (`licensedSubstitution`): refuted, 0;
 *  shown, 2; never made, 1 when the company is enough to claim equivalence
 *  (the synonym tiers' bar), else 0.  A graded ladder, strongest first: a
 *  reader choosing among several replacements of one side keeps the shown
 *  ones over those that stand on company alone. */
export function substitutionGrade(
  ctx: MindContext,
  stored: Uint8Array,
  asked: Uint8Array,
  company: number,
): 0 | 1 | 2 {
  const D = ctx.store.D;
  if (company < significanceBar(D)) return 0;
  const licence = licensedSubstitution(ctx, stored, asked);
  if (licence === "refuted") return 0;
  if (licence === "shown") return 2;
  if (company < conceptThreshold(D)) return 0;
  // A HYPOTHESIS, not testimony: the corpus never made the swap, and company
  // alone carries it.  Counted, so what stands on company alone is visible.
  if (ctx.meter) ctx.meter.substitutionsOnCompany++;
  return 1;
}

/** WHETHER A POSITION OF A STORED FORM DISCRIMINATES: another stored form among
 *  `proposals` holds the same bytes around `[s, e)` of `form` — its whole
 *  opening and close, under the response's equivalence — with something else
 *  between, and leads elsewhere.  Then what stands at that position decides
 *  what the form says (`What is the freezing point …` beside `… boiling point
 *  …`), and a different part there asks another question, however few bytes
 *  differ; where no such form exists the corpus never told the position's
 *  variants apart, and a variant within one window is the same question
 *  spelled differently (`sea-level`).  Bounded by the proposals given. */
export function discriminates(
  ctx: MindContext,
  form: Uint8Array,
  s: number,
  e: number,
  self: number | null,
  proposals: readonly number[],
): boolean {
  const cap = instanceCap(form.length);
  const own = offsetCanon(ctx, form);
  const mine = self === null
    ? new Set<number>()
    : new Set(ctx.store.nextFirst(self, hubBound(ctx)));
  for (const p of proposals) {
    if (p === self || !ctx.store.hasNext(p)) continue;
    const raw = read(ctx, p, cap + 1);
    if (raw.length > cap) continue;
    const [pa, pb] = sharedEnds(offsetCanon(ctx, raw), own);
    if (pa < s || pb < form.length - e) continue;
    if (raw.length - pb <= pa) continue; // nothing between: no other part
    // A form that opens or closes with ALL of this one is this one written
    // on (an exchange's next turn): what it adds stands beyond the form, not
    // at the position.
    if (pa >= form.length || pb >= form.length) continue;
    if (!ctx.store.nextFirst(p, hubBound(ctx)).some((n) => mine.has(n))) {
      return true;
    }
  }
  return false;
}

/** Whether the corpus SHOWS the question's part and the form's to stand for one
 *  another ({@link substitutionGrade} 2).  Company alone would license any two
 *  parts of one stored context. */
export function licensed(
  ctx: MindContext,
  raw: Uint8Array,
  stored: [number, number],
  asked: [number, number],
): boolean {
  if (!balanced(stored, asked)) return false;
  const q = ctx._edgeAsked!.raw;
  const hs = partingHalo(ctx, raw, ...stored);
  const hq = partingHalo(ctx, q, ...asked);
  return hs !== null && hq !== null &&
    substitutionGrade(
        ctx,
        raw.subarray(...stored),
        q.subarray(...asked),
        cosine(hs, hq),
      ) === 2;
}

/** What the question and `raw` write otherwise between two runs they share in
 *  order. */
function* gapsBetween(
  ctx: MindContext,
  raw: Uint8Array,
): Generator<{ stored: [number, number]; asked: [number, number] }> {
  const q = ctx._edgeAsked;
  if (q === null) return;
  const runs = orderedRuns(ctx, q.bytes, offsetCanon(ctx, raw));
  for (let i = 1; i < runs.length; i++) {
    const [l, r] = [runs[i - 1], runs[i]];
    yield { stored: [l.cs + (l.qe - l.qs), r.cs], asked: [l.qe, r.qs] };
  }
}

/** THE QUESTION AS `raw` WOULD SAY IT: every part of it the corpus licenses for
 *  the form's own stands as the form writes it, and `back` reads a span of that
 *  reading in the question.  null when nothing is licensed. */
export function licensedReading(ctx: MindContext, raw: Uint8Array): {
  bytes: Uint8Array;
  parts: number;
  back: (span: readonly [number, number]) => [number, number];
  onto: (span: readonly [number, number]) => [number, number];
} | null {
  const q = ctx._edgeAsked;
  if (q === null) return null;
  const parts = [...gapsBetween(ctx, raw)].filter(({ stored, asked }) =>
    isKnown(ctx, q.raw, asked) && licensed(ctx, raw, stored, asked)
  );
  if (parts.length === 0) return null;
  const pieces: Uint8Array[] = [];
  /** Each part, where it stands in the reading and in the question. */
  const moved: Array<{ read: Span; asked: Span }> = [];
  let at = 0, length = 0;
  for (const { stored, asked } of parts) {
    const kept = q.raw.subarray(at, asked[0]);
    const said = raw.subarray(...stored);
    pieces.push(kept, said);
    length += kept.length;
    moved.push({ read: [length, length + said.length], asked });
    length += said.length;
    at = asked[1];
  }
  pieces.push(q.raw.subarray(at));
  /** A place in one of the two, in the other; inside a part, its near edge. */
  const place = (
    o: number,
    end: 0 | 1,
    from: "read" | "asked",
    to: "read" | "asked",
  ): number => {
    let shift = 0;
    for (const part of moved) {
      if (o <= part[from][0]) break;
      if (o < part[from][1]) return part[to][end];
      shift = part[to][1] - part[from][1];
    }
    return o + shift;
  };
  return {
    bytes: concatBytes(pieces),
    parts: parts.length,
    back: ([s, e]) => [
      place(s, 0, "read", "asked"),
      place(e, 1, "read", "asked"),
    ],
    onto: ([s, e]) => [
      place(s, 0, "asked", "read"),
      place(e, 1, "asked", "read"),
    ],
  };
}

/** Whether two parts are of like size. */
function balanced(
  a: readonly [number, number],
  b: readonly [number, number],
): boolean {
  const [la, lb] = [a[1] - a[0], b[1] - b[0]];
  return dominates(Math.min(la, lb), Math.max(la, lb));
}

/** Whether every byte of `bytes[s, e)` stands in a window the store holds, and
 *  some of them is not scaffolding.  A window may borrow ONE byte of what
 *  stands beside the part: one that needs a byte from both sides is the frame's
 *  as much as the part's, and vouches for neither. */
function isKnown(
  ctx: MindContext,
  bytes: Uint8Array,
  [s, e]: readonly [number, number],
): boolean {
  const W = ctx.space.maxGroup;
  if (e - s < W - 1) return false;
  const held = windowIds(ctx, bytes), hub = hubWindows(ctx, bytes);
  let says = false, reached = s;
  for (let o = s - 1; o + W <= e + 1 && o <= reached; o++) {
    if (!held.has(o)) continue;
    reached = o + W;
    says ||= !hub[o];
  }
  return says && reached >= e;
}

/** THE EXCHANGES THE QUESTION ALMOST IS, PROPOSED BY STRUCTURE.  A question
 *  that goes on from a stored context with (nearly) that context's own learnt
 *  continuation is, to one local span, the context that continuation
 *  completes — an accumulated exchange asked with one span of its last turn
 *  changed.  The vector cannot be trusted to propose it (every context of the
 *  same exchange is its near neighbour), and the structure can, exactly: the
 *  longest stored form the question OPENS with (`keyEnds`), each of its
 *  continuations, and between them the question's own bytes (up to W — read
 *  from the question, never assumed).  The question's last turn is the learnt
 *  one but for damage (`isWrittenAs`), and the join is itself a stored form.
 *  The question as written is stored nowhere (the exact tier ran first), so the
 *  corpus never told the two apart.  One hash per opening, one probe per join. */
export function spelledWholes(ctx: MindContext, query: Uint8Array): number[] {
  const W = ctx.space.maxGroup;
  const n = query.length;
  // Past two windows a flat form is a deposit's whole stream, never a window.
  const head = twoQuanta(W) - 1;
  if (n <= head) return [];
  const ends = keyEnds(ctx, query.subarray(0, head), query.subarray(head));
  if (ends.at(-1) === n - head) ends.pop(); // the question itself: exact
  if (ends.length === 0) return [];
  const open = head + ends[ends.length - 1];
  const from = resolve(ctx, query.subarray(0, open));
  if (from === null) return [];
  // A read that comes back full may have been cut off: an opening that
  // leads to that many turns names none of them (bounded-reads.md).
  const bound = hubBound(ctx);
  const turns = ctx.store.nextFirst(from, bound);
  if (turns.length >= bound) return [];
  const out: number[] = [];
  const rest = n - open;
  for (const a of turns) {
    const la = ctx.store.contentLen(a, rest + W + 1);
    for (let sep = 0; sep <= W && sep < rest; sep++) {
      if (Math.abs(open + sep + la - n) > W) continue;
      const learnt = read(ctx, a, la);
      if (!isWrittenAs(ctx, query.subarray(open + sep), learnt)) continue;
      const join = new Uint8Array(open + sep + la);
      join.set(query.subarray(0, open + sep), 0);
      join.set(learnt, open + sep);
      if (flatId(ctx, join) === null) continue;
      const id = resolve(ctx, join);
      if (id !== null && !out.includes(id)) out.push(id);
    }
  }
  return out;
}
