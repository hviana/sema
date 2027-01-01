// choice.ts — which continuation of a form to follow, and whether one is followed at all.

import {
  type AskedEntry,
  byUse,
  eachMoreSpecific,
  none,
  witnessedEntry,
} from "./asked.js";
import { type Content, contentOf, mutual, standing } from "../kernel.js";
import { LifeMemo } from "../memo.js";
import type { MindContext } from "./types.js";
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
  type WindowIndex,
  windowIndex,
  witness,
} from "./evidence.js";
import { byCoInstance, relationFrames } from "./instances.js";
import {
  cachedToldCount,
  contentAt,
  getStructCache,
  leadsTo,
} from "./traverse.js";
import { chainReach, damageLeaves, phraseCap, twoQuanta } from "../geometry.js";
import { hubBound, hubCap, readAllowance } from "./scale.js";
import { framing, isHubAt, scaffoldSpans } from "./windows.js";
import { indexOf } from "../bytes.js";
import { offsetCanon, orderedRuns, sharedStretches } from "./align.js";
import { rItem, rNode } from "./trace.js";
import { read, resolve } from "./primitives.js";

// ── Edge disambiguation ──────────────────────────────────────

/** The best-scoring item, the first of equals. */
export function argmaxBy<T>(
  items: Iterable<T>,
  scoreOf: (item: T) => number,
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const item of items) {
    const score = scoreOf(item);
    if (score > (best?.score ?? -Infinity)) best = { item, score };
  }
  return best;
}

/** The guided-or-first continuation of a node, as answer-shaped bytes source:
 *  chooseNext under the response guide, falling back to the FIRST-inserted
 *  edge — the one no-guide convention chooseNext, project() and the search's
 *  formRules all share.  undefined when the node has no continuation. */
export function guidedFirst(
  ctx: MindContext,
  id: number,
  quiet = false,
): number | undefined {
  const pick = guidedNext(ctx, id, quiet);
  if (pick !== undefined) return pick;
  // No guide in flight (or nothing chosen): the first-inserted edge, read
  // with LIMIT 1 — never the full fan-out.
  const nx = ctx.store.nextFirst(id, 1);
  return nx.length > 0 ? nx[0] : undefined;
}

export function guidedNext(
  ctx: MindContext,
  node: number,
  quiet = false,
): number | undefined {
  if (ctx._edgeGuide === null) return undefined;
  // The pick memo is BYPASSED while a rationale trace is attached (every
  // mechanism must emit its own steps; a memo hit would swallow the repeat's
  // `disambiguate` step).
  // Consistency does not need the memo: chooseNext is a pure function of the
  // (read-only) store, the guide and the consensus climb's points once they
  // exist (the memo is cleared when they arrive), so recomputation yields the
  // same pick.
  if (!ctx.trace || quiet) {
    const memo = ctx._edgeChoice.get(node);
    if (memo !== undefined) return memo === -1 ? undefined : memo;
  }
  const pick = chooseNext(ctx, node, ctx._edgeGuide, quiet);
  if (!ctx.trace || quiet) ctx._edgeChoice.set(node, pick ?? -1);
  return pick;
}

/** Disambiguate among a node's learnt continuations, each a fact of the same
 *  form and the rivals of one another: first by the question's own witness of an
 *  establishing context, or by what it says of each fact and not of the others
 *  (the exact tier, see {@link askedContinuations}), and only among those it does
 *  not tell apart by distributional support.  A null guide means no query is in
 *  flight, so structural walkers keep plain first-edge behaviour.  `quiet` leaves no
 *  `disambiguate` step: a reader that weighs a form takes none. */
