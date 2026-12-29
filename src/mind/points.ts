// points.ts — the points of a question no reading placed, as its instances hold them.

import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
import { bytesEqual, indexOf } from "../bytes.js";
import { corpusN, hubBound } from "./scale.js";
import { decodeText } from "./rationale.js";
import { discriminates } from "./substitution.js";
import {
  edgeAncestors,
  oldest,
  rarestWindow,
  sharedReachMemo,
} from "./traverse.js";
import { explainsMost } from "./evidence.js";
import { instanceCap } from "../geometry.js";
import { oldestContexts } from "./windows.js";
import { rNode } from "./trace.js";
import { read } from "./primitives.js";

/** THE POINTS THE QUESTION HOLDS OTHERWISE THAN BYTE FOR BYTE.  Recognition
 *  matches bytes, so two spellings of a stored form are no site of it.  The
 *  consensus climb PROPOSES the form (its points), and the question's bytes
 *  DECIDE, by one of two readings:
 *
 *  - UNDER THE EQUIVALENCE — `Man At Bath` (2Wiki title-cases its questions)
 *    for the stored `Man at Bath`: the canonical question contains the point's
 *    canonical spelling (a canonicalizer that keeps offsets), at that span;
 *  - WITH ONE SPAN LEFT OUT (`leftOut`) — `Frances Carpenter` for the stored
 *    `Frances Aretta Carpenter`, an exchange asked without one of its words
 *    or one of its bytes: the question writes the form's opening and its
 *    close one after the other.  Every byte the question spells there is the
 *    form's, so nothing is claimed that the question does not witness; what
 *    it leaves out names the form only where the corpus does not tell that
 *    position apart (`discriminates`, over the response's proposals) and no
 *    other proposed form holds what the question writes there byte for byte
 *    (the exact reading stands, tempting-but-wrong 12).
 *
 *  A point the question spells byte for byte is recognition's, not this
 *  reading's.  Only once the climb has run; at least `minLen` bytes held. */
export function heldPoints(
  ctx: MindContext,
  minLen: number,
): Array<{ start: number; end: number; payload: number; leftOut?: true }> {
  return ctx.meter
    ? ctx.meter.timeSync("heldPoints", () => heldPointsOf(ctx, minLen))
    : heldPointsOf(ctx, minLen);
}

/** One reading per climb: the points are an array the climb hands over once
 *  per response, and the cover, the instance reading and the pipeline ask the
 *  same question of it. */
const heldPointsMemo = new LifeMemo<
  Map<
    number,
    {
      canon: (b: Uint8Array) => Uint8Array;
      raw: Uint8Array;
      out: Array<
        { start: number; end: number; payload: number; leftOut?: true }
      >;
    }
  >
>(() => new Map());

function heldPointsOf(
  ctx: MindContext,
  minLen: number,
): Array<{ start: number; end: number; payload: number; leftOut?: true }> {
  const asked = ctx._edgeAsked;
  if (asked === null || asked.points === undefined) return [];
  const canon = ctx.canon ?? same;
  const memo = heldPointsMemo.of(asked.points);
  const hit = memo.get(minLen);
  if (hit !== undefined && hit.canon === canon && hit.raw === asked.raw) {
    return hit.out;
  }
  const out: Array<
    { start: number; end: number; payload: number; leftOut?: true }
  > = [];
  memo.set(minLen, { canon, raw: asked.raw, out });
  const short: Array<{
    start: number;
    end: number;
    payload: number;
    leftOut: true;
    form: Uint8Array;
    note: string;
  }> = [];
  const W = ctx.space.maxGroup;
  // A form with a span left out is at most twice what the question holds of
  // it (`leftOut`): the instance scale.
  const cap = instanceCap(asked.bytes.length);
  for (const id of asked.points) {
    // The length decides most points, and the store sums it under the cap
    // (memoised once exact): no bytes are rebuilt for a point too short or
    // too long to be held.
    const len = ctx.store.contentLen(id, cap);
    if (len < minLen || len >= cap) continue;
    const raw = read(ctx, id, cap);
    if (raw.length < minLen || raw.length >= cap) continue;
    const form = canon(raw);
    if (form.length !== raw.length) continue;
    const at = raw.length < asked.bytes.length
      ? indexOf(asked.bytes, form, 0)
      : -1;
    if (at >= 0) {
      if (
        ctx.canon !== null &&
        !bytesEqual(asked.raw.subarray(at, at + raw.length), raw)
      ) out.push({ start: at, end: at + raw.length, payload: id });
      continue;
    }
    const lo = leftOut(asked.bytes, form, W);
    if (lo === null || lo.end - lo.start < minLen) continue;
    // Another form that opens and closes so, around something else, and
    // leads elsewhere, tells the position apart: the question names neither.
    if (
      discriminates(ctx, raw, lo.open, raw.length - lo.close, id, [
        ...asked.points,
        ...(asked.forms ?? []),
        ...framedAlike(ctx, raw, lo),
      ])
    ) continue;
    short.push({
      start: lo.start,
      end: lo.end,
      payload: id,
      leftOut: true,
      form,
      note: `the question writes this form's opening (${lo.open} bytes) and ` +
        `its close (${lo.close}) with ${
          raw.length - lo.open - lo.close
        } left out between, and no other proposed form tells that position apart`,
    });
  }
  // TWO FORMS THE SAME BYTES ARE SHORT FOR, leading to different things, name
  // neither: `Frances Carpenter` is `Frances Aretta Carpenter` without her
  // middle name and `Frances Carpenter Jr.` without his suffix.  (A form held
  // over MORE of the question is another matter — an exchange and the same
  // exchange a turn longer — and the composition weighs the two.)
  const leads = (id: number) => ctx.store.nextFirst(id, hubBound(ctx));
  for (const h of short) {
    const mine = new Set(leads(h.payload));
    if (
      short.some((o) =>
        o.payload !== h.payload && o.start === h.start && o.end === h.end &&
        !leads(o.payload).some((n) => mine.has(n))
      )
    ) continue;
    // …and so does a proposed form that holds what the question writes there
    // byte for byte (a `Frances Carpenter` of the corpus's own, or a longer
    // name that opens so): the exact reading found the bytes elsewhere, and
    // what was left out cannot say which is meant (tempting-but-wrong 12).
    // Unless that form holds this very one too: then it is this form written
    // on, and what the question writes is this form's inside it.
    const written = asked.bytes.subarray(h.start, h.end);
    if (
      [...asked.points, ...(asked.forms ?? [])].some((p) => {
        if (p === h.payload || !ctx.store.hasNext(p)) return false;
        if (short.some((o) => o.payload === p)) return false;
        const other = canon(read(ctx, p, cap));
        return indexOf(other, written, 0) >= 0 &&
          indexOf(other, h.form, 0) < 0;
      })
    ) continue;
    if (ctx.meter) ctx.meter.heldLeftOut++;
    ctx.trace?.step(
      "heldLeftOut",
      [rNode(ctx, h.payload, "point")],
      [{
        text: decodeText(asked.raw.subarray(h.start, h.end)),
        node: h.payload,
        role: "held",
        span: [h.start, h.end],
      }],
      h.note,
    );
    out.push({
      start: h.start,
      end: h.end,
      payload: h.payload,
      leftOut: true,
    });
  }
  return out;
}

