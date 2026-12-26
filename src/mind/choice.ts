// choice.ts — which continuation of a form to follow, and whether one is followed at all.

import {
  type AskedEntry,
  byUse,
  eachMoreSpecific,
  inherits,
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
  cachedPrevCount,
  contentAt,
  getStructCache,
  heldWithin,
} from "./traverse.js";
import { damageLeaves, phraseCap } from "../geometry.js";
import { hubBound, hubCap, readAllowance } from "./scale.js";
import { hubWindows, scaffoldSpans } from "./windows.js";
import { offsetCanon, orderedRuns } from "./align.js";
import { rNode } from "./trace.js";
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
 *  not tell apart by distributional support.  A null guide means no query is in flight, so
 *  structural walkers keep plain first-edge behaviour.  `quiet` leaves no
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

  // THE EXACT TIER — the continuation the QUESTION names.  Every other
  // disambiguation below reads popularity, and is right to refuse likeness (see
  // the doc above); but the corpus also wrote down, for each continuation,
  // WHICH QUESTIONS IT ANSWERS — its establishing contexts — and what
  // a question names is no likeness.  When one of them is witnessed by the asker's bytes plus the
  // node's own, that continuation is the one being asked for.  Measured on the
  // 31.7M-node store: `Who is the father of Frederick II?` answered the
  // citizenship fact (the most-poured of eight) while `Frederick II father` —
  // one of the father fact's own establishing contexts — lay wholly inside the
  // question.  Exact, so it ranks first (exact-vs-approximate.md); when nothing
  // is witnessed the ladder below decides exactly as before.
  const asked = ctx._edgeAsked;
  const named = asked === null ? null : askedContinuations(ctx, id, nx, asked);
  if (named !== null && named.length === 1) return named[0];

  // Cap candidates at √N — the same bound the original chooseAmong used.
  // A hub context can accumulate thousands of continuations; the best-fit
  // one is among the first √N by insertion order (edges are never deleted,
  // so the oldest are the most established).  A strongly-supported edge
  // inserted beyond the cap is invisible here — the deliberate trade
  // against paying O(fan-out) count reads on every disambiguation.  Several
  // continuations named EQUALLY by the question are told apart by the same
  // ladder, over them alone.
  const capped = named ?? nx; // already the hub-capped prefix, by the read above

  // Distributional-evidence disambiguation, consulting BOTH read-outs of the
  // evidence the training poured:
  //   1. prevCount — how many DISTINCT contexts predict this candidate (one
  //      indexed COUNT; never a materialisation — a common continuation's
  //      reverse fan-in is corpus-sized).  Diversity of independent evidence
  //      is the primary signal: three different formulations agreeing beat
  //      one formulation repeated.
  //   2. haloMass — how many episode signatures were poured into the
  //      candidate's halo (repetition counts).  The tie-break among equally
  //      diverse candidates: a fact reinforced across many episodes is more
  //      corroborated than one seen once, and this is the DIRECT measure of
  //      that — consulting only the structural count would leave poured
  //      evidence on the table.
  // When both are equal, the first inserted wins.
  let best = capped[0];
  // Past the hub bound the first tells no more than the second.
  const supportOf = (id: number) =>
    cachedPrevCount(ctx, id, getStructCache(ctx));
  let bestSupport = supportOf(best);
  let bestMass = ctx.store.haloMass(best);
  for (let i = 1; i < capped.length; i++) {
    const support = supportOf(capped[i]);
    if (support < bestSupport) continue;
    const mass = ctx.store.haloMass(capped[i]);
    if (support > bestSupport || mass > bestMass) {
      best = capped[i];
      bestSupport = support;
      bestMass = mass;
    }
  }

  // NO consensusFloor gate here (tried and reverted — see
  // test/40-choosenext-scale-guard.test.mjs): that floor is calibrated for
  // POOLED, IDF-weighted CLIMB VOTES (commitVotes), where
  // each corroborating region contributes at most ln N and the floor grows with
  // N exactly as that per-region ceiling does (thresholds.md). `bestSupport`
  // here is a different kind of quantity — a raw prevCount of how many training
  // contexts predicted ONE destination, bounded by how often that specific fact
  // was retold, never by corpus size N. Gating an N-invariant count against an
  // N-growing threshold guarantees failure once N is large enough, discarding
  // genuinely, structurally dominant edges (observed: a fact corroborated
  // 2-to-1-1-1 refused at N≈325K, falling back to a noisy concept-hop). The
  // loop above already IS the "genuinely competing" test: a tie leaves
  // first-inserted as the pick (test/30's own pinned behaviour); a strict
  // winner is real evidence regardless of corpus scale. Matches `chooseNext`'s
  // own pseudocode, which has no such floor.

  // Trace is built lazily — the filter + map below only execute when a
  // trace listener is attached, so the common (no-trace) path pays only
  // for the prevCount calls in the loop above, never for extra rItemShort
  // byte-reads.
  if (ctx.trace && !quiet) {
    // A BOUNDED SAMPLE, AND THE COUNT.  A hub's step weighs √N
    // candidates.  The rationale explains the CHOICE, and the count says how wide
    // the field was; the declared candidate budget (`recallQueryK`) is what
    // bounds the sample, so no number is invented here.
    const others = capped
      .filter((c) => c !== best)
      .slice(0, ctx.cfg.rationaleSampleK);
    ctx.trace.step(
      "disambiguate",
      [rNode(ctx, best, "halo-evidence", bestSupport)],
      others.map((c) => rNode(ctx, c, "candidate", supportOf(c))),
      `${capped.length} continuations — distributional evidence selects ` +
        `the most corroborated (distinct contexts ${bestSupport}, ` +
        `poured mass ${bestMass})`,
    );
  }

  return best;
}