export function chooseNext(
  ctx: MindContext,
  id: number,
  guide?: Content | null,
  quiet = false,
): number | undefined {
  // CAPPED read: only the first √N continuations are ever candidates (the
  // documented hub trade), so only they are read — a hub context's full
  // fan-out is corpus-sized and must never be materialised.  hubBound ≥ 2,
  // so the single-continuation fast path below stays exact.
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  if (nx.length === 0) return undefined;
  if (nx.length === 1 || !guide) return nx[0];

  // THE EXACT TIER — the continuation the QUESTION names.  The corpus wrote
  // down, for each continuation, WHICH QUESTIONS IT ANSWERS: its establishing
  // contexts.  When one of them is witnessed by the asker's bytes plus the
  // node's own, that continuation is the one asked for: `Who is the father of
  // Frederick II?` holds `Frederick II father` whole, and popularity alone would
  // voice his citizenship.  Exact, so it ranks first (exact-vs-approximate.md).
  const asked = ctx._edgeAsked;
  const named = asked === null ? null : askedContinuations(ctx, id, nx, asked);
  if (named !== null && named.length === 1) return named[0];

  // Several continuations named EQUALLY are told apart by the ladder below, over
  // them alone.  Edges are never deleted, so the first √N are the most
  // established; a strongly-supported one beyond the cap is invisible here.
  const capped = named ?? nx;

  // Distributional-evidence disambiguation, consulting BOTH read-outs of the
  // evidence the training poured:
  //   1. toldCount — how many DISTINCT contexts were told this candidate
  //      (LIMITed; a common continuation's reverse fan-in is corpus-sized).
  //      Diversity of independent evidence is the primary signal: three
  //      different formulations agreeing beat one formulation repeated.
  //   2. haloMass — how many episode signatures were poured into the
  //      candidate's halo (repetition counts).  The tie-break among equally
  //      diverse candidates: a fact reinforced across many episodes is more
  //      corroborated than one seen once, and this is the DIRECT measure of
  //      that — consulting only the structural count would leave poured
  //      evidence on the table.
  // When both are equal, the first told wins.
  // Support chooses among what THIS form was told.  What it inherits was told
  // of another, however many lead there: that many do is the answer's
  // commonness, no evidence of whose it is.
  const told = capped.filter((c) => !ctx.store.inherited(id, c));
  const field = told.length > 0 ? told : capped;
  let best = field[0];
  // Past the hub bound the first tells no more than the second.
  const supportOf = (id: number) =>
    cachedToldCount(ctx, id, getStructCache(ctx));
  let bestSupport = supportOf(best);
  let bestMass = ctx.store.haloMass(best);
  for (let i = 1; i < field.length; i++) {
    const support = supportOf(field[i]);
    if (support < bestSupport) continue;
    const mass = ctx.store.haloMass(field[i]);
    if (support > bestSupport || mass > bestMass) {
      best = field[i];
      bestSupport = support;
      bestMass = mass;
    }
  }

  // No floor on the support: `consensusFloor` prices pooled climb votes, and a
  // support count does not grow with N (thresholds.md).

  if (ctx.trace && !quiet) {
    // A bounded sample, and the count: the rationale explains the CHOICE, and
    // the count says how wide the field was.
    const others = field
      .filter((c) => c !== best)
      .slice(0, ctx.cfg.rationaleSampleK);
    ctx.trace.step(
      "disambiguate",
      [rNode(ctx, best, "halo-evidence", bestSupport)],
      others.map((c) => rNode(ctx, c, "candidate", supportOf(c))),
      `${capped.length} continuations, ${told.length} told of this form — ` +
        `distributional evidence selects the most corroborated ` +
        `(distinct contexts ${bestSupport}, ` +
        `poured mass ${bestMass})`,
    );
  }

  return best;
}

/** Of several facts told of the form `of`, those `asked` does not tell another
 *  from, by what of it is asked still (`index`: a walk's own answer has said the
 *  rest): a fact is told from another when `asked` says more of what the other
 *  does not say than the other way round.  Most is a part of it written, but for
 *  damage ({@link standing}, {@link damageLeaves}); less, a run that is no chance,
 *  wherever it stands (`What award did X receive?` of `The award received of X`).
 *  What they all say — the subject, a template — is no difference between them.
 *  Of the facts that write the same bytes of the question, the shortest speaks for
 *  them — it says the least that is not asked.  A question asks few things at
 *  once, and one that tells is enough: a fact is laid on the `W` the question says
 *  most of, so the pass is linear in the facts. */
