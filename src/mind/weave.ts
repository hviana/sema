// weave.ts — how the structures a question weaves together align on it.

import type { MindContext } from "./types.js";
import type { AttentionRead } from "./types.js";
import { indexOf } from "../bytes.js";
import { cohortFrame, dominates } from "../geometry.js";
import { spanBytes, unexplainedSpans } from "./derivation.js";
import { read } from "./primitives.js";
import { alignGraded, type GradedRun } from "./match.js";
import type { Precomputed } from "./pipeline-mechanism.js";

/** The weave-local structural alignment, computed once and consumed by CAST
 *  (and any future mechanism doing analogical transfer). */
export interface WeaveInfo {
  /** Per-anchor alignment: context bytes, vote weight, and graded runs. */
  points: Array<{
    anchor: number;
    vote: number;
    ctx: Uint8Array;
    runs: GradedRun[];
    /** The query span the CLIMB elected this anchor from — its evidence,
     *  independent of any literal run alignment (see Attention.start/end). */
    start: number;
    end: number;
  }>;
  /** How many distinct aligned structures cover each query byte. */
  depth: Float64Array;
}

export function computeWeave(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  climb: AttentionRead,
): WeaveInfo {
  const quantum = ctx.space.maxGroup;
  const { ranked } = climb;
  const rankedCapped = ranked.length > pre.k ? ranked.slice(0, pre.k) : ranked;
  const depth = new Float64Array(query.length);
  const points: WeaveInfo["points"] = [];
  const byAnchor = new Map<number, WeaveInfo["points"][number]>();

  // WEAVE-SCALE anchors only: CAST transfers structure between things the
  // QUERY weaves together — query-scale structures.  A context an order of
  // magnitude beyond the query is not woven BY the query (the query can at
  // most quote a fragment of it, and fragment-level evidence is exactly what
  // recognition and the cover already handle); CAST's own comparison gate
  // demands `ctx.length ≤ query.length` before it fires, and its
  // substitution seats sit within a quantum of a context's start.  W is the
  // perceptual quantum — the same scale multiplier the bridge's phrase-scale
  // contract uses.  The prefix-capped read makes an oversized anchor cost a
  // bounded read instead of reconstructing (and then canonically
  // recognising) a corpus-sized deposit: profiled on a 17.7M-node store,
  // uncapped weaves spent 5–8s per query recognising conversation-length
  // anchors that could never form a weave point.
  const askerBytes = query.length - spanBytes(ctx.answeredSpans);
  const capBytes = askerBytes * quantum;
  // RUNS ARE NOT TRIMMED AGAINST EACH OTHER.  A point keeps every byte it
  // aligned; exclusivity is a property of STRUCTURES (see "one place, one
  // structure" below), not of individual query bytes.
  //
  // Cutting each point's runs by the ones already accepted would make the
  // order of the votes decide which run a schema reads as the filler, the seat
  // or the name.  Which structures belong to the weave is the climb's call; its
  // local measures decide only what is FRAME inside it (cast.ts).
  //
  // TWO PASSES.  `depth` — how much of the weave agrees on each query byte, and
  // therefore what counts as FRAME — must be the whole weave's, not "whatever
  // has been processed so far": read in one pass it made a candidate's own
  // frame reading depend on its rank, and the proposed-run gate below needs the
  // real thing.
  const cands: Array<{
    cand: (typeof rankedCapped)[number];
    ctxBytes: Uint8Array;
    raw: GradedRun[];
  }> = [];
  const querySegments = unexplainedSpans(query.length, ctx.answeredSpans);
  const weaveLength = spanBytes(querySegments);
  const weaveQuery = new Uint8Array(weaveLength);
  const weaveMap: Array<{
    compactStart: number;
    originalStart: number;
    length: number;
  }> = [];
  let compactStart = 0;
  for (const [start, end] of querySegments) {
    weaveQuery.set(query.subarray(start, end), compactStart);
    weaveMap.push({
      compactStart,
      originalStart: start,
      length: end - start,
    });
    compactStart += end - start;
  }
  const segmentOf = (start: number, end: number) => {
    let lo = 0;
    let hi = weaveMap.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (weaveMap[mid].originalStart <= start) lo = mid + 1;
      else hi = mid;
    }
    const part = lo > 0 ? weaveMap[lo - 1] : undefined;
    return part && end <= part.originalStart + part.length ? part : undefined;
  };
  const weaveSites = pre.rec.sites.flatMap((s) => {
    const part = segmentOf(s.start, s.end);
    return part
      ? [{
        ...s,
        start: part.compactStart + s.start - part.originalStart,
        end: part.compactStart + s.end - part.originalStart,
      }]
      : [];
  });
  for (const cand of rankedCapped) {
    const ctxBytes = read(ctx, cand.anchor, capBytes + 1);
    if (ctxBytes.length === 0 || ctxBytes.length > capBytes) continue;
    // CAST compares structures stated by the asker. Completed assistant turns
    // remain available to recognition and the climb as conversation context,
    // but aligning every candidate across their full prose makes weave work
    // grow with answer length and lets the engine analogise against its own
    // previous output. The compact asker stream is aligned once (so candidate
    // windows are not rebuilt per turn), then every run is split back across
    // the original turn segments so no evidence crosses an omitted boundary.
    const raw = alignGraded(ctx, weaveQuery, ctxBytes, weaveSites).flatMap(
      (r) => {
        let lo = 0;
        let hi = weaveMap.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (weaveMap[mid].compactStart <= r.qs) lo = mid + 1;
          else hi = mid;
        }
        const out: GradedRun[] = [];
        for (let pi = Math.max(0, lo - 1); pi < weaveMap.length; pi++) {
          const part = weaveMap[pi];
          if (part.compactStart >= r.qe) break;
          const partEnd = part.compactStart + part.length;
          const start = Math.max(r.qs, part.compactStart);
          const end = Math.min(r.qe, partEnd);
          if (start >= end) continue;
          out.push({
            ...r,
            qs: part.originalStart + start - part.compactStart,
            qe: part.originalStart + end - part.compactStart,
            cs: r.cs + start - r.qs,
          });
        }
        return out;
      },
    );
    if (raw.length === 0) continue;
    // DEPTH COUNTS STRUCTURES, NOT WEIGHT.  The frame test is
    // `dominates(depth[i], aligned)` — "more than half the weave shares this
    // byte" — and `aligned` is a COUNT of points.  Accumulating graded
    // alignment WEIGHT here compared weight-mass against a cardinality: two
    // different dimensions, meaningful only while truncation happened to keep
    // points.length small and weights near 1.
    //
    // Measured (test/29 C2, only truncation toggled): 9 candidates collapse to
    // 2 points and 29/42 bytes read FRAME; without truncation 9 points survive
    // and only 6/42 do. The elimination was SETTING the frame threshold, so
    // every attempt to change run ownership inverted the frame reading and
    // lost the same 10 tests (442 -> 432, twice, for opposite designs).
    //
    // Counting distinct covering candidates restores the documented meaning
    // exactly and makes the comparison like-for-like, which decouples the
    // frame gate from however many points survive.
    const covered = new Uint8Array(query.length);
    for (const r of raw) {
      for (let i = r.qs; i < r.qe; i++) {
        if (!covered[i]) {
          covered[i] = 1;
          depth[i] += 1;
        }
      }
    }
    cands.push({ cand, ctxBytes, raw });
  }
  for (const { cand, ctxBytes, raw } of cands) {
    const free: GradedRun[] = [];
    for (const r of raw) {
      if (r.qe - r.qs >= Math.min(quantum, ctxBytes.length)) {
        free.push({ ...r });
      }
    }
    if (free.length > 0) {
      const pt = {
        anchor: cand.anchor,
        vote: cand.vote,
        ctx: ctxBytes,
        runs: free,
        start: cand.start,
        end: cand.end,
      };
      byAnchor.set(cand.anchor, pt);
      points.push(pt);
    }
  }

  // A byte is FRAME when more than half the weave shares it, and a SPAN is
  // frame when more than half its bytes are — the same two-level
  // half-dominance reading cast.ts's own frame gate uses, over the same
  // `depth`.  Read against the accepted POINTS (as cast.ts does), so it is
  // only meaningful once phase 1 has run.
  const framed = (from: number, to: number): boolean => {
    let n = 0;
    for (let i = from; i < to; i++) {
      if (cohortFrame(depth[i], points.length)) n++;
    }
    return dominates(n, to - from);
  };
  // PHASE 2 — THE CLIMB'S OWN CONCLUSION IS AN ALIGNMENT THE LITERAL MATCHER
  // CANNOT SEE.  `alignRuns` seeds on W-grams, so two forms differing by a
  // single byte share no run at all: on `How is ice like steel?` against a
  // store holding `Ice is cold`, the query's `ice` and the stored `Ice` agree
  // on only `ce ` — three bytes, never seeded — so that structure entered the
  // weave carrying nothing but the ` is ` scaffolding every exemplar shares,
  // lost it to the first point that claimed it, and vanished.  The climb had
  // ALREADY identified it: its resonance elected `Ice is cold` from the query
  // span `ce l` and `Steel is hard` from `stee`, two disjoint spans each naming
  // its own structure, weighed through the region's contrastive margin and its
  // IDF — gates the aligner has no equivalent of.
  //
  // So the climb PROPOSES the pairing (which structure, which query span) and
  // bytes DECIDE its terms (exact-vs-approximate.md). Three gates, each one
  // measured:
  //
  //   • it may only take query bytes NO literal run claimed.  Run inline with
  //     phase 1 this did the opposite of "exact decides" — a higher-ranked
  //     candidate's proposal trimmed a lower-ranked candidate's byte-for-byte
  //     match out of existence (`he W`, proposed for `a nickname meaning the
  //     divine one`, cut the literal `The ` out of `The Starry Night was
  //     painted by Vincent van Gogh.` and CAST's redirection lost its
  //     dominant — test/29 C4).  Hence a second pass, after every literal run
  //     is placed.
  //   • the literal agreement must DOMINATE the span.  A climb vote is not by
  //     itself an alignment: on `The Persistence of Memory was painted by
  //     Salvador Dali.` the climb elects `The Starry Night…` from the span
  //     ` Dali.`, which shares barely a byte with it — the resonance was
  //     carried by the frame those exemplars share.  Admitting it let CAST
  //     weave points out of pure scaffolding and out-account the correct
  //     extraction (test/00, test/24).  Where the proposal is real the
  //     agreement is overwhelming: both C1 spans agree on three of four bytes.
  //   • and the span must not be FRAME.  Literal dominance alone is too weak
  //     at this scale — a 4-byte span agrees three-of-four with half the
  //     corpus by accident (`he W` against `a nickname meaning the divine
  //     one`).  Frame is the weave-local measure of exactly that.
  const claimed = new Uint8Array(query.length);
  for (const p of points) {
    for (const r of p.runs) claimed.fill(1, r.qs, r.qe);
  }
  for (const { cand, ctxBytes } of cands) {
    if (cand.end > cand.start) {
      let qs = cand.start;
      let qe = cand.end;
      while (qs < qe && claimed[qs]) qs++;
      while (qe > qs && claimed[qe - 1]) qe--;
      let clear = true;
      for (let i = qs; i < qe; i++) if (claimed[i]) clear = false;
      if (clear && qe - qs >= Math.min(quantum, ctxBytes.length)) {
        // The gate only asks whether the agreement DOMINATES the span, so
        // search DOWNWARD from the whole span and stop at the first hit: the
        // first length found is both the longest agreement and, by
        // construction, already past the dominance bar.  At most O(W²) bounded
        // substring probes — a span is one segment (≤ 2W) — where a full
        // longest-common-substring scan would be O(|span|² · |ctx|) against a
        // context that may be W× the query.
        const span = query.subarray(qs, qe);
        let bestLen = 0;
        let bestCs = 0;
        for (
          let len = span.length;
          dominates(len, span.length) && bestLen === 0;
          len--
        ) {
          for (let off = 0; off + len <= span.length; off++) {
            const at = indexOf(ctxBytes, span.subarray(off, off + len), 0);
            if (at < 0) continue;
            bestLen = len;
            // Where the span's FIRST byte lands, so `cs` means the same thing
            // it does for a literal run: the context offset the run starts at.
            bestCs = Math.max(0, at - off);
            break;
          }
        }
        if (bestLen > 0 && !framed(qs, qe)) {
          const run = {
            qs,
            qe,
            cs: bestCs,
            weight: bestLen / (qe - qs),
          };
          claimed.fill(1, qs, qe);
          const pt = byAnchor.get(cand.anchor);
          if (!pt) {
            const made = {
              anchor: cand.anchor,
              vote: cand.vote,
              ctx: ctxBytes,
              runs: [run],
              start: cand.start,
              end: cand.end,
            };
            byAnchor.set(cand.anchor, made);
            points.push(made);
          } else {
            pt.runs.push(run);
            pt.runs.sort((x, y) => x.qs - y.qs);
          }
        }
      }
    }
  }
  // ONE PLACE, ONE STRUCTURE.  A stored sentence and the entity it names are
  // not two independent structures when the query's evidence for them is the
  // same bytes — they are one place read at two grains, and admitting both
  // lets a nest of containing sentences outvote the entity the query actually
  // named.  Measured on test/29 C2 ("How is Shakespeare like Leonardo da
  // Vinci?"): the five sentences that merely CONTAIN the two names align the
  // same q6-18 / q23-41 the names do, and comparison ended up seated on a
  // 49-byte sentence instead of the 17-byte entity.
  //
  // A point earns its own place in the weave the same way a second point earns
  // CAST's entry: at least one perception quantum of query bytes no
  // better-voted point already explains.  Points arrive in the climb's vote
  // order, which is the arbiter this file already trusts for what belongs in
  // the weave; unlike run trimming, nothing is CUT here — a point keeps every
  // byte it aligned or it is not a separate structure at all.
  const kept: WeaveInfo["points"] = [];
  const keptCover: Array<Set<number>> = [];
  for (const p of points) {
    const cov = coveredOf(p);
    let redundant = false;
    for (const other of keptCover) {
      let own = 0;
      for (const i of cov) if (!other.has(i)) own++;
      if (own < quantum) {
        redundant = true;
        break;
      }
    }
    if (!redundant) {
      kept.push(p);
      keptCover.push(cov);
    }
  }
  points.length = 0;
  points.push(...kept);
  return { points, depth };
}

/** The query bytes a weave point's runs cover. */
export function coveredOf(p: WeaveInfo["points"][number]): Set<number> {
  const set = new Set<number>();
  for (const r of p.runs) for (let i = r.qs; i < r.qe; i++) set.add(i);
  return set;
}
