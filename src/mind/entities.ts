// entities.ts — the things a stored form or a question names whole.

import type { MindContext } from "./types.js";
import {
  cachedHasNext,
  derivedTable,
  getStructCache,
  type StructCache,
} from "./traverse.js";
import { saysIn, type WindowIndex, windowIndex, witness } from "./evidence.js";
import { bytesEqual, indexOf, latin1, sharedEnds } from "../bytes.js";
import { canonResolve, read, resolve } from "./primitives.js";
import { chainReach, instanceCap } from "../geometry.js";
import { contextCap } from "./scale.js";
import { flatId, sweepReach } from "./canonical.js";
import { hubWindows } from "./windows.js";
import { offsetCanon } from "./align.js";
import { recordBytes } from "../memo.js";

/** A CO-INSTANCE of the question: a stored form that shares the question's
 *  FRAME — the same opening and the same close, byte for byte under the
 *  response's equivalence — around ONE different filler.  `Where was Peter
 *  Jackson born?` against `Where was the director of film Beat Girl born?`
 *  shares `Where was ` and ` born?`, and leaves `Peter Jackson` against `the
 *  director of film Beat Girl`: another instance of the same question, never
 *  this one.  It is the ordered limit of witnessing: a frame is not a bag of
 *  windows (an order-free reading lets `Lyon is a city in France` pass for an
 *  instance of `what if the capital of France were Lyon?`, which NAMES Lyon;
 *  and a coincidental window inside a filler splits it).
 *
 *  The frame must reach one window, every window inside it must be held by
 *  the material (so on the walk, a frame a product already said cannot name a
 *  second step), and the form's filler must be a thing the corpus knows
 *  (below) — a record that differs from the question only inside the frame
 *  by a description (`converts sunlight into chemical energy` against
 *  `works`) is the same question about the frame's own subject.  (Requiring
 *  the two fillers to share no window as well was measured redundant with
 *  this and cost two answers on the 2Wiki fixture.)  Returns the form's filler span in `raw` and the
 *  question spans of the frame, or null.  One reading for every consumer: the
 *  exact tier transfers the relation through it, and the readers that would
 *  VOICE such a form's own continuation refuse it. */
export function coInstanceFiller(
  ctx: MindContext,
  raw: Uint8Array,
  indexes: ReadonlyArray<WindowIndex>,
  question: Uint8Array,
): {
  span: [number, number];
  spans: Array<[number, number]>;
  filler: number;
  open: number;
  close: number;
} | null {
  const frame = coInstanceFrame(ctx, raw, indexes, question);
  if (frame === null) return null;
  const found = instanceEntity(ctx, raw, frame);
  return found === null
    ? null
    : { ...frame, span: found.span, filler: found.id };
}

/** The entity an instance's slot holds: the one it opens with, or — a
 *  description first — ends with; the reading the derivation's own instances
 *  take (`slotSteps`).  One reading for every instance reader. */
function instanceEntity(
  ctx: MindContext,
  raw: Uint8Array,
  frame: { open: number; close: number },
): { span: [number, number]; id: number } | null {
  const end = raw.length - frame.close;
  return slotEntity(ctx, raw, frame.open, end) ??
    closingEntity(ctx, raw, frame.open, end);
}

/** Whether `raw` is ANOTHER INSTANCE of the question — the reading the
 *  refusals take: its frame around a filler of its own, unless the form
 *  witnesses all the question's slot holds.  Such a form says what the
 *  question says, and more (`Hey, buddy. What's up? …` for `hey, what's
 *  up? …`): no other filler stands where the question's does. */
export function otherInstance(
  ctx: MindContext,
  raw: Uint8Array,
): ReturnType<typeof coInstanceFiller> {
  const asked = ctx._edgeAsked;
  if (asked === null) return null;
  // Read at the instance scale, however much of the form the caller holds.
  raw = raw.subarray(0, instanceCap(asked.bytes.length) + 1);
  const co = coInstanceFiller(ctx, raw, [asked.index], asked.bytes);
  if (co === null) return null;
  const W = ctx.space.maxGroup;
  const slot = asked.bytes.subarray(co.open, asked.bytes.length - co.close);
  const form = windowIndex(offsetCanon(ctx, raw), W);
  return witness(slot, [form], W).complete ? null : co;
}

