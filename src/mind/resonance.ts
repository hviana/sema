// resonance.ts — Pattern A: Resonance Search.
//
//   Address → Resonate → filter by Traverse/Read predicates → transform.
//   Used by bridge; pivotsOf and meaningOf (exact only).
import { rItem } from "./trace.js";

import { mutual } from "../kernel.js";
import { LifeMemo } from "../memo.js";
import { phraseCap } from "../geometry.js";
import { bytesEqual, concat2, concatBytes, indexOf, latin1 } from "../bytes.js";
import { learntAt, windowIds } from "./canonical.js";
import { clipped, spanBytes, unexplainedSpans } from "./derivation.js";
import { isWrittenAs } from "./align.js";
import { relationsIn } from "./relation.js";
import type { MindContext } from "./types.js";
import { gistOf, read, resolve } from "./primitives.js";
import { contentAt } from "./traverse.js";
import { hubBound } from "./scale.js";
import { cachedRead, walkCache } from "./holders.js";
import {
  type Junction,
  junctionContainers,
  junctionSynonyms,
} from "./junction.js";
import { thingsIn } from "./recognition.js";

// ── The bridge — the junction between two adjacent results ──────────────────
//
// A GRADED evidence ladder, exact before approximate (the same discipline as
// locate/alignGraded):
//
//   1. JUNCTION CONTAINERS by content-addressed identity.  Hash-consing means
//      "which learnt wholes ran L and R together?" is a DAG ascent, not a
//      similarity guess: any deposit containing L's bytes shares L's node (or
//      L's canonical-window ids — position-independent identities), so
//      climbing parents + containment links from L and R reaches every
//      container exactly, where resonance could rank it out of its top-k.
//
//   2. EDGE JUNCTIONS.  A continuation edge IS junction information: when a
//      learnt continuation of L contains R, the prefix before R is the learnt
//      glue ("what comes after L on the way to R"); symmetrically, a learnt
//      context of R that contains L yields its suffix after L.
//
//   3. SYNONYM JUNCTIONS.  The ascent of 1 for a halo sibling of L or R.
//
//   4. RESONANCE, the last resort: containment links absent or saturated, the
//      ANN may still surface a container.
//
// Selection among several junctions: the response guide (ctx._edgeGuide — the
// same disambiguator every projection uses) picks the container the question
// and it say most of one another (kernel.ts, `mutual`); ties prefer the SHORTEST
// interior (a junction should not insert unnecessary glue), then the lowest node
// id (deterministic, a property of the corpus, not the seed).  An EMPTY interior
// found by evidence is a confirmed adjacency — returned as such, never
// confused with a miss (null).

/** Rank junction candidates and return the best interior (see the module
 *  note above for the order), or null when there are none. */
function pickJunction(
  ctx: MindContext,
  cands: Junction[],
): Junction | null {
  if (cands.length === 0) return null;
  if (cands.length === 1) return cands[0];
  const guide = ctx._edgeGuide;
  const scored = cands.map((c) => {
    const content = guide === null ? null : contentAt(ctx, c.id);
    return {
      ...c,
      score: content === null ? 0 : mutual(guide!, content),
    };
  });
  scored.sort((a, b) =>
    b.score - a.score ||
    a.interior.length - b.interior.length ||
    learntAt(ctx, a.id) - learntAt(ctx, b.id)
  );
  return scored[0];
}

/** Tier 2: junctions learnt as EDGES.  A continuation of left that contains
 *  right carries the glue as its prefix; a context of right that contains
 *  left carries it as its suffix.  Fan-outs read through the store's LIMITed
 *  edge reads at the hub bound, like every edge walk. */