function saidApart(
  ctx: MindContext,
  of: number,
  facts: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): Map<number, Span[]> {
  const W = ctx.space.maxGroup, cap = phraseCap(asked.bytes.length, W);
  const open = indexedSpans(asked.bytes, asked.index, W);
  // Less than two windows of what any question writes is chance: ` is `.
  const isChance = ([s, e]: Span): boolean =>
    e - s < twoQuanta(W) && framing(ctx, asked.bytes.subarray(s, e));
  // What a stream says beside the form itself, wherever it writes it: every fact
  // of the form says that.
  const name = offsetCanon(ctx, read(ctx, of, cap));
  const besides = (bytes: Uint8Array): Span[] =>
    unexplainedSpans(
      bytes.length,
      unionSpans([
        ...orderedRuns(ctx, bytes, name),
        ...sharedStretches(ctx, bytes, name).filter((r) =>
          r.len === name.length
        ),
      ].map(({ qs, qe }): Span => [qs, qe])),
    );
  const beside = besides(asked.bytes);
  const told = facts.map((id) => {
    const form = offsetCanon(ctx, read(ctx, id, cap));
    const runs = orderedRuns(ctx, asked.bytes, form)
      .filter(({ qs, qe }) => !isChance([qs, qe]))
      .flatMap(({ qs, qe, cs }) =>
        clipped([[qs, qe]], open).map(([s, e]) => ({ s, e, at: cs + s - qs }))
      );
    // In whatever order, two windows are none.
    const apart = sharedStretches(ctx, asked.bytes, form)
      .flatMap(({ qs, qe }) => clipped(clipped([[qs, qe]], open), beside))
      .filter(([s, e]) => e - s >= twoQuanta(W));
    return {
      id,
      form,
      apart,
      // Read when it is asked what they say, which of few facts is.
      writes: undefined as Span[] | undefined,
      content: undefined as Content | undefined,
      asked: unionSpans([...runs.map(({ s, e }): Span => [s, e]), ...apart]),
      said: runs.map(({ s, e, at }): Span => [at, at + e - s]),
    };
  });
  type Fact = typeof told[number];
  /** What `asked` writes of a fact beside the form itself. */
  const writtenOf = (x: Fact): Span[] =>
    x.writes ??= unionSpans(
      besides(x.form).flatMap(([s, e]) =>
        indexedSpans(asked.bytes, windowIndex(x.form.subarray(s, e), W), W)
      ),
    );
  /** How much `asked` says of what `x` says and `y` does not: a part of it whole,
   *  or only what is no chance, or nothing. */
  const past = (x: Fact, y: Fact): number => {
    if (x.asked.length === 0) return 0;
    const parts = unexplainedSpans(
      x.form.length,
      orderedRuns(ctx, x.form, y.form).map(({ qs, qe }): Span => [qs, qe]),
    );
    if (
      parts.some((part) => {
        if (clipped([part], x.said).length === 0) return false;
        const content = x.content ??= contentOf(x.form);
        const { held, owed } = standing(content, [part], x.said, damageLeaves);
        return held > 0 && held >= owed;
      })
    ) return 2;
    return x.apart.length > 0 &&
        clipped(x.apart, unexplainedSpans(asked.bytes.length, writtenOf(y)))
          .some(([s, e]) => e - s >= W)
      ? 1
      : 0;
  };
  const tells = (x: Fact, y: Fact): boolean => past(x, y) > past(y, x);
  const speak = new Map<string, Fact>();
  for (const x of told) {
    if (x.asked.length === 0) continue; // it writes nothing asked: it tells none
    const key = x.asked.join(";"), y = speak.get(key);
    if (y === undefined || x.form.length < y.form.length) speak.set(key, x);
  }
  const says = saysIn(asked.bytes);
  const speakers = [...speak.values()]
    .map((x) => ({ x, most: says(x.asked) }))
    .sort((a, b) => b.most - a.most || a.x.form.length - b.x.form.length)
    .slice(0, W).map(({ x }) => x);
  if (ctx.meter) ctx.meter.factsTold += told.length;
  const apart = told.filter((y) =>
    !speakers.some((x) => x !== y && tells(x, y))
  );
  return new Map(
    (apart.length > 0 ? apart : told).map((y) => [y.id, y.asked]),
  );
}

