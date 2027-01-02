// cast.ts — Counterfactual Transfer / CAST.
//
// A question that names two learnt structures, each apart from the other, may ask
// for what neither says alone.  Where the second stands against the first says
// which transfer it is:
//
//   • in the place the first opens with: SUBSTITUTION — the first tells of it;
//   • past all the first writes, in the place of its answer: REDIRECTION — its
//     own fact is followed instead;
//   • anywhere: COMPARISON — each is voiced by what establishes it.
//
// That the two are named apart is one reading of the question (`Held.apart`), and
// whether what is voiced answers it is the market's to judge (licence.ts).

import type { MindContext } from "../types.js";
import type { Held } from "../held.js";
import type { Content } from "../../kernel.js";
import { read, resolve } from "../primitives.js";
import { argmaxBy } from "../choice.js";
import { offsetCanon } from "../align.js";
import {
  alignRuns,
  analogyStrength,
  follow,
  project,
  reverseContext,
  sharedFrameStrengthOf,
} from "../match.js";
import { joinWithBridge } from "../resonance.js";
import { CONCEPT, STEP } from "../graph-search.js";
import { concatBytes, indexOf } from "../../bytes.js";
import { twoQuanta } from "../../geometry.js";
import {
  placeOf,
  restates,
  type Span,
  unexplainedSpans,
} from "../derivation.js";
import { saysIn } from "../evidence.js";
import { rItem, rNode } from "../trace.js";
import {
  type MechanismResult,
  type PipelineMechanism,
  type Precomputed,
} from "../pipeline-mechanism.js";

/** A structure the question weaves. */
interface Point {
  anchor: number;
  /** The spans of the question it aligns to. */
  spans: Array<[number, number]>;
}

/** Two of them that are no chain, and where the question names each apart from
 *  the other. */
interface Pair {
  first: Point;
  second: Point;
  firstNamed: Span[];
  secondNamed: Span[];
}

/** What establishes a node, for one who sets it beside another: the context that
 *  names it (`...painted by Leonardo da Vinci.`), else what it says itself, where
 *  that is told: not what the question hands over already, nor what is only asked,
 *  its fact the news.  A predecessor that does not hold its bytes only came
 *  before it somewhere, and says nothing of it. */
export function seatOf(
  ctx: MindContext,
  held: Held,
  id: number,
  guide: Content,
  echoes: (said: Uint8Array) => boolean,
): Uint8Array | null {
  const own = read(ctx, id);
  const back = reverseContext(ctx, id, guide);
  if (back !== null && indexOf(back, own, 0) >= 0 && !echoes(back)) return back;
  return echoes(own) || held.leads(id) ? null : own;
}

/** `form` with `put` in the seat, and wherever else it writes what the seat
 *  held.  Less than a window recurs by chance. */
function reseated(
  form: Uint8Array,
  [s, e]: Span,
  put: Uint8Array,
  window: number,
): Uint8Array {
  const held = form.subarray(s, e), parts = [form.subarray(0, s), put];
  let from = e;
  for (;;) {
    const at = e - s < window ? -1 : indexOf(form, held, from);
    if (at < 0) return concatBytes([...parts, form.subarray(from)]);
    parts.push(form.subarray(from, at), put);
    from = at + held.length;
  }
}

/** Every transfer the question asks for, each its own candidate: the grounding
 *  decider weighs them. */
