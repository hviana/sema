// pipeline-mechanism.ts — the uniform grounding-mechanism interface.
//
// Every grounding mechanism (CAST, confluence, cover, extraction, recall, ALU,
// user extensions) implements this ONE interface.  The pipeline (think()) sees
// a list of PipelineMechanism objects — it never imports a mechanism-specific
// type and never has a special-case branch for any mechanism.
//
// The four constraints of the free-will architecture (mechanism-market.md):
//   1. DECOUPLING — mechanisms import nothing from each other or from pipeline.
//   2. DECLARED COMPETENCE — floor() returns null when impossible, a number when
//      possible.  Binary, auditable, no learned scores.
//   3. VISIBLE BUDGET — every mechanism carries its own caps internally (√N, k).
//   4. TRAVELING EVIDENCE — run() returns MechanismResult with accounted, moves,
//      and unexplained.  The pipeline computes the weight.

import type { AncestorReach, MindContext, Recognition } from "./types.js";
import type { AttentionRead } from "./types.js";
import type { ExtensionHost } from "../extension.js";
import type { Hit } from "../store.js";
import { indexOf } from "../bytes.js";
import {
  dominates,
  phraseCap,
  significanceBar,
  twoQuanta,
} from "../geometry.js";
import { type Content, likeness } from "../kernel.js";
import { windowIds } from "./canonical.js";
import { Held } from "./held.js";
import { type Licence, licence, licenceOfQuestion } from "./licence.js";
import { type Span, spanBytes, unexplainedSpans } from "./derivation.js";
import { gistOf, read, resolve } from "./primitives.js";
import {
  alignGraded,
  type FrameInstance,
  type GradedRun,
  instancesOf,
  project,
  skillExemplar,
} from "./match.js";
import { climbAttentionAll } from "./attention.js";
import {
  contentAt,
  heldPoints,
  sharedReachMemo,
  spelledWholes,
} from "./traverse.js";

// ── Precomputed ──────────────────────────────────────────────────────────────
//
// Precomputed is a LAZY container for structural analyses of the query — the
// ONE place a response's shared evidence lives, for inter-mechanism exchange
// and for analyses future mechanisms will want.  Eager fields (rec, guide) are populated by the pipeline before the mechanism loop; everything
// expensive is a lazily-cached method that computes on first access.  A
// mechanism that never asks for an analysis pays nothing for it; two
// mechanisms asking for the same analysis pay once.
//
// This design serves THREE purposes:
//   1. SHARING — when two mechanisms need the same analysis, it's computed once
//      (even under trace, where the ctx-level memos are deliberately bypassed).
//   2. EXTENSIBILITY — a new analysis is one method in one file.
//   3. DECLARATIVE COST — a mechanism's floor() checks its cheap gates and the
//      pipeline's `worthRunning` predicate BEFORE first-touching an expensive
//      analysis, so lazy analyses are only ever computed for a mechanism that
//      could still win.

export class Precomputed {
  /** The response's evidence-breadth constant: how many ranked candidates the
   *  resonance probes, the weave alignment, and the climb all consider.
   *  Derived once from config; every consumer reads it here. */
  readonly k: number;

  constructor(
    readonly ctx: MindContext,
    readonly query: Uint8Array,
    /** Recognition result (structural + canonical). */
    readonly rec: Recognition,
    /** The query as the kernel reads it (kernel.ts): what tells the response's
     *  candidates apart. */
    readonly content: Content,
    /** The whole question this one is a stretch of, when it is
     *  (`MindContext.groundStretch`). */
    readonly within?: Held,
  ) {
    this.k = ctx.cfg.recallQueryK * 2;
  }

  // ── Cheap lazy analyses ───────────────────────────────────────────────

  private _windows?: Map<number, number>;
  /** Content-addressed W-window identities for every position in the query
   *  (offset → node id).  O(|query|) probes. */
  get queryWindows(): Map<number, number> {
    return this._windows ??= windowIds(this.ctx, this.query);
  }