/** THE NEXT LINK OF A CHAIN — the one continuation of what was reached that the
 *  question names ({@link askedContinuations}).  The first hop out of what the
 *  question holds is its own answer, and the corpus's support may choose it
 *  ({@link chooseNext}); a hop past it is a step nobody asked, however few the
 *  corpus leaves to choose from — a greeting's reply to the reply, what a
 *  capital is famous for.  Nor is one the question itself writes a step: a pair
 *  told both ways leads back to what was asked.  undefined ends the chain there:
 *  the node is what it reached, and what the question still owes pays for more
 *  (closure.md). */
export function chainNext(ctx: MindContext, id: number): number | undefined {
  const asked = ctx._edgeAsked;
  const named = asked === null
    ? null
    : namedContinuations(ctx, id, asked)?.filter((n) =>
      !writtenIn(ctx, n, asked.bytes)
    );
  if (named?.length === 1) return named[0];
  if (ctx.meter && ctx.store.hasNext(id)) ctx.meter.chainsEnded++;
  return undefined;
}

/** A FRAGMENT ANSWERS OTHER QUESTIONS.  A form learnt whole that others end in
 *  holds their continuations beside its own (`Store.inherited`): `director` has
 *  the answer of every `… director` question told after it.  Choosing one of
 *  several such continuations by popularity voices some other question's answer,
 *  so it leads somewhere FOR THIS QUESTION only when the question names one (the
 *  exact tier below).  So does a form no deposit learnt whole (`learntWhole`),
 *  whatever it holds.  Nor does what tells its facts apart name one ({@link
 *  saidApart}): that says which fact of a thing is asked, and what a piece
 *  inherits is of several — `here` in `Where was the director of …?` is no `The
 *  Gentleman from Nowhere`.  A form learnt whole (`Tell me about X`'s `X`, a
 *  defined term) keeps its one continuation, and of several of its own the best
 *  supported, unless the question holds what led to it ({@link toldInside}).
 *  Whether the cut left a form as a piece of another says nothing of it.  A form
 *  that is (nearly) the whole question — not a stretch of it — is not a piece of
 *  it: the question says nothing beyond it, so its continuations answer THIS
 *  question. */
export function answersOtherQuestions(
  ctx: MindContext,
  id: number,
  siteLen: number,
): boolean {
  const asked = ctx._edgeAsked;
  if (asked === null || asked.of - siteLen < ctx.space.maxGroup) return false;
  const nx = ctx.store.nextFirst(id, 2);
  if (nx.length === 0) return false;
  if (
    ctx.store.learntWhole(id) &&
    (nx.length < 2
      ? !scaffoldingForm(ctx, id, siteLen)
      : !ctx.store.inherited(id) &&
        !subjectOfSeveral(ctx, id) && !toldInside(ctx, id, asked.bytes))
  ) return false;
  const { named, several } = askedEntry(
    ctx,
    id,
    ctx.store.nextFirst(id, hubBound(ctx)),
    asked,
  );
  return named === null || several === true;
}

/** Whether the question writes what leads to `id` beside it: `id` is then what
 *  the question was told already, and what follows it a hop past that
 *  ({@link chainNext}). */
function toldInside(
  ctx: MindContext,
  id: number,
  question: Uint8Array,
): boolean {
  return ctx.store.prevFirst(id, chainReach(ctx.space.maxGroup)).some((p) =>
    p !== id && writtenIn(ctx, p, question)
  );
}

/** Whether the question writes the form `id` whole. */
function writtenIn(
  ctx: MindContext,
  id: number,
  question: Uint8Array,
): boolean {
  return ctx.store.contentLen(id, question.length + 1) <= question.length &&
    indexOf(question, offsetCanon(ctx, read(ctx, id)), 0) >= 0;
}

