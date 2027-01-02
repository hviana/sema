// licence.ts — WHETHER WHAT A STORED FORM LEADS TO ANSWERS THE QUESTION.
//
// Whatever voices what a learnt form leads to says that this fact answers this
// question.  That is judged here, for every candidate alike, by what it declares
// it read (`MechanismResult.reads`): the question holds the form (held.ts), the
// corpus does not say that it answers another question, and the question asks
// nothing past it.

import { indexOf } from "../bytes.js";
import { AGREEMENT, phraseCap } from "../geometry.js";
import { follows, type Question, questionsOf } from "./followed.js";
import {
  restates,
  type Span,
  spanBytes,
  unexplainedSpans,
} from "./derivation.js";
import { CONCEPT } from "./graph-search.js";
import { explainsMost } from "./evidence.js";
import { Held } from "./held.js";
import type { MechanismResult, Precomputed } from "./pipeline-mechanism.js";
import { read, resolve } from "./primitives.js";
import { asReading } from "./reading.js";
import { writesForm } from "./role.js";
import { rItem, rNode } from "./trace.js";
import {
  answersOtherQuestions,
  answersUnasked,
  guidedFirst,
  stepEvidence,
} from "./choice.js";
import { hubBound } from "./scale.js";
import { leadsTo } from "./traverse.js";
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
  /** The question as it was read: itself, or as an equivalence says it; and
   *  where a span of the question stands in that reading, if it is another. */
  held: Held;
  onto?: (span: Span) => Span;
  /** All of what is asked is this form: the question written differently, or a
   *  stretch whose question writes the rest of it.  Nothing is asked past it. */
  whole?: boolean;
}

/** A candidate as the market weighs it. */
export interface Judged extends MechanismResult {
  /** A PREMISE, NOT AN ANSWER: the question names what this speaks of and asks
   *  past it.  It competes only with silence, and is voiced only through a step
   *  taken from it: one the walk took, which the closure admits when it carries what
   *  the premise left owed, or a fusion that answered it. */
  premise?: boolean;
  /** The question writes something else in place of a piece of the form this
   *  reads out: that is what it asks for, however common, and it is owed whole.
   *  A form written in full, or only damaged, is a topic answered, and leaves
   *  owed only what tells something (`scaffoldExtents`). */
  replaced?: boolean;
}

/** WHETHER A STORED FORM IS THE QUESTION: the one its bytes are, or, where it is
 *  none that leads on, one it writes but for damage ({@link Held.is}), one it
 *  asks and its own opening leads to (`spelledWholes`), or one the memory shows
 *  to say the same in other words (`rewordedWholes`). */
async function isTheQuestion(
  ctx: MindContext,
  pre: Precomputed,
  id: number,
): Promise<boolean> {
  const itself = pre.queryResolved;
  if (itself !== null && (id === itself || ctx.store.hasNext(itself))) {
    return id === itself;
  }
  const near = await pre.near();
  return pre.held.is(id, near) ||
    (pre.spelled().includes(id) && pre.held.asks(id, near)) ||
    (await pre.reworded()).includes(id);
}

/** The licence of a form that is the question itself: all of it is accounted
 *  for, unless the form is read backwards, to what leads to it, which explains
 *  nothing of the question.  null where the form is not the question, or is what
 *  the question this is cut from denies. */
