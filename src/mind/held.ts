// held.ts — WHAT THE QUESTION SAYS OF A STORED EXPERIENCE.
//
// Votes and vectors say where to look; whether the question ASKS a stored form
// is read here, on the bytes, under the response's equivalence.  An experience
// is a form and what followed it.  One reading, in two halves:
//
//   ITS OWN.  What an experience says and another reading of the question does
//   not is its own; the rest is frame.  The question asks an experience when,
//   against every other reading, it writes what is its own and puts nothing else
//   in the place of it (`asks`).
//
//   WHAT IS OWED.  What the question writes beyond the experiences read, and
//   somebody else says, is asked still: they are where it starts (`owes`).

import { bytesEqual, concat2, indexOf, latin1, sharedEnds } from "../bytes.js";
import { AGREEMENT, dominates, phraseCap, twoQuanta } from "../geometry.js";
import {
  type Content,
  contentOf,
  contrast,
  placed,
  standing,
  WINDOW_MASS,
} from "../kernel.js";
import { SCALES } from "../position.js";
import {
  clipped,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import { windowIds } from "./canonical.js";
import { saysIn, survives, windowIndex } from "./evidence.js";
import { alignRuns } from "./match.js";
import { orderedRuns, sharedStretches } from "./align.js";
import { read } from "./primitives.js";
import { askedEvidence, guidedFirst, namedContinuations } from "./choice.js";
import { corpusN, hubBound } from "./scale.js";
import { edgeAncestors } from "./traverse.js";
import { frameSpans, framing, heldElsewhere } from "./windows.js";
import { offsetCanon } from "./align.js";
import { otherInstance } from "./entities.js";
import type { MindContext } from "./types.js";

interface Experience {
  id: number;
  /** What it leads to: of several facts, the one the question names. */
  fact: number | undefined;
  /** The form's own bytes, before the equivalence. */
  raw: Uint8Array;
  form: Uint8Array;
  content: Content;
  followed: Uint8Array;
  explained?: number;
  laid?: Laid;
  /** What it is about, and what is its own beside each other form. */
  about?: Span[];
  /** Whether it tells that itself: its form and what followed both say it. */
  twice: boolean;
  /** All its form says that is no frame. */
  all?: Span[];
  run?: Span;
  beside: Map<number, Laid>;
}

/** An experience laid on the question. */
interface Laid {
  /** What of the form the question writes, in whatever order. */
  kept: Span[];
  /** Where the question writes it, or what followed it. */
  spans: Span[];
  /** Each run the two share, where it stands in the one and in the other. */
  runs: Array<{ form: Span; asked: Span }>;
  /** Those that stand in the one order in both. */
  ordered: Array<{ form: Span; asked: Span }>;
  /** What the question writes where a part of the form is missing, and whether
   *  that place is known by what stands at both sides of it: as much as stands
   *  in it, or an end of both.  `beside` is the least of what stands so. */
  between: Array<
    { asked: Span; form: Span; anchored: boolean; beside: number }
  >;
  /** What the question writes at a place of the form where nothing is missing,
   *  and less than a window: it says nothing of its own, so it is of what it
   *  touches. */
  inserted: Array<{ asked: Span; at: number }>;
}

/** A run two streams share. */
type Run = { qs: number; qe: number; cs: number };

/** One question's reading of the experiences proposed to it. */
export class Held {
  /** All that was asked, as written, and what was answered, which it goes on
   *  from; and the same as it is compared. */
  private readonly raw: Uint8Array;
  private readonly asked: Uint8Array;
  private readonly content: Content;
  private readonly seen = new Map<number, Experience | null>();
  /** Per form and fact, whether something else is asked. */
  private readonly others = new Map<string, boolean>();
  private readonly told = new Map<
    readonly number[],
    Map<number, number | null>
  >();

  /** What the store proposed for the question, by when its stretches are asked:
   *  a form another contests there is contested in each of them. */
  proposed: readonly number[] = [];

  /** The length of the whole question, of which this may be a stretch. */
  get length(): number {
    return this.within?.length ?? this.raw.length;
  }

  constructor(
    private readonly ctx: MindContext,
    question: Uint8Array,
    /** What was answered already, which the question goes on from. */
    readonly answered: Uint8Array | null = null,
    /** The question this one is a stretch of. */
    private readonly within?: Held,
  ) {
    this.raw = answered === null ? question : concat2(question, answered);
    this.asked = offsetCanon(ctx, this.raw);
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
      const fact = guidedFirst(ctx, id, true);
      const form = offsetCanon(ctx, raw);
      x = {
        id,
        fact,
        raw,
        form,
        content: contentOf(form),
        followed: fact === undefined
          ? raw.subarray(0, 0)
          : offsetCanon(ctx, read(ctx, fact, cap)),
        twice: false,
        beside: new Map(),
      };
    }
    this.seen.set(id, x);
    return x;
  }

  private laid(x: Experience): Laid {
    return x.laid ??= this.lay(x.form, this.asked);
  }

  /** `form` laid on what else is written: the runs the two share in order, to
   *  the byte, what stands between them, and the runs of the rest it writes
   *  elsewhere. */
  private lay(form: Uint8Array, asked: Uint8Array): Laid {
    const { ctx } = this, W = ctx.space.maxGroup;
    const kept: Span[] = [], spans: Span[] = [];
    const between: Laid["between"] = [];
    const inserted: Laid["inserted"] = [];
    const aside: Run[] = [];
    let q = 0, c = 0, before = Infinity;
    for (
      const r of [
        ...settled(W, orderedRuns(ctx, asked, form), [
          asked.length,
          form.length,
        ]),
        { qs: asked.length, qe: asked.length, cs: form.length },
      ]
    ) {
      let [a, b] = sharedEnds(asked.subarray(q, r.qs), form.subarray(c, r.cs));
      // Beside a run, the start or the end of both is a place already.
      if (byChance(W, [a, b], r.qs - q, r.cs - c)) {
        if (c > 0 || r.cs === form.length) a = 0;
        if (c === 0 || r.cs < form.length) b = 0;
      }
      kept.push([c, c + a], [r.cs - b, r.cs + r.qe - r.qs]);
      spans.push([q, q + a], [r.qs - b, r.qe]);
      const place: Laid["between"][0] = {
        asked: [q + a, r.qs - b],
        form: [c + a, r.cs - b],
        anchored: false,
        beside: 0,
      };
      const after = r.cs === form.length ? Infinity : r.qe - r.qs + b;
      place.beside = Math.min(before + a, after);
      place.anchored = place.beside >=
        Math.max(r.qs - b - q, r.cs - b - c) - a;
      // Less than a window seeds no run: what the two still write there in one
      // order is read by the symbol, where it can be no chance.
      const [put, gone] = [place.asked, place.form].map(([s, e]) => e - s);
      if (
        Math.max(put, gone) < W ||
        ofASize(place) && Math.max(put, gone) < twoQuanta(W)
      ) {
        const shared = symbolRuns(
          asked.subarray(...place.asked),
          form.subarray(...place.form),
        );
        if (
          Math.max(put, gone) < W ||
          !byChance(W, shared.map(([, , n]) => n), put, gone)
        ) {
          shared.forEach(([i, j, n], k) => {
            const run = {
              qs: place.asked[0] + i,
              qe: place.asked[0] + i + n,
              cs: place.form[0] + j,
            };
            if (k > 0) aside.push(run);
            else {
              kept.push([run.cs, run.cs + n]);
              spans.push([run.qs, run.qe]);
            }
          });
        }
      }
      if (place.form[1] > place.form[0]) between.push(place);
      else if (
        c > 0 && r.cs < form.length && place.asked[1] - place.asked[0] < W
      ) inserted.push({ at: place.form[0], asked: place.asked });
      before = r.qe - r.qs + b;
      [q, c] = [r.qe, r.cs + r.qe - r.qs];
    }
    const joined = (until: number): Laid["runs"] =>
      kept.slice(0, until).flatMap((form, i) =>
        form[1] > form[0] ? [{ form, asked: spans[i] }] : []
      ).sort((a, b) => a.form[0] - b.form[0])
        .reduce((all: Laid["runs"], run) => {
          const last = all.at(-1);
          if (last?.form[1] === run.form[0] && last.asked[1] === run.asked[0]) {
            last.form = [last.form[0], run.form[1]];
            last.asked = [last.asked[0], run.asked[1]];
          } else all.push(run);
          return all;
        }, []);
    // What was passed over may stand in the one order all the same.
    const main = joined(kept.length);
    const add = (r: Run): void => {
      kept.push([r.cs, r.cs + r.qe - r.qs]);
      spans.push([r.qs, r.qe]);
    };
    let at = 0;
    for (
      const r of elsewhere(W, sharedStretches(ctx, asked, form), [
        unexplainedSpans(asked.length, spans),
        unexplainedSpans(form.length, kept),
      ]).sort((a, b) => a.cs - b.cs)
    ) {
      while (at < main.length && main[at].form[0] < r.cs) at++;
      const inOrder = (main[at - 1]?.asked[1] ?? 0) <= r.qs &&
        r.qe <= (main[at]?.asked[0] ?? asked.length);
      if (inOrder) add(r);
      else aside.push(r);
    }
    const ordered = kept.length;
    aside.forEach(add);
    const [mine, theirs] = [kept, spans].map((parts) =>
      unionSpans(parts.filter(([s, e]) => e > s))
    );
    const missing = unexplainedSpans(form.length, mine);
    const besides = unexplainedSpans(asked.length, theirs);
    return {
      kept: mine,
      spans: theirs,
      runs: joined(kept.length),
      ordered: joined(ordered),
      inserted,
      // What is the form's stands in the place of nothing; and what is written
      // elsewhere is missing only from between two parts that are not.  What the
      // question puts at a place is there for every part missing from it.
      between: between.flatMap((place) => {
        const [put] = within(besides, place.asked);
        const inside = place.form[0] > 0 && place.form[1] < form.length;
        const gone = within(missing, place.form);
        return gone.length === 0
          ? inside && put !== undefined ? [{ ...place, asked: put }] : []
          : gone.map((part) => ({
            ...place,
            form: part,
            asked: put ?? [place.asked[0], place.asked[0]] as Span,
          }));
      }),
    };
  }

  /** The other readings of what `x` reads of the question: the proposed forms
   *  that lead elsewhere, and what others led to, where they read a window of
   *  the same, or all of it.  What led to `x`, where that tells what `x` is
   *  about, says the same by what it is.  A part of `x` is none. */
  private rivals(x: Experience, proposed: readonly number[]): Experience[] {
    const { store } = this.ctx;
    const cap = hubBound(this.ctx);
    const leads = new Set(store.nextFirst(x.id, cap));
    const least = Math.min(
      this.ctx.space.maxGroup,
      spanBytes(this.laid(x).kept),
    );
    const led = leads.size === 0 && this.isTwice(x)
      ? store.prevFirst(x.id, cap)
      : [];
    const contest = (y: Experience): boolean =>
      led.includes(y.id) ||
      clipped(this.laid(x).spans, this.laid(y).spans)
        .some(([s, e]) => e - s >= least);
    return [...new Set(proposed)].flatMap((other) => {
      if (
        other === x.id || leads.has(other) ||
        (leads.size > 0 &&
          (store.hasNext(other)
            ? store.nextFirst(other, cap).some((n) => leads.has(n))
            : store.prevFirst(other, 1).length === 0))
      ) return [];
      const y = this.at(other);
      return y !== null && indexOf(x.form, y.form, 0) < 0 && contest(y)
        ? [y]
        : [];
    });
  }

  /** All a form says: what too many forms write (a system preamble) is
   *  nobody's evidence and nobody's debt (commonality.md); of one that is all
   *  frame, all of it. */
  private all(x: Experience): Span[] {
    if (x.all === undefined) {
      const own = unexplainedSpans(x.form.length, frameSpans(this.ctx, x.raw));
      x.all = own.length > 0 ? own : [[0, x.form.length]];
    }
    return x.all;
  }

  /** WHAT THE EXPERIENCE IS ABOUT, as the experience itself says it: of the runs
   *  its form and what followed share, the one that says most and is no frame, or
   *  of what led to it where nothing did; the rest of a form that writes all of
   *  what followed, or of one the question writes but for that run, and nothing in
   *  its place: what it leaves open is what it asks for (`What is the kettle made
   *  of?`, of `The kettle is made of copper`); all its form says ({@link all})
   *  when it says none. */
  private subject(x: Experience): Span[] {
    return x.about ??= this.aboutOf(x);
  }

  private aboutOf(x: Experience): Span[] {
    const { id, raw, form, followed } = x;
    const [led] = followed.length > 0
      ? []
      : this.ctx.store.prevFirst(id, 1).flatMap((p) => this.at(p) ?? []);
    const other = led === undefined ? followed : led.form;
    const W = this.ctx.space.maxGroup;
    const at = followed.length === 0 ? -1 : indexOf(form, followed, 0);
    const beside = (told: Span): Span[] => {
      const rest = unexplainedSpans(form.length, [told]);
      const said = clipped(rest, this.all(x));
      return said.length > 0 ? said : rest;
    };
    if (at >= 0 && followed.length < form.length) {
      return beside([at, at + followed.length]);
    }
    const says = saysIn(form);
    const [s, e] = alignRuns(this.ctx, form, other)
      .map(({ qs, qe }): Span => [qs, qe])
      .filter(([s, e]) => e - s > W && !framing(this.ctx, raw.subarray(s, e)))
      .reduce((most, part) => says([part]) > says([most]) ? part : most, [
        0,
        0,
      ]);
    if (e > s && e - s < form.length && this.leavesOpen(x, [s, e])) {
      return beside([s, e]);
    }
    x.twice = e > s && e - s < form.length;
    return e > s ? [[s, e]] : this.all(x);
  }

  /** Whether the question writes most of a form, something no other of the store
   *  says among it, and of this part of it nothing, nor anything in its place. */
  private leavesOpen(x: Experience, part: Span): boolean {
    const { ctx } = this, W = ctx.space.maxGroup;
    const { kept, runs, between } = this.laid(x);
    return clipped(kept, [part]).length === 0 &&
      dominates(spanBytes(kept), x.form.length - (part[1] - part[0])) &&
      between.every(({ form, asked: [s, e] }) =>
        e - s < W || clipped([form], [part]).length === 0
      ) &&
      runs.some(({ asked }) =>
        asked[1] - asked[0] >= W &&
        [false, true].every((told) =>
          heldElsewhere(
            ctx,
            this.raw,
            asked,
            x.id,
            x.fact ?? x.id,
            [],
            told,
          ) ===
            "apart"
        )
      );
  }

  /** What of `x` the other reading does not write: its own beside it. */
  private own(x: Experience, y: Experience): Span[] {
    return unexplainedSpans(x.form.length, this.besideOf(x, y).kept);
  }

  /** `x` laid on the form of another reading. */
  private besideOf(x: Experience, y: Experience): Laid {
    let laid = x.beside.get(y.id);
    if (laid === undefined) {
      x.beside.set(y.id, laid = this.lay(x.form, y.form));
    }
    return laid;
  }

  /** WHETHER A PART OF A FORM IS WHAT THE MEMORY VARIES THERE: several of the
   *  other readings write what stands around it, and each its own in its place.
   *  What they all write is how such a thing is asked; what each writes anew is
   *  the thing.  One the question names beside the other ({@link isNamedBeside})
   *  is this thing, asked in other words. */
  private isSlot(
    x: Experience,
    [s, e]: Span,
    rivals: readonly Experience[],
  ): boolean {
    const W = this.ctx.space.maxGroup;
    let agree = 0;
    return rivals.some((y) =>
      this.besideOf(x, y).between.some(({ form: [a, b], asked }) =>
        asked[1] - asked[0] >= W &&
        dominates(Math.min(b, e) - Math.max(a, s), Math.max(b - a, e - s))
      ) && !this.isNamedBeside(x, y) &&
      ++agree >= AGREEMENT
    );
  }

  /** WHETHER THE QUESTION WRITES THESE PARTS OF A FORM.  Of the novelty that
   *  stands on them ({@link standing}) the runs the two share hold what
   *  tolerated damage leaves ({@link survives}); and so of what stands in their
   *  place in the question.  A change takes with it every gram that stands on
   *  it, so scattered pieces hold little however many they are, and a repeat
   *  only what it adds. */
  private writes(x: Experience, parts: readonly Span[]): boolean {
    const { runs, between, inserted } = this.laid(x);
    const W = this.ctx.space.maxGroup;
    const places = unionSpans([
      ...runs.flatMap(({ form, asked: [q] }) =>
        clipped([form], parts).map(([s, e]): Span => [
          q + s - form[0],
          q + e - form[0],
        ])
      ),
      ...between.filter((gap) =>
        stands(gap) && clipped([gap.form], parts).length > 0
      ).map(({ asked }) => asked),
      ...inserted.filter(({ at }) => parts.some(([s, e]) => s <= at && at <= e))
        .map(({ asked }) => asked),
    ]);
    return survives(W, x.content, parts, runs.map(({ form }) => form)) &&
      survives(W, this.content, places, runs.map(({ asked }) => asked));
  }

  /** What these parts of a form lose where the question does not write them in
   *  the form's own order: the novelty that stands on them, less what is held. */
  private lost(x: Experience, parts: readonly Span[]): number {
    const { held, owed } = standing(
      x.content,
      parts,
      this.laid(x).ordered.map(({ form }) => form),
    );
    return owed - held;
  }

  /** Whether the question only leaves these parts of a form out, less than a
   *  window of each, and puts nothing in the place of any. */
  private omits(x: Experience, parts: readonly Span[]): boolean {
    return parts.every(([s, e]) => e - s < this.ctx.space.maxGroup) &&
      this.isEmptied(x, parts);
  }

  /** Whether the question writes on into these parts of a form, more than half a
   *  window of a run of one at least, and puts nothing in the place of what it leaves out. */
  private writesInto(x: Experience, parts: readonly Span[]): boolean {
    const W = this.ctx.space.maxGroup;
    return this.laid(x).runs.some(({ form }) =>
      form[1] - form[0] >= W &&
      clipped([form], parts).some(([s, e]) => dominates(e - s, W))
    ) && this.isEmptied(x, parts);
  }

  private isEmptied(x: Experience, parts: readonly Span[]): boolean {
    return this.laid(x).between.every(({ form, asked: [from, to] }) =>
      from === to || clipped([form], parts).length === 0
    );
  }

  /** Whether the question says `x` and not `y`, by what each says and the other
   *  does not: of what is `x`'s own it writes a window more than of the
   *  other's; or it writes all of it but damage, and the other's with more
   *  damage or not at all.  What each is about is its own first, though the one
   *  be a piece of the other's (`Belve`, `Sobelve`); the rest of it where they
   *  are about the same.  Where what it writes of either's own tells
   *  nothing, the two are told apart by what is missing: of `x`, damage, or the
   *  rest of what it writes on into, and of the other more. */
  private tells(x: Experience, y: Experience): boolean {
    const own = this.own(x, y), more = this.own(y, x);
    // Only where both read the question do they contest it: what `y` writes
    // there, and, where it writes all `x` is about in one run, all of the run.
    const mine = this.written(x, this.subject(x));
    const holds = (z: Experience, parts: readonly Span[]): number =>
      standing(
        z.content,
        parts,
        this.laid(z).runs.flatMap(({ form, asked }) =>
          (mine.length > 0 &&
              spanBytes(clipped(mine, [asked])) === spanBytes(mine)
            ? [asked]
            : clipped([asked], this.laid(x).spans)).map(([s, e]): Span => [
              form[0] + s - asked[0],
              form[0] + e - asked[0],
            ])
        ),
      ).held;
    const against = holds(y, more);
    if (holds(x, own) - against >= WINDOW_MASS) return true;
    const about = clipped(own, this.subject(x));
    // Nothing tells what `y` is about: it is all that is its own.
    const other = this.isTwice(y) ? clipped(more, this.subject(y)) : null;
    const same = about.length === 0 && (other ?? []).length === 0;
    const parts = same ? own : about, rest = same ? more : other ?? more;
    const none = parts.length === 0;
    return (none
        ? same || this.writes(x, this.subject(x))
        : this.writes(x, parts))
      ? against === 0 || this.lost(x, parts) < this.lost(y, rest)
      : !none && against < WINDOW_MASS &&
        (this.omits(x, own) || this.writesInto(x, own)) &&
        !this.omits(y, more);
  }

  /** Where the question writes these parts of a form. */
  private written(x: Experience, parts: readonly Span[]): Span[] {
    return this.laid(x).runs.flatMap(({ form, asked }) =>
      clipped([form], parts).map(([s, e]): Span => [
        asked[0] + s - form[0],
        asked[0] + e - form[0],
      ])
    );
  }

  /** Whether the question writes another thing where a part of `x` is missing.
   *  The memory testifies first: it is, wherever it stands and whatever its size,
   *  where a rival says what is written there in a run of two windows that goes
   *  on into what is beside it.  Where nobody says it, it is another thing in the
   *  place of what `x` is about, where the one or the other is a window and
   *  neither less than half of one, for less is damage; any other words, and
   *  those of every form (`framing`), are another way of asking.  Of a thing the
   *  question writes a window of up to there, what is missing is damage up to a
   *  window: what is written past it is where the question goes on (`Germnay and
   *  who wrote …`).  And it is, for all the form tells of what it is about, where
   *  the memory varies what stands there ({@link isSlot}). */
  private isOtherThing(
    x: Experience,
    gap: Laid["between"][0],
    rivals: readonly Experience[],
  ): boolean {
    const W = this.ctx.space.maxGroup, { asked: [s, e], form } = gap;
    const gone = spanBytes(clipped([form], this.subject(x)));
    const [less, more] = [e - s, gone].sort((a, b) => a - b);
    const another = Math.max(e - s, form[1] - form[0]) >= W &&
      dominates(Math.min(e - s, form[1] - form[0]), W);
    return another && this.isSlot(x, form, rivals) ||
      gap.anchored && e > s &&
        (rivals.some((y) => this.isSaidBy(y, gap)) ||
          (more >= W && dominates(less, W) &&
            !(gone < W && rivals.length > 0 &&
              rivals.every((y) =>
                this.own(x, y).some(([a, b]) => form[0] - a >= W && form[0] < b)
              )) &&
            !framing(this.ctx, this.raw.subarray(s, e))));
  }

  /** Whether `y` says what the question writes at a place, in a run of two
   *  windows that goes on into what is beside it. */
  private isSaidBy(y: Experience, { asked: [s, e] }: Laid["between"][0]) {
    return this.laid(y).spans.some(([a, b]) =>
      b - a >= twoQuanta(this.ctx.space.maxGroup) && (a < s || e < b) &&
      !framing(this.ctx, this.raw.subarray(a, b)) &&
      dominates(Math.min(b, e) - Math.max(a, s), e - s)
    );
  }

  /** WHETHER THE QUESTION ASKS SOMETHING ELSE OF WHAT A FACT IS TOLD OF.  A fact
   *  says of its subject what it tells (`the father of` Mary); what the question
   *  writes beside that subject and the store tells of others (`the cause of
   *  death of` Mary) is what it asks, and the fact does not say it.  What nobody
   *  tells is another way of asking, unless it stands in the place of what tells
   *  the fact from another told of the same (`religion`, between a father and a
   *  mother). */
  asksOther(id: number, fact: number, proposed: readonly number[]): boolean {
    const x = this.at(id), said = this.at(fact);
    if (x === null || said === null) return false;
    const key = `${id},${fact}`;
    let other = this.others.get(key);
    if (other === undefined) {
      const subject = x.form.subarray(...this.subject(x)[0]);
      const from = indexOf(said.form, subject, 0);
      other = from >= 0 &&
        (this.isToldInPlace(x, said, [from, from + subject.length]) ||
          this.isToldOfOthers(x, said, subject, proposed));
      this.others.set(key, other);
    }
    return other;
  }

  /** Whether the question writes, in the place of what the fact tells beside its
   *  subject `[from, to)`, as much that is told of others, or, where nothing
   *  names the fact, anything in the place of what tells it from another that the
   *  same form leads to.  A question that goes on past the subject asks of what
   *  the fact leads to. */
  private isToldInPlace(
    x: Experience,
    said: Experience,
    [from, to]: Span,
  ): boolean {
    const { ctx, asked } = this, W = ctx.space.maxGroup;
    const runs = this.lay(said.form, asked).ordered;
    const i = runs.findIndex(({ form: [s, e] }) => s <= from && to <= e);
    if (i < 0) return false;
    const { form, asked: here } = runs[i];
    const rivals = ctx._edgeAsked === null ||
        namedContinuations(ctx, x.id, ctx._edgeAsked) !== null
      ? []
      : ctx.store.nextFirst(x.id, hubBound(ctx))
        .flatMap((id) => id === said.id ? [] : this.at(id) ?? []);
    const idle = (s: number, e: number): boolean =>
      e - s < W || framing(ctx, this.raw.subarray(s, e));
    const unnamed = unexplainedSpans(asked.length, this.naming(x, said));
    /** Whether what the question `put` on one side of the run, where the fact has
     *  what is `gone`, is told of others: as much of it as the fact writes there,
     *  with the `joint` the two share between it and the subject; or stands
     *  where the fact has its own (`place`).  The side is `closed` where they
     *  meet again beyond it. */
    const other = (
      joint: number,
      put: number,
      gone: number,
      closed: boolean,
      span: (n: number) => Span,
      place: (n: number) => Span,
    ): boolean => {
      const n = Math.min(put, gone);
      if (joint < W || n === 0 || (!closed && Math.max(put, gone) < W)) {
        return false;
      }
      const part = span(n);
      if (spanBytes(clipped([part], unnamed)) < W) return false;
      return rivals.some((y) =>
        clipped(this.own(said, y), [place(n)]).length > 0
      ) || this.isKnown(part) &&
          cores(longest(this.stretches(part))).some((core) =>
            heldElsewhere(ctx, this.raw, core, x.id, said.id, [], true) !==
              "apart"
          );
    };
    /** A stretch, and it but for less than a window at the end away from the
     *  subject, where it meets the question's own words by chance. */
    const cores = ([s, e]: Span): Span[] =>
      e - s < twoQuanta(W) + W ? [[s, e]] : [
        [s, e],
        e <= to + here[0] - form[0] && s < here[0]
          ? [s + W - 1, e]
          : [s, e - W + 1],
      ];
    const before = runs[i - 1], after = runs[i + 1];
    const joints = [from - form[0], form[1] - to];
    return idle(here[1] - joints[1], asked.length) &&
        other(
          joints[0],
          here[0] - (before?.asked[1] ?? 0),
          form[0] - (before?.form[1] ?? 0),
          before !== undefined,
          (n) => [here[0] - n, here[0] + joints[0]],
          (n) => [form[0] - n, form[0]],
        ) ||
      idle(0, here[0] + joints[0]) &&
        other(
          joints[1],
          (after?.asked[0] ?? asked.length) - here[1],
          (after?.form[0] ?? said.form.length) - form[1],
          after !== undefined,
          (n) => [here[1] - joints[1], here[1] + n],
          (n) => [form[1], form[1] + n],
        );
  }

  /** Where the question names a fact among those told of a form: what the other
   *  questions that lead to such a fact write as it does asks nothing else. */
  private naming(x: Experience, said: Experience): Span[] {
    const { _edgeAsked: all } = this.ctx;
    return all !== null && bytesEqual(all.bytes, this.asked)
      ? askedEvidence(this.ctx, x.id, said.id)
      : [];
  }

  /** Whether the question writes nothing of what the experience tells of its
   *  `subject`, and in two windows that are no frame, wherever they stand, what
   *  is told of others.  What it writes of another form it asks is of that
   *  one. */
  private isToldOfOthers(
    x: Experience,
    said: Experience,
    subject: Uint8Array,
    proposed: readonly number[],
  ): boolean {
    const { ctx, asked } = this, W = ctx.space.maxGroup, all = asked.length;
    const mine = [
      ...this.laid(x).spans,
      ...this.lay(said.form, asked).spans,
      ...this.naming(x, said),
    ];
    const beside = unexplainedSpans(all, this.lay(subject, asked).spans);
    if (
      clipped(beside, unionSpans(mine)).some(([s, e]) =>
        e - s > W && !framing(ctx, this.raw.subarray(s, e))
      )
    ) return false;
    const others = this.ofOthers([x, said], proposed);
    return unexplainedSpans(all, [...mine, ...others])
      .flatMap((part) => this.stretches(part))
      .some((part) =>
        part[1] - part[0] >= twoQuanta(W) &&
        !framing(ctx, this.raw.subarray(...part)) &&
        heldElsewhere(ctx, this.raw, part, x.id, said.id, [], true) === "held"
      );
  }

  /** What the question writes of the proposed forms it asks, but `these` and
   *  their pieces: it is of those. */
  private ofOthers(
    these: readonly Experience[],
    proposed: readonly number[],
  ): Span[] {
    return proposed.flatMap((id) => {
      const y = this.at(id);
      return y !== null &&
          these.every((x) => indexOf(x.form, y.form, 0) < 0) &&
          this.asks(id, proposed)
        ? this.laid(y).spans
        : [];
    });
  }

  /** Whether the question writes any of a form that is of no other it asks. */
  touches(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    return x !== null && clipped(
          this.spans(id, proposed),
          unexplainedSpans(this.asked.length, this.ofOthers([x], proposed)),
        ).length > 0;
  }

  /** The stretches of a part of the question every window of which the store
   *  holds. */
  private stretches([s, e]: Span): Span[] {
    const W = this.ctx.space.maxGroup;
    return [...windowIds(this.ctx, this.raw.subarray(s, e)).keys()]
      .sort((a, b) => a - b)
      .reduce((all: Span[], o) => {
        const last = all.at(-1);
        const end = s + o + W;
        if (last?.[1] === end - 1) all[all.length - 1] = [last[0], end];
        else all.push([s + o, end]);
        return all;
      }, []);
  }

  /** THE ONE LAW BY WHICH THE QUESTION ASKS A STORED EXPERIENCE.  It says it:
   *  what it is about, or half of it at least.  It says it and no other reading:
   *  what is the experience's own beside each.  And it puts no other thing in
   *  the place of a part of it. */
  asks(id: number, proposed: readonly number[]): boolean {
    return this.against(id, proposed) === null;
  }

  /** WHETHER THE QUESTION IS THE FORM, written differently: it asks it, and each
   *  writes all of the other but damage, which takes no window whole and falls
   *  inside: what either writes past the ends of the other is no part of it. */
  is(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    if (x === null || !this.asks(id, proposed)) return false;
    const { kept, runs, spans, between, inserted } = this.laid(x);
    const all = this.asked.length, W = this.ctx.space.maxGroup;
    const placed = [...between, ...inserted].map(({ asked }) => asked);
    const past = between.some(({ asked: [q0, q1], form: [c0, c1] }) =>
      q0 === q1 && (c0 === 0 || c1 === x.form.length)
    );
    return !past &&
      unexplainedSpans(all, [...spans, ...placed]).length === 0 &&
      [[all, spans], [x.form.length, kept]].every(([n, said]) =>
        unexplainedSpans(n as number, said as Span[])
          .every(([s, e]) => e - s < W)
      ) &&
      survives(
        W,
        x.content,
        [[0, x.form.length]],
        runs.map(({ form }) => form),
      ) &&
      survives(W, this.content, [[0, all]], runs.map(({ asked }) => asked));
  }

  /** The reading the question does not tell the experience from — the experience
   *  itself, where it does not say it — or null when it asks it. */
  against(id: number, proposed: readonly number[]): number | null {
    let told = this.told.get(proposed);
    if (told === undefined) this.told.set(proposed, told = new Map());
    let against = told.get(id);
    if (against === undefined) {
      const x = this.at(id);
      against = x === null ? id : this.untold(x, proposed);
      told.set(id, against);
    }
    return against;
  }

  /** The reading `x` is not told from; null where the question asks it.  One in
   *  whose place the question writes what `x` says is no other reading of it. */
  private untold(x: Experience, proposed: readonly number[]): number | null {
    if (bytesEqual(x.form, this.asked)) return null;
    const rivals = this.rivals(x, proposed);
    const against = !this.says(x) || this.isReplaced(x, rivals)
      ? x.id
      : rivals.find((y) => !this.tells(x, y) && !this.isGivenTo(x, y))
        ?.id ??
        this.asksAnotherFact(x) ??
        (this.isIts(x) ? null : x.id);
    return against === null || this.isOnlyOf(x.id, proposed) ? null : against;
  }

  /** The form within `x` that leads to its fact and to others, where the
   *  question names another of them, by more than it writes of `x`: `mother`
   *  stands in `grandmother`, and where the other questions of the kind go by
   *  the father, so does this one. */
  private asksAnotherFact(x: Experience): number | undefined {
    const { ctx } = this, { store } = ctx, { id, form, fact } = x;
    if (fact === undefined) return undefined;
    // What the question writes of a form, and what of it names its fact.
    const writes = (z: Experience): number =>
      spanBytes(unionSpans([
        ...this.laid(z).spans,
        ...askedEvidence(ctx, z.id, z.fact!),
      ]));
    return store.prevFirst(fact, hubBound(ctx)).find((from) => {
      const y = from === id ? null : this.at(from);
      return y?.fact !== undefined && y.fact !== fact &&
        indexOf(form, y.form, 0) >= 0 &&
        askedEvidence(ctx, from, fact).length === 0 &&
        writes(y) > writes(x);
    });
  }

  /** Whether the question says an experience: every byte of what it is about, or
   *  all of its form but damage; or evidence of it, and what it is about but
   *  damage, or, where nothing it says twice tells what that is, as much of it
   *  as it leaves out, and nothing in the place of the answer the form writes. */
  private says(x: Experience): boolean {
    const about = this.subject(x);
    const said = spanBytes(clipped(about, this.laid(x).kept));
    return said === spanBytes(about) || this.writes(x, this.all(x)) ||
      this.evidence(x) && (this.writes(x, about) ||
          (!this.isTwice(x) && this.writesMost(x, about) &&
            this.isOpen(x, unexplainedSpans(x.form.length, about))) ||
          this.agrees(x, about));
  }

  /** Whether the question says an experience in other words: two places of the
   *  form agree on it, a part of what it is `about` and another, each two windows
   *  of the question that are no frame. */
  private agrees(x: Experience, about: readonly Span[]): boolean {
    const places = this.places(x);
    return places.length >= AGREEMENT &&
      this.places(x, about).length > 0;
  }

  /** Whether the question names `x` by what is its own beside the other: in two
   *  places of it, or, in one, most of what it is about: what the experience
   *  itself tells, or, where it tells none, all that is its own. */
  private isNamedBeside(x: Experience, y: Experience): boolean {
    const own = this.own(x, y), places = this.places(x, own);
    const about = this.isTwice(x) ? this.subject(x) : own;
    return places.length >= AGREEMENT ||
      places.some((place) =>
        dominates(
          spanBytes(clipped(clipped(about, own), [place])),
          spanBytes(about),
        )
      );
  }

  /** Where the question writes two windows, that are no frame, of these parts of
   *  a form, all of it if none is given. */
  private places(
    x: Experience,
    parts: readonly Span[] = [[0, x.form.length]],
  ): Span[] {
    const least = twoQuanta(this.ctx.space.maxGroup);
    return this.laid(x).runs.filter(({ form, asked }) =>
      clipped([form], parts).some(([s, e]) => e - s >= least) &&
      !framing(this.ctx, this.raw.subarray(...asked))
    ).map(({ form }) => form);
  }

  /** Whether the question writes less than a window in the place of any of these
   *  parts of a form. */
  private isOpen(x: Experience, parts: readonly Span[]): boolean {
    return this.laid(x).between.every(({ form, asked: [s, e] }) =>
      e - s < this.ctx.space.maxGroup || clipped([form], parts).length === 0
    );
  }

  /** Whether the experience itself tells what it is about: its form and what
   *  followed both say it. */
  private isTwice(x: Experience): boolean {
    this.subject(x);
    return x.twice;
  }

  /** Whether what the question writes of an experience is its own: all of the
   *  form but damage, or, of a form it leaves a window out of, what no other of
   *  the store holds together. */
  private isIts(x: Experience): boolean {
    const { ctx } = this, W = ctx.space.maxGroup;
    const { kept, runs } = this.laid(x);
    if (unexplainedSpans(x.form.length, kept).every(([s, e]) => e - s < W)) {
      return true;
    }
    const said = runs.filter(({ form }) =>
      form[1] - form[0] >= W || clipped([form], this.subject(x)).length > 0
    ).map(({ asked }) => asked);
    const most = longest(said);
    return most[1] - most[0] >= W &&
      heldElsewhere(ctx, this.raw, most, x.id, x.fact ?? x.id, said) ===
        "apart";
  }

  /** Whether of what stands on `parts` of a form, all it says if none is given,
   *  the question writes as much as it leaves out: what is written against what
   *  is not, two contents each read alone.  What stands where they meet neither
   *  says, so they make no whole of the form. */
  private writesMost(
    x: Experience,
    parts: readonly Span[] = this.all(x),
  ): boolean {
    const said = clipped(this.laid(x).kept, parts);
    const [held, left] = contrast(x.content, said, parts);
    return held >= left;
  }

  /** Whether what the question writes of an experience is evidence of it: more
   *  than the one window another writes as often, and of what it is about a
   *  window at least, not only what every form writes. */
  private evidence(x: Experience): boolean {
    const W = this.ctx.space.maxGroup, { kept } = this.laid(x);
    const said = clipped(this.subject(x), kept);
    return spanBytes(kept) > W && said.some(([s, e]) => e - s >= W) &&
      !said.every((part) => framing(this.ctx, x.raw.subarray(...part)));
  }

  /** The longest run of the question an experience says, where it is no frame and
   *  leaves two windows of it at most: its form, where the question puts nothing
   *  in the place of a part of it, or what followed.  Of a stretch, only what is
   *  told, what followed or a form nothing follows: how others close a question
   *  (`Thank you very much!`) is no topic. */
  private run(x: Experience): Span {
    return x.run ??= longest(
      [
        ...((this.within !== undefined && x.followed.length > 0) ||
            this.laid(x).between.some(stands)
          ? []
          : [x.form]),
        x.followed,
      ].map((said) =>
        sharedStretches(this.ctx, this.asked, said)
          .filter(({ len }) =>
            len + twoQuanta(this.ctx.space.maxGroup) >= this.asked.length
          )
          .map(({ qs, len }): Span => [qs, qs + len])
          .find((run) =>
            !framing(
              this.ctx,
              this.raw.subarray(...run),
              this.ctx.space.maxGroup,
            )
          ) ??
          [0, 0]
      ),
    );
  }

  /** Whether the question is a piece of `x`: it writes nothing, but for a
   *  window, that `x` does not say in one run that is no frame, whatever of `x`
   *  that run is about. */
  private isPieceOf(x: Experience): boolean {
    const W = this.ctx.space.maxGroup, [s, e] = this.run(x);
    return e - s > W && e - s + W >= this.asked.length;
  }

  /** Whether the question is a piece of `x`, and of no other experience proposed
   *  that says as much of it: nothing is asked of what it names but who speaks
   *  of it. */
  isOnlyOf(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    if (x === null || !this.isPieceOf(x)) return false;
    const mine = this.whose(x.id), W = this.ctx.space.maxGroup;
    const said = ([s, e]: Span): number => e - s;
    return proposed.flatMap((id) => this.whose(id)).every((id) => {
      const y = mine.includes(id) ? null : this.at(id);
      return y === null || said(this.run(y)) + W < said(this.run(x));
    });
  }

  /** The forms whose experience a proposed one is: itself, where it leads on;
   *  what led to it; or, a piece of forms, each that has it. */
  private whose(id: number): number[] {
    const { ctx } = this, { store } = ctx, cap = hubBound(ctx);
    const led = (at: number): number[] =>
      store.hasNext(at) ? [at] : store.prevFirst(at, cap);
    const own = led(id);
    return own.length > 0
      ? own
      : edgeAncestors(ctx, id, corpusN(ctx)).roots.flatMap(led);
  }

  /** Whether the question writes another thing in the place of a piece of the
   *  form: here, or, of a stretch, where it was cut from, and most of that piece is
   *  not what was answered. */
  private isReplaced(x: Experience, rivals: readonly Experience[]): boolean {
    return this.replaced(x, rivals).length > 0 || this.isExchanged(x) ||
      (this.within?.replacedOf(x.id, rivals) ?? [])
        .some(({ form }) =>
          !dominates(
            spanBytes(clipped(this.laid(x).kept, [form])),
            form[1] - form[0],
          )
        );
  }

  /** Whether two parts of the form, neither of them frame, stand each in the
   *  other's place around what lies between them: `did A defeat B`, of `did B
   *  defeat A`.  Of an experience that tells what it is about, both are told by
   *  what followed too: the rest of it is a way of asking, wherever it stands.  A
   *  part that only moved leaves its place to none, and a form that says next to
   *  nothing besides the two (`A and B`) tells no place of either. */
  private isExchanged(x: Experience): boolean {
    const { runs } = this.laid(x), W = this.ctx.space.maxGroup;
    const beside = ([, end]: Span, [start]: Span): boolean =>
      start >= end && start - end < W;
    const told: Span[] = this.isTwice(x)
      ? alignRuns(this.ctx, x.form, x.followed).map(({ qs, qe }) => [qs, qe])
      : [[0, x.form.length]];
    const says = ({ form, asked }: Laid["runs"][0]): boolean =>
      dominates(spanBytes(clipped(told, [form])), form[1] - form[0]) &&
      !framing(this.ctx, this.raw.subarray(...asked));
    return runs.some((mid, i) => {
      const [a, b] = [runs[i - 1], runs[i + 1]];
      return a !== undefined && b !== undefined &&
        beside(a.form, mid.form) && beside(mid.form, b.form) &&
        beside(b.asked, mid.asked) && beside(mid.asked, a.asked) &&
        says(a) && says(b) &&
        x.form.length - spanBytes([a.form, b.form]) >= twoQuanta(W);
    });
  }

  /** Whether in the place of a piece of `y` the question writes what `x` is
   *  about, and `x` says it. */
  private isGivenTo(x: Experience, y: Experience): boolean {
    return this.given(x, y).some((gap) => this.isSaidBy(x, gap));
  }

  /** The places of a piece of `y` where the question writes what `x` is about. */
  private given(x: Experience, y: Experience): Laid["between"] {
    const about = this.written(x, this.subject(x));
    return this.replaced(y, [x]).filter(({ asked }) =>
      dominates(spanBytes(clipped(about, [asked])), asked[1] - asked[0])
    );
  }

  private replacedOf(
    id: number,
    rivals: readonly Experience[],
  ): Laid["between"] {
    const x = this.at(id);
    return x === null ? [] : this.replaced(
      x,
      this.rivals(x, [...rivals.map((y) => y.id), ...this.proposed]),
    );
  }

  private replaced(
    x: Experience,
    rivals: readonly Experience[],
  ): Laid["between"] {
    return this.laid(x).between.filter((gap) =>
      this.isOtherThing(x, gap, rivals)
    );
  }

  /** The proposed forms that explain something of the question, those that
   *  explain most of it first — on a tie the one that leads somewhere, then the
   *  earlier proposed. */
  byExplained(proposed: readonly number[]): number[] {
    const leads = (id: number): number => Number(this.ctx.store.hasNext(id));
    const explained = (id: number): number => {
      const x = this.at(id);
      return x === null ? 0 : x.explained ??= Math.max(
        ...[x.form, concat2(x.form, x.followed)].map((said) =>
          placed(this.content, contentOf(said))
        ),
      );
    };
    return [...new Set(proposed)]
      .map((id) => ({ id, most: explained(id) }))
      .filter(({ most }) => most > 0)
      .sort((a, b) => b.most - a.most || leads(b.id) - leads(a.id))
      .map(({ id }) => id);
  }

  /** The spans of the question an experience accounts for: what it writes in the
   *  order the question does, and elsewhere what no other experience proposed,
   *  but one that is a piece of it, is written whole to say. */
  spans(id: number, proposed: readonly number[]): Span[] {
    const x = this.at(id);
    if (x === null) return [];
    const { ordered, spans } = this.laid(x), all = this.asked.length;
    const read = ordered.map(({ asked }) => asked);
    const whole = proposed.flatMap((other): Span[] => {
      const y = other === id || !this.ctx.store.hasNext(other)
        ? null
        : this.at(other);
      if (y === null || indexOf(x.form, y.form, 0) >= 0) return [];
      const at = indexOf(this.asked, y.form, 0);
      return at < 0 ? [] : [[at, at + y.form.length]];
    });
    return unionSpans([
      ...read,
      ...clipped(spans, unexplainedSpans(all, [...read, ...whole])),
      ...(this.isPieceOf(x) ? [this.run(x)] : []),
    ]);
  }

  /** Whether the question quotes a form: a run it writes of it, no frame, is a
   *  window at least of what the form tells it is about, or of any of it where it
   *  tells none, and no other experience says it.  `by` are the spans said to
   *  quote it, all the two share when none are. */
  quotes(id: number, by?: readonly Span[]): boolean {
    const x = this.at(id), { ctx } = this;
    if (x === null) return false;
    const W = ctx.space.maxGroup;
    const about: readonly Span[] = this.isTwice(x)
      ? this.subject(x)
      : [[0, x.form.length]];
    return (by ?? this.laid(x).runs.map(({ asked }) => asked)).some((span) => {
      const at = indexOf(x.form, this.asked.subarray(...span), 0);
      return at >= 0 &&
        clipped(about, [[at, at + span[1] - span[0]]])
          .some(([s, e]) => e - s >= W) &&
        !framing(ctx, this.raw.subarray(...span)) &&
        heldElsewhere(ctx, this.raw, span, id, x.fact ?? id) === "apart";
    });
  }

  /** Whether the question names what a form is about: it quotes the form, and,
   *  where nothing the form says twice tells what that is, it writes as much of
   *  it as it leaves out. */
  names(id: number, by?: readonly Span[]): boolean {
    const x = this.at(id);
    return x !== null && this.quotes(id, by) &&
      (this.isTwice(x) || this.writesMost(x, this.subject(x)));
  }

  /** Where the question names a form apart from the one `beside` it: what it
   *  quotes of it ({@link quotes}), of the windows that neither the other nor its
   *  fact says. */
  apart(id: number, beside: number): Span[] {
    const x = this.at(id), y = this.at(beside), W = this.ctx.space.maxGroup;
    if (x === null || y === null) return [];
    const [form, followed] = [y.form, y.followed].map((b) => windowIndex(b, W));
    const theirs: Span[] = [];
    for (let o = 0; o + W <= this.asked.length; o++) {
      const window = latin1(this.asked.subarray(o, o + W));
      if (form.has(window) || followed.has(window)) theirs.push([o, o + 1]);
    }
    // Less than half a window beside what the other writes is chance.
    const rest = unexplainedSpans(
      this.asked.length,
      theirs.map(([s, e]): Span => [s, e - 1 + W]),
    );
    // Where a window it writes opens, and none of the other's does.
    return clipped(
      alignRuns(this.ctx, this.asked, x.form).flatMap(({ qs, qe }): Span[] =>
        qe - qs < W ? [] : [[qs, qe - W + 1]]
      ),
      unexplainedSpans(this.asked.length, theirs),
    ).map(([s, e]): Span => [s, e - 1 + W])
      .filter((span) =>
        2 * spanBytes(clipped([span], rest)) >= W && this.quotes(id, [span])
      );
  }

  /** What the question puts in the place of what a form opens with, where it is
   *  the thing `beside` tells: that opening, and the thing as its form writes it,
   *  each but for what the two forms share, which is neither's.  The question
   *  names the form by what stands past it, most of it or two windows of it in
   *  one place, and goes on there as the form does;
   *  naming it before, it asks the form's own question of the thing. */
  opening(id: number, beside: number): { seat: Span; put: Uint8Array } | null {
    const x = this.at(id), y = this.at(beside);
    if (x === null || y === null) return null;
    const [first] = this.own(x, y);
    // Less than a window of it, written still, is chance.
    const gap = first &&
      this.laid(x).between.find(({ form }) =>
        clipped([form], [first]).length > 0 &&
        form[0] - first[0] < this.ctx.space.maxGroup
      );
    if (gap === undefined) return null;
    const quoted = this.apart(beside, id);
    const thing = longest(clipped(quoted, [gap.asked]));
    const at = indexOf(y.form, this.asked.subarray(...thing), 0);
    const [put] = clipped(
      [[at, at + thing[1] - thing[0]]],
      this.own(y, x),
    );
    // Nothing is displaced where the form is written on from its opening.
    const seat: Span = [first[0], Math.min(first[1], gap.form[1])];
    const past: Span[] = [[seat[1], x.form.length]];
    return thing[1] === thing[0] || put === undefined || seat[1] <= seat[0] ||
        !this.writesMost(x, past) && this.places(x, past).length === 0 ||
        this.apart(id, beside).some(([s]) => s < gap.asked[0]) ||
        !this.goesOn(id, gap.form[1], quoted)
      ? null
      : {
        seat,
        put: y.raw.subarray(...put),
      };
  }

  /** Whether one of two forms tells the thing the other is told of, which its form
   *  and what followed it both write: they are a chain, and neither stands beside
   *  the other. */
  chained(id: number, beside: number): boolean {
    const x = this.at(id), y = this.at(beside), W = this.ctx.space.maxGroup;
    const leads = (from: Experience, to: Experience): boolean => {
      const { followed } = from;
      const shared = (by: Uint8Array): Span[] =>
        alignRuns(this.ctx, followed, by).map(({ qs, qe }): Span => [qs, qe]);
      return clipped(
        clipped(shared(to.form), shared(to.followed)),
        unexplainedSpans(followed.length, shared(from.form)),
      ).some(([s, e]) =>
        e - s >= W && !framing(this.ctx, followed.subarray(s, e))
      );
    };
    return x !== null && y !== null && (leads(x, y) || leads(y, x));
  }

  /** Whether what followed a form is news beside it: it is a name or a question,
   *  and what is told is the fact. */
  leads(id: number): boolean {
    const x = this.at(id);
    return x !== null &&
      unexplainedSpans(
        x.followed.length,
        alignRuns(this.ctx, x.followed, x.form)
          .map(({ qs, qe }): Span => [qs, qe]),
      ).some(([s, e]) =>
        e - s >= this.ctx.space.maxGroup &&
        !framing(this.ctx, x.followed.subarray(s, e))
      );
  }

  /** Whether two forms tell the same, each of its own thing: what is asked of
   *  both is asked of each. */
  alike(id: number, beside: number): boolean {
    const x = this.at(id), y = this.at(beside);
    return x !== null && y !== null &&
      this.isNewsIn(y, x.followed);
  }

  /** Whether the question goes on as a form does from `from`, as far as it goes:
   *  it puts less than a window in the place of any of the rest, but for what is
   *  of the spans `beside`. */
  goesOn(id: number, from: number, beside: readonly Span[]): boolean {
    const x = this.at(id);
    return x !== null &&
      this.laid(x).between.every(({ form, asked }) =>
        form[1] <= from ||
        unexplainedSpans(asked[1], [[0, asked[0]], ...beside])
          .every(([s, e]) => e - s < this.ctx.space.maxGroup)
      );
  }

  /** Whether the question writes every byte of the form. */
  full(id: number): boolean {
    const x = this.at(id);
    return x !== null &&
      unexplainedSpans(x.form.length, this.laid(x).kept).length === 0;
  }

  /** Whether the question writes another thing in the place of a piece of the
   *  form. */
  replaces(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    return x !== null && this.isReplaced(x, this.rivals(x, proposed));
  }

  /** Whether the question starts to write what a form is about and goes on to
   *  another thing (`Herman Willkie`, of `Herman Weiss`): it names another.  What
   *  the form says past that (`date of birth`) is no part of the name.  Of a
   *  question that asks the form this may be another way of asking
   *  ({@link replaces}); a name put in the place of another is said no other
   *  way. */
  breaksOff(id: number): boolean {
    const x = this.at(id), W = this.ctx.space.maxGroup;
    if (x === null) return false;
    const about = this.subject(x);
    return this.laid(x).between.some(({ form, asked: [s, e], beside }) => {
      const gone = spanBytes(clipped([form], about));
      const [less, more] = [e - s, gone].sort((a, b) => a - b);
      return about.some(([a, b]) => form[0] - a >= W && form[0] < b) &&
        beside >= more && more >= W && dominates(less, W) &&
        !framing(this.ctx, this.raw.subarray(s, e));
    });
  }

  /** Whether what the question writes `by` these spans, where it names a form,
   *  leaves out most of what that is about, and past them it goes on to what the
   *  form does not say (`Ismael Moreno`, of `Ismael Vidal date of death`): the
   *  name is another's.  A name it leaves there (`the spouse of Bess?`) is that
   *  one's. */
  isAnothers(id: number, by: readonly Span[]): boolean {
    const x = this.at(id), W = this.ctx.space.maxGroup;
    if (x === null) return false;
    const about = this.subject(x);
    const said = by.flatMap(([s, e]): Span[] => {
      const at = indexOf(x.form, this.asked.subarray(s, e), 0);
      return at < 0 ? [] : [[at, at + e - s]];
    });
    const [held, left] = contrast(
      x.content,
      clipped(about, unionSpans([...said, ...this.laid(x).kept])),
      about,
    );
    const past = Math.max(...by.map(([, e]) => e));
    return held < left &&
      unexplainedSpans(this.asked.length, [[0, past], ...this.laid(x).spans])
        .some(([s, e]) =>
          e - s >= W && !framing(this.ctx, this.raw.subarray(s, e))
        );
  }

  /** Whether the question writes all of a form, or all but damage. */
  writesAll(id: number): boolean {
    const x = this.at(id);
    return x !== null && this.writes(x, this.all(x));
  }

  /** Whether the question writes something, and no frame, between two parts of a
   *  form: what the form has there is not left unsaid. */
  fills(id: number): boolean {
    const x = this.at(id);
    return x !== null &&
      this.laid(x).between.some(({ asked: [s, e], form }) =>
        form[0] > 0 && form[1] < x.form.length &&
        2 * (e - s) >= this.ctx.space.maxGroup &&
        !framing(this.ctx, this.raw.subarray(s, e))
      );
  }

  /** WHETHER A FORM IS ANOTHER INSTANCE OF THE QUESTION, which does not ask it:
   *  its frame around another filler ({@link otherInstance}), or another thing
   *  in the place of most of it, and nothing past it.  The two share a frame,
   *  and no thing: it evidences the frame, and is no analog and no constraint
   *  of what is asked. */
  isAnother(id: number, proposed: readonly number[]): boolean {
    const x = this.at(id);
    if (x === null || this.asks(id, proposed)) return false;
    if (otherInstance(this.ctx, x.raw) !== null) return true;
    const { spans, between } = this.laid(x);
    return !this.writesMost(x) &&
      this.isReplaced(x, this.rivals(x, proposed)) &&
      unexplainedSpans(
        this.asked.length,
        [...spans, ...between.map(({ asked }) => asked)],
      ).every(([s, e]) => e - s < this.ctx.space.maxGroup);
  }

  /** WHAT IS OWED: whether what the question writes past the forms `ids` is told
   *  by another experience, and not by them, by the `answer` read off them, or
   *  by another form the question asks, nor led to it.  Told a step past what
   *  followed it, it goes on from there, wherever it is written.  What stands
   *  around the forms asks of them what they do not say, where the store holds
   *  it: on one side alone it may be an address.  What it never held asks
   *  nothing that could be told. */
  owes(
    ids: readonly number[],
    answer: Uint8Array,
    accounted: readonly Span[],
    proposed: readonly number[],
  ): boolean {
    const { ctx, asked } = this;
    const xs = ids.flatMap((id) => this.at(id) ?? []);
    const own = unionSpans(xs.flatMap((x) => this.laid(x).spans));
    if (own.length === 0) return false;
    const W = ctx.space.maxGroup, voiced = offsetCanon(ctx, answer);
    const shared = (a: Uint8Array, b: Uint8Array): Span[] =>
      alignRuns(ctx, a, b).map(({ qs, qe }): Span => [qs, qe]);
    // What leads to a thing the answer speaks of is answered by it.
    const leads = ({ form, followed }: Experience): boolean =>
      clipped(
        unexplainedSpans(followed.length, [
          ...shared(followed, form),
          ...shared(followed, asked),
        ]),
        shared(followed, voiced),
      ).some(([s, e]) => e - s >= W);
    const all = proposed.flatMap((id) =>
      ids.includes(id) ? [] : this.at(id) ?? []
    );
    const others = all.filter((y) => !leads(y));
    // What the question writes of another way to the same fact, or around a thing
    // where an experience that tells the same of another writes it around that
    // one, is how the fact is asked.
    const alike = all.filter((y) =>
      xs.some((x) =>
        y.fact !== undefined && y.fact === x.fact ||
        this.given(x, y).length > 0 && this.isNewsIn(y, x.followed)
      )
    );
    const left = unexplainedSpans(asked.length, [
      ...own,
      ...accounted,
      ...[...xs.map((x) => x.followed), voiced]
        .flatMap((said) => shared(asked, said)),
      ...others.filter((y) =>
        y.followed.length > 0 && this.asks(y.id, proposed)
      )
        .flatMap((y) => this.laid(y).spans),
      ...alike.flatMap((y) => this.laid(y).spans),
    ]);
    const [from, to] = longest(own);
    // Less than a window says nothing: the mark a question closes with.
    const past = left.filter(([s, e]) => e - s >= W);
    const told = (said: Uint8Array): Span[] => {
      const runs = shared(asked, said);
      return past.flatMap((part) =>
        clipped([part], runs).filter(([s, e]) =>
          e - s >= W && !byChance(W, [e - s], part[1] - part[0], said.length)
        )
      );
    };
    // What one alone of several says there is its own filler.
    const onward = others.flatMap((y) => this.onward(y)).map(told);
    const on = onward.some((mine, i) =>
      onward.length < AGREEMENT
        ? mine.length > 0
        : onward.some((theirs, j) =>
          j > i && clipped(mine, theirs).some(([s, e]) => e - s >= W)
        )
    );
    const known = past.filter((part) => this.isKnown(part));
    // What the store tells next of what was answered, in two windows that are no
    // frame, is where the question goes on to.
    const next = xs.flatMap((x) => this.onward(x)).flatMap(told).some((
      [s, e],
    ) => e - s >= twoQuanta(W) && !framing(ctx, this.raw.subarray(s, e)));
    return on || next ||
      known.some(([, e]) => e <= from) && known.some(([s]) => s >= to);
  }

  /** Whether a step that says `said` answers what the question writes past what is
   *  `accounted` for and what the answers so far, `told`, say: as much as it
   *  leaves out of one part, two windows of it at least.  A word every form
   *  writes pays nothing alone; a part said whole is what was asked, however
   *  common each of its words is. */
  tellsPast(
    said: Uint8Array,
    told: readonly Uint8Array[],
    accounted: readonly Span[],
  ): boolean {
    const { ctx, asked } = this, W = ctx.space.maxGroup;
    const shared = (by: Uint8Array): Span[] =>
      alignRuns(ctx, asked, offsetCanon(ctx, by))
        .map(({ qs, qe }): Span => [qs, qe]);
    const runs = shared(said);
    return unexplainedSpans(asked.length, [
      ...accounted,
      ...told.flatMap(shared),
    ]).some((part) => {
      const says = spanBytes(unionSpans(clipped([part], runs)));
      return says >= twoQuanta(W) && 2 * says >= part[1] - part[0];
    });
  }

  /** Whether `said` says most of what an experience tells: what followed it, but
   *  for what its form says already. */
  private isNewsIn(y: Experience, said: Uint8Array): boolean {
    const shared = (by: Uint8Array): Span[] =>
      alignRuns(this.ctx, y.followed, by).map(({ qs, qe }): Span => [qs, qe]);
    const parts = unexplainedSpans(y.followed.length, shared(y.form));
    const [held, left] = contrast(
      contentOf(y.followed),
      clipped(shared(said), parts),
      parts,
    );
    return held > 0 && held >= left;
  }

  /** Whether the store holds a part of the question: most of it, in stretches it
   *  writes. */
  private isKnown([s, e]: Span): boolean {
    return dominates(spanBytes(unionSpans(this.stretches([s, e]))), e - s);
  }

  /** What follows what followed an experience. */
  private onward(y: Experience): Uint8Array[] {
    const next = y.fact === undefined
      ? undefined
      : guidedFirst(this.ctx, y.fact, true);
    const form = next === undefined ? undefined : this.at(next)?.form;
    return form === undefined ? [] : [form];
  }

  /** Whether the forms `ids` tell the same of whatever fills the place the
   *  question fills otherwise: each writes a thing of its own there, and none
   *  that leads elsewhere writes the rest. */
  vary(ids: readonly number[], proposed: readonly number[]): boolean {
    const xs = ids.flatMap((id) => this.at(id) ?? []);
    return xs.every((x) =>
      this.isIts(x) &&
      this.laid(x).between.every((gap) =>
        !this.isOtherThing(x, gap, this.rivals(x, proposed)) ||
        xs.some((y) =>
          y !== x && clipped(
              unexplainedSpans(
                x.form.length,
                alignRuns(this.ctx, x.form, y.form)
                  .map(({ qs, qe }): Span => [qs, qe]),
              ),
              [gap.form],
            ).length > 0
        )
      )
    );
  }
}

