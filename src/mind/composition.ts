// composition.ts — the one composition of a question: its own decomposition
// (the forms recognition reads in it) and every piece of it another inference
// already grounded, composed through ONE lightest-derivation search.
//
// A piece enters the search as a recognised completion over its stretch
// (graph-search.ts, `Piece`), so every rule that composes, decomposes, fuses,
// splices or joins applies to it, in any sequence, whatever grounded it.  The
// cover mechanism is this composition with no pieces; the decider runs it
// again with the pieces of every candidate the market produced (pipeline.ts),
// never asking which mechanism produced which.

import type { MindContext } from "./types.js";
import type {
  ConceptLicence,
  ConnectorLicence,
  DerivationStep,
  Piece,
  Seg,
  Site,
} from "./graph-search.js";
import { canonResolve, read, resolve } from "./primitives.js";
import { twoQuanta } from "../geometry.js";
import { bytesEqual, concatBytes, indexOf } from "../bytes.js";
import {
  answersOtherQuestions,
  guidedFirst,
  stepEvidence,
} from "./choice.js";
import { heldPoints } from "./points.js";
import { hubBound } from "./scale.js";
import { offsetCanon } from "./align.js";
import { conceptHop } from "./match.js";
import { bridge } from "./resonance.js";
import { decodeText } from "./rationale.js";
import { indexedSpans, windowIndex } from "./evidence.js";
import {
  clipped,
  insideAnsweredTurn,
  restates,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "./derivation.js";
import type { RationaleItem } from "./rationale.js";
import { rItem, rNode, traceDerivation } from "./trace.js";
import type { MechanismResult, Precomputed } from "./pipeline-mechanism.js";

// ── Concept / connector pre-resolution ──────────────────────────────────────

/** The concept hops the cover may take, OFFERED up front and looked up only
 *  when the search asks (see {@link Licence}): every recognised form with no
 *  continuation of its own may borrow a halo sibling's. */
export interface CoverConcepts extends ConceptLicence {
  /** Look up the asked forms' concept targets not yet granted. */
  grant(nodes: Iterable<number>): Promise<void>;
}

export function offerConcepts(
  ctx: MindContext,
  sites: ReadonlyArray<Site>,
): CoverConcepts {
  const offered = new Set<number>();
  for (const { payload: n } of sites) {
    if (!offered.has(n) && !ctx.store.hasNext(n)) offered.add(n);
  }
  const granted = new Map<number, number | null>();
  return {
    offered,
    granted,
    asked: new Set(),
    async grant(nodes) {
      const found: Array<[number, number]> = [];
      for (const n of nodes) {
        if (granted.has(n)) continue;
        const hop = await conceptHop(ctx, n);
        granted.set(n, hop);
        if (hop !== null) found.push([n, hop]);
      }
      if (found.length > 0) {
        ctx.trace?.step(
          "resolveConcepts",
          found.map(([n]) => rNode(ctx, n, "edgeless-form")),
          found.map(([, h]) => rNode(ctx, h, "concept-sibling")),
          "borrow a synonym's continuation edge for each edge-less form the search reached (a concept/halo hop)",
        );
      }
    },
  };
}

/** The connectors the cover may splice, OFFERED up front and BRIDGED only when
 *  the search asks (see {@link ConnectorLicence}): every pair a learnt whole
 *  could run together — two touching sites, each side as itself or as its
 *  answer, in both orders — and, when three or more answers are recognised, the
 *  first answer to each later one (the N-ary whole). */
export interface CoverConnectors extends ConnectorLicence {
  /** Bridge the asked pairs not yet granted. */
  grant(keys: Iterable<string>): Promise<void>;
}

export function offerConnectors(
  ctx: MindContext,
  sites: ReadonlyArray<Site>,
  query?: Uint8Array,
): CoverConnectors {
  const answerOf = (n: number) => guidedFirst(ctx, n) ?? n;
  // A site's continuation already present elsewhere in the query is stale
  // transcript evidence: cover still needs the site for structural context,
  // but the answer leaves that continuation out as already said. Offering
  // pairwise/n-ary bridges for it can only create connectors that are later
  // discarded — a semantically neutral gate (it removes work whose product
  // `voicedParts` leaves out), and a cumulative (multi-turn) query is exactly
  // where such already-answered continuations recur.
  const answered = { at: 0 };
  const ordered = [...sites]
    .sort((a, b) => a.start - b.start)
    .filter((s) => {
      if (insideAnsweredTurn(ctx.answeredSpans, answered, s.start, s.end)) {
        return false;
      }
      if (query === undefined || ctx.answeredSpans.length === 0) return true;
      const continuations = ctx.store.nextFirst(s.payload, hubBound(ctx));
      return !continuations.some((answer) => {
        // PREFIX-CAPPED (bounded-reads.md): a candidate longer than the query
        // cannot occur INSIDE it, so read one byte past the query's length —
        // enough to detect the overflow — and reject without reconstructing the
        // rest. The `+ 1` is what makes the test exact rather than a
        // truncation: a result of exactly `query.length + 1` bytes is known to
        // be too long, and anything shorter is the candidate's COMPLETE
        // content, so the substring test below reads all of it.
        //
        // This loop runs up to hubBound(ctx) = √N reads PER SITE, and only on a
        // multi-turn response — `answeredSpans` is empty for a plain respond(),
        // so the probe does not execute there. The cap bounds the size of each
        // read by the query, not their count.
        const bytes = read(ctx, answer, query.length + 1);
        // THE CONTENT READING of the same exclusion: the site's own
        // continuation already occurs in the query, so voicing it back adds
        // nothing.  It is the restatement law with no `proper` flag — the
        // containment reading that also admits the whole query.
        return restates(query, bytes, 0, { equate: ctx.canon });
      });
    });
  const pairwise = new Set<string>();
  for (let i = 0; i + 1 < ordered.length; i++) {
    if (ordered[i].end !== ordered[i + 1].start) continue;
    const lefts = [ordered[i].payload, answerOf(ordered[i].payload)];
    const rights = [ordered[i + 1].payload, answerOf(ordered[i + 1].payload)];
    for (const l of new Set(lefts)) {
      for (const r of new Set(rights)) {
        if (l === r) continue;
        pairwise.add(l + "," + r);
        pairwise.add(r + "," + l);
      }
    }
  }
  const orderedNodes: Array<{ node: number; bytes: Uint8Array }> = [];
  const seenN = new Set<number>();
  for (const s of ordered) {
    const node = guidedFirst(ctx, s.payload) ?? s.payload;
    if (seenN.has(node)) continue;
    seenN.add(node);
    orderedNodes.push({ node, bytes: read(ctx, node) });
  }
  const nary = new Map<
    string,
    { left: Uint8Array; right: Uint8Array; allowance: number }
  >();
  if (orderedNodes.length >= 3) {
    const first = orderedNodes[0];
    const W = ctx.space.maxGroup;
    let middleBytes = 0; // Σ bytes of the answers BETWEEN first and m-th
    for (let m = 1; m < orderedNodes.length; m++) {
      // The N-ary interior legitimately holds every intermediate answer
      // plus one W-quantum of glue per joint — pass that allowance so the
      // bridge's phrase-scale cap admits the whole learnt run.  Asked only
      // when the pairwise bridge of the same key (if offered) found nothing.
      nary.set(first.node + "," + orderedNodes[m].node, {
        left: first.bytes,
        right: orderedNodes[m].bytes,
        allowance: middleBytes + (m + 1) * W,
      });
      middleBytes += orderedNodes[m].bytes.length;
    }
  }
  const granted = new Map<string, Uint8Array | null>();
  return {
    offered: new Set([...pairwise, ...nary.keys()]),
    granted,
    asked: new Set(),
    async grant(keys) {
      const found: Array<[string, Uint8Array]> = [];
      for (const key of keys) {
        if (granted.has(key)) continue;
        let link: Uint8Array | null = null;
        if (pairwise.has(key)) {
          const comma = key.indexOf(",");
          if (ctx.meter) ctx.meter.coverBridges++;
          link = await bridge(
            ctx,
            read(ctx, Number(key.slice(0, comma))),
            read(ctx, Number(key.slice(comma + 1))),
          );
        }
        const whole = nary.get(key);
        if (link === null && whole !== undefined) {
          if (ctx.meter) {
            ctx.meter.coverBridges++;
            ctx.meter.coverAllowanceBytes += whole.allowance;
          }
          link = await bridge(ctx, whole.left, whole.right, whole.allowance);
        }
        granted.set(key, link);
        if (link !== null) found.push([key, link]);
      }
      if (found.length > 0) {
        ctx.trace?.step(
          "resolveConnectors",
          ordered.map((s) => rItem(read(ctx, s.payload), "answer", s.payload)),
          found.map(([pair, bytes]) => ({
            text: `${pair}: "${decodeText(bytes)}"`,
            role: "connector",
          } as RationaleItem)),
          "the bytes the graph splices between adjacent answers the search reached (asked of the gist space)",
        );
      }
    },
  };
}

/** The sites the cover stands on before the climb's points: recognition's,
 *  rid of fragments that answer other questions.  One reading for the run and for
 *  `readsPoints`; only the run traces and meters it. */
export function coverSites(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  run: boolean,
): Array<{ start: number; end: number; payload: number }> {
  const traced = run ? ctx.trace : null;
  let sites = pre.rec.sites;

  // THE QUESTION ITSELF, HELD WHOLE, IS THE COVER.  A site that is all of the
  // question is one move with nothing left unaccounted: no cover over its
  // pieces can weigh less (each further piece is a further move, each byte
  // left out a PASS).  So its pieces are not read at all.
  const whole = sites.find((s) => s.start === 0 && s.end === query.length);
  if (
    whole !== undefined &&
    !answersOtherQuestions(ctx, whole.payload, query.length)
  ) return [whole];

  // A FRAGMENT ANSWERS OTHER QUESTIONS (choice.ts).  So does a piece of such a
  // site: the question's subject is the whole it was refused as, and `Robert`
  // inside `When did Robert Constantin die?` is another entity.
  const refused = sites.filter((s) =>
    answersOtherQuestions(ctx, s.payload, s.end - s.start)
  );
  const leading = sites.filter((s) =>
    !refused.some((r) => r.start <= s.start && s.end <= r.end)
  );
  if (leading.length < sites.length) {
    if (ctx.meter && run) {
      ctx.meter.unaskedFragments += sites.length - leading.length;
    }
    traced?.step(
      "unaskedFragments",
      sites.filter((s) => !leading.includes(s)).map((s) =>
        rItem(query.subarray(s.start, s.end), "fragment", s.payload, [
          s.start,
          s.end,
        ])
      ),
      [],
      "a piece of other forms whose continuations the question names none of — it answers other questions",
    );
    sites = leading;
  }
  return sites;
}

/** A FORM THE QUESTION HOLDS UNDER ITS EQUIVALENCE IS A SITE TOO
 *  (points.ts, `heldPoints`): the climb proposed it, the canonical
 *  question's bytes decided it — `Man At Bath` holds the stored `Man at Bath`.
 *  Read once the climb has run (the pipeline reads the cover again then, when
 *  this admits one: `readsPoints`); a recognised site that covers it stands in its
 *  place.  The same bar an argument clears (two quanta), leading
 *  somewhere, and not a piece that answers other questions. */
export function heldSites(
  ctx: MindContext,
  query: Uint8Array,
  sites: ReadonlyArray<{ start: number; end: number }>,
): Array<{ start: number; end: number; payload: number }> {
  const out: Array<{ start: number; end: number; payload: number }> = [];
  for (const p of heldPoints(ctx, twoQuanta(ctx.space.maxGroup))) {
    if (!ctx.store.hasNext(p.payload)) continue;
    // The whole the question holds is a longer reading than the pieces
    // recognition read inside it: only a site that covers it stands instead.
    if (
      [...sites, ...out].some((s) => s.start <= p.start && s.end >= p.end)
    ) continue;
    if (
      answersOtherQuestions(ctx, p.payload, p.end - p.start)
    ) continue;
    out.push(p);
  }
  return out;
}

/** The sites that are things the question asks of.  WHAT NAMES THE STEP FROM ONE
 *  TO ITS FACT IS NO OTHER THING: `the director` of `… the director of film
 *  Honeymoon` chose what is said of `Honeymoon`, and is not the film `The`.  Two
 *  that name each other's step are both asked of; less than a window past what
 *  names it is no thing either. */
function topics<S extends Site>(
  ctx: MindContext,
  sites: readonly S[],
): S[] {
  const steps = sites.map((s) =>
    s.payload < 0 ? [] : stepEvidence(ctx, s.payload)
  );
  const names = (by: number, s: Site): boolean =>
    spanBytes(unexplainedSpans(s.end - s.start, steps[by].map(
      ([a, b]): Span => [a - s.start, b - s.start],
    ))) < Math.min(ctx.space.maxGroup, s.end - s.start);
  const kept = sites.filter((s, i) =>
    !sites.some((t, j) =>
      (t.end <= s.start || s.end <= t.start) && names(j, s) && !names(i, t)
    )
  );
  if (kept.length < sites.length) {
    ctx.trace?.step(
      "namesAStep",
      sites.filter((s) => !kept.includes(s)).map((s) =>
        rNode(ctx, s.payload, "form")
      ),
      [],
      "what names the step from another thing to its fact is no thing asked of",
    );
  }
  return kept;
}

// ── The composition ─────────────────────────────────────────────────────────

/** A stretch of the question an inference grounded, offered to the
 *  composition: its answer bytes over `[i, j)` and the moves it took. */
export interface GroundedPiece {
  i: number;
  j: number;
  bytes: Uint8Array;
  moves: number;
}

/** WHAT A COVER VOICES of the spans it chose, and those it leaves out because
 *  they only restate the question.  The one selection: the answer is these parts
 *  joined, and what it is said to carry of the asker's own words
 *  ({@link scaffoldingOf}) is read off the same ones.
 *
 *  What is left out is stale or a step, never evidence against the rest: the
 *  other spans a derivation chose stand on their own. */
function voicedParts(
  ctx: MindContext,
  query: Uint8Array,
  segs: readonly Seg[],
): { restated: Seg[]; parts: Seg[] } {
  const W = ctx.space.maxGroup;
  // A substitution (an edge followed from a site, never the site's own text read
  // back) the question already holds elsewhere is no answer: a recognised PRIOR
  // TURN carries a genuine continuation, said moments later in the same query.
  // Under a window bytes agree by chance.
  const restated = segs.filter((s) =>
    s.rec &&
    !restates(query.subarray(s.i, s.j), s.bytes, 0, {
      equate: ctx.canon,
      whole: true,
    }) &&
    restates(query, s.bytes, W, { equate: ctx.canon, proper: true })
  );
  const facts = segs.filter((x) => x.rec && x.node !== undefined);
  // A subject is a THING — a form a deposit learnt whole — never a fragment
  // the question's bytes happen to hold (`ountry`, inside `country`, whose
  // inherited continuation is somebody's fact).
  const subjectAt = (y: Seg): boolean => {
    const asked = query.subarray(y.i, y.j);
    const site = resolve(ctx, asked) ?? canonResolve(ctx, asked);
    return site !== null && ctx.store.learntWhole(site);
  };
  // A CHAIN'S INTERMEDIATE IS NOT VOICED.  A composed fact that voices the
  // subject of another composed fact — the question span that fact stood on —
  // is a step toward it, not a second answer (`The performer of Heaven is
  // Namie Amuro.` before `The place of birth of Namie Amuro is …`).  A
  // comparison's two facts hold neither one the other's subject, and both stay.
  const intermediate = (x: Seg): boolean =>
    facts.some((y) =>
      y !== x && y.node !== x.node && !(x.i <= y.i && y.j <= x.j) &&
      subjectAt(y) &&
      indexOf(
          offsetCanon(ctx, x.bytes),
          offsetCanon(ctx, query.subarray(y.i, y.j)),
          0,
        ) >= 0
    );
  // Two that voice each other's subject are no chain.
  const steps = facts.filter(intermediate);
  const ends = segs.some((x) => x.rec && !steps.includes(x));
  const told = segs.filter((x) =>
    !restated.includes(x) && !(ends && steps.includes(x))
  );
  // WHAT ONE PART ALREADY SAYS IS NOT SAID AGAIN: a fact an earlier one is, a
  // part of a window or more that a longer one holds, or what the question
  // writes before a fact to ask for it.
  const voiced = told.filter((y) => y.rec);
  const again = (x: Seg): boolean =>
    voiced.some((y) =>
      restates(y.bytes, x.bytes, W, { proper: true }) ||
      y.i < x.i && bytesEqual(y.bytes, x.bytes) &&
        (x.bytes.length >= W || x.node !== undefined)
    );
  const asked = offsetCanon(ctx, query);
  const asks = unionSpans(
    told.filter((x) => !x.rec).map((x): Span => [x.i, x.j]),
    0,
  ).filter(([from, to]) =>
    voiced.some((y) =>
      (y.i === to || y.j === from) && indexedSpans(
          asked.subarray(from, to),
          windowIndex(offsetCanon(ctx, y.bytes), W),
          W,
        ).length > 0
    )
  );
  const said = told.filter((x) =>
    x.rec ? !again(x) : clipped([[x.i, x.j]], asks).length === 0
  );
  const recognised = said.filter((s) => s.rec);
  if (recognised.length === 0) return { restated, parts: [] };
  const first = said.indexOf(recognised[0]);
  const last = said.lastIndexOf(recognised[recognised.length - 1]);
  if (first < last) return { restated, parts: said.slice(first, last + 1) };
  // ONE ANSWER IS SAID AS IT WAS TOLD.  What stands around it is the question's,
  // however short: voiced, it would be claimed with the answer, and nothing told
  // it.
  return { restated, parts: recognised };
}

/** The SCAFFOLDING an answer carries: the runs of the question nothing
 *  recognised among its `parts`, passed through as the asker wrote them.
 *
 *  ONLY RUNS OF AT LEAST ONE WINDOW COUNT, and a run is measured whole, an
 *  unrecognised byte being a span of its own.  A period, a question mark, the
 *  space between two fused topics are GLUE: they belong to the answer's surface,
 *  and dropping them to look better-derived would be a worse answer.  A phrase
 *  the derivation never explained (`famous for`) is another claim entirely. */
function scaffoldingOf(parts: readonly Seg[], W: number): Span[] {
  return unionSpans(
    parts.filter((s) => !s.rec).map((s): Span => [s.i, s.j]),
    0,
  ).filter(([a, b]) => b - a >= W);
}

/** Compose the question: its recognised sites, and `pieces` — stretches other
 *  inferences grounded — in one lightest derivation.  With no pieces this is
 *  the cover mechanism's run. */
export async function compose(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  pieces: ReadonlyArray<GroundedPiece> = [],
): Promise<MechanismResult[]> {
  const scope = pieces.length === 0 ? "cover" : "compose";
  {
    const { rec } = pre;
    let sites = coverSites(ctx, query, pre, true);

    sites = [...sites, ...heldSites(ctx, query, sites)];
    // A composition stands only on what may answer the question (licence.ts).
    // A form that leads nowhere asks no licence.
    const licensed: typeof sites = [];
    for (const s of sites) {
      if (
        s.payload < 0 || !ctx.store.hasNext(s.payload) ||
        await pre.licence(s.payload) !== null
      ) licensed.push(s);
    }
    sites = topics(ctx, licensed);

    if (sites.length === 0 && pieces.length === 0) return [];

    const connectors = ctx.meter
      ? ctx.meter.timeSync(
        `${scope}.offerConnectors`,
        () => offerConnectors(ctx, sites, query),
      )
      : offerConnectors(ctx, sites, query);
    const concepts = ctx.meter
      ? ctx.meter.timeSync(
        `${scope}.offerConcepts`,
        () => offerConcepts(ctx, sites),
      )
      : offerConcepts(ctx, sites);

    // A piece is a completion over its stretch: it names the node its bytes
    // are, when the store holds them, so it can be a part of an outer form,
    // and the cover can stop at its edges.
    const grounded: Piece[] = pieces.map((p) => ({
      i: p.i,
      j: p.j,
      bytes: p.bytes,
      node: resolve(ctx, p.bytes) ?? undefined,
      cost: p.moves,
    }));
    const recognised = ctx.trace?.lastIndex("recognise");
    const tCover = ctx.trace?.enter(
      scope,
      [
        ...sites.map((s) =>
          rItem(query.subarray(s.start, s.end), "form", s.payload, [
            s.start,
            s.end,
          ])
        ),
        ...grounded.map((p) => rItem(p.bytes, "piece", p.node, [p.i, p.j])),
      ],
      recognised === undefined ? undefined : [recognised],
    );

    // COVER, GRANT WHAT IT ASKED, COVER AGAIN — until a cover asks for nothing
    // (see Licence in graph-search.ts).  Only the final cover's derivations reach the
    // rationale; a provisional one is superseded, not part of the answer.
    let derivations: DerivationStep[][] = [];
    let solved: ReturnType<typeof ctx.search.cover>;
    for (;;) {
      derivations = [];
      solved = ctx.search.cover(
        query.length,
        sites,
        concepts,
        rec.leaves,
        undefined,
        connectors,
        ctx.trace ? (steps) => derivations.push(steps) : undefined,
        grounded,
      );
      if (concepts.asked.size === 0 && connectors.asked.size === 0) break;
      const grant = async () => {
        await concepts.grant([...concepts.asked]);
        await connectors.grant([...connectors.asked]);
      };
      if (ctx.meter) await ctx.meter.time(`${scope}.grant`, grant);
      else await grant();
    }
    for (const steps of derivations) traceDerivation(ctx, steps);
    const segs = solved && solved.segs;
    tCover?.done(
      segs === null
        ? []
        : segs.map((s) =>
          rItem(s.bytes, s.rec ? "chosen" : "bridge", s.node, [s.i, s.j])
        ),
      segs === null
        ? "no cover of the query composed"
        : "lightest derivation: the chosen spans, left to right",
    );

    if (segs === null) return [];

    const { restated, parts } = voicedParts(ctx, query, segs);
    if (restated.length > 0) {
      ctx.trace?.step(
        "restatedSpan",
        restated.map((s) => rItem(s.bytes, "substituted", s.node, [s.i, s.j])),
        [],
        "the chosen span's substitution already occurs elsewhere in the query — trimmed from the answer, not an answer itself",
      );
    }
    if (parts.length === 0) return [];
    const composed = concatBytes(parts.map((s) => s.bytes));

    ctx.trace?.step(
      "liftAnswer",
      segs.map((s) =>
        rItem(s.bytes, s.rec ? "chosen" : "scaffolding", s.node, [s.i, s.j])
      ),
      [rItem(composed, "answer", resolve(ctx, composed) ?? undefined)],
      "lift the recognised region out of the asker's framing",
      tCover ? [tCover.index] : undefined,
    );

    // accounted = RECOGNISED, non-restating cover spans only — a trimmed
    // restated span contributes nothing to the composed answer, so it must
    // not be priced as if it did (PASS-carried bytes are priced already;
    // the diagnostic label reflects the same distinction).
    const accounted: Array<[number, number]> = segs
      .filter((s) => s.rec && !restated.includes(s))
      .map((s) => [s.i, s.j]);
    const reads = segs.flatMap((x) => {
      if (!x.rec || x.node === undefined) return [];
      const at = sites.find((s) => s.start === x.i && s.end === x.j);
      // A form written anew stands on those it was written from.
      return (at !== undefined
        ? [at]
        : sites.filter((s) =>
          x.i <= s.start && s.end <= x.j && ctx.store.hasNext(s.payload)
        )).map((s) => s.payload);
    });
    return [{
      bytes: composed,
      reads,
      accounted,
      // WHAT THE ANSWER SPEAKS FOR, declared: the facts it composed.  Never
      // inferred from the forms of the answer the question witnesses: an
      // order-free window witness takes `John II` for the question's `John III`.
      used: new Set<number>(
        segs.flatMap((s) =>
          s.rec && s.node !== undefined && !restated.includes(s) ? [s.node] : []
        ),
      ),
      // The derivation's DISCRETE work.  The bytes the chart could not
      // recognise are NOT priced here: they are exactly the spans `accounted`
      // leaves uncovered, and the pipeline's one formula charges them at PASS —
      // the same formula that prices every other mechanism's candidate.  No
      // mechanism spells a cost of its own.
      moves: solved!.moves,
      scaffolding: scaffoldingOf(parts, ctx.space.maxGroup),
    }];
  }
}
