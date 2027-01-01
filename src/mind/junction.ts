// junction.ts — content-addressed junction search (bridge Tier 1).
//
// "Which learnt wholes ran L and R together?" answered by DAG ascent, not a
// similarity guess: hash-consing means any deposit containing L's bytes shares
// L's node (or L's canonical-window ids — position-independent identities), so
// climbing parents + containment links from L's and R's seeds reaches every
// container that literally holds L-then-R.  A resonance seed (the gist of the
// bare concatenation — an object never learnt) could rank the true container
// out of its top-k; the ascent cannot.
//
// BOTH the bridge (a connector between two adjacent ANSWER pieces) and
// cross-region attention (the joint CONTEXT of two non-adjacent QUERY regions)
// ascend by this one bounded walk.

import type { Hit } from "../store.js";
import type { MindContext } from "./types.js";
import { haloSiblings } from "./match.js";
import { holdersFrom } from "./holders.js";
import { hubBound, readAllowance } from "./scale.js";
import { indexOf } from "../bytes.js";
import { seedsOf } from "./traverse.js";
import { read, resolve } from "./primitives.js";
import { substitutionGrade } from "./substitution.js";

export interface Junction {
  /** The node whose learnt bytes evidence this junction (a container form,
   *  a continuation, or a context). */
  id: number;
  /** The bytes that belong between left and right. */
  interior: Uint8Array;
}

/** Which relaxation produced a {@link SynonymJunction}: one side replaced by
 *  a distributional halo sibling — the rung of the graded ladder below exact
 *  DAG containment (see {@link junctionSynonyms}). */
export type SynonymJunctionTier = "single-synonym" | "double-synonym";

export interface SynonymJunction extends Junction {
  tier: SynonymJunctionTier;
  /** The substituted sibling's score. */
  confidence: number;
  /** The two sides as the container spells them. */
  sides: [Uint8Array, Uint8Array];
}

/** The exact node ids and halo siblings resolved for one junction call's two
 *  sides — computed ONCE and reused by every ladder rung that needs them
 *  (junctionSynonyms' two rungs, and the structural-resonance tier beyond
 *  it).  A failed synonym junction means only "no common DAG container was
 *  proven" — it does NOT mean the loaded siblings stop being useful. */
export interface JunctionSynonymSides {
  leftId: number | null;
  rightId: number | null;
  leftSiblings: Hit[];
  rightSiblings: Hit[];
}

/** Resolve `left`/`right` to their exact node ids (when known) and load each
 *  resolved side's halo siblings once — deterministic (haloSiblings already
 *  ranks nearest-first) and shared by every ladder rung that consults
 *  siblings, so no ladder rung repeats a halo ANN query the previous one
 *  already paid for. */
export async function loadJunctionSynonymSides(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
): Promise<JunctionSynonymSides> {
  const leftId = resolve(ctx, left);
  const rightId = resolve(ctx, right);
  const leftSiblings = leftId !== null ? await haloSiblings(ctx, leftId) : [];
  const rightSiblings = rightId !== null
    ? await haloSiblings(ctx, rightId)
    : [];
  return { leftId, rightId, leftSiblings, rightSiblings };
}

/** One EQUIVALENCE VARIANT of a pair: one side (or both) replaced by an
 *  attested halo sibling.  Its confidence is the weaker replaced side's score. */
export interface PairVariant {
  kind: "left-synonym" | "right-synonym" | "double-synonym";
  confidence: number;
  leftId?: number;
  rightId?: number;
}

const VARIANT_ORDER: Record<PairVariant["kind"], number> = {
  "left-synonym": 0,
  "right-synonym": 1,
  "double-synonym": 2,
};

/** THE EQUIVALENCE VARIANTS of a pair — the one enumeration every reader of
 *  "the pair up to attested synonyms" takes (the synonym junctions, the
 *  structural-resonance composition): each side replaced by a halo sibling,
 *  and, with `double`, both.  Ordered by confidence, then kind (left, right,
 *  double), then the order the siblings came in.  Cost-free: no
 *  sibling is read here. */