/** Whether what the question writes in a place is of a size with what is
 *  missing from it. */
const ofASize = ({ asked, form }: Laid["between"][0]): boolean => {
  const [less, more] = [asked, form].map(([s, e]) => e - s)
    .sort((a, b) => a - b);
  return dominates(less, more);
};

/** Whether it stands for that: the place is known besides. */
const stands = (gap: Laid["between"][0]): boolean =>
  gap.anchored && ofASize(gap);

/** Whether two parts agree by chance, as a piece of a name inside another name:
 *  on less than each writes otherwise, and on no run of two windows, which no
 *  length of the rest makes a coincidence ({@link twoQuanta}). */
const byChance = (
  W: number,
  agreed: readonly number[],
  a: number,
  b: number,
): boolean => {
  const all = agreed.reduce((n, run) => n + run, 0);
  return all < Math.min(a, b) - all && Math.max(0, ...agreed) < twoQuanta(W);
};

/** The runs two streams share in order that are no chance: the longest, and
 *  what the parts before it agree on, and the parts after it, each part read the
 *  same way.  A run's part is what lies between the nearest longer ones, so the
 *  runs are read shortest first, once each. */
function settled(
  W: number,
  runs: readonly Run[],
  ends: readonly [number, number],
): Run[] {
  const mass = runs.map((r) => r.qe - r.qs), agreed = [...mass];
  const longer = (step: 1 | -1): number[] => {
    const near: number[] = [], open: number[] = [];
    for (
      let i = step > 0 ? 0 : runs.length - 1;
      i >= 0 && i < runs.length;
      i += step
    ) {
      // Of runs as long, the first is read last.
      while (
        open.length > 0 &&
        (mass[open.at(-1)!] < mass[i] ||
          (step < 0 && mass[open.at(-1)!] === mass[i]))
      ) open.pop();
      near[i] = open.at(-1) ?? -1;
      open.push(i);
    }
    return near;
  };
  const before = longer(1), after = longer(-1);
  const order = runs.map((_, i) => i)
    .sort((a, b) => mass[a] - mass[b] || b - a);
  const over = order.map(() => -1), chance = order.map(() => false);
  for (const i of order) {
    const [l, r] = [before[i], after[i]];
    if (l < 0 && r < 0) continue;
    over[i] = l < 0 || (r >= 0 && mass[r] <= mass[l]) ? r : l;
    const [q0, c0] = l < 0 ? [0, 0] : [runs[l].qe, runs[l].cs + mass[l]];
    const [q1, c1] = r < 0 ? ends : [runs[r].qs, runs[r].cs];
    chance[i] = byChance(W, [agreed[i] - mass[i], mass[i]], q1 - q0, c1 - c0);
    if (!chance[i]) agreed[over[i]] += agreed[i];
  }
  for (const i of order.reverse()) {
    if (over[i] >= 0 && chance[over[i]]) chance[i] = true;
  }
  return runs.filter((_, i) => !chance[i]);
}