  private _resolved?: number | null;
  /** The node id of the query itself, or null when it is not a stored form.
   *  O(|query|) probes. */
  get queryResolved(): number | null {
    if (this._resolved === undefined) {
      this._resolved = resolve(this.ctx, this.query);
    }
    return this._resolved;
  }

  private _anchorWindows = new Map<number, Map<number, number>>();
  /** Content-addressed W-window identities of one anchor's own bytes
   *  (offset → node id), memoised per anchor.  Confluence intersects these;
   *  any future identity-based mechanism reads the same cache. */
  windowsOf(anchor: number): Map<number, number> {
    let w = this._anchorWindows.get(anchor);
    if (w === undefined) {
      w = windowIds(this.ctx, read(this.ctx, anchor));
      this._anchorWindows.set(anchor, w);
    }
    return w;
  }

  /** Shared memo for {@link reachOf} (structural-IDF reads): a window's
   *  ancestor reach is a pure function of the read-only store, so one memo
   *  serves every mechanism that prices commonality — AND the consensus
   *  climb, which is the largest consumer and used to build its own.  The
   *  ONE definition of its lifetime lives in traverse.ts
   *  ({@link sharedReachMemo}): session-scoped between writes and always cold
   *  under a trace. */
  private _reach?: Map<number, AncestorReach>;
  get reachMemo(): Map<number, AncestorReach> {
    return this._reach ??= sharedReachMemo(this.ctx);
  }

  // ── Expensive lazy analyses ───────────────────────────────────────────
  //
  // Async, cached-by-promise: the first caller starts the computation, every
  // later caller (any mechanism, any phase) awaits the same promise.  A
  // mechanism MUST check its cheap floor gates and the pipeline's
  // `worthRunning` predicate before first-touching one of these.

  /** Charge a lazily-shared analysis to its OWN phase rather than to the
   *  mechanism that happened to first-touch it.  Without this the profile
   *  reads as "cast.floor costs 2 s" when what actually cost 2 s is the
   *  consensus climb — which cast merely paid for on everyone's behalf, and
   *  which every later consumer then got free.  Attribution must follow the
   *  work, not the caller. */
  private shared<T>(phase: string, fn: () => Promise<T>): Promise<T> {
    const meter = this.ctx.meter;
    return meter ? meter.time(phase, fn) : fn();
  }

  private _held?: Held;
  /** What the question holds of the experiences proposed to it (held.ts). */
  get held(): Held {
    return this._held ??= new Held(this.ctx, this.query);
  }

  /** THE VECTOR PROPOSES, THE BYTES DECIDE: the proposals in the order of the
   *  exact inner product their gists estimate.  A form past the phrase scale is
   *  not read (bounded-reads.md) and keeps its estimate of the same quantity. */
  private decided(hits: Hit[]): Hit[] {
    const cap = phraseCap(this.query.length, this.ctx.space.maxGroup);
    return hits.map((h) => {
      const c = contentAt(this.ctx, h.id, cap);
      return c === null ? h : { ...h, score: likeness(this.content, c) };
    }).sort((a, b) => b.score - a.score || a.id - b.id);
  }

  private _resonance?: Promise<ReadonlyArray<Hit>>;
  /** The response's ONE top-k content-index read: the k learnt forms nearest
   *  the whole-query gist, ranked by the exact kernel ({@link decided}).
   *  Recall's every gist tier is built on it, and {@link frames} assembles the
   *  frame inventory from it.
   *
   *  An ANN query is the single most expensive read in the engine, and two
   *  mechanisms asking the same question of the same gist is the one
   *  duplication a profile shows as doubled `annVectorReads` with nothing to
   *  account for it.  Cached BY PROMISE, so a second caller awaits the first. */
  resonance(): Promise<ReadonlyArray<Hit>> {
    return this._resonance ??= this.shared(
      "resonance",
      async () =>
        this.decided(
          await this.ctx.store.resonate(gistOf(this.ctx, this.query), this.k),
        ),
    );
  }

