// reasoning.ts — multi-hop reasoning + multi-topic fusion.
//
//   reason       — extend an answer forward across facts (multi-hop)
//   fuseAttention — answer what an answer leaves unexplained (multi-topic)
import { rItem, rNode } from "./trace.js";

import { bytesEqual, concat2, concatBytes, indexOf } from "../bytes.js";
import { Held } from "./held.js";
import type { MindContext } from "./types.js";
import { read, resolve } from "./primitives.js";
import { phraseCap, twoQuanta } from "../geometry.js";
import {
  guidedFirst,
  hubBound,
  namedContinuations,
  offsetCanon,
} from "./traverse.js";
import { unspoken, type WindowIndex, windowIndex } from "./evidence.js";
import { containsSpan, follow, orderedRuns } from "./match.js";
import { joinWithBridge, pivotInto } from "./resonance.js";
import {
  clipped,
  closed,
  closeOver,
  type ClosureLayer,
  type Continuation,
  type DerivationState,
  type Offer,
  placeOf,
  restates,
  type Span,
  spanBytes,
  unexplainedSpans,
  type Witness,
} from "./derivation.js";
import type { Precomputed } from "./pipeline-mechanism.js";
import type { Rationale } from "./rationale.js";
import { STEP } from "./graph-search.js";

/** What one ADMITTED transition did to the question, published on the meter:
 *  the bytes its witnesses CARRIED and the remainder the move DRAINED.  The two
 *  transitions that go through the law — the walk's steps and the fusion —
 *  report through this one function, so the two counters have one spelling.
 *  Write-only (meter.ts contract 1). */
function meterTransition(
  ctx: MindContext,
  before: DerivationState,
  after: DerivationState,
  witnesses: ReadonlyArray<Witness>,
): void {
  if (!ctx.meter) return;
  for (const w of witnesses) {
    if (w.window) ctx.meter.reasonCarriedBytes += w.window[1] - w.window[0];
  }
  ctx.meter.closureDrainedBytes += spanBytes(before.remainder) -
    spanBytes(after.remainder);
}

/** Extend a grounded answer forward across facts (multi-hop reasoning) — the
 *  WALK, run as one layer of the closure engine ({@link walkLayer}).
 *  Pivots on the longest unconsumed learnt context each answer contains,
 *  then follows the pivot's continuation to the next fact.  **The chain ends
 *  when it STOPS, never when a count runs out**: every exit is a refusal (no
 *  pivot, no forward step, no question material carried) and the walk is bounded
 *  by the material and the graph — `consumed` refuses to revisit a node.  There
 *  is no hop allowance, so this doc deliberately names no `cfg` capacity: the
 *  cover prices every hop at `STEP` and lets the search decide the depth, and a
 *  second count here would be a second decision about the same thing.
 *  `preConsumed` carries node ids already
 *  spoken for by the grounding stage (cover/extract/CAST).  `voiced` carries
 *  the BYTES of the anchors a mechanism declared it voiced (its `used` set),
 *  when it declared one — see the pivot's own containment rule.  `pre` is the
 *  response's shared pre-computation — the post-grounding stages read the
 *  same container the mechanisms did. */
export function reason(
  ctx: MindContext,
  query: Uint8Array,
  d0: DerivationState,
  preConsumed: ReadonlySet<number>,
  pre: Precomputed,
  voiced: readonly Uint8Array[] = [],
): Promise<DerivationState> {
  return closeOver(d0, query, ctx.space.maxGroup, [
    walkLayer(ctx, query, preConsumed, pre, voiced),
  ]);
}

/** The multi-hop walk as a {@link ClosureLayer}: it OFFERS a forward absorb or a
 *  pivot, the law admits.  Its preamble — the two guards that say the question
 *  was already answered by the query's own position in the graph, and the
 *  pre-consumption of what the grounding spoke for — runs on the FIRST offer,
 *  against the state the engine hands it; a guard that fires makes that first
 *  offer `null`, so the walk ends where it begins and reports nothing more. */
