// match.ts — the ONE elementary operation behind every generalising mechanism:
// MATCH a learned structure against bytes, then PROJECT along a learned
// relation, gated by a derived threshold.
//
// Every grounding/generalisation mechanism in the mind is a configuration of
// this single (matcher, direction, gate) operation:
//
//   mechanism           matcher                        direction     gate
//   ─────────────────── ────────────────────────────── ───────────── ────────────────
//   cover follow-edge   exact (content-addressed)      forward       —
//   concept hop         halo sibling                   forward       conceptThreshold
//   recall tier 0–1     identity / whole-query gist    fwd/reverse   identityBar
//   skill extraction    locate() ladder (exact→halo→   read-out      per-step gates
//                       gist) on the exemplar's frames
//   CAST substitution   alignGraded() (graded ladder:  insert        frame shapes
//                       literal W-grams → halo sites)
//   CAST comparison     analogyStrength() (halo,       juxtapose     conceptThreshold
//                       direct or mutual-sibling)
//   multi-hop pivot     byte containment               forward       —
//   articulation        halo sibling                   substitute    conceptThreshold
//   reference           frameSlots() (the shared       carry into    agreement on
//                       aligner, gaps contracted)      the answer    the outcome
//
// This module holds the shared vocabulary those configurations are built
// from — the MATCHERS (locate, alignRuns, alignGraded, alignAround/frameSlots,
// analogyStrength) and the PROJECTIONS (follow, conceptHop, reverseContext,
// project) — so each mechanism file states only its configuration, never its
// own copy of the machinery.  Most gates live in geometry.ts (derived, never
// tuned); the STRUCTURAL gate that is a byte predicate rather than a
// threshold — isSpanShaped — lives here beside the matchers it gates.

import { cosine, Vec } from "../vec.js";
import { LifeMemo } from "../memo.js";
import type { Hit } from "../store.js";
import {
  conceptThreshold,
  dominates,
  identityBar,
  phraseCap,
} from "../geometry.js";
import { bytesEqual, indexOf, latin1, sharedEnds } from "../bytes.js";
import type { MindContext } from "./types.js";
import { windowAt } from "./canonical.js";
import { foldTree, gistOf, perceive, read, resolve } from "./primitives.js";
import {
  argmaxCosine,
  chainNext,
  chooseAmong,
  chooseNext,
  guidedFirst,
  hubBound,
  hubCap,
  identicalParts,
  spanHalo,
  substitutes,
  substitutionGrade,
} from "./traverse.js";
import { recognise, segment } from "./recognition.js";
import type { Site } from "./graph-search.js";

// ═══════════════════════════════════════════════════════════════════════════
// MATCHERS — locating learned structure in/against bytes, by graded strictness
// ═══════════════════════════════════════════════════════════════════════════

/** Where {@link locate} found a needle: the span the HAYSTACK holds there,
 *  with its own start and end, and whether its bytes ARE the needle's.  A
 *  relaxed tier finds a span that plays the needle's part — a query form
 *  whose distributional role matches it, or a segment whose gist does — not
 *  the needle's bytes, so its length is the span's, never the needle's, and
 *  `exact: false` says an equivalence, not identity, made it correspond. */
export interface Located {
  start: number;
  end: number;
  exact: boolean;
}

/** The graded LOCATE ladder: find `needle` in `haystack` at or after
 *  `fromPos`, strictest matcher first, relaxing only when the stricter one
 *  fails.  This is the read-out matcher skill extraction locates exemplar
 *  frames with.
 *
 *  1. exact    — literal byte match (the fast path).
 *  2. halo     — the needle's distributional role matches a recognised query
 *                form (`sites`, in the haystack's own positions).
 *  3. gist     — the needle's perceived gist proposes a haystack segment
 *                (gate: identityBar — scale-aware), and the segment's bytes
 *                decide: the parts where it and the needle differ must be
 *                identical (`identicalParts`).
 *
 *  Returns the span found, in the haystack's positions, or null. */
export function locate(
  ctx: MindContext,
  haystack: Uint8Array,
  needle: Uint8Array,
  fromPos: number,
  sites?: ReadonlyArray<Site>,
): Located | null {
  // 1. Exact match.
  const exact = indexOf(haystack, needle, fromPos);
  if (exact >= 0) {
    return { start: exact, end: exact + needle.length, exact: true };
  }

  // 2. Halo-based: the frame bytes' distributional role matches a query form.
  if (sites && sites.length > 0) {
    const frameId = resolve(ctx, needle);
    if (frameId !== null) {
      const frameHalo = ctx.store.halo(frameId);
      if (frameHalo) {
        const bestSite = bestHaloMate(
          ctx,
          frameHalo,
          sites.filter((s) => s.start >= fromPos),
          (s) => ctx.store.halo(s.payload),
        );
        // The site PLAYS the frame's part by its company; the corpus's minimal
        // pairs decide whether it may stand for the frame (`substitutes`).
        if (
          bestSite !== null &&
          substitutes(
            ctx,
            needle,
            haystack.subarray(bestSite.item.start, bestSite.item.end),
            bestSite.score,
          )
        ) {
          return {
            start: bestSite.item.start,
            end: bestSite.item.end,
            exact: false,
          };
        }
      }
    }
  }

  // 3. Gist resonance: the frame's perceived gist against haystack segments.
  const frameGist = gistOf(ctx, needle);
  const segments = segment(ctx, haystack.subarray(fromPos));
  // The gist tier claims the WHOLE needle corresponds to a segment — an
  // identity claim over `needle.length` bytes, so its bar is the scale-aware
  // {@link identityBar} (one river window of tolerated foreign bytes), not
  // the fixed estimator floor.  For quantum-sized frames the two coincide;
  // for long needles the fixed bar accepted segments that differed by whole
  // windows.
  const bestSeg = argmaxCosine(
    frameGist,
    segments,
    (s) => s.v,
    identityBar(ctx.store.D, ctx.space.maxGroup, needle.length),
    true,
  );
  // The gist PROPOSES the segment; its bytes decide.  The segment is the
  // frame written differently only where the two part (`sharedEnds`) and the
  // parts are identical by the one identity reading (`identicalParts`: one
  // window at most, like size, raw geometry at the concept bar) — the vector
  // alone never fixes a border.
  if (bestSeg !== null) {
    const start = fromPos + bestSeg.item.start;
    const end = fromPos + bestSeg.item.end;
    const seg = haystack.subarray(start, end);
    const [p, q] = sharedEnds(seg, needle);
    if (
      identicalParts(
        ctx,
        seg.subarray(p, seg.length - q),
        needle.subarray(p, needle.length - q),
      )
    ) return { start, end, exact: false };
  }

  return null;
}

/** The ALIGNED matcher: maximal literal matching runs between `query` and
 *  `ct` (a learned context's bytes), by seed-and-extend over
 *  `space.maxGroup`-sized n-gram seeds.  Where locate() finds ONE position of
 *  a short frame, this finds EVERY run two whole structures share — the
 *  matcher CAST detects a woven query with.  Returns non-overlapping runs
 *  sorted by query position. */
export function alignRuns(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
): Array<{ qs: number; qe: number; cs: number }> {
  const runs: Array<{ qs: number; qe: number; cs: number }> = [];
  for (const r of sharedStretches(ctx, query, ct)) {
    const clash = runs.some((o) =>
      (r.qs < o.qe && o.qs < r.qe) ||
      (r.cs < o.cs + (o.qe - o.qs) && o.cs < r.cs + r.len)
    );
    if (!clash) runs.push({ qs: r.qs, qe: r.qe, cs: r.cs });
  }
  return runs.sort((a, b) => a.qs - b.qs);
}

