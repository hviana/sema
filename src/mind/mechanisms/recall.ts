// mechanisms/recall.ts — Recall by resonance (Grounding VI).
//
// The recall mechanism resonates the whole query's gist against the content
// index and grounds the nearest learned form.  Four tiers, orderly degrading
// from exact self-match to honest echo.

import { likeness } from "../../kernel.js";
import {
  consensusFloor,
  dominates,
  identityBar,
  phraseCap,
  reachThreshold,
  significanceBar,
  twoQuanta,
} from "../../geometry.js";
import type { MindContext } from "../types.js";
import { gistOf, read, resolve } from "../primitives.js";
import { indexOf, oneSpanApart } from "../../bytes.js";
import { flatId, keyEnds } from "../canonical.js";
import {
  allWindowsAreScaffolding,
  answersOtherQuestions,
  answersUnasked,
  corpusN,
  hubBound,
  omissionToldApart,
  otherInstance,
  unlicensedSwap,
  writesTheQuestion,
} from "../traverse.js";
import { project, reverseContext, voicesDisplacedFiller } from "../match.js";
import { CONCEPT, STEP } from "../graph-search.js";
import { restates as lawRestates } from "../derivation.js";
import type { PipelineMechanism, Precomputed } from "../pipeline-mechanism.js";
import { rItem, rNode } from "../trace.js";
import { substitutionBridge } from "../bridge.js";

/** THE ONE LAW BY WHICH THE QUESTION IS SAID TO BE A STORED FORM.  Of what tells
 *  the form `x` from each rival `y`, the question `q` holds what the tolerated
 *  damage would leave ({@link reachThreshold}), on unit contents:
 *
 *      ⟨q, x − y⟩ ≥ reach · ⟨x, x − y⟩          with no rival,  ⟨q, x⟩ ≥ reach
 *
 *  An unrelated `y` is the background: what any two forms share by chance or by
 *  template is no evidence.  A near twin is the ambiguity: where the question
 *  lacks exactly what tells the two apart, it names neither.  The rivals are
 *  the forms the vector proposed that lead elsewhere; a part of `x` is no
 *  other reading of it. */
function toldFromRivals(
  ctx: MindContext,
  pre: Precomputed,
  top: number,
  proposed: ReadonlyArray<{ id: number }>,
): boolean {
  const reach = reachThreshold(ctx.space.maxGroup);
  const x = pre.contentAt(top);
  if (x === null) return false;
  const held = likeness(pre.content, x);
  if (held < reach) return false;
  const cap = hubBound(ctx);
  const own = read(ctx, top);
  const leads = new Set(ctx.store.nextFirst(top, cap));
  for (const { id } of proposed) {
    if (id === top) continue;
    if (
      leads.size > 0 &&
      (!ctx.store.hasNext(id) ||
        ctx.store.nextFirst(id, cap).some((n) => leads.has(n)))
    ) continue;
    const y = pre.contentAt(id);
    if (y === null || indexOf(own, read(ctx, id), 0) >= 0) continue;
    if (held - likeness(pre.content, y) < reach * (1 - likeness(x, y))) {
      return false;
    }
  }
  return true;
}

/** A recall result. */
/** THE EXCHANGES THE QUESTION ALMOST IS, PROPOSED BY STRUCTURE.  A question
 *  that goes on from a stored context with (nearly) that context's own learnt
 *  continuation is, to one local span, the context that continuation
 *  completes — an accumulated exchange asked with one span of its last turn
 *  changed.  The vector cannot be trusted to propose it (every context of the
 *  same exchange is its near neighbour), and the structure can, exactly: the
 *  longest stored form the question OPENS with (`keyEnds`), each of its
 *  continuations, and between them the question's own bytes (up to W — read
 *  from the question, never assumed).  The question's last turn and the
 *  learnt one are one local span apart (`oneSpanApart`) and share a window at
 *  least — below one, byte identity is not evidence — and the join is itself
 *  a stored form.  The question as written is stored nowhere (the exact tier
 *  ran first), so the corpus never told the two apart.  One hash per opening,
 *  one probe per join. */