/** The FRAME half of {@link coInstanceFiller}: the opening and close `raw`
 *  shares with the question, every window of them held by the material and at
 *  least one of them discriminating — or null.  It reads no store but the hub
 *  probes, so a reader that asks it of one form against several materials (the
 *  walk's, after each product) pays the filler search only once. */
export function coInstanceFrame(
  ctx: MindContext,
  raw: Uint8Array,
  indexes: ReadonlyArray<WindowIndex>,
  question: Uint8Array,
): { open: number; close: number; spans: Array<[number, number]> } | null {
  const W = ctx.space.maxGroup;
  const form = offsetCanon(ctx, raw);
  const [a, b] = sharedEnds(form, question);
  const fe = form.length - b;
  if (a + b < W || fe <= a || question.length - b <= a) return null;
  // Scaffolding is nobody's evidence, so a frame window that is a hub need not
  // be unsaid (` is ` in `Which country Leo Mittler is from?`, which the first
  // hop's `… is Arshad Khan.` already said).
  const hub = hubWindows(ctx, raw);
  const held = (o: number): boolean => {
    if (hub[o]) return true;
    const key = latin1(form.subarray(o, o + W));
    return indexes.some((ix) => ix.has(key));
  };
  for (let o = 0; o + W <= a; o++) if (!held(o)) return null;
  for (let o = fe; o + W <= form.length; o++) if (!held(o)) return null;
  const spans: Array<[number, number]> = [];
  if (a > 0) spans.push([0, a]);
  if (b > 0) spans.push([question.length - b, question.length]);
  return { open: a, close: b, spans };
}

/** Whether `bytes` are already in the response canonicalizer's form. */
function readUnderCanon(ctx: MindContext, bytes: Uint8Array): boolean {
  return ctx.canon !== null && bytesEqual(ctx.canon(bytes), bytes);
}

/** The ENTITY a slot holds: the longest stored context with continuations of
 *  its own (a thing the corpus knows) that covers the byte where the two forms
 *  part.  The slot of `raw` lies between its opening `[0, open)` and its close
 *  at `end`.
 *
 *  `Peter Jackson` is one; `converts sunlight into chemical energy`, the slot of
 *  `Explain how photosynthesis …`, is a description of the frame's own subject.
 *  THE FILLER IS WHAT DIFFERS, so it reaches past the opening: the `mother`
 *  inside a frame's own `grandmother` is frame.  It may open up to
 *  `chainReach(W)` bytes before the openings part — the reach of the write
 *  side's canonical chains; fillers that begin alike (`Princess Louise …`,
 *  `Princess Augusta …`) share their first word — and end up to one window into
 *  the close (a filler byte can sit in a window the question holds by chance:
 *  the `T` of `Taika` inside `as t` of `was the`).  It need not fill the slot:
 *  the record's `John V` is the question's `John V, Count Of Oldenburg`.  An
 *  exact run some deposit spelled whole is looked up first; a filler the record
 *  spells only under the response's equivalence (`3Rd Baron` for the stored
 *  `3rd Baron`) has no flat run of its own, and the canonical class is asked
 *  where the exact reading found nothing — or, for bytes already under the
 *  canon, for anything longer than it found. */
export function slotEntity(
  ctx: MindContext,
  raw: Uint8Array,
  open: number,
  end: number,
  ownSpelling = false,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const reach = Math.min(raw.length, end + W - 1);
  const rows: Array<Array<[number, number]>> = [];
  for (let st = open; st >= Math.max(0, open - chainReach(W)); st--) {
    const row: Array<[number, number]> = [];
    const last = Math.min(reach, st + sweepReach(ctx));
    for (let en = last; en - st >= W && en > open; en--) row.push([st, en]);
    rows.push(row);
  }
  // A stored form in its own spelling holds its names exactly; only a
  // question is read under the response's equivalence.
  return longestEntity(ctx, raw, rows, !ownSpelling);
}