/** Every maximal stretch the two streams share, longest first, by
 *  seed-and-extend over windows of `space.maxGroup`. */
function sharedStretches(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
): Array<{ qs: number; qe: number; cs: number; len: number }> {
  if (ctx.meter) {
    ctx.meter.alignments++;
    // The alignment family's honest unit: the seed index is O(|query|) but
    // the run extension is O(|query|·|ct|) in the worst case, and a weave
    // that starts scanning conversation-length contexts shows up HERE long
    // before it shows up in a call count.
    ctx.meter.alignCells += query.length * ct.length;
  }
  // MEASURED AND REFUTED — seeding at the write side's unit floor W−1 instead
  // of W.  `canonicalWindows` interns both lengths precisely so a form
  // straddling a group boundary is reachable from either cut, and the runs
  // found here are exactly such remnants: test/29 C1's query shares only `ce `
  // with `Ice is cold` — three bytes, never seeded at W, so that structure
  // enters the weave carrying nothing but the scaffolding run every exemplar
  // shares.  But this is a byte MATCHER between two streams, not an index, and
  // at W−1 the corpus is dense with spurious 3-byte agreements: the extra runs
  // reshuffle which point claims which span, and test/29 A2 loses its analog.
  // C1 does not pass either way.  The store's unit floor does not transfer to
  // the aligner's seed length.
  const quantum = Math.min(ctx.space.maxGroup, ct.length);
  if (quantum < 1 || query.length < quantum) return [];
  const gram = (b: Uint8Array, at: number): string =>
    latin1(b.subarray(at, at + quantum));
  const seeds = new Map<string, number[]>();
  for (let i = 0; i + quantum <= query.length; i++) {
    const k2 = gram(query, i);
    const bucket = seeds.get(k2);
    if (bucket === undefined) seeds.set(k2, [i]);
    else bucket.push(i);
  }
  const found: Array<{ qs: number; qe: number; cs: number; len: number }> = [];
  for (let j = 0; j + quantum <= ct.length; j++) {
    const bucket = seeds.get(gram(ct, j));
    if (bucket === undefined) continue;
    for (const i of bucket) {
      if (i > 0 && j > 0 && query[i - 1] === ct[j - 1]) continue;
      let len = quantum;
      while (
        i + len < query.length && j + len < ct.length &&
        query[i + len] === ct[j + len]
      ) len++;
      found.push({ qs: i, qe: i + len, cs: j, len });
    }
  }
  return found.sort((a, b) => b.len - a.len);
}

/** The runs two streams share in ONE order: the longest stretch they share, and
 *  the same of what stands before it on both sides and of what stands after.  A
 *  stretch that reaches into one already kept is cut there, not dropped: two
 *  parts often share the byte they meet at. */
export function orderedRuns(
  ctx: MindContext,
  query: Uint8Array,
  ct: Uint8Array,
): Array<{ qs: number; qe: number; cs: number }> {
  const runs: Array<{ qs: number; qe: number; cs: number }> = [];
  const least = Math.min(ctx.space.maxGroup, ct.length);
  const within = (
    all: ReturnType<typeof sharedStretches>,
    [q0, q1]: [number, number],
    [c0, c1]: [number, number],
  ): void => {
    const cut = all.map((r) => {
      const a = Math.max(0, q0 - r.qs, c0 - r.cs);
      const b = Math.min(r.len, q1 - r.qs, c1 - r.cs);
      return { qs: r.qs + a, qe: r.qs + b, cs: r.cs + a, len: b - a };
    }).filter((r) => r.len >= least);
    if (cut.length === 0) return;
    const r = cut.reduce((a, b) =>
      b.len > a.len || (b.len === a.len && b.qs < a.qs) ? b : a
    );
    within(cut, [q0, r.qs], [c0, r.cs]);
    runs.push({ qs: r.qs, qe: r.qe, cs: r.cs });
    within(cut, [r.qe, q1], [r.cs + r.len, c1]);
  };
  within(sharedStretches(ctx, query, ct), [0, query.length], [0, ct.length]);
  return runs;
}

/** A run from {@link alignGraded} — the ALIGNED matcher extended with the
 *  same graded-evidence ladder as {@link locate}.  Literal runs carry
 *  `weight = 1` (exact match is full evidence); halo-matched site runs carry
 *  `weight = cosine` (measured evidence — the halo similarity itself).
 *  `cs` is the structural byte position in the context regardless of run
 *  kind, so the substitution/redirection schemas work unchanged on conceptual
 *  alignment. */
export interface GradedRun {
  /** True for a run the CLIMB proposed rather than the byte matcher found — see
   *  {@link computeWeave}'s phase 2.  Provenance only: a proposed run reaches
   *  CAST already gated (dominant literal agreement, not frame, and over bytes
   *  no literal run claimed), so every consumer reads it exactly like any other
   *  run.  Filtering seat-shaped reads by this flag was tried and is NOT
   *  needed — the gates, not the flag, are what make it safe. */
  proposed?: boolean;
  qs: number;
  qe: number;
  cs: number;
  weight: number;
}

/** The GRADED alignment matcher: extends literal W-gram alignment
 *  ({@link alignRuns}) with halo-matched recognised sites in query regions
 *  that have no literal coverage.  Same ladder as {@link locate}: literal
 *  first, then distributional role (halo-matched sites, gate:
 *  conceptThreshold, enforced by {@link bestHaloMate}).  Returns weighted
 *  runs sorted by query position.
 *
 *  `querySites` are the pre-computed recognition sites for the query
 *  (optional — when absent, only literal alignment fires and graded degrades
 *  to the original behaviour).  Context sites are recognised internally. */
export function alignGraded(
  ctx: MindContext,
  query: Uint8Array,
  contextBytes: Uint8Array,
  querySites?: ReadonlyArray<Site>,
): GradedRun[] {
  const lit = alignRuns(ctx, query, contextBytes);
  const out: GradedRun[] = lit.map((r) => ({ ...r, weight: 1 }));

  if (!querySites || querySites.length === 0) return out;

  // Mark query positions ALREADY covered by literal runs — halo fills gaps.
  // If literal coverage is already complete, skip the halo step entirely
  // (recognise is O(|ctx|·W) — wasted when every byte is accounted for).
  const covered = new Uint8Array(query.length);
  let gaps = false;
  for (const r of lit) {
    for (let i = r.qs; i < r.qe; i++) covered[i] = 1;
  }
  for (let i = 0; i < query.length; i++) {
    if (!covered[i]) {
      gaps = true;
      break;
    }
  }
  if (!gaps) return out;

  // Recognise sites in the exemplar context — structural positions for halo
  // matching.  (Circular import with recognition.ts is safe: recognise() is
  // called lazily, never at module load — the same pattern `segment` uses.)
  const ctxSites = recognise(ctx, contextBytes).sites;
  if (ctxSites.length === 0) return out;

  // Context sites with halos, hoisted: the same set serves every query site.
  const ctxCands = ctxSites.filter((cs) => ctx.store.hasHalo(cs.payload));
  if (ctxCands.length === 0) return out;

  // Candidate halos, also hoisted (lazily, first query site that needs them):
  // bestHaloMate consults every candidate's halo PER QUERY SITE, and sites
  // share the candidate set — without this memo the same few dozen halos were
  // re-fetched thousands of times per response.  Distinct payloads can repeat
  // across sites, hence the map by payload id.
  const ctxHalos = new Map<number, Vec | null>();
  const ctxHaloOf = (cs: Site): Vec | null => {
    let h = ctxHalos.get(cs.payload);
    if (h === undefined) {
      h = ctx.store.halo(cs.payload);
      ctxHalos.set(cs.payload, h);
    }
    return h;
  };

  for (const qs of querySites) {
    // Only sites that overlap UNCOVERED query regions add new evidence.
    let touchesGap = false;
    for (let i = qs.start; i < qs.end; i++) {
      if (!covered[i]) {
        touchesGap = true;
        break;
      }
    }
    if (!touchesGap) continue;

    const qHalo = ctx.store.halo(qs.payload);
    if (!qHalo) continue;

    // bestHaloMate already gates at conceptThreshold — no second check needed.
    const match = bestHaloMate(ctx, qHalo, ctxCands, ctxHaloOf);
    if (match === null) continue;

    out.push({
      qs: qs.start,
      qe: qs.end,
      cs: match.item.start,
      weight: match.score,
    });
  }

  out.sort((a, b) => a.qs - b.qs);
  return out;
}

