// held.ts — WHAT THE QUESTION SAYS OF A STORED EXPERIENCE.
//
// Votes and vectors say where to look; whether the question asks a stored form is
// read here, on the bytes, under the response's equivalence.  An experience is a
// form and what followed it.  There is ONE MEASURE (`balance`): of a part of a
// form, what the question says of it, what it leaves out, and what it puts in the
// place of that.  Every byte weighs by how few experiences hold what stands on it,
// `ln(N/c)` over the whole memory, so a frame is what weighs little, and nothing
// has to say which bytes are frame.
//
// And ONE LAW: the question asks a form when it says more of it than against it.
// Against it is what is left out and what stands there instead, so an exchange
// counts on both sides and an omission on one.  It is asked of all the form, and,
// beside each other reading of the question, of what that one does not say.

import { bytesEqual, indexOf, placesIn } from "../bytes.js";
import {
  AGREEMENT,
  cohortFrame,
  dominates,
  phraseCap,
  twoQuanta,
} from "../geometry.js";
import { contentOf } from "../kernel.js";
import { SCALES } from "../position.js";
import {
  offsetCanon,
  orderedRuns,
  sharedStretches,
  unspoken,
} from "./align.js";
import { learntAt, windowAt } from "./canonical.js";
import { guidedFirst, namedContinuations } from "./choice.js";
import {
  clipped,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import {
  indexedSpans,
  saysIn,
  survives,
  type WindowIndex,
  windowIndex,
  witness,
} from "./evidence.js";
import { read } from "./primitives.js";
import { AskedRelations } from "./relation.js";
import { corpusN, hubBound } from "./scale.js";
import { rItem, rNode } from "./trace.js";
import { contextsOf } from "./traverse.js";
import { framing, heldElsewhere } from "./windows.js";
import type { MindContext } from "./types.js";

/** A form and what followed it, laid on the question. */
interface Experience {
  id: number;
  fact?: number;
  /** As stored, and under the response's equivalence. */
  raw: Uint8Array;
  form: Uint8Array;
  followed: Uint8Array;
  index: WindowIndex;
  /** What each byte of the form weighs, and what the question puts in the place
   *  of each it leaves out. */
  weight: Weights;
  put: Float64Array;
  /** What of the form the question writes, in whatever order, and where. */
  said: Span[];
  written: Span[];
  /** The runs of that which stand in one order, and all of them. */
  line: Run[];
  runs: Run[];
}

/** A run the question and a form share, where it stands in each. */
interface Run {
  asked: Span;
  form: Span;
}

/** What was found of a form among those proposed with it. */
type Found<T> = Map<readonly number[], Map<number, T>>;

/** A part of a form, and where the question writes another thing in its place. */
interface Exchange {
  part: Span;
  put: Span[];
}

/** The least gram the fold reads: less is chance even in its place. */
const LEAST = SCALES[0];

/** What each byte of a form says: the mean rarity of the windows it stands in,
 *  the question counted as one experience more, so that what every form holds
 *  still weighs something in a memory of one.  Past the hub bound a window is as
 *  common as any read can tell (bounded-reads.md).  Told of a byte when it is
 *  asked: how rare a window is takes a climb, and most of a form is never weighed. */
class Weights {
  private readonly rarity: Float64Array;
  /** What a byte weighs at least, in what is past the hub bound, and at most. */
  readonly least: number;
  readonly most: number;

  constructor(
    private readonly ctx: MindContext,
    private readonly bytes: Uint8Array,
  ) {
    const windows = bytes.length - ctx.space.maxGroup + 1;
    this.rarity = new Float64Array(Math.max(0, windows)).fill(NaN);
    this.most = Math.log(corpusN(ctx) + 1);
    this.least = this.most - Math.log(hubBound(ctx));
  }

  at(i: number): number {
    const { ctx, rarity } = this, n = rarity.length;
    if (n === 0) return this.most;
    const first = Math.max(0, i - ctx.space.maxGroup + 1);
    const last = Math.min(i, n - 1);
    let sum = 0;
    for (let o = first; o <= last; o++) {
      if (Number.isNaN(rarity[o])) rarity[o] = this.rarityAt(o);
      sum += rarity[o];
    }
    return sum / (last - first + 1);
  }

  /** How many bytes of `spans` stand in nothing but what is past the hub bound. */
  common(spans: readonly Span[]): number {
    let n = 0;
    for (const [s, e] of spans) {
      for (let i = s; i < e; i++) {
        if (this.at(i) <= this.least * (1 + ROUNDING)) n++;
      }
    }
    return n;
  }

  private rarityAt(o: number): number {
    const { ctx } = this, id = windowAt(ctx, this.bytes, o);
    const reached = id === null ? 0 : contextsOf(ctx, id);
    return Math.log(
      (corpusN(ctx) + 1) /
        (reached === Infinity ? hubBound(ctx) : Math.max(1, reached)),
    );
  }
}

/** What the question says of a part of a form, leaves out of it, and puts there,
 *  each weighed when it is asked: which of two is more, their lengths mostly
 *  tell. */
class Balance {
  private _said?: number;
  private _silent?: number;
  private _put?: number;

  constructor(
    private readonly weight: Weights,
    private readonly spoken: readonly Span[],
    private readonly unspoken: readonly Span[],
    private readonly instead: Float64Array,
  ) {}

  get said(): number {
    return this._said ??= sum(this.weight, this.spoken);
  }
  get silent(): number {
    return this._silent ??= sum(this.weight, this.unspoken);
  }
  get put(): number {
    return this._put ??= sum(this.instead, this.unspoken);
  }

  /** Whether anything is said of it, and left out. */
  get speaks(): boolean {
    return this.weighs(this.spoken) ?? this.said > 0;
  }
  get omits(): boolean {
    return this.weighs(this.unspoken) ?? this.silent > 0;
  }
  /** Whether what is left out weighs no more than `amount`. */
  leaves(amount: number): boolean {
    const { least, most } = this.weight, silent = spanBytes(this.unspoken);
    if (silent * most * (1 + ROUNDING) <= amount) return true;
    return silent * least * (1 - ROUNDING) <= amount && this.silent <= amount;
  }
  private weighs(spans: readonly Span[]): boolean | undefined {
    return this.weight.least > ROUNDING ? spanBytes(spans) > 0 : undefined;
  }

  /** What it says past what it leaves out and `against`: that, or what is surely
   *  of its sign. */
  past(against = 0): number {
    const { least, most } = this.weight;
    const said = spanBytes(this.spoken), silent = spanBytes(this.unspoken);
    const sure = ROUNDING * (said + silent) * most;
    const low = said * least - silent * most - against;
    if (low > sure) return low;
    const high = said * most - silent * least - against;
    return high < -sure ? high : this.said - this.silent - against;
  }

  /** Whether it says some of what is its own: not mostly what the memory holds in
   *  common, or else no less past that than it leaves out.  However many bytes
   *  ` country` is, it tells `Obot country` from nothing. */
  get isOwn(): boolean {
    const { weight, spoken, unspoken } = this;
    const said = spanBytes(spoken), silent = spanBytes(unspoken);
    return silent === 0 || !dominates(weight.common(spoken), said) ||
      this.said - said * weight.least >=
        this.silent - silent * weight.least -
          ROUNDING * (said + silent) * weight.most;
  }
}

/** What adding up a weight may lose of it. */
const ROUNDING = 1e-9;

/** One question's reading of the experiences proposed to it. */
export class Held {
  /** What was proposed for the question this one is a stretch of. */
  proposed: readonly number[] = [];
  private readonly W: number;
  private readonly asked: Uint8Array;
  private readonly weight: Weights;
  private readonly seen = new Map<number, Experience | null>();
  private readonly owns: Found<Span[]> = new Map();
  private readonly contenders: Found<number | null> = new Map();
  private readonly verdicts: Found<number | null> = new Map();
  private readonly telling = new Map<readonly number[], Span[]>();

  /** `question` is asked past what `answered` says already, and is a stretch of
   *  the one `within` reads. */
  constructor(
    private readonly ctx: MindContext,
    private readonly question: Uint8Array,
    readonly answered: Uint8Array | null = null,
    readonly within?: Held,
  ) {
    this.W = ctx.space.maxGroup;
    this.asked = offsetCanon(ctx, question);
    this.weight = new Weights(ctx, question);
  }

  /** How long the question is. */
  get length(): number {
    return this.asked.length;
  }

  // ── THE MEASURE ──────────────────────────────────────────────────────────

  /** The experience of `id`; null past the phrase scale (bounded-reads.md), and
   *  for a piece of others, which no deposit learnt. */
  private at(id: number): Experience | null {
    const known = this.seen.get(id);
    if (known !== undefined) return known;
    const { ctx, ctx: { store }, W, asked } = this;
    const cap = phraseCap(phraseCap(asked.length, W), W);
    if (ctx.meter) ctx.meter.formsHeld++;
    const raw = read(ctx, id, cap + 1);
    let x: Experience | null = null;
    if (
      raw.length > 0 && raw.length <= cap && store.learntWhole(id)
    ) {
      const form = offsetCanon(ctx, raw), fact = guidedFirst(ctx, id);
      const index = windowIndex(form, W);
      const [any, line] = this.runs(
        this.asked,
        form,
        (run) => sum(this.weight, [run]),
      );
      // Of the places a run is written in, the one its order gives comes first.
      const runs = [...line, ...any];
      const [said, written] = this.laid(form, runs);
      x = {
        id,
        fact,
        raw,
        form,
        index,
        followed: fact === undefined
          ? raw.subarray(0, 0)
          : offsetCanon(ctx, read(ctx, fact, cap)),
        weight: new Weights(ctx, raw),
        said,
        written,
        line,
        runs,
        put: this.putIn(form, runs, said, [
          ...written,
          ...this.joints(written),
        ]),
      };
    }
    this.seen.set(id, x);
    return x;
  }

  /** The runs two streams share that are no chance: in any order those of two
   *  windows, or all of the lesser, and those of one order, the second list. */
  private runs(
    asked: Uint8Array,
    form: Uint8Array,
    says?: (run: Span) => number,
  ): [Run[], Run[]] {
    const { ctx, W } = this;
    const run = (r: { qs: number; qe: number; cs: number }): Run => ({
      asked: [r.qs, r.qe],
      form: [r.cs, r.cs + r.qe - r.qs],
    });
    const least = Math.min(twoQuanta(W), asked.length, form.length);
    const line = orderedRuns(ctx, asked, form, says).map(run);
    const stretches = sharedStretches(ctx, asked, form).map(run);
    const long = (r: Run) => spanBytes([r.form]) >= least;
    const any = stretches.filter(long);
    // The same of what these leave: a part of the form all of which stands
    // elsewhere, in what the question says besides.
    const found = [...line, ...any];
    const parts = unexplainedSpans(
      form.length,
      unionSpans(found.map((r) => r.form)),
    );
    const free = unexplainedSpans(
      asked.length,
      unionSpans(found.map((r) => r.asked)),
    );
    for (const r of stretches) {
      const by = r.asked[0] - r.form[0];
      if (
        !long(r) && parts.some(([s, e]) =>
          r.form[0] <= s && e <= r.form[1] &&
          free.some(([a, b]) => a <= s + by && e + by <= b)
        )
      ) any.push(r);
    }
    return [any, line];
  }

  /** What a form and the question say of each other: their runs, and where one
   *  gives the place, what stands there in both, down to the least gram of the
   *  fold: a slip takes with it every window it falls in, and none of the bytes
   *  beside it. */
  private laid(form: Uint8Array, runs: readonly Run[]): [Span[], Span[]] {
    const { asked } = this;
    const said = unionSpans(runs.map((r) => r.form));
    const written = runs.map((r) => r.asked), more: Span[] = [];
    for (const gap of unexplainedSpans(form.length, said)) {
      for (const by of placesOf(runs, gap)) {
        for (let i = gap[0]; i < gap[1]; i++) {
          // Where both end, their end is part of the gram.
          const e = Math.min(gap[1], i + LEAST);
          if (
            e - i < LEAST && !(e === form.length && e + by === asked.length)
          ) {
            break;
          }
          const gram = asked.subarray(Math.max(0, i + by), Math.max(0, e + by));
          if (bytesEqual(gram, form.subarray(i, e))) {
            more.push([i, e]);
            written.push([i + by, e + by]);
          }
        }
      }
    }
    return [unionSpans([...said, ...more]), unionSpans(written)];
  }

  /** What joins a stretch to the rest of the question it is cut from: up to what
   *  it writes of a form, less than two windows are chance, and of neither. */
  private joints(written: readonly Span[]): Span[] {
    const { question, within, W } = this, n = question.length;
    if (within === undefined || spanBytes(written) < twoQuanta(W)) return [];
    const whole = within.question, joints: Span[] = [];
    if (!bytesEqual(whole.subarray(0, n), question)) {
      joints.push([0, written[0][0]]);
    }
    if (!bytesEqual(whole.subarray(-n), question)) {
      joints.push([written.at(-1)![1], n]);
    }
    return joints.filter(([s, e]) => e > s && e - s < twoQuanta(W));
  }

  /** What the question writes in the place of each part of a form it leaves out:
   *  what stands at that place, that the form does not say, no longer than the
   *  part. */
  private putIn(
    form: Uint8Array,
    runs: readonly Run[],
    said: readonly Span[],
    written: readonly Span[],
  ): Float64Array {
    const { asked, weight } = this, put = new Float64Array(form.length);
    // The fold counts place from both ends (test/63): what stands at one in both
    // is put in the place of nothing, and nothing in its place.
    const free = unexplainedSpans(asked.length, [
      ...written,
      ...endsShared(asked, form),
    ]);
    const parts = unexplainedSpans(form.length, [
      ...said,
      ...endsShared(form, asked),
    ]);
    for (
      const gap of unexplainedSpans(
        form.length,
        unionSpans(runs.map((r) => r.form)),
      )
    ) {
      const left = clipped([gap], parts), length = spanBytes(left);
      const most = Math.max(
        0,
        ...placesOf(runs, gap).map((by) => {
          const there = clipped([[
            Math.max(0, gap[0] + by),
            Math.min(asked.length, gap[1] + by),
          ]], free);
          // Its own bytes in another order, less than a window of them, are its
          // damage and nothing else.
          return length < this.W && sameBytes(form, left, asked, there)
            ? 0
            : sum(weight, there);
        }),
      );
      for (const [s, e] of left) put.fill(most / length, s, e);
    }
    return put;
  }

  /** THE ONE MEASURE, over `parts` of a form, of what is `said` of it. */
  private balance(
    x: Experience,
    parts: readonly Span[],
    { said, put }: Pick<Experience, "said" | "put"> = x,
  ): Balance {
    return new Balance(
      x.weight,
      clipped(parts, said),
      clipped(parts, unexplainedSpans(x.form.length, said)),
      put,
    );
  }

  /** Whether one of the two, a form and the question, is the other with something
   *  round it: the question says more of the form than against it, or is a piece
   *  of it. */
  private touches(x: Experience, proposed: readonly number[]): boolean {
    const own = this.ownOf(x, proposed);
    return this.tells(x, own, (b) => b.past() > 0) &&
        this.balance(x, clipped(own, this.told(x))).isOwn ||
      this.isPieceOf(x) &&
        (this.within === undefined || x.fact === undefined);
  }

  /** Whether the question says enough of `parts` of a form, as `by` reads it, or
   *  of what the form is told of there: how it is asked of may be anyone's. */
  private tells(
    x: Experience,
    parts: readonly Span[],
    by: (of: Balance) => boolean,
  ): boolean {
    const told = clipped(parts, this.told(x));
    return by(this.balance(x, parts)) ||
      told.length > 0 && by(this.balance(x, told));
  }

  /** What is asked for of a form past the frame of those `proposed` with it
   *  (`cohortFrame`, commonality.md): what most of them say tells none. */
  private ownOf(x: Experience, proposed: readonly number[]): Span[] {
    return this.once(
      this.owns,
      x.id,
      proposed,
      () => this.findOwn(x, proposed),
    );
  }

  private findOwn(x: Experience, proposed: readonly number[]): Span[] {
    const depth = new Uint32Array(x.form.length);
    let aligned = 0;
    for (const id of new Set([x.id, ...proposed])) {
      const y = this.at(id);
      // Another way to its fact is no other experience, and what leads nowhere
      // is no other way to ask.
      const same = y === null ||
          y !== x && (y.fact === (x.fact ?? x.id) ||
              x.fact !== undefined && y.fact === undefined)
        ? []
        : indexedSpans(x.form, y.index, this.W);
      if (same.length > 0) aligned++;
      for (const [s, e] of same) for (let i = s; i < e; i++) depth[i]++;
    }
    const mine: Span[] = [];
    for (const [i, d] of depth.entries()) {
      if (!cohortFrame(d, aligned)) mine.push([i, i + 1]);
    }
    return mine.length === 0 ? all(x) : unionSpans(mine);
  }

  /** Whether a form writes all of the question but damage. */
  private isPieceOf(x: Experience): boolean {
    return this.isWhole(
      this.asked,
      unionSpans([...x.written, ...this.joints(x.written)]),
    );
  }

  /** Whether all that the question writes of `x` is a piece of `y`, which it
   *  writes whole, in order and with nothing between, as often as it does: `Feel` is
   *  not asked in `I'm Sorry You Feel That Way`, nor `Grande?` in `Rio Grande?`, and
   *  `red` is, in `red then circle`, whatever `red circle` leads to. */
  private isPartOf(x: Experience, y: Experience): boolean {
    if (
      x.form.length >= y.form.length || !this.saysMost(y, x) ||
      !this.isWhole(y.form, unionSpans(y.line.map((r) => r.form)))
    ) return false;
    const at = unionSpans(y.line.map((r) => r.asked), this.W - 1);
    const past = clipped(
      x.written,
      unexplainedSpans(this.length, [...at, ...placesIn(this.asked, y.form)]),
    );
    return at.length === 1 && spanBytes(past) < this.W;
  }

  /** Whether `y` says all of `x`, or, every byte of it written, a window and all
   *  but less than one: of one that is damaged too, that little may be what tells
   *  the two apart (`order 1042`, `order 1077`). */
  private saysMost(y: Experience, x: Experience): boolean {
    if (indexOf(y.form, x.form, 0) >= 0) return true;
    if (!this.full(y.id)) return false;
    const { W } = this, past = spanBytes(this.beside(x, y));
    return past < W && x.form.length - past >= W;
  }

  /** Whether all the question writes of `x`, but for frame, is what it asks of the
   *  thing of `y`: `The director`, of a film called so, or `director`, in `the
   *  director of Fair Exchange`. */
  private isAskedFor(y: Experience, x: Experience): boolean {
    return y.fact !== undefined && this.relations.isAskedOf(y.fact) &&
      this.relations.standsOf(y.fact).some(({ thing, whole }) => {
        const around = unexplainedSpans(this.length, [whole]);
        return clipped(x.written, [thing]).length === 0 &&
          clipped(x.written, [whole]).length > 0 &&
          clipped(x.written, around).every(([s, e]) =>
            e - s < this.W || framing(this.ctx, this.question.subarray(s, e))
          );
      });
  }

  /** What longer one the form is a piece of, where the question writes it: another
   *  reading, or, itself told, how others are asked; or what asks of its own thing
   *  what this one is asked for; null of none. */
  private around(
    x: Experience,
    rivals: readonly Experience[],
    proposed: readonly number[],
  ): number | null {
    return rivals.find((y) => this.isPartOf(x, y) || this.isAskedFor(y, x))
      ?.id ??
      (this.isOfOthers(x, proposed) ? x.id : null);
  }

  /** Whether all the question writes of a form is a piece of a longer one. */
  isPiece(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    return x !== null &&
      this.around(x, this.rivals(x, proposed), proposed) !== null;
  }

  /** Whether a form the question writes in one, or else the thing it is of, stands,
   *  wherever it does, inside what the question shares with how others are asked:
   *  two at least that lead elsewhere write it there with a window or more round
   *  it, parting from the question at neither of its ends, and not as what a fact
   *  reached, and nothing told of the form writes more.  `The Place`, a film, is not
   *  asked in `the place of birth of`, nor is `What performer`, of a song, in `What is
   *  the performer of`, and it is in `the director of The Place`; `Ann` is in `Who is
   *  Ann?`, where the others go on with `Anna`, and who directed it in `… is Ann.` */
  private isOfOthers(x: Experience, proposed: readonly number[]): boolean {
    const { asked, W } = this, factOf = (y: Experience) => y.fact ?? y.id;
    const whole = placesIn(asked, x.form);
    const sites = whole.length > 0
      ? whole
      : this.relations.placesOf(x.id).thing;
    if (sites.length === 0) return false;
    const told = sharedStretches(this.ctx, asked, x.followed)
      .map((r): Span => [r.qs, r.qe]);
    const others: Experience[] = [];
    for (const id of new Set(proposed)) {
      const y = this.at(id);
      if (y === null || y === x) continue;
      if (factOf(y) === x.fact || this.isOfOneThing(x.fact, factOf(y))) {
        told.push(...y.runs.map((r) => r.asked));
      } else others.push(y);
    }
    return sites.every(([s, e]) => {
      const least = told.reduce(
        (n, [a, b]) => a <= s && e <= b ? Math.max(n, b - a) : n,
        e - s + W,
      );
      const round = others.filter(({ id, form, runs }) =>
        runs.some(({ asked: [a, b], form: [c, d] }) =>
          b - a >= least && a <= s && e <= b && (a < s || a * c === 0) &&
          (e < b || b === asked.length || d === form.length) &&
          !this.relations.isReached(id, form, [c + s - a, c + e - a])
        )
      );
      return new Set(round.map(factOf)).size >= AGREEMENT;
    });
  }

  /** What `x` says and none of `others` does, of what is asked for. */
  private beside(x: Experience, ...others: readonly Experience[]): Span[] {
    return unexplainedSpans(
      x.form.length,
      others.flatMap((y) => indexedSpans(x.form, y.index, this.W)),
    );
  }

  /** Whether two facts are told of one thing. */
  private isOfOneThing(a: number | undefined, b: number | undefined): boolean {
    if (a === undefined || b === undefined || a === b) return false;
    const bound = hubBound(this.ctx), { store } = this.ctx;
    const things = store.prevFirst(a, bound);
    return store.prevFirst(b, bound).some((t) => things.includes(t));
  }

  /** Whether a form writes all of its own answer (`Steel is · hard`). */
  private answersItself(x: Experience): boolean {
    return x.followed.length > 0 && indexOf(x.form, x.followed, 0) >= 0;
  }

  /** What a form is told of: what its fact says again; or, where the form says all
   *  of its fact, the rest of it (`Steel is · hard`). */
  private told(x: Experience): Span[] {
    const runs = this.runs(x.followed, x.form).flat();
    const again = unionSpans(runs.map((r) => r.form));
    const news = unexplainedSpans(x.followed.length, runs.map((r) => r.asked));
    return again.length > 0 && news.length === 0
      ? unexplainedSpans(x.form.length, again)
      : again;
  }

  /** What the question says of a form, what it says of it at `by` too. */
  private saidAt(x: Experience, by: readonly Span[] = []): Span[] {
    const { asked, W } = this;
    return unionSpans([
      ...x.said,
      ...by.flatMap((at) =>
        indexedSpans(x.form, windowIndex(asked.subarray(...at), W), W)
      ),
    ]);
  }

  /** Whether the question says something of what a form is told of. */
  toldOf(id: number, by?: readonly Span[]): boolean {
    const x = this.at(id);
    return x !== null && clipped(this.told(x), this.saidAt(x, by)).length > 0;
  }

  /** What a form is about: what it is told of past the frame of its cohort; all
   *  that is its own, where its fact says none of it. */
  private about(x: Experience, proposed: readonly number[]): Span[] {
    const own = this.ownOf(x, proposed), told = clipped(own, this.told(x));
    return told.length > 0 ? told : own;
  }

  /** What of `a` stands in `b` too. */
  private shared(a: Uint8Array, b: Uint8Array): Span[] {
    return unionSpans(this.runs(a, b).flat().map((r) => r.asked));
  }

  // ── THE LAW ──────────────────────────────────────────────────────────────

  /** The other readings of the question: the proposed experiences that lead
   *  elsewhere.  Two facts that each write all of it are both told of it. */
  private rivals(x: Experience, proposed: readonly number[]): Experience[] {
    const { store } = this.ctx, cap = hubBound(this.ctx);
    // What a form was told is what it leads to; what it inherits besides was told
    // of another, which is a rival like any.
    const leadsOf = (id: number) => {
      const all = store.nextFirst(id, cap);
      const told = all.filter((n) => !store.inherited(id, n));
      return told.length > 0 ? told : all;
    };
    const leads = new Set(leadsOf(x.id));
    return [...new Set(proposed)].flatMap((id) => {
      if (
        id === x.id ||
        (leads.size > 0 &&
          (!store.hasNext(id) ||
            leadsOf(id).some((n) => leads.has(n))))
      ) return [];
      const y = this.at(id);
      return y === null || (leads.size === 0 && !store.hasNext(id) &&
          this.isPieceOf(x) && this.isPieceOf(y))
        ? []
        : y;
    });
  }

  /** WHICH READING STANDS AGAINST A FORM: null when the question asks it; itself
   *  when the question does not say more of it than against it; else the rival
   *  beside which that is so, or of which as much is said that it lacks. */
  against(id: number, proposed: readonly number[]): number | null {
    return this.once(this.verdicts, id, proposed, () => {
      const by = this.contender(id, proposed);
      return by === null && this.isToldBeside(id, proposed) ? id : by;
    });
  }

  /** The same, whatever relation the form writes of its thing. */
  private contender(id: number, proposed: readonly number[]): number | null {
    return this.once(
      this.contenders,
      id,
      proposed,
      () => this.isDenied(id) ? id : this.contested(id, proposed),
    );
  }

  /** What is found of a form among those `proposed`, found once. */
  private once<T>(
    known: Found<T>,
    id: number,
    proposed: readonly number[],
    find: () => T,
  ): T {
    let of = known.get(proposed);
    if (of === undefined) known.set(proposed, of = new Map());
    let by = of.get(id);
    if (by === undefined) of.set(id, by = find());
    return by;
  }

  /** A stretch says no more of a form than the question it is cut from: what that
   *  one writes in place of a part of it is no less there, unless a premise
   *  answered it, and one of another thing there is of another thing here.  Past a
   *  premise so is one the question leaves a part of what it is about out of. */
  private isDenied(id: number): boolean {
    const { within } = this;
    if (within === undefined) return false;
    return within.answered === null && within.replaces(id) ||
      within.ofAnother(id, within.proposed) ||
      within.isPiece(id, within.proposed) ||
      within.within?.lacks(id) === true;
  }

  /** Whether the question says a form is of another thing, and leaves out a part
   *  of what it is about. */
  private lacks(id: number): boolean {
    const x = this.at(id);
    return x !== null && this.isOfAnother(x, this.proposed) &&
      clipped(
        this.about(x, this.proposed),
        unexplainedSpans(x.form.length, x.said),
      ).some(([s, e]) => e - s >= this.W);
  }

  private contested(id: number, proposed: readonly number[]): number | null {
    const x = this.at(id);
    if (
      x === null || !this.touches(x, proposed) || this.isOfAnother(x, proposed)
    ) return id;
    const whole = this.writesAll(id), rivals = this.rivals(x, proposed);
    const around = this.around(x, rivals, proposed);
    if (around !== null) return around;
    // Of two the question puts nothing in the place of, it asks the one it writes
    // but for damage.
    const theirs = rivals.find((y) =>
      !this.tells(
        x,
        this.beside(x, y),
        (own) => stands(own) || own.put === 0 && whole && !this.writesAll(y.id),
      )
    );
    if (theirs !== undefined) return theirs.id;
    // What better readings explain is no evidence of this one: pieces of two
    // questions make up a third form that neither of them is.  Than one the
    // question writes but for damage, only another such is better; and none is that
    // reads in the question a piece of what this one does (`Dennis`, of `Joe
    // Dennison`).
    const better = rivals.filter((y) =>
      (!whole || this.writesAll(y.id)) &&
      !(this.full(y.id) && y.written.every(([s, e]) =>
        x.written.some(([a, b]) => a <= s && e <= b && b - a > e - s)
      )) &&
      this.touches(y, proposed) && this.inOrder(y) > this.inOrder(x)
    );
    const lines = (of: readonly Experience[]) =>
      of.flatMap((y) => y.line.map((r) => r.asked));
    const free = unexplainedSpans(this.length, lines(better));
    const mine = x.runs.flatMap(({ asked, form }) =>
      clipped([asked], free).map(([s, e]): Span => [
        s - asked[0] + form[0],
        e - asked[0] + form[0],
      ])
    );
    const said = unionSpans([...x.line.map((r) => r.form), ...mine]);
    const left = {
      ...x,
      said,
      put: this.putIn(x.form, x.line, said, lines([x, ...better])),
    };
    const read = [
      ...unionSpans(mine),
      ...unexplainedSpans(x.form.length, said),
    ];
    const isItsOwn = (parts: readonly Span[]) =>
      stands(this.balance(left, clipped(parts, read)));
    // Told of one thing with a better one, it is asked beside it for what it says
    // past it, however many say so of other things; the thing is named for both.
    const alike = better.filter((y) => this.isOfOneThing(x.fact, y.fact));
    const past = alike.length > 0 ? this.beside(x, ...alike) : [];
    const named = alike.length > 0
      ? clipped(x.said, unexplainedSpans(x.form.length, past))
      : [];
    // Nor of a thing only their words name, where another stands in its place.
    const borrows = !this.isPutFor(x) &&
      this.isPutFor({ ...left, said: unionSpans([...said, ...named]) });
    if (
      better.length > 0 &&
      (borrows || !isItsOwn(this.ownOf(x, proposed)) &&
          !(past.length > 0 && isItsOwn(past)))
    ) return better[0].id;
    // One nobody proposed is a rival all the same: of a form the question leaves
    // a part of out, no other experience says together what it says.
    return (whole || this.quotes(id)) && !this.isOfReached(x, proposed) &&
        !this.relations.isTurned(id)
      ? null
      : id;
  }

  /** How well the question, read in one order, is a form: what it says of it, less
   *  what it leaves out and what it says in between. */
  private inOrder(x: Experience): number {
    const line = x.line.map((r) => r.asked);
    const { said, silent } = this.balance(
      x,
      all(x),
      { said: x.line.map((r) => r.form), put: x.put },
    );
    const between = line.length === 0 ? [] : clipped(
      [[
        Math.min(...line.map(([s]) => s)),
        Math.max(...line.map(([, e]) => e)),
      ]],
      unexplainedSpans(this.length, line),
    );
    return said - silent - sum(this.weight, between);
  }

  /** Whether the question asks a form. */
  asks(id: number, proposed: readonly number[]): boolean {
    return this.against(id, proposed) === null;
  }

  /** The forms it asks that are told another fact of the thing `fact` is told of:
   *  the other things it asks of that one. */
  askedBeside(fact: number | null, proposed: readonly number[]): number[] {
    return fact === null ? [] : [...new Set(proposed)].filter((id) => {
      const other = this.at(id)?.fact;
      return other !== undefined && this.isOfOneThing(other, fact) &&
        this.asks(id, proposed);
    });
  }

  /** The facts told of other things it asks of, past what it writes of those the
   *  facts `of` are told of. */
  private factsBeside(
    of: readonly number[],
    proposed: readonly number[],
  ): number[] {
    const mine = unionSpans(
      of.flatMap((id) => this.relations.placesOf(id).thing),
    );
    if (!of.some((id) => this.relations.isAskedOf(id))) return [];
    return [
      ...new Set(proposed.flatMap((id) => {
        const x = this.at(id), fact = x?.fact;
        if (x === null || fact === undefined || of.includes(fact)) return [];
        const { thing } = this.relations.placesOf(fact);
        return this.relations.isAskedOf(fact) &&
            clipped(x.written, mine).length === 0 &&
            clipped(thing, mine).length === 0 &&
            this.contender(id, proposed) === null
          ? [fact]
          : [];
      })),
    ];
  }

  /** Those of {@link factsBeside} told of what it does not ask of with the facts
   *  `of`, as `areWith` tells of several: what it asks with them may be another
   *  fact of the same thing. */
  private factsApart(
    of: readonly number[],
    proposed: readonly number[],
    areWith: (facts: readonly number[]) => boolean,
  ): number[] {
    const beside = this.factsBeside(of, proposed);
    if (beside.length === 0 || areWith([...of, ...beside])) return [];
    const told = [
      ...new Set(proposed.flatMap((id) => this.at(id)?.fact ?? [])),
    ];
    return beside.filter((id) =>
      !told.some((fact) =>
        (fact === id || this.isOfOneThing(fact, id)) &&
        areWith([...of, fact])
      )
    );
  }

  /** Those it asks nothing of together with the facts `of`, past what it writes of
   *  each. */
  private factsAside(
    of: readonly number[],
    proposed: readonly number[],
  ): number[] {
    return this.factsApart(
      of,
      proposed,
      (facts) => this.areTogether(facts, proposed),
    );
  }

  /** The facts it asks for together with `fact`, which tell the same of other
   *  things, and that one, in the order it writes the things. */
  factsAlong(fact: number, proposed: readonly number[]): number[] {
    const { relations } = this;
    const all = [
      fact,
      ...this.factsBeside([fact], proposed)
        .filter((id) => relations.tellAlike(id, fact)),
    ];
    return all.length > 1 && this.areTogether(all, proposed)
      ? all.sort((a, b) =>
        relations.placesOf(a).thing[0][0] - relations.placesOf(b).thing[0][0]
      )
      : [fact];
  }

  /** Whether what the question writes of a form is in part only of another thing
   *  ({@link shareOf}), and it asks this one something of its own.  `A's date of
   *  birth` is not asked in `the father of A? the date of birth of the father of
   *  B?`; `the country of B` is in `the country of A and B`. */
  private isToldBeside(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id), { W, relations } = this;
    if (x === null) return false;
    if (x.fact === undefined) return this.isTold(id);
    const { relation, thing } = relations.placesOf(x.fact);
    const untold = unexplainedSpans(this.length, this.tellings(proposed));
    if (relation.length > 0 && clipped(relation, untold).length === 0) {
      return !this.isTold(x.fact);
    }
    if (this.factsBeside([x.fact], proposed).length === 0) return false;
    const isAsked = proposed.some((y) => {
      const fact = this.at(y)?.fact;
      return fact !== undefined &&
        relations.standsOf(fact).some((at) =>
          at.way !== 0 && clipped([at.whole], thing).length > 0
        );
    });
    if (!isAsked) return false;
    const share = this.sharedOut([x.fact], proposed);
    // Written whole, the relation is where it is: what is elsewhere like it is not.
    if (relation.length > 0) {
      return relation.every((at) => clipped([at], share).length === 0);
    }
    const said = share.flatMap((part) =>
      this.runs(this.asked.subarray(...part), x.form).flat().map((r) => r.form)
    );
    return spanBytes(
      clipped(x.said, unexplainedSpans(x.form.length, unionSpans(said))),
    ) >= W;
  }

  /** What of the question is asked of what the facts `of` are told of: on either
   *  side up to another thing it asks of, but one it asks the same of together with
   *  them ({@link areTogether}).  What stands between the two is asked of
   *  the one that alone goes on outward into it, and else of either, but for a
   *  relation that is nearer the other ({@link AskedRelations.isNearer}).  What it
   *  writes of the things asked together with them is none of it, nor is what it tells
   *  ({@link tellings}). */
  shareOf(of: readonly number[], proposed: readonly number[]): Span[] {
    const told = this.tellings(proposed), share = this.sharedOut(of, proposed);
    return told.length === 0 ? share : clipped(
      share,
      unexplainedSpans(this.length, told),
    );
  }

  private sharedOut(
    of: readonly number[],
    proposed: readonly number[],
  ): Span[] {
    const { relations } = this, all: Span = [0, this.length];
    const mine = of.flatMap((id) => relations.standsOf(id));
    const beside = mine.length === 0 ? [] : this.factsBeside(of, proposed);
    if (beside.length === 0) return [all];
    const others = this.factsAside(of, proposed);
    const first = mine.reduce((a, b) => b.whole[0] < a.whole[0] ? b : a);
    const last = mine.reduce((a, b) => b.whole[1] > a.whole[1] ? b : a);
    const theirs = others.flatMap((id) => relations.standsOf(id));
    const asks = proposed.flatMap((id) => relations.placesOf(id).relation);
    /** The relations between that are another's, or that are not. */
    const between = ([a, b]: Span, areTheirs: boolean): Span[] =>
      asks.filter((at) =>
        a <= at[0] && at[1] <= b &&
        relations.isNearer(at, of, others) === areTheirs
      );
    let [from, to] = all;
    for (const { whole: [s, e], way } of theirs) {
      if (e <= first.whole[0]) {
        const gap: Span = [e, first.whole[0]];
        from = Math.max(
          from,
          way > 0 && first.way >= 0
            ? Math.min(gap[1], ...between(gap, false).map(([at]) => at))
            : Math.max(gap[0], ...between(gap, true).map(([, at]) => at)),
        );
      } else if (s >= last.whole[1]) {
        const gap: Span = [last.whole[1], s];
        to = Math.min(
          to,
          way < 0 && last.way <= 0
            ? Math.max(gap[0], ...between(gap, false).map(([, at]) => at))
            : Math.min(gap[1], ...between(gap, true).map(([at]) => at)),
        );
      }
    }
    // A relation written once is of all it is asked of.
    const along = beside.filter((id) => !others.includes(id)).flatMap((id) =>
      relations.placesOf(id).relation.length > 1
        ? relations.standsOf(id).map((s) => s.whole)
        : relations.placesOf(id).thing
    );
    const share = clipped(
      [[from, to]],
      unexplainedSpans(this.length, unionSpans(along)),
    );
    if (spanBytes(share) < this.length) {
      this.ctx.trace?.step(
        "ownShare",
        [
          ...of.map((id) => rNode(this.ctx, id, "told")),
          ...beside.map((id) => rNode(this.ctx, id, "beside")),
        ],
        share.map((part) => rItem(this.question.subarray(...part), "share")),
        "the question asks the rest of another thing",
      );
    }
    return share;
  }

  /** Where the question writes whole a fact that tells a relation of its thing, and
   *  a window more at least. */
  private placesOfFact(fact: number): Span[] {
    const { ctx, asked, relations } = this;
    const at = placesIn(
      asked,
      offsetCanon(ctx, read(ctx, fact, this.length + 1)),
    );
    return this.length - spanBytes(at) < this.W ||
        at.length === 0 || relations.placesOf(fact).relation.length === 0
      ? []
      : at;
  }

  /** Whether the question tells a fact itself. */
  isTold(fact: number): boolean {
    return this.placesOfFact(fact).length > 0;
  }

  /** WHAT THE QUESTION TELLS, and so asks nobody: each fact it writes whole, as a turn
   *  before leaves it, what it writes of that one's thing with the relation told of
   *  it, and where it names by this what the fact reached ({@link namings}). */
  tellings(proposed: readonly number[]): Span[] {
    const known = this.telling.get(proposed);
    if (known !== undefined) return known;
    const { ctx, question, relations } = this;
    const facts = [
      ...new Set(proposed.flatMap((id) => this.at(id)?.fact ?? [])),
    ];
    const told = facts.filter((fact) => this.isTold(fact));
    const tells = unionSpans(told.flatMap((fact) => [
      ...this.placesOfFact(fact),
      ...relations.standsOf(fact).map(({ whole }) => whole),
      ...this.namings(fact, facts),
    ]));
    this.telling.set(proposed, tells);
    if (told.length > 0) {
      ctx.trace?.step(
        "toldHere",
        told.map((fact) => rNode(ctx, fact, "told")),
        tells.map((part) => rItem(question.subarray(...part), "tells")),
        "the question tells this itself, and asks nobody for it",
      );
    }
    return tells;
  }

  /** Where the relation of `fact`, which the question tells, names what that fact
   *  reached: beside no other thing, and that is asked another of the relations of
   *  `facts`.  `The mother of A is B. … the date of birth of the mother?` asks no
   *  mother of B, and `… And the mother?` does. */
  private namings(fact: number, facts: readonly number[]): Span[] {
    const { relations } = this, at = this.placesOfFact(fact);
    const isPast = (span: Span) => clipped([span], at).length === 0;
    const [alike, others] = [true, false].map((same) =>
      facts.filter((other) =>
        other !== fact && relations.tellAlike(other, fact) === same
      )
    );
    const isNamed = others.some((other) => {
      const { relation, thing } = relations.placesOf(other);
      return !this.isOfOneThing(other, fact) && relation.some(isPast) &&
        !thing.every(isPast);
    });
    if (!isNamed) return [];
    const theirs = alike.filter((other) => relations.isAskedOf(other))
      .flatMap((other) => relations.standsOf(other))
      .filter(({ whole, way }) => way !== 0 && isPast(whole))
      .map(({ whole }) => whole);
    return relations.placesOf(fact).relation
      .filter((span) => clipped([span], theirs).length === 0);
  }

  /** What of the question `accounted` explains of what is asked of the forms `ids`:
   *  none of another thing, nor the relation told of them where that is of
   *  another, and all it writes where it asks what they are told. */
  ownPlaces(
    ids: readonly number[],
    accounted: readonly Span[],
    proposed: readonly number[],
  ): Array<[number, number]> {
    const facts = ids.flatMap((id) => this.at(id)?.fact ?? []);
    const told = this.tellings(proposed);
    if (facts.every((f) => this.factsBeside([f], proposed).length === 0)) {
      return [...accounted, ...told].map(([s, e]) => [s, e]);
    }
    return unionSpans([
      ...told,
      ...this.lessOthers(
        clipped(
          [
            ...accounted,
            ...facts.flatMap((f) => this.relations.placesOf(f).relation),
          ],
          this.shareOf(facts, proposed),
        ),
        facts,
        proposed,
      ),
      ...facts.flatMap((id) => this.relations.standsOf(id)).map((s) => s.whole),
    ]).map(([s, e]) => [s, e]);
  }

  /** `spans`, less where the question writes the relation one of `facts` tells of
   *  another thing, and none of them beside its own.  Asked it alike, each has it. */
  private lessOthers(
    spans: readonly Span[],
    facts: readonly number[],
    proposed: readonly number[],
  ): Span[] {
    const { relations } = this;
    const theirs = facts.flatMap((fact) => {
      const others = this.factsApart(
        [fact],
        proposed,
        (facts) => relations.areAlike(facts, proposed),
      );
      return others.length === 0
        ? []
        : relations.placesOf(fact).relation.filter((at) =>
          relations.isNearer(at, [fact], others)
        );
    });
    const stand = facts.flatMap((f) => relations.standsOf(f))
      .map(({ whole }) => whole);
    return clipped(
      spans,
      unexplainedSpans(
        this.length,
        clipped(theirs, unexplainedSpans(this.length, stand)),
      ),
    );
  }

  /** Whether the forms `ids` are told of several things, and what they leave past
   *  what is `accounted` for is asked of one alone. */
  ofSeveral(
    ids: readonly number[],
    accounted: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const facts = [...new Set(ids.flatMap((id) => this.at(id)?.fact ?? []))];
    const beside = this.factsBeside(facts.slice(0, 1), proposed);
    const several = facts.filter((f, i) => i === 0 || beside.includes(f));
    return several.length > 1 &&
      !this.areTogether(several, proposed, accounted);
  }

  /** Whether the question asks of all the things `facts` are told of, together,
   *  what it says past the `accounted`, or else past where it writes them ({@link
   *  AskedRelations.areTogether}): what the memory holds of it, two windows at
   *  least, that no question is framed by. */
  private areTogether(
    facts: readonly number[],
    proposed: readonly number[],
    accounted: readonly Span[] = facts
      .flatMap((id) => this.relations.standsOf(id)).map((s) => s.whole),
  ): boolean {
    const left = unexplainedSpans(this.length, accounted).filter((part) =>
      spanBytes([part]) >= twoQuanta(this.W) && this.isHeld(part) &&
      !framing(this.ctx, this.question.subarray(...part))
    );
    return this.relations.areTogether(facts, left, proposed);
  }

  /** Whether two facts tell the same of their things. */
  tellAlike(one: number, other: number): boolean {
    return this.relations.tellAlike(one, other);
  }

  /** Whether `fact` tells its thing another relation than the question asks, which
   *  one of `facts` tells of its own. */
  tellsAnother(fact: number, facts: readonly number[]): boolean {
    return this.relations.tellsAnother(fact, facts);
  }

  /** Where `bytes` tells the facts of what was `proposed`, in order. */
  factsIn(bytes: Uint8Array, proposed: readonly number[]): Span[] {
    const told = [...new Set(proposed.map((id) => this.at(id)?.fact))]
      .flatMap((fact) =>
        fact === undefined
          ? []
          : placesIn(bytes, read(this.ctx, fact, bytes.length + 1))
      );
    return told.filter((a) =>
      !told.some((b) => b !== a && b[0] <= a[0] && a[1] <= b[1])
    ).sort((a, b) => a[0] - b[0]);
  }

  /** What followed a form. */
  followed(id: number): Uint8Array {
    return this.at(id)?.followed ?? new Uint8Array(0);
  }

  /** Whether a form is the question, written differently: each writes all of the
   *  other but damage, which falls inside: what either writes past the ends of the
   *  other is no part of it. */
  is(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    if (x === null || !this.writesAll(id) || !this.isPieceOf(x)) return false;
    const opens = (said: readonly Span[]) => said[0][0] === 0;
    const ends = (said: readonly Span[], n: number) => said.at(-1)![1] === n;
    return opens(x.said) === opens(x.written) &&
      ends(x.said, x.form.length) === ends(x.written, this.length) &&
      this.asks(id, proposed);
  }

  /** Whether `said` is all of `bytes` but for damage, which is all over and takes
   *  no window of them whole. */
  private isWhole(bytes: Uint8Array, said: readonly Span[]): boolean {
    return survives(this.W, contentOf(bytes), [[0, bytes.length]], said) &&
      unexplainedSpans(bytes.length, said).every(([s, e]) => e - s < this.W);
  }

  /** Whether the question writes all of a form but damage. */
  writesAll(id: number): boolean {
    const x = this.at(id);
    return x !== null && this.isWhole(x.form, x.said);
  }

  /** Whether the question writes every byte of a form. */
  full(id: number): boolean {
    const x = this.at(id);
    return x !== null && indexOf(this.asked, x.form, 0) >= 0;
  }

  /** Whether it does, but for how the form closes, less than a gram of it, where
   *  the question goes on. */
  goesPast(id: number): boolean {
    const form = this.at(id)?.form;
    return form !== undefined && form.length > this.W &&
      indexOf(this.asked, form.subarray(0, 1 - LEAST), 0) >= 0;
  }

  /** Whether the question puts another thing in the place of a part of a form. */
  replaces(id: number): boolean {
    const x = this.at(id);
    return x !== null && this.isPutFor(x);
  }

  private isPutFor(x: Experience): boolean {
    // What it is told of, not what it answers.
    const told = this.told(x);
    return clipped(
      told.length > 0 ? told : all(x),
      unexplainedSpans(x.form.length, x.said),
    ).some((part) => part[1] - part[0] >= this.W && this.isReplaced(x, [part]));
  }

  /** Whether the question may be of another thing than a form: it puts two parts
   *  of what that is about each in the other's place, or, in the place of what is
   *  its own, what a rival says there. */
  private isOfAnother(x: Experience, proposed: readonly number[]): boolean {
    if (this.isSwapped(x, this.about(x, proposed))) return true;
    const other = this.exchanged(
      x,
      clipped(
        this.ownOf(x, proposed),
        unexplainedSpans(x.form.length, x.said),
      ),
    );
    const again = this.shared(x.form, x.followed);
    const repeats = again.length > 0 ? again : all(x);
    return this.rivals(x, proposed).some((y) => {
      const whole = this.full(y.id), replaced = this.saidBy(x, other, y);
      // Damage is less than a window, and writes no other thing whole where the
      // fact repeats its own, if it repeats any.
      return spanBytes(replaced) >= this.W ||
        whole && clipped(replaced, repeats).length > 0;
    });
  }

  /** Whether the question asks what the fact of `x` tells of what another fact of
   *  the same thing reaches, and not of that thing: the two parts the one says
   *  together stand apart, and all it puts between them the other says right up to
   *  the thing.  `the lus of the mon of X` writes `the lus of ` and ` of X` of `The
   *  lus of X is Y.`, and `mon of X` of the other; no fact says what `the lus and
   *  mon of X` puts there. */
  private isOfReached(x: Experience, proposed: readonly number[]): boolean {
    const { ctx, asked } = this, runs = sharedStretches(ctx, asked, x.followed);
    const between = runs.flatMap((a) =>
      runs.filter((b) =>
        a.cs < b.cs && b.cs <= a.cs + a.len && a.qe < b.qs &&
        !runs.some((r) => r.cs <= a.cs && b.cs + b.len <= r.cs + r.len)
      ).flatMap((b) => [asked.subarray(a.qe, b.qe), asked.subarray(a.qs, b.qs)])
    );
    return between.length > 0 && proposed.some((id) => {
      const y = this.at(id);
      return y !== null &&
        between.some((part) => indexOf(y.followed, part, 0) >= 0) &&
        this.isOfOneThing(x.fact, y.fact);
    });
  }

  /** Those of the `parts` of a form the question leaves out that it writes another
   *  thing in the place of, and where it writes that. */
  private exchanged(x: Experience, parts: readonly Span[]): Exchange[] {
    const free = unexplainedSpans(this.length, x.written);
    return parts.filter((part) => this.isReplaced(x, [part])).map((part) => ({
      part,
      put: placesOf(x.runs, this.gapAt(x.form, x.runs, part)).flatMap((by) =>
        clipped([[Math.max(0, part[0] + by), Math.max(0, part[1] + by)]], free)
      ),
    }));
  }

  /** The parts of `x` in whose place the question writes what `y` says there. */
  private saidBy(
    x: Experience,
    exchanges: readonly Exchange[],
    y: Experience,
  ): Span[] {
    const whole = this.full(y.id);
    const its = y.runs.map((r) => r.asked).filter((run) =>
      whole || spanBytes(clipped([run], x.written)) >= this.W
    );
    return exchanges.filter(({ put }) =>
      put.some(([s, e]) => its.some(([a, b]) => a <= s && e <= b))
    ).map(({ part }) => part);
  }

  /** Whether the question says a form is of another thing than it asks of. */
  ofAnother(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    return x !== null && this.isOfAnother(x, proposed);
  }

  /** The gap between `runs` of a form a part of it stands in. */
  private gapAt(form: Uint8Array, runs: readonly Run[], part: Span): Span {
    const gaps = unexplainedSpans(form.length, runs.map((r) => r.form));
    return gaps.find((g) => clipped([part], [g]).length > 0) ?? part;
  }

  /** Whether the question puts two parts of a form each in the other's place, which
   *  asks another thing; a part that moved leaves its place to nothing. */
  private isSwapped(
    { form, runs }: Experience,
    about: readonly Span[],
  ): boolean {
    const W = this.W,
      covers = (a: Span, b: Span) => spanBytes(clipped([a], [b])) >= W;
    // Each part is said once, by the longest run of it: another is a repetition.
    const parts: Run[] = [];
    for (const r of [...runs].sort((a, b) => spanLength(b) - spanLength(a))) {
      const free = unexplainedSpans(form.length, parts.map((p) => p.form));
      if (spanBytes(clipped([r.form], free)) >= W) parts.push(r);
    }
    // Where the question has the place of each: past the part that comes before it.
    const place = ({ form: [s, e] }: Run): Span => {
      const before = parts.filter((r) => r.form[0] < s && r.form[1] < e)
        .sort((a, b) => b.form[1] - a.form[1])[0];
      const by = before === undefined ? 0 : before.asked[0] - before.form[0];
      return [Math.max(0, s + by), Math.max(0, e + by)];
    };
    const moved = parts.filter((a) =>
      !covers(place(a), a.asked) && clipped(about, [a.form]).length > 0
    );
    return moved.some((a) =>
      moved.some((b) => covers(place(a), b.asked) && covers(place(b), a.asked))
    );
  }

  /** Whether what the question puts in the place of what it leaves out of `parts`
   *  says most of what that did. */
  private isReplaced(x: Experience, parts: readonly Span[]): boolean {
    const own = this.balance(x, parts);
    return own.put > 0 && own.omits && own.leaves(2 * own.put);
  }

  /** Whether a form is another instance of the question: not asked, and told by
   *  nothing of its own from any other reading, so it evidences the frame alone. */
  isAnother(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    return x !== null && !this.asks(id, proposed) &&
      !this.rivals(x, proposed).some((y) => {
        const own = this.balance(x, this.beside(x, y));
        return own.speaks && stands(own);
      });
  }

  /** What the question writes of a form in windows of it too, wherever. */
  private met(x: Experience): Span[] {
    return unionSpans([
      ...x.written,
      ...indexedSpans(this.asked, x.index, this.W),
    ]);
  }

  /** Whether the question quotes a form: what it writes of it no other experience
   *  says together.  `by` are the spans said to quote it. */
  quotes(id: number, by?: readonly Span[]): boolean {
    const x = this.at(id), { ctx, W } = this;
    if (x === null) return false;
    if (x.form.length < W) return this.full(id);
    // Run by run: two that meet in the question may stand apart in the form.
    const [most, ...rest] =
      (by === undefined ? x.runs.map((r) => r.asked) : clipped(by, this.met(x)))
        .filter(([s, e]) => e - s >= W)
        .sort((a, b) => sum(this.weight, [b]) - sum(this.weight, [a]));
    return most !== undefined &&
      heldElsewhere(ctx, this.question, most, id, x.fact ?? id, rest) ===
        "apart";
  }

  /** Whether the question names what a form is about: it quotes it, and says no
   *  less of that than against it. */
  names(
    id: number,
    proposed: readonly number[],
    by?: readonly Span[],
  ): boolean {
    const x = this.at(id);
    if (x === null || !this.quotes(id, by)) return false;
    const about = this.about(x, proposed);
    return net(
      this.balance(x, about, { said: this.saidAt(x, by), put: x.put }),
    ) >= 0;
  }

  /** Whether the forms `ids`, which lead to the same, vary among themselves in all
   *  the question leaves out of each: what it says there changes nothing.  What
   *  they all say there is no variation, and less than a window of it is damage,
   *  unless the question writes in its place what a rival it holds in full says.
   *
   *  Their agreement is the evidence, so none has to be the only experience that
   *  says what it says ({@link quotes}): the more a memory holds, the fewer are. */
  vary(ids: readonly number[], proposed: readonly number[]): boolean {
    const xs = ids.flatMap((id) => this.at(id) ?? []);
    return xs.every((x) => {
      let same = unexplainedSpans(x.form.length, x.said);
      for (const y of xs) {
        if (same.length === 0) return true;
        if (y === x) continue;
        const varies = this.beside(x, y);
        same = same.filter((part) => clipped([part], varies).length === 0);
      }
      if (same.some(([s, e]) => e - s >= this.W)) return false;
      const other = this.exchanged(x, same);
      return other.length === 0 ||
        !this.rivals(x, proposed).some((y) =>
          this.full(y.id) && this.saidBy(x, other, y).length > 0
        );
    });
  }

  // ── WHAT IS EXPLAINED, AND WHAT IS OWED ──────────────────────────────────

  /** The spans of the question an experience accounts for. */
  spans(id: number): Span[] {
    return this.at(id)?.written ?? [];
  }

  /** The forms that write most of the question first, each window of it weighed
   *  like all else here, the shorter of two alike.  A read of their bytes and no
   *  more: it says which are worth laying on the question. */
  byWritten(ids: Iterable<number>): number[] {
    const { ctx, asked, weight, W } = this, cap = phraseCap(asked.length, W);
    const index = [windowIndex(asked, W)];
    return [...new Set(ids)].flatMap((id) => {
      const form = read(ctx, id, cap + 1);
      if (form.length > cap) return [];
      const { spans } = witness(offsetCanon(ctx, form), index, W);
      return { id, said: sum(weight, spans), length: form.length };
    }).sort((a, b) =>
      b.said - a.said || a.length - b.length ||
      learntAt(ctx, a.id) - learntAt(ctx, b.id)
    ).map(({ id }) => id);
  }

  /** How many times over `spans` explain what they leave of `parts` of the
   *  question, which is a window at least: less tells no two readings apart. */
  explains(spans: readonly Span[], parts: readonly Span[]): number {
    const { weight, W } = this, said = clipped(spans, parts);
    const held = sum(weight, said), all = sum(weight, parts);
    return held / Math.max(all - held, W * weight.least);
  }

  /** The proposed forms, those that explain most of the question first. */
  byExplained(proposed: readonly number[]): number[] {
    const says = saysIn(this.asked);
    return [...new Set(proposed)]
      .map((id) => ({ id, most: says(this.spans(id)) }))
      .filter(({ most }) => most > 0)
      .sort((a, b) => b.most - a.most)
      .map(({ id }) => id);
  }

  /** WHAT IS OWED: whether what the question says past the forms `ids`, the
   *  `answer` read off them and what the candidate `accounted` for is how another
   *  experience asks of a thing of its own (test/63, 4.9): the forms stand where
   *  that thing stood, and what is read of them is only where the question
   *  starts.  Of what stands around the thing only what the experience TELLS is
   *  owed: `What is · ?` stands around anything, and no fact says it. */
  owes(
    ids: readonly number[],
    answer: Uint8Array,
    accounted: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const { asked, ctx, W } = this;
    const facts = new Set(ids.map((id) => this.at(id)?.fact));
    // What another form it asks explains is a question of its own.
    const others = proposed.filter((id) =>
      !facts.has(this.at(id)?.fact) && this.asks(id, proposed)
    );
    // A form asked of a thing the question does not write is how others are
    // asked: what it alone says is told of nothing the question writes.
    const those = ids.filter((id) => this.relations.isOfAnother(id));
    const its = those.length === ids.length
      ? ids
      : ids.filter((id) => !those.includes(id));
    /** What of the question is told of a form. */
    const said = (id: number): Span[] =>
      this.runs(asked, offsetCanon(ctx, this.followed(id)))[0]
        .map((r) => r.asked);
    const of = ids.flatMap((id) => this.at(id)?.fact ?? []);
    /** What of the question is explained where the forms read are `mine`. */
    const explainedBy = (mine: readonly number[]): Span[] => {
      const foreign = ids.filter((id) => !mine.includes(id))
        .flatMap((id) => this.spans(id));
      const explained = unionSpans([
        ...clipped(accounted, unexplainedSpans(asked.length, foreign)),
        // How others are asked what is told alike is how this is asked too, but
        // for what is told of them says again: who was born in Paris is no answer
        // to who died there.
        ...proposed.filter((id) => mine.some((x) => this.alike(x, id)))
          .flatMap((id) =>
            clipped(this.spans(id), unexplainedSpans(asked.length, said(id)))
          ),
        ...mine.flatMap((id) => this.spans(id)),
        ...this.runs(asked, offsetCanon(ctx, answer))[0].map((r) => r.asked),
        ...mine.flatMap(said),
      ]);
      return this.lessOthers(explained, of, proposed);
    };
    const own = explainedBy(ids);
    const apart = others.map((id) => this.at(id)!.written);
    const known = unionSpans([...own, ...apart.flat()]);
    // A form alone, that the question only names in less than two windows, is
    // where it starts, unless the one this is a stretch of asks it.
    const [only, ...more] = ids.flatMap((id) => this.at(id) ?? []);
    const whole = this.within;
    if (
      only !== undefined && more.length === 0 &&
      !whole?.asks(only.id, whole.proposed)
    ) {
      const weighed = this.balance(only, this.ownOf(only, proposed));
      if (
        weighed.past() <= 0 && !this.isPieceOf(only) &&
        !this.answersItself(only) &&
        spanBytes(clipped(this.told(only), only.said)) < twoQuanta(W)
      ) return true;
    }
    const past = clipped(
      unexplainedSpans(asked.length, known),
      this.shareOf(of, proposed),
    );
    // Of several things told of a form, which one it asks for is owed, where it
    // goes on past the form and names none.
    if (
      only !== undefined && more.length === 0 && ctx._edgeAsked !== null &&
      ctx.store.nextFirst(only.id, 2).length > 1 &&
      past.some(([s, e]) => e - s >= twoQuanta(W)) &&
      namedContinuations(ctx, only.id, ctx._edgeAsked) === null
    ) return true;
    // What stands round the forms asks something of them, where the memory holds
    // it on both sides (on one alone it may be an address, between two it is how the
    // second is asked, and next to what the question tells, how that was) and it says
    // more than they leave unsaid, which it would else be another way to say.
    const stand = [...ids.map((id) => this.spans(id)), ...apart]
      .filter((at) => at.length > 0);
    const told = this.tellings(proposed);
    const round = past.filter((part) =>
      !told.some(([s, e]) => s === part[1] || e === part[0]) &&
      this.isHeld(part) &&
      !(stand.some((at) => at.at(-1)![1] <= part[0]) &&
        stand.some((at) => at[0][0] >= part[1]))
    );
    const unsaid = ids.flatMap((id) => {
      const x = this.at(id);
      return x === null ? [] : this.balance(x, all(x)).silent;
    });
    if (
      round.length > 1 &&
      sum(this.weight, round) > unsaid.reduce((a, b) => a + b, 0)
    ) return true;
    // What is left is a question too, and says of a form what any other does.
    const left = past.map((part) =>
      new Held(ctx, this.question.subarray(...part))
    );
    return proposed.some((id) => {
      const y = this.at(id);
      if (y === null || y.fact === undefined || facts.has(y.fact)) return false;
      const told = this.told(y);
      const [gap] = clipped(told, unexplainedSpans(y.form.length, y.said))
        .sort((p, q) => sum(y.weight, [q]) - sum(y.weight, [p]));
      if (gap === undefined || gap[1] - gap[0] < W) return false;
      const frame = clipped(told, unexplainedSpans(y.form.length, [gap]));
      return left.some((rest) => {
        const x = rest.at(id);
        return x !== null && net(rest.balance(x, frame)) > 0 &&
          rest.balance(x, [gap]).put === 0 &&
          spanBytes(clipped(frame, x.said)) >= twoQuanta(W);
      });
    }) ||
      this.asksAnother(its, explainedBy(its), proposed, {
        apart,
        of,
      });
  }

  /** Whether past the answer read off the forms `ids`, which says `told` and comes
   *  from the facts `of`, the question asks what others are asked ({@link
   *  asksAnother}).  A step tells a relation whole or not at all: `The composer of
   *  December` writes scraps of `the cause of death`, and tells none of it. */
  asksOn(
    ids: readonly number[],
    told: readonly Uint8Array[],
    accounted: readonly Span[],
    proposed: readonly number[],
    of: readonly number[],
  ): boolean {
    return this.asksAnother(
      ids,
      [...accounted, ...ids.flatMap((id) => this.spans(id))],
      proposed,
      { told, of },
    );
  }

  /** Whether the question asks what the fact `to` tells of the very thing the fact
   *  `from` is told of, and not of what that one reaches: it writes the one
   *  relation, never the other, and nothing of what is `left` might be the other in
   *  other words, as what the first stands between and the thing is not.  `What is
   *  the child of Pythias?` is not asked of Aristotle, whose wife she was; `… the
   *  child of Pythias's husband?` is. */
  asksOfItsThing(from: number, to: number, left: readonly Span[]): boolean {
    const asks = this.relations.placesOf(to),
      tells = this.relations.placesOf(from);
    if (
      asks.relation.length === 0 || tells.relation.length > 0 ||
      tells.thing.length === 0
    ) return false;
    return clipped(left, unexplainedSpans(this.length, asks.relation))
      .every(([s, e]) =>
        e - s < this.W || framing(this.ctx, this.question.subarray(s, e)) ||
        tells.thing.every(([a, b]) =>
          asks.relation.some(([c, d]) => e <= c && d <= a || b <= c && d <= s)
        )
      );
  }

  /** Whether what is not `explained` of the question is a relation others are
   *  asked ({@link AskedRelations}).  A form of `apart`, read as another thing
   *  asked, has it for itself only where it writes all of it and a window more:
   *  `Mother` is the relation, and `What is the cause?` a piece of
   *  `… the cause of death of …`.  Nor is one asked of what the question reaches
   *  from another thing than the facts `of` are told of. */
  private asksAnother(
    ids: readonly number[],
    explained: readonly Span[],
    proposed: readonly number[],
    { apart = [], told = [], of }: {
      apart?: ReadonlyArray<readonly Span[]>;
      told?: readonly Uint8Array[];
      of: readonly number[];
    },
  ): boolean {
    const { asked, W } = this;
    const others = this.factsAside(of, proposed);
    const past = unexplainedSpans(asked.length, [
      ...explained,
      ...apart.flat(),
    ]);
    const theirs = apart.map((o) =>
      clipped(o, unexplainedSpans(asked.length, explained))
    );
    const goesPast = (a: readonly Span[], b: readonly Span[]): boolean =>
      spanBytes(clipped(a, unexplainedSpans(asked.length, b))) >= W;
    const unsaid = unspoken(
      this.ctx,
      asked,
      told,
      this.shareOf(of, proposed),
    );
    const isLeft = (relation: Span): boolean =>
      clipped([relation], unsaid).length > 0 &&
      !apart.some((o) => goesPast(o, [relation]) && !goesPast([relation], o)) &&
      [past, ...theirs].some((spans) =>
        clipped([relation], spans).length > 0
      ) &&
      !(others.length > 0 && this.relations.isNearer(relation, of, others));
    return this.relations.owes({
      proposed,
      read: ids,
      written: ids.flatMap((id) => this.spans(id)),
      of,
      left: [...past, ...theirs.flat()],
      isLeft,
    });
  }

  private _relations?: AskedRelations;
  private get relations(): AskedRelations {
    return this._relations ??= new AskedRelations(
      this.ctx,
      this.question,
      this.asked,
    );
  }

  /** What of a part of the question the memory holds. */
  private heldOf([s, e]: Span): Span[] {
    const { ctx, W, question } = this, held: Span[] = [];
    for (let o = s; o + W <= e; o++) {
      if (windowAt(ctx, question, o) !== null) held.push([o, o + W]);
    }
    return unionSpans(held);
  }

  /** Whether the memory holds most of what a part of the question says. */
  private isHeld(part: Span): boolean {
    const { weight } = this;
    return 2 * sum(weight, this.heldOf(part)) > sum(weight, [part]);
  }

  /** Whether a step that says `said` pays what its `share` of the question owes
   *  past `told`: most of what a part of it says that the memory holds, two
   *  windows at least: what it never met no step could say. */
  tellsPast(
    said: Uint8Array,
    told: readonly Uint8Array[],
    accounted: readonly Span[],
    share: readonly Span[],
  ): boolean {
    const { ctx, asked, weight } = this;
    const says = this.shared(asked, offsetCanon(ctx, said));
    const left = unexplainedSpans(asked.length, accounted);
    return clipped(left, unspoken(ctx, asked, told, share))
      .some((part) => {
        const paid = clipped([part], says);
        return spanBytes(paid) >= twoQuanta(this.W) &&
          2 * sum(weight, paid) >= sum(weight, this.heldOf(part));
      });
  }

  // ── TWO FORMS THE QUESTION SETS SIDE BY SIDE ─────────────────────────────

  /** Where the question names a form apart from the one `beside` it: what it
   *  writes of the one that the other experience does not say. */
  apart(id: number, beside: number): Span[] {
    const x = this.at(id), y = this.at(beside), { W, asked } = this;
    if (x === null || y === null) return [];
    const theirs = unionSpans([
      ...indexedSpans(asked, y.index, W),
      ...indexedSpans(asked, windowIndex(y.followed, W), W),
    ]);
    const mine = this.met(x);
    return clipped(mine, unexplainedSpans(asked.length, theirs))
      .flatMap(([s, e]) =>
        clipped([[s + 1 - W, e + W - 1]], mine)
          .filter((span) => AGREEMENT * (e - s) >= W && this.quotes(id, [span]))
      );
  }

  /** The place a form opens with, where the question puts the thing `beside`
   *  tells of: the seat, and that thing as its own form writes it. */
  opening(
    id: number,
    beside: number,
    proposed: readonly number[],
  ): { seat: Span; put: Uint8Array } | null {
    const x = this.at(id), y = this.at(beside), { asked } = this;
    if (x === null || y === null) return null;
    const [first] = unexplainedSpans(x.form.length, x.said);
    const [seat] = first === undefined
      ? []
      : clipped([first], this.beside(x, y));
    const [thing] = clipped(
      this.apart(beside, id),
      unexplainedSpans(asked.length, x.written),
    );
    if (
      seat === undefined || thing === undefined ||
      !this.names(beside, proposed, [thing])
    ) return null;
    const past = x.said.filter(([s]) => s >= seat[1]);
    const at = indexOf(y.form, asked.subarray(...thing), 0);
    const [put] = clipped(
      [[at, at + thing[1] - thing[0]]],
      this.beside(y, x),
    );
    // What is put there is all the question says of the other, no piece of it.
    const rest = put === undefined ? [] : clipped(
      clipped(y.said, this.beside(y, x)),
      unexplainedSpans(y.form.length, [put]),
    );
    if (
      put === undefined || past.length === 0 ||
      rest.some(([s, e]) => e - s >= this.W) ||
      past.some((p) => indexOf(asked, x.form.subarray(...p), 0) < thing[0])
    ) return null;
    // Less than two windows are chance, but where they are most of what the other
    // is told of: `Steel` of `Steel is hard`, no `The fi` of `The fish quietly …`.
    const told = this.told(y);
    return spanBytes([put]) < twoQuanta(this.W) &&
        !dominates(spanBytes(clipped(told, [put])), spanBytes(told))
      ? null
      : { seat, put: y.raw.subarray(...put) };
  }

  /** What followed a form and is news beside it. */
  private news(x: Experience): Span[] {
    return unexplainedSpans(
      x.followed.length,
      this.shared(x.followed, x.form),
    ).filter(([s, e]) =>
      e - s >= this.W && !framing(this.ctx, x.followed.subarray(s, e))
    );
  }

  /** Whether what followed a form is news beside it. */
  leads(id: number): boolean {
    const x = this.at(id);
    return x !== null && this.news(x).length > 0;
  }

  /** Whether two forms tell the same, each of its own thing: less than two windows
   *  in a row is chance. */
  alike(id: number, beside: number): boolean {
    const x = this.at(id), y = this.at(beside);
    if (x === null || y === null) return false;
    const news = this.news(y), weight = new Weights(this.ctx, y.followed);
    const same = clipped(news, this.shared(y.followed, x.followed))
      .filter((s) => spanBytes([s]) >= twoQuanta(this.W));
    return same.length > 0 && 2 * sum(weight, same) >= sum(weight, news);
  }

  /** Whether one of two forms leads to what the other is told of. */
  chained(id: number, beside: number): boolean {
    const x = this.at(id), y = this.at(beside);
    const leads = (from: Experience, to: Experience): boolean =>
      clipped(
        clipped(this.news(from), this.shared(from.followed, to.form)),
        this.shared(from.followed, to.followed),
      ).some(([s, e]) => e - s >= this.W);
    return x !== null && y !== null && (leads(x, y) || leads(y, x));
  }
}

