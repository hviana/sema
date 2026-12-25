// mechanisms/recall.ts — Recall by resonance (Grounding VI).
//
// The recall mechanism resonates the whole query's gist against the content
// index and grounds the learned form it holds: the question itself first, then
// the forms the response proposes, each under the one law (held.ts).

import { significanceBar } from "../../geometry.js";
import type { MindContext } from "../types.js";
import { read, resolve } from "../primitives.js";
import { hubBound } from "../traverse.js";
import { project, reverseContext } from "../match.js";
import { STEP } from "../graph-search.js";
import { restates } from "../derivation.js";
import type {
  MechanismResult,
  PipelineMechanism,
  Precomputed,
} from "../pipeline-mechanism.js";
import { rItem, rNode } from "../trace.js";

/** Recall the answer by resonating the whole query against the content index. */
export async function recallByResonance(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<MechanismResult[]> {
  const t = ctx.trace?.enter("recallByResonance", [
    rItem(query, "query"),
  ]);
  const nothing: Array<[number, number]> = [];
  const ground = (
    bytes: Uint8Array | null,
    note: string,
    accounted: Array<[number, number]>,
    moves: number,
    read?: number,
  ): MechanismResult[] => {
    t?.done(
      bytes === null
        ? []
        : [rItem(bytes, "answer", resolve(ctx, bytes) ?? undefined)],
      note,
    );
    return bytes === null || read === undefined
      ? []
      : [{ bytes, accounted, moves, reads: [read] }];
  };

  // 0. Exact self-match — content-addressed, deterministic.
  const qId = pre.queryResolved;
  if (qId !== null) {
    const rev = ctx.store.prevFirst(qId, hubBound(ctx));
    const g = reverseContext(ctx, qId, pre.content, rev);
    if (g !== null) {
      return ground(
        g,
        rev.length === 1
          ? "exact self-match — reverse recall to the sole predecessor"
          : "exact self-match — reverse recall to the best-resonating predecessor",
        nothing,
        STEP,
        qId,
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

  // 1. THE QUESTION WRITTEN DIFFERENTLY: an exchange its own opening leads to
  // (`spelled`), or a hit whose bytes are the question's, under its equivalence
  // or but for slips; the licence reads them (`licenceOfQuestion`, licence.ts).
  // One that only restates the question is read backwards: what followed the
  // same bytes elsewhere is no answer to them.
  const propose = significanceBar(ctx.store.D);
  const near = [
    ...pre.spelled(),
    ...whole.filter((h) => h.score >= propose).map((h) => h.id),
  ];
  for (const id of near) {
    const l = await pre.licenceOfQuestion(id);
    if (l === null) continue;
    const twin = restates(query, read(ctx, id), 0, {
      equate: ctx.canon,
      whole: true,
    });
    const g = twin
      ? reverseContext(ctx, id, pre.content)
      : await project(ctx, id, pre.content);
    if (g !== null) {
      return ground(
        g,
        pre.spelled().includes(id)
          ? "self-match — the question is a learnt exchange but for one local span (the context its own opening leads to)"
          : "self-match — the form is the question written differently",
        twin ? nothing : l.accounted,
        l.moves,
        id,
      );
    }
  }

  // 2. THE FORMS PROPOSED: the one that explains most of the question, the
  // climb's first point of attention, the nearest gist.  Votes and gists say
  // where to look, never that the question says it: a form answers when the
  // question HOLDS it (held.ts) and the corpus does not say it answers another
  // question.
  const proposed = await pre.proposed();
  let fullest: number | undefined;
  for (const id of pre.held.byExplained(proposed)) {
    const l = await pre.licence(id);
    // What only the question a stretch is cut from asks explains that one.
    if (l === null || (l.whole && !pre.held.asks(id, proposed))) continue;
    fullest = id;
    break;
  }
  const out: MechanismResult[] = [];
  for (
    const id of new Set([
      ...(fullest === undefined ? [] : [fullest]),
      ...proposed.slice(whole.length, whole.length + 1),
      top.id,
    ])
  ) {
    // What leads nowhere answers nothing.
    const g = await project(ctx, id, pre.content);
    const held = g && await pre.licence(id);
    if (!held) continue;
    out.push({
      bytes: g,
      accounted: held.accounted,
      moves: held.moves,
      reads: [id],
    });
    ctx.trace?.step(
      "heldForm",
      [rNode(ctx, id, "form")],
      [rItem(g, "continuation")],
      held.note,
    );
  }
  t?.done(
    out.map((r) => rItem(r.bytes, "proposed")),
    out.length > 0
      ? "the forms the question holds, each with what it leads to"
      : "no proposed form is held by the question",
  );
  return out;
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
    // What it voices is a stored continuation: nothing of it is withheld.
    return (await recallByResonance(ctx, query, pre))
      .map((r) => ({ ...r, used: new Set<number>() }));
  },
};