// ═══════════════════════════════════════════════════════════════════════════
// THE FRAME READING — variable positions, and the licence to voice through one
// ═══════════════════════════════════════════════════════════════════════════
//
// Sema is otherwise a fully GROUND system: every item of the deduction system,
// every matcher and every gate compares ground bytes.  Nothing anywhere
// represents a POSITION whose occupant comes from the context rather than the
// corpus, and so no mechanism can tell
//
//     "the corpus does not explain these bytes"   (PASS — refuse)
//
// apart from
//
//     "these bytes occupy a place the corpus keeps open"   (bind).
//
// Both arrive as unaligned residue. That single missing distinction is why
// recall refuses a swap the corpus never showed, why the cover charges PASS over a
// slot, and why CAST reads a filler as noise rather than as the variable it is.
// The family below supplies it, and it lives HERE — not in any mechanism —
// because it is the ordinary (matcher, projection, gate) triple of
// match-project.md with its three parts in their proper places:
//
//   matcher     alignAround + contractGap + frameSlots — bytes only, no
//               projection, no licence.  SAFE FOR EVERY CONSUMER: knowing a
//               span is variable can only improve an alignment.
//   projection  follow / project — unchanged, already here.
//   gate        the licence to VOICE through a slot (reference.ts: the
//               frame's instances agree on the outcome).  Needed only by a
//               mechanism that voices, so it is deliberately NOT folded into
//               the matcher.
//
// The split matters.  Slot detection is universal; the licence is not, and a
// consumer that took the matcher's answer as permission to voice would be
// making exactly the claim the licence exists to withhold.

/** One place two byte streams DISAGREE, between runs where they agree: the
 *  query span `[qs,qe)` standing where the candidate's `[cs,ce)` stands.
 *
 *  The frame reading asks WHERE THE SLOT IS, and so CONTRACTS the gap
 *  ({@link contractGap}) until the two sides share nothing at all. */
export interface AlignGap {
  qs: number;
  qe: number;
  cs: number;
  ce: number;
}

/** Extend a seed match (query offset qo ↔ candidate offset co) to its maximal
 *  common run, then walk outward in both directions collecting further common
 *  runs of at least W bytes across mismatch gaps.  Each gap's LENGTH is the
 *  pair's own extent (a gap cannot be longer than the bytes it spans) and the
 *  sweep's WORK is proportional to the bytes a run spans (the context's windows
 *  are indexed once, then the query's are walked) — the arity bound
 *  (`chainReach`) used to cap BOTH, and truncated every learned frame whose
 *  slot was longer.  Each sweep owns its own budget, so an exhausted right
 *  sweep never starves the left one.  Returns the matched query spans and the
 *  mismatch pairs between consecutive runs.
 *
 *  This is the SEEDED aligner, distinct from {@link alignRuns}: that one finds
 *  every run two structures share anywhere (a weave), this one reads two
 *  streams as ONE structure that diverges in bounded places (a frame with
 *  slots).
 *
 *  Gaps come back in SWEEP order (right sweep, then left), not query order,
 *  and only the INTERIOR ones are reported — a consumer that needs the query's
 *  unmatched head or tail derives it from `matched`. */
export function alignAround(
  ctx: MindContext,
  q: Uint8Array,
  c: Uint8Array,
  qo: number,
  co: number,
): { matched: Array<[number, number]>; gaps: AlignGap[] } {
  const W = ctx.space.maxGroup;
  // THE GAP LENGTH IS THE PAIR'S OWN EXTENT; THE WORK IS BUDGETED.
  //
  // The sweep walks (queryGap, contextGap) pairs by ASCENDING total, so reaching
  // a gap of size G costs about G²/2 pairs.  Bounding the LENGTH by the write
  // side's arity (`chainReach(W)` = 16) therefore truncated every learned frame
  // whose slot is longer — measured: `bindReference` reported the cap at 18, 24,
  // 30 and 36 bytes and `recall` answered with ANOTHER instance's filler — while
  // removing the bound outright took the corpus-cost guard (test/89) from
  // milliseconds to 68 seconds.
  //
  // Bounding the PAIRS keeps a call's cost constant however long the pair is,
  // and the ascending order means an exhausted budget drops the FAR
  // continuations and never the near ones — the same degradation recognition.ts
  // documents for its canon budget.  Length and work are different questions;
  // this is the one place they were conflated.
  // Maximal run around the seed.
  let qs = qo, ss = co;
  while (qs > 0 && ss > 0 && q[qs - 1] === c[ss - 1]) {
    qs--;
    ss--;
  }
  let qe = qo, se = co;
  while (qe < q.length && se < c.length && q[qe] === c[se]) {
    qe++;
    se++;
  }
  const matched: Array<[number, number]> = [[qs, qe]];
  const gaps: AlignGap[] = [];
  // THE SWEEP IS STRUCTURAL, NOT ENUMERATIVE.
  //
  // The criterion is unchanged: the next common run, MINIMUM TOTAL GAP, ties to
  // the smaller query gap.  What changed is how it is found.  Enumerating
  // (queryGap, contextGap) pairs by ascending total reaches a run at total t in
  // about t²/2 pairs — and that quadratic shape, not the reach, was the cost
  // problem: capping the pairs dropped reach (a legitimate 24-byte slot stopped
  // being found), while leaving them uncapped cost 68 seconds on the corpus
  // guard.  Neither is the answer, because the answer is the algorithm.
  //
  // The context's windows are indexed ONCE, for lengths 1..W — W being the
  // geometry's own unit of composition, so nothing is chosen here.  Each step
  // then walks the query's windows outward from the anchor: for a given query
  // gap the nearest context gap that continues a run is one O(1) lookup, and the
  // walk stops the moment the query gap alone exceeds the best total already
  // found.  So the work is proportional to the bytes the run SPANS.  No budget,
  // no cap, no number: a long slot is reached, and its price is already the
  // ladder's (its bytes are unaccounted, so the search pays PASS per byte).
  const index: Array<Map<string, number[]>> = [];
  for (let len = 1; len <= W; len++) {
    const m = new Map<string, number[]>();
    for (let o = 0; o + len <= c.length; o++) {
      const key = latin1(c.subarray(o, o + len));
      const at = m.get(key);
      if (at === undefined) m.set(key, [o]);
      else at.push(o);
    }
    index.push(m);
  }
  /** Smallest listed offset at or after `from`, or -1. */
  const fromAt = (list: number[], from: number): number => {
    let lo = 0, hi = list.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid] >= from) {
        best = list[mid];
        hi = mid - 1;
      } else lo = mid + 1;
    }
    return best;
  };
  /** Largest listed offset at or before `to`, or -1. */
  const toAt = (list: number[], to: number): number => {
    let lo = 0, hi = list.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid] <= to) {
        best = list[mid];
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return best;
  };
  /** Length of the common run STARTING at (qi, si). */
  const runLenAt = (qi: number, si: number): number => {
    let n = 0;
    while (qi + n < q.length && si + n < c.length && q[qi + n] === c[si + n]) {
      n++;
    }
    return n;
  };
  /** Length of the common run ENDING at (qi, si). */
  const runLenBefore = (qi: number, si: number): number => {
    let n = 0;
    while (n < qi && n < si && q[qi - 1 - n] === c[si - 1 - n]) n++;
    return n;
  };
  /** The next run outward from an anchor, or null when the bytes run out. */
  const nextRun = (
    qi: number,
    si: number,
    forward: boolean,
  ): { gq: number; gs: number; n: number } | null => {
    const qLim = forward ? q.length - qi : qi;
    let best: { gq: number; gs: number; n: number } | null = null;
    for (let gq = 0; gq < qLim; gq++) {
      // No later query gap can beat a total already found.
      if (best !== null && gq > best.gq + best.gs) break;
      const left = qLim - gq;
      // A run of >= W bytes, or — when the query itself ends inside one window —
      // the run that REACHES that end.  Exactly the acceptance the sweep had.
      const lens = left >= W ? [W] : [left];
      for (const len of lens) {
        const key = latin1(
          q.subarray(
            forward ? qi + gq : qi - gq - len,
            forward ? qi + gq + len : qi - gq,
          ),
        );
        const list = index[len - 1].get(key);
        if (list === undefined) continue;
        const o = forward ? fromAt(list, si) : toAt(list, si - len);
        if (o < 0) continue;
        const n = forward
          ? runLenAt(qi + gq, o)
          : runLenBefore(qi - gq, o + len);
        if (n < 1) continue;
        if (
          forward ? n >= W || qi + gq + n === q.length : n >= W || n === qi - gq
        ) {
          const gs = forward ? o - si : si - len - o;
          if (best === null || gq + gs < best.gq + best.gs) {
            best = { gq, gs, n };
          }
          break;
        }
      }
    }
    return best;
  };
  // RIGHT sweep.
  let qi = qe, si = se;
  for (;;) {
    const step = nextRun(qi, si, true);
    if (step === null) break;
    if (step.gq > 0 || step.gs > 0) {
      gaps.push({ qs: qi, qe: qi + step.gq, cs: si, ce: si + step.gs });
    }
    matched.push([qi + step.gq, qi + step.gq + step.n]);
    qi = qi + step.gq + step.n;
    si = si + step.gs + step.n;
  }
  // LEFT sweep (mirror): an independent walk, so an exhausted right side can
  // never starve it (pinned by test/114).
  qi = qs;
  si = ss;
  for (;;) {
    const step = nextRun(qi, si, false);
    if (step === null) break;
    if (step.gq > 0 || step.gs > 0) {
      gaps.push({ qs: qi - step.gq, qe: qi, cs: si - step.gs, ce: si });
    }
    matched.push([qi - step.gq - step.n, qi - step.gq]);
    qi = qi - step.gq - step.n;
    si = si - step.gs - step.n;
  }
  return { matched, gaps };
}

