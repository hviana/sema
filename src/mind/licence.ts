// licence.ts — WHETHER WHAT A STORED FORM LEADS TO ANSWERS THE QUESTION.
//
// Whatever voices what a learnt form leads to says that this fact answers this
// question.  That is judged here, for every candidate alike, by what it declares
// it read (`MechanismResult.reads`): the question holds the form (held.ts), the
// corpus does not say that it answers another question, and the question asks
// nothing past it.

import { AGREEMENT, phraseCap } from "../geometry.js";
import { restates, type Span } from "./derivation.js";
import { CONCEPT, STEP } from "./graph-search.js";
import { Held } from "./held.js";
import { voicesDisplacedFiller } from "./match.js";
import type { MechanismResult, Precomputed } from "./pipeline-mechanism.js";
import { read, resolve } from "./primitives.js";
import { rItem, rNode } from "./trace.js";
import {
  answersOtherQuestions,
  answersUnasked,
  askedEvidence,
  guidedFirst,
  hubBound,
  licensedReading,
  omissionToldApart,
  otherInstance,
  unlicensedSwap,
  writesTheQuestion,
} from "./traverse.js";
import type { MindContext } from "./types.js";

/** What the question says of a form it may be answered by. */
export interface Licence {
  id: number;
  /** The spans of the question the form accounts for, and what reading it cost. */
  accounted: Array<[number, number]>;
  moves: number;
  note: string;
  /** The question as it was read: itself, or as an equivalence says it. */
  held: Held;
  /** The question writes the form in full. */
  written: boolean;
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

/** Whether a stored form is ANOTHER QUESTION: the question's frame around
 *  another filler (`otherInstance`), or the question with one part swapped for
 *  one the corpus licenses no equivalence with (`unlicensedSwap`). */
export function isAnotherQuestion(ctx: MindContext, form: Uint8Array): boolean {
  return otherInstance(ctx, form) !== null ||
    unlicensedSwap(ctx, form) !== null;
}

/** WHETHER A STORED FORM IS THE QUESTION: its bytes, under the response's
 *  equivalence or but for slips (`writesTheQuestion`), or the one exchange its
 *  opening leads to (`spelledWholes`) — several are an ambiguity the exact
 *  reading found, which no other reading overrides (tempting-but-wrong 12). */
async function isTheQuestion(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
): Promise<boolean> {
  if (id === pre.queryResolved) return true;
  const spelled = pre.spelled();
  if (spelled.length > 0) return spelled.length === 1 && spelled[0] === id;
  const form = read(ctx, id, phraseCap(query.length, ctx.space.maxGroup) + 1);
  return restates(query, form, 0, { equate: ctx.canon, whole: true }) ||
    writesTheQuestion(ctx, form, (await pre.resonance()).map((h) => h.id));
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
    written: true,
    whole: true,
    accounted: ctx.store.hasNext(id) ? [[0, query.length]] : [],
    moves: STEP,
    note: "the form is the question",
  };
}

/** WHETHER THE CORPUS SAYS THIS FORM ANSWERS ANOTHER QUESTION.  Geometry cannot
 *  tell a swapped word from damage; only what the store holds can.  Asked of
 *  every form that would be voiced, whoever proposed it; the refusal is traced.
 *  `answer` is the continuation it would voice, `proposed` the response's other
 *  forms, `named` whether the question names what this one is about. */