  // REMOVED — the WIDE exhaustive-√N resonance list (`wideResonance`). It ran
  // `resonate(guide, √N, exhaustive=true)` whenever the top hit cleared
  // conceptThreshold, so consumers could look "past the top-k". Every consumer
  // only ever needed ≤ 2·recallQueryK proposals (recall's refusal path) or a
  // content-addressed answer (prefix completion's formsOpenedBy), and every
  // proposal is byte-verified downstream (exact-vs-approximate.md), so the
  // exhaustive scan bought recall at O(index)
  // cost for an O(k) need — measured: 244K annVectorReads per refusing query,
  // ~1.5 s, every answer byte-identical to a top-k read. The two consumers now
  // read `resonance()` (the one top-k read) and the write side's window index
  // respectively — see recall.ts and prefix-completion.ts.

  private _proposed?: Promise<readonly number[]>;
  /** The forms the response proposes as what the question asks: the nearest
   *  gists, and the climb's points of attention.  Votes and gists say where to
   *  look, never that the question says it ({@link licence}). */
  proposed(): Promise<readonly number[]> {
    return this._proposed ??= this.resonance().then(async (hits) => {
      const near = hits[0]?.score >= significanceBar(this.ctx.store.D);
      const roots = near ? (await this.attention()).roots : [];
      return [...hits.map((h) => h.id), ...roots.map((r) => r.anchor)];
    });
  }

  private _spelled?: readonly number[];
  /** The exchanges the question almost is, by its own opening (traverse.ts,
   *  `spelledWholes`). */
  spelled(): readonly number[] {
    return this._spelled ??= spelledWholes(this.ctx, this.query)
      .filter((id) => id !== this.queryResolved);
  }

  private _asked = new Map<number, Promise<Licence | null>>();
  /** The licence of a form that is the question itself, which asks nothing of
   *  the climb (licence.ts, `licenceOfQuestion`). */
  licenceOfQuestion(id: number): Promise<Licence | null> {
    let told = this._asked.get(id);
    if (told === undefined) {
      told = licenceOfQuestion(this.ctx, this.query, this, id);
      this._asked.set(id, told);
    }
    return told;
  }

  private _licences = new Map<number, Promise<Licence | null>>();
  /** Whether what the form `id` leads to may answer the question (licence.ts),
   *  read once per form. */
  licence(id: number): Promise<Licence | null> {
    let told = this._licences.get(id);
    if (told === undefined) {
      told = this.licensed(id);
      this._licences.set(id, told);
    }
    return told;
  }

  private async licensed(id: number): Promise<Licence | null> {
    const { ctx, query } = this;
    const itself = await this.licenceOfQuestion(id);
    if (itself !== null) return itself;
    const proposed = await this.proposed();
    const answer = await project(ctx, id, this.content);
    if (answer === null) return null;
    const at = [
      ...this.rec.sites,
      ...heldPoints(ctx, twoQuanta(ctx.space.maxGroup)),
    ].find((s) => s.payload === id);
    const site: Span | undefined = at && [at.start, at.end];
    return licence(ctx, query, this, id, answer, proposed, site);
  }

  private _frames?: Promise<ReadonlyArray<FrameInstance>>;
  /** THE FRAME INVENTORY — every ranked candidate that reads as an instance of
   *  the same frame as the query, each with the query spans it leaves VARIABLE
   *  ({@link FrameInstance}).  The one place the engine represents "a position
   *  whose occupant comes from the context rather than the corpus".
   *
   * AN INVENTORY, NOT AN ELECTION. It reports every pairing and elects no
   * frame,
   * deliberately: a slot is a property of a PAIRING, not of the query, and
   * different candidates put slots in different places. Committing to one
   * reading here would push whichever consumer asked first onto everyone else —
   * the market's decoupling (mechanism-market.md) broken from inside the shared
   * container, and the population error commonality.md names. Each consumer
   * groups and commits for its own question; reference elects the modal slot
   * signature, and a consumer wanting a different reading is not fighting this
   * one.
   *
   *  NO LICENCE EITHER.  Knowing a span is variable is safe for every consumer
   *  — it can only improve an alignment.  Knowing one may be VOICED through is
   *  a different and much stronger claim, gated by the consumer that voices
   *  (reference.ts), which needs projections this must not perform. */
  frames(): Promise<ReadonlyArray<FrameInstance>> {
    return this._frames ??= this.shared("frames", async () => {
      // THE ONE INVENTORY of forms proposed as instances of the question —
      // the same two sources the exact tier reads co-instances from
      // (traverse.ts, `instanceProposals`): the resonance list, ranked by
      // gist, and the consensus climb's points, reached by structure from the
      // question's own windows.  The gist ranking alone misses a form whose
      // gist a crowd of nearer forms outranks; the climb reaches it from the
      // windows they share.  Taken alternately, each source at the evidence
      // breadth `k`, and read by ONE reading (`instancesOf`).
      const gist = (await this.resonance()).map((h) => h.id);
      const climb = (await this.attention()).ranked
        .slice(0, this.k)
        .map((a) => a.anchor);
      const ids: number[] = [];
      const taken = new Set<number>();
      for (let i = 0; i < Math.max(gist.length, climb.length); i++) {
        for (const id of [gist[i], climb[i]]) {
          if (id === undefined || taken.has(id)) continue;
          taken.add(id);
          ids.push(id);
        }
      }
      return instancesOf(this.ctx, this.query, ids);
    });
  }

