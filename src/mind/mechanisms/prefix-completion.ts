// mechanisms/prefix-completion.ts — Grounding a query that IS the opening of a
// trained form (Grounding V).
//
// A MECHANISM, NOT A TIER. This used to run inside recall's refusal path, in a
// fixed if-chain that first-match-wins — the shape CAST was refactored away
// from, where placement rather than the cost ladder decided. Its claim is
// maximal (every query byte literally matched, from offset zero, against a
// trained form) at one STEP, so as a market candidate it competes honestly and
// the decider weighs it like everything else. It is registered LAST: recall's
// exact self-match makes an IDENTITY claim about the query while this makes a
// CONTAINMENT one, and on an exact grade tie the identity claim is the stronger
// evidence — the same ordering exact-vs-approximate.md's ladders use.
//
// Its SUPPLY moved too, and further: `formsOpenedBy` (traverse.ts) answers a
// question about the STORE — "which trained forms does this byte run open?" —
// so it is retrieval machinery any mechanism may ask, not this one's private
// helper.
//
// THE SHAPE.  `The capital of France is` grounds nothing, while
// `The capital of France is Paris.` is trained and reads back byte-exact.  The
// query is not SIMILAR to that form, it is a PROPER PREFIX of it: every query
// byte is a literal match, in order, from offset zero.  That is the strongest
// grounding relation in the store — stronger than a licensed
// substitution, which pays a CONCEPT per substituted span, and stronger than
// resonance, which only claims an angle.  Nothing is invented: the answer IS a
// trained form, voiced whole.
//
// NO NOTION OF TEXT.  This mechanism reads bytes and geometry only.  It has no
// separator, no character class, no "word": the only structural quantity it
// uses is W, the river's grouping window, which is the same capacity the
// perception tree groups by and the same bar the argument-binding tier holds
// its constituents to.  A completion shorter than one grouping window carries
// no structure the geometry can perceive, whatever the modality — that is a
// statement about the fold, not about punctuation.  Presentation (what is
// "spacing", what is "case") belongs to the injected canon and to the modality
// entry point, never here; see src/canon.ts.
//
// WHY THE EARLIER TIERS CANNOT DO IT.  Two independent reasons, both measured:
//
//   1. `resolve(prefix)` is null.  A proper prefix of a deposited stream has no
//      branch of its own unless it was itself deposited, so the exact tiers
//      have nothing to find.
//   2. The form is not among the resonance candidates AT ALL.  Measured on the
//      trained store: cos(query, that form) = 0.5752, yet the form is absent
//      from `resonate(k)` at k = 24, 256 AND 2048 — while forms scoring LOWER
//      (Germany 0.5670, Yemen 0.5591) are returned.  `k` only reorders WITHIN
//      the IVF clusters already probed, exactly as Store.resonate's doc warns,
//      so no k recovers it.
//
// So this is a RETRIEVABILITY gap, not a semantic one, and the ANN is the wrong
// instrument for it: a proper prefix's gist cannot rank its own continuation.
// The repair is CONTENT-ADDRESSED (exact-vs-approximate.md) — `formsOpenedBy`
// (traverse.ts) reads the leaf-id WINDOW index the write side already maintains
// and answers "which trained forms does this byte run open?" in a bounded √N
// walk. That is this mechanism's first supply. The response's memoised top-k
// `resonance()` is the second, for prefixes long enough that the gist still
// ranks the form; it is read, never re-issued.
//
// AN EXHAUSTIVE ANN LIST IS NOT A SUPPLY HERE, AND WAS REMOVED.  This tier once
// read `Precomputed.wideResonance()` — a full-index `resonate(guide, √N,
// exhaustive)` — on the argument that the target "ranks 8 with `exhaustive`".
// It bought an O(k) need at O(index) cost (measured: 244K annVectorReads per
// refusing query, ~1.5 s) for candidates the window index proposes directly.
// See pipeline-mechanism.ts's REMOVED note; test/95 pins its absence.
//
// THREE GUARDS, each falsified into existence by measurement — do not drop any:
//
//   1. AN UNREADABLE CONTINUATION VETOES.  Reads are bounded (a stored span can
//      run to hundreds of kilobytes), so a candidate that opens with the query
//      but SATURATES the read continues in a way nobody can see.  It is a
//      standing disagreement: if any such candidate exists, nothing is grounded.
//      It must NOT be quietly skipped, and that is not a stylistic point — the
//      skip is what MANUFACTURES a fragment.  Measured on a one-deposit fixture
//      whose form exceeds the cap: the query matched BOTH the whole 138-byte
//      form (saturating) AND an interior fold node of 34 bytes (unsaturated,
//      continuing `" Paris, an"`).  Skipping the saturated candidate removed the
//      only evidence that disagreed, uniqueness then passed on the interior
//      node, and a mid-form slice was voiced as an answer.  Suppressing the
//      disagreement is what created the fabrication.
//      (Testing instead whether a candidate is a "complete form" via the fold
//      does NOT work and was measured: content addressing makes an interior
//      node resolve to ITSELF, so self-resolution says nothing about
//      completeness.)
//   2. THE CONTINUATION MUST REACH ONE GROUPING WINDOW.  A trained
//      `What is the capital of France??` opens with `What is the capital of
//      France?` and continues by a single byte.  Below W the continuation is
//      sub-quantum — the fold groups nothing from it — and voicing it produces
//      the degenerate reply that is a known failure smell.
//   3. UNIQUENESS.  Several trained forms may open with the query and continue
//      differently, and then the corpus does not say which continuation the
//      asker means.  Distinct continuations ⇒ refuse.  This is the documented
//      PREFIX TRAP, and it is real — just not for every prefix.  Measured: of
//      15 battery probes exactly ONE yields a unique continuation, and all
//      three honest-silence probes yield none (including `What is the capital
//      of Zamunda?`, whose top hit scores 0.83).
//
// Uniqueness is judged on the continuation BYTES, not on the candidate id: the
// same continuation reached through two trained forms is one answer, not an
// ambiguity.

