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
import { indexOf } from "../bytes.js";
import { answersOtherQuestions, guidedFirst } from "./choice.js";
import { heldPoints } from "./points.js";
import { hubBound } from "./scale.js";
import { offsetCanon } from "./align.js";
import { scaffoldSpans } from "./windows.js";
import { conceptHop } from "./match.js";
import { bridge } from "./resonance.js";
import { liftAnswer, liftedScaffolding, segRestatesQuery } from "./types.js";
import { decodeText } from "./rationale.js";
import { insideAnsweredTurn, restates } from "./derivation.js";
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
  // but liftAnswer will trim that continuation as already answered. Offering
  // pairwise/n-ary bridges for it can only create connectors that are later
  // discarded — a semantically neutral gate (it removes work whose product
  // liftAnswer throws away), and a cumulative (multi-turn) query is exactly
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
        // so the probe does not execute there. The cap cannot reduce the read
        // COUNT — only a semantic change to the "already answered" test could —
        // but it bounds each read by the query instead of by the corpus, which
        // is what bounded-reads.md asks for and what rescues a SHORT query: at
        // 3 bytes this reads 4 bytes per candidate instead of the ~231 it
        // averaged before.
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
 *  rid of fragments that answer other questions.  One reading for the run and for `readsPoints`; only the run
 *  traces and meters it. */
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
  // left out a PASS).  So its pieces are not read at all — judging each of
  // them (`answersOtherQuestions`) was four fifths of a verbatim question's
  // cover on the 900 MB store.
  const whole = sites.find((s) => s.start === 0 && s.end === query.length);
  if (
    whole !== undefined &&
    !answersOtherQuestions(ctx, whole.payload, query.length, query.length)
  ) return [whole];

  // A FRAGMENT ANSWERS OTHER QUESTIONS (choice.ts) — and the cover used to
  // account the fragment's bytes as explained by the stranger's answer.  So
  // does a piece of such a site: the question's subject is the whole it was
  // refused as, and `Robert` inside `When did Robert Constantin die?` is
  // another entity, whose father the cover voiced.
  const refused = sites.filter((s) =>
    answersOtherQuestions(ctx, s.payload, query.length, s.end - s.start)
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
 *  this admits one: `readsPoints`); where recognition already read bytes, its
 *  site stands.  The same bar an argument clears (two quanta), leading
 *  somewhere, and not a piece that answers other questions. */
