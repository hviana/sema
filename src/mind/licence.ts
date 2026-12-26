// licence.ts — WHETHER WHAT A STORED FORM LEADS TO ANSWERS THE QUESTION.
//
// Whatever voices what a learnt form leads to says that this fact answers this
// question.  That is judged here, for every candidate alike, by what it declares
// it read (`MechanismResult.reads`): the question holds the form (held.ts), the
// corpus does not say that it answers another question, and the question asks
// nothing past it.

import { indexOf } from "../bytes.js";
import { AGREEMENT, phraseCap } from "../geometry.js";
import {
  clipped,
  restates,
  type Span,
  unexplainedSpans,
} from "./derivation.js";
import { CONCEPT } from "./graph-search.js";
import { explainsMost, saysIn } from "./evidence.js";
import { Held } from "./held.js";
import type { MechanismResult, Precomputed } from "./pipeline-mechanism.js";
import { read, resolve } from "./primitives.js";
import { writesForm } from "./role.js";
import { rItem, rNode } from "./trace.js";
import {
  answersOtherQuestions,
  answersUnasked,
  askedEvidence,
  guidedFirst,
} from "./choice.js";
import { hubBound } from "./scale.js";
import { licensedReading } from "./substitution.js";
import { offsetCanon } from "./align.js";
import { framing, scaffoldSpans } from "./windows.js";
import type { MindContext } from "./types.js";

/** What the question says of a form it may be answered by. */
export interface Licence {
  id: number;
  /** The spans of the question the form accounts for, and the moves reading it
   *  took: none where the question writes it in full. */
  accounted: Array<[number, number]>;
  moves: number;
  note: string;
  /** The question as it was read: itself, or as an equivalence says it. */
  held: Held;
  /** All of what is asked is this form: the question written differently, or a
   *  stretch whose question writes the rest of it.  Nothing is asked past it. */
  whole?: boolean;
}

/** A candidate as the market weighs it. */
export interface Judged extends MechanismResult {
  /** A PREMISE, NOT AN ANSWER: the question names what this speaks of and asks
   *  past it.  It competes only with silence, and is voiced only through a step
   *  taken from it: one the walk took, which the law admits when it carries what
   *  the premise left owed, or a fusion that answered it. */
  premise?: boolean;
  /** The question writes something else in place of a piece of the form this
   *  reads out: that is what it asks for, however common, and it is owed whole.
   *  A form written in full, or only damaged, is a topic answered, and leaves
   *  owed only what tells something (`scaffoldExtents`). */
  replaced?: boolean;
}

/** WHETHER A STORED FORM IS THE QUESTION: the one its bytes are, or, where it is
 *  none that leads on, one it writes but for damage ({@link Held.is}), or one
 *  it asks and its own opening leads to (`spelledWholes`). */
async function isTheQuestion(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
): Promise<boolean> {
  const itself = pre.queryResolved;
  if (itself !== null && (id === itself || ctx.store.hasNext(itself))) {
    return id === itself;
  }
  const near = (await pre.resonance()).map((h) => h.id);
  return pre.held.is(id, near) ||
    (pre.spelled().includes(id) && pre.held.asks(id, near));
}

/** The licence of a form that is the question itself: all of it is accounted
 *  for, unless the form is read backwards, to what leads to it, which explains
 *  nothing of the question.  null where the form is not the question. */
export async function licenceOfQuestion(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
): Promise<Licence | null> {
  if (!await isTheQuestion(ctx, query, pre, id)) return null;
  return {
    id,
    held: pre.held,
    whole: true,
    accounted: ctx.store.hasNext(id) ? [[0, query.length]] : [],
    moves: 0,
    note: "the form is the question",
  };
}

/** The licence of form `id` to answer the question, among the forms `proposed`;
 *  null when the question does not ask it ({@link Held.asks}), or when it is a
 *  piece of what answers other questions (`answersOtherQuestions`).  `site` is
 *  where recognition read the form in the question, when it did. */