/** The LONGEST stored context with continuations among `rows` of spans of
 *  `raw` — each row ordered longest first, so a row is read only while it can
 *  still beat the best found.  A span must leave at least one window of `raw`
 *  outside it.  The exact reading is asked first (a flat probe before the
 *  fold); then, when `canonToo` and the response has an equivalence, the
 *  canonical class is asked where the exact reading found nothing — or, for
 *  bytes already under the canon, for anything longer that holds it: the
 *  question's `eric i of denmark` holds short exact runs (`mark`) inside the
 *  entity only its canonical class spells. */
function longestEntity(
  ctx: MindContext,
  raw: Uint8Array,
  rows: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  canonToo: boolean,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  let span: [number, number] | null = null;
  let id: number | null = null;
  const scan = (exact: boolean): void => {
    for (const row of rows) {
      for (const [st, en] of row) {
        if (span !== null && en - st <= span[1] - span[0]) break;
        if (st + raw.length - en < W) continue;
        if (exact && flatId(ctx, raw.subarray(st, en)) === null) continue;
        // A longer reading of the same entity holds the exact one.
        if (!exact && span !== null && (st > span[0] || en < span[1])) continue;
        const n = exact
          ? resolve(ctx, raw.subarray(st, en))
          : canonResolve(ctx, raw.subarray(st, en));
        if (n === null || !cachedHasNext(ctx, n, cache)) continue;
        [span, id] = [[st, en], n];
        break;
      }
    }
  };
  scan(true);
  if (
    canonToo && ctx.canon !== null &&
    (span === null || readUnderCanon(ctx, raw))
  ) {
    scan(false);
  }
  return span === null || id === null ? null : { span, id };
}

/** The entity at a slot's CLOSE: {@link slotEntity} read from the other
 *  boundary — the longest stored context with continuations that covers the
 *  last byte of the slot.  A description reads before its entity (`the
 *  paternal grandmother of Z`), so the entity is what differs at the close.
 *  It may run up to `chainReach(W)` bytes past the slot (names that end
 *  alike) and begin up to one window before it. */
export function closingEntity(
  ctx: MindContext,
  raw: Uint8Array,
  open: number,
  end: number,
): { span: [number, number]; id: number } | null {
  const W = ctx.space.maxGroup;
  const first = Math.max(0, open - W + 1, end - sweepReach(ctx));
  const last = Math.min(raw.length, end + chainReach(W));
  const rows: Array<Array<[number, number]>> = [];
  for (let en = end; en <= last; en++) {
    const row: Array<[number, number]> = [];
    for (let st = first; en - st >= W && st < end; st++) row.push([st, en]);
    rows.push(row);
  }
  return longestEntity(ctx, raw, rows, true);
}

const entitiesKept = derivedTable<
  number,
  Array<{ span: [number, number]; id: number }>
>((xs) => recordBytes(xs.length));

/** The entities `fact` holds WHOLE: maximal spans of at least one window that
 *  the corpus learnt as contexts leading on — `Yaroslav the Wise` in `The
 *  father of Anne of Kiev is Yaroslav the Wise.`, never the `Yaroslav` inside
 *  it.  A span is probed by content hash first (its flat twin), so only a
 *  stored run pays the lookup. */
export function entitiesIn(
  ctx: MindContext,
  factId: number,
): { fact: Uint8Array; held: Array<{ span: [number, number]; id: number }> } {
  // Not cut at the material's length: a prefix would hold `Henry` where the fact
  // holds `Henry IV of France`.
  const fact = read(ctx, factId, contextCap(ctx));
  const memo = entitiesKept(ctx);
  const hit = memo?.get(factId);
  if (hit !== undefined) return { fact, held: hit };
  const found = learntWholeSpans(ctx, fact, false);
  const out = found.filter((a) =>
    !found.some((b) =>
      b !== a && b.span[0] <= a.span[0] && b.span[1] >= a.span[1]
    )
  );
  memo?.set(factId, out);
  return { fact, held: out };
}