export function walkLayer(
  ctx: MindContext,
  query: Uint8Array,
  preConsumed: ReadonlySet<number>,
  pre: Precomputed,
  voiced: readonly Uint8Array[] = [],
): ClosureLayer {
  /** The preamble ran (on the first offer), and whether a guard stopped it. */
  let begun = false;
  let stopped = false;
  let groundedId: number | null = null;
  let groundedPrev: number[] | null = null;
  let startedFrom: Uint8Array = new Uint8Array(0);
  // Consume a node and its neighbours for pivot-cycle prevention — CAPPED at
  // the hub bound, via the store's LIMITed edge reads: a common continuation's
  // reverse fan-in (and a hub context's forward fan-out) is corpus-sized, and
  // no per-hop operation may grow with the corpus.  The cap follows the one
  // convention every fan-out decision uses (first √N in the relation's own
  // read order); a pivot suppressed only by a beyond-cap neighbour may now
  // fire — the same visibility trade chooseNext documents.
  const bound = hubBound(ctx);
  const consumed = new Set<number>();
  /** The windows each product of this derivation holds — what of the question
   *  the derivation has already restated, so a later step is NAMED only by
   *  question material none of them said. */
  const spoken: WindowIndex[] = [];
  const speak = (product: Uint8Array) =>
    spoken.push(windowIndex(offsetCanon(ctx, product), ctx.space.maxGroup));
  /** `prev` lets a caller hand in an already-read reverse-edge list — hop 0
   *  reuses the guard's, below, instead of re-reading it. */
  const consumeNode = (
    id: number | null,
    prev?: readonly number[],
  ) => {
    if (id === null) return;
    consumed.add(id);
    for (const p of prev ?? ctx.store.prevFirst(id, bound)) consumed.add(p);
  };
  const consumeAll = (id: number | null) => {
    if (id === null) return;
    consumeNode(id);
    for (const n of ctx.store.nextFirst(id, bound)) consumed.add(n);
  };

  /** THE PREAMBLE — true when the walk may proceed. */
  const begin = async (d0: DerivationState): Promise<boolean> => {
    const answer = d0.product;
    startedFrom = answer;
    speak(answer);
    // Echo guard: a query that is ITSELF a learnt continuation (some context's
    // answer) is being asked back at the system — hopping forward from it would
    // chain through the very fact that produced it and echo the conversation
    // back.  The grounded answer alone is the honest read-out.  Deliberately a
    // broad structural gate; pinned by test/31-audit.
    const qId = pre.queryResolved;
    if (qId !== null && ctx.store.prevCount(qId, 1) > 0) {
      // THE ECHO GUARD, NAMED — the audit's point 1 could not attribute two real
      // walks that stopped with no note at all, and this is where one of them went:
      // the query IS a learnt continuation, so the reasoner returns the grounded
      // read-out and never offers anything.  Without this note the walk looks like
      // an unexplained stop; with it, "no note" can only mean the offer was never
      // asked.  No decision changes: the guard returns exactly where it did.
      ctx.trace?.step(
        "echoGuard",
        [rItem(query, "query")],
        [],
        "the query is itself a learnt continuation — answering the grounded read-out without walking",
      );
      return false;
    }

    // Hop 0's resolve and reverse read, computed once and handed down to the
    // loop (`groundedId`, `groundedPrev`).  (A guard that stopped here when the
    // grounded answer is one of the query's own continuations — "answered
    // directly" — was measured redundant with the walk's own stops over the
    // suite and three 2Wiki fixtures, and removed.)
    groundedId = resolve(ctx, answer);
    groundedPrev = groundedId === null
      ? null
      : ctx.store.prevFirst(groundedId, bound);
    // Pre-consume whatever the grounding stage already spoke for.  (Widening
    // each node to its halo siblings — one ANN query per node — was measured
    // to change no answer, and removed.)
    for (const id of preConsumed) consumeNode(id);
    return true;
  };

  // ── THE WALK, AS THE LAW'S ───────────────────────────────────────────
  //
  // This function no longer decides whether a step may be taken: it OFFERS a
  // continuation — a forward step from the answer's own learnt edge, or a pivot
  // on a learnt context the answer contains — and `derivation.ts`'s law admits
  // or refuses it.  The state it offers against is the pipeline's own: the
  // grounding's remainder (what the question still owes), its accounting, its
  // cost.
  //
  // NO ALLOWANCE: THE CHAIN ENDS WHEN IT STOPS.  Every exit below is the law —
  // no pivot, no forward step, no question material carried — and the walk is
  // bounded by the material and the graph rather than by a count: the law
  // requires each step to engage what is left (or to move to new structure),
  // and `consumed` refuses to revisit a node.  `recallQueryK` no longer bounds
  // the reasoner here; it keeps its other roles (the pivot's probe budget, the
  // resonance limits).
  //
  // Measured before removing the allowance: test/89 — the corpus-cost guard, the
  // heaviest case in the suite — is green and no slower without it (27 s against
  // 30 s); and raising it from 12 to 200 changed neither the answer nor
  // `pivotSteps` on the chain fixtures.
  const qv = pre.content;
  // NO PRODUCER OWNS THE NEXT STEP.  A grounding that declared what it voiced
  // (cast/join) used to MOVE through any further term inside its answer,
  // unasked — `Who is the director of The Jerk?` grounded by CAST walked on to
  // `The country of citizenship of Carl Reiner is American.`  What it voiced
  // still bounds what may be pivoted through (`voiced`, pivotInto); whether a
  // step is taken is the naming rule below, the same for every mechanism.
  let hop = 0;
  let t: ReturnType<Rationale["enter"]> | undefined;
  // WHAT THE OFFERED STEP WOULD BE.  The law decides, so the accepted step is
  // traced where the decision went (`onTaken`) and a refused one is reported as
  // the law's refusal (`onRefused`) — a step is never reported before it is
  // admitted.
  let pending:
    | { kind: "absorb"; cur: Uint8Array; curId: number | null; fwd: Uint8Array }
    | { kind: "pivot"; cur: Uint8Array; pivot: number; fc: Uint8Array }
    | null = null;

  const offer: Offer = async (d) => {
    if (!begun) {
      begun = true;
      if (!(await begin(d))) {
        stopped = true;
        return null;
      }
    }
    if (ctx.meter) ctx.meter.offerRuns += 1;
    const cur = d.product;
    // The first step's `cur` IS the grounding's product, so the guard above
    // already resolved it and read its reverse edges — reuse both.
    const curId = hop === 0 ? groundedId : resolve(ctx, cur);
    consumeNode(curId, hop === 0 ? groundedPrev ?? undefined : undefined);
    hop++;

    // Forward-absorb: follow only UNCONSUMED continuations.  The gate below
    // checks an unconsumed edge EXISTS, but follow()'s chooseNext knows nothing
    // of `consumed` and may still walk to a consumed fixpoint — absorbing it
    // would repeat content the grounding stage already spoke for, so a consumed
    // fixpoint falls through to the pivot step instead.  Offered with `moves`:
    // completing the answer's OWN learnt form is an identity step, not a claim
    // about the asker's material.
    // THE READ, KEPT — its LENGTH is free and it is the only instrument the
    // bound has: a read that came back full may have been cut off, and a read
    // that came back short did not.  No second read is paid for this.
    const outs = curId !== null ? ctx.store.nextFirst(curId, bound) : [];
    const saturated = outs.length >= bound;
    // THE RE-REACH, NAMED — the audit's structural-identity case (its test G), and
    // the silent path it hid in.  MEASURED, and this is the point's closure: across
    // thirteen real questions on the trained store — the roteiro's ten plus three —
    // this note fires ZERO times.  The case, if it exists in this engine, is not on
    // that material.  It is not unimplementable, it is unobserved, and the audit's
    // own rule is that an unobserved claim stays declared as unobserved: a
    // distinction between legitimate convergence and a cycle cannot be implemented
    // responsibly before it is seen, and the brief's section 13 puts measurement
    // before code.  What exists here is the instrument that will show it the moment
    // it happens.  When every successor of the current product has already
    // been spoken for, the absorb above is skipped WITHOUT a word and the walk
    // falls to the pivot: the same structure reached again is indistinguishable
    // from having none.  This note does not change the decision — it makes the
    // state observable first, because the distinction between a legitimate
    // convergence and a cycle cannot be implemented responsibly until it is seen.
    if (
      curId !== null && outs.length > 0 && !outs.some((n) => !consumed.has(n))
    ) {
      ctx.trace?.step(
        "reachAlreadySpokenFor",
        [rItem(cur, "answer")],
        [],
        `every continuation of this product (${outs.length}) has already been spoken for — the same structure, reached again`,
      );
    }
    if (curId !== null && outs.some((n) => !consumed.has(n))) {
      const fwd = await follow(ctx, curId, qv, true);
      const fwdId = fwd !== null ? resolve(ctx, fwd) : null;
      if (
        fwd !== null && !bytesEqual(fwd, cur) &&
        (fwdId === null || !consumed.has(fwdId)) &&
        !restates(query, fwd, 0, { proper: true })
      ) {
        consumeAll(curId);
        pending = { kind: "absorb", cur, curId, fwd };
        return { product: fwd, contains: true, reaches: true, cost: STEP };
      }
      // THE ABSORB'S OWN REFUSALS, TOLD APART — a learnt continuation existed
      // and was declined, so the walk falls through to the pivot rather than
      // ending.  Which of the four reasons it was is exactly what the rationale
      // could not say before: `null` at the end of the walk is one state, and
      // this is another (AGENTS §6 — the note belongs where the mechanism emits
      // it, not in a counter beside it).
      const whyAbsorb = fwd === null
        ? "the unconsumed edge led nowhere"
        : bytesEqual(fwd, cur)
        ? "the continuation reached was the product already in hand"
        : fwdId !== null && consumed.has(fwdId)
        ? "the continuation reached had already been spoken for"
        : "this continuation only restates the question";
      ctx.trace?.step(
        "absorbCandidateRefused",
        [rItem(cur, "answer")],
        [],
        `${whyAbsorb} — falling through to the pivot`,
      );
    }

    if (saturated) {
      // THE BUDGET, NAMED — the audit's point 2.  `nextFirst` is read with a cap
      // (`hubBound`), so a saturated read may have hidden a continuation, and the
      // walk would end as if none existed.  The note says MAY, because the length
      // cannot tell a full read from a truncated one; it can only tell that this
      // is where a cut would have happened.
      ctx.trace?.step(
        "readBoundSaturated",
        [rItem(cur, "answer")],
        [],
        "the read came back full — a continuation may have been cut off by the bound",
      );
    }

    // Pivot: the longest unconsumed learnt context the answer contains.
    consumeAll(curId);
    const pivot = await pivotInto(ctx, cur, consumed, voiced);
    if (pivot === null) {
      // THE ENUMERATION, DECLARED — the one duty the law cannot perform for the
      // layer: only the layer knows that it has nothing left to offer.  Before
      // this note the walk ended in a bare `null`, indistinguishable from the
      // causes below it; a reader of the rationale could not tell "exhausted"
      // from "the candidate was refused" (AGENTS §6: a gap in instrumentation
      // is a defect IN the instrumentation).
      ctx.trace?.step(
        "enumerationExhausted",
        [rItem(cur, "answer")],
        [],
        "the layer has no further candidate — its enumeration is exhausted",
      );
      return null;
    }
    const fc = await follow(ctx, pivot, qv);
    consumeAll(pivot);
    if (
      fc === null || bytesEqual(fc, cur) ||
      restates(query, fc, 0, { proper: true })
    ) {
      // THE THREE REFUSALS, TOLD APART — a candidate was reached and declined,
      // which is NOT the same state as having none: the law reads both as "no
      // continuation", but the rationale should not.
      const why = fc === null
        ? "the pivot's context carried no continuation"
        : bytesEqual(fc, cur)
        ? "the continuation reached was the product already in hand"
        : "this continuation only restates the question";
      ctx.trace?.step(
        "pivotCandidateRefused",
        [rItem(cur, "answer")],
        [],
        `${why} — refused`,
      );
      return null;
    }
    // THE STEP THE QUESTION ASKS FOR.  The hop `follow` took is NAMED when one
    // of its establishing contexts is witnessed by what of the question no
    // product has restated yet, plus the pivot itself (traverse.ts,
    // `namedContinuations`): `Where was the place of death of the director of
    // film Beat Girl?` names `Edmond T. Gréville place of death` once the first
    // hop has restated `director` and `Beat Girl` — and `Who is the father of
    // Frederick II?` names nothing past `Peter III of Aragon`, because `father`
    // was restated by the hop that reached him.  A named step MOVES to structure
    // the question asked for, so it is admitted on that ground; an unnamed one
    // must carry the question's remainder as before, and from a CLOSED
    // derivation — nothing left owed — it is not offered at all: the question
    // asks for no further step, and the law would otherwise admit any.
    const asked = ctx._edgeAsked;
    let named = false;
    if (asked !== null) {
      const unsaid = {
        bytes: asked.bytes,
        index: unspoken(asked.index, spoken),
      };
      const names = namedContinuations(ctx, pivot, unsaid);
      const hop = guidedFirst(ctx, pivot);
      named = names !== null && hop !== undefined && names.includes(hop);
    }
    if (!named && closed(d)) {
      ctx.trace?.step(
        "pivotUnasked",
        [rItem(cur, "answer"), rNode(ctx, pivot, "pivot")],
        [rItem(fc, "withheld")],
        "the derivation owes nothing and the question names no further step — not offered",
      );
      return null;
    }
    pending = { kind: "pivot", cur, pivot, fc };
    // Offered with the identity species when the question names the step;
    // otherwise the law requires this step to carry question material the grounding left
    // unaccounted, which is the drift the extension tests pin — refused by the
    // law's own measure, not by a private window test.
    return {
      product: fc,
      contains: true,
      reaches: named,
      cost: STEP,
    };
  };

  const onTaken = (
    before: DerivationState,
    after: DerivationState,
    witnesses: ReadonlyArray<Witness>,
  ): void => {
    meterTransition(ctx, before, after, witnesses);
    speak(after.product);
    const p = pending;
    pending = null;
    if (p === null) return;
    t ??= ctx.trace?.enter("reason", [rItem(startedFrom, "grounded")]);
    if (p.kind === "absorb") {
      ctx.trace?.step(
        "absorbForward",
        [rItem(p.cur, "answer", p.curId ?? undefined)],
        [rItem(p.fwd, "answer", resolve(ctx, p.fwd) ?? undefined)],
        "the answer is itself a learnt fact — follow its continuation to the fixpoint",
      );
    } else {
      if (ctx.meter) ctx.meter.pivotSteps++;
      ctx.trace?.step(
        "pivotStep",
        [rItem(p.cur, "answer"), rNode(ctx, p.pivot, "pivot")],
        [rItem(p.fc, "answer", resolve(ctx, p.fc) ?? undefined)],
        "pivot on the shared span this answer contains, then step forward across that fact",
      );
    }
  };
  const onRefused = (at: DerivationState): void => {
    // THE LAW REFUSED — counted where it happened, before the bookkeeping
    // below decides whether there is a step to report.
    if (ctx.meter) ctx.meter.lawRejects += 1;
    const p = pending;
    pending = null;
    if (p === null || p.kind !== "pivot") return;
    // THE BRAKE, MADE VISIBLE — and it is now the LAW's refusal, reported
    // where it happened.  The reasoner declines a step that carries none of
    // the material the grounding left unaccounted.  A refusal that leaves no
    // trace is the kind of silent cut AGENTS §6 forbids: the rationale is
    // where a reader learns that an extension was declined for want of
    // question material, and where the next person sees why the chain stopped
    // here.  Measured with the check disabled, test/110 and test/116 fail.
    const left = spanBytes(at.remainder);
    ctx.trace?.step(
      "pivotRefused",
      [rItem(p.cur, "answer"), rItem(query, "query")],
      at.remainder.map(([a, b]) => rItem(query.subarray(a, b), "uncovered")),
      `the step carries none of the question material the grounding left ` +
        `unaccounted (${left} byte(s) in ${at.remainder.length} span(s)) — refused`,
    );
  };

  // THE WALK'S OWN ENDING, NAMED — the audit's point 1.  Every stop INSIDE the
  // offer now has a note, but a walk can also end without the offer ever being
  // asked, or after a step the law took and then found nothing to follow: those
  // ended as "no note at all", indistinguishable from a mechanism that never ran.
  // Two endings cover every remaining case, and together they make a silent stop
  // impossible — which is what the `Offer` contract needs, because `null` is read
  // as exhaustion and exhaustion must be a statement, not an absence.  A walk a
  // guard stopped reports nothing here: the guard already said why (or, for the
  // answered-directly guard, the answer IS the read-out), exactly as before the
  // walk became a layer.
  const onEnd = (d0: DerivationState, closed_: DerivationState): void => {
    if (stopped) return;
    t ??= ctx.trace?.enter("reason", [rItem(startedFrom, "grounded")]);
    if (closed_.remainder.length === 0) {
      ctx.trace?.step(
        "walkClosed",
        [rItem(closed_.product, "answer")],
        [],
        "the derivation is closed — nothing is left unaccounted for",
      );
    } else {
      ctx.trace?.step(
        "walkEndedWithoutOffer",
        [rItem(closed_.product, "answer")],
        closed_.remainder.map(([a, b]) =>
          rItem(query.subarray(a, b), "uncovered")
        ),
        `the walk ended with ${
          spanBytes(closed_.remainder)
        } byte(s) unaccounted and no further offer — no structural continuation`,
      );
    }

    // INSTRUMENTATION ONLY — the extension's two facts, untraced (meter.ts
    // contract 1: a counter never reaches a decision).  They are what a caller
    // needs to PRICE the extension instead of taking it unconditionally, and both
    // are now read off the state the law advanced rather than accumulated beside
    // it: the work it did is the cost it accumulated, and the material it carried
    // is the accounting the law's witnesses added.
    const steps = closed_.cost - d0.cost;
    if (ctx.meter) {
      ctx.meter.reasonSteps += steps;
      // The accounting the law's witnesses added, summed by the law's own function
      // over the tail of the state's list — and computed ONLY when a meter is
      // attached: this used to slice and MAP a fresh array on every response, for a
      // counter that usually does not exist.  One allocation, under the meter.
      ctx.meter.reasonAccountedBytes += spanBytes(
        closed_.accounted.slice(d0.accounted.length),
      );
    }
    t?.done(
      [rItem(
        closed_.product,
        "answer",
        resolve(ctx, closed_.product) ?? undefined,
      )],
      // A FIXPOINT: no further step was offered, or the law refused the one that
      // was.  There is no allowance to exhaust, so the note is true by
      // construction.
      "the multi-hop chain's fixpoint",
    );
  };

  return { name: "reason", offer, onTaken, onRefused, onEnd };
}