/** What two streams share out of order and by no chance, the longest first, of
 *  what is `free` of each: the pieces of every stretch free in both, against
 *  the free parts they stand in.  It reads each stretch once. */
function elsewhere(
  W: number,
  stretches: ReturnType<typeof sharedStretches>,
  free: readonly [readonly Span[], readonly Span[]],
): Run[] {
  const [q, c] = free.map((parts) => {
    const open = new Uint8Array(Math.max(0, ...parts.map(([, e]) => e)));
    for (const [s, e] of parts) open.fill(1, s, e);
    return open;
  });
  let left = Math.min(...free.map(spanBytes));
  /** The length of the free part around `[s, e)`, read no further than `most`
   *  past which it makes no difference. */
  const around = (open: Uint8Array, s: number, e: number, most: number) => {
    while (open[s - 1] === 1 && e - s < most) s--;
    while (open[e] === 1 && e - s < most) e++;
    return e - s;
  };
  const found: Run[] = [];
  for (const { qs, cs, len } of stretches) {
    if (left === 0) break;
    for (let i = 0; i < len; i++) {
      const from = i;
      while (i < len && q[qs + i] === 1 && c[cs + i] === 1) i++;
      if (i === from) continue;
      const run = { qs: qs + from, qe: qs + i, cs: cs + from };
      const [a, b] = [
        around(q, run.qs, run.qe, 2 * len + 1),
        around(c, run.cs, cs + i, 2 * len + 1),
      ];
      // Two parts may share the byte of the question they meet at; what is told of
      // the form already is not told by this one again.
      let [lo, hi] = [from, i];
      while (lo > 0 && c[cs + lo - 1] === 1) lo--;
      while (hi < len && c[cs + hi] === 1) hi++;
      if (byChance(W, [hi - lo], a, b)) continue;
      q.fill(0, run.qs, run.qe);
      c.fill(0, run.cs, cs + i);
      left -= i - from;
      found.push(run);
    }
  }
  return found;
}

