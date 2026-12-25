// mechanisms/recall.ts — Recall by resonance (Grounding VI).
//
// The recall mechanism resonates the whole query's gist against the content
// index and grounds the learned form it holds: the question itself first, then
// the forms the response proposes, each under the one law (held.ts).

import { phraseCap, significanceBar, twoQuanta } from "../../geometry.js";
import type { MindContext } from "../types.js";
import { read, resolve } from "../primitives.js";
import { oneSpanApart } from "../../bytes.js";
import { flatId, keyEnds } from "../canonical.js";
import {
  answersOtherQuestions,
  answersUnasked,
  hubBound,
  licensedReading,
  omissionToldApart,
  otherInstance,
  unlicensedSwap,
  writesTheQuestion,
} from "../traverse.js";
import { project, reverseContext, voicesDisplacedFiller } from "../match.js";
import { CONCEPT, STEP } from "../graph-search.js";
import { restates as lawRestates } from "../derivation.js";
import type { PipelineMechanism, Precomputed } from "../pipeline-mechanism.js";
import { Held } from "../held.js";
import { rItem, rNode } from "../trace.js";

/** THE EXCHANGES THE QUESTION ALMOST IS, PROPOSED BY STRUCTURE.  A question
 *  that goes on from a stored context with (nearly) that context's own learnt
 *  continuation is, to one local span, the context that continuation
 *  completes — an accumulated exchange asked with one span of its last turn
 *  changed.  The vector cannot be trusted to propose it (every context of the
 *  same exchange is its near neighbour), and the structure can, exactly: the
 *  longest stored form the question OPENS with (`keyEnds`), each of its
 *  continuations, and between them the question's own bytes (up to W — read
 *  from the question, never assumed).  The question's last turn and the
 *  learnt one are one local span apart (`oneSpanApart`) and share a window at
 *  least — below one, byte identity is not evidence — and the join is itself
 *  a stored form.  The question as written is stored nowhere (the exact tier
 *  ran first), so the corpus never told the two apart.  One hash per opening,
 *  one probe per join. */