import { phraseCap } from "../../geometry.js";
import type { MindContext } from "../types.js";
import { bytesEqual } from "../../bytes.js";
import { rItem } from "../trace.js";
import { formsOpenedBy } from "../traverse.js";
import { STEP } from "../graph-search.js";
import type { PipelineMechanism } from "../pipeline-mechanism.js";

/** A trained form the query opens, and the bytes by which it continues. */
export interface PrefixCompletion {
  /** The trained form whose opening the query is — the answer, voiced whole. */
  id: number;
  /** The form's own bytes.  The mechanism grounds a FORM, never a slice of
   *  one: slicing at the query's end would cut at an offset the geometry has
   *  no reason to treat as a boundary. */
  form: Uint8Array;
  /** The bytes past the query — carried for the rationale and for the
   *  uniqueness comparison, not voiced on its own. */
  continuation: Uint8Array;
}

/** The sole trained form the query opens — or null when no candidate opens with
 *  it, when the continuation is sub-quantum, when a candidate's continuation
 *  cannot be read through, or when the candidates disagree.
 *
 *  `ranked` must be a list the caller has ALREADY fetched (the write side's
 *  window index, or the response's memoised top-k); this mechanism never
 *  resonates on its own (see the header's cost note). */
export function prefixCompletion(
  ctx: MindContext,
  query: Uint8Array,
  ranked: ReadonlyArray<number>,
): PrefixCompletion | null {
  const W = ctx.space.maxGroup;
  const t = ctx.trace?.enter("prefixCompletion", [rItem(query, "query")]);
  const done = (
    hit: PrefixCompletion | null,
    note: string,
    data?: unknown,
  ): PrefixCompletion | null => {
    t?.done(
      hit === null ? [] : [rItem(hit.continuation, "continuation", hit.id)],
      note,
      data,
    );
    return hit;
  };
  // Reads are bounded to phrase scale, the same bound the frame filler uses.
  // A query with no room for a whole grouping window past its own length
  // cannot clear guard 2, so it is not worth a single read.
  const cap = phraseCap(query.length, W);
  if (query.length === 0 || cap < query.length + W) {
    return done(null, "no room for a perceivable continuation within the cap");
  }

  // Distinct continuations, each with the first form that offered it.  Held as
  // a list, not a byte-keyed map: candidates that open with the query are few
  // (measured: 1 on the trained store's winning query), and a linear byte
  // compare needs no string encoding of content.  Uniqueness (guard 3) is
  // decided over this list, so the scan cannot stop early — a second
  // continuation IS the refusal, and finding it is the point.
  const found: PrefixCompletion[] = [];
  let opened = 0;
  let unreadable = 0;
  let subQuantum = 0;
  for (const id of ranked) {
    const form = ctx.store.bytesPrefix(id, cap);
    if (form.length <= query.length) continue;
    let opens = true;
    for (let i = 0; i < query.length; i++) {
      if (form[i] !== query[i]) {
        opens = false;
        break;
      }
    }
    if (!opens) continue;
    opened++;
    // Guard 1: a saturated read continues out of sight — a disagreement that
    // cannot be resolved, so it ends the search rather than being skipped.
    if (form.length >= cap) {
      unreadable++;
      continue;
    }
    const rest = form.subarray(query.length);
    // Guard 2: below one grouping window there is no structure to voice.
    if (rest.length < W) {
      subQuantum++;
      continue;
    }
    if (!found.some((f) => bytesEqual(f.continuation, rest))) {
      found.push({ id, form, continuation: rest });
    }
  }

  const data = {
    candidates: ranked.length,
    opened,
    unreadable,
    subQuantum,
    distinctContinuations: found.length,
  };
  if (unreadable > 0 && found.length > 0) {
    return done(
      null,
      "a form opens with this query but continues past the read bound — " +
        "its continuation cannot be read, so none is licensed",
      data,
    );
  }
  // Guard 2b: A SUB-QUANTUM CONTINUATION IS STILL A DISAGREEMENT.  Guard 2
  // refuses to VOICE a below-window continuation, and rightly — there is no
  // structure there to speak.  But dropping such a candidate from the
  // uniqueness tally silently converts "the corpus offers many continuations,
  // most of them unvoiceable" into "the corpus offers exactly one", and
  // guard 3 then passes VACUOUSLY on the sole survivor.  That is precisely
  // the failure guard 1 documents for unreadable continuations — suppressing
  // the disagreement is what manufactures the answer — so it is answered the
  // same way, and for the same reason.
  //
  // Measured on a 4,300-fact fixture of "what is the value of <i>?": the
  // query "what is the value of" drew candidates continuing " 0?", " 4?",
  // " 8?" (3 bytes, sub-quantum at W=4) and " 10?" (4 bytes).  The first
  // three were dropped, leaving one survivor, and the mechanism reported
  // "exactly one trained form" and voiced "the value of 10 is 20" — an
  // arbitrary pick from thousands of equally-good readings, with the
  // evidence of ambiguity discarded on the way.
  //
  // Note this can only ever cause SILENCE, never a different answer: it
  // withholds a completion the corpus does not uniquely license.
  if (subQuantum > 0 && found.length > 0) {
    return done(
      null,
      "other trained forms open with this query but continue below one " +
        "grouping window — the corpus offers competing readings, so no " +
        "single completion is licensed",
      data,
    );
  }
  // Guard 3: the corpus must agree on ONE continuation.
  if (found.length !== 1) {
    return done(
      null,
      found.length === 0
        ? "no trained form opens with this query and continues perceivably"
        : "trained forms open with this query but continue differently — " +
          "the corpus does not say which continuation is meant",
      data,
    );
  }
  return done(
    found[0],
    "one trained form opens with this query, and continues perceivably",
    data,
  );
}