/** The first thing learnt WHOLE `bytes` hold, longest from where it opens —
 *  the test {@link entitiesIn} applies to each span of a fact, asked only of
 *  these bytes: ` is Thistlecombe.` holds `Thistlecombe`; `The date of birth
 *  of ` holds nothing. */
export function thingIn(
  ctx: MindContext,
  bytes: Uint8Array,
): { id: number; bytes: Uint8Array } | null {
  const [hit] = learntWholeSpans(ctx, bytes, true, true);
  return hit === undefined
    ? null
    : { id: hit.id, bytes: bytes.subarray(hit.span[0], hit.span[1]) };
}

/** Per start offset of `bytes`, the LONGEST span of at least one window that
 *  the corpus learnt WHOLE as a context leading on — in start order; `first`
 *  stops at the first.  `whole` admits the span that is all of `bytes`.
 *  LEARNT WHOLE, not inherited: a piece of other forms (`mother`, the tail of
 *  every `… mother` context) holds continuations by suffix inheritance but
 *  was never learnt whole (answersOtherQuestions).  A span is probed by content
 *  hash first (its flat twin), so only a stored run pays the fold. */
function learntWholeSpans(
  ctx: MindContext,
  bytes: Uint8Array,
  whole: boolean,
  first = false,
): Array<{ span: [number, number]; id: number }> {
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  const found: Array<{ span: [number, number]; id: number }> = [];
  // The ends are swept ASCENDING so one hash is extended a byte per probe
  // (`Store.flatSpans`), then tried longest first: hashed afresh per span,
  // descending, a long form paid its length on every one of its spans.
  const flatAt = flatProbe(ctx, bytes);
  for (let st = 0; st + W <= bytes.length; st++) {
    const hit = longestWholeFrom(ctx, bytes, st, st + W, whole, flatAt, cache);
    if (hit === null) continue;
    found.push(hit);
    if (first) return found;
  }
  return found;
}

/** The flat-twin probe of every span of `bytes` (`Store.flatSpans`: one hash
 *  extended a byte per ascending end). */
function flatProbe(
  ctx: MindContext,
  bytes: Uint8Array,
): (st: number, en: number) => number | null {
  return ctx.store.flatSpans?.(bytes) ??
    ((st: number, en: number) => flatId(ctx, bytes.subarray(st, en)));
}

/** The LONGEST span from `st`, ending at `from` or later, that the corpus
 *  learnt whole as a context leading on — {@link learntWholeSpans}' reading
 *  of one start, for a reader that knows where to look. */
function longestWholeFrom(
  ctx: MindContext,
  bytes: Uint8Array,
  st: number,
  from: number,
  whole: boolean,
  flatAt: (st: number, en: number) => number | null,
  cache: StructCache | null,
): { span: [number, number]; id: number } | null {
  const ends: number[] = [];
  for (let en = from; en <= bytes.length; en++) {
    if (!whole && en - st === bytes.length) continue;
    if (flatAt(st, en) !== null) ends.push(en);
  }
  for (let k = ends.length - 1; k >= 0; k--) {
    const en = ends[k];
    const n = resolve(ctx, bytes.subarray(st, en));
    if (
      n === null || !cachedHasNext(ctx, n, cache) ||
      !ctx.store.learntWhole(n)
    ) continue;
    return { span: [st, en], id: n };
  }
  return null;
}

/** The entities a form holds WHOLE between `before` and `after` — exactly
 *  those {@link entitiesIn} reports there, read where they can be instead of
 *  off every span of the form: the frame fixes where such an entity opens or
 *  closes, so a form that holds none costs a probe per offset, not per pair of
 *  offsets (a description's rarest window reaches up to √N forms, and sweeping
 *  each whole was most of a short question's time on a trained store).
 *  `canon` is the form as the frame is compared (offset-preserving). */