/** Contract a gap to its VARYING CORE: strip the prefix and suffix the two
 *  sides share.  {@link alignAround} cannot match a shared affix shorter than
 *  W, so that affix lands INSIDE the gap — measured, the slot of
 *  `How do I compile main.c?` against `…hello.c?` comes back as
 *  `main.c?`/`hello.c?`, three bytes of which (`.c?`) both sides hold.
 *
 *  Splicing the uncontracted gap carries the query's own punctuation into the
 *  answer; worse, it hides what actually VARIES, which is the only thing a
 *  cohort can agree about.  Returns null when nothing is left on either side —
 *  a pure insertion or deletion, which names no slot. */
export function contractGap(
  q: Uint8Array,
  c: Uint8Array,
  g: AlignGap,
): AlignGap | null {
  const [p, s] = sharedEnds(q, c, g.qs, g.qe, g.cs, g.ce);
  const [qs, qe, cs, ce] = [g.qs + p, g.qe - s, g.cs + p, g.ce - s];
  return qe > qs && ce > cs ? { qs, qe, cs, ce } : null;
}

/** What one place two streams disagree IS, once contracted to its varying
 *  core.  A consumer decides which kinds it can use; the matcher only reports.
 *
 *    substitution  both sides carry bytes — one thing stands where another does
 *    insertion     the query carries bytes the candidate does not
 *    deletion      the candidate carries bytes the query does not */
export type SlotKind = "substitution" | "insertion" | "deletion";

/** One VARIABLE POSITION of a pairing: where the query and a candidate differ,
 *  contracted to the bytes that actually vary. */
export interface FrameSlot {
  /** Query span (empty for a deletion). */
  qs: number;
  qe: number;
  /** Candidate span (empty for an insertion). */
  cs: number;
  ce: number;
  kind: SlotKind;
  /** The candidate's own bytes here — empty for an insertion. */
  filler: Uint8Array;
  /** The query span of the gap as the aligner found it, before contraction —
   *  the POSITION of the slot; a shared affix below one window (chance) moves
   *  the contracted borders, not this. */
  gq: [number, number];
  /** The candidate span of the same gap before contraction. */
  gc: [number, number];
}

/** One trained context read against the query as ONE structure with variable
 *  positions.
 *
 *  EVERYTHING THE ALIGNER SAW, NOTHING JUDGED.  `slots` holds every place the
 *  pairing varies, in query order, whatever its kind or size, and `covered`
 *  says how much of the query the two hold in common.  No gate is applied
 *  here — see {@link frameSlots}. */
export interface FrameInstance {
  /** The trained context this reading is against. */
  id: number;
  /** The context's bytes the reading was taken of. */
  bytes: Uint8Array;
  /** Every variable position, in query order. */
  slots: FrameSlot[];
  /** Query spans the pairing literally matched — the frame itself. */
  matched: Array<[number, number]>;
  /** Query bytes the frame accounts for: the size of what is shared. */
  covered: number;
}

/** THE SLOT MATCHER: read one query ↔ context pairing as one structure with
 *  variable positions.
 *
 *  IT REPORTS; IT DOES NOT JUDGE.  This returns every gap the aligner found,
 *  contracted to its varying core and tagged with its kind, plus the shared
 *  coverage — and rejects nothing.  That is the whole point of the split, and
 *  it was got WRONG first: four VOICING gates (the frame must dominate the
 *  query, each slot must reach one window on both sides, an insertion or
 *  deletion disqualifies the pairing, fillers must be pairwise distinct) were
 *  applied here, and every one of them is a requirement for SUBSTITUTING AND
 *  SPEAKING, not for knowing where a pairing varies.  With them in place the
 *  shared reading was reference-shaped: measured over four real pairings, three
 *  were hidden from every consumer —
 *
 *    `What is the capital of the country where the Eiffel Tower is?`
 *        against `What is the capital of France?`  (covered 23/61)  HIDDEN
 *    `What is the capital of France, really?`      (an insertion)   HIDDEN
 *    `What is the capital of Fran?`                (sub-window)     HIDDEN
 *
 *  — including the case of the one consumer that most obviously needed it.  A
 *  shared layer with one usable consumer is private code at a public address.
 *  Each gate now lives with the mechanism that needs it (see reference.ts).
 *
 *  Seeded at the origin, because a frame is shared structure the query and its
 *  instances both OPEN with: the maximal run around (0,0) is the frame's head
 *  and the sweeps find the rest.
 *
 *  Null only for a degenerate pairing (either side empty). */