export function pairVariants(
  sides: JunctionSynonymSides,
  double: boolean,
): PairVariant[] {
  const out: PairVariant[] = [];
  for (const l of sides.leftSiblings) {
    out.push({ kind: "left-synonym", confidence: l.score, leftId: l.id });
  }
  for (const r of sides.rightSiblings) {
    out.push({ kind: "right-synonym", confidence: r.score, rightId: r.id });
  }
  if (double) {
    for (const l of sides.leftSiblings) {
      for (const r of sides.rightSiblings) {
        out.push({
          kind: "double-synonym",
          confidence: Math.min(l.score, r.score),
          leftId: l.id,
          rightId: r.id,
        });
      }
    }
  }
  return out.sort((a, b) =>
    b.confidence - a.confidence ||
    VARIANT_ORDER[a.kind] - VARIANT_ORDER[b.kind]
  );
}

/** THE PAIR UP TO LICENSED EQUIVALENCES — {@link pairVariants} with every
 *  replaced side put to the corpus (substitution.ts): a sibling's
 *  company proposes it, and a stored minimal pair that leads elsewhere refuses
 *  it, and of a side's licensed siblings only those of the strongest grade
 *  stand (`substitutionGrade`: shown in context before company alone).  A
 *  sibling whose bytes exceed `maxBytes` is not phrase-sized and is dropped. */
export function licensedVariants(
  ctx: MindContext,
  sides: JunctionSynonymSides,
  left: Uint8Array,
  right: Uint8Array,
  double: boolean,
  maxBytes: number,
): PairVariant[] {
  // One grade per sibling and side; each side keeps its strongest grade only
  // (a sibling the corpus SHOWS outranks one standing on company alone).
  const grades = (hits: Hit[], side: Uint8Array): Map<number, number> => {
    const g = new Map<number, number>();
    for (const h of hits) {
      const b = read(ctx, h.id, maxBytes + 1);
      g.set(
        h.id,
        b.length > 0 && b.length <= maxBytes
          ? substitutionGrade(ctx, b, side, h.score)
          : 0,
      );
    }
    const top = Math.max(0, ...g.values());
    for (const [id, v] of g) if (v < top || v === 0) g.delete(id);
    return g;
  };
  const L = grades(sides.leftSiblings, left);
  const R = grades(sides.rightSiblings, right);
  return pairVariants(sides, double).filter((v) =>
    (v.leftId === undefined || L.has(v.leftId)) &&
    (v.rightId === undefined || R.has(v.rightId))
  );
}

/** Tier 1: every learnt whole that literally contains left-then-right.
 *
 *  A container holds both sides, so it holds the window of the two that singles
 *  them out, and the ascent starts there ({@link seedsOf}).  The byte check
 *  decides.
 *
 *  BOUNDED at corpus scale by two disciplines (saturation.md):
 *   • PHRASE-SCALE READS — a junction container is by contract a whole the
 *     pair nearly exhausts (glue from a period to a phrase), so every form is
 *     read to `maxContainer + 1` bytes, and one longer is none.
 *   • THE NET — at most `max(√N, W²)` forms are read, the oldest that hold that
 *     window.  A pair whose every window is commoner abstains here and falls
 *     through to the resonance tier (the climb's own saturation semantics).
 *     √N containers decide. */
export function junctionContainers(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
  maxContainer: number,
  /** ORDER-FREE containment: also accept containers holding right-then-left.
   *  A junction is evidence that the two forms were LEARNT TOGETHER; which
   *  one the query happened to mention first is a fact about the query, not
   *  about the learnt whole.  Only the byte-containment test gains a second
   *  probe. */
  unordered = false,
  /** Shared net — a TIER's, not each walk's, when one tier issues several
   *  walks (synonym junctions try up to 2·haloQueryK siblings; without a shared
   *  budget each sibling would spend its own). */
  budget: { n: number } = { n: readAllowance(ctx) },
): Junction[] {
  const joinedLength = left.length + right.length;
  const seeds = seedsOf(ctx, [left, right]);
  if (seeds.length === 0) return [];
  if (ctx.meter) ctx.meter.junctionWalks++;
  const { found, exhausted } = holdersFrom(
    ctx,
    seeds.map(({ id }) => id),
    (bytes, x): Junction | null => {
      const f = bytes();
      if (f.length > maxContainer) return null;
      if (unordered) {
        // Order-free containment does NOT require disjoint occurrences: two
        // grid-aligned fragments of the same whole legitimately OVERLAP inside
        // it, and both being literal substrings is the evidence.  The
        // container must be a STRICT super-form of each side.
        const li = indexOf(f, left, 0);
        const ri = li >= 0 ? indexOf(f, right, 0) : -1;
        if (
          li < 0 || ri < 0 || f.length <= Math.max(left.length, right.length)
        ) {
          return null;
        }
        const lo = Math.min(li + left.length, ri + right.length);
        const hi = Math.max(li, ri);
        return {
          id: x,
          interior: lo < hi ? f.subarray(lo, hi) : f.subarray(0, 0),
        };
      }
      if (f.length <= joinedLength) return null;
      const li = indexOf(f, left, 0);
      if (li < 0) return null;
      const ri = indexOf(f, right, li + left.length);
      return ri < 0
        ? null
        : { id: x, interior: f.subarray(li + left.length, ri) };
    },
    {
      maxBytes: maxContainer,
      budget,
      spans: seeds,
      limit: hubBound(ctx),
    },
  );
  if (exhausted && ctx.meter) ctx.meter.junctionBudgetExhausted++;
  return found;
}