/** AN ANSWER TO ANOTHER QUESTION, VOICED BY ANOTHER ROAD: `answer` is a
 *  continuation of one of the question's sites that answers other questions
 *  ({@link answersOtherQuestions}).  The cover refuses such a site; a
 *  mechanism that reaches the same fact through an anchor or a precedent
 *  voices the same unasked pick — `What nationality was Nicolás Echevarría?`
 *  elected `Nicolás Echevarría date of birth`, and a precedent carried Brian
 *  Gibson's death date for `When was Brian Gibson (director) born?`.
 *
 *  UNLESS THE QUESTION NAMES THE ROAD.  The contexts the mechanism read the
 *  answer from (`establishing`) are what establish it; when they share a
 *  discriminating window with the question beyond the site, the question asks
 *  more than its subject and names them: `LANTERNA SUPERIOR DT …` shares
 *  ` SUPERIOR D` with `LANTERNA SUPERIOR DA CABINE …`, where `LANTERNA` alone
 *  leads to the same class among others.  Nor does it where they say all of the
 *  question: that is what they answer, however common the rest of it.  At most
 *  one hub-bounded continuation read per such site. */
export function answersUnasked(
  ctx: MindContext,
  query: Uint8Array,
  sites: ReadonlyArray<{ start: number; end: number; payload: number }>,
  answer: Uint8Array,
  establishing: ReadonlyArray<Uint8Array> = [],
): boolean {
  const id = resolve(ctx, answer);
  if (id === null) return false;
  const W = ctx.space.maxGroup;
  const asked = [windowIndex(query, W)];
  const shared = unionSpans(
    establishing.flatMap((b) => witness(b, asked, W).spans),
  );
  if (
    unexplainedSpans(query.length, shared).every(([s, e]) => e - s < W)
  ) return false;
  const frame = shared.length > 0 ? scaffoldSpans(ctx, query) : [];
  const named = (s: number, e: number): boolean =>
    spanBytes(
      unexplainedSpans(query.length, [
        ...frame,
        [s, e],
        ...unexplainedSpans(query.length, shared),
      ]),
    ) >= W;
  return sites.some((st) =>
    st.payload >= 0 && !named(st.start, st.end) &&
    answersOtherQuestions(ctx, st.payload, st.end - st.start) &&
    leadsTo(ctx, st.payload, id)
  );
}

/** Whether `id` is a SUBJECT OF SEVERAL QUESTIONS: a form learnt whole,
 *  each of whose (first two) continuations is also established by a
 *  context that writes it and more ({@link eachMoreSpecific}).  Which of them
 *  the question names may be read only off the climb's points (a use names
 *  the whole question's own thing), so a reader that refuses such a subject
 *  before the points are shown reads them again after (`readsPoints`). */
export function subjectOfSeveral(ctx: MindContext, id: number): boolean {
  return id >= 0 && ctx.store.learntWhole(id) &&
    eachMoreSpecific(ctx, id, ctx.store.nextFirst(id, 2));
}

/** A form every window of which is scaffolding (`hubWindows`): held in more
 *  places than the hub bound, so the question holding it names nothing by
 *  it — the song `What` inside `What country is Jerry Bock a citizen of?`.
 *  Learnt whole, its one continuation still answers another question. */
function scaffoldingForm(
  ctx: MindContext,
  id: number,
  len: number,
): boolean {
  const form = read(ctx, id, len), windows = form.length - ctx.space.maxGroup;
  for (let o = 0; o <= windows; o++) if (!isHubAt(ctx, form, o)) return false;
  return windows >= 0;
}

/** The continuations of `id` that `asked` NAMES (see {@link
 *  askedContinuations}) — for a caller holding material other than the whole
 *  question: the multi-hop walk asks with what of the question no product has
 *  restated yet.  null when none is named, where the facts alone tell some of
 *  them from the rest and leave several, and where only a use no licence bears
 *  proposes one: a choice is made among those, but the question names none. */