function spelledWholes(ctx: MindContext, query: Uint8Array): number[] {
  const W = ctx.space.maxGroup;
  const n = query.length;
  // Past two windows a flat form is a deposit's whole stream, never a window.
  const head = twoQuanta(W) - 1;
  if (n <= head) return [];
  const ends = keyEnds(ctx, query.subarray(0, head), query.subarray(head));
  if (ends.at(-1) === n - head) ends.pop(); // the question itself: exact
  if (ends.length === 0) return [];
  const open = head + ends[ends.length - 1];
  const from = resolve(ctx, query.subarray(0, open));
  if (from === null) return [];
  // A read that comes back full may have been cut off: an opening that
  // leads to that many turns names none of them (bounded-reads.md).
  const bound = hubBound(ctx);
  const turns = ctx.store.nextFirst(from, bound);
  if (turns.length >= bound) return [];
  const out: number[] = [];
  const rest = n - open;
  for (const a of turns) {
    const la = ctx.store.contentLen(a, rest + W + 1);
    for (let sep = 0; sep <= W && sep < rest; sep++) {
      if (Math.abs(open + sep + la - n) > W) continue;
      const learnt = read(ctx, a, la);
      const shared = oneSpanApart(query.subarray(open + sep), learnt, W);
      if (shared === null || shared < W) continue;
      const join = new Uint8Array(open + sep + la);
      join.set(query.subarray(0, open + sep), 0);
      join.set(learnt, open + sep);
      if (flatId(ctx, join) === null) continue;
      const id = resolve(ctx, join);
      if (id !== null && !out.includes(id)) out.push(id);
    }
  }
  return out;
}

export interface RecallResult {
  bytes: Uint8Array;
  echoed: boolean;
  accounted: Array<[number, number]>;
  moves: number;
  /** See {@link import("../pipeline-mechanism.js").MechanismResult.complete}
   *  — set by the IDENTITY-bridge tier alone. */
  complete?: boolean;
}