/** SYNONYM JUNCTIONS — the container ascent applied to halo siblings of left
 *  and right: one side replaced first, both only where no single one is held.
 *  When a distributional synonym of one form participates in a learnt whole
 *  with the other form, the container between the synonym and the other side is
 *  valid evidence for the original pair.  The container evidence is exact (the same
 *  content-addressed ascent); the relaxation is only in which form occupies one side — a
 *  distributional sibling rather than the exact form.
 *
 *  ONE expansion budget is shared by every sibling walk of a rung, so its cost
 *  is bounded (`readAllowance` forms) however many siblings are tried.  A
 *  sibling whose bytes exceed `maxInterior` is skipped (it cannot be
 *  junction-sized). */
export async function junctionSynonyms(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
  maxInterior: number,
  unordered = false,
  sides?: JunctionSynonymSides,
  sharedBudget?: { n: number },
): Promise<SynonymJunction[]> {
  const s = sides ?? await loadJunctionSynonymSides(ctx, left, right);
  if (s.leftId === null && s.rightId === null) return [];

  // ── Single-synonym — one side replaced by a halo sibling ─────────────────
  // ONE shared expansion budget across BOTH directions.
  const singleBudget = sharedBudget ??
    { n: readAllowance(ctx) };
  const singleOut = new Map<number, SynonymJunction>();
  const keepBest = (
    map: Map<number, SynonymJunction>,
    j: Junction,
    tier: SynonymJunctionTier,
    confidence: number,
    sides: [Uint8Array, Uint8Array],
  ) => {
    const prev = map.get(j.id);
    if (prev === undefined || confidence > prev.confidence) {
      map.set(j.id, { ...j, tier, confidence, sides });
    }
  };

  const variants = licensedVariants(ctx, s, left, right, true, maxInterior);
  for (const v of variants) {
    if (v.kind === "double-synonym") continue;
    const sib = v.leftId ?? v.rightId!;
    const sibBytes = read(ctx, sib, maxInterior + 1);
    const onLeft = v.leftId !== undefined;
    const [l, r] = onLeft ? [sibBytes, right] : [left, sibBytes];
    const containers = junctionContainers(
      ctx,
      l,
      r,
      l.length + r.length + maxInterior,
      unordered,
      singleBudget,
    );
    for (const c of containers) {
      keepBest(singleOut, c, "single-synonym", v.confidence, [l, r]);
    }
  }

  if (singleOut.size > 0) return [...singleOut.values()];

  // ── Double-synonym — BOTH sides replaced, each by a licensed equivalent,
  // tried only when no single replacement found a container: two
  // substitutions, so it ranks below one (its confidence is the weaker side's).
  // At most haloQueryK pairs, one fresh shared budget for the tier.
  const doubleOut = new Map<number, SynonymJunction>();
  const budget = sharedBudget ??
    { n: readAllowance(ctx) };
  let tries = 0;
  for (const v of variants) {
    if (v.kind !== "double-synonym") continue;
    if (tries++ >= ctx.cfg.haloQueryK) break;
    const l = read(ctx, v.leftId!, maxInterior + 1);
    const r = read(ctx, v.rightId!, maxInterior + 1);
    const containers = junctionContainers(
      ctx,
      l,
      r,
      l.length + r.length + maxInterior,
      unordered,
      budget,
    );
    for (const c of containers) {
      keepBest(doubleOut, c, "double-synonym", v.confidence, [l, r]);
    }
  }
  return [...doubleOut.values()];
}