export function namedContinuations(
  ctx: MindContext,
  id: number,
  asked: { bytes: Uint8Array; index: WindowIndex },
): number[] | null {
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  if (nx.length === 0) return null;
  const { named, several, byUse, licensed } = askedEntry(ctx, id, nx, asked);
  return several || (byUse && !licensed) ? null : named;
}

/** The establishing contexts of what `id` leads to that the question writes whole,
 *  with `id`: `X date of birth` and `X date of death`, where it asks both. */
export function contextsAsked(ctx: MindContext, id: number): readonly number[] {
  const asked = ctx._edgeAsked;
  if (asked === null) return [];
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  return nx.length < 2 ? [] : askedEntry(ctx, id, nx, asked).contexts ?? [];
}

/** The continuations of `id` (among `nx`) that the question NAMES: one of
 *  their establishing contexts — a predecessor other than `id` itself — is
 *  wholly witnessed by the question plus `id`'s own bytes (evidence.ts), with
 *  the question supplying at least one window the node does not.  Ranked by
 *  how much of the question witnesses it.  Where no context tells them apart
 *  the facts themselves do: one is named when the question says of it what the
 *  rest do not ({@link saidApart}).  Null when none is named.
 *
 *  THE NODE'S OWN BYTES ARE MATERIAL because a derivation stands on them.  On
 *  the second hop of `Where was the place of death of the director of film
 *  Beat Girl?` the node is `Edmond T. Gréville` — reached, never written — and
 *  its fact's establishing context `Edmond T. Gréville place of death` is held
 *  by neither the question nor the node, only by both.
 *
 *  BOUNDED: predecessor reads share one √N budget across the candidates (see
 *  the loop below), asked cheapest first; past it the tier abstains for the
 *  rest, metered, and the ladder decides.
 *  Each form is read at most to the material's length — a form longer than
 *  everything at hand cannot be wholly witnessed without repeating it. */
function askedContinuations(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): number[] | null {
  return askedEntry(ctx, id, nx, asked).named;
}

/** The question spans that NAMED `pick` among `id`'s continuations — the
 *  evidence a projection through that pick stands on, so a mechanism can
 *  account for what the question said about it (mechanism-market.md:
 *  evidence travels).  Empty when the question names no continuation of `id`
 *  or names others. */
function askedEvidence(
  ctx: MindContext,
  id: number,
  pick: number,
): Array<[number, number]> {
  const asked = ctx._edgeAsked;
  if (asked === null) return [];
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  const entry = askedEntry(ctx, id, nx, asked);
  // A pick named by its use is a proposal: the run that ranked it is the
  // question's evidence for it only when the corpus licenses the use.
  if (entry.byUse && !entry.licensed) return [];
  return entry.named?.includes(pick) ? entry.spans.get(pick) ?? [] : [];
}

/** The question spans that named the step from `id` to what it leads to. */
export function stepEvidence(
  ctx: MindContext,
  id: number,
): Array<[number, number]> {
  const next = guidedFirst(ctx, id);
  return next === undefined ? [] : askedEvidence(ctx, id, next);
}

function askedEntry(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): AskedEntry {
  const memo = askedMemo.of(asked);
  // A pick made before the climb has run is provisional: a co-instance read
  // from its points may still name one, or outrank what witnessing named.  It
  // serves until the points arrive, and is then made once more.
  const climbed = ctx._edgeAsked?.points !== undefined;
  const hit = memo.get(id);
  if (hit !== undefined && !ctx.trace && (hit.climbed || !climbed)) {
    return hit.entry;
  }
  let entry = askedContinuationsImpl(ctx, id, nx, asked);
  // Named alike, or by nothing but its use, the facts are read themselves, unless
  // there are as many as a read may give: some may have been cut off.
  const alike = entry.named === null || entry.byUse ? nx : entry.named;
  if (alike.length > 1 && alike.length < readAllowance(ctx)) {
    const named = ctx.meter
      ? ctx.meter.timeSync("facts", () => saidApart(ctx, id, alike, asked))
      : saidApart(ctx, id, alike, asked);
    // By the facts alone the question names nothing `id` only inherits: they
    // tell what was told of others apart, and it writes none of those.
    const names = entry.named !== null ||
      [...named.keys()].some((fact) => !ctx.store.inherited(id, fact));
    if (named.size < alike.length && names) {
      entry = {
        named: [...named.keys()],
        contexts: entry.contexts,
        several: entry.named === null && named.size > 1,
        spans: new Map([...named].map(([n, spans]) => [n, [
          ...entry.spans.get(n) ?? [],
          ...spans.map(([s, e]): [number, number] => [s, e]),
        ]])),
      };
      ctx.trace?.step(
        "askedFact",
        [
          rNode(ctx, id, "form"),
          ...[...named.values()].flatMap((spans) =>
            spans.map(([s, e]) => rItem(asked.bytes.subarray(s, e), "asked"))
          ),
        ],
        [...named.keys()].map((n) => rNode(ctx, n, "named")),
        `${alike.length} facts — the question writes of ${named.size} what it ` +
          `writes of none of the others`,
      );
    }
  }
  memo.set(id, { entry, climbed });
  return entry;
}