/** Recall the answer by resonating the whole query against the content index. */
export async function recallByResonance(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<RecallResult | null> {
  const t = ctx.trace?.enter("recallByResonance", [
    rItem(query, "query"),
  ]);
  const nothing: Array<[number, number]> = [];
  const ground = (
    bytes: Uint8Array | null,
    note: string,
    accounted: Array<[number, number]>,
    moves: number,
    echoed = false,
    complete = false,
  ): RecallResult | null => {
    t?.done(
      bytes === null
        ? []
        : [rItem(bytes, "answer", resolve(ctx, bytes) ?? undefined)],
      note,
    );
    return bytes === null ? null : {
      bytes,
      echoed,
      accounted,
      moves,
      ...(complete ? { complete } : {}),
    };
  };
  const queryGist = pre.guide;

  // 0. Exact self-match — content-addressed, deterministic.
  const qId = pre.queryResolved;
  if (qId !== null) {
    const rev = ctx.store.prevFirst(qId, hubBound(ctx));
    const g = reverseContext(ctx, qId, queryGist, rev);
    if (g !== null) {
      return ground(
        g,
        rev.length === 1
          ? "exact self-match — reverse recall to the sole predecessor"
          : "exact self-match — reverse recall to the best-resonating predecessor",
        nothing,
        STEP,
      );
    }
  }

  // (0b. ARGUMENT BINDING — the query's sole edge-source constituent, its
  // continuation followed — is the cover's site + followed edge, answered by
  // the cover under its output law and taken on by the walk: the product
  // voices the form's replacement alone when the question has an ask, the
  // cover accounts the evidence that named its step and declares what it
  // voices, and a chain's intermediate fact is not voiced.  Measured on 900
  // fresh questions: the 293 answers it won are the cover's.)

  // The response's ONE top-k read (Precomputed.resonance) — the same list the
  // frame inventory is assembled from, so a query that reaches both pays for a
  // single ANN query rather than two identical ones.
  const whole = await pre.resonance();
  if (whole.length === 0) {
    return ground(null, "empty store — nothing to resonate with", [], 0);
  }
  const top = whole[0];
  ctx.trace?.step(
    "resonate",
    [rItem(query, "query-gist")],
    whole.map((h) => rNode(ctx, h.id, "hit", h.score)),
    `resonate the whole-query gist → ${whole.length} nearest learnt form(s)`,
  );

  // 1. Self-match.  The identity bar (`identityBar`, scale-aware: at most one
  // river window of foreign bytes) PROPOSES the hits that may be the question
  // itself; their bytes decide — never the bar alone (invariant 3).
  // A hit RESTATES the query when its bytes are the query's own — exactly,
  // or under the response's equivalence (a case/width twin).  Restating
  // hits may only conclude through disciplined reverse recall: voicing
  // their bytes echoes the query back at itself (never an answer — the
  // same principle that keeps cast from voicing stored questions), and
  // projecting them forward is reverse recall's containment failure in the
  // other direction — "whatever followed these bytes in some document".
  // THE EQUALITY READING of the restatement law: this tier rejects an answer
  // that IS the question (an echo), and a proper fragment is handled by the
  // tier's own subspan tests further down — so the law is asked with `whole`.
  const restates = (b: Uint8Array): boolean =>
    lawRestates(query, b, 0, { equate: ctx.canon, whole: true });
  const idBar = identityBar(ctx.store.D, ctx.space.maxGroup, query.length);
  // THE SAME TIER, PROPOSED AND DECIDED BY STRUCTURE FIRST (invariant 3: the
  // exact reading before the estimate).  The gist is no witness here: one
  // byte off the end of a stream regroups its last chunk, and the whole
  // gist moves by more than the bar allows (measured 0.84–0.97 on three
  // exchanges of ~100 bytes asked without their last mark).
  //
  // ONE exchange named answers; several are an ambiguity the exact reading
  // found, and the estimate below may not override it (tempting-but-wrong 12).
  const spelled = spelledWholes(ctx, query).filter((id) =>
    id !== qId && !restates(read(ctx, id))
  );
  for (const id of spelled.length === 1 ? spelled : []) {
    const g = await project(ctx, id, queryGist);
    if (g !== null) {
      return ground(
        g,
        "self-match — the question is a learnt exchange but for one local span (the context its own opening leads to)",
        [[0, query.length]],
        STEP,
      );
    }
  }
  // The bytes decide what is proposed here, so whatever is above chance may be
  // proposed; only a hit read as the query ITSELF is held to the identity bar.
  const propose = significanceBar(ctx.store.D);
  if (spelled.length < 2 && top.score >= propose) {
    for (const h of whole) {
      // The identity claim is PER HIT, not per tier: hits are ranked
      // nearest-first, and grounding one below the bar under this tier's
      // "near-identical" label would launder byte-overlap noise (observed:
      // "merci" projecting through the unrelated near hit "meraih").
      if (h.score < propose) break;
      const own = read(ctx, h.id);
      // THE QUESTION WRITTEN DIFFERENTLY: one part apart, and that part the
      // same thing (`identicalAt`) — a typo, a variant spelling.  Recognition
      // reads bytes, so no cover site holds it; its continuation is this
      // question's answer.  The vector proposed the hit; the bytes decide.
      if (
        h.id !== qId && !restates(own) &&
        writesTheQuestion(ctx, own, whole.map((x) => x.id))
      ) {
        const g = await project(ctx, h.id, queryGist);
        if (g !== null) {
          return ground(
            g,
            "self-match — the hit is the question written differently (an identical part)",
            [[0, query.length]],
            STEP,
          );
        }
      }
      if (h.score >= idBar && (h.id === qId || restates(own))) {
        const rev = ctx.store.prevFirst(h.id, hubBound(ctx));
        const g = reverseContext(ctx, h.id, queryGist, rev);
        if (g !== null) {
          return ground(
            g,
            rev.length === 1
              ? "perfect self-match — reverse recall to the sole predecessor"
              : "perfect self-match — reverse recall to the best-resonating predecessor",
            nothing,
            STEP,
          );
        }
      }
    }
  }

  const sig = significanceBar(ctx.store.D);

  // 2. Scaffolding-dominated.
  if (top.score >= sig) {
    // The committed points of attention ARE the shared climb's roots (same
    // query, same k, same DF mode) — read them from Precomputed instead of
    // re-climbing, so even a traced response pays for the climb once.
    const forest = (await pre.attention()).roots;
    // TRUST THE ANCHOR ON ITS BREADTH, NOT ON ITS ABSOLUTE VOTE.
    //
    // This gate read `forest[0].vote >= consensusFloor(N)`.  Attention.breadth's
    // own contract (types.ts) says why that is the wrong quantity: the IDF vote
    // is "an absolute, ln(N)-scaled quantity that means 'strong' on a small
    // store and 'weak' on a large one for the SAME degree of genuine
    // consensus", while breadth is the SCALE-INVARIANT reading — "a point whose
    // breadth clears `dominates` (> half the query's regions corroborate it) is
    // real consensus; one that does not is a coincidental single-region echo".
    // THIS USED TO CLAIM A DIMENSIONAL ERROR, AND THAT CLAIM WAS FALSE.
    // It read: "comparing a POOLED SUM against a floor that prices ONE region's
    // evidence is a dimensional error."  `consensusFloor` is not priced for one
    // region: thresholds.md derives it as the POOLED-vote significance floor —
    // "each region contributes at most ln(N/c) <= ln(N); ln(N)+1/2 demands ..." —
    // and attention.ts says the same where it builds the vote ("the scale
    // consensusFloor is derived for").  The comparison is in ONE dimension, and
    // it is so because the climb WEIGHTS BY IDF: `wf` in voteRegions is
    // `direct ? df : combined ? idf + df : idf`, and the engine only ever runs the
    // last one (DFMode's default "inverse", the mode every non-test caller uses —
    // `direct` and `combined` are exercised by test/24 and test/27 only, and
    // test/24 pins that their votes DO differ).  In those two the sum would leave
    // the floor's dimension and the floor would need re-deriving.
    //
    // What the OR below is really for is SCALE, not dimension (the paragraph
    // above says it): a vote that clears ln(N)+1/2 means "strong" on a small store
    // and "weak" on a large one for the same genuine consensus, so the
    // scale-invariant breadth reading is added beside it.
    //
    // AND THE PREMISE IS IDF.  The deviation in the other two weighting modes is
    // TWO-SIDED and DERIVED: `direct` DEFLATES a region (ln(1+c) < ln(N/c) for
    // small c) and `combined` INFLATES it (ln N + ln(1+1/c)), both by at most
    // `ln 2` — see `geometry.ts`'s `consensusFloor`, where the bound lives.
    // MEASURED on 8 anchors across 5 queries, running the same climb in all
    // three modes: ZERO gate inversions — every anchor's `vote >= floor` verdict
    // is the same in `inverse`, `direct` and `combined`, even where the readings
    // straddle the floor on opposite sides (#148: inverse 3.39, combined 4.71
    // above it, direct 1.31 below).  Pinned by test/55's test 20.  The bar is not
    // re-derived for those modes because nothing reachable needs it; the premise
    // is IDF, and that is now written where the gate reads it.
    //
    // Measured on the 15.7M-node store (N=325,615, so the old floor was 13.19).
    // The absolute vote cannot separate right from wrong at this scale, and the
    // proof is a probe that must stay SILENT:
    //
    //   anchor picked by the climb          vote   breadth  correct?
    //   "What is the chemical formula …"   10.60    0.556   RIGHT
    //   "Qual é a capital de França?"       8.19    0.667   RIGHT
    //   "Who wrote the play Romeo …?"       8.25    0.833   RIGHT
    //   "How do you say "good morning" …"  10.77    0.800   RIGHT
    //   "What is the commercial capital …" 12.69    0.333   Zamunda — MUST be silent
    //   "Menene sunan ginin mafi tsayi …"  12.79    0.214   wrong (Hausa)
    //   "Today is the 5th of March …"      10.36    0.000   wrong
    //
    // Zamunda's junk attractor outvotes every correct anchor, so no vote
    // threshold admits the right ones without admitting fabrication — while
    // breadth > ½ admits exactly the four correct anchors and nothing else.
    // The old floor was simply never cleared on a corpus this large: the tier
    // was dead code here, which is why 12 probes fell through to silence.
    //
    // `dominates(breadth, 1)` is the SAME half-dominance predicate used
    // throughout, applied to the fraction — no new constant, and the bar the
    // breadth contract names.  COST: none; breadth is already computed and
    // carried on every Attention the climb returns.
    //
    // The two readings are ALTERNATIVES, never a substitution.  REPLACING the
    // vote test with the breadth test was tried and broke 7 tests: on a small
    // store ln(N) is low, so the vote bar is the one that legitimately fires
    // there, and — as Attention.clusters' own contract warns — "breadth starves
    // a genuine, evenly-split multi-topic query, since no root in a real N-way
    // split can exceed half the vote" (the two 3.1 two-topic fusion tests are
    // exactly that shape).  Each reading is sufficient on its own evidence: a
    // vote that clears the absolute floor is strong enough wherever the corpus
    // is small enough for that to mean something, and a breadth past ½ is real
    // consensus at any scale.  ORing them keeps every admission the floor
    // already made and adds only the scale-invariant ones it could never see.
    //
    // BREADTH ALSO NEEDS DISCRIMINATIVENESS.  Breadth asks how much of the
    // query corroborates the anchor, never whether the anchor SAYS anything: on
    // a one-context store every region trivially corroborates the only anchor
    // there is, so breadth is 1 while the anchor's IDF is 0 — and test/31 A2
    // ("explain quantum chromodynamics" against a lone cat fact) answered the
    // cat, which is fabrication.  A region's IDF contribution for an anchor
    // reached through c of N contexts is ln(N/c), so requiring it to exceed
    // ln 2 is requiring c·2 < N — the SAME half-dominance reading used
    // everywhere, expressed in the IDF's own units rather than as a new bar.
    // `peak` is that per-region contribution, and reading it here is what
    // Attention.peak's contract asks of a consumer gating on this evidence.
    //
    // AND THE QUERY MUST SAY SOMETHING.  Both readings above price the
    // ANCHOR's evidence; neither asks whether the QUERY discriminates
    // anything.  A query that is entirely corpus-global scaffolding gives the
    // corpus nothing to be held to, and this tier — which exists to serve
    // scaffolding-DOMINATED queries — is exactly where that runs out.
    // Measured on the trained store: "What is the capital " answered "Colombo
    // is the commercial capital of Sri Lanka…" on breadth 0.667 / clusters 1,
    // and every window it spells is a hub ("What":572).  See
    // allWindowsAreScaffolding for the full separation, including the probes
    // this tier serves CORRECTLY, which all retain a discriminating window
    // ("what is the capital of france" → "f fr":248).
    //
    // DISPERSION WAS TRIED HERE FIRST AND FALSIFIED — do not retry it: the
    // fabrication and the no-punctuation robustness probe have the IDENTICAL
    // profile (breadth 0.667, clusters 1), so requiring clusters >= 2 silenced
    // "what is the capital of france" too and cost the battery a probe.
    const minVote = consensusFloor(corpusN(ctx));
    if (
      forest.length > 0 &&
      !allWindowsAreScaffolding(ctx, query) &&
      (forest[0].idfVote >= minVote || // the IDF sum: the bar's own quantity
        (dominates(forest[0].breadth, 1) && forest[0].peak > Math.LN2))
    ) {
      const g = await project(ctx, forest[0].anchor, queryGist);
      // THE ANCHOR'S OCCUPANT IS NOT THE ASKER'S.  This tier grounds an anchor
      // the climb elected, and voices that anchor's continuation.  When the
      // query is the same structure with one position filled differently, the
      // continuation speaks the ANCHOR's occupant of that position — a fluent,
      // specific, wrong answer (see voicesDisplacedFiller).  Refusing here is
      // silence, not a redirection: putting the asker's referent in its place
      // is a stronger claim that needs the corpus's own carriage evidence, and
      // that is `reference`'s job.
      const anchorBytes = read(
        ctx,
        forest[0].anchor,
        phraseCap(query.length, ctx.space.maxGroup) + 1,
      );
      // …and the same refusal read from the anchor's side: an anchor the query
      // witnesses in every byte but one filler of its own is ANOTHER INSTANCE
      // of the question (traverse.ts, `otherInstance`).  The query-side
      // reading above needs the shared frame to dominate the QUERY, which a
      // long slot defeats: `Where was the performer of song God (John Lennon
      // Song) born?` elected `Where was Nicki Minaj (Nicki Minaj Song) born?`
      // and answered Nicki Minaj's birthplace.
      const co = otherInstance(ctx, anchorBytes);
      // …and whatever fills the slot: an anchor that is the question with one
      // span swapped answers it only when the corpus licenses the swap as an
      // equivalence (traverse.ts, `unlicensedSwap`) — `… largest planet …`
      // grounded `… largest ocean …` with Jupiter, `planet` being no learnt
      // thing for the instance reading above to name.
      const swap = co === null ? unlicensedSwap(ctx, anchorBytes) : null;
      // …and an answer to another question about one of the question's own
      // subjects (`answersOtherQuestions`, the reading the cover's sites are
      // refused by): the anchor itself is such a subject, its continuation
      // chosen by popularity — `When was Wajahat Mirza born?` elected the
      // entity and voiced his death date — or the anchor is one of that
      // subject's more specific questions, and voices one of its facts:
      // `What nationality was Nicolás Echevarría?` elected `Nicolás Echevarría
      // date of birth`.
      // …and the question with one span left out, where another form the
      // response proposed opens and closes alike around something else: the
      // bytes are short for both, and the consensus may not voice one of them
      // over what the exact reading found (traverse.ts, `heldPoints`;
      // tempting-but-wrong 12).
      const told = co === null && swap === null &&
        omissionToldApart(ctx, forest[0].anchor, [
          ...forest.map((r) => r.anchor),
          ...whole.map((h) => h.id),
          ...(ctx._edgeAsked?.points ?? []),
          ...(ctx._edgeAsked?.forms ?? []),
        ]);
      const unasked = co === null && swap === null && !told && (
        answersOtherQuestions(
          ctx,
          forest[0].anchor,
          query.length,
          anchorBytes.length,
        ) ||
        (g !== null &&
          answersUnasked(ctx, query, pre.rec.sites, g, [anchorBytes]))
      );
      if (co !== null) {
        ctx.trace?.step(
          "coInstanceAnchor",
          [rItem(query, "query"), rNode(ctx, forest[0].anchor, "anchor")],
          [rItem(anchorBytes.subarray(co.span[0], co.span[1]), "filler")],
          "refused — the anchor is another instance of the question's frame, " +
            "and its continuation speaks of its own filler",
        );
      } else if (swap !== null) {
        ctx.trace?.step(
          "unlicensedSwap",
          [rItem(query, "query"), rNode(ctx, forest[0].anchor, "anchor")],
          [
            rItem(
              anchorBytes.subarray(swap.stored[0], swap.stored[1]),
              "stored",
            ),
            rItem(query.subarray(swap.asked[0], swap.asked[1]), "asked"),
          ],
          "refused — the anchor is the question with one span swapped, and " +
            "the corpus licenses no equivalence between the two",
        );
      } else if (told) {
        ctx.trace?.step(
          "omissionToldApart",
          [rItem(query, "query"), rNode(ctx, forest[0].anchor, "anchor")],
          [],
          "refused — the anchor is the question with one span left out, and " +
            "another proposed form opens and closes alike around something else",
        );
      } else if (unasked) {
        ctx.trace?.step(
          "unaskedAnchor",
          [rItem(query, "query"), rNode(ctx, forest[0].anchor, "anchor")],
          [],
          "refused — the anchor answers other questions, and this one names " +
            "none of its continuations",
        );
      } else if (
        g !== null && voicesDisplacedFiller(ctx, query, anchorBytes, g)
      ) {
        ctx.trace?.step(
          "displacedFiller",
          [rItem(query, "query"), rNode(ctx, forest[0].anchor, "anchor")],
          [rItem(g, "withheld")],
          "refused — the anchor's continuation speaks the anchor's own " +
            "occupant of a position this query fills differently",
        );
      } // The anchor cleared the consensus floor, but the floor prices the
      // ANCHOR's evidence, not the projection's: a junk attractor can clear
      // it and project a PIECE OF THE QUERY back at it (the observed
      // "buenos días in English" → "English" fragment).  A projection that
      // is a proper byte-subspan of the query restates part of the question
      // — never an answer (the same principle as `restates` above, extended
      // to fragments).  Genuine anchor groundings — longer than the query,
      // or disjoint from it — pass untouched.
      else if (g && !lawRestates(query, g, 0, { proper: true })) {
        return ground(
          g,
          "scaffolding-dominated query — ground the consensus-climb anchor",
          [[forest[0].start, forest[0].end]],
          CONCEPT,
        );
      }
    }
  }

  // 3. Last resort — the nearest grounded whole-query hit, same gate.
  // (A last-resort tier that grounded the first hit whose projection merely
  // resembled the question — explaining no byte of it, the vector deciding —
  // was measured to change no answer and removed, invariant 3.)

  // 3b. Corroborated-substitution bridge — refusal-path only (bridge.ts). The
  // bridge reads the response's ONE frame inventory (`Precomputed.frames`):
  // the top-k resonance read and the climb's points, each already read
  // against the query as `reference` reads it — never an exhaustive √N scan,
  // and never a second reading of the same pairing.

  // Every gist-based tier has failed; before refusing, align the query
  // byte-for-byte against the trained contexts its own stored windows
  // anchor, accepting mismatches only as corpus-attested, concept-bar
  // substitutions.  A bridged context grounds exactly like any hit —
  // projected through its learnt edges — under the same restated-fragment
  // guard tiers 0b/2 apply.  Costs nothing on any answering path.
  {
    // The resonance hits already ranked above are handed to the bridge as
    // PROPOSED candidates alongside its own anchor climbs: on a corpus this
    // size a W-byte window is far too common for the clamped climb to
    // single out the right trained context, while the whole-query gist
    // already ranked it nearest (observed live: "what is the capital of
    // france" resonating straight to "What is the capital of France?" yet
    // refusing on the reach bar).  Approximate scores propose; the bridge's
    // byte-exact alignment and attestation gates decide.
    //
    // Reuse recall's already-ranked proposals. Never scan every IVF cluster:
    // exact co-occurrence and bounded anchor ascent are the bridge's structural
    // proposal channels, while an exhaustive ANN call made every honest
    // refusal cost hundreds of milliseconds regardless of k.
    const bridged = await substitutionBridge(ctx, query, () => pre.frames());
    if (bridged !== null) {
      const g = await project(ctx, bridged.id, queryGist);
      const cBytes = ctx.store.bytes(bridged.id);
      // THE PREFIX TRAP IS NOT THIS TIER'S TO SPRING.  With no substitutions
      // the claim is "a trained context IS this query, up to filler".  When
      // the query is a STRICT BYTE PREFIX of that context, the claim is false
      // in the one way that matters: the candidate's extra tail is precisely
      // the DISCRIMINATING part, and dismissing it as filler asserts a
      // specification the asker never made.  Measured on a 4,300-fact fixture
      // of "what is the value of <i>?": the query "what is the value of"
      // bridged with subs [] to "what is the value of 0?" and answered "the
      // value of 0 is 0" — one arbitrary pick from 4,300 equally-matching
      // contexts, every one of which fits the query exactly as well.
      //
      // The engine ALREADY has the right machinery for this shape:
      // prefixCompletion runs a few lines below and carries the three guards
      // this tier lacks — unreadable-continuation veto, sub-quantum
      // continuation, and UNIQUENESS (distinct continuations ⇒ refuse), which
      // is exactly what 4,300 competing values must trip. So this is not a new
      // rule and not a new threshold: it is deferring a prefix decision to the
      // tier that owns it (match-project.md, one factored machinery).
      // Byte-strict on purpose — a candidate differing by case or punctuation
      // ("what is the capital of france" → "What is the capital of France?") is
      // NOT a byte prefix, keeps grounding here, and is unaffected.
      const strictPrefix = g !== null &&
        cBytes.length > query.length &&
        indexOf(cBytes, query, 0) === 0;
      // A CO-INSTANCE IS NEVER THE ANSWER (evidence.md): a trained context
      // that is the question's frame around a different filler speaks of its
      // own, and substituting the question's into it asserts the two are one
      // — `… of Aldric Fenwick and Harriet Fenwick?` voiced its own
      // grandfather for `… of Cedric Fenwick and Juliana Fenwick?`, and
      // `Darwin was born in England.` bridged to the Einstein fact would
      // voice `Germany`, the substitution's own side restated as knowledge
      // (a separate guard for that case was measured redundant with this one).  Both
      // slots hold a filler: where the question's holds no thing (`Hey,
      // buddy. What's up?` for `hey, what's up?`), the context only says more.
      const coInstance = g !== null && bridged.subs.length > 0 &&
        otherInstance(ctx, cBytes) !== null;
      if (coInstance) {
        ctx.trace?.step(
          "coInstanceAnchor",
          [rItem(query, "query"), rNode(ctx, bridged.id, "bridged")],
          [],
          "refused — the bridged context is another instance of the " +
            "question's frame, and its continuation speaks of its own filler",
        );
      }
      if (
        g !== null && g.length > 0 && !restates(g) &&
        !coInstance &&
        !(bridged.subs.length === 0 && strictPrefix) &&
        !lawRestates(query, g, 0, { proper: true })
      ) {
        return ground(
          g,
          bridged.subs.length === 0
            ? `identity bridge — a trained context IS this query, up to ` +
              `scaffolding the corpus itself treats as filler`
            : `substitution bridge — a trained context accounts for the ` +
              `query up to ${bridged.subs.length} corroborated ` +
              `substitution(s)`,
          // WHAT THIS GROUNDING EXPLAINS — the spans its alignment covers,
          // matched AND substituted, for BOTH tiers.
          //
          // A corroborated substitution is not a gap in the explanation; it is
          // an explanation the mechanism PAID for, one CONCEPT each in `moves`
          // just below.  Leaving its span unaccounted charges the same act
          // twice — once as a move, once as PASS-per-unexplained-byte — and the
          // second charge is far the larger, so a bridge that matched 28 of 29
          // bytes declared the whole query unexplained and lost to any
          // mechanism with a smaller honest claim.  Measured on test/49's
          // paraphrase: it FOUND the trained fact through two corroborated case
          // substitutions and was outbid 29011 to 1012 by a CAST comparison
          // that voiced the wrong country.
          //
          // This tier DID once report `[]` for the substituted case, against
          // the observation that "pricing the aligned spans outweighed
          // extraction's correct answer in the grounding decider".  That is no
          // longer so and the suite is the witness: with the fold's regions
          // content-defined and the junction tiers no longer consuming each
          // other's candidates, full accounting here passes every test that
          // refutation was recorded for.  Reporting only the LITERALLY matched
          // spans (accounted minus the substituted ones) was also implemented
          // and is a strictly worse reading of the same ladder — it still
          // double-charges, just less.
          //
          // An IDENTITY bridge (zero substitutions) substituted nothing, so
          // there is nothing to be humble about: every accounted byte is a
          // LITERAL match against a trained form, and the query is that form
          // up to scaffolding.  Reporting `[]` for it was actively wrong in
          // two ways — it priced a full explanation at PASS-per-byte so junk
          // outweighed it, and, because the honest-remainder test in think()
          // reads the same spans, it left the whole query "unaccounted" and
          // forced the multi-topic fusion gate open.  Observed live: the
          // correct "What is the process of photosynthesis?" grounding was
          // fused away into an unrelated "Hello! How can I assist you
          // today?" point of attention.
          [...bridged.accounted],
          CONCEPT * bridged.subs.length + STEP,
          false,
          // COMPLETE only for the identity tier: the query IS this trained
          // context, so `g` is that context's own continuation — the whole
          // read-out.  A SUBSTITUTED bridge makes no such claim (it stood a
          // different word in the query's place), so it stays extendable.
          bridged.subs.length === 0,
        );
      }
    }
  }

  // The refusal/echo decision.  The echo returns a stored form's bytes AS the
  // answer — a claim that the question IS that form, damaged — and identity is
  // never decided on an estimated score (exact-vs-approximate.md): `whole` is
  // in the kernel's exact order, and the claim is held to what tells the form
  // from its rivals.
  if (!toldFromRivals(ctx, pre, top.id, whole)) {
    return ground(
      null,
      "below reach threshold — the question holds too little of what tells the nearest form from the others",
      [],
      0,
    );
  }
  const topBytes = read(ctx, top.id);
  // Echoing the query's own bytes back at it is not an echo of a RELATED
  // form — it is the query restated, which answers nothing.
  if (restates(topBytes)) {
    return ground(
      null,
      "the nearest form IS the query itself — restating it answers nothing",
      [],
      0,
    );
  }
  // GEOMETRY CANNOT TELL A SWAPPED WORD FROM DAMAGE; only what the store holds
  // can.  The refusals the scaffolding tier asks of its anchor, asked of the
  // form named here.
  if (
    otherInstance(ctx, topBytes) !== null ||
    unlicensedSwap(ctx, topBytes) !== null
  ) {
    return ground(
      null,
      "the nearest form is the question with one part swapped, which the corpus does not license",
      [],
      0,
    );
  }
  // Honest echo.
  return ground(
    topBytes,
    "last resort: the nearest resonant form's own bytes (echo, not grounded)",
    [],
    0,
    true,
  );
}

// ── Pipeline mechanism ──────────────────────────────────────────────────────

export const recallMechanism: PipelineMechanism = {
  name: "recall",
  provenance: "recall",
  // Recall's floor is free to state (one STEP-grade projection) and its run
  // gates its own tiers — no expensive investment happens inside floor, so
  // there is nothing to guard with worthRunning here: the pipeline's own
  // check prunes run() against the incumbent.
  async floor(_ctx, _query, _pre, _worthRunning) {
    return STEP;
  },
  async run(ctx, query, pre) {
    const r = await recallByResonance(ctx, query, pre);
    if (!r) return [];
    return [{
      bytes: r.bytes,
      accounted: r.accounted,
      moves: r.moves,
      provenance: r.echoed ? "recall-echo" : "recall",
      used: new Set<number>(),
      ...(r.complete ? { complete: true } : {}),
    }];
  },
};