export function licence(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
  proposed: readonly number[],
  site?: Span,
): Licence | null {
  // An equivalence the corpus shows is read before anything is weighed: the
  // question is asked as the form would say it, each such part a paid act.
  const form = read(ctx, id, phraseCap(query.length, ctx.space.maxGroup) + 1);
  const as = licensedReading(ctx, form);
  const held = as === null ? pre.held : new Held(ctx, as.bytes);
  const spans = held.spans(id, proposed);
  const rival = held.against(id, proposed);
  const { within } = pre;
  const isForm = as !== null || !held.full(id) || spans.length !== 1 ||
    writesForm(ctx, query, spans[0], id);
  // A stretch says no more of a form than the question it is cut from: what that
  // one writes in place of a part of it is no less there, unless the stretch is
  // a piece of what this one alone tells.
  const asked = rival === null && isForm &&
    !(within !== undefined && within.answered === null &&
      within.replaces(id, proposed) && !held.isOnlyOf(id, proposed));
  // One that writes some of a form, and not for another it asks, may leave to the
  // question it is cut from what that one says for both: `… of France and
  // Germany?`; what a premise answered is missing from it, whatever it writes
  // there.  That one is read among what was proposed for it too: what another
  // form contests there, no stretch settles.
  const whole = !asked && isForm && within !== undefined &&
    held.touches(id, proposed) &&
    (within.answered !== null ||
      !held.replaces(id, proposed) && !held.fills(id)) &&
    within.asks(id, proposed) && within.asks(id, within.proposed);
  if (
    !asked && !whole ||
    answersOtherQuestions(ctx, id, form.length)
  ) {
    ctx.trace?.step(
      rival === id ? "coInstanceAnchor" : "anchorNotAsked",
      [rItem(query, "query"), rNode(ctx, id, "anchor")],
      rival === null ? [] : [rNode(ctx, rival, "rival")],
      asked || whole
        ? "refused — the anchor answers other questions, and this one names " +
          "none of its continuations"
        : rival === id
        ? "refused — the question does not write what the anchor is about, or " +
          "writes something else in its place"
        : "refused — the question writes as much of what another says",
    );
    return null;
  }
  // Read backwards, it explains nothing.
  const told = !ctx.store.hasNext(id) ? [] : site ? [site] : spans;
  return {
    id,
    held,
    whole,
    accounted: told.map((span): [number, number] =>
      as === null ? [span[0], span[1]] : as.back(span)
    ),
    // A form written in full is read, not approximated.
    moves: as === null && held.full(id)
      ? 0
      : CONCEPT * (1 + (as === null ? 0 : as.parts)),
    note: "the question asks this form",
  };
}

/** Whether the `fact` a licensed form leads to is what the question asks of it:
 *  the form is all of what is asked, or the question asks nothing else of what
 *  the fact is told of ({@link Held.asksOther}). */
export async function answersAs(
  l: Licence,
  fact: number | undefined,
  pre: Precomputed,
): Promise<boolean> {
  return l.whole === true || fact === undefined ||
    !l.held.asksOther(l.id, fact, await pre.proposed());
}

/** The licence of form `id` on what the other forms a candidate used leave of
 *  the question: what it explained by one is no evidence against another. */
async function licenceOfRest(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
  used: ReadonlySet<number> = new Set(),
): Promise<Licence | null> {
  const proposed = await pre.proposed();
  const others = [...used].filter((other) =>
    other !== id && pre.held.asks(other, proposed)
  );
  if (others.length === 0) return null;
  const says = saysIn(query);
  const [rest] = unexplainedSpans(
    query.length,
    others.flatMap((other) => pre.held.spans(other, proposed)),
  ).sort((a, b) => says([b]) - says([a]));
  if (rest === undefined) return null;
  const held = new Held(ctx, query.subarray(...rest));
  // What the others explain may be what the question puts in the place of a piece
  // of this one, which the rest then only seems to ask.
  if (!held.asks(id, proposed) || pre.held.replaces(id, proposed)) return null;
  return {
    id,
    held,
    accounted: held.spans(id, proposed).map((
      [s, e],
    ) => [rest[0] + s, rest[0] + e]),
    moves: CONCEPT,
    note: "the question asks this form beside what its others explain",
  };
}