export function entitiesBetween(
  ctx: MindContext,
  bytes: Uint8Array,
  canon: Uint8Array,
  before: Uint8Array,
  after: Uint8Array,
): Array<{ span: [number, number]; id: number }> {
  const W = ctx.space.maxGroup;
  const L = bytes.length;
  const cache = getStructCache(ctx);
  const flatAt = flatProbe(ctx, bytes);
  const opens = (zs: number): boolean =>
    zs >= before.length &&
    bytesEqual(canon.subarray(zs - before.length, zs), before);
  const closes = (ze: number): boolean =>
    ze + after.length <= canon.length &&
    bytesEqual(canon.subarray(ze, ze + after.length), after);
  // Where an entity may stand: it opens after `before` and closes before
  // `after`.  A side the frame leaves empty leaves that end free, and then
  // the other end names the candidates — one flat probe each.
  const cands: Array<[number, number | null]> = [];
  if (after.length > 0) {
    for (let ze = W; ze <= L; ze++) {
      if (!closes(ze)) continue;
      for (let zs = 0; zs + W <= ze; zs++) {
        if (zs === 0 && ze === L) continue;
        if (!opens(zs)) continue;
        if (flatId(ctx, bytes.subarray(zs, ze)) !== null) cands.push([zs, ze]);
      }
    }
  } else {
    for (let zs = 0; zs + W <= L; zs++) if (opens(zs)) cands.push([zs, null]);
  }
  const out: Array<{ span: [number, number]; id: number }> = [];
  for (const [zs, ze] of cands) {
    // What `entitiesIn` reports from this start: the longest learnt whole…
    const hit = longestWholeFrom(ctx, bytes, zs, zs + W, false, flatAt, cache);
    if (hit === null || (ze !== null && hit.span[1] !== ze)) continue;
    if (!closes(hit.span[1])) continue;
    // …that no other reported span contains: none from an earlier start
    // reaches as far.
    let contained = false;
    for (let st = 0; st < zs && !contained; st++) {
      contained = longestWholeFrom(
        ctx,
        bytes,
        st,
        Math.max(hit.span[1], st + W),
        false,
        flatAt,
        cache,
      ) !== null;
    }
    if (!contained) out.push(hit);
  }
  return out;
}

/** The question's own entity: of the climb's points the question holds whole,
 *  the one that says most of it, exactly or under the response's equivalence, that has
 *  continuations of its own — `[start, end)` in the question, or null.
 *  `learnt`: only a thing learnt WHOLE, with company of its own as well
 *  (`entitiesIn`'s law), not a piece that inherits continuations. */
export function heldEntity(
  ctx: MindContext,
  learnt = false,
): [number, number] | null {
  const asked = ctx._edgeAsked, points = asked?.points;
  if (asked === null || points === undefined) return null;
  const all = asked.raw.length, W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  const says = saysIn(asked.bytes);
  let best:
    | { span: [number, number]; said: number; exact: boolean }
    | null = null;
  for (const id of points.slice(0, chainReach(W))) {
    const raw = read(ctx, id, all);
    if (raw.length < W || raw.length + W > all) continue;
    // As the question writes it, then as it compares.
    let at = indexOf(asked.raw, raw, 0);
    const exact = at >= 0;
    if (!exact) at = indexOf(asked.bytes, offsetCanon(ctx, raw), 0);
    const said = at < 0 ? 0 : says([[at, at + raw.length]]);
    if (
      said === 0 ||
      (best !== null &&
        (said < best.said || (said === best.said && (best.exact || !exact))))
    ) continue;
    if (!cachedHasNext(ctx, id, cache)) continue;
    if (learnt && !ctx.store.learntWhole(id)) continue;
    best = { span: [at, at + raw.length], said, exact };
  }
  return best?.span ?? null;
}
