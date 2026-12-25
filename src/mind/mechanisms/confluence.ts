// confluence.ts — Confluence Join.
//
// THE CLASS THIS SOLVES: conjunctive queries — answers that are stored in NO
// single fact and exist only as the INTERSECTION of independent evidence
// streams.  "Which material is translucent and featherlight?"  No learnt form
// contains the answer; each constraint reaches its own set of exemplars, and
// the entity satisfying both lives exactly where those sets MEET.  Every
// other mechanism produces its answer by following ONE evidence path (a
// chain, a reverse step, a halo hop, one aligned frame); the consensus climb
// SUMS votes, fusion CONCATENATES topics, CAST COMPARES two seats — none of
// them intersects, so this class was previously answered wrong (fusion pairs
// one fact per constraint, from DIFFERENT entities).
//
// THE MEET IS NATIVE, NOT A BYTE SCAN.  The store is content-addressed: any
// content two deposits share IS the same node id, interned once at write
// time (hash-consing) — so "what do these two facts have in common?" is a
// SET INTERSECTION OF IDENTITIES the write side already computed, asked
// through the canonical window read (windowIds/flatId — the same
// write/read contract recognition runs on).  Three identity/structure tests
// make the whole mechanism:
//
//   • constraint streams — the consensus climb's ranked anchors, each bound
//     to the query spans whose DISCRIMINATIVE windows it holds by identity
//     (a resonance-voted anchor holding none of the query's discriminative
//     content is no constraint at all); two streams are independent when
//     the content they bind is disjoint;
//   • the meet — window ids present in BOTH anchors and ABSENT from the
//     query: shared-with-query windows are the constraint being re-named
//     (or its scaffolding), so subtracting the query's own window ids
//     leaves exactly the content the question asks FOR — the open seat;
//   • the filler/scaffolding separator — the same structural IDF the climb
//     derives (edgeAncestors' contextsReached): shared content reaching a
//     corpus minority of contexts is an entity, content reaching a majority
//     is frame scaffolding.  No statistics, no learning — the same global-
//     quantity-from-capped-local-probes reading that makes the climb's IDF
//     work, pointed at a new question.
//
// HONESTY: the meet can only ever name content that structurally exists in
// two independently learnt exemplars — an empty intersection yields null and
// the ordinary pipeline decides.  Confluence cannot fabricate.

import type { MindContext } from "../types.js";
import { read } from "../primitives.js";
import {
  convergenceMeets,
  convergenceOf,
  corpusN,
  entitiesIn,
  heldEntity,
  hubBound,
  otherInstance,
  reachOf,
  thingIn,
} from "../traverse.js";
import { dominates, instanceCap, twoQuanta } from "../../geometry.js";
import { STEP } from "../graph-search.js";
import { insideAnsweredTurn, unionSpans, windowSpans } from "../derivation.js";
import { indexOf } from "../../bytes.js";
import type { PipelineMechanism, Precomputed } from "../pipeline-mechanism.js";
import { rItem, rNode } from "../trace.js";

/** A join answer plus its elementary evidence for think's grounding decider:
 *  `accounted` — the query spans whose votes carried the two constraint
 *  streams; `moves` — the ladder cost of the acts performed (two constraint
 *  matches and one meet, STEP each).  `used` carries the pair's exemplar
 *  anchors so the reasoning stage does not re-speak them. */
export interface JoinResult {
  bytes: Uint8Array;
  used: ReadonlySet<number>;
  accounted: Array<[number, number]>;
  moves: number;
}

/** The main confluence entry point.  Given a query, detect whether it weaves
 *  two or more INDEPENDENT constraints (ranked anchors supported by disjoint
 *  query spans), intersect the constraints' evidence by content-addressed
 *  identity, and return the discriminative content the streams share — the
 *  entity that satisfies all constraints at once.  Null when the query is
 *  not conjunctive or nothing lies in the intersection. */