function spelledWholes(ctx: MindContext, query: Uint8Array): number[] {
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
      const shared = oneSpanApart(query.subarray(open + sep), learnt, W);
      if (shared === null || shared < W) continue;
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

export interface RecallResult {
  bytes: Uint8Array;
  echoed: boolean;
  accounted: Array<[number, number]>;
  moves: number;
  /** See {@link import("../pipeline-mechanism.js").MechanismResult.premise}. */
  premise?: boolean;
  /** See {@link import("../pipeline-mechanism.js").MechanismResult.replaced}. */
  replaced?: boolean;
}

/** WHETHER THE CORPUS SAYS THIS FORM ANSWERS ANOTHER QUESTION.  Geometry cannot
 *  tell a swapped word from damage; only what the store holds can.  Asked of
 *  every form recall would voice, whoever proposed it; the refusal is traced.
 *  `answer` is the continuation it would voice, `proposed` the response's other
 *  forms, `named` whether the question names what this one is about. */
function refused(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
  answer: Uint8Array | null,
  proposed: readonly number[],
  named: boolean | null,
): boolean {
  const form = read(ctx, id, phraseCap(query.length, ctx.space.maxGroup) + 1);
  const refuse = (
    step: string,
    why: string,
    shown: ReturnType<typeof rItem>[] = [],
  ): true => {
    ctx.trace?.step(
      step,
      [rItem(query, "query"), rNode(ctx, id, "anchor")],
      shown,
      `refused — ${why}`,
    );
    return true;
  };
  // The question's frame around another filler: the continuation speaks of the
  // form's own (traverse.ts, `otherInstance`).
  const co = otherInstance(ctx, form);
  if (co !== null) {
    return refuse(
      "coInstanceAnchor",
      "the anchor is another instance of the question's frame, and its " +
        "continuation speaks of its own filler",
      [rItem(form.subarray(co.span[0], co.span[1]), "filler")],
    );
  }
  // A stretch cut from a question answers for all of it: `What is the currency
  // of`, whose question goes on to France, is not Japan's.
  if (pre.within?.names(id, proposed) === false) {
    return refuse(
      "anchorNotHeld",
      "the question this stretch is part of writes something else in place of " +
        "a piece of the form",
    );
  }
  // One part swapped, whatever fills it: it answers only when the corpus
  // licenses the two as equivalent (`unlicensedSwap`).  Where the question names
  // what the form is about, the other part is what it asks past it.
  const swap = named ? null : unlicensedSwap(ctx, form);
  if (swap !== null) {
    return refuse(
      "unlicensedSwap",
      "the anchor is the question with one span swapped, and the corpus " +
        "licenses no equivalence between the two",
      [
        rItem(form.subarray(swap.stored[0], swap.stored[1]), "stored"),
        rItem(query.subarray(swap.asked[0], swap.asked[1]), "asked"),
      ],
    );
  }
  // One span left out, where another proposed form opens and closes alike
  // around something else: the bytes are short for both (tempting-but-wrong 12).
  if (
    omissionToldApart(ctx, id, [
      ...proposed,
      ...(ctx._edgeAsked?.points ?? []),
      ...(ctx._edgeAsked?.forms ?? []),
    ])
  ) {
    return refuse(
      "omissionToldApart",
      "the anchor is the question with one span left out, and another " +
        "proposed form opens and closes alike around something else",
    );
  }
  if (answer === null) return false;
  // An answer to another question about one of the question's own subjects.
  if (
    answersOtherQuestions(ctx, id, query.length, form.length) ||
    answersUnasked(ctx, query, pre.rec.sites, answer, [form])
  ) {
    return refuse(
      "unaskedAnchor",
      "the anchor answers other questions, and this one names none of its " +
        "continuations",
    );
  }
  if (voicesDisplacedFiller(ctx, query, form, answer)) {
    return refuse(
      "displacedFiller",
      "the anchor's continuation speaks the anchor's own occupant of a " +
        "position this query fills differently",
      [rItem(answer, "withheld")],
    );
  }
  return false;
}

/** Recall the answer by resonating the whole query against the content index. */
export async function recallByResonance(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<RecallResult | null> {
  const t = ctx.trace?.enter("recallByResonance", [
    rItem(query, "query"),
  ]);
  const nothing: Array<[number, number]> = [];
  const ground = (
    bytes: Uint8Array | null,
    note: string,
    accounted: Array<[number, number]>,
    moves: number,
    echoed = false,
  ): RecallResult | null => {
    t?.done(
      bytes === null
        ? []
        : [rItem(bytes, "answer", resolve(ctx, bytes) ?? undefined)],
      note,
    );
    return bytes === null ? null : {
      bytes,
      echoed,
      accounted,
      moves,
    };
  };

  // 0. Exact self-match — content-addressed, deterministic.
  const qId = pre.queryResolved;
  if (qId !== null) {
    const rev = ctx.store.prevFirst(qId, hubBound(ctx));
    const g = reverseContext(ctx, qId, pre.content, rev);
    if (g !== null) {
      return ground(
        g,
        rev.length === 1
          ? "exact self-match — reverse recall to the sole predecessor"
          : "exact self-match — reverse recall to the best-resonating predecessor",
        nothing,
        STEP,
      );
    }
  }

  // (0b. ARGUMENT BINDING — the query's sole edge-source constituent, its
  // continuation followed — is the cover's site + followed edge, answered by
  // the cover under its output law and taken on by the walk: the product
  // voices the form's replacement alone when the question has an ask, the
  // cover accounts the evidence that named its step and declares what it
  // voices, and a chain's intermediate fact is not voiced.  Measured on 900
  // fresh questions: the 293 answers it won are the cover's.)

  // The response's ONE top-k read (Precomputed.resonance) — the same list the
  // frame inventory is assembled from, so a query that reaches both pays for a
  // single ANN query rather than two identical ones.
  const whole = await pre.resonance();
  if (whole.length === 0) {
    return ground(null, "empty store — nothing to resonate with", [], 0);
  }
  const top = whole[0];
  ctx.trace?.step(
    "resonate",
    [rItem(query, "query-gist")],
    whole.map((h) => rNode(ctx, h.id, "hit", h.score)),
    `resonate the whole-query gist → ${whole.length} nearest learnt form(s)`,
  );

  // 1. Self-match.  The index proposes the hits that may be the question itself;
  // their bytes decide (invariant 3).
  // A hit RESTATES the query when its bytes are the query's own — exactly,
  // or under the response's equivalence (a case/width twin).  Restating
  // hits may only conclude through disciplined reverse recall: voicing
  // their bytes echoes the query back at itself (never an answer — the
  // same principle that keeps cast from voicing stored questions), and
  // projecting them forward is reverse recall's containment failure in the
  // other direction — "whatever followed these bytes in some document".
  // THE EQUALITY READING of the restatement law: this tier rejects an answer
  // that IS the question (an echo), and a proper fragment is handled by the
  // tier's own subspan tests further down — so the law is asked with `whole`.
  const restates = (b: Uint8Array): boolean =>
    lawRestates(query, b, 0, { equate: ctx.canon, whole: true });
  // THE SAME TIER, PROPOSED AND DECIDED BY STRUCTURE FIRST (invariant 3: the
  // exact reading before the estimate).  No likeness is a witness here: how
  // far one byte moves it depends on what the byte stands in, not on whether
  // the exchange is the same.
  //
  // ONE exchange named answers; several are an ambiguity the exact reading
  // found, and the estimate below may not override it (tempting-but-wrong 12).
  const spelled = spelledWholes(ctx, query).filter((id) =>
    id !== qId && !restates(read(ctx, id))
  );
  for (const id of spelled.length === 1 ? spelled : []) {
    const g = await project(ctx, id, pre.content);
    if (g !== null) {
      return ground(
        g,
        "self-match — the question is a learnt exchange but for one local span (the context its own opening leads to)",
        [[0, query.length]],
        STEP,
      );
    }
  }
  // The bytes decide what is proposed here, so whatever is above chance may be
  // proposed; only a hit read as the query ITSELF is held to the identity bar.
  const propose = significanceBar(ctx.store.D);
  if (spelled.length < 2 && top.score >= propose) {
    for (const h of whole) {
      // The identity claim is PER HIT, not per tier: hits are ranked
      // nearest-first, and grounding one below the bar under this tier's
      // "near-identical" label would launder byte-overlap noise (observed:
      // "merci" projecting through the unrelated near hit "meraih").
      if (h.score < propose) break;
      const own = read(ctx, h.id);
      // THE QUESTION WRITTEN DIFFERENTLY: one part apart, and that part the
      // same thing (`identicalAt`) — a typo, a variant spelling.  Recognition
      // reads bytes, so no cover site holds it; its continuation is this
      // question's answer.  The vector proposed the hit; the bytes decide.
      if (
        h.id !== qId && !restates(own) &&
        writesTheQuestion(ctx, own, whole.map((x) => x.id))
      ) {
        const g = await project(ctx, h.id, pre.content);
        if (g !== null) {
          return ground(
            g,
            "self-match — the hit is the question written differently (an identical part)",
            [[0, query.length]],
            STEP,
          );
        }
      }
      if (h.id === qId || restates(own)) {
        const rev = ctx.store.prevFirst(h.id, hubBound(ctx));
        const g = reverseContext(ctx, h.id, pre.content, rev);
        if (g !== null) {
          return ground(
            g,
            rev.length === 1
              ? "perfect self-match — reverse recall to the sole predecessor"
              : "perfect self-match — reverse recall to the best-resonating predecessor",
            nothing,
            STEP,
          );
        }
      }
    }
  }

  // 2. THE FORMS PROPOSED: the one that explains most of the question, the
  // climb's first point of attention, the nearest gist.  Votes and gists say
  // where to look, never that the question says it: a form answers when the
  // question HOLDS it (held.ts) and the corpus does not say it answers another
  // question.
  const roots = top.score >= significanceBar(ctx.store.D)
    ? (await pre.attention()).roots
    : [];
  const proposed = [...whole.map((h) => h.id), ...roots.map((r) => r.anchor)];
  const fullest = pre.held.fullest(proposed);
  const most = phraseCap(query.length, ctx.space.maxGroup) + 1;
  let premise: RecallResult | null = null;
  let echo: number | null = null;
  for (
    const id of new Set([
      ...(fullest === null ? [] : [fullest]),
      ...roots.slice(0, 1).map((r) => r.anchor),
      top.id,
    ])
  ) {
    const g = await project(ctx, id, pre.content);
    // A form the whole question writes in full asks nothing of another's.
    const elided = pre.within?.elided(id, query) ?? null;
    if (g !== null && elided !== null) {
      return ground(
        g,
        "the question writes this form in full, part of it outside this stretch",
        elided.map((span): [number, number] => [...span]),
        CONCEPT,
      );
    }
    // An equivalence the corpus shows is read before anything is weighed: the
    // question is asked as the form would say it, each such part a paid act.
    const as = licensedReading(ctx, read(ctx, id, most));
    const held = as === null ? pre.held : new Held(ctx, as.bytes);
    const named = held.names(id, proposed);
    if (refused(ctx, query, pre, id, g, proposed, named)) continue;
    // A topic beside another that names nothing is read to the letter.
    const beside = pre.within !== undefined && named !== true;
    const reading = named === false ? null : held.holds(id, proposed, beside);
    // A stretch of a question is a topic of its own when it says most of a form,
    // or what the form is about: `Thank you very much!` closes any exchange.
    const holds = !beside || held.says(id) ? reading : null;
    if (holds === null && named !== true) {
      ctx.trace?.step(
        "anchorNotHeld",
        [rItem(query, "query"), rNode(ctx, id, "anchor")],
        [],
        named === false
          ? "refused — the question writes something else where the form writes what it is about"
          : "refused — the question holds too little of what tells the form from the others",
      );
      continue;
    }
    // A piece of the question handed back is never its answer.
    const said = g ?? read(ctx, id);
    if (restates(said) || lawRestates(query, said, 0, { proper: true })) {
      continue;
    }
    if (g === null) {
      if (holds !== null) echo ??= id;
      continue;
    }
    const accounted = (holds ?? held.spans(id)).map((span): [number, number] =>
      as === null ? [...span] : as.back(span)
    );
    // A form written in full is read, not approximated.
    const written = holds !== null && held.writes(id);
    const moves = written && as === null
      ? STEP
      : CONCEPT * (1 + (as === null ? 0 : as.parts));
    // A form the question writes in full is one of its topics: what it asks past
    // it is another's — unless it stands where the question names a thing.
    if (
      !held.asksAnother(id, proposed) &&
      (written || !held.asksPast(id, g, proposed))
    ) {
      const found = ground(
        g,
        holds !== null
          ? "the question holds this form"
          : "the question names what this form is about, and asks nothing past it",
        accounted,
        moves,
      );
      return written ? found : found && { ...found, replaced: true };
    }
    premise ??= {
      bytes: g,
      echoed: false,
      accounted,
      moves,
      premise: true,
      replaced: true,
    };
  }

  // The refusal.  A form the question holds and that leads nowhere is its own
  // read-out, and says so (`echoed`).
  if (echo !== null) {
    return ground(
      read(ctx, echo),
      "last resort: the held form's own bytes (echo, not grounded)",
      [],
      0,
      true,
    );
  }
  ground(null, "no proposed form is held by the question", [], 0);
  return premise;
}

// ── Pipeline mechanism ──────────────────────────────────────────────────────

export const recallMechanism: PipelineMechanism = {
  name: "recall",
  provenance: "recall",
  // Recall's floor is free to state (one STEP-grade projection) and its run
  // gates its own tiers — no expensive investment happens inside floor, so
  // there is nothing to guard with worthRunning here: the pipeline's own
  // check prunes run() against the incumbent.
  async floor(_ctx, _query, _pre, _worthRunning) {
    return STEP;
  },
  async run(ctx, query, pre) {
    const r = await recallByResonance(ctx, query, pre);
    if (!r) return [];
    return [{
      bytes: r.bytes,
      accounted: r.accounted,
      moves: r.moves,
      provenance: r.echoed ? "recall-echo" : "recall",
      used: new Set<number>(),
      ...(r.premise ? { premise: true } : {}),
      ...(r.replaced ? { replaced: true } : {}),
    }];
  },
};