/** Whether `g` adds less than a window to what is `said`.  Below a window one
 *  holding the other is chance: `14` does not say `4`. */
function tells(said: Uint8Array, g: Uint8Array, W: number): boolean {
  if (Math.min(said.length, g.length) < W) return bytesEqual(said, g);
  return indexOf(said, g, 0) >= 0 ||
    (g.length - said.length < W && indexOf(g, said, 0) >= 0);
}

/** Whether the question itself says `g`, in its order, coming to its end past
 *  `from`: less than a window of `g` is left out at any one place, and nothing
 *  of the least a composition stands on comes between its parts.  `the performer
 *  of song God (John Lennon` says that `The performer of God is John Lennon.` */
function isSaid(
  ctx: MindContext,
  query: Uint8Array,
  g: Uint8Array,
  from: number,
): boolean {
  const W = ctx.space.maxGroup;
  const runs = orderedRuns(ctx, offsetCanon(ctx, query), offsetCanon(ctx, g));
  if (runs.length === 0 || runs[runs.length - 1].qe <= from) return false;
  let c = 0;
  return runs.every(({ qs, qe, cs }, i) => {
    const near = cs - c < W &&
      (i === 0 || qs - runs[i - 1].qe < twoQuanta(W));
    c = cs + (qe - qs);
    return near;
  }) && g.length - c < W;
}