/** Whether the question names a form where it is said to ({@link Held.names}),
 *  or, of one whose fact the answer does not `tell`, quotes it
 *  ({@link Held.quotes}); and what it leads to is not other questions' alone
 *  (`answersOtherQuestions`). */
function isNamed(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  told: boolean,
  { form, by }: NonNullable<MechanismResult["names"]>[number],
): boolean {
  return (told ? pre.held.names(form, by) : pre.held.quotes(form, by)) &&
    !answersOtherQuestions(ctx, form, read(ctx, form).length);
}

/** The forms a candidate read: as it declares, or else, where it voices a fact
 *  of the store, those the store says lead to it, whatever the candidate says of
 *  itself.  What the question writes, or is written in whole, and what several
 *  forms it speaks for hold alike, where they meet, was read off no one form. */
function formsRead(
  ctx: MindContext,
  query: Uint8Array,
  r: MechanismResult,
): readonly number[] {
  // A byte is no experience: it asks no licence.
  const experiences = (ids: readonly number[]) => ids.filter((id) => id >= 0);
  const { reads = [], names = [] } = r;
  if (reads.length + names.length > 0 || r.piece === true) {
    return experiences(reads);
  }
  const fact = resolve(ctx, r.bytes);
  if (
    fact === null || indexOf(query, r.bytes, 0) >= 0 ||
    indexOf(r.bytes, query, 0) >= 0
  ) return [];
  const most = phraseCap(query.length, ctx.space.maxGroup) + r.bytes.length;
  const holds = (id: number): boolean =>
    [id, guidedFirst(ctx, id)].some((at) =>
      at !== undefined && indexOf(read(ctx, at, most), r.bytes, 0) >= 0
    );
  const spoken = [...r.used ?? []];
  return spoken.length >= AGREEMENT && spoken.every(holds)
    ? []
    : experiences(ctx.store.prevFirst(fact, hubBound(ctx)));
}

/** Whether a form is read for what it says itself: it leads to nothing, or to
 *  what it states (`Ice is cold`).  It is a fact, and nothing says what it
 *  answers; cited, it is no other instance of the question
 *  ({@link Held.isAnother}), whose seat is another filler's answer. */
function isCited(ctx: MindContext, id: number, most: number): boolean {
  const next = guidedFirst(ctx, id);
  return next === undefined ||
    indexOf(read(ctx, id, most), read(ctx, next, most), 0) >= 0;
}

/** THE ONE JUDGEMENT OF A CANDIDATE, whoever proposed it: null when what it read
 *  answers another question, else the candidate, and whether it is where the
 *  question starts from rather than what it asks.  What it read off no stored
 *  form — computed, constructed, cut from the question — stands on its own
 *  accounting.
 *
 *  Each thing voiced is owed to a form the question asks.  Forms that lead to
 *  the whole answer are other ways to it, and one asked is enough; of forms that
 *  each voice a part, every one is asked, or cited for what it says itself
 *  ({@link isCited}) beside another, where the question quotes it.
 *  A form the answer speaks of for a reason of its own is only named
 *  ({@link isNamed}).  An answer several forms lead to alike, whatever each
 *  writes where the question writes otherwise ({@link Held.vary}), is the
 *  corpus's for any filler, and none of them has to be the question's.
 *
 *  A part of the question that is all scaffolding (`scaffoldSpans`) is a piece of
 *  more than √N stored forms: whatever was read there explains nothing of it. */
