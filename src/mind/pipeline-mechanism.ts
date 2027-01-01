// pipeline-mechanism.ts — the uniform grounding-mechanism interface.
//
// Every grounding mechanism (Sema's, the ALU, a caller's) implements this ONE interface.  The pipeline (think()) sees
// a list of PipelineMechanism objects — it never imports a mechanism-specific
// type and never has a special-case branch for any mechanism.
//
// The four constraints of the market (mechanism-market.md):
//   1. DECOUPLING — mechanisms import nothing from each other or from pipeline.
//   2. DECLARED COMPETENCE — floor() returns null when impossible, a number when
//      possible.  Binary, auditable, no learned scores.
//   3. VISIBLE BUDGET — every mechanism carries its own caps internally (√N, k).
//   4. TRAVELING EVIDENCE — run() returns MechanismResult with accounted and
//      moves.  The pipeline computes the weight.

import { computeWeave, type WeaveInfo } from "./weave.js";
import type { AncestorReach, MindContext, Recognition } from "./types.js";
import type { AttentionRead } from "./types.js";
import type { ExtensionHost } from "../extension.js";
import type { Hit } from "../store.js";
import { bytesEqual } from "../bytes.js";
import { phraseCap, significanceBar, twoQuanta } from "../geometry.js";
import { type Content, likeness, placed, WINDOW_MASS } from "../kernel.js";
import { learntAt, windowIds } from "./canonical.js";
import { Held } from "./held.js";
import { type Licence, licence, licenceOfQuestion } from "./licence.js";
import { type Derivation, productOf } from "./followed.js";
import { type Span, spanBytes, unexplainedSpans } from "./derivation.js";
import { type Reading, readWhole } from "./reading.js";
import { askedOfOthers } from "./relation.js";
import { gistOf, read, resolve } from "./primitives.js";
import {
  alignGraded,
  type FrameInstance,
  instancesOf,
  skillExemplar,
} from "./match.js";
import { climbAttentionAll } from "./attention.js";
import { contextsAsked } from "./choice.js";
import { contentAt, sharedReachMemo } from "./traverse.js";
import { instancesAbove, rewordedWholes } from "./instances.js";
import { heldPoints } from "./points.js";
import { spelledWholes } from "./substitution.js";