export async function licenceOfQuestion(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
): Promise<Licence | null> {
  if (pre.held.isDenied(id) || !await isTheQuestion(ctx, pre, id)) return null;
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
  const { within } = pre;
  const held = as === null ? pre.held : new Held(ctx, as.bytes, null, within);
  const spans = held.spans(id);
  const rival = held.against(id, proposed);
  const isForm = as !== null || !held.full(id) || spans.length !== 1 ||
    writesForm(ctx, query, spans[0], id);
  const asked = rival === null && isForm;
  // One that writes some of a form may leave to the question it is cut from what
  // that one says for both: `… of France and Germany?`; what a premise answered
  // is missing from it, whatever it writes there; and where it holds all that one
  // writes of the form, what stands there is what that one read, cut off.  Of
  // what that one tells, nothing is missing here.  It is read among what
  // was proposed for it too: what another form contests there, no stretch
  // settles.
  const whole = !asked && isForm && within !== undefined &&
    spans.length > 0 && !held.isToldElsewhere(id) &&
    (within.answered !== null || !held.replaces(id) ||
      spanBytes(spans) >= spanBytes(within.spans(id))) &&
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
  // Read backwards, it explains nothing.  `site` stands in the question already;
  // what the reading holds is read back into it.
  const told = !ctx.store.hasNext(id)
    ? []
    : site
    ? [site]
    : as === null
    ? spans
    : spans.map(as.back);
  return {
    id,
    held,
    ...(as === null ? {} : { onto: as.onto }),
    whole,
    accounted: told.map(([s, e]): [number, number] => [s, e]),
    // A form written in full is read, not approximated.
    moves: as === null && held.full(id)
      ? 0
      : CONCEPT * (1 + (as === null ? 0 : as.parts)),
    note: "the question asks this form",
  };
}

/** Whether the question names a form where it is said to ({@link Held.names}),
 *  or, of one whose fact the answer does not `tell`, quotes it
 *  ({@link Held.quotes}); and what it leads to is not other questions' alone
 *  (`answersOtherQuestions`). */
