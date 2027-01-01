// reasoning.ts — multi-hop reasoning + multi-topic fusion.
//
//   walkLayer   — extend an answer forward across facts (multi-hop)
//   fusionLayer — answer what an answer leaves unexplained (multi-topic)
import { rItem, rNode } from "./trace.js";

import { bytesEqual, concat2, concatBytes, indexOf } from "../bytes.js";
import { Held } from "./held.js";
import type { MindContext } from "./types.js";
import { read, resolve } from "./primitives.js";
import { phraseCap, twoQuanta } from "../geometry.js";
import { guidedFirst, namedContinuations } from "./choice.js";
import { hubBound } from "./scale.js";
import { leadsTo } from "./traverse.js";
import { offsetCanon, orderedRuns, unspoken } from "./align.js";
import { type WindowIndex, windowIndex, witness } from "./evidence.js";
import { recognise } from "./recognition.js";
import { follow, project } from "./match.js";
import { framing } from "./windows.js";
import { joinWithBridge, pivotsOf } from "./resonance.js";
import {
  admissible,
  clipped,
  closed,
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

/** WHAT A GROUNDING SPOKE FOR, which the walk does not re-enter.
 *
 *  `consumed`: the anchors it declared.  Undeclared, the forms inside the answer
 *  that the ASKER already holds: an answer is the asker's material plus what the
 *  corpus added, the fact's own value, and only the former was spoken for —
 *  re-entering it walks back to the question.  The latter is what a chain
 *  continues THROUGH.  Witnessed
 *  exactly, as `chooseNext`'s exact tier reads the question; a form below one
 *  window cannot be witnessed, and is consumed.
 *
 *  `withheld`: what the declared anchors lead to and the answer does not hold.  A
 *  mechanism that cites two analogs refuses their own downstream facts, and a
 *  pivot into one, or into a fragment of it, would undo that refusal (test/29
 *  C2).  A further term INSIDE what it voiced leads elsewhere and stays a
 *  candidate (C3), as does a continuation the answer itself is.  Undeclared,
 *  nothing was withheld. */
export function spokenFor(
  ctx: MindContext,
  { product, used }: DerivationState,
): { consumed: ReadonlySet<number>; withheld: readonly Uint8Array[] } {
  if (used !== undefined) {
    const bound = hubBound(ctx);
    return {
      consumed: used,
      withheld: [...used].flatMap((id) =>
        ctx.store.nextFirst(id, bound).map((n) => read(ctx, n))
          .filter((v) => indexOf(product, v, 0) < 0)
      ),
    };
  }
  const W = ctx.space.maxGroup;
  const asked = ctx._edgeAsked;
  return {
    consumed: new Set(
      recognise(ctx, product).sites
        .filter((s) =>
          asked === null || s.end - s.start < W ||
          witness(
            offsetCanon(ctx, product.subarray(s.start, s.end)),
            [asked.index],
            W,
          ).complete
        )
        .map((s) => s.payload),
    ),
    withheld: [],
  };
}

/** A fact a product tells, and what stands before it there. */
interface Told {
  readonly bytes: Uint8Array;
  readonly joint: Uint8Array;
}
const NOTHING = new Uint8Array(0);

/** The multi-hop walk as a {@link ClosureLayer}: it OFFERS a forward absorb or a
 *  pivot — the longest unconsumed learnt context the answer contains, and its
 *  continuation — and the law admits.  The chain ends where it stops (no pivot, no
 *  forward step, no question material carried), never at a count: `spokenOf`,
 *  what the grounding spoke for, and every node passed are not revisited, and
 *  nothing `withheld` is entered ({@link spokenFor}).  Its preamble — the guard
 *  that says the question was already answered by its own position in the graph,
 *  and the pre-consumption of what the grounding spoke for — runs on the FIRST
 *  offer, against the state the engine hands it; a guard that fires makes that
 *  first offer `null`, so the walk ends where it begins and reports nothing
 *  more. */
export function walkLayer(
  ctx: MindContext,
  query: Uint8Array,
  spokenOf: ReadonlySet<number>,
  pre: Precomputed,
  withheld: readonly Uint8Array[] = [],
): ClosureLayer {
  /** The preamble ran (on the first offer), and whether the guard stopped it. */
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
  // read order).
  const bound = hubBound(ctx), W = ctx.space.maxGroup;
  const consumed = new Set<number>();
  const products: Uint8Array[] = [];
  /** The facts the product tells, several where a step was taken from several
   *  parts of an answer, and what the answer writes before each. */
  let facts: Told[] = [];
  /** What of the question the grounding explained.  A step's witness is all the
   *  part it carries a window of, so what steps told is read off the products. */
  let explained: readonly Span[] = [];
  /** What of the question no product has said yet: a later step is NAMED by
   *  nothing else. */
  let unsaid: {
    left: Span[];
    bytes: Uint8Array;
    index: WindowIndex;
    several: boolean;
  } | null = null;
  /** The forms proposed for it, where the grounding leaves some of it, and what of
   *  it is asked of the thing the answer is told of. */
  let proposed: readonly number[] = [];
  let share: readonly Span[] = [[0, query.length]];
  /** What answers the other things it asks: `the lus and mon of X` asks no `lus`
   *  of whoever its `mon` is. */
  let beside: Uint8Array[] = [];
  /** The facts it asks for together with the one that was grounded. */
  let along: Uint8Array[] = [];
  const speak = (product: Uint8Array) => {
    products.push(product);
    unsaid = null;
  };
  /** `prev` lets a caller hand in an already-read reverse-edge list. */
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
    explained = d0.accounted;
    facts = [{ bytes: answer, joint: NOTHING }];
    speak(answer);
    // Echo guard: a query that is ITSELF a learnt continuation (some context's
    // answer) is being asked back at the system — hopping forward from it would
    // chain through the very fact that produced it and echo the conversation
    // back.  The grounded answer alone is the honest read-out.  Deliberately a
    // broad structural gate; pinned by test/31-audit.
    const qId = pre.queryResolved;
    if (qId !== null && ctx.store.prevCount(qId, 1) > 0) {
      ctx.trace?.step(
        "echoGuard",
        [rItem(query, "query")],
        [],
        "the query is itself a learnt continuation — answering the grounded read-out without walking",
      );
      return false;
    }

    // Hop 0's resolve and reverse read, computed once for the loop.
    groundedId = resolve(ctx, answer);
    groundedPrev = groundedId === null
      ? null
      : ctx.store.prevFirst(groundedId, bound);
    const said = offsetCanon(ctx, answer);
    // One that owes nothing is asked on only where it tells several.
    if (
      (!closed(d0) || groundedId === null) &&
      unexplainedSpans(query.length, d0.accounted).length > 0
    ) {
      proposed = await pre.proposed();
      if (groundedId !== null) {
        const all = pre.held.factsAlong(groundedId, proposed);
        share = pre.held.shareOf(all, proposed);
        if (all.length > 1) {
          facts = all.map((id) => ({ bytes: read(ctx, id), joint: NOTHING }));
          along = all.filter((id) => id !== groundedId)
            .map((id) => read(ctx, id));
          along.forEach(speak);
        }
      } else {
        const at = pre.held.factsIn(answer, proposed);
        if (at.length > 1) {
          facts = at.map(([s, e], i) => ({
            bytes: answer.subarray(s, e),
            joint: i === 0 ? NOTHING : answer.subarray(at[i - 1][1], s),
          }));
        }
      }
    }
    beside = closed(d0) ? [] : (await askedBeside(ctx, pre, answer, d0))
      .map((id) => pre.held.followed(id))
      .filter((fact) => indexOf(said, fact, 0) < 0);
    // Pre-consume whatever the grounding stage already spoke for.
    for (const id of spokenOf) consumeNode(id);
    return true;
  };

  // ── THE WALK, AS THE LAW'S ───────────────────────────────────────────
  //
  // The walk OFFERS a continuation, a forward step from the answer's own learnt
  // edge or a pivot on a learnt context the answer holds, and `derivation.ts`'s
  // law admits or refuses it against the pipeline's own state: what the question
  // still owes, its accounting, its cost.
  //
  // No allowance: the chain ends when it stops.  Each step engages what is left
  // or moves to new structure, and `consumed` refuses to revisit a node, so the
  // material and the graph bound the walk, not a count.
  const qv = pre.content;
  // NO PRODUCER OWNS THE NEXT STEP.  A grounding that declared what it voiced
  // (cast/join) moves through a further term inside its answer only where the
  // question asks: `Who is the director of The Jerk?` does not walk on to `The
  // country of citizenship of Carl Reiner is American.`  What it withheld bounds
  // what may be pivoted through (pivotsOf); whether a step is taken is the naming
  // rule below, the same for every mechanism.
  let hop = 0;
  let t: ReturnType<Rationale["enter"]> | undefined;
  // WHAT THE OFFERED STEP WOULD BE.  The law decides, so the accepted step is
  // traced where the decision went (`onTaken`) and a refused one is reported as
  // the law's refusal (`onRefused`) — a step is never reported before it is
  // admitted.
  let pending:
    | { kind: "absorb"; cur: Uint8Array; curId: number | null; fwd: Uint8Array }
    | {
      kind: "pivot";
      cur: Uint8Array;
      pivots: number[];
      told: Told[];
    }
    | null = null;

  const readUnsaid = () => {
    if (unsaid !== null) return unsaid;
    const bytes = ctx._edgeAsked?.bytes ?? offsetCanon(ctx, query);
    const left = unspoken(ctx, bytes, [...products, ...beside], share);
    // A window is said where a product writes all of it.
    const index = windowIndex(
      bytes,
      W,
      left.map(([s, e]) => [
        Math.max(0, s + 1 - W),
        Math.min(bytes.length, e + W - 1),
      ]),
    );
    // One whose every part is asked of one thing is no derivation of that thing:
    // what they leave of it is frame, or joins them.
    const several = beside.length > 0 &&
      left.every(([s, e]) =>
        e - s < twoQuanta(W) || framing(ctx, bytes.subarray(s, e))
      );
    return unsaid = { left, bytes, index, several };
  };

  /** The continuations of `id` that it names. */
  const namesOf = (id: number): number[] | null =>
    ctx._edgeAsked === null ? null : namedContinuations(ctx, id, readUnsaid());

  /** The step out of `id`, and whether the question names it.  What it names
   *  alone is the step, whichever one the guide leans to. */
  const stepFrom = (id: number): { to: number | undefined; named: boolean } => {
    const names = namesOf(id);
    const to = names?.length === 1 ? names[0] : guidedFirst(ctx, id);
    return { to, named: to !== undefined && (names?.includes(to) ?? false) };
  };

  /** The derivation, owing nothing of what answers the other things asked, nor of
   *  what is asked of another. */
  const alone = (d: DerivationState): DerivationState => ({
    ...d,
    remainder: clipped(
      d.remainder,
      beside.length === 0 ? share : readUnsaid().left,
    ),
  });
  /** Whether the law admits a step the question does not name: which of several
   *  to offer is chosen by it, and never decided here. */
  const pays = (d: DerivationState, product: Uint8Array): boolean =>
    admissible(
      alone(d),
      { product, contains: true, cost: STEP },
      query,
      ctx.space.maxGroup,
    ) !== null;
  /** Whether a step from the forms `ids`, which tell `told`, leaves the premise it
   *  is taken from owing what the question asks. */
  const owes = (
    d: DerivationState,
    ids: readonly number[],
    told: readonly Uint8Array[],
  ): boolean =>
    d.premise === true &&
    pre.held.asksOn(
      ids,
      [...products, ...told],
      explained,
      proposed,
      groundedId === null ? [] : [groundedId],
    );
  /** Whether a continuation is a piece of the question handed back. */
  const echoes = (product: Uint8Array): boolean =>
    restates(query, product, 0, { equate: ctx.canon, proper: true });

  /** Whether the step out of `id` tells a part of the question nothing told yet. */
  const tells = (id: number, accounted: readonly Span[]): boolean => {
    const { to } = stepFrom(id);
    return to !== undefined && pre.held.tellsPast(
      read(ctx, to, phraseCap(query.length, ctx.space.maxGroup)),
      [...products, ...beside],
      accounted,
      share,
    );
  };

  /** THE PARTS OF AN ANSWER A STEP IS TAKEN FROM.  `Mira Osk and Tomas Vell`
   *  answers with two things, and what the question names next it asks of both,
   *  together: once told of one it is said, and names no more.  In each fact they
   *  are the thing the step is named from and the things side by side with it, less
   *  than two windows between neighbours; one it names no step from, or one that
   *  tells another relation than it asks, only stands between.  In a fact it names
   *  none from, they are the thing that the same is told of as is named in another,
   *  or, named in none, whose step tells what nothing told.  Each with what joins it
   *  to the one before, which joins what the two lead to. */
  const partsOf = (
    accounted: readonly Span[],
  ): Array<{ id: number; joint: Uint8Array }> => {
    const held = facts.map((fact) => {
      const things = pivotsOf(ctx, fact.bytes, consumed, withheld);
      return {
        ...fact,
        things,
        first: things.find(({ id }) => stepFrom(id).named),
      };
    });
    const firsts = held.flatMap(({ first }) =>
      first === undefined ? [] : stepFrom(first.id).to ?? []
    );
    const isNamed = (id: number): boolean => {
      const { to, named } = stepFrom(id);
      return named && to !== undefined && !pre.held.tellsAnother(to, firsts);
    };
    const asked = firsts.filter((to) => !pre.held.tellsAnother(to, firsts));
    const isAsked = ({ id }: { id: number }): boolean => {
      const { to } = stepFrom(id);
      return to !== undefined && asked.some((o) => pre.held.tellAlike(to, o));
    };
    return held.flatMap(({ bytes: fact, joint, things }) => {
      const named = things.find(({ id }) => isNamed(id));
      if (named === undefined) {
        const lead = things.find(
          asked.length > 0 ? isAsked : ({ id }) => tells(id, accounted),
        );
        return lead === undefined ? [] : [{ id: lead.id, joint }];
      }
      const parts = [named];
      let [from, to] = named.span;
      const beside = ({ span: [s, e] }: { span: [number, number] }) =>
        Math.max(s - to, from - e);
      for (;;) {
        const next = things.find((t) =>
          beside(t) >= 0 && beside(t) < twoQuanta(ctx.space.maxGroup)
        );
        if (next === undefined) break;
        parts.push(next);
        from = Math.min(from, next.span[0]);
        to = Math.max(to, next.span[1]);
      }
      parts.sort((a, b) => a.span[0] - b.span[0]);
      return parts
        .map(({ id, span }, i) => ({
          id,
          joint: i === 0 ? joint : fact.subarray(parts[i - 1].span[1], span[0]),
        }))
        .filter(({ id }) => isNamed(id))
        .map((part, i) => i === 0 ? { ...part, joint } : part);
    });
  };

  /** The things `cur` holds a step may be taken from; the first the question
   *  names a step of; and that one, or else the first whose step tells a part of
   *  it nothing told yet. */
  const pivotsFor = (cur: Uint8Array, accounted: readonly Span[]): {
    pivots: number[];
    asked?: number;
  } => {
    const pivots = pivotsOf(ctx, cur, consumed, withheld).map((t) => t.id);
    const named = pivots.find((id) => stepFrom(id).named);
    return {
      pivots,
      asked: named ?? pivots.find((id) => tells(id, accounted)),
    };
  };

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
    // The first step's `cur` IS the grounding's product, resolved and read by the
    // preamble.
    const curId = hop === 0 ? groundedId : resolve(ctx, cur);
    consumeNode(curId, hop === 0 ? groundedPrev ?? undefined : undefined);
    hop++;

    // Forward-absorb: the answer is itself a learnt form, and what it leads to
    // is a step like any other: named by the question, or paid for by what it
    // still owes.  What leads on and nothing leads to is a context, no answer
    // yet: what follows it is the first the question is told.  One made of what
    // several parts led to was told by them.
    //
    // A read that came back full may have been cut off, one that came back short
    // was not.
    const outs = curId !== null ? ctx.store.nextFirst(curId, bound) : [];
    const saturated = outs.length >= bound;
    // Every successor of the product was already spoken for: the same structure
    // reached again, told apart in the rationale from having none.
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
      const names = namesOf(curId);
      const untold = facts.length === 1 && ctx.store.prevCount(curId, 1) === 0;
      const next = names?.length === 1
        ? names[0]
        : names === null && (untold || outs.length === 1)
        ? guidedFirst(ctx, curId)
        : undefined;
      const fwd = next === undefined || consumed.has(next)
        ? null
        : read(ctx, next);
      const why = next === undefined
        ? "the question tells none of its continuations from the rest"
        : fwd === null
        ? "its continuation had already been spoken for"
        : echoes(fwd)
        ? "its continuation only restates the question"
        : names === null && !untold && !pays(d, fwd)
        ? "the question names no further step, and this one pays nothing owed"
        : null;
      if (fwd !== null && why === null) {
        consumeAll(curId);
        pending = { kind: "absorb", cur, curId, fwd };
        return {
          product: fwd,
          contains: true,
          share,
          reaches: names !== null || untold,
          owes: owes(d, curId === null ? [] : [curId], [fwd]),
          cost: STEP,
        };
      }
      ctx.trace?.step(
        "absorbCandidateRefused",
        [rItem(cur, "answer")],
        fwd === null ? [] : [rItem(fwd, "withheld")],
        `${why} — falling through to the pivot`,
      );
    }

    if (saturated) {
      // The length cannot tell a full read from a truncated one, so the note says
      // MAY.
      ctx.trace?.step(
        "readBoundSaturated",
        [rItem(cur, "answer")],
        [],
        "the read came back full — a continuation may have been cut off by the bound",
      );
    }

    // Pivot: a learnt context the answer holds, the one with a step the question
    // names first (choice.ts, `namedContinuations`): `Where was the place of
    // death of the director of film Beat Girl?` names `Edmond T. Gréville place
    // of death` once the first hop has restated `director` and `Beat Girl`, and
    // `Who is the father of Frederick II?` names nothing past `Peter III of
    // Aragon`, because `father` was restated by the hop that reached him.  A
    // named step MOVES to structure the question asked for, and so does one that
    // tells a part of the question nothing told yet (`Held.tellsPast`); any other
    // pays from what is owed, by the law's own measure.
    consumeAll(curId);
    for (;;) {
      const { pivots, asked } = ctx.meter
        ? ctx.meter.timeSync("pivots", () => pivotsFor(cur, d.accounted))
        : pivotsFor(cur, d.accounted);
      const pivot = asked ?? pivots[0];
      if (pivot === undefined) {
        // THE ENUMERATION, DECLARED: only the layer knows that it has nothing
        // left to offer.
        ctx.trace?.step(
          "enumerationExhausted",
          [rItem(cur, "answer")],
          [],
          "the layer has no further candidate — its enumeration is exhausted",
        );
        return null;
      }
      // Such a step could only carry, and nothing is owed: the law admits none
      // of them, and none is read to be refused.
      if (asked === undefined && closed(alone(d))) {
        ctx.trace?.step(
          "pivotUnasked",
          [rItem(cur, "answer"), rNode(ctx, pivot, "pivot")],
          [],
          "the derivation owes nothing and the question names no further step — not offered",
        );
        return null;
      }
      const parts = asked === undefined ? [] : partsOf(d.accounted);
      const steps = (parts.length > 0 ? parts : [{ id: pivot, joint: NOTHING }])
        .map((part) => ({ ...part, to: stepFrom(part.id).to }));
      const reached = steps.length === 1
        ? []
        : steps.flatMap(({ to }) =>
          to === undefined || consumed.has(to) ? [] : [to]
        );
      const taken: number[] = [], told: Told[] = [];
      let moves = 0;
      for (const { id, to, joint } of steps) {
        const hop = await follow(ctx, id, qv, to);
        const fc = hop?.bytes;
        consumeAll(id);
        const why = fc === undefined
          ? "the pivot's context carried no continuation"
          : bytesEqual(fc, cur)
          ? "the continuation reached was the product already in hand"
          : told.some((o) => bytesEqual(fc, o.bytes))
          ? "another part of the answer led to the same continuation"
          : echoes(fc)
          ? "this continuation only restates the question"
          : curId !== null && to !== undefined &&
              pre.held.asksOfItsThing(curId, to, readUnsaid().left)
          ? "the question asks this of what the answer in hand is told of"
          : null;
        // Refused with others left to offer, a step is no end of the walk.
        const unpaid = asked === undefined &&
          (pivots.length > 1 || beside.length > 0) && fc !== undefined &&
          !pays(d, fc);
        if (hop === null || fc === undefined || why !== null || unpaid) {
          ctx.trace?.step(
            "pivotCandidateRefused",
            [rItem(cur, "answer"), rNode(ctx, id, "pivot")],
            [],
            `${why ?? "it pays nothing the question still owes"} — refused`,
          );
          continue;
        }
        taken.push(id);
        told.push({ bytes: fc, joint });
        moves += hop.moves;
      }
      if (told.length === 0) continue;
      // Of several, none is the product, whose own steps are the absorb's: what
      // each leads to is the next pivot's.
      for (const to of reached) consumed.delete(to);
      pending = { kind: "pivot", cur, pivots: taken, told };
      return {
        product: concatBytes(
          told.flatMap(({ bytes, joint }, i) =>
            i === 0 ? [bytes] : [joint, bytes]
          ),
        ),
        contains: true,
        share,
        reaches: asked !== undefined,
        owes: owes(d, taken, told.map(({ bytes }) => bytes)),
        through: along,
        cost: moves,
      };
    }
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
    facts = p.kind === "absorb" ? [{ bytes: p.fwd, joint: NOTHING }] : p.told;
    if (p.kind === "absorb") {
      ctx.trace?.step(
        "absorbForward",
        [rItem(p.cur, "answer", p.curId ?? undefined)],
        [rItem(p.fwd, "answer", resolve(ctx, p.fwd) ?? undefined)],
        "the answer is itself a learnt fact — take the step past it the question asks",
      );
    } else {
      if (ctx.meter) ctx.meter.pivotSteps += p.pivots.length;
      ctx.trace?.step(
        "pivotStep",
        [
          rItem(p.cur, "answer"),
          ...p.pivots.map((id) => rNode(ctx, id, "pivot")),
        ],
        [rItem(
          after.product,
          "answer",
          resolve(ctx, after.product) ?? undefined,
        )],
        "pivot on what this answer contains, then step forward across the fact of each part the step is asked of",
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
    // A refusal is reported where it happened: the step carries none of the
    // material the grounding left unaccounted (test/110, test/116).
    const left = spanBytes(at.remainder);
    ctx.trace?.step(
      "pivotRefused",
      [rItem(p.cur, "answer"), rItem(query, "query")],
      at.remainder.map(([a, b]) => rItem(query.subarray(a, b), "uncovered")),
      `the step carries none of the question material the grounding left ` +
        `unaccounted (${left} byte(s) in ${at.remainder.length} span(s)) — refused`,
    );
  };

  // Every stop INSIDE the offer has its own note; a walk that ends with nothing
  // to follow is told here, so no stop is silent.  One the guard stopped already
  // said why.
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

    // INSTRUMENTATION ONLY, untraced (meter.ts contract 1: a counter never
    // reaches a decision): what the extension cost and what it accounted for,
    // read off the state the law advanced.
    const steps = closed_.cost - d0.cost;
    if (ctx.meter) {
      ctx.meter.reasonSteps += steps;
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
      // was.
      "the multi-hop chain's end",
    );
  };

  return { name: "reason", offer, onTaken, onRefused, onEnd };
}