export async function confluenceJoin(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<JoinResult | null> {
  const W = ctx.space.maxGroup;
  if (query.length < twoQuanta(W) || ctx.store.edgeSourceCount() === 0) {
    return null;
  }
  const { ranked } = await pre.attention();
  if (ranked.length < 2) return null;

  // WHERE INSTANCES SHOW HOW THE CONSTRAINTS MEET, the meet is theirs.  A
  // question about two things whose instances agree on the derivation each
  // thing takes to their answer (traverse.ts, `convergenceOf`: `· mother`
  // from one, `· spouse` from the other) is met where those derivations,
  // replayed from the question's own things, reach one entity — exact
  // lookups, the facts on both sides its evidence.
  const reading = convergenceOf(ctx);
  if (reading !== null) {
    const meets = convergenceMeets(ctx, reading);
    if (meets.length > 0) {
      const m = meets[0];
      const bytes = m.name;
      const t = ctx.trace?.enter("confluence", [rItem(query, "query")]);
      ctx.trace?.step(
        "convergeDerivations",
        [
          rNode(ctx, m.facts[0], "constraint", m.by),
          rNode(ctx, m.facts[1], "constraint", m.by),
        ],
        [rItem(bytes, "meet")],
        `the entity both of the question's things reach by the derivations ${m.by} instances agree on`,
      );
      t?.done(
        [rItem(bytes, "answer")],
        "conjunctive join — learnt convergence",
      );
      const steps = reading.frames[0].steps;
      return {
        bytes,
        used: new Set(m.facts),
        accounted: m.explains,
        moves: STEP * (steps[0].length + steps[1].length + 1),
      };
    }
  }

  const N = corpusN(ctx);
  // Response-scoped shared memos: the anchor-window identities and the
  // structural-IDF reach live on Precomputed, so any other identity-based
  // mechanism in the same response reuses them.
  const reachMemo = pre.reachMemo;
  const windowsOfAnchor = (anchor: number) => pre.windowsOf(anchor);

  // The query's own window identities, offset → id (the canonical
  // content-addressed read, canonical.windowIds): whatever the meet shares
  // with the query is the CONSTRAINT being re-named (or its scaffolding),
  // never the open seat the question asks for — subtracted by identity,
  // below.
  // Completed assistant turns are context the engine already produced, not
  // independent constraints asserted by the asker. Treating their windows as
  // fresh constraints makes a cumulative dialogue's confluence work grow with
  // every prior answer and can join the engine's own prose back into a reply.
  // Recognition and attention still see the full transcript; only this
  // mechanism's constraint population excludes answered spans.
  const queryWin = new Map<number, number>();
  const answered = { at: 0 };
  for (const [off, id] of pre.queryWindows) {
    if (insideAnsweredTurn(ctx.answeredSpans, answered, off, off + W)) continue;
    queryWin.set(off, id);
  }
  const queryIds = new Set(queryWin.values());

  // ── Constraint streams: which query content does each anchor CONTAIN ──
  // An anchor is a constraint of the query spans whose windows it holds BY
  // IDENTITY — and only DISCRIMINATIVE windows bind (scaffolding like
  // " is " is contained everywhere and constrains nothing; the same
  // half-dominance reading of the structural IDF as the meet's gate).
  // This is exact where a vote span is approximate: a resonance-voted
  // anchor that contains none of the query's discriminative windows is no
  // constraint at all.
  interface Stream {
    anchor: number;
    vote: number;
    ids: Set<number>;
    /** What the anchor's evidence holds: the anchor and what it establishes
     *  (`evidenceOf`), each text read once the stream binds. */
    evidence?: number[];
    evidenceIds?: Set<number>;
    /** The question's discriminative windows this anchor holds. */
    binds: Set<number>;
    /** Merged [start, end) query spans whose DISCRIMINATIVE windows this
     *  anchor holds — what the constraint BINDS (disjointness reads this). */
    cover: Array<[number, number]>;
    /** Merged [start, end) query spans this anchor holds AT ALL, scaffolding
     *  included — what the evidence EXPLAINS (the decider's accounted reads
     *  this: a contained " is " does not bind a constraint, but it is
     *  genuinely matched content, the same way the cover search counts a
     *  recognised common form). */
    held: Array<[number, number]>;
  }
  // A constraint must bind a CONSTITUENT, not a shard.  A genuinely shared
  // form weaves a contiguous RUN of shared discriminative windows — its
  // merged cover span is the form's own length, beyond one perception
  // quantum (2W: the same "two quanta of structure" bar the conjunctive
  // precondition `query.length < 2W` and CAST's weave live under).  A long
  // stored document holds thousands of W-windows and will hold a FEW of any
  // query's by accident, but accidental sharing is one window (a merged
  // span of W, at most ~W+overlap bytes: "ow ma", "ys a", "ías " —
  // observed), never a run ("​ translucent", " featherlight" — the genuine
  // constraints).  Shard-bound streams are no constraints, and their meets
  // are connective debris (". Sure,", "ngul" — observed).
  const bindsAConstituent = (cover: Array<[number, number]>): boolean =>
    cover.some(([cs, ce]) => ce - cs >= twoQuanta(W));

  // THE VOTE ENTERS AS ORDER, NEVER AS A BAR.  This is the only one of the
  // climb's four consumers (recall, fuseAttention, cast, here) that uses the
  // evidence's MAGNITUDE without a floor, and it is legitimate by construction:
  // `ranked` answers "which anchor is stronger" — a question about votes, so the
  // comparison stays within one dimension — and the vote is otherwise only
  // REPORTED (Stream.vote travels to the rationale's constraint nodes).  What
  // actually SELECTS a constraint is byte-structural and never the magnitude: a
  // run of at least 2W (`bindsAConstituent`, with its accidental-sharing
  // counter-examples above), disjoint covers (`disjoint`), and scaffolding never
  // binds at all (`dominates(reachOf(…), N)`).  The MEET such a stream may
  // produce is selected the same way: a span shorter than 2W is rejected, and
  // the winner is the one with the smallest `reach` (ties broken by the longer
  // span) — a corpus quantity and bytes, never the vote, which appears only in
  // the trace item.
  // binds at all (`dominates(reachOf(…), N)`).  The only cut in this loop is a
  // BUDGET, and it is measured: stopping the scan at 2W anchors saves 50-70% of
  // confluence's cost on non-conjunctive queries while preserving every genuinely
  // conjunctive case, whose top anchors ARE its constraints.
  // MEASURED (this goal, on THIS file's own conjunctive fixture): the two
  // streams appear at ranks 1 and 4 against a budget of 2W = 8, on a query whose
  // `ranked` is 9 — so the cut IS live (it would have returned null at the 8th
  // anchor) and it does NOT prune the case it exists to protect.  The other
  // conjunctive fixture (the Leonardo one) finds them at ranks 0 and 1.  Scope:
  // these are the repo's conjunctive fixtures, and no more.
  const streams: Stream[] = [];
  const rankedCapped = ranked.length > pre.k ? ranked.slice(0, pre.k) : ranked;
  // CONJUNCTIVITY EARLY-EXIT: a conjunctive query's top-ranked anchors
  // (largest vote weight) must already form at least two independent
  // constraint streams.  When the first W anchors yield fewer than 2, the
  // query has at most one topic — no join to compute.  The full pre.k scan
  // would produce the same null result after reading every anchor's bytes
  // and computing window identities (profiled at 18K–50K leaf lookups per
  // refusing query), so cutting the scan short here saves 50–70% of
  // confluence cost on non-conjunctive queries while preserving every
  // genuinely conjunctive case (whose top anchors ARE its constraints).
  const earlyExit = Math.min(rankedCapped.length, ctx.space.maxGroup * 2);
  let exitAfter = earlyExit;
  for (const cand of rankedCapped) {
    if (streams.some((s) => s.anchor === cand.anchor)) continue;
    // ANOTHER INSTANCE OF THE QUESTION CONSTRAINS NOTHING.  A stored form
    // that is the question's frame around another filler (traverse.ts,
    // `otherInstance`) holds the question's windows because it asks the same
    // of something else: what it binds is the frame, and the entity its
    // evidence meets another stream at is ITS filler, never what this
    // question asks about.  Measured on the 2Wiki fixtures: `What is the
    // place of birth of the composer of film Body Melt?` met `composer` with
    // `What is the place of birth of Bernard Fanning?` at `Bernard Fanning`,
    // and his birthplace was voiced — the one reading every consumer of such
    // a form already refuses by.
    if (
      otherInstance(
        ctx,
        read(ctx, cand.anchor, instanceCap(query.length) + 1),
      ) !== null
    ) {
      ctx.trace?.step(
        "coInstanceStream",
        [rItem(query, "query"), rNode(ctx, cand.anchor, "anchor")],
        [],
        "refused — the anchor is another instance of the question's frame: " +
          "it binds the frame, and constrains nothing the question asks about",
      );
      continue;
    }
    const ids = new Set(windowsOfAnchor(cand.anchor).values());
    if (ids.size === 0) continue;
    const heldAt: number[] = [];
    const bindsAt: number[] = [];
    const binds = new Set<number>();
    for (const [off, wid] of queryWin) {
      if (!ids.has(wid)) continue;
      heldAt.push(off);
      if (dominates(reachOf(ctx, wid, N, reachMemo), N)) continue; // scaffolding never binds
      binds.add(wid);
      bindsAt.push(off);
    }
    const held = unionSpans(windowSpans(heldAt, W));
    const cover = unionSpans(windowSpans(bindsAt, W));
    if (cover.length > 0 && bindsAConstituent(cover)) {
      streams.push({
        anchor: cand.anchor,
        vote: cand.vote,
        ids,
        cover,
        held,
        binds,
      });
    }
    // Early-exit: after 2W anchors, a non-conjunctive query is decided.
    if (--exitAfter <= 0 && streams.length < 2) return null;
  }
  if (streams.length < 2) return null;

  // WHAT A CONSTRAINT SAYS IS WHAT ITS ANCHOR ESTABLISHES.  An anchor binds a
  // part of the question by its own bytes, but the thing it says of the open
  // seat may be in its continuation: `Porcelain is translucent` holds its
  // entity itself, while `Richard Fox mother` establishes `The mother of
  // Richard Fox is Mary Dudley.`, and only there is `Mary Dudley`.  So a
  // stream's evidence is the anchor and the continuations that still speak of
  // what it bound — holding a constituent of it, by the rule the anchor binds
  // by (`bindsAConstituent`: `Richard Fox`).  Another instance of the
  // question binds its frame, and its answer (`The answer is Ashgrove.`, `The
  // place of birth of Liu Yuan is Ashgrove.`) holds none of it, at most a
  // shard (`birt` of `birthplace`): no evidence of where Kublai Khan was
  // born.  A hub's continuations come back at the read
  // bound and say nothing in particular (bounded-reads.md).
  const bound = hubBound(ctx);
  const evidenceOf = (st: Stream): number[] => {
    if (st.evidence === undefined) {
      const nx = ctx.store.nextFirst(st.anchor, bound);
      st.evidence = [st.anchor];
      if (nx.length < bound) {
        for (const c of nx) {
          const has = new Set(windowsOfAnchor(c).values());
          const at: number[] = [];
          for (const [off, wid] of queryWin) {
            if (st.binds.has(wid) && has.has(wid)) at.push(off);
          }
          if (bindsAConstituent(unionSpans(windowSpans(at, W)))) {
            st.evidence.push(c);
          }
        }
      }
      st.evidenceIds = new Set(
        st.evidence.flatMap((e) => [...windowsOfAnchor(e).values()]),
      );
    }
    return st.evidence;
  };
  const asked = ctx._edgeAsked;

  // Two streams are INDEPENDENT constraints when the query content they
  // hold is disjoint — each answers a different part of what was asked.
  const disjoint = (a: Stream, b: Stream): boolean =>
    a.cover.every(([as, ae]) =>
      b.cover.every(([bs, be]) => be <= as || bs >= ae)
    );

  interface Meet {
    bytes: Uint8Array;
    reach: number;
    len: number;
    a: Stream;
    b: Stream;
  }
  let met: Meet | null = null;
  // Whether the question names a thing of its own (see THE SEAT IS A THING).
  let names: boolean | undefined;
  const asksAThing = (): boolean =>
    names ??= heldEntity(ctx, asked?.bytes ?? query, true) !== null;

  for (let i = 0; i < streams.length; i++) {
    for (let j = i + 1; j < streams.length; j++) {
      const a = streams[i];
      const b = streams[j];
      if (!disjoint(a, b)) continue;
      evidenceOf(b);
      const wb = b.evidenceIds!;
      for (const text of evidenceOf(a)) {
        const wa = windowsOfAnchor(text);

        // ── The MEET: in both anchors, not in the query ────────────────────
        // Offsets of A whose window id is shared with B and absent from the
        // query — merged into maximal contiguous spans (windows overlap, so
        // consecutive shared offsets weave one span).
        const meet: number[] = [];
        for (const [off, wid] of wa) {
          if (wb.has(wid) && !queryIds.has(wid)) meet.push(off);
        }
        const woven = unionSpans(windowSpans(meet, W));
        if (woven.length === 0) continue;

        const aBytes = read(ctx, text);
        // …AND THE BYTES DECIDE THAT BOTH HOLD IT.  The windows proposed the
        // span; each is held by B somewhere, but not in A's order: `The
        // spouse of Nancy Hanks Lincoln is Thomas Lincoln.` wove `oln is
        // Thomas Li` from B's `…Lincoln is Illinois.` and `…of Thomas
        // Lincoln…`, a run no evidence of B holds, and it was voiced.  A meet
        // is a run one of B's own texts holds whole (`heldRuns`).
        const bTexts = evidenceOf(b).map((t) => read(ctx, t));
        const spans = woven.flatMap(([s, e]) => heldRuns(aBytes, s, e, bTexts));
        for (const [s, e] of spans) {
          // ONE WINDOW IS NOT AN ENTITY.  The reach below is read at the
          // finest grain the fold can address, where content-defined window
          // identity is at its most phase-sensitive: a scaffolding phrase
          // whose cut happens to land in a rare phase reads as rare content.
          // Measured on test/29 C3, a 13-context store: the meet of `The Mona
          // Lisa was painted by Leonardo da Vinci.` and `Hamlet was written by
          // William Shakespeare.` came out as ` by ` at reach 3 — pure frame,
          // priced as the corpus's third-rarest content, and voiced as the
          // entity where the two evidence streams meet.  A single quantum
          // agrees with half the corpus by accident (the same argument
          // pipeline-mechanism.ts's proposed-run gate makes about a 4-byte
          // span), so a meet must clear the two-quantum floor this file's own
          // entry gate uses — the smallest span that carries a perceivable
          // unit BEYOND the one being matched.
          // (A further gate refusing a meet whose rarest window reaches a
          // corpus majority was measured redundant with the query
          // subtraction above and THE SEAT IS A THING below, and removed.)
          const len = e - s;
          if (len < twoQuanta(W)) continue;
          // THE SEAT IS A THING.  Where the question names a thing of its
          // own (`heldEntity`: `Zhu Gaoxu`, `My Wife's Lodger` under the
          // equivalence), what it asks for is one too, and a meet holding no
          // thing the corpus learnt whole is no answer: what two facts of one
          // relation share is that relation's frame (`The date of birth of `),
          // however rare its windows read.  Where it names none (`Which
          // material is translucent and featherlight?`), the bytes are all the
          // evidence spells.
          // The meet is THE THING it holds, not the window run around it: the
          // run takes whatever bytes of the facts the question did not write
          // (`On? is George Gershwin`, the tail of a title the question
          // spelled `On??`), and a walk goes on from the thing alone.
          // A RUN THE QUESTION'S SPELLING CUT IS THE THING IT CUTS.  The run
          // is what the facts share minus the windows the question wrote, so
          // where the question spelled part of a thing the facts hold whole,
          // the run is that thing with the spelled part cut away: `Which
          // country Thomas Lyon-Bowes, Lord Glamis's father is from?` met at
          // `s, 11th Earl of Strathmore and Kinghorne` — the father,
          // `Thomas Lyon-Bowes, 11th Earl of Strathmore and Kinghorne`, whose
          // name the son's shares — and voiced the cut.  The meet is the
          // thing the fact learnt whole around the run (`entitiesIn`).
          const raw = aBytes.subarray(s, e);
          let piece: Uint8Array;
          if (asksAThing()) {
            const thing = thingIn(ctx, raw);
            if (thing === null) continue;
            piece = thing.bytes;
          } else {
            const held = entitiesIn(ctx, text).held;
            // …or, where none holds all of it, the ONE thing a window of the
            // run lies in: the run opens on the byte both facts write before
            // the thing, or stops where the question spells its close (the
            // husband of `Nancy Lincoln` met at ` Thomas Li`, the `Lincoln`
            // being the question's too).
            const within = held.filter(({ span: [hs, he] }) =>
              Math.min(he, e) - Math.max(hs, s) >= W
            );
            const cut = held.find(({ span: [hs, he] }) =>
              hs <= s && he >= e && (hs < s || he > e)
            ) ?? (within.length === 1 ? within[0] : undefined);
            piece = cut === undefined
              ? raw
              : aBytes.subarray(cut.span[0], cut.span[1]);
          }
          let reach = Infinity;
          for (let off = s; off + W <= e; off++) {
            const wid = wa.get(off);
            if (wid !== undefined && wb.has(wid) && !queryIds.has(wid)) {
              reach = Math.min(reach, reachOf(ctx, wid, N, reachMemo));
            }
          }
          // What every form holds is where they all meet, not these two.
          if (reach === Infinity) continue;
          if (
            met === null || reach < met.reach ||
            (reach === met.reach && len > met.len)
          ) {
            met = { bytes: piece, reach, len, a, b };
          }
        }
      }
    }
  }
  if (met === null) return null;

  const t = ctx.trace?.enter("confluence", [rItem(query, "query")]);
  ctx.trace?.step(
    "intersectEvidence",
    [
      rNode(ctx, met.a.anchor, "constraint", met.a.vote),
      rNode(ctx, met.b.anchor, "constraint", met.b.vote),
    ],
    [rItem(met.bytes, "meet")],
    `the discriminative content BOTH constraints' evidence shares, by content-addressed identity (reach ${met.reach} of ${N} contexts)`,
  );
  t?.done(
    [rItem(met.bytes, "answer")],
    "conjunctive join — the entity where the independent evidence streams meet",
  );
  // Evidence: the query spans whose content the two streams hold by
  // identity (scaffolding included — held, not just the binding cover);
  // the acts were two constraint matches and one meet.
  const accounted: Array<[number, number]> = [
    ...met.a.held,
    ...met.b.held,
  ];
  return {
    bytes: met.bytes,
    used: new Set([met.a.anchor, met.b.anchor]),
    accounted,
    moves: 3 * STEP,
  };
}

/** The maximal runs of `bytes[s, e)` that one of `texts` holds whole, in
 *  order: what two evidence texts share as BYTES, where their windows only
 *  proposed it. */
function heldRuns(
  bytes: Uint8Array,
  s: number,
  e: number,
  texts: readonly Uint8Array[],
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let reached = s;
  for (let p = s; p < e; p++) {
    let end = Math.max(p, reached);
    // A run from `p` cannot end before the one from `p − 1` did: it is its
    // tail.  So each start extends from where the last one reached.
    while (
      end < e &&
      texts.some((t) => indexOf(t, bytes.subarray(p, end + 1), 0) >= 0)
    ) end++;
    if (end > reached && end > p) {
      out.push([p, end]);
      reached = end;
    }
  }
  return out;
}

// ── Pipeline mechanism ──────────────────────────────────────────────────────

export const confluenceMechanism: PipelineMechanism = {
  name: "confluence",
  provenance: "join",
  async floor(_ctx, query, pre, worthRunning) {
    const W = _ctx.space.maxGroup;
    if (query.length < twoQuanta(W) || _ctx.store.edgeSourceCount() === 0) {
      return null;
    }
    // Confluence's floor is always exactly 3*STEP when it exists — same
    // investment discipline as CAST's (see cast.ts): when the bound already
    // cannot beat the incumbent, return it UNINVESTED (never first-touch the
    // climb just to be pruned) and let the pipeline record the truthful
    // "cannot beat incumbent" note.
    if (!worthRunning(3 * STEP)) return 3 * STEP;
    if ((await pre.attention()).ranked.length < 2) return null;
    return 3 * STEP;
  },
  async run(ctx, query, pre) {
    const met = await confluenceJoin(ctx, query, pre);
    if (!met) return [];
    return [{
      bytes: met.bytes,
      accounted: met.accounted,
      moves: met.moves,
      used: met.used,
      // Where two constraints meet: no one form leads the question there.
      reads: [],
    }];
  },
};