// ── Precomputed ──────────────────────────────────────────────────────────────
//
// Precomputed is a LAZY container for structural analyses of the query — the
// ONE place a response's shared evidence lives, for inter-mechanism exchange
// and for analyses future mechanisms will want.  Eager fields (rec, content) are
// populated by the pipeline before the mechanism loop; everything expensive is a
// lazily-cached method that computes on first access.  A mechanism that never asks for an analysis pays nothing for it; two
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
   *  climb, the largest consumer.  The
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
    return this._held ??= new Held(
      this.ctx,
      this.query,
      null,
      this.within,
    );
  }

  /** THE VECTOR PROPOSES, THE BYTES DECIDE: the proposals in the order of the
   *  exact inner product their gists estimate.  A form past the phrase scale is
   *  not read (bounded-reads.md) and keeps its estimate of the same quantity. */
  private decided(hits: Hit[]): Hit[] {
    const cap = phraseCap(this.query.length, this.ctx.space.maxGroup);
    return hits.map((h) => {
      const c = contentAt(this.ctx, h.id, cap);
      return c === null ? h : { ...h, score: likeness(this.content, c) };
    }).sort((a, b) =>
      b.score - a.score ||
      learntAt(this.ctx, a.id) - learntAt(this.ctx, b.id)
    );
  }

  private _resonance?: Promise<ReadonlyArray<Hit>>;
  /** The response's ONE top-k content-index read: the k learnt forms nearest
   *  the whole-query gist, ranked by the exact kernel ({@link decided}).  Of
   *  forms learnt whole alone ({@link Store.resonate}).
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
      async () => {
        const { ctx, k } = this;
        const forms = await ctx.store.resonate(gistOf(ctx, this.query), k);
        return this.decided(forms);
      },
    );
  }

  /** Whether a hit shares with the question more than chance: a window of what
   *  they say, or all of the shorter; of a form too long to read, what its gist
   *  estimates past the noise. */
  private isNear({ id, score }: Hit): boolean {
    const { ctx, content } = this;
    const c = contentAt(
      ctx,
      id,
      phraseCap(this.query.length, ctx.space.maxGroup),
    );
    return c === null
      ? score >= significanceBar(ctx.store.D)
      : placed(content, c) >=
        Math.min(WINDOW_MASS, content.own, c.own);
  }

  private _near?: Promise<readonly number[]>;
  /** What is proposed without a climb: the nearest gists, and the forms the
   *  question writes in full. */
  near(): Promise<readonly number[]> {
    return this._near ??= this.resonance().then((hits) => [
      ...hits.map((h) => h.id),
      ...this.rec.sites.map((s) => s.payload),
    ]);
  }

  private _proposed?: Promise<readonly number[]>;
  /** The forms the response proposes as what the question asks: the nearest
   *  gists, the climb's points of attention, and what the things it writes are
   *  asked in ({@link contextsAsked}).  Votes and gists say where to
   *  look, never that the question says it ({@link licence}). */
  proposed(): Promise<readonly number[]> {
    return this._proposed ??= this.resonance().then(async (hits) => {
      const roots = hits.some((h) => this.isNear(h))
        ? (await this.attention()).roots
        : [];
      return [
        ...await this.near(),
        ...roots.map((r) => r.anchor),
        ...this.rec.sites.flatMap((s) => contextsAsked(this.ctx, s.payload)),
      ];
    });
  }

  private _reading?: Promise<Reading>;
  /** What the question asks of the things it names, read whole (reading.ts): what
   *  they were told that it asks, and what of it none of them ever was.  The things
   *  are those recognition reads; only where they leave a window unread are those of
   *  what is proposed looked for. */
  reading(): Promise<Reading> {
    return this._reading ??= this.shared("reading", async () => {
      const { ctx, query } = this, reading = await readWhole(ctx, query);
      const left = unexplainedSpans(query.length, reading.explained);
      return spanBytes(left) < ctx.space.maxGroup ? reading : readWhole(
        ctx,
        query,
        [...await this.proposed(), ...askedOfOthers(ctx, query, left)],
      );
    });
  }

  private readonly products = new Map<string, Promise<Uint8Array | null>>();
  /** What derivations say (followed.ts), for who declares them: bytes of its own. */
  async productOf(
    derivations: readonly Derivation[],
  ): Promise<Uint8Array | null> {
    return (await this.product(derivations))?.slice() ?? null;
  }

  /** Whether `bytes` are what derivations say. */
  async isProductOf(
    derivations: readonly Derivation[],
    bytes: Uint8Array,
  ): Promise<boolean> {
    const product = await this.product(derivations);
    return product !== null && bytesEqual(product, bytes);
  }

  /** What derivations say, told once for all who ask: it is handed to none. */
  private product(
    derivations: readonly Derivation[],
  ): Promise<Uint8Array | null> {
    const key = derivations.map((steps) =>
      steps.map(({ of, fact }) => `${of}:${fact}`).join()
    ).join("|");
    let product = this.products.get(key);
    if (product === undefined) {
      this.products.set(key, product = productOf(this.ctx, derivations));
    }
    return product;
  }

  private _spelled?: readonly number[];
  /** The exchanges the question almost is, by its own opening (substitution.ts,
   *  `spelledWholes`). */
  spelled(): readonly number[] {
    return this._spelled ??= spelledWholes(this.ctx, this.query)
      .filter((id) => id !== this.queryResolved);
  }

  private _reworded?: Promise<readonly number[]>;
  /** The question in the other words the memory has for it (instances.ts,
   *  `rewordedWholes`), read off its instances: its nearest forms, and those
   *  its own fold stands in (`instancesAbove`). */
  reworded(): Promise<readonly number[]> {
    return this._reworded ??= this.resonance().then((hits) =>
      rewordedWholes(this.ctx, this.query, [
        ...new Set([
          ...hits.map((h) => h.id),
          ...instancesAbove(this.ctx, this.query),
        ]),
      ])
    );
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
    const at = [
      ...this.rec.sites,
      ...heldPoints(ctx, twoQuanta(ctx.space.maxGroup)),
    ].find((s) => s.payload === id);
    const site: Span | undefined = at && [at.start, at.end];
    return licence(ctx, query, this, id, proposed, site);
  }

  private _frames?: Promise<ReadonlyArray<FrameInstance>>;
  /** THE FRAME INVENTORY — every ranked candidate that reads as an instance of
   *  the same frame as the query, each with the query spans it leaves VARIABLE
   *  ({@link FrameInstance}).  The one place the engine represents "a position
   *  whose occupant comes from the context rather than the corpus".
   *
   *  AN INVENTORY, NOT AN ELECTION.  It reports every pairing and elects no
   *  frame: a slot is a property of a PAIRING, not of the query, and different
   *  candidates put slots in different places.  Committing to one reading here
   *  would push whichever consumer asked first onto everyone else.  Each
   *  consumer groups and commits for its own question; reference reads, of the
   *  frames with AGREEMENT instances, the one that says most of the question.
   *
   *  NO LICENCE EITHER.  Knowing a span is variable is safe for every consumer
   *  — it can only improve an alignment.  Knowing one may be VOICED through is
   *  a different and much stronger claim, gated by the consumer that voices
   *  (reference.ts), which needs projections this must not perform. */
  frames(): Promise<ReadonlyArray<FrameInstance>> {
    return this._frames ??= this.shared("frames", async () => {
      // THE ONE INVENTORY of forms proposed as instances of the question.  The
      // resonance and the consensus climb PROPOSE; what a form writes of the
      // question says which are read, so many: a gist ranks a form by all it
      // says, and a climb by one rare window it shares with a crowd.  A form
      // that leads nowhere shows a frame at most, and takes no other's place.
      const gist = (await this.resonance()).map((h) => h.id);
      const climb = (await this.attention()).ranked.map((a) => a.anchor);
      const most = 2 * this.k, lead: number[] = [], rest: number[] = [];
      for (const id of this.held.byWritten([...gist, ...climb])) {
        if (lead.length === most) break;
        (this.ctx.store.hasNext(id) ? lead : rest).push(id);
      }
      return instancesOf(
        this.ctx,
        this.query,
        [...lead, ...rest].slice(0, most),
      );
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
      // exact tier reads co-instances of the question from (instances.ts,
      // `relationFrames`): approximate reads propose, witnessing decides.
      // A pick made before the points existed read less evidence than one
      // made after, so the response's pick memo starts over, and the
      // reading of each experience by the fact it picked (choice.ts,
      // guidedNext: a pick is a function of the store, the guide AND the
      // points — traced and untraced responses must agree).
      const asked = this.ctx._edgeAsked;
      if (asked !== null && asked.points === undefined) {
        const forms = (await this.resonance()).map((h) => h.id);
        if (asked.points === undefined) {
          asked.forms = forms;
          asked.points = read.ranked.map((a) => a.anchor);
          this.ctx._edgeChoice.clear();
          this._held = undefined;
          this._asked.clear();
          this._licences.clear();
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
 *  know about the cost ladder. */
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
   *  composition.ts, `scaffoldingOf`).  Reported, not priced: the ladder prices
   *  what a candidate leaves UNACCOUNTED, and this orders candidates that tie on
   *  exactly that; and what a stretch leaves to be asked again is not voiced
   *  with it (`fusionLayer`).  Omit when a mechanism composes its answer
   *  entirely from recognised material, which is the usual case. */
  scaffolding?: ReadonlyArray<readonly [number, number]>;
  /** Override the mechanism's default provenance for this result.
   *  When absent, the pipeline uses `mech.provenance`. */
  provenance?: string;

  /** COMPLETE: the answer is bytes the mechanism BUILT, which no deposit says
   *  (a frame with the asker's own thing set in it).  Nothing may go on from
   *  them: a step taken through them would read the engine's construction as a
   *  trained fact.  It becomes the derivation's `fixed` (derivation.ts).
   *
   *  A stored continuation is never complete, however it was reached: whether
   *  a chain goes past it or another topic joins it is the closure law's to
   *  say, from what the question still asks. */
  complete?: boolean;
  /** THE DERIVATIONS THIS ANSWER ENDS, where facts were followed one from another:
   *  each starts at a thing the question names, and goes on from what the fact
   *  before reached.  What a later step is read off, the question need not write;
   *  the market checks every step instead, and that `bytes` are what the steps say,
   *  whoever declares them (followed.ts: `follows`, `productOf`).  One the answer
   *  does not tell is not declared. */
  steps?: readonly Derivation[];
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
   *  premise where the question asks past them.  Where a candidate
   *  that is no `piece` declares neither this nor `names`, or declares them
   *  empty, the market finds the forms that lead to `bytes`. */
  reads?: readonly number[];
  /** THE LEARNT FORMS THE QUESTION ONLY NAMES, each with the spans of the
   *  question that name it: the answer speaks of them for a reason of its own
   *  (one put in the place of another, one whose place is filled anew), and the
   *  question need not ask them.  The market asks of each, whoever declares it,
   *  that those spans name it (`Held.names`), and judges the answer by what it
   *  explains. */
  names?: ReadonlyArray<{ form: number; by: ReadonlyArray<[number, number]> }>;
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
   *  question carry (instances.ts, `readsOffInstances`), which every
   *  mechanism's picks read.  The pipeline runs such a mechanism again after
   *  the climb when either holds.  Absent: only those relations. */
  readsPoints?(
    ctx: MindContext,
    query: Uint8Array,
    pre: Precomputed,
  ): boolean;
}