function junctionEdges(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
  maxContainer: number,
): Junction[] {
  const bound = hubBound(ctx);
  const out: Junction[] = [];
  const lId = resolve(ctx, left);
  if (lId !== null) {
    // A FULL √N page of continuations means the side is an edge hub: its
    // fan-out is non-discriminative for a junction (the same common-content
    // abstention as tier 1's containment gate), and reading √N capped
    // continuations per pair is exactly the cost a miss must not pay.
    // Below the page the list IS the full fan — read exactly.
    const nexts = ctx.store.nextFirst(lId, bound);
    if (nexts.length < bound) {
      const cache = walkCache(ctx);
      for (const n of nexts) {
        // Prefix-capped read (same phrase-scale discipline as tier 1): a
        // continuation longer than any admissible container cannot carry a
        // junction-sized glue — skipped without reconstructing it.
        const b = cachedRead(ctx, cache, n, maxContainer);
        if (b.length > maxContainer) continue;
        const ri = indexOf(b, right, 0);
        if (ri >= 0) out.push({ id: n, interior: b.subarray(0, ri) });
      }
    }
  }
  const rId = resolve(ctx, right);
  if (rId !== null) {
    const prevs = ctx.store.prevFirst(rId, bound);
    if (prevs.length < bound) {
      const cache = walkCache(ctx);
      for (const p of prevs) {
        const b = cachedRead(ctx, cache, p, maxContainer);
        if (b.length > maxContainer) continue;
        const li = indexOf(b, left, 0);
        if (li >= 0) {
          out.push({ id: p, interior: b.subarray(li + left.length) });
        }
      }
    }
  }
  return out;
}

/** Per-response memo of bridge results, keyed by the response's lifecycle
 *  object (ctx.climbMemo — created fresh by respond() and nulled after, so
 *  entries can never outlive the read-only window they are valid in).  The
 *  cover's connector pre-resolution asks for the same byte pair through up
 *  to eight (site, answer) combinations, and fusion/CAST re-ask pairs the
 *  cover already resolved — each unique (left, right, allowance) is walked
 *  once per response.  Outside a response (climbMemo null) nothing is
 *  memoised, preserving standalone behaviour. */
const bridgeMemo = new LifeMemo<Map<string, Uint8Array | null>>(() =>
  new Map()
);

/** The connector that belongs BETWEEN two adjacent results — the graded
 *  junction ladder described in the module note above.  Returns null when
 *  the graph holds no evidence that the two ever ran together. */
export async function bridge(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
  interiorAllowance?: number,
): Promise<Uint8Array | null> {
  if (left.length === 0 || right.length === 0) return null;

  let memo: Map<string, Uint8Array | null> | undefined;
  let memoKey: string | undefined;
  if (ctx.climbMemo !== null) {
    // Per guide: the pick among several junctions reads the question
    // (`pickJunction`), and a conversation's memos outlive one question.
    const life = ctx._edgeGuide ?? ctx.climbMemo;
    memo = bridgeMemo.of(life);
    // Keyed on bytes: `latin1` is injective where decoding is not, and the two
    // lengths keep the sides apart.
    memoKey = `${interiorAllowance ?? -1}:${left.length}:${right.length}:` +
      latin1(left) + latin1(right);
    const hit = memo.get(memoKey);
    if (hit !== undefined) return hit;
  }
  const result = await bridgeUncached(ctx, left, right, interiorAllowance);
  if (memo !== undefined && memoKey !== undefined) memo.set(memoKey, result);
  return result;
}