export async function judge(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  candidate: MechanismResult,
): Promise<Judged | null> {
  const scaffold = scaffoldSpans(ctx, query);
  const r: MechanismResult = scaffold.length === 0 ? candidate : {
    ...candidate,
    accounted: candidate.accounted.filter(([s, e]) =>
      e - s === query.length || !scaffold.some(([a, b]) => a <= s && e <= b)
    ),
  };
  const forms = formsRead(ctx, query, r), named = r.names ?? [];
  const fact = resolve(ctx, r.bytes);
  const leads = (id: number): boolean =>
    fact !== null && ctx.store.nextFirst(id, hubBound(ctx)).includes(fact);
  const most = phraseCap(query.length, ctx.space.maxGroup) + r.bytes.length;
  // Of a form that only leads to it ({@link isCited}), the answer tells the fact
  // it is, or says where the question does not.
  const tells = (id: number): boolean => {
    if (leads(id) || isCited(ctx, id, most)) return leads(id);
    const said = read(ctx, guidedFirst(ctx, id)!, most);
    return said.length >= ctx.space.maxGroup &&
      indexOf(r.bytes, said, 0) >= 0 && indexOf(query, said, 0) < 0;
  };
  const stranger = named.find((n) =>
    !isNamed(ctx, query, pre, tells(n.form), n)
  );
  if (stranger !== undefined) {
    ctx.trace?.step(
      "notNamed",
      [rItem(query, "query"), rNode(ctx, stranger.form, "form")],
      [],
      "refused — the answer speaks of a form the question does not name",
    );
    return null;
  }
  if (forms.length === 0) {
    if (
      r.piece === true ||
      unexplainedSpans(query.length, r.accounted).length === 0
    ) return r;
    const used = [...r.used ?? []], proposed = await pre.proposed();
    // What stands on no form the question asks, nor is the fact of one it names,
    // is evidence as a whole, or none.
    if (
      !named.some(({ form }) => leads(form)) &&
      (used.length === 0 ||
        !used.every((id) => pre.held.asks(id, proposed))) &&
      leavesMost(ctx, query, r.bytes, r.accounted)
    ) return null;
    // Where one form tells what another is asked of, they are a chain, and what
    // they share, voiced for nothing they lead to, is its middle: what the
    // other says is owed.  Two asked of it alike meet there.
    const asks = (held: Held) => (id: number) =>
      ctx.store.hasNext(id) && held.asks(id, proposed);
    const said = new Held(ctx, query, r.bytes);
    const next = used.some(asks(pre.held))
      ? used.filter((id) =>
        !named.some(({ form }) => form === id) && !asks(pre.held)(id) &&
        asks(said)(id)
      )
      : [];
    if (next.length > 0) {
      const owed = next.flatMap((id) => pre.held.spans(id, proposed));
      return {
        ...r,
        premise: true,
        accounted: clipped(r.accounted, unexplainedSpans(query.length, owed))
          .map(([s, e]) => [s, e]),
      };
    }
    // The fact of a form it names is no answer where the question asks something
    // else of that, whoever read it.
    const facts = named.filter(({ form }) => leads(form));
    return facts.length > 0 &&
          facts.every(({ form }) =>
            pre.held.asksOther(form, fact!, proposed)
          ) ||
        pre.held.owes(used, r.bytes, r.accounted, proposed)
      ? { ...r, premise: true }
      : r;
  }
  // The question itself leads to it, and nothing past it is asked.
  if (forms.every(leads)) {
    for (const id of forms) {
      if ((await pre.licenceOfQuestion(id))?.whole) {
        return { ...r, premise: false, replaced: false };
      }
    }
  }
  if (
    forms.length >= AGREEMENT && forms.every(leads) &&
    pre.held.vary(forms, await pre.proposed())
  ) return isUnasked(ctx, query, pre, r.bytes, forms) ? null : r;
  const told: Licence[] = [], cited: number[] = [];
  for (const id of forms) {
    const l = await pre.licence(id) ??
      await licenceOfRest(ctx, query, pre, id, r.used);
    if (l !== null) told.push(l);
    else if (leads(id)) continue;
    else if (
      forms.length >= AGREEMENT && isCited(ctx, id, most) &&
      pre.held.quotes(id) &&
      !pre.held.isAnother(id, await pre.proposed())
    ) cited.push(id);
    else return null;
  }
  if (told.length + cited.length === 0) return null;
  // The question itself is asked, and nothing past it.
  if (cited.length === 0 && told.every((l) => l.whole)) {
    return { ...r, premise: false, replaced: false };
  }
  if (isUnasked(ctx, query, pre, r.bytes, forms)) return null;
  const proposed = await pre.proposed();
  const held = told.length === 1 ? told[0].held : pre.held;
  // What names the step from a form to what it leads to is explained with it,
  // and a form whose step is named is what the question is asked of.  Less than
  // a window names none.
  const left = unexplainedSpans(query.length, r.accounted)
    .some(([s, e]) => e - s >= ctx.space.maxGroup);
  const evidence = !left ? [] : told.flatMap(({ id }) => {
    const next = guidedFirst(ctx, id);
    return next === undefined ? [] : askedEvidence(ctx, id, next);
  });
  const accounted = [...r.accounted, ...evidence];
  // A form that is all frame (`What`) is any question's: read off nothing else,
  // the answer is this one's as what stands on no form is.
  if (
    forms.every((id) => framing(ctx, read(ctx, id, most))) &&
    leavesMost(ctx, query, r.bytes, accounted)
  ) return null;
  const ids = [...told.map((l) => l.id), ...cited];
  const answered = await Promise.all(
    told.map((l) =>
      answersAs(l, leads(l.id) ? fact! : guidedFirst(ctx, l.id), pre)
    ),
  );
  const premise = answered.includes(false) && !answered.includes(true) ||
    held.owes(ids, r.bytes, accounted, proposed);
  return {
    ...r,
    accounted,
    premise,
    replaced: premise ||
      told.some((l) => !l.whole && l.held.replaces(l.id, proposed)),
  };
}