export function frameSlots(
  ctx: MindContext,
  query: Uint8Array,
  cand: Uint8Array,
  id: number,
): FrameInstance | null {
  if (query.length === 0 || cand.length === 0) return null;
  const { matched, gaps } = alignAround(ctx, query, cand, 0, 0);
  const spans = [...matched].sort((a, b) => a[0] - b[0]);
  // Where the alignment RAN OUT on each side.  Seeded at the origin there is
  // no leading gap, so both cursors are everything consumed so far: the
  // matched runs (equal length on both sides by construction) plus what each
  // interior gap ate of its own side.  Counting only the runs reads the
  // candidate cursor short by exactly the fillers already seen, and invents a
  // trailing gap on every well-aligned instance.
  const all: AlignGap[] = [...gaps];
  let qEnd = 0, cEnd = 0;
  for (const [s, e] of spans) {
    cEnd += e - s;
    qEnd = Math.max(qEnd, e);
  }
  for (const g of gaps) cEnd += g.ce - g.cs;
  if (qEnd < query.length || cEnd < cand.length) {
    all.push({ qs: qEnd, qe: query.length, cs: cEnd, ce: cand.length });
  }
  const slots: FrameSlot[] = [];
  for (const gap of all.sort((a, b) => a.qs - b.qs)) {
    if (gap.qe <= gap.qs && gap.ce <= gap.cs) continue;
    // Contract to the varying core.  contractGap returns null when one side is
    // wholly shared with the other — a pure insertion or deletion, which is a
    // real variation and is reported AS ONE, not discarded.
    const core = contractGap(query, cand, gap);
    const g = core ?? gap;
    const kind: SlotKind = g.qe > g.qs && g.ce > g.cs
      ? "substitution"
      : g.qe > g.qs
      ? "insertion"
      : "deletion";
    slots.push({
      qs: g.qs,
      qe: g.qe,
      cs: g.cs,
      ce: g.ce,
      kind,
      filler: cand.slice(g.cs, g.ce),
      gq: [gap.qs, gap.qe],
      gc: [gap.cs, gap.ce],
    });
  }
  const covered = spans.reduce((n, [s, e]) => n + e - s, 0);
  return { id, bytes: cand, slots, matched: spans, covered };
}

/** Every proposed form read as an instance of the query (`frameSlots`) — the
 *  inventory `Precomputed.frames` keeps for a response and every reader of a
 *  pairing (reference) judges.
 *
 *  PHRASE SCALE, the one bound applied: a form an order of magnitude longer
 *  than the query is not a candidate for BEING it with a span replaced, and
 *  it is rejected by its indexed length before a byte is rebuilt
 *  (bounded-reads.md).  No lower bound and no judgement: a shorter form (`What
 *  is the capital of France?` against `What is the capital of the country
 *  where the Eiffel Tower is?`) is a pairing another consumer needs. */
export function instancesOf(
  ctx: MindContext,
  query: Uint8Array,
  ids: readonly number[],
): FrameInstance[] {
  const capBytes = phraseCap(query.length, ctx.space.maxGroup);
  const out: FrameInstance[] = [];
  for (const id of ids) {
    const len = ctx.store.contentLen(id, capBytes + 1);
    if (len === 0 || len > capBytes) continue;
    const cand = ctx.store.bytesPrefix(id, capBytes + 1);
    if (cand.length === 0 || cand.length > capBytes) continue;
    const inst = frameSlots(ctx, query, cand, id);
    if (inst !== null) out.push(inst);
  }
  return out;
}

/** THE DISPLACED-FILLER GATE: does `projection` speak the ANCHOR's occupant of
 *  a position the query fills differently?
 *
 *  A mechanism grounding through an anchor voices that anchor's continuation.
 *  When the query is the same structure as the anchor with one position filled
 *  differently — a different filename, a different word — the anchor's
 *  continuation is ABOUT THE ANCHOR'S occupant, and voicing it answers a
 *  question the asker did not ask.  It is worse than silence, because it is
 *  fluent and specific and wrong:
 *
 *      trained  `How do I compile hello.c?` -> `Run gcc hello.c`
 *      asked    `How do I compile main.c?`
 *      voiced   `Run gcc hello.c`            <- the corpus's file, not the asker's
 *
 *  The same shape on the trained 15.7M-node store: `How do you say 'flurbish'
 *  in French?` answers "the way to say hello is \"Bonjour\"".
 *
 *  THIS IS NOT THE RESTATED-FRAGMENT GUARD.  That one asks whether the
 *  projection is a piece of the QUERY; this asks whether it is a piece of the
 *  ANCHOR that the query displaced.  Neither implies the other, and the
 *  observed failures pass the restatement guard cleanly.
 *
 *  Four conditions, all byte-exact and all necessary:
 *
 *  1. the query and the anchor must be ONE STRUCTURE — what they share has to
 *     dominate the query, or the query is not a variant of the anchor at all
 *     and the anchor's occupant of anything is beside the point;
 *  2. both sides of the position must reach one river window — below it byte
 *     overlap is chance, not evidence (the floor identityBar draws);
 *  3. the projection must voice the anchor's filler and NOT the query's
 *     referent.  Voicing both is a projection that carried the asker's own
 *     occupant through, which is exactly what a licensed reference does and
 *     must stay allowed;
 *  4. and the projection must share NO perceivable content with the query
 *     outside that position — no run of one river window.
 *
 *  GATE 4 IS WHAT SEPARATES A DIFFERENT THING FROM A DIFFERENT WORD, and
 *  without it this refuses correct answers.  A displaced slot alone cannot
 *  tell them apart: `symbol` <- `formula` and `main` <- `hello` are the same
 *  shape to the matcher — one substitution slot, frame dominating.  Measured
 *  on the trained store, gates 1-3 alone silenced
 *
 *      Q `What is the chemical symbol for water?`
 *      A `The chemical formula for water is H2O.`
 *
 *  which is right, and merely phrased in the corpus's own words.  The answer
 *  shares `the chemical ` and ` for water` with the question, so it is plainly
 *  about what was asked.  `Run gcc hello.c` against `How do I compile main.c?`
 *  shares nothing but `.c` — two bytes, below the window where overlap stops
 *  being chance — so it is not about what was asked at all.  No new constant:
 *  W is the same floor identityBar, attestedQ and the site test already draw. */
export function voicesDisplacedFiller(
  ctx: MindContext,
  query: Uint8Array,
  anchor: Uint8Array,
  projection: Uint8Array,
): boolean {
  const W = ctx.space.maxGroup;
  const inst = frameSlots(ctx, query, anchor, 0);
  if (inst === null) return false;
  if (!dominates(inst.covered, query.length)) return false;
  for (const slot of inst.slots) {
    if (slot.kind !== "substitution") continue;
    if (slot.qe - slot.qs < W || slot.filler.length < W) continue;
    if (indexOf(projection, slot.filler, 0) < 0) continue;
    const referent = query.subarray(slot.qs, slot.qe);
    if (indexOf(projection, referent, 0) >= 0) continue;
    // Gate 4: does the projection still speak about the query's FRAME?  A run
    // of one window anywhere outside the displaced position is enough — the
    // answer is then about the thing that was asked, in the corpus's own
    // wording.  Sharing nothing means it is about something else.
    const shared = alignRuns(ctx, query, projection).some((r) =>
      r.qe - r.qs >= W && (r.qe <= slot.qs || r.qs >= slot.qe)
    );
    if (shared) continue;
    return true;
  }
  return false;
}

/** Whether every member is byte-distinct from the others. */
export function distinct(items: readonly Uint8Array[]): boolean {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (bytesEqual(items[i], items[j])) return false;
    }
  }
  return true;
}