  private _attention?: Promise<AttentionRead>;
  /** The full consensus climb (roots + ranked anchors) — the query-level
   *  evidence CAST, confluence, extraction, recall's scaffolding tier, and
   *  fusion all share.  Computed on first access; a query no mechanism
   *  climbs for (e.g. one an extension decided outright) never pays for it. */
  attention(): Promise<AttentionRead> {
    return this._attention ??= this.shared(
      "attention",
      () => climbAttentionAll(this.ctx, this.query, this.k),
    ).then(async (read) => {
      // The climb's scored anchors, with the response's resonance inventory —
      // the forms every reader of an instance reads (`frames`) — are what the
      // exact tier reads co-instances of the question from (traverse.ts,
      // `relationFrames`): approximate reads propose, witnessing decides.
      // A pick made before the points existed read less evidence than one
      // made after, so the response's pick memo starts over (traverse.ts,
      // guidedNext: a pick is a function of the store, the guide AND the
      // points — traced and untraced responses must agree).
      const asked = this.ctx._edgeAsked;
      if (asked !== null && asked.points === undefined) {
        const forms = (await this.resonance()).map((h) => h.id);
        if (asked.points === undefined) {
          asked.forms = forms;
          asked.points = read.ranked.map((a) => a.anchor);
          this.ctx._edgeChoice.clear();
        }
      }
      return read;
    });
  }

  private _weave?: Promise<WeaveInfo>;
  /** Result of {@link alignGraded} for the first k ranked anchors —
   *  O(k · |query| · |ctx|).  Consumed by CAST; reusable by any future
   *  mechanism doing analogical transfer. */
  weave(): Promise<WeaveInfo> {
    return this._weave ??= this.attention().then((climb) =>
      this.shared(
        "weave",
        async () => computeWeave(this.ctx, this.query, this, climb),
      )
    );
  }

  /** Span-shaped classification of one ranked anchor, memoised per anchor id
   *  so repeated calls (extraction's own early-exit scan, any future
   *  template-based mechanism) never redo the work.  Deliberately NOT an
   *  eager all-anchors map: `skillExemplar` is the expensive part of
   *  extraction (capped fan-out reads plus an O(|ctx|) scan), and most
   *  queries are answered by the FIRST ranked anchor that qualifies — paying
   *  for every ranked anchor regardless of where the scan stops would turn
   *  an early-exit lookup into full O(k) work on every query. */
  private _spanShaped = new Map<number, Promise<SkillInfo | null>>();
  spanShapedOf(anchor: number): Promise<SkillInfo | null> {
    let p = this._spanShaped.get(anchor);
    if (p === undefined) {
      p = this.shared(
        "spanShaped",
        () => skillExemplar(this.ctx, anchor, this.content),
      );
      this._spanShaped.set(anchor, p);
    }
    return p;
  }
}