/** What the question of `pre`, where the derivation `of` leaves some of it, asks
 *  besides of the thing its `answer` is told of ({@link Held.askedBeside}). */
export async function askedBeside(
  ctx: MindContext,
  pre: Precomputed,
  answer: Uint8Array,
  of: Pick<DerivationState, "accounted">,
): Promise<readonly number[]> {
  return unexplainedSpans(pre.held.length, of.accounted).length === 0
    ? []
    : pre.held.askedBeside(resolve(ctx, answer), await pre.proposed());
}

/** What of the question the steps of a walk from the fact `lead`, or from the
 *  several its answer was made of, say: within the share of the things they are
 *  told of, and so none of another's: `father`, in `the father of the maker of A?
 *  the father of B?`, is asked of B once. */
async function walked(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  lead: number | null,
  { through, product }: DerivationState,
): Promise<Span[]> {
  if (through === undefined) return [];
  const proposed = await pre.proposed(), [first] = through;
  const from = lead === null
    ? pre.held.factsIn(first, proposed)
      .flatMap(([s, e]) => resolve(ctx, first.subarray(s, e)) ?? [])
    : [lead];
  if (from.length === 0) return [];
  const share = pre.held.shareOf(from, proposed);
  const asked = ctx._edgeAsked?.bytes ?? offsetCanon(ctx, query);
  return clipped(
    share,
    unexplainedSpans(
      query.length,
      unspoken(ctx, asked, [...through, product], share),
    ),
  );
}