async function bridgeUncached(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
  interiorAllowance?: number,
): Promise<Uint8Array | null> {
  const joined = concat2(left, right);

  // The PHRASE-SCALE contract: a junction container is a learnt whole the
  // pair nearly exhausts.  By default the glue between the two sides may be
  // up to W (the perceptual quantum) times the content it joins; a caller
  // that KNOWS its interior legitimately carries more (the n-ary connector,
  // whose interior holds the intermediate answers themselves) passes its own
  // allowance.  This is what lets the identity walks read every candidate
  // with a hard byte cap instead of reconstructing corpus-sized deposits.
  const maxInterior = interiorAllowance ??
    phraseCap(left.length + right.length, ctx.space.maxGroup);
  const maxContainer = joined.length + maxInterior;

  // Tier 1 — junction containers, by content-addressed identity.
  const container = pickJunction(
    ctx,
    junctionContainers(ctx, left, right, maxContainer),
  );
  if (container !== null) {
    ctx.trace?.step(
      "bridge",
      [rItem(left, "left"), rItem(right, "right")],
      [rItem(container.interior, "connector", container.id)],
      "junction container — a learnt whole runs the two together (content-addressed ascent)",
    );
    return container.interior;
  }

  // Tier 2 — junctions learnt as edges.  An edge is not a containment: a
  // continuation of left holding right runs the two together with no learnt
  // whole holding both, so the containment ascent above cannot read it.
  const edge = pickJunction(
    ctx,
    junctionEdges(ctx, left, right, maxContainer),
  );
  if (edge !== null) {
    ctx.trace?.step(
      "bridge",
      [rItem(left, "left"), rItem(right, "right")],
      [rItem(edge.interior, "connector", edge.id)],
      "edge junction — a learnt continuation/context carries the glue between the two",
    );
    return edge.interior;
  }

  // Tier 3 — synonym junctions: the content-addressed container search
  // applied to halo siblings of left/right.  Container evidence is exact
  // (same DAG ascent as tier 1, with window-id-enhanced seeds); the
  // relaxation is only in which form occupies one side.
  const synonym = pickJunction(
    ctx,
    await junctionSynonyms(ctx, left, right, maxInterior),
  );
  if (synonym !== null) {
    ctx.trace?.step(
      "bridge",
      [rItem(left, "left"), rItem(right, "right")],
      [rItem(synonym.interior, "connector", synonym.id)],
      "synonym junction — a halo sibling of one answer runs together with the other in a learnt whole",
    );
    return synonym.interior;
  }

  // Tier 4 — resonance (approximate, last resort).
  const hits = await ctx.store.resonate(
    gistOf(ctx, joined),
    ctx.cfg.recallQueryK * 2,
  );
  const resonant = pickJunction(
    ctx,
    hits.flatMap((h): Junction[] => {
      // Same phrase-scale cap as the identity tiers: a hit longer than any
      // admissible container is skipped without reconstructing it.
      const f = read(ctx, h.id, maxContainer + 1);
      if (f.length > maxContainer) return [];
      if (f.length <= joined.length) return []; // no room for a connector
      const li = indexOf(f, left, 0);
      if (li < 0) return [];
      const ri = indexOf(f, right, li + left.length);
      if (ri < 0) return [];
      return [{ id: h.id, interior: f.subarray(li + left.length, ri) }];
    }),
  );
  if (resonant === null) return null;
  ctx.trace?.step(
    "bridge",
    [rItem(left, "left"), rItem(right, "right")],
    [rItem(resonant.interior, "connector", resonant.id)],
    "resonant container — found by whole-gist resonance (approximate fallback)",
  );
  return resonant.interior;
}

/** Join two spans with the learnt connector between them, when one exists —
 *  the composition step every out-of-search assembly (multi-topic fusion,
 *  CAST's substitution and comparison) shares.  A miss joins the pieces BARE
 *  and is never silent: it emits the same `bridgeMiss` trace step everywhere,
 *  so a degraded join is visible in the rationale regardless of which
 *  mechanism paid it.  (The in-search connector splice in graph-search.ts is
 *  the same concept inside the deduction, where the join is a costed rule.) */
export async function joinWithBridge(
  ctx: MindContext,
  left: Uint8Array,
  right: Uint8Array,
): Promise<Uint8Array> {
  const link = await bridge(ctx, left, right);
  if (link === null) {
    ctx.trace?.step(
      "bridgeMiss",
      [rItem(left, "left"), rItem(right, "right")],
      [],
      "no learnt connector resonated between these pieces — concatenated bare",
    );
    return concat2(left, right);
  }
  return concatBytes([left, link, right]);
}

