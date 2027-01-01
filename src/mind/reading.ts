// reading.ts — the question read whole: the lightest derivation over what the things
// it names were told.
//
// Several chains of facts (chains.ts) read a question together where they stand
// apart, or share what both are asked (`the director of A and B`).  The reading is
// the set that leaves least unexplained by the fewest steps, in the ladder every
// derivation is priced by (graph-search.ts).  Each byte is explained once, so a name
// inside a longer one, a relation nearer another thing and a fact asked twice are
// told of nobody, and nothing has to refuse them.

import { concatBytes, indexOf } from "../bytes.js";
import { offsetCanon } from "./align.js";
import { type Chain, Chains, isTold, reach, spansOf } from "./chains.js";
import {
  clipped,
  meets,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import { MICRO, PASS, STEP } from "./graph-search.js";
import { chainReach, twoQuanta } from "../geometry.js";
import type { MechanismResult } from "./pipeline-mechanism.js";
import { read, resolve } from "./primitives.js";
import { joinWithBridge } from "./resonance.js";
import { Tellings } from "./tellings.js";
import { rItem, rNode } from "./trace.js";
import { leadsTo } from "./traverse.js";
import type { MindContext } from "./types.js";
import { scaffoldSpans } from "./windows.js";

export interface Reading {
  readonly chains: readonly Chain[];
  readonly explained: readonly Span[];
  /** What its steps cost on the ladder, beside what it leaves unexplained: what it
   *  supposes is paid here too. */
  readonly moves: number;
  /** What it tells that the question does not; null where that is nothing. */
  readonly answer: Uint8Array | null;
}

/** The question read whole, its things those recognition reads in it and those the
 *  forms `proposed` for it tell of. */
export async function readWhole(
  ctx: MindContext,
  query: Uint8Array,
  proposed: readonly number[] = [],
): Promise<Reading> {
  const asked = offsetCanon(ctx, query), tellings = new Tellings(ctx, asked);
  const all = new Chains(ctx, query, asked, tellings, proposed).all();
  const says = unexplainedSpans(query.length, scaffoldSpans(ctx, query));
  const set = new Together(
    asked.length,
    ctx.space.maxGroup,
    all,
    tellings,
    says,
  )
    .lightest();
  const answer = await voiced(
    ctx,
    set.chains.filter((c) => isTold(c) && !isKnown(c, tellings)),
  );
  const reading = { ...set, answer };
  trace(ctx, query, all, reading);
  return reading;
}

/** WHAT A CANDIDATE IS AS THE QUESTION IS READ.  Where the question asks of its thing
 *  what others were told and it never was, what tells `another` fact answers nothing:
 *  one the thing was told, which is another relation of it, or that relation of another
 *  thing, which says half of what is asked.  But where more stands beside the thing,
 *  past what joins two, that may ask for what the fact leads to (`the place of death of
 *  X's wife`), and the fact is where the question starts from.  What a chain goes
 *  through is told as far as it goes; and what explains nothing says nothing of its own
 *  either. */
export function asReading(
  ctx: MindContext,
  query: Uint8Array,
  { chains, explained }: Reading,
  { bytes, used, accounted }: MechanismResult,
): "answer" | "premise" | "another" {
  const W = ctx.space.maxGroup, fact = resolve(ctx, bytes);
  // The fact it is, or those it is made of.
  const facts = fact === null ? [...used ?? []] : [fact];
  const left = unexplainedSpans(query.length, accounted);
  const isOfThing = (c: Chain): boolean =>
    facts.some((id) => leadsTo(ctx, c.steps.at(-1)!.of, id));
  const isAnother = (c: Chain): boolean =>
    !isTold(c) &&
    !c.steps.some((s) => s.fact !== undefined && facts.includes(s.fact)) &&
    (isOfThing(c) ||
      clipped(left, spansOf(c)).some((part) => spanBytes([part]) >= W));
  const asked = chains.filter((c) =>
    accounted.length === 0 || clipped(accounted, spansOf(c)).length > 0
  );
  if (asked.length === 0 || !asked.every(isAnother)) return "answer";
  const unread = unexplainedSpans(query.length, explained)
    .filter((part) => spanBytes([part]) >= twoQuanta(W));
  const isPremise = asked.every((c) =>
    isOfThing(c) &&
    unread.some(([s, e]) => e === c.thing[0] || s === c.thing[1])
  );
  ctx.trace?.step(
    "toldOther",
    [
      rItem(bytes, "answer"),
      ...asked.flatMap(spansOf).map(([s, e]) =>
        rItem(query.subarray(s, e), "asked", undefined, [s, e])
      ),
    ],
    [],
    (isPremise ? "a premise" : "refused") +
      " — the question asks of this thing what others were told and it never " +
      "was, and this tells another",
  );
  return isPremise ? "premise" : "another";
}

/** Whether the question states all a chain tells. */
const isKnown = (chain: Chain, { known }: Pick<Tellings, "known">): boolean =>
  isTold(chain) && chain.steps.every(({ fact }) => known.has(fact!));

/** A set of chains, and what it costs: what it leaves unexplained, and its moves. */
interface Weighed {
  readonly set: readonly number[];
  readonly cost: number;
  readonly moves: number;
  /** How many facts it tells: of two as light, the one that tells more is read.  It
   *  orders, and is no part of the price. */
  readonly told: number;
}

/** The lighter of two sets first. */
const byWeight = (a: Weighed, b: Weighed): number =>
  a.cost - b.cost || b.told - a.told;

/** THE LIGHTEST SET OF CHAINS that read a question of `n` bytes together. */
class Together {
  /** Which place each step asks its relation at: one for all that meet there. */
  private readonly places: readonly number[][];
  private readonly agreed = new Map<number, boolean>();

  constructor(
    private readonly n: number,
    private readonly W: number,
    private readonly chains: readonly Chain[],
    private readonly tellings: Pick<Tellings, "stated" | "known" | "frames">,
    /** What of the question is no scaffolding. */
    private readonly says: readonly Span[],
  ) {
    const places: Array<{ relation: string; at: Span }> = [];
    this.places = chains.map(({ steps }) =>
      steps.map(({ relation, at }) => {
        const known = places.findIndex((p) =>
          p.relation === relation && meets(p.at, at)
        );
        return known >= 0 ? known : places.push({ relation, at }) - 1;
      })
    );
  }

  lightest(): Omit<Reading, "answer"> {
    let best = this.weigh([]), open = [best];
    while (open.length > 0) {
      const next = new Map<string, Weighed>();
      for (const from of open) {
        const { set } = from;
        for (let i = 0; i < this.chains.length; i++) {
          if (set.includes(i) || !set.every((j) => this.agree(i, j))) continue;
          const more = [...set, i].sort((a, b) => a - b), key = more.join();
          if (next.has(key)) continue;
          const weighed = this.weigh(more);
          if (byWeight(weighed, from) < 0) next.set(key, weighed);
        }
      }
      open = [...next.values()].sort(byWeight).slice(0, chainReach(this.W));
      if (open.length > 0 && byWeight(open[0], best) < 0) best = open[0];
    }
    const chains = best.set.map((i) => this.chains[i]).sort((a, b) =>
      a.thing[0] - b.thing[0] || a.steps.at(-1)!.at[0] - b.steps.at(-1)!.at[0]
    );
    const explained = this.explained(best.set);
    return { chains, explained, moves: best.moves };
  }

  private explained(set: readonly number[]): Span[] {
    return unionSpans([
      ...this.tellings.stated,
      ...this.tellings.frames,
      ...set.flatMap((i) => [
        ...spansOf(this.chains[i]),
        ...this.chains[i].met,
      ]),
    ]);
  }

  /** What a set costs: a PASS each byte none explains, a STEP each thing named, asked
   *  of or reached, and each relation asked, but of a fact the question states; and what a form leaves
   *  unsaid, where of the chains one relation is asked of together the nearest says
   *  it, and each other pays what it lies further.  That a thing was never told what
   *  is asked stands on no edge: each such step pays a window more, the least that
   *  names anything. */
  private weigh(set: readonly number[]): Weighed {
    const { chains, n, W } = this, { known } = this.tellings;
    const named = new Set<string>(), taken = new Set<number>();
    const silent = new Map<number, number[]>(), told = new Set<number>();
    let supposed = 0;
    for (const i of set) {
      const { thing, steps, met } = chains[i];
      for (const at of [thing, ...met]) named.add(`${at}`);
      steps.forEach((step, k) => {
        const at = this.places[i][k], others = silent.get(at);
        if (step.fact === undefined || !known.has(step.fact)) taken.add(at);
        if (others === undefined) silent.set(at, [step.silent]);
        else others.push(step.silent);
      });
      if (isTold(chains[i])) steps.forEach(({ fact }) => told.add(fact!));
      else supposed++;
    }
    let unsaid = 0;
    for (const each of silent.values()) {
      const least = Math.min(...each);
      unsaid += each.reduce((sum, s) => sum + s - least, least);
    }
    const left = spanBytes(unexplainedSpans(n, this.explained(set)));
    const moves = STEP * (named.size + taken.size) + MICRO * unsaid +
      PASS * W * supposed;
    return { set, cost: PASS * left + moves, moves, told: told.size };
  }

  /** Whether two chains read one question: apart, or sharing what both are asked and
   *  nothing else, and each saying what the other does not. */
  private agree(i: number, j: number): boolean {
    const key = Math.min(i, j) * this.chains.length + Math.max(i, j);
    let is = this.agreed.get(key);
    if (is === undefined) this.agreed.set(key, is = this.readTogether(i, j));
    return is;
  }

  private readTogether(i: number, j: number): boolean {
    const a = this.chains[i], b = this.chains[j];
    const isOne = a.thing[0] === b.thing[0] && a.thing[1] === b.thing[1];
    if (isOne) {
      if (
        !isKnown(a, this.tellings) && !isKnown(b, this.tellings) &&
        !this.areParts(i, j)
      ) return false;
    } else if (meets(a.thing, b.thing)) return false;
    if (
      b.steps.some(({ at }) => meets(at, a.thing)) ||
      a.steps.some(({ at }) => meets(at, b.thing))
    ) return false;
    let shares = isOne;
    const isList = this.areListed(a, b);
    for (const [x, { at }] of a.steps.entries()) {
      for (const [y, { at: other }] of b.steps.entries()) {
        if (this.places[i][x] === this.places[j][y]) {
          // Asked once, it is asked for itself or as a step to what is.
          if ((x === a.steps.length - 1) !== (y === b.steps.length - 1)) {
            return false;
          }
          if (!isOne && !isList) return false;
          shares = true;
        } else if (meets(at, other)) return false;
      }
    }
    const [s, e] = reach(a), [from, to] = reach(b);
    return shares || e <= from || to <= s;
  }

  /** Whether two things are asked one thing together: between them the question says
   *  nothing but of other things, past what joins two. */
  private areListed(a: Chain, b: Chain): boolean {
    const [one, two] = [a.thing, b.thing].sort(([s], [o]) => s - o);
    return unexplainedSpans(two[0], [
      [0, one[1]],
      ...spansOf(a),
      ...spansOf(b),
      ...this.chains.map(({ thing }) => thing),
    ]).every((part) =>
      spanBytes([part]) < twoQuanta(this.W) ||
      clipped([part], this.says).every((s) => spanBytes([s]) < this.W)
    );
  }

  /** Whether two chains of one thing ask it different things, or the same of each of
   *  several things one fact reached.  Of two facts that tell one thing the same
   *  relation, one is told. */
  private areParts(i: number, j: number): boolean {
    const a = this.chains[i].steps, b = this.chains[j].steps;
    const k = a.findIndex(({ fact }, n) => fact !== b[n]?.fact);
    if (
      k >= 0 && a[k].fact !== undefined && b[k]?.fact !== undefined &&
      a[k].of === b[k].of && a[k].relation === b[k].relation
    ) return false;
    const says = (p: Chain["steps"], q: Chain["steps"]): boolean =>
      p.some(({ relation }) => !q.some((o) => o.relation === relation));
    return says(a, b) && says(b, a) ||
      k > 0 && this.places[i].join() === this.places[j].join();
  }
}

/** What the chains end in, each once, in the order of the question: joined as the
 *  fact that reached several things joins them, or as the corpus joins two answers;
 *  null of none. */
async function voiced(
  ctx: MindContext,
  chains: readonly Chain[],
): Promise<Uint8Array | null> {
  const told = new Map<number, Chain>();
  for (const c of chains) {
    const fact = c.steps.at(-1)!.fact!;
    if (!told.has(fact)) told.set(fact, c);
  }
  let out: Uint8Array | null = null, last: [Uint8Array, Chain] | null = null;
  for (const [fact, chain] of told) {
    const bytes = read(ctx, fact);
    if (last === null) out = bytes;
    else {
      const joint = jointOf(ctx, last[1], chain) ??
        (await joinWithBridge(ctx, last[0], bytes))
          .subarray(last[0].length, -bytes.length);
      out = concatBytes([out!, joint, bytes]);
    }
    last = [bytes, chain];
  }
  return out;
}

/** What stands between the two things one fact reached, where two chains part. */
function jointOf(ctx: MindContext, a: Chain, b: Chain): Uint8Array | null {
  const k = a.steps.findIndex(({ of }, i) => of !== b.steps[i]?.of);
  if (k < 1 || b.steps[k] === undefined) return null;
  const from = read(ctx, a.steps[k - 1].fact!);
  const one = read(ctx, a.steps[k].of), two = read(ctx, b.steps[k].of);
  const at = indexOf(from, one, 0), to = indexOf(from, two, at + one.length);
  return at < 0 || to < 0 ? null : from.subarray(at + one.length, to);
}

function trace(
  ctx: MindContext,
  query: Uint8Array,
  chains: readonly Chain[],
  { chains: chosen, explained, moves, answer }: Reading,
): void {
  if (!ctx.trace) return;
  for (const { steps } of chosen) {
    steps.forEach(({ of, fact, key }, i) => {
      if (fact === undefined) return;
      const told = rNode(ctx, fact, "answer");
      if (i > 0) {
        ctx.trace!.step(
          "pivotStep",
          [rNode(ctx, steps[i - 1].fact!, "answer"), rNode(ctx, of, "pivot")],
          [told],
          "the chain goes on from what this fact reached",
        );
      }
      ctx.trace!.step(
        "askedContinuation",
        [rNode(ctx, of, "node"), rNode(ctx, key!, "asked")],
        [rNode(ctx, fact, "named")],
        "the question writes what asks for this fact of this thing",
      );
    });
  }
  ctx.trace.step(
    "readWhole",
    chains.flatMap((c) => [
      rItem(
        query.subarray(...c.thing),
        chosen.includes(c) ? "chosen" : "thing",
        undefined,
        [c.thing[0], c.thing[1]],
      ),
      ...c.steps.map(({ at, silent, fact }) =>
        rItem(
          query.subarray(...at),
          `${fact === undefined ? "untold" : "asks"}, ${silent} unsaid`,
          fact,
        )
      ),
    ]),
    answer === null ? [] : [rItem(answer, "told")],
    `the lightest of ${chains.length} chains together — ${
      query.length - spanBytes(explained)
    } bytes left, ${moves.toFixed(3)} moves`,
  );
}