/** One pick per node per question — every mechanism of a response asks the
 *  same node about the same question (the guided-pick memo's own reason). */
const askedMemo = new LifeMemo<
  Map<number, { entry: AskedEntry; climbed: boolean }>
>(() => new Map());

function askedContinuationsImpl(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): AskedEntry {
  const W = ctx.space.maxGroup;
  const allowance = readAllowance(ctx);
  const formCap = asked.bytes.length + offsetCanon(
    ctx,
    read(ctx, id, phraseCap(asked.bytes.length, W)),
  ).length;
  const seen = witnessedEntry(ctx, id, nx, asked);
  // ONE MEASURE FOR BOTH READINGS.  A continuation is named by the question
  // material that evidences it, by what that says ({@link saysIn}): witnessing,
  // by what an establishing context holds of it; another instance, by the
  // question's frame it shares.  `In which country was the paternal grandmother
  // of Z born?` witnesses `Z mother` with the `mother` inside `grandmother`,
  // while three instances of the whole frame spell `· father` there: the reading
  // that explains more of the question names the step.
  const says = saysIn(asked.bytes);
  if (seen === null) return none();
  const { contexts } = seen;
  if (seen.entry.named !== null) {
    // A frame a material holds the whole question holds too, so the whole
    // question's frames (read once per question) bound what another instance
    // could evidence here: when none spans more of the question than the
    // witnessing did, the reading cannot outrank it and is not made.
    const whole = ctx._edgeAsked;
    const most = whole === null ? 0 : Math.max(
      0,
      ...relationFrames(ctx, whole, allowance).map((fr) => says(fr.spans)),
    );
    if (most <= seen.score) return { ...seen.entry, contexts };
  }
  const other = byCoInstance(ctx, id, nx, asked, formCap, allowance);
  if (seen.entry.named === null && other.named === null) {
    return { ...byUse(ctx, id, nx, asked), contexts };
  }
  if (seen.entry.named === null) return { ...other, contexts };
  // The reading that explains more of the question names the step, whether
  // it names another continuation or fewer of the same: a derivation that
  // says what its entity must be withholds the siblings witnessing cannot
  // tell apart.
  if (
    other.named !== null &&
    (other.named.length !== seen.entry.named.length ||
      other.named.some((n) => !seen.entry.named!.includes(n)))
  ) {
    const framed = Math.max(
      ...other.named.map((n) => says(other.spans.get(n) ?? [])),
    );
    if (framed > seen.score) return { ...other, contexts };
  }
  return { ...seen.entry, contexts };
}

/** The candidate the guide and it say most of one another, the first of equals. */
export function chooseAmong(
  ctx: MindContext,
  candidates: readonly number[],
  guide: Content,
): { id: number; score: number } {
  const capped = hubCap(ctx, candidates);
  const found = argmaxBy(
    capped,
    (c) => {
      const content = contentAt(ctx, c);
      return content === null ? -Infinity : mutual(guide, content);
    },
  );
  return found
    ? { id: found.item, score: found.score }
    : { id: candidates[0], score: -Infinity };
}