/** The pivots a produced answer may bridge through, longest first: the
 *  UNCONSUMED learnt CONTEXTS (nodes bearing a continuation edge) that
 *  recognition reads in `answer` (content-addressed, every offset).
 *
 *  `voiced` carries the BYTES of the anchors the grounding mechanism declared
 *  it spoke for, and no candidate CONTAINED IN one of them may be pivoted
 *  through.  Node identity alone is too coarse a reading of "already spoken
 *  for": the same content is interned at several scales, so a strict fragment
 *  of a voiced anchor is a different id carrying no evidence the anchor did
 *  not already carry: "speare" leads into the biography a comparison naming
 *  "William Shakespeare" refused to voice (test/29 C2).  The rule is
 *  CONTAINMENT, not overlap: a term beside the analogs and part of NEITHER
 *  stays a candidate, and whether the walk steps through it is the naming
 *  rule's decision (reasoning.ts, evidence.md). */
export function pivotsOf(
  ctx: MindContext,
  answer: Uint8Array,
  consumed: ReadonlySet<number>,
  voiced: readonly Uint8Array[] = [],
): Array<{ id: number; span: [number, number] }> {
  // THE THINGS THE ANSWER HOLDS (`thingsIn`): the stored forms recognition
  // reads in it and in its canonical spelling, each a thing — learnt WHOLE by
  // a deposit, leading on — with the span where the answer holds it.  The one
  // reader the engine's derive-through reads too.  Exact decides: recognition
  // is content-addressed, so containment is the span itself, never a re-read.
  //
  // A PIVOT MUST BE A THING, NOT A PIECE OF ONE: `s=70`, the tail of
  // `latency_ms=70`, leads onto an unrelated record.  The separator is not
  // length but what the deposit RECORDED: `Paris` was learnt whole, `s=70` only
  // as a piece.
  //
  // NOR A PIECE OF WHAT WAS ALREADY SPOKEN FOR where it stands: `Lith` was learnt
  // whole, and in `The date of death of Danutė of Lithuania is 1424.` it is not
  // there.  The answer itself holds all it says, and is no thing it names.  Nor of
  // how it is told: `The Public` is nothing `The publication date of X is 1991.`
  // names.
  //
  // LONGEST FIRST, the corpus's order on a tie (recognition's, exact spelling
  // first): the span IS the thing's length.
  const things = thingsIn(ctx, answer);
  const spoken = things.filter(({ id, span: [s, e] }) =>
    consumed.has(id) && e - s < answer.length
  );
  const relations = relationsIn(ctx, answer);
  return things
    .filter((t) => !consumed.has(t.id))
    .filter(({ span: [s, e] }) =>
      !spoken.some(({ span: [a, b] }) => a <= s && e <= b) &&
      (e - s < ctx.space.maxGroup ||
        spanBytes(
            clipped([[s, e]], unexplainedSpans(answer.length, relations)),
          ) >=
          ctx.space.maxGroup)
    )
    .map((t, index) => ({ ...t, index }))
    .filter(({ span: [s, e] }) =>
      !voiced.some((v) => indexOf(v, answer.subarray(s, e), 0) >= 0)
    )
    .sort((a, b) =>
      (b.span[1] - b.span[0]) - (a.span[1] - a.span[0]) || a.index - b.index
    );
}

/** Which of the given labelled forms a span IS: the one it spells exactly, else
 *  the one it writes but for damage ({@link isWrittenAs}), where no two are
 *  written so.  What the memory holds is what it says and no other thing
 *  damaged.  null when it is none of them — the caller declines rather than
 *  guessing. */
export function meaningOf(
  ctx: MindContext,
  bytes: Uint8Array,
  anchors: ReadonlyArray<{ name: string; form: Uint8Array }>,
): string | null {
  const exact = anchors.find((a) => bytesEqual(bytes, a.form));
  const held = [...windowIds(ctx, bytes).keys()]
    .map((o): [number, number] => [o, o + ctx.space.maxGroup]);
  if (
    exact !== undefined || unexplainedSpans(bytes.length, held).length === 0
  ) return exact?.name ?? null;
  const meant = new Set(
    anchors.filter((a) => isWrittenAs(ctx, bytes, a.form)).map((a) => a.name),
  );
  return meant.size === 1 ? [...meant][0] : null;
}