// ── Pipeline mechanism ──────────────────────────────────────────────────────

export const prefixMechanism: PipelineMechanism = {
  name: "prefix",
  provenance: "prefix",
  async floor(ctx, query, pre, worthRunning) {
    // A stretch cut from a question is no opening left unfinished.
    if (pre.within !== undefined) return null;
    // One projection: the form is voiced whole, nothing is substituted.
    // INVESTMENT DISCIPLINE — the supplies below are a bounded √N window walk
    // and the response's memoised top-k resonance read, so neither is touched
    // until the bound can still beat the incumbent.
    if (!worthRunning(STEP)) return STEP;
    // A query with no room for a perceivable continuation inside the phrase
    // cap cannot clear guard 2, so it is not worth a single read.
    const cap = phraseCap(query.length, ctx.space.maxGroup);
    if (query.length === 0 || cap < query.length + ctx.space.maxGroup) {
      return null;
    }
    return STEP;
  },
  async run(ctx, query, pre) {
    // ONE SUPPLY PASS, not a two-tier `??`. The window index (exact,
    // content-addressed) and the response's memoised top-k (approximate) are
    // concatenated and the three guards decide ONCE over the union. A
    // first-then-fallback chain would let the APPROXIMATE tier override the
    // EXACT one (exact-vs-approximate.md): when formsOpenedBy finds two
    // continuations, guard 3 returns null and the fallback re-runs the guards
    // on resonance's top-k alone — which, seeing only one of the two forms,
    // would voice it. That is precisely the disagreement-suppression guard 3
    // exists to prevent, and it is the exact tier's ambiguity being washed away
    // by the approximate tier. Evaluating the union means a disagreement the
    // window index saw can never be hidden by what the ANN happens to rank. The
    // ANN read is the response's ONE memoised top-k (memoization.md), already
    // paid by recall's refusal path on the queries where this mechanism fires,
    // so reading it here is not a second index scan.
    const ids = [
      ...formsOpenedBy(ctx, query),
      ...(await pre.resonance()).map((h) => h.id),
    ];
    const completed = prefixCompletion(ctx, query, ids);
    if (completed === null) return [];
    return [{
      bytes: completed.form,
      // Every query byte is literally matched against the form, so there is
      // nothing to be humble about in the accounting.
      accounted: [[0, query.length]],
      moves: STEP,
      // The form itself, not what it leads to.
      reads: [],
      // NOT complete: the query is a proper PREFIX, so the form may carry more
      // past the remainder this voiced.
    }];
  },
};