// ── WeaveInfo ────────────────────────────────────────────────────────────────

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
  /** Weighted depth at each query byte — sum of alignment weights.
   *  `depth[i]` is the total evidence that byte i is shared among the
   *  aligned structures. */
  depth: Float64Array;
}

function computeWeave(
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
  // This weave used to build points in the climb's vote order and cut each new
  // point's runs against every point already accepted.  It is worth recording
  // what that cost, because the cut was invisible: it did not just resolve
  // ties, it silently DECIDED downstream schemas.  A point's `runs[0]` — the
  // run three CAST branches read as "the filler", "the seat", "the name" — was
  // whichever run happened to survive the cut, so those schemas were reading an
  // elimination order as though it were evidence, and the query's own bytes
  // were truncated on the way ("Shakespeare" surviving as "Shakes").  Each
  // consumer now derives its own reading from the runs (cast.ts: `fillerRun`
  // clips at the seat, redirection scans for the naming run, entry counts own
  // bytes and the climb's dispersion), and with those in place removing the cut
  // costs nothing — measured, the same 442 tests pass either way.
  //
  // What the vote order was RIGHT about is kept: which structures belong in the
  // weave is the climb's call, not a local run measure. Arbitrating byte
  // ownership by local evidence instead (longest covering run, then weight,
  // then rank) was implemented and MEASURED, and it evicted the committed
  // root's own evidence — CAST then refused on its own consistency check ("2
  // aligned structure(s), but none is one of the climb's 1 committed root(s)"),
  // test/29 going 9/2 to 7/4. Weave-local measures decide what is FRAME inside
  // the weave (see the frame gates in cast.ts); membership stays the climb's.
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
    for (let i = from; i < to; i++) if (dominates(depth[i], points.length)) n++;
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
        const bar = Math.floor(span.length / 2) + 1; // dominates(bar, length)
        let bestLen = 0;
        let bestCs = 0;
        for (let len = span.length; len >= bar && bestLen === 0; len--) {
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
            proposed: true,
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

// ── SkillInfo ────────────────────────────────────────────────────────────────

/** Span-shaped classification of one anchor — the structural information
 *  extraction uses to decide whether a learned fact can serve as a template
 *  for reading an analogous span out of the query. */
export interface SkillInfo {
  contextBytes: Uint8Array;
  answerBytes: Uint8Array;
}

// ── MechanismResult ──────────────────────────────────────────────────────────

/** Raw result from a mechanism's `run()`.  The pipeline computes the weight
 *  from `moves` + `PASS * unaccounted(accounted)` — the mechanism does not
 *  know about the cost ladder.
 *
 *  When `weight` is present, the pipeline uses it directly instead of
 *  computing `weigh(accounted, moves)`.  This is for mechanisms whose cost
 *  is derived externally (e.g. cover: the A*LD derivation's g-value). */
export interface MechanismResult {
  bytes: Uint8Array;
  accounted: Array<[number, number]>;
  moves: number;
  /** WHAT THIS ANSWER SPEAKS FOR — the anchors it voices, and therefore the
   *  content the reasoner must not pivot back through.  Declared by the
   *  mechanism about its OWN result, exactly like `accounted`/`used`/
   *  `complete`: post-grounding honours the property and NEVER ASKS WHICH
   *  MECHANISM SET IT, so the market stays uniform.  An EMPTY set is a real
   *  declaration — "this answer voices nothing" (recall) — and withholds
   *  nothing; omit the field and the pipeline re-recognises the answer. */
  used?: ReadonlySet<number>;
  /** Spans of the question nothing recognised that `bytes` carries through
   *  verbatim: the asker's own words, not derived (see
   *  {@link liftedScaffolding}).  Reported, not priced: the ladder prices what
   *  a candidate leaves UNACCOUNTED, and this orders candidates that tie on
   *  exactly that; and what a stretch leaves to be asked again is not voiced
   *  with it (`fusionLayer`).  Omit when a mechanism composes its answer
   *  entirely from recognised material, which is the usual case. */
  scaffolding?: ReadonlyArray<readonly [number, number]>;
  /** Override the mechanism's default provenance for this result.
   *  When absent, the pipeline uses `mech.provenance`. */
  provenance?: string;

  /** This grounding is a COMPLETE trained answer — post-grounding must not
   *  extend it.  Declared by the mechanism about its own result, exactly like
   *  `accounted`/`used`/`unexplained`; the decider honours the property and
   *  never asks which mechanism set it, so the market stays uniform.
   *
   *  Set it only when the answer is a stored form's OWN continuation reached
   *  through an identity claim about the query — i.e. the query IS some
   *  trained context, so its continuation is the whole read-out and a further
   *  multi-hop pivot would chain PAST the fact that produced the answer.
   *  That is the same reasoning `reason`'s echo guard already applies to a
   *  query that resolves exactly (see reasoning.ts); this carries the claim
   *  for the mechanisms that establish the identity by another route.
   *
   *  Observed without it: the correct "What is the process of
   *  photosynthesis?" grounding was pivoted forward four times, out of the
   *  fact that answered it and into an unrelated "Hello! How can I assist you
   *  today?" conversational turn. */
  complete?: boolean;
  /** A PIECE OF THE QUESTION: the answer depends on its one accounted stretch
   *  alone — it would be the same inside any question holding those bytes —
   *  so the decider may compose it with the question's other pieces
   *  (composition.ts).  An answer read off the whole question (by its gist,
   *  its frame, its other instances) answers the question, not a stretch of
   *  it, and stays whole.  Declared, never asked who declared it. */
  piece?: boolean;
  /** WHAT THIS ANSWER WAS READ OFF — the learnt forms whose continuations it
   *  voices as the question's answer.  The market judges them alike for every
   *  candidate (licence.ts): refused where one answers another question, a
   *  premise where the question asks past them.  Omit the field and the market
   *  finds the forms that lead to `bytes`. */
  reads?: readonly number[];
}

// ── PipelineMechanism ────────────────────────────────────────────────────────

/** How every mechanism joins a Mind: handed the mind's port, it returns the
 *  mechanism (src/mechanisms.ts holds the default registration). */
export type MechanismFactory = (host: ExtensionHost) => PipelineMechanism;

export interface PipelineMechanism {
  /** Stable identifier for trace/debug. */
  readonly name: string;

  /** The provenance tag the pipeline attaches to this mechanism's answers:
   *  reported, compared nowhere (pipeline.ts) — a mechanism names its own act. */
  readonly provenance: string;

  /** Admissible lower bound on this mechanism's weight.
   *  Returns `null` when the mechanism structurally cannot fire.
   *
   *  `worthRunning(cheapFloor)` reports whether the CURRENT incumbent
   *  (established by mechanisms that already ran this response, in the
   *  declared order — see `defaultMechanisms`) could still be beaten by a floor no
   *  tighter than `cheapFloor`.  THE INVESTMENT DISCIPLINE: before
   *  first-touching an expensive shared analysis (`pre.attention()`,
   *  `pre.weave()`, …), check `worthRunning(bound)` with this mechanism's
   *  cheapest possible bound — and when it fails, RETURN THE BOUND rather
   *  than null.  The bound is still admissible (it never overstates cost),
   *  the pipeline's own check then prunes `run()` and records the truthful
   *  "cannot beat incumbent" trace note, and no analysis was computed just
   *  to be discarded.  This is uniform: no mechanism asks what produced the
   *  incumbent. */
  floor(
    ctx: MindContext,
    query: Uint8Array,
    pre: Precomputed,
    worthRunning: (floor: number) => boolean,
  ): Promise<number | null>;

  /** Produce candidate answers. */
  run(
    ctx: MindContext,
    query: Uint8Array,
    pre: Precomputed,
  ): Promise<MechanismResult[]>;

  /** Whether a run made BEFORE the consensus climb's points were shown would
   *  read differently now, beyond the relations other instances of the
   *  question carry (traverse.ts, `readsOffInstances`), which every
   *  mechanism's picks read.  The pipeline runs such a mechanism again after
   *  the climb when either holds.  Absent: only those relations. */
  readsPoints?(
    ctx: MindContext,
    query: Uint8Array,
    pre: Precomputed,
  ): boolean;
}