const same = (b: Uint8Array): Uint8Array => b;

/** The forms the rarest window of `raw`'s opening and close reaches: whatever
 *  opens and closes as it does holds every one of them, so that one reaches
 *  them all, and past the hub bound they are its oldest.  Neither
 *  votes nor vectors need propose a form for it to tell a position apart. */
function framedAlike(
  ctx: MindContext,
  raw: Uint8Array,
  { open, close }: { open: number; close: number },
): Iterable<number> {
  const best = rarestWindow(ctx, raw, Infinity, [
    [0, open],
    [raw.length - close, raw.length],
  ]);
  if (best === null) return [];
  const { roots, saturated } = edgeAncestors(
    ctx,
    best,
    corpusN(ctx),
    sharedReachMemo(ctx),
  );
  return saturated
    ? oldestContexts(ctx, best, hubBound(ctx))
    : oldest(ctx, roots, Infinity);
}

/** WHERE `q` HOLDS `form` WITH ONE SPAN LEFT OUT: the form's opening and its
 *  close, each at least one window, written one after the other — `Frances
 *  Carpenter` for the stored `Frances Aretta Carpenter`, a learnt exchange
 *  asked without one of its words.  What is held must be most of what the form
 *  says (`explainsMost`): less, and the question spells two of its pieces, not it.
 *  What the question goes on to write for a window more is not left out.  The
 *  longest opening is read first, then the longest close after it. */
function leftOut(
  q: Uint8Array,
  form: Uint8Array,
  W: number,
): { start: number; end: number; open: number; close: number } | null {
  const L = form.length;
  if (L < 2 * W + 1) return null;
  const head = form.subarray(0, W);
  for (let at = indexOf(q, head, 0); at >= 0; at = indexOf(q, head, at + 1)) {
    let open = W;
    while (open < L - 1 && q[at + open] === form[open]) open++;
    const written = open;
    for (; open >= W; open--) {
      const most = Math.min(L - open - 1, q.length - at - open);
      // A close shorter than one window is no evidence of the form's close —
      // unless what is left out is itself within one window, the tolerance
      // a site has everywhere: the form's last mark, a
      // letter of its last word.
      for (let close = most; close >= 0; close--) {
        if (close < W && L - open - close > W) break;
        // …and with no close at all, only where the question ends too: what
        // it writes on stands in the left-out bytes' place, and that is
        // another thing said there (`the answer is 2+2` for `the answer is
        // 4`), not the form with its end left out.
        if (close === 0 && at + open !== q.length) break;
        if (close > 0 && q[at + open + close - 1] !== form[L - 1]) continue;
        if (
          !bytesEqual(
            q.subarray(at + open, at + open + close),
            form.subarray(L - close),
          )
        ) continue;
        if (!explainsMost(form, [[0, open], [L - close, L]])) break;
        if (written >= open + close + W) break;
        return { start: at, end: at + open + close, open, close };
      }
    }
  }
  return null;
}
