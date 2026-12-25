// held.ts — WHAT THE QUESTION HOLDS OF A STORED EXPERIENCE.
//
// Votes and vectors say where to look; whether the question SAYS a stored form
// is read here, on the bytes, by the fold's own inner product transported to
// wherever the two agree (kernel.ts, `holding`).  An experience is a form and
// what followed it.  Everything is read under the response's equivalence.

import {
  bytesEqual,
  concat2,
  indexOf,
  sameBytes,
  sharedEnds,
} from "../bytes.js";
import { dominates, phraseCap, reachByScale, twoQuanta } from "../geometry.js";
import { type Content, contentOf, holding, placed, total } from "../kernel.js";
import {
  clipped,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import { windowIndex, witness } from "./evidence.js";
import { alignRuns, orderedRuns } from "./match.js";
import { windowIds } from "./canonical.js";
import { read } from "./primitives.js";
import {
  corpusN,
  edgeAncestors,
  framing,
  hubBound,
  isDamaged,
  isKnown,
  offsetCanon,
} from "./traverse.js";
import type { MindContext } from "./types.js";

interface Experience {
  id: number;
  /** The form's own bytes and what followed, before the equivalence. */
  raw: Uint8Array;
  form: Uint8Array;
  followed: Uint8Array;
  /** The form alone, and the form with what followed it. */
  contents: readonly Content[];
  explained?: number;
  runs?: ReturnType<typeof orderedRuns>;
  standing?: Standing;
}

/** The runs the question shares in order with what an experience `said`, and the
 *  stretch `said[from, to)` they reach over. */
interface Standing {
  said: Uint8Array;
  spans: Span[];
  from: number;
  to: number;
}

/** One question's reading of the experiences proposed to it. */
export class Held {
  private readonly asked: Uint8Array;
  private readonly content: Content;
  private readonly seen = new Map<number, Experience | null>();
  /** What {@link names} read, for each list of proposals. */
  private readonly told = new Map<
    readonly number[],
    Map<number, boolean | null>
  >();

  constructor(
    private readonly ctx: MindContext,
    private readonly question: Uint8Array,
  ) {
    this.asked = offsetCanon(ctx, question);
    this.content = contentOf(this.asked);
  }

  /** The experience of `id`, or null when its form is longer than W² questions:
   *  a stretch that short names no form (bounded-reads.md). */
  private at(id: number): Experience | null {
    let x = this.seen.get(id);
    if (x !== undefined) return x;
    const { ctx } = this;
    if (ctx.meter) ctx.meter.formsHeld++;
    const W = ctx.space.maxGroup;
    const cap = phraseCap(phraseCap(this.asked.length, W), W);
    const raw = read(ctx, id, cap + 1);
    if (raw.length === 0 || raw.length > cap) x = null;
    else {
      const [next] = ctx.store.nextFirst(id, 1);
      const form = offsetCanon(ctx, raw);
      const after = next === undefined
        ? raw.subarray(0, 0)
        : read(ctx, next, cap);
      const followed = offsetCanon(ctx, after);
      x = {
        id,
        raw: concat2(raw, after),
        form,
        followed,
        contents: followed.length === 0
          ? [contentOf(form)]
          : [contentOf(form), contentOf(concat2(form, followed))],
      };
    }
    this.seen.set(id, x);
    return x;
  }

  /** The runs the question and the form share in order. */
  private runs(x: Experience): ReturnType<typeof orderedRuns> {
    return x.runs ??= orderedRuns(this.ctx, this.asked, x.form);
  }

  /** Whether the question writes more than a window of the form, or all of it:
   *  one window alone is another's as often as its own (`Tell me`, of
   *  `Tellson`). */
  private comesTo(x: Experience): boolean {
    const all = x.form.length;
    const lost = spanBytes(unexplainedSpans(all, this.kept(x, [0, all])));
    return lost === 0 || all - lost > this.ctx.space.maxGroup;
  }

  /** THE ONE LAW BY WHICH THE QUESTION IS SAID TO HOLD A STORED EXPERIENCE: it
   *  holds what tells `x` from every other reading `y`, and writes nothing else
   *  in its place ({@link rewrites}).
   *
   *  Where it stands on the form, that is read to the byte: it writes most of it,
   *  in whatever order, and what it writes beside is no evidence for a rival
   *  ({@link tells}).  Where it holds only a stretch `z` of a longer experience,
   *  the kernel weighs it: of what tells `z` from `y`, the question `q` holds
   *  what the tolerated damage would leave at each scale ({@link reachByScale}),
   *  `z²` being `z`'s own magnitude:
   *
   *      H(q,x) − H(q,y) ≥ Σₘ reachₘ · (z² − H(z,y))ₘ      with no rival,  y = 0
   *
   *  What the two share — an opening every form has, a template, chance — stands
   *  on both sides and tells little.  A near twin is the ambiguity: where the
   *  question lacks exactly what tells the two apart, it names neither; and a
   *  stretch the rival writes too, or that is every form's, names `x` only when
   *  it is all of it.  A topic beside another (`exact`) stands on the form
   *  only by all of what tells it: half of a form that names nothing is as much
   *  of another's.  Returns the spans the reading stands on, or null. */
  holds(
    id: number,
    proposed: readonly number[],
    exact = false,
  ): Span[] | null {
    const { ctx } = this;
    const x = this.at(id);
    // Below one window the same bytes are no evidence.
    if (x === null || x.form.length < ctx.space.maxGroup) return null;
    const reach = reachByScale(ctx.space.maxGroup);
    const most = (c: Content, e: Experience): number[] =>
      e.contents.map((d) => holding(c, d))
        .reduce((a, b) => total(b) > total(a) ? b : a);
    const { spans, from, to, said } = this.stands(x);
    const rivals = [...this.rivals(id, x, proposed)];
    if (this.rewrites(x, rivals)) return null;
    if (
      this.comesTo(x) && this.tells(x, [0, x.form.length], rivals, exact)
    ) {
      return this.inPlace(x, 0).spans;
    }
    const stretch = said.subarray(from, to);
    const z = contentOf(stretch);
    const all = stretch.length >= x.form.length;
    const own = z.own, mass = total(own);
    if (mass <= 0 || (!all && framing(ctx, x.raw.subarray(from, to)))) {
      return null;
    }
    /** What the damage would leave of `z`, beside what a rival holds of it. */
    const owed = (rival: readonly number[]): number =>
      total(own.map((v, s) => reach[s] * (v / mass - rival[s])));
    const held = total(most(this.content, x));
    if (held < owed(own.map(() => 0))) return null;
    for (const y of rivals) {
      const shared = most(z, y);
      if (
        held - total(most(this.content, y)) < owed(shared) ||
        (!all && (indexOf(y.form, stretch, 0) >= 0 ||
          indexOf(y.followed, stretch, 0) >= 0))
      ) return null;
    }
    return spans;
  }

  /** The other readings of the question: the proposed forms that lead elsewhere,
   *  and what others led to.  A part of `x` is none. */
  private *rivals(
    id: number,
    x: Experience,
    proposed: readonly number[],
  ): Generator<Experience> {
    const { store } = this.ctx;
    const cap = hubBound(this.ctx);
    const leads = new Set(store.nextFirst(id, cap));
    for (const other of new Set(proposed)) {
      if (
        other === id || leads.has(other) ||
        (leads.size > 0 &&
          (store.hasNext(other)
            ? store.nextFirst(other, cap).some((n) => leads.has(n))
            : store.prevFirst(other, 1).length === 0))
      ) continue;
      const y = this.at(other);
      if (y !== null && indexOf(x.form, y.form, 0) < 0) yield y;
    }
  }

  /** How much of the question an experience explains: the magnitude the two
   *  share, wherever either stands in the other. */
  private explained(x: Experience): number {
    return x.explained ??= Math.max(
      ...x.contents.map((c) => total(placed(this.content, c))),
    );
  }

  /** The proposed form that explains most of the question — on a tie the one
   *  that leads somewhere, then the earlier proposed — among those about
   *  nothing the question writes otherwise; null when none explains any. */
  fullest(proposed: readonly number[]): number | null {
    const leads = (id: number): boolean => this.ctx.store.hasNext(id);
    const by = [...new Set(proposed)].map((id) => {
      const x = this.at(id);
      return { id, most: x === null ? 0 : this.explained(x) };
    }).filter(({ most }) => most > 0).sort((a, b) =>
      b.most - a.most || Number(leads(b.id)) - Number(leads(a.id))
    );
    return by.find(({ id }) => this.names(id, proposed) !== false)?.id ?? null;
  }

  /** WHAT THE EXPERIENCE IS ABOUT: the longest run its form and what followed it
   *  share, or the rest of a form that writes all of what followed.  True when
   *  the question writes most of it, unless another reading's form writes as
   *  much of it or what is written runs on into another's subject (`the hottest
   *  planet` is half `the hottest desert` and half `the largest planet`); false
   *  when it writes something else there; null when nothing is told: the damaged
   *  subject may be another's or the frame's, the question comes to none, or
   *  another form is about the same, or leads to more of this one than it does
   *  itself. */
  names(id: number, proposed: readonly number[]): boolean | null {
    let told = this.told.get(proposed);
    if (told === undefined) this.told.set(proposed, told = new Map());
    let named = told.get(id);
    if (named === undefined) told.set(id, named = this.isAbout(id, proposed));
    return named;
  }

  private isAbout(id: number, proposed: readonly number[]): boolean | null {
    const { ctx } = this;
    const x = this.at(id);
    const about = x === null ? null : this.subject(x);
    if (x === null || about === null || !this.comesTo(x)) return null;
    const [s, e] = about;
    const rivals = [...this.rivals(id, x, proposed)];
    for (const y of rivals) {
      const [from, to] = longestShared(ctx, x.form, y.followed);
      if (to - from > e - s) return null;
      const other = this.subject(y);
      if (
        other !== null &&
        bytesEqual(x.form.subarray(s, e), y.form.subarray(...other))
      ) return null;
    }
    if (framing(ctx, x.raw.subarray(s, e))) return null;
    const { whole, most, spans } = this.written(x);
    if (whole) {
      return rivals.some((y) => this.sameFrame(x, y, about)) ? null : true;
    }
    const { maxGroup: W } = ctx.space;
    // Or most of what tells the subject from every other reading of the
    // question: `rubber` of `rubber is`.
    const told = !most && this.tells(x, about, rivals);
    if (most || told) {
      if (this.rewrites(x, rivals)) return false;
      // A window or more in place of one the store tells of elsewhere is another
      // thing (`Peru` for `Japan`), neither damage nor another wording.
      if (
        this.instead(x, about).some(([part, own]) =>
          Math.min(part[1] - part[0], own[1] - own[0]) >= W &&
          this.toldElsewhere(id, x, own)
        )
      ) return false;
      const another = rivals.some((y) => {
        if (
          spans.every((part) =>
            indexOf(y.form, this.asked.subarray(...part), 0) >= 0
          )
        ) return true;
        const other = this.written(y);
        return other.most &&
          other.spans.some(([a, b]) =>
            spans.some(([c, d]) =>
              a <= d && c <= b && (b - d >= W || c - a >= W)
            )
          );
      });
      return another ? null : true;
    }
    // Where the form's own runs put the subject, the question holds something
    // else, or does not come to it.
    const runs = this.runs(x);
    if (runs.length === 0) return null;
    let from = 0, to = this.asked.length;
    for (const r of runs) {
      if (r.cs + (r.qe - r.qs) <= s) from = r.qe;
      if (r.cs >= e) to = Math.min(to, r.qs);
    }
    return spanBytes(clipped([[from, to]], this.beside(x))) < W ? null : false;
  }

  /** Whether the subject belongs to the frame the form shares with another: the
   *  other writes it too, the question writes more of what the two share, and
   *  nothing as long as evidence of what tells them apart (`opened` of `When was
   *  X opened?`).  A question that is a piece of the form asks for whatever the
   *  form says of it. */
  private sameFrame(x: Experience, y: Experience, [s, e]: Span): boolean {
    const { form } = x;
    if (
      indexOf(form, this.asked, 0) >= 0 ||
      indexOf(y.form, form.subarray(s, e), 0) < 0
    ) return false;
    const kept = this.keeps(x, [0, form.length]).map(({ form }) => form);
    const apart = this.apart(x, y, [0, form.length]);
    const shared = clipped(kept, unexplainedSpans(form.length, apart));
    return clipped(shared, [[0, s], [e, form.length]]).length > 0 &&
      scraps(clipped(apart, kept), this.ctx.space.maxGroup);
  }

  /** What the question writes that is none of the form's, wherever the form has
   *  it: a part only moved is no other thing. */
  private beside(x: Experience): Span[] {
    return unexplainedSpans(
      this.asked.length,
      alignRuns(this.ctx, this.asked, x.form)
        .map(({ qs, qe }): Span => [qs, qe]),
    );
  }

  /** How far into the form the question comes: where it stops, writing after the
   *  last part they share less than is ever known (`isKnown`), else all of it. */
  private ends(x: Experience): number {
    const { asked } = this, { form } = x;
    const last = this.runs(x).at(-1);
    return last === undefined ||
        asked[asked.length - 1] === form[form.length - 1] ||
        spanBytes(clipped([[last.qe, asked.length]], this.beside(x))) >=
          this.ctx.space.maxGroup - 1
      ? form.length
      : last.cs + last.qe - last.qs;
  }

  /** What the form has of what it shares in order with the question, to the
   *  byte, the question's own spans of it, and what stands between on either
   *  side.  A question that ends otherwise than the form leaves out its ending,
   *  past `least`. */
  private inPlace(x: Experience, least: number): {
    kept: Span[];
    spans: Span[];
    between: Array<{ asked: Span; form: Span }>;
  } {
    const { asked } = this, { form } = x;
    const kept: Span[] = [];
    const spans: Span[] = [];
    const between: Array<{ asked: Span; form: Span }> = [];
    const runs = this.runs(x);
    const close = asked[asked.length - 1] === form[form.length - 1]
      ? form.length
      : Math.max(least, ...runs.map(({ qs, qe, cs }) => cs + qe - qs));
    let q = 0, c = 0;
    for (
      const r of [...runs, { qs: asked.length, qe: asked.length, cs: close }]
    ) {
      const gap = asked.subarray(q, r.qs);
      const [a, b] = sharedEnds(gap, form.subarray(c, r.cs));
      const put: Span = [q + a, r.qs - b], own: Span = [c + a, r.cs - b];
      // Its own bytes in another order are nothing else.
      if (!sameBytes(asked.subarray(...put), form.subarray(...own))) {
        between.push({ asked: put, form: own });
      }
      kept.push([c, c + a]);
      // The byte two parts meet at is each one's.
      const meets = r.qe > r.qs;
      spans.push(
        [q, q + (meets ? sharedEnds(gap, form.subarray(c))[0] : a)],
        [r.qs - (meets ? sharedEnds(gap, form.subarray(0, r.cs))[1] : b), r.qe],
      );
      [q, c] = [r.qe, r.cs + r.qe - r.qs];
      kept.push([r.cs - b, c]);
    }
    return { kept, spans: spans.filter(([s, e]) => e > s), between };
  }

  /** Whether the question writes, in whatever order, most of what tells the
   *  form's `part` from every rival, or `all` of it: the whole part, with none.
   *  What the answer restates, and the question ends before saying, is what it
   *  asks for (`What is the kettle made of?`, of `The kettle is made of
   *  copper`).  A form that only says what a rival led to is told from it by
   *  nothing. */
  private tells(
    x: Experience,
    part: Span,
    rivals: readonly Experience[],
    all = false,
  ): boolean {
    const end = this.ends(x);
    if (this.restated(x)[1] > end) {
      part = [part[0], Math.max(part[0], Math.min(part[1], end))];
    }
    const lost = unexplainedSpans(x.form.length, this.kept(x, part));
    const most = (of: readonly Span[]): boolean => {
      const gone = spanBytes(clipped(of, lost));
      const size = spanBytes(of);
      return all ? gone === 0 : dominates(size - gone, size);
    };
    return rivals.length === 0 ? most([part]) : rivals.every((y) => {
      if (indexOf(y.followed, x.form, 0) >= 0) return false;
      const told = this.apart(x, y, part);
      return told.length > 0 ? most(told) : this.leavesOut(y, x);
    });
  }

  /** Whether the question leaves out most of what `y` writes more than `x`, all
   *  of which `y` writes too: only that tells the two apart.  It leaves out what
   *  it writes both sides of; what it ends before it says nothing of. */
  private leavesOut(y: Experience, x: Experience): boolean {
    const end = y.form.length;
    const more = this.apart(y, x, [0, end]);
    const lost = unexplainedSpans(end, this.kept(y, [0, end]));
    const passed = lost.filter(([a, b]) =>
      more.some(([s, e]) => (a >= s || s === 0) && (b <= e || e === end))
    );
    return dominates(spanBytes(clipped(more, passed)), spanBytes(more));
  }

  /** What of the form's `part` the other form does not write. */
  private apart(x: Experience, y: Experience, part: Span): Span[] {
    const shared = alignRuns(this.ctx, x.form, y.form)
      .map(({ qs, qe }): Span => [qs, qe]);
    return clipped(unexplainedSpans(x.form.length, shared), [part]);
  }

  /** What the question writes of the form in its place, and of its `part` in
   *  whatever order. */
  private kept(x: Experience, part: Span): Span[] {
    return [
      ...this.inPlace(x, 0).kept,
      ...this.keeps(x, part).map(({ form }) => form),
    ];
  }

  /** Where the question writes the form's `part`, in whatever order, and what it
   *  writes of it there.  What stands in its place for the rest of the form is
   *  that and no more: the `ko` of `kakom godu` is none of `Pskov`. */
  private keeps(
    x: Experience,
    [s, e]: Span,
  ): Array<{ asked: Span; form: Span }> {
    const { ctx, asked } = this;
    const spent = this.runs(x).flatMap(({ qs, qe, cs }) =>
      clipped([[cs, cs + qe - qs]], [[0, s], [e, x.form.length]])
        .map(([a, b]): Span => [qs + a - cs, qs + b - cs])
    );
    const part = x.form.subarray(s, e);
    return unexplainedSpans(asked.length, spent).flatMap((left) =>
      alignRuns(ctx, asked, part, left)
        .map(({ qs, qe, cs }) => ({
          asked: [qs, qe] as Span,
          form: [s + cs, s + cs + qe - qs] as Span,
        }))
    );
  }

  /** WHETHER THE QUESTION WRITES ANOTHER THING IN THE FORM'S PLACE.  Damage
   *  leaves most of what tells the subject from a rival, and most of what stands
   *  there is still the form's.  Another thing put there leaves a frame the
   *  rival has too, and between its pieces as much of its own as it keeps of
   *  that, or as little of that as it takes away.  Where the question writes
   *  nothing of its own it only leaves out, and a question that stands on what
   *  followed the form need not write the form. */
  private rewrites(x: Experience, rivals: readonly Experience[]): boolean {
    const { form } = x;
    const about = this.subject(x);
    if (this.stands(x).said !== form) return false;
    if (this.takes(x, rivals)) return true;
    if (about === null) return false;
    const { whole } = this.written(x);
    const beside = this.beside(x);
    const replaces = (y: Experience, part: Span): boolean => {
      const { kept, between } = this.inPlace(
        x,
        Math.min(part[1], this.ends(x)),
      );
      // The part may be written in whatever order.
      const lost = unexplainedSpans(form.length, [
        ...kept,
        ...this.keeps(x, part).map(({ form }) => form),
      ]);
      const told = this.apart(x, y, part);
      const apart = this.apart(x, y, [0, form.length]);
      const [s, e] = longest(
        clipped(kept, unexplainedSpans(form.length, apart)),
      );
      if (e - s < this.ctx.space.maxGroup) return false;
      const gone = spanBytes(clipped(told, lost));
      let put = 0, replaced = false;
      for (const { asked, form } of between) {
        const own = spanBytes(clipped([asked], beside));
        const here = clipped(told, [form]);
        if (own === 0 || here.length === 0) continue;
        replaced ||= clipped(here, lost).length > 0;
        if (dominates(form[1] - form[0], own)) put += own;
      }
      return replaced && Math.max(gone, put) >= spanBytes(told) - gone;
    };
    // A subject written in full that the rival's form writes too is the frame's,
    // and the rest of the form tells the two apart.
    return rivals.some((y) =>
      !whole
        ? replaces(y, about)
        : indexOf(y.form, form.subarray(...about), 0) >= 0 &&
          replaces(y, [0, form.length])
    );
  }

  /** Whether what the question writes in the form's place belongs to a rival it
   *  writes in full: it is that one's, not the form's damaged (`order 1077`
   *  beside `current status of order 1042`). */
  private takes(x: Experience, rivals: readonly Experience[]): boolean {
    const { asked, ctx: { space: { maxGroup: W } } } = this;
    const whole = rivals.flatMap((y): Span[] => {
      const at = y.form.length < W ? -1 : indexOf(asked, y.form, 0);
      return at < 0 ? [] : [[at, at + y.form.length]];
    });
    return whole.length > 0 &&
      this.inPlace(x, x.form.length).between.some(({ asked: [a, b], form }) =>
        b > a && form[1] > form[0] && whole.some(([s, e]) => s <= a && b <= e)
      );
  }

  /** Where the form says what it is about; null when it does not.  A form that
   *  writes all of what followed (`rubber is elastic`, `elastic`) says it of the
   *  rest. */
  private subject(x: Experience): Span | null {
    const said = this.restated(x);
    const [s, e] = said;
    const about = e > s && e - s === x.followed.length
      ? longest(unexplainedSpans(x.form.length, [said]))
      : said;
    return about[1] > about[0] ? about : null;
  }

  /** What of the form is said again by what followed it: all of what followed,
   *  or the longest run the two share. */
  private restated(x: Experience): Span {
    const { form, followed } = x;
    const at = followed.length === 0 ? -1 : indexOf(form, followed, 0);
    return at < 0
      ? longestShared(this.ctx, form, followed)
      : [at, at + followed.length];
  }

  /** WHAT THE QUESTION WRITES OF WHAT THE EXPERIENCE IS ABOUT, in whatever
   *  order: `whole` as it stands, or `most` of it.  Naming part of a thing
   *  (`Newton`) is coverage, not damage: the reach bar does not price it. */
  private written(
    x: Experience,
  ): { whole: boolean; most: boolean; spans: Span[] } {
    const about = this.subject(x);
    if (about === null) return { whole: false, most: false, spans: [] };
    const said = x.form.subarray(...about);
    const at = indexOf(this.asked, said, 0);
    if (at >= 0) {
      return { whole: true, most: true, spans: [[at, at + said.length]] };
    }
    const kept = this.keeps(x, about);
    const spans = kept.map(({ asked }) => asked);
    const has = spanBytes(unionSpans(kept.map(({ form }) => form)));
    return {
      whole: false,
      most: dominates(has, said.length),
      spans,
    };
  }

  /** What the question writes between two parts of the form, or after the last,
   *  and the piece of the form's `[s, e)` it stands in place of. */
  private instead(x: Experience, part: Span): Array<[Span, Span]> {
    const from = this.runs(x)[0]?.qe ?? 0;
    return this.inPlace(x, x.form.length).between
      .filter(({ asked: [a, b], form }) =>
        a >= from && b > a && clipped([form], [part]).length > 0
      )
      .map(({ asked, form }) => [asked, form]);
  }

  /** Whether the question writes something else where the form writes a piece:
   *  not that piece damaged ({@link isDamaged}), unless it is something the
   *  store knows. */
  replaces(id: number): boolean {
    const x = this.at(id);
    return x !== null &&
      this.inPlace(x, x.form.length).between.some(({ asked, form }) =>
        asked[1] > asked[0] && form[1] > form[0] &&
        (!isDamaged(this.ctx, x.raw, form, asked) ||
          isKnown(this.ctx, this.question, asked))
      );
  }

  /** Whether one of the forms `ids` asks something of the `answer`: it writes it
   *  whole, and leads to what it does not say itself (`Where was Mira Osk
   *  born?`, of `Mira Osk`). */
  goesOnFrom(ids: readonly number[], answer: Uint8Array): boolean {
    const said = offsetCanon(this.ctx, answer);
    return ids.some((id) => {
      const x = this.at(id);
      return x !== null && x.followed.length > 0 &&
        indexOf(x.form, said, 0) >= 0 && indexOf(x.form, x.followed, 0) < 0;
    });
  }

  /** Whether what the question writes something else in place of is another
   *  thing in each of the forms `ids`: no piece of it is the same in them all.
   *  Two wordings of one question (`the boiling point of water`, `… of pure
   *  water`) say nothing of the freezing point. */
  vary(ids: readonly number[]): boolean {
    const replaced = ids.map((id) => {
      const x = this.at(id);
      return x === null ? [] : this.inPlace(x, x.form.length).between
        .filter(({ asked: [a, b], form: [s, e] }) => b > a && e > s)
        .map(({ form }) => x.form.subarray(...form));
    });
    const { maxGroup: W } = this.ctx.space;
    return !replaced.flat().some((piece) =>
      replaced.every((own) =>
        own.some((other) =>
          bytesEqual(piece, other) ||
          (piece.length >= W && indexOf(other, piece, 0) >= 0)
        )
      )
    );
  }

  /** Whether one other form holds every window of a part of `x`'s form. */
  private toldElsewhere(id: number, x: Experience, [s, e]: Span): boolean {
    const { ctx, ctx: { space: { maxGroup: W } } } = this;
    const held = windowIds(ctx, x.raw.subarray(s, e));
    let common: Set<number> | null = null;
    for (const w of held.values()) {
      const { roots, saturated } = edgeAncestors(ctx, w, corpusN(ctx));
      if (saturated) continue;
      common = new Set(
        roots.filter((r) => r !== id && (common === null || common.has(r))),
      );
    }
    // Every window past the hub bound is told everywhere.
    return held.size === e - s - W + 1 && (common === null || common.size > 0);
  }

  /** Whether the question, beside what the forms `ids` and the `answer` read off
   *  them write, in whatever order, and what the answer `accounted` for, says
   *  something the store knows: it asks past them.  What the store knows nothing
   *  of asks nothing it could tell apart, nor does a part they write elsewhere
   *  but for less than is ever known (`isKnown`).  Less than a window, the
   *  ending the two share apart, asks something only where it replaces a piece
   *  of a form as long.  A form the question writes in full is one of its
   *  topics, and what stands beside is another's, but for what the like of this
   *  one lead on to ({@link asksOnward}). */
  asksPast(
    ids: readonly number[],
    answer: Uint8Array,
    accounted: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const xs = ids.flatMap((id) => this.at(id) ?? []);
    if (xs.length === 0) return false;
    const { ctx, asked } = this, W = ctx.space.maxGroup;
    let said = offsetCanon(ctx, answer);
    for (const x of xs) said = concat2(concat2(x.form, x.followed), said);
    const written = xs.flatMap((x) =>
      alignRuns(ctx, asked, concat2(x.form, x.followed))
        .map(({ qs, qe }): Span => [qs, qe])
    );
    const past = unexplainedSpans(asked.length, [...written, ...accounted]);
    if (xs.some((x) => this.asksOnward(x, said, past, proposed))) return true;
    if (xs.every((x) => this.writes(x.id))) return false;
    const index = windowIndex(said, W);
    const close = asked.length -
      Math.max(...xs.map((x) => sharedEnds(asked, x.form)[1]));
    const instead = xs.flatMap((x) => this.instead(x, [0, x.form.length]))
      .filter(([a, b]) => dominates(a[1] - a[0], b[1] - b[0]))
      .map(([part]) => part);
    return past.some((span) => {
      const [s, e] = span;
      const part = asked.subarray(s, e);
      return isKnown(ctx, this.question, span) &&
        (Math.min(e, close) - s >= W || clipped([span], instead).length > 0) &&
        indexOf(said, part, 0) < 0 &&
        spanBytes(witness(part, [index], W).residue) >= W - 1;
    });
  }

  /** Whether the question is an instance of what the store is asked of others,
   *  and the forms `ids` are not: past what they open and close with too, two
   *  that lead elsewhere open and close alike around things of their own, most
   *  of either, and so does the question (`When did the one who built the bridge
   *  die?`, beside `When did Ann die?` and `When did Bo die?`).  One that stands
   *  beside one of these asks a thing of its own ({@link standsBeside}), and one
   *  they lead to is what it asks for ({@link leadsLike}). */
  asksAnother(ids: readonly number[], proposed: readonly number[]): boolean {
    const xs = ids.flatMap((id) => this.at(id) ?? []);
    if (xs.length === 0) return false;
    const { asked, ctx: { store, space: { maxGroup: W } } } = this;
    /** Whether, past the ends these forms share with it, `y` is most of all what
     *  stands within `ends`. */
    const tellsMost = (y: Uint8Array, [a, b]: Span): boolean => {
      const ends = xs.map((x) => sharedEnds(x.form, y));
      const c = Math.max(...ends.map(([open]) => open));
      const d = Math.min(
        y.length - c,
        Math.max(...ends.map(([, close]) => close)),
      );
      const own = Math.max(0, a - c) + Math.max(0, b - d);
      return own >= W && dominates(own, y.length - c - d);
    };
    const others = [...new Set(proposed)].flatMap((other) => {
      const y = ids.includes(other) || !store.hasNext(other)
        ? null
        : this.at(other);
      return y !== null && tellsMost(y.form, sharedEnds(asked, y.form)) &&
          !xs.some((x) => this.standsBeside(x, y.form) || this.leadsLike(x, y))
        ? [y.form]
        : [];
    });
    return others.some((y, i) =>
      others.slice(i + 1).some((z) => {
        const [a, b] = sharedEnds(y, z), [c, d] = sharedEnds(asked, y);
        return c >= a && d >= b && asked.length > a + b &&
          Math.min(y.length, z.length) > a + b &&
          tellsMost(y, [a, b]) && tellsMost(z, [a, b]);
      })
    );
  }

  /** Whether the question is `y` with the form `x` in place of what `y` leads to
   *  and writes: the question leads to `x` as `y` does to that. */
  private leadsLike(x: Experience, { form, followed }: Experience): boolean {
    const at = followed.length === 0 ? -1 : indexOf(form, followed, 0);
    return at >= 0 && bytesEqual(
      this.asked,
      concat2(
        concat2(form.subarray(0, at), x.form),
        form.subarray(at + followed.length),
      ),
    );
  }

  /** Whether the question writes the form in one piece beside an instance of
   *  `y`: the end the two forms share is written for each. */
  private standsBeside(x: Experience, y: Uint8Array): boolean {
    const { asked, ctx: { space: { maxGroup: W } } } = this;
    const at = indexOf(asked, x.form, 0), to = at + x.form.length;
    if (at < 0) return false;
    const [open, close] = sharedEnds(x.form, y);
    const twice = (end: Uint8Array): boolean =>
      end.length > 0 &&
      (indexOf(
            asked.subarray(Math.max(0, at - end.length - W + 1), at),
            end,
            0,
          ) >= 0 ||
        indexOf(asked.subarray(to), end, 0) >= 0);
    return twice(x.form.subarray(0, open)) ||
      twice(x.form.subarray(x.form.length - close));
  }

  /** Whether it says there what a form of the same frame leads on to past its
   *  answer, and this one does not: the hop the store holds of others alone. */
  private asksOnward(
    x: Experience,
    said: Uint8Array,
    past: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const { ctx, asked } = this, { store } = ctx, W = ctx.space.maxGroup;
    const { id } = x;
    const cap = hubBound(ctx);
    /** Two edges on, or back, no more than one hub's worth in all. */
    const twice = (
      id: number,
      step: (id: number, most: number) => number[],
    ): number[] => {
      const out: number[] = [];
      for (const n of step(id, cap)) {
        if (out.length >= cap) break;
        out.push(...step(n, cap - out.length));
      }
      return out;
    };
    const next = (n: number, most: number) => store.nextFirst(n, most);
    const prev = (n: number, most: number) => store.prevFirst(n, most);
    const onward = new Set(twice(id, next));
    const others = [...new Set(proposed)].filter((other) =>
      !onward.has(other) &&
      twice(other, prev).some((from) => {
        const y = from === id ? null : this.at(from);
        if (y === null) return false;
        const [a, b] = sharedEnds(x.form, y.form);
        return a + b >= W;
      })
    );
    if (others.length === 0) return false;
    const writes = (bytes: Uint8Array, window: Uint8Array): boolean =>
      indexOf(bytes, window, 0) >= 0;
    const forms = (ids: Iterable<number>): Uint8Array[] =>
      [...ids].flatMap((n) => this.at(n)?.form ?? []);
    const mine = [said, ...forms(onward)], theirs = forms(others);
    // What one alone of several writes is its own filler.
    const least = Math.min(2, theirs.length);
    return past.some(([s, e]) => {
      for (let o = s; o + W <= e; o++) {
        const window = asked.subarray(o, o + W);
        if (
          theirs.filter((b) => writes(b, window)).length >= least &&
          !mine.some((b) => writes(b, window))
        ) return true;
      }
      return false;
    });
  }

  /** Where the question writes every byte of the form, in order: the runs the
   *  two share and, between them, what is left of the form; else null. */
  private whole(x: Experience): Span[] | null {
    const { asked } = this;
    const runs = this.runs(x);
    if (runs.length === 0) return null;
    const spans: Span[] = [];
    let q = 0, c = 0;
    for (
      const r of [...runs, {
        qs: asked.length,
        qe: asked.length,
        cs: x.form.length,
      }]
    ) {
      if (r.cs > c) {
        const at = indexOf(
          asked.subarray(q, r.qs),
          x.form.subarray(c, r.cs),
          0,
        );
        if (at < 0) return null;
        spans.push([q + at, q + at + r.cs - c]);
      }
      if (r.qe > r.qs) spans.push([r.qs, r.qe]);
      [q, c] = [r.qe, r.cs + (r.qe - r.qs)];
    }
    return spans;
  }

  /** What a stretch cut from this question writes of a form the question writes
   *  in full, the rest of it standing outside: `and France?` asks what the
   *  capital is where `What is the capital of Italy` opened, and `the elm
   *  tower,` who sweeps it where `who sweeps it?` closed.  The spans are the
   *  stretch's own; null when it leaves enough beside them to ask something else,
   *  out of order any window, or what it writes tells no form. */
  elided(id: number, stretch: Uint8Array): Span[] | null {
    const { ctx, ctx: { space: { maxGroup: W } } } = this;
    const at = indexOf(this.asked, offsetCanon(ctx, stretch), 0);
    const x = this.at(id);
    if (x === null || at < 0) return null;
    const ordered = this.whole(x);
    const all = ordered ?? this.scattered(x);
    const own = all.map(([s, e]): Span => [
      Math.max(s - at, 0),
      Math.min(e - at, stretch.length),
    ]).filter(([s, e]) => e > s);
    const [s, e] = longest(own);
    const asksElse = ordered === null
      ? !scraps(unexplainedSpans(stretch.length, own), W)
      : stretch.length - spanBytes(own) >= twoQuanta(W);
    return e - s < W || asksElse || framing(ctx, stretch.subarray(s, e))
      ? null
      : own;
  }

  /** Where the question writes all of the form in whatever order, the scraps
   *  below a window anywhere; empty when it leaves out any. */
  private scattered(x: Experience): Span[] {
    const { ctx, asked } = this;
    const runs = alignRuns(ctx, asked, x.form);
    const left = unexplainedSpans(
      x.form.length,
      runs.map(({ qs, qe, cs }): Span => [cs, cs + qe - qs]),
    );
    return scraps(left, ctx.space.maxGroup) &&
        left.every((part) => indexOf(asked, x.form.subarray(...part), 0) >= 0)
      ? runs.map(({ qs, qe }): Span => [qs, qe])
      : [];
  }

  /** Whether the form only says the question back: the question holds it from
   *  end to end — within a window of either, a byte changed there leaving no run
   *  to stand on. */
  echoes(id: number): boolean {
    const x = this.at(id);
    if (x === null || this.holds(id, []) === null) return false;
    const W = this.ctx.space.maxGroup;
    const { from, to } = this.stands(x);
    return from <= W && to >= x.form.length - W;
  }

  /** Whether the question writes every byte of the form in its place, whatever
   *  it writes between. */
  writes(id: number): boolean {
    const x = this.at(id);
    return x !== null &&
      unexplainedSpans(x.form.length, this.inPlace(x, 0).kept).length === 0;
  }

  /** Whether the question writes what followed the form (`cold` of `Ice is
   *  cold`). */
  saysWhatFollowed(id: number): boolean {
    const { followed } = this.at(id) ?? {};
    return followed !== undefined && followed.length > 0 &&
      indexOf(this.asked, followed, 0) >= 0;
  }

  /** Whether the question stands on most of the form. */
  says(id: number): boolean {
    const x = this.at(id);
    if (x === null) return false;
    const { from, to } = this.stands(x);
    return dominates(to - from, x.form.length);
  }

  /** The spans of the question an experience accounts for. */
  spans(id: number): Span[] {
    const x = this.at(id);
    return x === null ? [] : this.stands(x).spans;
  }

  /** Where the question stands on the experience: the runs the two share in
   *  order, and the stretch `said[from, to)` they reach over. */
  private stands(x: Experience): Standing {
    if (x.standing !== undefined) return x.standing;
    const both = concat2(x.form, x.followed);
    const [alone, followed] = ([
      [x.form, this.runs(x)],
      [both, orderedRuns(this.ctx, this.asked, both)],
    ] as const).map(([said, runs]) => {
      const last = runs[runs.length - 1];
      return {
        said,
        spans: runs.map(({ qs, qe }): Span => [qs, qe]),
        from: runs.length === 0 ? 0 : runs[0].cs,
        to: last === undefined ? 0 : last.cs + (last.qe - last.qs),
      };
    });
    return x.standing = spanBytes(followed.spans) > spanBytes(alone.spans)
      ? followed
      : alone;
  }
}

/** Whether every one of `spans` is below the window where bytes are evidence. */
function scraps(spans: readonly Span[], W: number): boolean {
  return spans.every(([s, e]) => e - s < W);
}

/** The longest run of `form` that `other` holds too; empty when none. */
function longestShared(
  ctx: MindContext,
  form: Uint8Array,
  other: Uint8Array,
): Span {
  return longest(
    alignRuns(ctx, form, other).map(({ qs, qe }): Span => [qs, qe]),
  );
}

/** The longest of `spans`, the first on a tie; empty when there is none. */
function longest(spans: readonly Span[]): Span {
  return spans.reduce(
    (long, part) => part[1] - part[0] > long[1] - long[0] ? part : long,
    [0, 0],
  );
}