/** Substitute every `needle -> repl` pair SIMULTANEOUSLY: one left-to-right
 *  pass, longest needle first at each position, and a replacement is never
 *  re-examined.
 *
 *  SIMULTANEOUS IS NOT A DETAIL.  Applying the pairs in sequence lets one
 *  substitution's OUTPUT be another's input: with slots `gcc -> zig` and
 *  `hello.c -> zig.c` a sequential pass rewrites bytes it had just written,
 *  and the result depends on the order the slots happened to be found in.
 *  Longest-first at each position makes the pass independent of pair order,
 *  which is what makes every instance's proposal (reference.ts) a function of
 *  its slots alone, whatever order they were found in. */
export function substituteAll(
  hay: Uint8Array,
  pairs: ReadonlyArray<{ needle: Uint8Array; repl: Uint8Array }>,
): Uint8Array {
  const usable = pairs.filter((p) => p.needle.length > 0);
  if (usable.length === 0) return hay;
  // Longest needle first, so a needle that is a prefix of another can never
  // pre-empt it.  Ties cannot arise: a consumer that VOICES checks the
  // fillers pairwise with `distinct` and refuses such an instance itself —
  // `frameSlots` reports and does not judge (see its own doc), so the refusal
  // lives with the mechanism that needs it, not here.
  const order = [...usable].sort((a, b) => b.needle.length - a.needle.length);
  const out: number[] = [];
  let i = 0;
  let hit = false;
  outer:
  while (i < hay.length) {
    for (const p of order) {
      if (i + p.needle.length > hay.length) continue;
      let k = 0;
      while (k < p.needle.length && hay[i + k] === p.needle[k]) k++;
      if (k < p.needle.length) continue;
      for (const b of p.repl) out.push(b);
      i += p.needle.length;
      hit = true;
      continue outer;
    }
    out.push(hay[i]);
    i++;
  }
  return hit ? Uint8Array.from(out) : hay;
}

/** The IN-LIST halo matcher: the best halo-mate for `halo` among EXPLICIT
 *  candidates, above the concept threshold — the list counterpart of
 *  {@link haloSiblings}, which asks the halo INDEX for candidates instead.
 *  Behind locate()'s halo step and articulation's voice matching; a third
 *  "best halo among these" decision must come here, not inline. */
export function bestHaloMate<T>(
  ctx: MindContext,
  halo: Vec,
  items: Iterable<T>,
  haloOf: (item: T) => Vec | null | undefined,
): { item: T; score: number } | null {
  return argmaxCosine(halo, items, haloOf, conceptThreshold(ctx.store.D));
}

/** The HALO-SIBLING matcher: the nodes that keep the same distributional
 *  company as `id`, nearest first — `resonateHalo` proposes, and each
 *  sibling's score is its exact company cosine, kept at `bar` (default: the
 *  concept threshold) or above; the node itself is excluded.
 *  `halo`, when the caller has already read the node's halo row, is reused
 *  instead of refetched (one read per relation).  Returns [] for a node with
 *  no halo.  The one sibling enumeration behind the concept hop, the
 *  reasoning stage's synonym expansion, and the analogy matcher below. */
const haloSiblingMemo = new LifeMemo<Map<number, Hit[]>>(() => new Map());
export async function haloSiblings(
  ctx: MindContext,
  id: number,
  halo?: Vec | null,
  bar: number = conceptThreshold(ctx.store.D),
): Promise<Hit[]> {
  // Per-response memo for the DEFAULT-ARGUMENT reading (the one the concept
  // hop, the junction's synonym tier, and reasoning's synonym expansion all
  // use): the same node's siblings are asked for repeatedly within one
  // response (bridge pairs share sides), each a full halo-ANN query, and the
  // store is read-only while a response is in flight.  Keyed by the response
  // lifecycle object (ctx.climbMemo — fresh per respond, nulled after).
  // Calls with an explicit halo or bar (analogyStrength's gated reading)
  // bypass the memo — their filter differs.
  const memoable = halo === undefined &&
    bar === conceptThreshold(ctx.store.D) && ctx.climbMemo !== null;
  let memo: Map<number, Hit[]> | undefined;
  if (memoable) {
    memo = haloSiblingMemo.of(ctx.climbMemo!);
    const hit = memo.get(id);
    if (hit !== undefined) return hit;
  }
  // The index proposes; the stored halos decide (exact-vs-approximate.md):
  // its score is an estimate, refreshed only on the geometric schedule.
  const h = halo ?? ctx.store.halo(id);
  const out: Hit[] = [];
  if (h) {
    for (const sib of await ctx.store.resonateHalo(h, ctx.cfg.haloQueryK)) {
      const sh = sib.id === id ? null : ctx.store.halo(sib.id);
      const score = sh === null ? -1 : cosine(h, sh);
      if (score >= bar) out.push({ id: sib.id, score });
    }
    out.sort((x, y) => y.score - x.score);
  }
  if (memo !== undefined) memo.set(id, out);
  return out;
}

/** A TEST SURFACE: exported for the tests that pin the synonym strength ladder
 *  (they are its only consumers); nothing in `src/` calls it.
 *
 *  Distributional synonym evidence between arbitrary byte spans. Whole words
 *  need not be independently interned: their stored W-window occurrences are
 *  lifted to episode halos, bundled, and compared. The caller chooses the
 *  derived gate appropriate to its claim (concept identity or analogy). */
export function spanSynonymStrength(
  ctx: MindContext,
  a: Uint8Array,
  b: Uint8Array,
): number {
  const ah = spanHalo(ctx, a);
  const bh = spanHalo(ctx, b);
  if (ah === null || bh === null) return 0;
  return cosine(ah, bh);
}

/** The DISTRIBUTIONAL matcher between two nodes: mutual-nearest-neighbour
 *  strength, not a pick.  Returns the direct halo cosine, or failing that the
 *  highest mutual-halo-sibling min-score (second-order analogy), or failing
 *  that the SHARED-FRAME strength (below) — the gate CAST's comparison
 *  schema validates genuine analogs with (bar: conceptThreshold).
 *
 *  The result names its TIER alongside the score: `halo: true` means the
 *  score cleared a conceptThreshold-gated HALO tier (direct company cosine
 *  or mutual-sibling) — genuine distributional evidence; `halo: false`
 *  means only the structural shared-frame fallback matched, a coverage
 *  fraction with no bar of its own.  CAST's comparison gate treats the two
 *  differently (see cast.ts): halo evidence stands alone, frame evidence
 *  needs the query to have named the analog or the climb root to be
 *  trusted. */
export interface AnalogyEvidence {
  score: number;
  halo: boolean;
}

export async function analogyStrength(
  ctx: MindContext,
  a: number,
  b: number,
): Promise<AnalogyEvidence> {
  const ha = ctx.store.halo(a);
  const hb = ctx.store.halo(b);
  if (ha && hb) {
    // COMPANY STANDS ALONE AT THE BAR THAT CLAIMS IT.  The halo tier is
    // evidence on its own (CAST exempts it from the ignored-known principle),
    // so its bar is the one every other halo claim is held to — the concept
    // threshold — not significanceBar, whose 3σ is the null of INDEPENDENT
    // vectors.  Halos are not independent: every one carries the corpus's
    // common company.  Measured on two 300-question stores, random node pairs
    // (unrelated by construction): the tier cleared significanceBar on 2–5%
    // of them (direct 1–1.3%, mutual-sibling — a best over two sibling lists
    // — 1–4%), 20–40× the 0.13% the bar claims; the concept threshold on
    // 0–0.2%.  Below it the company is a proposal, and the shared-frame tier
    // reads the pair under the comparison's own gates.
    const bar = conceptThreshold(ctx.store.D);
    const direct = cosine(ha, hb);
    if (direct >= bar) return { score: direct, halo: true };
    // A MUTUAL SIBLING is a third node whose halo meets BOTH at the bar.  `a`'s
    // siblings are proposed once by the index (memoised per response — the
    // dominant is one side of every pair a comparison weighs), and each is
    // decided against `b` by its stored halo: one index read per comparison,
    // not one per candidate (a dialogue hub offered 976 candidates, each
    // paying its own query: 24 s of one response).
    let best = 0;
    for (const x of await haloSiblings(ctx, a)) {
      if (x.id === b) continue;
      const hx = ctx.store.halo(x.id);
      const y = hx ? cosine(hb, hx) : -1;
      if (y >= bar) best = Math.max(best, Math.min(x.score, y));
    }
    if (best > 0) return { score: best, halo: true };
  }
  return { score: sharedFrameStrength(ctx, a, b), halo: false };
}