/** An answer less the question's own `words` it carries through, in order. */
function without(
  answer: Uint8Array,
  words: ReadonlyArray<Uint8Array>,
): Uint8Array {
  const kept: Uint8Array[] = [];
  let from = 0;
  for (const w of words) {
    const at = indexOf(answer, w, from);
    if (at < 0) continue;
    kept.push(answer.subarray(from, at));
    from = at + w.length;
  }
  return concatBytes([...kept, answer.subarray(from)]);
}

/** Answer, beside `state`'s product, what it leaves unexplained of the question
 *  (multi-topic): {@link fusionLayer} run on its own. */
export function fuseAttention(
  ctx: MindContext,
  query: Uint8Array,
  state: DerivationState,
  pre: Precomputed,
): Promise<DerivationState> {
  return closeOver(state, query, ctx.space.maxGroup, [
    fusionLayer(ctx, query, pre),
  ]);
}

/** Fusion as a {@link ClosureLayer}: ONE transition, offered once — the answers
 *  of every stretch the product leaves unexplained, joined with it by whatever
 *  connector the corpus learnt, or nothing.  The law admits it (`reaches`: the
 *  fusion composed structure this derivation had not stood on). */
export function fusionLayer(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): ClosureLayer {
  let offered = false;
  const offer: Offer = async (state) => {
    if (offered) return null;
    offered = true;
    // THE STATE, NOT BARE BYTES: fusion is one more transition of the derivation
    // the walk returned, so it reads that state's product and hands back a state.
    // Its own structural gates stay here — this is the layer that can resolve
    // those witnesses, and the law never re-derives one.
    const primary = state.product;
    // When the answer is structurally drawn from the query itself
    // (extraction), it already spans all the query's pieces — fusion
    // would only add noise from unrelated stored contexts.  The gate is
    // STRICT containment (resolved node in the query's tree, or a contiguous
    // byte run): the old sparse-subsequence test was trivially satisfied by
    // short answers over long queries, silently starving multi-topic queries
    // of fusion.
    if (containsSpan(ctx, query, primary)) return null;

    // WHAT THE ANSWER LEAVES UNEXPLAINED IS A QUESTION OF ITS OWN.  Each stretch
    // the derivation did not price, of the least a composition stands on, is
    // grounded as the whole was, by whichever mechanism grounds it
    // (`groundStretch`), and what THAT leaves by the same rule, here too — one
    // list of stretches, so each topic is grounded once and joined once.  Every
    // further topic must explain what is still unexplained: none counts twice.
    // Nothing votes a topic in: a stretch that holds no stored experience
    // grounds nothing, which is the one law recall answers by (held.ts).
    //
    // The answer stands where the longest run it priced does.  What it priced
    // elsewhere for less than that least — ` the `, ` of ` — parts no stretch in
    // two, and answers for none of what it leaves around it.
    const W = ctx.space.maxGroup;
    const least = twoQuanta(W);
    const owedIn = ([from, to]: Span, accounted: readonly Span[]): Span[] => {
      const at = placeOf(accounted, []);
      const parts = accounted.filter(([s, e]) =>
        s === at?.[0] || e - s >= least
      );
      const left = unexplainedSpans(query.length, accounted);
      return clipped([[from, to]], unexplainedSpans(query.length, parts))
        .filter(([a, b]) =>
          b - a < to - from && spanBytes(clipped(left, [[a, b]])) >= least
        );
    };
    const explained = [...state.accounted];
    const owed = owedIn([0, query.length], state.accounted);
    if (owed.length === 0) return null;
    // The pieces are read in the order the question posed them.
    let pieces: Array<{ start: number; bytes: Uint8Array; premise?: Span }> = [
      { start: query.length, bytes: primary },
    ];
    // What a premise leaves is asked of what the premise says.
    const whole = ([a, b]: Span): Held =>
      state.premise === true
        ? new Held(ctx, query.subarray(a, b), primary)
        : pre.within ?? pre.held;
    const t = ctx.trace?.enter("fuseAttention", [
      rItem(primary, "primary"),
      ...owed.map(([a, b]) => rItem(query.subarray(a, b), "unexplained")),
    ]);
    for (const [a, b] of owed) {
      if (ctx.meter) ctx.meter.topicGroundings++;
      const thought = await ctx.groundStretch(query, [a, b], whole([a, b]));
      if (thought === null || thought.bytes.length === 0) continue;
      let g = thought.bytes;
      // What it stands on is priced already: it is no further topic.
      const own = thought.accounted.map(([s, e]): Span => [a + s, a + e]);
      const left = unexplainedSpans(query.length, explained);
      if (clipped(own, left).length === 0) continue;
      explained.push(...own);
      // What it leaves is the next stretch, unless the stretch itself says it.
      if (!containsSpan(ctx, query.subarray(a, b), g)) {
        const rest = owedIn([a, b], own);
        owed.push(...rest);
        // Its words are asked again there, so they are not voiced here.
        const words = thought.scaffolding
          .map(([s, e]): Span => [a + s, a + e])
          .filter((w) => clipped([w], rest).length > 0);
        g = without(g, words.map(([s, e]) => query.subarray(s, e)));
        if (g.length === 0) continue;
      }
      // Already answered: the question goes on to say it (an exchange's own
      // reply, or a fact it stands on) or what it leads to (the asker states an
      // answer, and `g` is what was asked), or a piece does, or the derivation
      // came through it.
      const asked = resolve(ctx, g);
      const answers = asked === null
        ? []
        : ctx.store.nextFirst(asked, hubBound(ctx));
      if (
        restates(query, g, 0, { from: a }) || isSaid(ctx, query, g, a) ||
        answers.some((n) =>
          isSaid(ctx, query, read(ctx, n, phraseCap(b - a, W) + 1), a)
        ) ||
        [...(state.through ?? []), ...pieces.map((p) => p.bytes)].some((said) =>
          tells(said, g, W)
        )
      ) {
        ctx.trace?.step(
          "alreadyAnswered",
          [rItem(query.subarray(a, b), "unexplained")],
          [rItem(g, "continuation")],
          "what this stretch leads to is already said — not fused",
        );
        continue;
      }
      pieces.push({
        start: placeOf(own, [])?.[0] ?? a,
        bytes: g,
        ...(thought.premise ? { premise: [a, b] } : {}),
      });
    }
    // A premise is voiced only beside what the rest of its stretch grounds.
    pieces = pieces.filter((p) =>
      p.premise === undefined ||
      pieces.some((o) =>
        o.premise === undefined && o.start >= p.premise![0] &&
        o.start < p.premise![1]
      )
    );
    if (pieces.length === 1) {
      t?.done(
        [rItem(primary, "answer")],
        "nothing the answer leaves unexplained grounds",
      );
      return null;
    }

    // What the question writes of the other forms it is about places none.
    const own = resolve(ctx, state.through?.[0] ?? primary);
    const points = (await pre.attention()).roots.map(({ anchor }) => anchor);
    const others = points
      .filter((anchor) =>
        own === null ||
        !ctx.store.nextFirst(anchor, hubBound(ctx)).includes(own)
      )
      .flatMap((anchor) => pre.held.spans(anchor, points));
    pieces[0].start = placeOf(state.accounted, others)?.[0] ?? query.length;
    pieces.sort((a, b) => a.start - b.start);
    let out = pieces[0].bytes;
    for (let i = 1; i < pieces.length; i++) {
      // An approximate-resonance miss (or a genuinely unlearnt junction) joins
      // the pieces bare — joinWithBridge surfaces it as a bridgeMiss step.  What
      // joins two answers is read between the two, however many stand before.
      const last = pieces[i - 1].bytes;
      const two = await joinWithBridge(ctx, last, pieces[i].bytes);
      out = concat2(out, two.subarray(last.length));
    }
    t?.done(
      [rItem(out, "answer", resolve(ctx, out) ?? undefined)],
      `fused the answers of ${pieces.length} stretches of the question into one`,
    );
    // THE FACT IS THE FUSED ANSWER, not the call: every early return above hands
    // back `primary` untouched.  Untraced on purpose (meter.ts contract 1).
    if (ctx.meter) ctx.meter.fuseRuns++;
    // A FUSION IS A TRANSITION, and the only one in the engine that can splice the
    // QUESTION'S OWN material into the product.  So it is OFFERED to the law rather
    // than built by hand: the law reads the window the fused product holds — the
    // same reading the carries admission uses, one definition — accounts for the
    // span it carried, and lets the question's remainder drain on EVIDENCE.  A
    // fusion that carries nothing consumes nothing, because the reading finds no
    // window.
    //
    // THE LAW'S REFUSAL IS FINAL.  The only state it refuses a fusion against is a
    // supplied fixed point (`reaches` is always declared here), and the engine
    // enters no layer for one — so there is no hand-built fallback: a fusion the
    // law refuses is not taken (measured: no response in the suite reaches the
    // refusal).
    const fusedT: Continuation = {
      product: out,
      contains: true,
      reaches: true,
      cost: STEP,
    };
    return fusedT;
  };
  return {
    name: "fuse",
    offer,
    onTaken: (before, after, witnesses) =>
      meterTransition(ctx, before, after, witnesses),
  };
}