function isNamed(
  ctx: MindContext,
  pre: Precomputed,
  proposed: readonly number[],
  told: boolean,
  { form, by }: NonNullable<MechanismResult["names"]>[number],
): boolean {
  return (told
    ? pre.held.names(form, proposed, by)
    : pre.held.quotes(form, by)) &&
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
 *  answers. */
function isCited(ctx: MindContext, id: number, most: number): boolean {
  const next = guidedFirst(ctx, id);
  return next === undefined ||
    indexOf(read(ctx, id, most), read(ctx, next, most), 0) >= 0;
}

/** THE ONE JUDGEMENT OF A CANDIDATE, whoever proposed it: null when what it read
 *  answers another question, else the candidate, and whether it is where the
 *  question starts from rather than what it asks.  What it read off no stored
 *  form — computed, constructed, cut from the question — stands on its own
 *  accounting.  Whatever it read, what the question still asks past it is one
 *  question, put to {@link Held.owes}, and a premise is owed whole.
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
  if (candidate.steps !== undefined) {
    const stands = follows(ctx, query, candidate.steps);
    if (
      !stands || !await pre.isProductOf(candidate.steps, candidate.bytes)
    ) {
      ctx.trace?.step(
        "stepNotTaken",
        [rItem(query, "query"), rItem(candidate.bytes, "answer")],
        [],
        stands
          ? "refused — what it says is not what the steps it declares lead to"
          : "refused — a step it declares is no fact told of what it goes on " +
            "from, or is asked nowhere in the question",
      );
      return null;
    }
    // Each step was asked, however common what asks it is: it is explained as it was
    // priced.  What asked them is what was read, and what the question asks past it
    // is owed here as of any other.
    return settled(ctx, query, pre, candidate, questionsOf(candidate.steps));
  }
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
    fact !== null && leadsTo(ctx, id, fact);
  const most = phraseCap(query.length, ctx.space.maxGroup) + r.bytes.length;
  // Of a form that only leads to it ({@link isCited}), the answer tells the fact
  // it is, or says where the question does not.
  const tells = (id: number): boolean => {
    if (leads(id) || isCited(ctx, id, most)) return leads(id);
    const said = read(ctx, guidedFirst(ctx, id)!, most);
    return said.length >= ctx.space.maxGroup &&
      indexOf(r.bytes, said, 0) >= 0 && indexOf(query, said, 0) < 0;
  };
  for (const n of named) {
    if (isNamed(ctx, pre, await pre.proposed(), tells(n.form), n)) {
      continue;
    }
    ctx.trace?.step(
      "notNamed",
      [rItem(query, "query"), rNode(ctx, n.form, "form")],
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
    return settled(ctx, query, pre, r, [{ read: used }]);
  }
  // The question itself leads to it, and nothing past it is asked; one that is the
  // question but for some of it may write another relation there.
  const asItself = (ids: readonly number[]): Promise<Judged | null> | Judged =>
    pre.queryResolved !== null && ids.includes(pre.queryResolved)
      ? { ...r, premise: false, replaced: false }
      : settled(ctx, query, pre, r, []);
  if (forms.every(leads)) {
    for (const id of forms) {
      if ((await pre.licenceOfQuestion(id))?.whole) return asItself([id]);
    }
  }
  if (
    forms.length >= AGREEMENT && forms.every(leads) &&
    pre.held.vary(forms, await pre.proposed())
  ) {
    return isUnasked(ctx, query, pre, r.bytes, forms)
      ? null
      : settled(ctx, query, pre, r, [{ read: forms }]);
  }
  const told: Licence[] = [], cited: number[] = [];
  for (const id of forms) {
    const l = await pre.licence(id);
    if (l !== null) told.push(l);
    else if (leads(id)) continue;
    else if (
      forms.length >= AGREEMENT && isCited(ctx, id, most) &&
      forms.every((by) => by === id || pre.held.apart(id, by).length > 0)
    ) cited.push(id);
    else return null;
  }
  if (told.length + cited.length === 0) return null;
  // The question itself is asked, and nothing past it.
  if (cited.length === 0 && told.every((l) => l.whole)) return asItself(forms);
  if (isUnasked(ctx, query, pre, r.bytes, forms)) return null;
  // What names the step from a form to what it leads to is explained with it,
  // and a form whose step is named is what the question is asked of.  Less than
  // a window names none.
  const left = unexplainedSpans(query.length, r.accounted)
    .some(([s, e]) => e - s >= ctx.space.maxGroup);
  const evidence = left ? told.flatMap(({ id }) => stepEvidence(ctx, id)) : [];
  const accounted = [...r.accounted, ...evidence];
  // A form of which the question writes frame alone (`What`, or the song `He` in
  // `the performer of …`) is any question's: read off nothing else, the answer is
  // this one's as what stands on no form is.
  if (
    forms.every((id) =>
      pre.held.spans(id).every(([s, e]) =>
        framing(ctx, query.subarray(s, e), 2)
      )
    ) && leavesMost(ctx, query, r.bytes, accounted)
  ) return null;
  const ids = [...told.map((l) => l.id), ...cited];
  return settled(
    ctx,
    query,
    pre,
    { ...r, accounted },
    [{ read: ids }],
    told.length === 1 ? told[0] : pre,
    told.some((l) => !l.whole && l.held.replaces(l.id)),
  );
}

/** A candidate as what is asked past the forms read for each of the `questions` it
 *  answers leaves it: an answer; a premise, where none of them ends there; or
 *  nothing, where it tells another thing than is asked of what it speaks of
 *  ({@link asReading}).  It is asked of the question as it was
 *  read, where what is accounted for stands in that reading. */
async function settled(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  r: MechanismResult,
  questions: readonly Question[],
  { held, onto }: Pick<Licence, "held" | "onto"> = pre,
  replaced = false,
): Promise<Judged | null> {
  const told = asReading(ctx, query, await pre.reading(), r);
  if (told === "another") return null;
  const isOwed = async (): Promise<boolean> => {
    const accounted = onto === undefined ? r.accounted : r.accounted.map(onto);
    const proposed = await pre.proposed();
    return questions.every((q) =>
      held.owes(
        q.read,
        r.bytes,
        accounted,
        proposed,
        questions.flatMap((o) => o === q || !o.at ? [] : [o.at]),
      )
    );
  };
  const premise = told === "premise" ||
    questions.some(({ read }) => read.length > 0) && await isOwed();
  return { ...r, premise, replaced: premise || replaced };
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