/** The STRUCTURAL analogy tier: two nodes are analogs when their byte
 *  streams share a LEARNT frame — a content-addressed flat form of at least
 *  one full river window (W bytes, the perception quantum) that occurs in
 *  BOTH.  This is what "playing the same role" means structurally: "Ice is
 *  cold" and "Steel is hard" share the learnt " is " frame even though they
 *  keep disjoint distributional company.  Halos measure company by IDENTITY
 *  (company signatures — see sema.ts), so unrelated-company analogs must be
 *  validated by the frame itself, not by content leaking through halo
 *  vectors.  Strength is the shared learnt coverage of the SHORTER side —
 *  a fraction, comparable to the cosine tiers above.  Derived: the window
 *  is maxGroup, the same quantum differsByOneWindow and canonicalChunkId
 *  measure by; no tuned constants. */
export function sharedFrameStrength(
  ctx: MindContext,
  a: number,
  b: number,
): number {
  return sharedFrameStrengthOf(ctx, read(ctx, a), read(ctx, b));
}

/** The same measure over BYTES, for callers holding a role-establishing
 *  CONTEXT rather than the node whose role it establishes — CAST's comparison
 *  reads the tier this way when two candidate analogs are fillers (bare entity
 *  names) rather than frame-bearing structures themselves.  A role is a
 *  property of the context that establishes a filler, never of the filler's
 *  own bytes: measured on test/29's corpus, "Michelangelo" against "Homer"
 *  reads 0.000 while their establishing contexts ("The David was sculpted
 *  by…" against "The Iliad was written by…") read 0.452, and a context in a
 *  genuinely different frame ("Water boils at…") still reads 0.000 — the tier
 *  discriminates, it was simply being asked about the wrong bytes. */
export function sharedFrameStrengthOf(
  ctx: MindContext,
  A: Uint8Array,
  B: Uint8Array,
): number {
  const W = ctx.space.maxGroup;
  if (A.length < W || B.length < W) return 0;
  // Mark every byte of the shorter side covered by a learnt W-window that
  // also occurs in the longer side.
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  const covered = new Uint8Array(s.length);
  for (let off = 0; off + W <= s.length; off++) {
    const win = s.subarray(off, off + W);
    // Learnt: the window resolves as a content-addressed flat form.
    if (windowAt(ctx, s, off) === null) continue;
    if (indexOf(l, win, 0) < 0) continue;
    covered.fill(1, off, off + W);
  }
  let n = 0;
  for (let i = 0; i < s.length; i++) n += covered[i];
  return n >= W ? n / s.length : 0;
}

// ═══════════════════════════════════════════════════════════════════════════
// PROJECTIONS — what a matched node is projected ALONG (the direction)
// ═══════════════════════════════════════════════════════════════════════════

/** FORWARD through a synonym: the continuation an edge-less node borrows from
 *  a concept (halo) sibling — resonate the node's halo, take the first
 *  sibling above the concept threshold that itself has a direct edge. */
export async function conceptHop(
  ctx: MindContext,
  id: number,
): Promise<number | null> {
  // The siblings' company proposes; the corpus's minimal pairs decide
  // (`substitutionGrade`): a refuted sibling is no synonym, and one the corpus
  // SHOWS standing for the form outranks one standing on company alone.
  let own: Uint8Array | null = null;
  let best: { hop: number; grade: number } | null = null;
  for (const sib of await haloSiblings(ctx, id)) {
    const hop = guidedFirst(ctx, sib.id);
    if (hop === undefined) continue;
    own ??= read(ctx, id);
    const grade = substitutionGrade(ctx, read(ctx, sib.id), own, sib.score);
    if (grade > (best?.grade ?? 0)) best = { hop, grade };
    if (grade === 2) break;
  }
  return best?.hop ?? null;
}

/** FORWARD projection: follow continuation edges from a node to its fixpoint.
 *  The first hop may cross a concept (halo) link — a synonym.  The rest
 *  follow direct edges.  Convergence is intrinsic: the seen set guards
 *  against cycles.  `guide` disambiguates the first hop's continuations by
 *  the corpus's support; every later hop is a chain's (`chainNext`), and so
 *  is the first when `id` is itself something reached (`chain`), not held by
 *  the question. */
export async function follow(
  ctx: MindContext,
  id: number,
  guide?: Vec | null,
  chain = false,
): Promise<Uint8Array | null> {
  const seen = new Set<number>([id]);

  // First hop: a direct edge, else a concept sibling's edge (the synonym).
  let next = chain ? chainNext(ctx, id) : chooseNext(ctx, id, guide);
  if (next === undefined) {
    if (chain && ctx.store.hasNext(id)) return null;
    const hop = await conceptHop(ctx, id);
    if (hop === null) return null;
    next = hop;
  }

  // Direct successors to the fixpoint.  Only the FIXPOINT's bytes are
  // returned, so the walk tracks node ids and reads bytes exactly once at
  // the end — a K-hop chain used to pay K full reconstructions and discard
  // K−1 of them.
  while (!seen.has(next)) {
    seen.add(next);
    const fwd = chainNext(ctx, next);
    if (fwd === undefined || seen.has(fwd)) break;
    next = fwd;
  }
  return read(ctx, next);
}

/** REVERSE projection: the context a learnt continuation follows, voiced as
 *  bytes.  A common continuation ("Yes.") follows MANY contexts; with a
 *  `guide` the context whose gist resonates with the query wins (seat
 *  symmetry) — without one, the most-corroborated context wins (poured halo
 *  MASS, the direct measure of how many episodes established it), falling
 *  back to first-learnt on equal mass.  Among many predecessors RECIPROCAL
 *  ones (mutual edges) are preferred when any exist (RC5).  Callers that
 *  HAVE a query gist must pass it, or they silently change disambiguation
 *  regime.
 *
 *  `rev`, when the caller has already materialised prevOf (one read per
 *  relation — a hub's reverse fan-in is corpus-sized), is reused instead of
 *  refetched.  Returns null when there is no predecessor or the picked
 *  context reads empty (a zero-length context is no grounding: an empty
 *  Uint8Array is truthy, and returning it would flow a hollow "answer"
 *  onward). */