/** Whether `g` adds less than a window to what is `said`.  Below a window one
 *  holding the other is chance: `14` does not say `4`. */
function tells(said: Uint8Array, g: Uint8Array, W: number): boolean {
  if (Math.min(said.length, g.length) < W) return bytesEqual(said, g);
  return restates(said, g) ||
    (g.length - said.length < W && restates(g, said));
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
  if (restates(query, g, 0, { equate: ctx.canon, from })) return true;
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
    const primary = state.product;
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
    // elsewhere for less than that least, and any question writes (` the `,
    // ` of `), parts no stretch in two, and answers for none of what it leaves
    // around it.
    const W = ctx.space.maxGroup;
    const least = twoQuanta(W);
    const first = state.through?.[0] ?? primary, lead = resolve(ctx, first);
    const asks = await askedBeside(ctx, pre, first, state);
    const others = asks.flatMap((id) => pre.held.spans(id));
    /** What another form it asks writes in a stretch is asked there, and a window
     *  of that is enough. */
    const isOwed = (stretch: Span, left: readonly Span[]): boolean => {
      const open = clipped(left, [stretch]);
      return spanBytes(open) >= least || spanBytes(clipped(open, others)) >= W;
    };
    const owedIn = ([from, to]: Span, accounted: readonly Span[]): Span[] => {
      const at = placeOf(accounted, []);
      const parts = accounted.filter(([s, e]) =>
        s === at?.[0] || e - s >= least ||
        e - s >= W && !framing(ctx, query.subarray(s, e))
      );
      const left = unexplainedSpans(query.length, accounted);
      return clipped([[from, to]], unexplainedSpans(query.length, parts))
        .filter(([a, b]) => b - a < to - from && isOwed([a, b], left));
    };
    const accounted = [
      ...state.accounted,
      ...await walked(ctx, query, pre, lead, state),
    ];
    const explained = [...accounted], through: Uint8Array[] = [];
    // NOR IS WHAT THE MEMORY TELLS TOGETHER WITH IT.  A form that leads to the
    // answer and says a stretch beside that least of what the answer stands on
    // shows the two to be one question: `OLEO DO COMPRESSOR DE AR`, asked
    // `OLEO DO COMPRESSOR 290620202`, whose `COMPRESSOR` alone is a machine.
    const open = owedIn([0, query.length], accounted);
    if (open.length === 0) return null;
    const told = lead === null ? [] : (await pre.frames())
      .filter(({ id, matched }) =>
        clipped(matched, state.accounted).some(([s, e]) => e - s >= least) &&
        leadsTo(ctx, id, lead)
      )
      .flatMap(({ matched }) =>
        clipped(matched, unexplainedSpans(query.length, others))
          .filter(([s, e]) => e - s >= W)
      );
    const untold = unexplainedSpans(query.length, [
      ...accounted,
      ...told,
    ]);
    const owed = open.filter((o) => isOwed(o, untold));
    if (owed.length === 0) return null;
    // The pieces are read in the order the question posed them.
    let pieces: Array<{ start: number; bytes: Uint8Array; premise?: Span }> = [
      { start: query.length, bytes: primary },
    ];
    // What a premise leaves is asked of what the premise says.
    const all = pre.within ?? pre.held;
    all.proposed = await pre.proposed();
    const whole = ([a, b]: Span): Held =>
      state.premise === true
        ? new Held(ctx, query.subarray(a, b), primary, all)
        : all;
    const t = ctx.trace?.enter("fuseAttention", [
      rItem(primary, "primary"),
      ...owed.map(([a, b]) => rItem(query.subarray(a, b), "unexplained")),
    ]);
    // Another form the question asks is what it asks in the stretch it writes:
    // no stretch knows more of that than the question it is cut from.
    const asked = pre.held.byExplained(asks);
    const askedIn = async (stretch: Span, left: readonly Span[]) => {
      for (const id of asked) {
        const own = clipped(pre.held.spans(id), [stretch]);
        if (spanBytes(clipped(own, left)) < W) continue;
        asked.splice(asked.indexOf(id), 1);
        const held = await pre.licence(id);
        const to = held && await project(ctx, id, pre.content);
        if (to) return { bytes: to.bytes, own };
      }
      return null;
    };
    for (const [a, b] of owed) {
      if (ctx.meter) ctx.meter.topicGroundings++;
      const left = unexplainedSpans(query.length, explained);
      const form = await askedIn([a, b], left);
      const thought = form === null
        ? await ctx.groundStretch(query, [a, b], whole([a, b]))
        : null;
      let g = form?.bytes ?? thought?.bytes;
      if (g === undefined || g.length === 0) continue;
      // What it stands on is priced already, but for less than half a window,
      // which is chance: it is no further topic.
      const own = form?.own ??
        thought!.accounted.map(([s, e]): Span => [a + s, a + e]);
      if (2 * spanBytes(clipped(own, left)) < W) continue;
      explained.push(...own);
      // What it leaves is the next stretch, unless the stretch itself says it.
      if (!restates(query.subarray(a, b), g)) {
        const rest = owedIn([a, b], own);
        owed.push(...rest);
        // Its words are asked again there, so they are not voiced here.
        const words = (thought?.scaffolding ?? [])
          .map(([s, e]): Span => [a + s, a + e])
          .filter((w) => clipped([w], rest).length > 0);
        g = without(g, words.map(([s, e]) => query.subarray(s, e)));
        if (g.length === 0) continue;
      }
      // Already answered: the question goes on to say it (an exchange's own
      // reply, or a fact it stands on), tells it before, or says what it leads to
      // (the asker states an answer, and `g` is what was asked), or a piece does,
      // or the derivation came through it.
      const said = resolve(ctx, g);
      const answers = said === null
        ? []
        : ctx.store.nextFirst(said, hubBound(ctx));
      if (
        isSaid(ctx, query, g, a) ||
        (said !== null && pre.held.isTold(said)) ||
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
      through.push(...thought?.through ?? []);
      pieces.push({
        start: placeOf(own, [])?.[0] ?? a,
        bytes: g,
        ...(thought?.premise ? { premise: [a, b] } : {}),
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
    // What one says in full, another does not say again.
    pieces = pieces.filter(({ bytes }) =>
      !pieces.some((o) => restates(o.bytes, bytes, W, { proper: true }))
    );
    if (pieces.length === 1 && pieces[0].bytes === primary) {
      t?.done(
        [rItem(primary, "answer")],
        "nothing the answer leaves unexplained grounds",
      );
      return null;
    }

    // What the question writes of the other forms it asks places none.
    const proposed = await pre.proposed();
    const elsewhere = proposed
      .filter((id) =>
        ctx.store.hasNext(id) && pre.held.asks(id, proposed) &&
        (lead === null || !leadsTo(ctx, id, lead))
      )
      .flatMap((id) => pre.held.spans(id));
    for (const piece of pieces) {
      if (piece.bytes !== primary) continue;
      piece.start = placeOf(state.accounted, elsewhere)?.[0] ?? query.length;
    }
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
    // A FUSION IS A TRANSITION, offered to the law like any other: the question's
    // remainder drains by the window the fused product holds, and one that carries
    // nothing consumes nothing.
    const fusedT: Continuation = {
      product: out,
      contains: true,
      reaches: true,
      through,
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