/** Of several facts told of one form, those `asked` does not tell another from,
 *  by what of it is asked still (`index`: a walk's own answer has said the rest):
 *  a fact is told from another when `asked` writes, but for damage
 *  ({@link standing}, {@link damageLeaves}), a part of it the other does not say,
 *  and no such part of the other.  What they all say — the subject, a template —
 *  is no difference between them, and a scrap of a part is none of it.  Of the
 *  facts that write the same bytes of the question, the shortest speaks for them
 *  — it says the least that is not asked — so each is read against as many as the
 *  question is written of in different ways, and the pass is linear in the
 *  facts. */
function saidApart(
  ctx: MindContext,
  facts: readonly number[],
  asked: { bytes: Uint8Array; index: WindowIndex },
): Map<number, Span[]> {
  const W = ctx.space.maxGroup, cap = phraseCap(asked.bytes.length, W);
  const open = indexedSpans(asked.bytes, asked.index, W);
  const told = facts.map((id) => {
    const form = offsetCanon(ctx, read(ctx, id, cap));
    const runs = orderedRuns(ctx, asked.bytes, form).flatMap(({ qs, qe, cs }) =>
      clipped([[qs, qe]], open).map(([s, e]) => ({ s, e, at: cs + s - qs }))
    );
    return {
      id,
      form,
      content: contentOf(form),
      asked: runs.map(({ s, e }): Span => [s, e]),
      said: runs.map(({ s, e, at }): Span => [at, at + e - s]),
    };
  });
  type Fact = typeof told[number];
  const says = (x: Fact, y: Fact): boolean =>
    unexplainedSpans(
      x.form.length,
      orderedRuns(ctx, x.form, y.form).map(({ qs, qe }): Span => [qs, qe]),
    ).some((part) => {
      const { held, owed } = standing(x.content, [part], x.said, damageLeaves);
      return held > 0 && held >= owed;
    });
  const tells = (x: Fact, y: Fact): boolean => says(x, y) && !says(y, x);
  const speak = new Map<string, Fact>();
  for (const x of told) {
    if (x.asked.length === 0) continue; // it writes nothing asked: it tells none
    const key = x.asked.join(";"), y = speak.get(key);
    if (y === undefined || x.form.length < y.form.length) speak.set(key, x);
  }
  const apart = told.filter((y) =>
    ![...speak.values()].some((x) => x !== y && tells(x, y))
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
 *  capital is famous for.  undefined ends the chain there: the node is what it
 *  reached, and what the question still owes pays for more (closure.md). */
export function chainNext(ctx: MindContext, id: number): number | undefined {
  const named = ctx._edgeAsked === null
    ? null
    : namedContinuations(ctx, id, ctx._edgeAsked);
  if (named?.length === 1) return named[0];
  if (ctx.meter && ctx.store.hasNext(id)) ctx.meter.chainsEnded++;
  return undefined;
}

/** A FRAGMENT ANSWERS OTHER QUESTIONS.  A recognised form that sits inside
 *  other forms (it has structural parents or containers) holds continuations
 *  because the forms it is a piece of were asked — suffix inheritance gives
 *  `f death` the answer of every `… place of death` question, and `director`
 *  the answer of every `… director` one.  Choosing one of several such
 *  continuations by popularity voices some other question's answer.  A
 *  fragment with several continuations leads somewhere FOR THIS QUESTION only
 *  when the question names one (the exact tier below).  So does a fragment
 *  with ONE continuation that no deposit learnt whole (`learntWhole`): every
 *  continuation it holds is inherited, and which one depends on deposit order
 *  (`ther` carried only the last `… mother` fact it was found reused in).  Nor
 *  does what tells its facts apart name one ({@link saidApart}): that says which
 *  fact of a thing is asked, and what a piece inherits is of several — `here` in `Where was the
 *  director of …?` is no `The Gentleman from Nowhere`.  A
 *  form learnt whole (`Tell me about X`'s `X`, a defined term) keeps its one
 *  continuation.  A form that is
 *  (nearly) the whole question is not a piece of it: the question says
 *  nothing beyond it, so its continuations answer THIS question.  Read by
 *  the cover's sites and CAST's substitution subject and redirection. */
export function answersOtherQuestions(
  ctx: MindContext,
  id: number,
  queryLen: number,
  siteLen: number,
): boolean {
  const asked = ctx._edgeAsked;
  if (asked === null || queryLen - siteLen < ctx.space.maxGroup) return false;
  const nx = ctx.store.nextFirst(id, 2);
  if (nx.length === 0) return false;
  if (!heldWithin(ctx, id) && !subjectOfSeveral(ctx, id)) return false;
  if (
    nx.length < 2 && ctx.store.learntWhole(id) &&
    !scaffoldingForm(ctx, id, siteLen)
  ) {
    return false;
  }
  const { named, several, byFacts } = askedEntry(
    ctx,
    id,
    ctx.store.nextFirst(id, hubBound(ctx)),
    asked,
  );
  return named === null || several === true ||
    byFacts === true &&
      named.every((fact) =>
        inherits(ctx, id, fact, phraseCap(queryLen, ctx.space.maxGroup))
      );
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
 *  leads to the same class among others.  At most one hub-bounded
 *  continuation read per such site. */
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
    answersOtherQuestions(ctx, st.payload, query.length, st.end - st.start) &&
    ctx.store.nextFirst(st.payload, hubBound(ctx)).includes(id)
  );
}

/** Whether `id` is a SUBJECT OF SEVERAL QUESTIONS: a whole form, no piece of
 *  others, each of whose (first two) continuations is also established by a
 *  context that writes it and more ({@link eachMoreSpecific}).  Which of them
 *  the question names may be read only off the climb's points (a use names
 *  the whole question's own thing), so a reader that refuses such a subject
 *  before the points are shown reads them again after (`readsPoints`). */
export function subjectOfSeveral(ctx: MindContext, id: number): boolean {
  return id >= 0 && !heldWithin(ctx, id) &&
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
  const hub = hubWindows(ctx, read(ctx, id, len));
  return hub.length > 0 && hub.every((h) => h === 1);
}

/** The continuations of `id` that `asked` NAMES (see {@link
 *  askedContinuations}) — for a caller holding material other than the whole
 *  question: the multi-hop walk asks with what of the question no product has
 *  restated yet.  null when none is named, and where the facts alone tell some
 *  of them from the rest and leave several: a choice is made among those, but
 *  the question names none. */
export function namedContinuations(
  ctx: MindContext,
  id: number,
  asked: { bytes: Uint8Array; index: WindowIndex },
): number[] | null {
  const nx = ctx.store.nextFirst(id, hubBound(ctx));
  if (nx.length === 0) return null;
  const { named, several } = askedEntry(ctx, id, nx, asked);
  return several ? null : named;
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
 *  by neither the question nor the node, only by both.  Measured over 5,236
 *  held-out 2Wiki questions: such a context is wholly witnessed by the
 *  question alone 69 times, by the question and the first hop 2,153 times.
 *
 *  BOUNDED: predecessor reads share one √N budget across the candidates (see
 *  the loop below), asked cheapest first; past it the tier abstains for the
 *  rest, metered, and the ladder decides as before.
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
export function askedEvidence(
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
  // Named alike, or by nothing but its use, the facts are read themselves.
  const alike = entry.named === null || entry.byUse ? nx : entry.named;
  if (alike.length > 1) {
    const named = saidApart(ctx, alike, asked);
    if (named.size < alike.length) {
      entry = {
        named: [...named.keys()],
        several: entry.named === null && named.size > 1,
        ...(entry.named === null ? { byFacts: true as const } : {}),
        spans: new Map([...named].map(([n, spans]) => [n, [
          ...entry.spans.get(n) ?? [],
          ...spans.map(([s, e]): [number, number] => [s, e]),
        ]])),
      };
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
    if (most <= seen.score) return seen.entry;
  }
  const other = byCoInstance(ctx, id, nx, asked, formCap, allowance);
  if (seen.entry.named === null && other.named === null) {
    return byUse(ctx, id, nx, asked, allowance);
  }
  if (seen.entry.named === null) return other;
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
    if (framed > seen.score) return other;
  }
  return seen.entry;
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