export async function counterfactualTransfer(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<MechanismResult[]> {
  const t = ctx.trace?.enter("counterfactual", [rItem(query, "query")]);
  const fail = (note: string): MechanismResult[] => {
    t?.done([], note);
    return [];
  };
  const { held, content } = pre;
  const { roots } = await pre.attention(), proposed = await pre.proposed();
  const points: Point[] = (await pre.weave()).points.map((p) => ({
    anchor: p.anchor,
    spans: p.runs.map((r): [number, number] => [r.qs, r.qe]),
  }));
  if (!points.some((p) => roots.some((r) => r.anchor === p.anchor))) {
    return fail(
      `none of the ${points.length} aligned structure(s) is one the climb ` +
        `committed to`,
    );
  }
  ctx.trace?.step(
    "alignStructures",
    [rItem(query, "query")],
    points.map((p) => rNode(ctx, p.anchor, "structure")),
    "the independent learnt structures the question weaves, by graded alignment",
  );
  const says = saysIn(offsetCanon(ctx, query));
  const pairs = points.flatMap((first) =>
    points.flatMap((second): Pair[] => {
      if (
        first === second || held.chained(first.anchor, second.anchor)
      ) return [];
      const secondNamed = held.apart(second.anchor, first.anchor);
      return secondNamed.length === 0 ? [] : [{
        first,
        second,
        firstNamed: held.apart(first.anchor, second.anchor),
        secondNamed,
      }];
    })
  );
  /** Those that name both. */
  const both = pairs.filter(({ firstNamed }) => firstNamed.length > 0);
  const results: MechanismResult[] = [];
  const record = (
    pair: Pair,
    bytes: Uint8Array,
    moves: number,
    declared: Pick<MechanismResult, "reads" | "names">,
    note: string,
  ): void => {
    ctx.trace?.step(
      "castSchema",
      [rItem(query, "query")],
      [rItem(bytes, "answer")],
      note,
    );
    results.push({
      bytes,
      moves,
      used: new Set([pair.first.anchor, pair.second.anchor]),
      // What the transfer read, and nothing the weave aligned beside it.
      accounted: [...pair.first.spans, ...pair.second.spans],
      ...declared,
    });
  };
  /** Where the question asks both, nothing is displaced. */
  const areAsked = ({ first, second }: Pair): boolean => {
    const ids = [first.anchor, second.anchor];
    return ids.every((id) => held.asks(id, ids));
  };
  const naming = (p: Point) => ({ form: p.anchor, by: p.spans });
  const echoes = (said: Uint8Array): boolean =>
    restates(query, said, 0, { equate: ctx.canon, proper: true });

  // ── SUBSTITUTION ──────────────────────────────────────────────────
  // Of the structures that open with another's place, the one the question says
  // most of, and the thing it says most of there.
  const seated = argmaxBy(
    both.flatMap((pair) => {
      const [first, second] = [pair.first.anchor, pair.second.anchor];
      const at = held.alike(first, second) || areAsked(pair)
        ? null
        : held.opening(first, second, proposed);
      if (at === null) return [];
      const form = read(ctx, pair.first.anchor);
      const said = reseated(form, at.seat, at.put, ctx.space.maxGroup);
      return [{ pair, said, put: at.put, gone: form.subarray(...at.seat) }];
    }),
    ({ pair }) => says([...pair.firstNamed, ...pair.secondNamed]),
  )?.item;
  const next = seated === undefined
    ? null
    : await follow(ctx, seated.pair.first.anchor, content);
  // What the form asks is answered of what was there, and of nothing else.
  const itsOwn = next !== null && indexOf(next.bytes, seated!.gone, 0) >= 0 &&
    held.leads(seated!.pair.first.anchor);
  if (seated !== undefined && !itsOwn) {
    const { pair, said, put, gone } = seated;
    // What follows is told of the seat, unless it names what was there.
    const goesOn = next !== null && indexOf(said, next.bytes, 0) < 0 &&
      indexOf(next.bytes, gone, 0) < 0 && !echoes(next.bytes);
    const answer = goesOn ? await joinWithBridge(ctx, said, next.bytes) : said;
    ctx.trace?.step(
      "projectCounterfactual",
      [
        rItem(put, "filler", pair.second.anchor),
        rNode(ctx, pair.first.anchor, "displaced-structure"),
      ],
      [rItem(answer, "projection")],
      "the displaced structure tells of what the question puts in its opening",
    );
    // It tells what the form goes on to past what the question writes, or what
    // follows where the question only supposes it: writing no more than the
    // form, the question is its own, of another thing.
    const [form, asked] = [said, query].map((b) => offsetCanon(ctx, b));
    const runs = alignRuns(ctx, form, asked);
    const past = form.length - Math.max(0, ...runs.map((r) => r.qe));
    const supposed = unexplainedSpans(
      asked.length,
      runs.map((r): Span => [r.cs, r.cs + r.qe - r.qs]),
    ).some(([s, e]) => e - s >= ctx.space.maxGroup);
    if (
      past >= ctx.space.maxGroup || goesOn && supposed
    ) {
      record(
        pair,
        answer,
        // The form taken, and what is put in its seat.
        STEP + STEP + (goesOn ? next.moves : 0),
        { names: [naming(pair.second), naming(pair.first)] },
        "counterfactual substitution — one structure's thing opens the other",
      );
    }
  }

  // The structure the question says most of is the one transferred from.
  const dominant = argmaxBy(points, (p) => says(p.spans))!.item;

  // ── REDIRECTION ────────────────────────────────────────────────────
  // The substitute is named from its opening, past where the dominant is written,
  // which only leaves the place its answer had.  One of which the question writes
  // the opening alone is another question, unless its fact tells of what is
  // written; one it writes in full, and goes on past, asks for its own answer;
  // and two asked so, or told the same way, are both asked of.
  const redirected = held.goesPast(dominant.anchor) ? undefined : argmaxBy(
    pairs.filter((pair) => {
      const { first, second, secondNamed } = pair;
      if (
        first !== dominant ||
        !held.names(second.anchor, proposed, secondNamed) ||
        held.full(second.anchor) && held.asks(second.anchor, proposed) ||
        (held.writesAll(second.anchor)
          ? areAsked(pair)
          : !held.toldOf(second.anchor, secondNamed))
      ) return false;
      const form = offsetCanon(ctx, read(ctx, second.anchor));
      const asked = offsetCanon(ctx, query);
      return secondNamed.some((name) =>
        indexOf(form, asked.subarray(...name), 0) === 0 &&
        dominant.spans.every(([s]) => s < name[0])
      ) && !held.alike(dominant.anchor, second.anchor);
    }),
    ({ second }) => says(second.spans),
  )?.item;
  if (redirected !== undefined) {
    const { second } = redirected;
    const own = await project(ctx, second.anchor, content);
    if (own !== null) {
      ctx.trace?.step(
        "projectCounterfactual",
        [
          rNode(ctx, dominant.anchor, "displaced-structure"),
          rNode(ctx, second.anchor, "substitute"),
        ],
        [rItem(own.bytes, "projection")],
        "the substitute's own fact replaces the displaced structure's answer",
      );
      const ids = [dominant.anchor, second.anchor];
      for (const id of ctx.trace ? ids : []) {
        const by = held.against(id, ids);
        if (by === null) continue;
        ctx.trace?.step(
          "notAsked",
          [rNode(ctx, id, "structure")],
          [rNode(ctx, by, "rival")],
          "of the two, the question does not ask this one",
        );
      }
      record(
        redirected,
        own.bytes,
        // The substitute taken, and the edges followed from it.
        STEP + own.moves,
        { names: [naming(second)] },
        "counterfactual redirection — the named substitute's fact is followed",
      );
    }
  }

  // ── COMPARISON ─────────────────────────────────────────────────────
  // The analog is one the question names: company, or a frame the two are
  // established by, only ranks those it does.
  const seat = (p: Point) => seatOf(ctx, held, p.anchor, content, echoes);
  if (!both.some(({ first }) => first === dominant)) {
    ctx.trace?.step(
      "validateAnalogy",
      [rNode(ctx, dominant.anchor, "analog")],
      [],
      "the question names one structure, not two — there is nothing to compare",
    );
  }
  const a = seat(dominant);
  const analogs = [];
  for (const pair of a === null ? [] : both) {
    if (pair.first !== dominant) continue;
    const b = seat(pair.second);
    if (b === null || indexOf(a!, b, 0) >= 0 || indexOf(b, a!, 0) >= 0) {
      continue;
    }
    const { score, halo } = await analogyStrength(
      ctx,
      dominant.anchor,
      pair.second.anchor,
    );
    const strength = halo ? score : sharedFrameStrengthOf(ctx, a!, b);
    ctx.trace?.step(
      "tryAnalog",
      [
        rNode(ctx, dominant.anchor, "dominant"),
        rNode(ctx, pair.second.anchor, "candidate", strength),
      ],
      [],
      `analogy strength ${strength.toFixed(4)}${halo ? " (halo tier)" : ""}`,
    );
    analogs.push({ pair, b, strength, named: says(pair.secondNamed) });
  }
  const most = argmaxBy(analogs, ({ strength }) => strength)?.item.strength;
  const analog = argmaxBy(
    analogs.filter(({ strength }) => strength === most),
    ({ named }) => named,
  )?.item;
  ctx.trace?.step(
    "tryAnalog",
    [],
    analog === undefined
      ? []
      : [rNode(ctx, analog.pair.second.anchor, "named", analog.strength)],
    analog === undefined
      ? "no analog candidate passed — the question names none"
      : `best analog with strength ${analog.strength.toFixed(4)}`,
  );
  if (analog !== undefined) {
    const { pair, b } = analog;
    // Voiced in the order the question names them.
    const swap = placeOf(pair.second.spans, dominant.spans)![0] <
      placeOf(dominant.spans, pair.second.spans)![0];
    record(
      pair,
      await (swap ? joinWithBridge(ctx, b, a!) : joinWithBridge(ctx, a!, b)),
      // The analogy, and a seat for each.
      CONCEPT + STEP + STEP,
      // Read off what is voiced, whichever name of it the question writes.
      {
        reads: [
          resolve(ctx, a!) ?? dominant.anchor,
          resolve(ctx, b) ?? pair.second.anchor,
        ],
      },
      "analogical comparison — each voiced by what establishes it",
    );
  }
  t?.done(
    results.map((r) => rItem(r.bytes, "answer")),
    `${results.length} transfer(s) — the grounding decider weighs them`,
  );
  return results;
}

export const castMechanism: PipelineMechanism = {
  name: "cast",
  provenance: "cast",
  async floor(ctx, query, pre, worthRunning) {
    if (
      query.length < twoQuanta(ctx.space.maxGroup) ||
      ctx.store.edgeSourceCount() === 0
    ) return null;
    // No transfer is under two acts: a structure taken, and what is put in a
    // seat of it or followed from it.  The climb and the weave only say whether
    // one is possible, never at what bound: where the bound cannot win, neither
    // is touched for it.
    if (!worthRunning(2 * STEP)) return 2 * STEP;
    if ((await pre.attention()).ranked.length < 2) return null;
    return (await pre.weave()).points.length < 2 ? null : 2 * STEP;
  },
  run: counterfactualTransfer,
};