/** Whether `parts` of one stream and of another hold the same bytes, in any
 *  order. */
function sameBytes(
  a: Uint8Array,
  ofA: readonly Span[],
  b: Uint8Array,
  ofB: readonly Span[],
): boolean {
  const [x, y] = ([[a, ofA], [b, ofB]] as const).map(([of, parts]) =>
    parts.flatMap(([s, e]) => [...of.subarray(s, e)]).sort((p, q) => p - q)
  );
  return x.length === y.length && x.every((byte, i) => byte === y[i]);
}

/** What two streams both open with, and both end with, as it stands in `a`. */
function endsShared(a: Uint8Array, b: Uint8Array): Span[] {
  const n = a.length, most = Math.min(n, b.length);
  let opens = 0, ends = 0;
  while (opens < most && a[opens] === b[opens]) opens++;
  while (ends < most && a[n - 1 - ends] === b[b.length - 1 - ends]) ends++;
  return [[0, opens], [n - ends, n]];
}

/** What the question says of a part past what stands against it. */
const net = (own: Balance): number => own.past(own.put);

/** How far from where a form writes it the question has the place of a `gap` in
 *  its runs: as the longest run that ends where the gap starts has it, and the
 *  longest that starts where it ends. */
function placesOf(runs: readonly Run[], gap: Span): number[] {
  const places = [];
  for (const end of [1, 0]) {
    let best: Run | null = null;
    for (const r of runs) {
      if (r.form[end] !== gap[1 - end]) continue;
      if (
        best === null || r.form[1] - r.form[0] > best.form[1] - best.form[0]
      ) best = r;
    }
    if (best !== null) places.push(best.asked[0] - best.form[0]);
  }
  return places;
}

/** Whether the question tells a form from another by what is its own: it says
 *  some of it, and puts nothing instead; or more of it than against it.  To leave
 *  out is no evidence of another thing: to put another there is. */
const stands = (own: Balance): boolean =>
  own.put === 0 ? own.speaks || !own.omits : net(own) >= 0;

/** How many bytes a run is. */
const spanLength = ({ form: [s, e] }: Run): number => e - s;

/** All of a form. */
const all = (x: Experience): Span[] => [[0, x.form.length]];

/** What `spans` weigh. */
function sum(weight: Weights | Float64Array, spans: readonly Span[]): number {
  let all = 0;
  for (const [s, e] of spans) for (let i = s; i < e; i++) all += weight.at(i)!;
  return all;
}