/** The runs two short parts share, whatever their order, each where it stands in
 *  the one and in the other, and its length: the longest first, and of the rest
 *  those of a gram at least. */
function symbolRuns(
  a: Uint8Array,
  b: Uint8Array,
): Array<[number, number, number]> {
  const [x, y] = [Int16Array.from(a), Int16Array.from(b)];
  const runs: Array<[number, number, number]> = [];
  for (;;) {
    const run = longestCommon(x, y), [i, j, n] = run;
    if (n < (runs.length === 0 ? 1 : SCALES[0])) return runs;
    runs.push(run);
    x.fill(-1, i, i + n);
    y.fill(-2, j, j + n);
  }
}

/** The longest run two short parts share: where it stands in each, and its
 *  length. */
function longestCommon(
  a: Int16Array,
  b: Int16Array,
): [number, number, number] {
  let best: [number, number, number] = [0, 0, 0];
  a.forEach((_, i) =>
    b.forEach((_, j) => {
      let n = 0;
      while (i + n < a.length && j + n < b.length && a[i + n] === b[j + n]) n++;
      if (n > best[2]) best = [i, j, n];
    })
  );
  return best;
}

/** What of a part is in the sorted `spans`, the longest first. */
function within(spans: readonly Span[], [from, to]: Span): Span[] {
  let at = 0;
  for (let end = spans.length; at < end;) {
    const mid = (at + end) >> 1;
    if (spans[mid][1] <= from) at = mid + 1;
    else end = mid;
  }
  const found: Span[] = [];
  for (; at < spans.length && spans[at][0] < to; at++) {
    found.push([Math.max(from, spans[at][0]), Math.min(to, spans[at][1])]);
  }
  return found.filter(([s, e]) => e > s)
    .sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
}

/** The longest of `spans`, the first on a tie; empty when there is none. */
function longest(spans: readonly Span[]): Span {
  return spans.reduce(
    (long, part) => part[1] - part[0] > long[1] - long[0] ? part : long,
    [0, 0],
  );
}