/** Whether what is accounted for leaves most of what the question says, its
 *  scaffolding aside, unexplained: the answer is no evidence as a whole. */
function leavesMost(
  ctx: MindContext,
  query: Uint8Array,
  answer: Uint8Array,
  accounted: readonly Span[],
): boolean {
  if (
    explainsMost(offsetCanon(ctx, query), accounted, scaffoldSpans(ctx, query))
  ) return false;
  ctx.trace?.step(
    "unexplained",
    [rItem(query, "query"), rItem(answer, "answer")],
    [],
    "refused — read off no form the question asks for itself, and most of the " +
      "question is left unexplained",
  );
  return true;
}

/** Whether the answer read off `forms` is the question or a piece of it handed
 *  back, or another question's about its subject (`answersUnasked`). */
function isUnasked(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  answer: Uint8Array,
  forms: readonly number[],
): boolean {
  const most = phraseCap(query.length, ctx.space.maxGroup) + 1;
  const told = forms.map((id) => read(ctx, id, most));
  const again = (asked: Uint8Array, said: Uint8Array): boolean =>
    restates(asked, said, 0, { equate: ctx.canon, whole: true });
  // What was taught as a rewriting (`a` leads to `A`) answers by rewriting.
  const rewriting = forms.every((id, i) => {
    const next = guidedFirst(ctx, id);
    return next !== undefined && again(told[i], read(ctx, next, most));
  });
  if (
    (!rewriting && again(query, answer)) ||
    restates(query, answer, 0, {
      equate: rewriting ? null : ctx.canon,
      proper: true,
    })
  ) return true;
  if (!answersUnasked(ctx, query, pre.rec.sites, answer, told)) return false;
  ctx.trace?.step(
    "unaskedAnswer",
    [rItem(answer, "answer")],
    [],
    "refused — this is another question's answer about the question's " +
      "subject, and the question names none of what leads to it",
  );
  return true;
}
