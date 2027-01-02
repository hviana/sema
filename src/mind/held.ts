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
// And ONE JUDGEMENT: the question asks a form when it says more of it than against it.
// Against it is what is left out and what stands there instead, so an exchange
// counts on both sides and an omission on one.  It is asked of all the form, and,
// beside each other reading of the question, of what that one does not say.

import { bytesEqual, indexOf, placesIn } from "../bytes.js";
import {
  AGREEMENT,
  chainReach,
  cohortFrame,
  dominates,
  phraseCap,
  twoQuanta,
} from "../geometry.js";
import { contentOf } from "../kernel.js";
import { SCALES } from "../position.js";
import { offsetCanon, orderedRuns, sharedStretches } from "./align.js";
import { learntAt, windowAt } from "./canonical.js";
import { guidedFirst, namedContinuations } from "./choice.js";
import {
  clipped,
  meets,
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
import { corpusN, hubBound } from "./scale.js";
import { rItem } from "./trace.js";
import { contextsOf } from "./traverse.js";
import { framing, heldElsewhere } from "./windows.js";
import { Told } from "./told.js";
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
  /** What beside a slip stands in its place, less than a run. */
  slips: Run[];
}

/** A run the question and a form share, where it stands in each. */
interface Run {
  asked: Span;
  form: Span;
}

/** A part of a form, and where the question writes another thing in its place: as long
 *  as it, from what stands on either side, and all that stands between the two. */
interface Displaced {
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
    private readonly instead: Float64Array = new Float64Array(0),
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
  private readonly owns = new Map<readonly number[], Map<number, Span[]>>();
  private readonly tellings = new Map<readonly number[], Told>();
  private readonly judged = new Map<
    readonly number[],
    Map<number, number | null>
  >();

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
      const index = windowIndex(form, W), weight = new Weights(ctx, raw);
      const [any, line] = this.runs(
        this.asked,
        form,
        (run) => sum(this.weight, [run]),
        weight,
      );
      // Of the places a run is written in, the one its order gives comes first.
      const runs = [...line, ...any];
      const [said, written, slips] = this.laid(form, runs);
      x = {
        id,
        fact,
        raw,
        form,
        index,
        followed: fact === undefined
          ? raw.subarray(0, 0)
          : offsetCanon(ctx, read(ctx, fact, cap)),
        weight,
        said,
        written,
        line,
        runs,
        slips,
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
    weight = new Weights(this.ctx, form),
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
    // The same of what those leave of the form, all of it or most of what a part
    // says (` of France`), where the question says it besides (`France, …`).
    const found = [...line, ...any];
    const left = unexplainedSpans(
      form.length,
      unionSpans(found.map((r) => r.form)),
    );
    const free = unexplainedSpans(
      asked.length,
      unionSpans(found.map((r) => r.asked)),
    );
    const parts = unexplainedSpans(
      form.length,
      unionSpans(found.filter(long).map((r) => r.form)),
    );
    for (const r of stretches) {
      if (long(r)) continue;
      const by = r.asked[0] - r.form[0], here = clipped([r.form], left);
      if (
        here.length > 0 &&
        here.every(([s, e]) =>
          free.some(([a, b]) => a <= s + by && e + by <= b)
        ) &&
        (left.some(([s, e]) => r.form[0] <= s && e <= r.form[1]) ||
          parts.some((part) =>
            new Balance(
              weight,
              clipped(here, [part]),
              clipped([part], unexplainedSpans(form.length, here)),
            ).past() > 0
          ))
      ) any.push(r);
    }
    return [any, line];
  }