export function reverseContext(
  ctx: MindContext,
  id: number,
  guide?: Vec | null,
  rev?: readonly number[],
): Uint8Array | null {
  // CAPPED default read: only the first √N predecessors are ever candidates
  // (hubCap below / in chooseAmong), so only they are read.  hubBound ≥ 2
  // keeps the single-predecessor shortcut exact.
  const candidates = rev ?? ctx.store.prevFirst(id, hubBound(ctx));
  if (candidates.length === 0) return null;
  // RECIPROCAL PREFERENCE: among many predecessors, one that `id` also
  // continues TO (cand → id AND id → cand both learnt) is a mutually
  // established pairing — the strongest structural evidence a predecessor
  // can carry (bidirectional training deposits both directions of a genuine
  // pair).  A bare predecessor is one episode's adjacency; guide-resonance
  // over bare predecessors favours whichever stored document merely
  // CONTAINS the query's bytes (the linear fold's cosine is byte overlap —
  // the observed "merci → unrelated French document" failure).  One capped
  // forward read decides; when no reciprocal exists, behaviour is unchanged
  // — bare predecessors ARE the honest answer for a shared deposited
  // continuation (two questions → one answer; audited by 31-audit C1), and
  // this arm serves every mechanism's reverse projection, so abstaining
  // here starves far more than the one containment failure it would fix.
  let pool: readonly number[] = candidates;
  if (candidates.length > 1) {
    const fwd = new Set(ctx.store.nextFirst(id, hubBound(ctx)));
    if (fwd.size > 0) {
      const mutual = candidates.filter((c) => fwd.has(c));
      if (mutual.length > 0) pool = mutual;
    }
  }
  const pick = pool.length === 1
    ? pool[0]
    : guide
    ? chooseAmong(ctx, pool, guide).id
    : pickByMass(ctx, pool);
  const g = read(ctx, pick);
  return g.length > 0 ? g : null;
}

/** The most-corroborated candidate by poured halo mass (first-seen wins a
 *  tie).  Capped at √N candidates by insertion order — the same hub bound
 *  every fan-out walk uses. */
function pickByMass(ctx: MindContext, ids: readonly number[]): number {
  const capped = hubCap(ctx, ids);
  let best = capped[0];
  let bestMass = ctx.store.haloMass(best);
  for (let i = 1; i < capped.length; i++) {
    const mass = ctx.store.haloMass(capped[i]);
    if (mass > bestMass) {
      best = capped[i];
      bestMass = mass;
    }
  }
  return best;
}

/** THE projection: ground a matched node to answer bytes — FORWARD to its
 *  continuation fixpoint (which may cross a concept hop), else REVERSE to
 *  the context it follows.  This is the direction ladder every mechanism's
 *  final grounding step reduces to. */
export async function project(
  ctx: MindContext,
  id: number,
  guide?: Vec | null,
): Promise<Uint8Array | null> {
  const fc = await follow(ctx, id, guide);
  if (fc) return fc;
  return reverseContext(ctx, id, guide);
}

// ── The span-shape family ───────────────────────────────────────────────────
//
// "Is this answer drawn from this context?" has TWO formally distinct readings,
// and the pair plus the anchor classifier built on them are SHARED machinery —
// extraction proposes span-shaped exemplars with them, the shared
// `Precomputed.spanShapedOf` container computes them, and fusion (reasoning.ts)
// gates on the strict one. They lived inside mechanisms/extraction.ts, so
// `pipeline-mechanism.ts` and `reasoning.ts` both had to import back OUT of a
// specific mechanism — an inversion the mechanism market forbids: the shared
// contract may not depend on any one mechanism (mechanism-market.md), and a
// shared matcher belongs to this family (match-project.md), never to a
// mechanism's private helpers. Deleting extraction must not break the shared
// container, so they live here.
//
//   • isSpanShaped  — the OPEN reading (sparse in-order embedding).
//   • containsSpan  — the STRICT reading (contiguous run or resolved node).
//   • skillExemplar — classify one anchor into (context, answer) using them.
//
// The two readings are NOT interchangeable; match-project.md pins the
// distinction and each function's own doc states what breaks if it is
// substituted.

/** Check whether an anchor is a span-shaped skill exemplar: it represents a
 *  fact whose context and answer together form a span-in-context pattern.
 *  If the anchor has a nextOf continuation, that is the answer and the anchor
 *  itself is the context.  Otherwise the anchor's prevOf parents provide
 *  candidate contexts, and the longest one whose span is span-shaped wins. */
export async function skillExemplar(
  ctx: MindContext,
  anchor: number,
  guide?: Vec | null,
): Promise<{ contextBytes: Uint8Array; answerBytes: Uint8Array } | null> {
  if (ctx.store.hasNext(anchor)) {
    const contextBytes = read(ctx, anchor);
    const answerBytes = await follow(ctx, anchor, guide);
    if (
      answerBytes !== null && isSpanShaped(ctx, contextBytes, answerBytes)
    ) {
      return { contextBytes, answerBytes };
    }
    return null;
  }
  const answerBytes = read(ctx, anchor);
  // Candidate contexts, capped at the hub bound (a common answer's reverse
  // fan-in is corpus-sized).
  const capped = ctx.store.prevFirst(anchor, hubBound(ctx));
  const spanShaped: Array<{ id: number; bytes: Uint8Array }> = [];
  for (const p of capped) {
    const ctxB = read(ctx, p);
    if (ctxB.length > 0 && isSpanShaped(ctx, ctxB, answerBytes)) {
      spanShaped.push({ id: p, bytes: ctxB });
    }
  }
  if (spanShaped.length === 0) return null;
  // Among span-shaped contexts, the longest wins (the smallest spanning frame
  // heuristic's dual: more frame to locate in the query); the query gist,
  // when given, breaks LENGTH TIES via chooseAmong — the same reverse-regime
  // disambiguator every context pick uses, whose gist cache spares the
  // re-fold this block once paid per tied candidate.  Same strict first-seen
  // tie-break as the hand loop it replaces.
  const maxLen = Math.max(...spanShaped.map((s) => s.bytes.length));
  const longest = spanShaped.filter((s) => s.bytes.length === maxLen);
  let contextBytes = longest[0].bytes;
  if (guide && longest.length > 1) {
    const pick = chooseAmong(ctx, longest.map((s) => s.id), guide).id;
    contextBytes = longest.find((s) => s.id === pick)!.bytes;
  }
  return { contextBytes, answerBytes };
}

/** Whether the answer is a SPARSE subsequence of the context (bytes in
 *  order, arbitrary gaps) — the OPEN span-shape reading (see the section
 *  note above).  This is what lets extraction validate a MULTI-PIECE
 *  exemplar whose answer is stitched from several context runs — but it is
 *  deliberately permissive, so it must never be used as evidence that one
 *  span was "drawn from" another (see {@link containsSpan} for that).
 *
 *  There is deliberately NO containsSpan pre-check here: strict containment
 *  IMPLIES the subsequence embedding (a contiguous run, or a resolved node —
 *  whose content-addressed identity means its bytes occur contiguously — is
 *  an in-order embedding with zero gaps), so the scan below decides alone,
 *  with the same truth value.  The old pre-check re-perceived the context
 *  (a full river fold) per CANDIDATE in skillExemplar's √N-capped loop —
 *  pure cost, no discrimination. */
export function isSpanShaped(
  _ctx: MindContext,
  context: Uint8Array,
  answer: Uint8Array,
): boolean {
  let ai = 0;
  for (let ci = 0; ci < context.length && ai < answer.length; ci++) {
    if (context[ci] === answer[ai]) ai++;
  }
  return ai === answer.length;
}

/** STRICT containment: the answer's resolved node appears in the context's
 *  folded tree, or the answer occurs as one CONTIGUOUS byte run of the
 *  context.  This is real evidence the answer was drawn from the context.
 *  Fusion gates on this — the sparse-subsequence reading of
 *  {@link isSpanShaped} is trivially satisfied by short answers over long
 *  queries ("cold" is a gap-tolerant subsequence of most sentences holding
 *  c…o…l…d in order), and gating fusion on it silently starved multi-topic
 *  queries of their further points of attention. */
export function containsSpan(
  ctx: MindContext,
  context: Uint8Array,
  answer: Uint8Array,
): boolean {
  const ansId = resolve(ctx, answer);
  if (ansId !== null) {
    let found = false;
    foldTree(ctx, perceive(ctx, context), 0, (_n, _s, _e, node) => {
      if (node === ansId) found = true;
    });
    if (found) return true;
  }
  return indexOf(context, answer, 0) >= 0;
}