export function heldSites(
  ctx: MindContext,
  query: Uint8Array,
  sites: ReadonlyArray<{ start: number; end: number }>,
): Array<{ start: number; end: number; payload: number }> {
  const out: Array<{ start: number; end: number; payload: number }> = [];
  for (const p of heldPoints(ctx, twoQuanta(ctx.space.maxGroup))) {
    if (!ctx.store.hasNext(p.payload)) continue;
    // A form held with a span left out is a longer reading than the pieces
    // recognition read inside it: only a site that covers it stands instead.
    if (
      [...sites, ...out].some((s) =>
        p.leftOut === true
          ? s.start <= p.start && s.end >= p.end
          : s.start < p.end && p.start < s.end
      )
    ) continue;
    if (
      answersOtherQuestions(ctx, p.payload, query.length, p.end - p.start)
    ) continue;
    out.push(p);
  }
  return out;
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
    sites = licensed;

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
    let splits = rec.splits;
    if (grounded.length > 0) {
      splits = new Set(rec.splits);
      for (const p of grounded) {
        splits.add(p.i);
        splits.add(p.j);
      }
    }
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
        splits,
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

    const W = ctx.space.maxGroup;
    // A chosen span's SUBSTITUTED bytes (an edge followed from a recognised
    // site, not the site's own literal text read back) that equal a byte
    // span the query ALREADY CONTAINS elsewhere restates part of the
    // question — never an answer (see {@link segRestatesQuery}).  A
    // recognised site that is itself an entire PRIOR TURN of a multi-turn
    // query is exactly this shape: it carries a genuine learnt
    // continuation, but that continuation is something the asker already
    // said moments later in the SAME query.  liftAnswer TRIMS such spans
    // out of both the framing decision and the final concatenation — the
    // OTHER spans a derivation chose are independent evidence and must not
    // be discarded along with the stale one.
    const restated = segs.filter((s) =>
      segRestatesQuery(s, query, W, ctx.canon)
    );
    if (restated.length > 0) {
      ctx.trace?.step(
        "restatedSpan",
        restated.map((s) => rItem(s.bytes, "substituted", s.node, [s.i, s.j])),
        [],
        "the chosen span's substitution already occurs elsewhere in the query — trimmed from the answer, not an answer itself",
      );
    }

    // A CHAIN'S INTERMEDIATE IS NOT VOICED.  A composed fact that voices the
    // subject of another composed fact — the question span that fact stood on —
    // is a step toward it, not a second answer (`The performer of Heaven is
    // Namie Amuro.` before `The place of birth of Namie Amuro is …`); and a fact
    // the composition already voices is not voiced again.  A comparison's two
    // facts hold neither one the other's subject, and both stay.
    const recs = segs.filter((x) => x.rec && x.node !== undefined);
    // A subject is a THING — a form a deposit learnt whole — never a fragment
    // the question's bytes happen to hold (`ountry`, inside `country`, whose
    // inherited continuation is somebody's fact).
    const subjectAt = (y: Seg): boolean => {
      const site = resolve(ctx, query.subarray(y.i, y.j)) ??
        canonResolve(ctx, query.subarray(y.i, y.j));
      return site !== null && ctx.store.learntWhole(site);
    };
    const intermediate = (x: Seg): boolean =>
      recs.some((y) =>
        y !== x && y.node !== x.node && !(x.i <= y.i && y.j <= x.j) &&
        subjectAt(y) &&
        indexOf(
            offsetCanon(ctx, x.bytes),
            offsetCanon(ctx, query.subarray(y.i, y.j)),
            0,
          ) >= 0
      );
    const again = (x: Seg): boolean =>
      recs.some((y) =>
        y !== x && y.i < x.i && y.bytes.length === x.bytes.length &&
        indexOf(y.bytes, x.bytes, 0) === 0
      );
    const kept = segs.filter((x) => !(x.rec && (intermediate(x) || again(x))));
    const voicedSegs = kept.some((x) => x.rec) ? kept : segs;
    const composed = liftAnswer(voicedSegs, query.length, query, W, ctx.canon);
    if (composed === null) return [];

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
    //
    // …and a span made of nothing but corpus-global scaffolding names nothing:
    // every window of it is a piece of more than √N stored forms, so the form
    // recognised there — the song `What`, in the trained store — is one of
    // thousands it could be.  Voicing that form's fact explains no byte the
    // asker owes: measured, `What country is Jerry Bock a citizen of?` was won
    // by `The performer of What is Melinda Marx.` glued onto the right fact.
    const scaffold = scaffoldSpans(ctx, query);
    const accounted: Array<[number, number]> = segs
      .filter((s) =>
        s.rec && !segRestatesQuery(s, query, W, ctx.canon) &&
        !scaffold.some(([a, b]) => a <= s.i && s.j <= b)
      )
      .map((s) => [s.i, s.j]);
    const reads = recs.flatMap((x) => {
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
      // WHAT THE ANSWER SPEAKS FOR, declared: the facts it composed.  Inferred
      // instead (every form of the answer the question witnesses), an
      // order-free window witness took `John II` for the question's `John III`
      // and consumed the walk's pivot.
      used: new Set<number>(
        segs.flatMap((s) => s.rec && s.node !== undefined ? [s.node] : []),
      ),
      // The derivation's DISCRETE work.  The bytes the chart could not
      // recognise are NOT priced here: they are exactly the spans `accounted`
      // leaves uncovered, and the pipeline's one formula charges them at PASS —
      // the same formula that prices every other mechanism's candidate.  No
      // mechanism spells a cost of its own.
      moves: solved!.moves,
      // How much of the composed answer is the asker's own unexplained words
      // (the spans the liftAnswer trace above labels "scaffolding").  Cover is
      // the mechanism that can carry them, because a PASS span still lands in
      // the cover it returns.
      scaffolding: liftedScaffolding(
        segs,
        query.length,
        query,
        W,
        ctx.canon,
      ),
    }];
  }
}