  /** What a form and the question say of each other: their runs, and where one
   *  gives the place, what stands there in both, down to the least gram of the
   *  fold: a slip takes with it every window it falls in, and none of the bytes
   *  beside it. */
  private laid(
    form: Uint8Array,
    runs: readonly Run[],
  ): [Span[], Span[], Run[]] {
    const { asked } = this;
    const said = unionSpans(runs.map((r) => r.form));
    // Of what the question writes more than once, a form says what it does.
    let told: Span[] = [];
    const once = runs.filter((r) => {
      const isNew =
        clipped([r.form], unexplainedSpans(form.length, told)).length > 0;
      if (isNew) told = unionSpans([...told, r.form]);
      return isNew;
    });
    const more: Run[] = [];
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
            more.push({ form: [i, e], asked: [i + by, e + by] });
          }
        }
      }
    }
    return [
      unionSpans([...said, ...more.map((r) => r.form)]),
      unionSpans([...once, ...more].map((r) => r.asked)),
      more,
    ];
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
          const there = (of: readonly Span[]) =>
            clipped(
              of.map(([s, e]) => [Math.max(0, s + by), Math.max(0, e + by)]),
              free,
            );
          // Its own bytes in another order, less than a window of them, are its
          // damage and nothing else.
          return length < this.W && sameBytes(form, left, asked, there(left))
            ? 0
            : sum(weight, there([gap]));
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
    let owns = this.owns.get(proposed);
    if (owns === undefined) this.owns.set(proposed, owns = new Map());
    let own = owns.get(x.id);
    if (own !== undefined) return own;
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
    own = mine.length === 0 ? all(x) : unionSpans(mine);
    owns.set(x.id, own);
    return own;
  }

  /** Whether a form writes all of the question but damage. */
  private isPieceOf(x: Experience): boolean {
    return this.isWhole(
      this.asked,
      unionSpans([...x.written, ...this.joints(x.written)]),
    );
  }

  /** Whether all that the question writes of `x` is a piece of `y`, which it
   *  writes whole, in order and in one place: `Feel` is not asked in `I'm Sorry
   *  You Feel That Way`, and `red` is, in `red then circle`, whatever `red circle`
   *  leads to. */
  private isPartOf(x: Experience, y: Experience): boolean {
    if (
      x.form.length >= y.form.length || indexOf(y.form, x.form, 0) < 0 ||
      !this.isWhole(y.form, unionSpans(y.line.map((r) => r.form)))
    ) return false;
    const at = unionSpans(y.line.map((r) => r.asked), this.W - 1);
    return at.length === 1 &&
      clipped(x.written, unexplainedSpans(this.length, at)).length === 0;
  }

  /** What `x` says and `y` does not, of what is asked for. */
  private beside(x: Experience, y: Experience): Span[] {
    return unexplainedSpans(
      x.form.length,
      indexedSpans(x.form, y.index, this.W),
    );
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

  /** What a form is told of, not what it answers; all of it, where its fact says none. */
  private subject(x: Experience): Span[] {
    const told = this.told(x);
    return told.length > 0 ? told : all(x);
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

  // ── THE JUDGEMENT ──────────────────────────────────────────────────────────────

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
    let known = this.judged.get(proposed);
    if (known === undefined) this.judged.set(proposed, known = new Map());
    let by = known.get(id);
    if (by === undefined) {
      by = this.isDenied(id) ? id : this.contested(id, proposed);
      known.set(id, by);
    }
    return by;
  }

  /** A stretch says no more of a form than the question it is cut from: what that
   *  one writes in place of a part of it is no less there, unless a premise
   *  answered it, and one of another thing there is of another thing here.  Past a
   *  premise so is one the question leaves a part of what it is about out of. */
  isDenied(id: number): boolean {
    const { within } = this;
    if (within === undefined) return false;
    const whole = within.at(id);
    return within.answered === null && within.replaces(id) ||
      whole !== null && within.speaksOf(whole, within.proposed) !== null ||
      this.isToldElsewhere(id) ||
      within.ofAnother(id, within.proposed) ||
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
    const by = this.speaksOf(x, proposed);
    if (by !== null) return by;
    const told = this.toldBy(proposed);
    const whole = this.writesAll(id), rivals = this.rivals(x, proposed);
    // Of two the question puts nothing in the place of, it asks the one it writes
    // but for damage.
    const theirs = rivals.find((y) =>
      this.isPartOf(x, y) || !this.tells(
        x,
        this.beside(x, y),
        (own) => stands(own) || own.put === 0 && whole && !this.writesAll(y.id),
      )
    );
    if (theirs !== undefined) return theirs.id;
    // What better readings explain is no evidence of this one: pieces of two
    // questions make up a third form that neither of them is.  Than one the
    // question writes but for damage, only another such is better; and none written
    // whole inside what this one explains (`red`, beside `red circle`).
    const besides = unexplainedSpans(this.length, x.written);
    const better = rivals.filter((y) =>
      (!whole || this.writesAll(y.id)) &&
      !(this.full(y.id) && clipped(y.written, besides).length === 0) &&
      this.touches(y, proposed) &&
      this.inOrder(y) > this.inOrder(x)
    );
    const lines = (of: readonly Experience[]) =>
      of.flatMap((y) => y.line.map((r) => r.asked));
    const free = unexplainedSpans(this.length, lines(better));
    // What is told already fills the place a form leaves, where the question asks
    // it in words no better reading has; by itself it asks nothing.
    const isUntold = (r: Run) => told.of(r.asked) === null;
    const asks = clipped(x.line.filter(isUntold).map((r) => r.asked), free);
    const [line, runs] = [x.line, [...x.runs, ...x.slips]].map((of) =>
      asks.length > 0 ? of : of.filter(isUntold)
    );
    const mine = runs.flatMap(({ asked, form }) =>
      clipped([asked], free).map(([s, e]): Run => ({
        asked: [s, e],
        form: [s - asked[0] + form[0], e - asked[0] + form[0]],
      }))
    );
    const as = (runs: readonly Run[], said: Span[]): Experience => ({
      ...x,
      said,
      put: this.putIn(x.form, runs, said, lines([x, ...better])),
    });
    const own = [...mine, ...x.slips].map((r) => r.form);
    const lent = line.map((r) => r.form);
    const left = as(x.line, unionSpans([...lent, ...own]));
    const its = this.balance(
      left,
      clipped(this.ownOf(x, proposed), [
        ...unionSpans(mine.map((r) => r.form)),
        ...unexplainedSpans(x.form.length, left.said),
      ]),
    );
    // What better readings write too is lent to this one, as one relation is asked of N
    // things; but where the question writes another in its place, beside what is this
    // one's own, it is asked of theirs alone.
    const frame = unexplainedSpans(x.form.length, this.subject(x));
    const alone = as(mine, unionSpans([...clipped(lent, frame), ...own]));
    // Nor of a thing only their words name, where another stands in its place.
    const borrows = !this.isPutFor(x) &&
      [left, alone].some((of) => this.isPutFor(of));
    if (better.length > 0 && (!stands(its) || borrows)) return better[0].id;
    // One nobody proposed is a rival all the same: of a form the question leaves
    // a part of out, no other experience says together what it says.
    return whole || this.quotes(id) ? null : id;
  }

  /** What the question tells already, of the forms `proposed` for it; a stretch,
   *  what the question it is cut from tells there. */
  toldBy(proposed: readonly number[]): Told {
    let told = this.tellings.get(proposed);
    if (told === undefined) {
      const { asked, within, W } = this;
      // A stretch is a view of its question, so it knows its place there; the
      // same stretch in other words has none.
      told = within?.question.buffer !== this.question.buffer
        ? Told.by(
          asked,
          [...new Set(proposed)].flatMap((id) => {
            const x = this.at(id);
            return x === null ? [] : {
              id,
              asked: this.writesAll(id) ? x.written : [],
              fact: x.followed,
            };
          }),
          twoQuanta(W),
        )
        : within.toldBy(within.proposed)
          .in(
            this.question.byteOffset - within.question.byteOffset,
            asked.length,
          );
      this.tellings.set(proposed, told);
    }
    return told;
  }

  /** The form the question speaks of `x` for, where it asks nothing by it: every
   *  place it writes `x` in is a piece of a fact it tells, or where a form it asks
   *  has what such a fact names. */
  private speaksOf(x: Experience, proposed: readonly number[]): number | null {
    const told = this.toldBy(proposed);
    if (told.isEmpty) return null;
    const places = this.full(x.id)
      ? placesIn(this.asked, x.form)
      : x.runs.map((r) => r.asked);
    const by = places.map((at) => told.of(at));
    const open = places.filter((_, i) => by[i] === null);
    if (open.length === 0) return by[0];
    if (!this.full(x.id)) return null;
    return proposed.find((id) => {
      const y = this.at(id);
      if (y === null || this.full(id) || !this.writesAll(id)) return false;
      const [from, to] = this.reach([id]);
      return y.runs.some((r) => told.of(r.asked) !== null) &&
        open.every((at) =>
          from <= at[0] && at[1] <= to &&
          spanBytes(clipped([at], y.line.map((r) => r.asked))) < this.W
        ) && this.asks(id, proposed);
    }) ?? null;
  }

  /** Whether the question this is cut from tells a form as a fact, and this
   *  writes but a piece of it. */
  isToldElsewhere(id: number): boolean {
    const { within } = this, x = within?.at(id);
    if (within === undefined || !x || this.full(id)) return false;
    const told = within.toldBy(within.proposed);
    return placesIn(within.asked, x.form).some((at) => told.isFact(at));
  }

  /** From where to where the question writes the forms `ids`, each in its order;
   *  nowhere, where it writes none. */
  private reach(ids: readonly number[]): Span {
    const line = ids.flatMap((id) =>
      (this.at(id)?.line ?? []).map((r) => r.asked)
    );
    return line.length === 0 ? [0, 0] : [
      Math.min(...line.map(([s]) => s)),
      Math.max(...line.map(([, e]) => e)),
    ];
  }

  /** Where the question opens again as a form it writes all of does, past where it
   *  asks that one: each such place, of N, asks of a thing of its own, known or not. */
  private reopens(id: number): Span[] {
    const x = this.at(id);
    if (x === null || !this.writesAll(id)) return [];
    const own = this.reach([id]);
    const opens = x.runs.filter(({ form: [s, e] }) =>
      s === 0 && e >= twoQuanta(this.W)
    );
    return opens.some(({ asked }) => meets(asked, own))
      ? opens.filter(({ asked, form }) =>
        form[1] < x.form.length && !meets(asked, own)
      ).map(({ asked }) => asked)
      : [];
  }

  /** How well the question, read in one order, is a form: what it says of it, less
   *  what it leaves out and what it says in between. */
  private inOrder(x: Experience): number {
    const { said, silent } = this.balance(
      x,
      all(x),
      { said: x.line.map((r) => r.form), put: x.put },
    );
    const between = clipped(
      [this.reach([x.id])],
      unexplainedSpans(this.length, x.line.map((r) => r.asked)),
    );
    return said - silent - sum(this.weight, between);
  }

  /** Whether the question asks a form. */
  asks(id: number, proposed: readonly number[]): boolean {
    return this.against(id, proposed) === null;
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
    return clipped(
      this.subject(x),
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
      const around = whole ? replaced : this.saidBy(x, other, y, LEAST);
      // Damage is less than a window, and writes no other thing, whole or with
      // what stands on both sides of it, where the fact repeats its own, if it
      // repeats any.
      return spanBytes(replaced) >= this.W ||
        clipped(around, repeats).length > 0;
    });
  }

  /** Those of the `parts` of a form the question leaves out that it writes another
   *  thing in the place of, and where it writes that. */
  private exchanged(x: Experience, parts: readonly Span[]): Displaced[] {
    const free = unexplainedSpans(this.length, x.written);
    const at = ([s, e]: Span, from: number, to = from): Span => [
      Math.max(0, s + from),
      Math.max(0, e + to),
    ];
    return parts.filter((part) => this.isReplaced(x, [part])).map((part) => {
      const gap = this.gapAt(x.form, x.runs, part);
      const places = placesOf(x.runs, gap), [before, after] = places;
      const there = places.map((by) => at(part, by));
      if (after !== undefined) there.push(at(gap, before, after));
      return { part, put: there.flatMap((span) => clipped([span], free)) };
    });
  }

  /** The parts of `x` in whose place the question writes what `y` says there, and
   *  `round` bytes of it on both sides, where `y` does not open or close: all that
   *  is there, or a window where it writes all of `y`. */
  private saidBy(
    x: Experience,
    exchanges: readonly Displaced[],
    y: Experience,
    round = 0,
  ): Span[] {
    const whole = this.full(y.id);
    const its = y.runs.filter(({ asked }) =>
      whole || spanBytes(clipped([asked], x.written)) >= this.W
    ).map(({ asked: [a, b], form: [s, e] }): Span => [
      s === 0 ? a : a + round,
      e === y.form.length ? b : b - round,
    ]);
    return exchanges.filter(({ put }) =>
      put.some(([s, e]) => {
        const least = whole ? Math.min(this.W, e - s) : e - s;
        return its.some((run) => spanBytes(clipped([run], [[s, e]])) >= least);
      })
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
   *  owed: `What is · ?` stands around anything, and no fact says it.  What stands
   *  past where the candidate answers another question, `elsewhere`, is asked there. */
  owes(
    ids: readonly number[],
    answer: Uint8Array,
    accounted: readonly Span[],
    proposed: readonly number[],
    elsewhere: readonly Span[] = [],
  ): boolean {
    const { asked, ctx, question, W } = this;
    const isOwed = (parts: readonly Span[], note: string): true => {
      ctx.trace?.step(
        "owes",
        [
          rItem(answer, "answer"),
          ...parts.map(([s, e]) =>
            rItem(question.subarray(s, e), "owed", undefined, [s, e])
          ),
        ],
        [],
        note,
      );
      return true;
    };
    const facts = new Set(ids.map((id) => this.at(id)?.fact));
    // What another form it asks explains is a question of its own.
    const others = proposed.filter((id) =>
      !facts.has(this.at(id)?.fact) && this.asks(id, proposed)
    );
    const again = ids.flatMap((id) => this.reopens(id));
    const known = unionSpans([
      ...accounted,
      ...others.flatMap((id) => this.at(id)!.written),
      // How others are asked what is told alike is how this is asked too.
      ...proposed.filter((id) => ids.some((mine) => this.alike(mine, id)))
        .flatMap((id) => this.spans(id)),
      ...ids.flatMap((id) => this.spans(id)),
      ...again,
      ...[answer, ...ids.map((id) => this.at(id)?.followed ?? answer)]
        .flatMap((by) => this.runs(asked, offsetCanon(ctx, by))[0])
        .map((r) => r.asked),
    ]);
    // A form alone, that the question only names in less than two windows, is
    // where it starts, unless the one this is a stretch of asks it.
    const [only, ...more] = ids.flatMap((id) => this.at(id) ?? []);
    const whole = this.within;
    if (
      only !== undefined && more.length === 0 &&
      !whole?.asks(only.id, whole.proposed)
    ) {
      const own = this.balance(only, this.ownOf(only, proposed));
      if (
        own.past() <= 0 && !this.isPieceOf(only) && !this.answersItself(only) &&
        spanBytes(clipped(this.told(only), only.said)) < twoQuanta(W)
      ) {
        return isOwed(
          unexplainedSpans(asked.length, this.spans(only.id)),
          "the question only names what this was read off: it starts there",
        );
      }
    }
    // What stands past another form it asks is asked of that one, from wherever
    // these are written; less than two windows of a form are chance, and ask
    // nothing.  What another leads to, and the question tells already, is no
    // question of its own, and all that is left is asked past it.
    const at = this.reach(ids);
    const reaches = [
      ...elsewhere,
      ...ids.some((id) => others.some((other) => this.at(other)?.fact === id))
        ? []
        : others.map((id) => this.reach([id]))
          .filter((reach) => spanBytes([reach]) >= twoQuanta(W)),
    ];
    const places = [
      at,
      ...ids.flatMap((id) => placesIn(asked, this.at(id)?.form ?? asked)),
    ];
    // What stands past where it opens again is asked from there on.
    const isOfNext = (s: number): boolean => {
      const from = Math.max(...again.map(([a]) => a <= s ? a : -1));
      return from >= 0 && !places.some(([a]) => from < a && a <= s);
    };
    const past = unexplainedSpans(asked.length, known).filter(([s, e]) =>
      !isOfNext(s) && (at[1] === at[0] ||
        places.some(([a, b]) =>
          !reaches.some(([from, to]) =>
            e <= from && to <= a || b <= from && to <= s
          )
        ))
    );
    // Of several things told of a form, which one it asks for is owed, where it
    // goes on past the form and names none.
    if (
      only !== undefined && more.length === 0 && ctx._edgeAsked !== null &&
      ctx.store.nextFirst(only.id, 2).length > 1 &&
      past.some(([s, e]) => e - s >= twoQuanta(W)) &&
      namedContinuations(ctx, only.id, ctx._edgeAsked) === null
    ) {
      return isOwed(
        past,
        "several things are told of this form, and the question names none",
      );
    }
    // What stands round the forms asks something of them, where the memory holds
    // more than one part of it (one alone may be an address, and what any question
    // writes parts none in two) and it says more than they leave unsaid, which it
    // would else be another way to say.  Between two it is how the second is asked,
    // or, in less than two windows, joins them.
    const isRound = ([s, e]: Span): boolean =>
      at[1] > at[0] && (e <= at[0] || s >= at[1]);
    const held = past.filter((part) =>
      this.isHeld(part) && (isRound(part) || spanBytes([part]) >= twoQuanta(W))
    );
    const parts = held.filter(([s], i) => {
      if (i === 0) return true;
      const before = held[i - 1][1];
      return places.some(([a, b]) => b > a && before <= a && b <= s) ||
        !framing(ctx, question.subarray(before, s));
    });
    const round = held.filter(isRound);
    const unsaid = ids.flatMap((id) => {
      const x = this.at(id);
      return x === null ? [] : this.balance(x, all(x)).silent;
    });
    if (
      parts.length > 1 &&
      sum(this.weight, round) > unsaid.reduce((a, b) => a + b, 0)
    ) return isOwed(held, "the question asks more of it than it leaves unsaid");
    // What is left is a question too, and says of a form what any other does.
    const left = past.map((part) =>
      new Held(ctx, this.question.subarray(...part))
    );
    const asker = proposed.find((id) => {
      const y = this.at(id);
      if (y === null || y.fact === undefined || facts.has(y.fact)) return false;
      // What it asks of stands where it writes its own: here, in another form.
      const [from, to] = this.reach([id]);
      const holds = ([s, e]: Span) => from <= s && e <= to;
      if (!holds(at) && reaches.some(holds)) return false;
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
    });
    if (asker !== undefined) {
      return isOwed(
        past,
        "what is left is how another experience asks of its own thing",
      );
    }
    return this.goesOn(proposed, past) &&
      isOwed(past, "what is left is what another instance goes on to");
  }

  /** Whether another instance of the question, past what it leads to, goes on to
   *  what `left` of it says: what the walk would take a step by. */
  private goesOn(proposed: readonly number[], left: readonly Span[]): boolean {
    const { ctx, ctx: { store }, W } = this;
    // What any question writes asks for nothing.
    const parts = left.filter((part) =>
      spanBytes([part]) >= twoQuanta(W) &&
      !framing(ctx, this.question.subarray(...part))
    );
    if (parts.length === 0) return false;
    return proposed.some((id) => {
      const fact = this.at(id)?.fact;
      if (fact === undefined || !store.hasNext(fact)) return false;
      const steps = store.nextFirst(fact, chainReach(W));
      return steps.some((to) =>
        this.pays(read(ctx, to, phraseCap(this.length, W)), parts)
      ) && this.isAnother(id, proposed);
    });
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

  /** Whether a step that says `said` pays what is owed past `told`. */
  tellsPast(
    said: Uint8Array,
    told: readonly Uint8Array[],
    accounted: readonly Span[],
  ): boolean {
    const { ctx, asked } = this;
    const by = (b: Uint8Array) => this.shared(asked, offsetCanon(ctx, b));
    return this.pays(
      said,
      unexplainedSpans(asked.length, [...accounted, ...told.flatMap(by)]),
    );
  }

  /** Whether what `said` says is most of what a part of the question says that the
   *  memory holds, two windows at least: what it never met no step could say. */
  private pays(said: Uint8Array, parts: readonly Span[]): boolean {
    const { asked, ctx, weight, W } = this;
    const by = this.shared(asked, offsetCanon(ctx, said));
    return parts.some((part) => {
      const paid = clipped([part], by);
      return spanBytes(paid) >= twoQuanta(W) &&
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