function refused(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
  answer: Uint8Array,
  proposed: readonly number[],
  named: boolean | null,
): boolean {
  const form = read(ctx, id, phraseCap(query.length, ctx.space.maxGroup) + 1);
  const refuse = (
    step: string,
    why: string,
    shown: ReturnType<typeof rItem>[] = [],
  ): true => {
    ctx.trace?.step(
      step,
      [rItem(query, "query"), rNode(ctx, id, "anchor")],
      shown,
      `refused — ${why}`,
    );
    return true;
  };
  // The question's frame around another filler: the continuation speaks of the
  // form's own (traverse.ts, `otherInstance`).
  const co = otherInstance(ctx, form);
  if (co !== null) {
    return refuse(
      "coInstanceAnchor",
      "the anchor is another instance of the question's frame, and its " +
        "continuation speaks of its own filler",
      [rItem(form.subarray(co.span[0], co.span[1]), "filler")],
    );
  }
  // A stretch cut from a question answers for all of it: `What is the currency
  // of`, whose question goes on to France, is not Japan's.
  if (pre.within?.names(id, proposed) === false) {
    return refuse(
      "anchorNotHeld",
      "the question this stretch is part of writes something else in place of " +
        "a piece of the form",
    );
  }
  // One part swapped, whatever fills it: it answers only when the corpus
  // licenses the two as equivalent (`unlicensedSwap`).  Where the question names
  // what the form is about, the other part is what it asks past it.
  const swap = named ? null : unlicensedSwap(ctx, form);
  if (swap !== null) {
    return refuse(
      "unlicensedSwap",
      "the anchor is the question with one span swapped, and the corpus " +
        "licenses no equivalence between the two",
      [
        rItem(form.subarray(swap.stored[0], swap.stored[1]), "stored"),
        rItem(query.subarray(swap.asked[0], swap.asked[1]), "asked"),
      ],
    );
  }
  // One span left out, where another proposed form opens and closes alike
  // around something else: the bytes are short for both (tempting-but-wrong 12).
  if (
    omissionToldApart(ctx, id, [
      ...proposed,
      ...(ctx._edgeAsked?.points ?? []),
      ...(ctx._edgeAsked?.forms ?? []),
    ])
  ) {
    return refuse(
      "omissionToldApart",
      "the anchor is the question with one span left out, and another " +
        "proposed form opens and closes alike around something else",
    );
  }
  // An answer to other questions, of which this one names none.
  if (answersOtherQuestions(ctx, id, query.length, form.length)) {
    return refuse(
      "unaskedAnchor",
      "the anchor answers other questions, and this one names none of its " +
        "continuations",
    );
  }
  if (voicesDisplacedFiller(ctx, query, form, answer)) {
    return refuse(
      "displacedFiller",
      "the anchor's continuation speaks the anchor's own occupant of a " +
        "position this query fills differently",
      [rItem(answer, "withheld")],
    );
  }
  return false;
}

/** The licence of form `id` to answer the question with `answer`, which it leads
 *  to, among the forms `proposed`; null when it has none.  `site` is where
 *  recognition read the form in the question, when it did. */
export function licence(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  id: number,
  answer: Uint8Array,
  proposed: readonly number[],
  site?: Span,
): Licence | null {
  // A form the whole question writes in full asks nothing of another's,
  // if it is a thing learnt and no scrap of one.
  const elided = pre.within?.elided(id, query) ?? null;
  if (
    elided !== null && ctx.store.learntWhole(id)
  ) {
    return {
      id,
      held: pre.held,
      written: true,
      whole: true,
      accounted: elided.map((span): [number, number] => [...span]),
      moves: CONCEPT,
      note: "the question this stretch is part of writes the form in full",
    };
  }
  // An equivalence the corpus shows is read before anything is weighed: the
  // question is asked as the form would say it, each such part a paid act.
  const most = phraseCap(query.length, ctx.space.maxGroup) + 1;
  const as = licensedReading(ctx, read(ctx, id, most));
  const held = as === null ? pre.held : new Held(ctx, as.bytes);
  const named = held.names(id, proposed);
  if (refused(ctx, query, pre, id, answer, proposed, named)) return null;
  // A topic beside another that names nothing is read to the letter.
  const beside = pre.within !== undefined && named !== true;
  const reading = named === false
    ? null
    : site !== undefined
    ? [[...site] as [number, number]]
    : held.holds(id, proposed, beside);
  // A stretch of a question is a topic of its own when it says most of a form,
  // or what the form is about: `Thank you very much!` closes any exchange.
  const holds = !beside || held.says(id) ? reading : null;
  if (holds === null && named !== true) {
    ctx.trace?.step(
      "anchorNotHeld",
      [rItem(query, "query"), rNode(ctx, id, "anchor")],
      [],
      named === false
        ? "refused — the question writes something else where the form writes what it is about"
        : "refused — the question holds too little of what tells the form from the others",
    );
    return null;
  }
  // Read backwards, it explains nothing.
  const spans = ctx.store.hasNext(id) ? holds ?? held.spans(id) : [];
  const accounted = spans.map((span): [number, number] =>
    as === null ? [...span] : as.back(span)
  );
  // A form written in full is read, not approximated.
  const written = holds !== null && held.writes(id);
  const moves = written && as === null
    ? STEP
    : CONCEPT * (1 + (as === null ? 0 : as.parts));
  return {
    id,
    held,
    written,
    accounted,
    moves,
    note: holds !== null
      ? "the question holds this form"
      : "the question names what this form is about, and asks nothing past it",
  };
}

/** The forms a candidate read: as it declares, or else those of the question
 *  and of the response's proposals that lead to what it voices. */
async function formsRead(
  ctx: MindContext,
  pre: Precomputed,
  r: MechanismResult,
): Promise<readonly number[]> {
  if (r.reads !== undefined) return r.reads;
  const fact = resolve(ctx, r.bytes);
  if (fact === null || ctx.store.prevFirst(fact, 1).length === 0) return [];
  const known = [
    ...pre.rec.sites.map((s) => s.payload),
    ...await pre.proposed(),
  ];
  return [...new Set(known)].filter((id) =>
    id >= 0 && ctx.store.nextFirst(id, hubBound(ctx)).includes(fact)
  );
}

/** THE ONE JUDGEMENT OF A CANDIDATE, whoever proposed it: null when what it read
 *  answers another question, else the candidate, and whether it is where the
 *  question starts from rather than what it asks.  What it read off no stored
 *  form — computed, constructed, cut from the question — stands on its own
 *  accounting.  An answer several forms lead to alike, whatever each writes
 *  where the question writes otherwise ({@link Held.vary}), is the corpus's for
 *  any filler, and none of them has to be the question's. */
export async function judge(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  r: MechanismResult,
): Promise<Judged | null> {
  const forms = await formsRead(ctx, pre, r);
  if (forms.length === 0) {
    return r.used !== undefined && pre.held.goesOnFrom([...r.used], r.bytes)
      ? { ...r, premise: true }
      : r;
  }
  const fact = resolve(ctx, r.bytes);
  if (
    forms.length >= AGREEMENT && fact !== null &&
    forms.every((id) =>
      ctx.store.nextFirst(id, hubBound(ctx)).includes(fact)
    ) &&
    pre.held.vary(forms)
  ) return isUnasked(ctx, query, pre, r.bytes, forms) ? null : r;
  const told: Licence[] = [];
  for (const id of forms) {
    const l = await pre.licence(id);
    if (l !== null) told.push(l);
    else if (r.reads !== undefined) return null;
  }
  if (told.length === 0) return null;
  // The question itself is asked, and nothing past it.
  if (told.every((l) => l.whole)) {
    return { ...r, premise: false, replaced: false };
  }
  if (isUnasked(ctx, query, pre, r.bytes, forms)) return null;
  const proposed = await pre.proposed();
  const held = told.length === 1 ? told[0].held : pre.held;
  // What names the step from a form to what it leads to is explained with it,
  // and a form whose step is named is what the question is asked of.
  const evidence = told.flatMap(({ id }) => {
    const next = guidedFirst(ctx, id);
    return next === undefined ? [] : askedEvidence(ctx, id, next);
  });
  const accounted = [...r.accounted, ...evidence];
  const ids = told.map((l) => l.id);
  const premise = (evidence.length === 0 && held.asksAnother(ids, proposed)) ||
    held.asksPast(ids, r.bytes, accounted, proposed);
  return {
    ...r,
    accounted,
    premise,
    replaced: premise || told.some((l) => !l.whole && l.held.replaces(l.id)),
  };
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
    restates(query, answer, 0, { proper: true })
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
