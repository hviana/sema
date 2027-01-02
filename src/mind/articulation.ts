// articulation.ts — re-voice an answer in the asker's wording.
//
//   articulate — substitute answer forms with the asker's synonyms,
//                using concept (halo) resonance to match the voices.

import { Vec } from "../vec.js";
import { concatBytes, indexOf } from "../bytes.js";
import type { MindContext } from "./types.js";
import { recognise } from "./recognition.js";
import { leadsTo } from "./traverse.js";
import type { Span } from "./derivation.js";
import { offsetCanon } from "./align.js";
import { bestHaloMate } from "./match.js";
import { hubBound } from "./scale.js";
import { noLicence } from "./graph-search.js";
import { rItem, rNode, traceDerivation } from "./trace.js";

/** A form the asker wrote, with the company it keeps. */
interface Voice {
  halo: Vec;
  bytes: Uint8Array;
  node: number;
  at: Span;
}

/** Whether what the asker wrote already holds the form `id`. */
function holds(ctx: MindContext, voice: Voice, id: number): boolean {
  if (voice.node === id) return true;
  const form = ctx.store.bytesPrefix(id, voice.bytes.length + 1);
  return form.length <= voice.bytes.length &&
    indexOf(offsetCanon(ctx, voice.bytes), offsetCanon(ctx, form), 0) >= 0;
}

/** Whether two forms are what different things lead to, and nothing leads to
 *  both: one kind of answer, and two answers, not two names of one. */
function answerApart(ctx: MindContext, a: number, b: number): boolean {
  const bound = hubBound(ctx);
  const [to, too] = [a, b].map((id) => ctx.store.prevFirst(id, bound));
  return to.length > 0 && too.length > 0 && !to.some((c) => too.includes(c));
}

/** Where the asker's wording asks for the form `id`, which the answer writes as
 *  `form`: it leads to it, or to a fact that holds it, a fact said of it being no
 *  longer than `most`.
 *
 *  Halos measure company, and the strongest two forms can keep is to stand next to
 *  each other: a question and its answer co-occur in every episode that taught the
 *  pair, so company alone reads adjacency as synonymy, and voices `it hangs in
 *  madrid` as `where is it kept now`.  The edge the store kept tells the two apart:
 *  approximate proposes, exact decides (halo-sketch.md).  Read to the hub bound. */
function askings(
  ctx: MindContext,
  voices: readonly Voice[],
  id: number,
  form: Uint8Array,
  most: number,
): Span[] {
  const sought = offsetCanon(ctx, form), bound = hubBound(ctx);
  return voices.filter(({ node }) =>
    ctx.store.hasNext(node) &&
    ctx.store.nextFirst(node, bound).some((fact) =>
      fact === id ||
      indexOf(
          offsetCanon(ctx, ctx.store.bytesPrefix(fact, most)),
          sought,
          0,
        ) >= 0
    )
  ).map(({ at }) => at);
}

/** Re-voice an answer in the asker's own words.  For each recognised form
 *  in the answer, find a concept-sibling in the query (by halo resonance)
 *  and substitute the asker's wording.  The search's own cover mechanism
 *  splices the substitutes into the answer exactly where the forms sit.
 *  `through` is what the derivation said on its way to the answer. */
export async function articulate(
  ctx: MindContext,
  answer: Uint8Array,
  query: Uint8Array | null,
  through: readonly Uint8Array[] = [],
): Promise<Uint8Array> {
  if (!query || query.length < 2 || answer.length < 2) return answer;
  const store = ctx.store;
  const t = ctx.trace?.enter("articulate", [
    rItem(answer, "answer"),
    rItem(query, "query"),
  ]);
  const keep = (note: string): Uint8Array => {
    t?.done([rItem(answer, "answer")], note);
    return answer;
  };

  const voices: Voice[] = [], asked = recognise(ctx, query).sites;
  for (const s of asked) {
    // payload < 0 is a SINGLE-BYTE leaf (byte leaves occupy the implicit
    // negative id range −256…−1 — see store.ts).  A one-byte form's halo is
    // promiscuous (it keeps company with everything it ever neighboured), so
    // admitting it as a voice or a revoicing target lets e.g. the digit "4"
    // be "re-voiced" into an unrelated digit the query happens to contain.
    // Articulation therefore operates on multi-byte forms only.
    if (s.payload < 0) continue;
    const h = store.halo(s.payload);
    if (!h) continue;
    voices.push({
      halo: h,
      bytes: query.slice(s.start, s.end),
      node: s.payload,
      at: [s.start, s.end],
    });
  }
  if (voices.length === 0) {
    return keep("no asker concept to revoice — answer unchanged");
  }

  // What the answer, or a step to it, writes as the asker did is said already, and
  // what stands beside it is another.
  const said = [...through, answer].map((step) => offsetCanon(ctx, step));
  const mates = voices.filter((v) =>
    !said.some((step) => indexOf(step, offsetCanon(ctx, v.bytes), 0) >= 0)
  );
  const ans = recognise(ctx, answer);
  // What is written here, in the question or in the answer, leads to these.
  const told = new Set(
    [...new Set([...asked, ...ans.sites].map(({ payload }) => payload))]
      .filter((id) => id >= 0)
      .flatMap((id) => store.nextFirst(id, hubBound(ctx))),
  );
  const substitutions = new Map<number, Uint8Array>();
  for (const s of ans.sites) {
    // Same single-byte-leaf exclusion as the query loop above.
    if (s.payload < 0) continue;
    const h = store.halo(s.payload);
    if (!h) continue;
    // THE ASKER'S WORDING ALREADY HOLDING THE FORM is not a re-voicing of it:
    // splicing it in would add the asker's other words to the answer.  That is
    // what `contains` asks of the DAG, and the DAG can miss it — the fold cuts
    // `eva director` as `eva d|irector`, so `eva` is no structural child of it
    // — so the question is also asked of the bytes, under the response's
    // equivalence, as the asker's wording was read.
    if (voices.some((v) => holds(ctx, v, s.payload))) continue;
    // A form spanning the WHOLE answer is not a concept inside the answer to
    // revoice — substituting it discards the answer and emits the asker's own
    // words back, which is what a conversational store makes tempting: an
    // answer and the question it answers keep maximal company, so the whole
    // answer resonates with the whole query above any concept threshold.  Articulation
    // splices the asker's wording INTO an answer where the same concept
    // appears; when the "concept" is the entire answer there is nothing left
    // of it, and "where is it kept now" comes back in place of "it hangs in
    // madrid".  The contract is re-voicing, never replacement.
    //
    // It holds for N: an answer is as many facts as were asked for, and each of them
    // is such a whole, not only the one that spans it all.
    if (s.start === 0 && s.end === answer.length || told.has(s.payload)) {
      continue;
    }
    // A REVOICING IS A SUBSTITUTION, and a halo mate is only a proposal: a
    // father and his son keep the same company, and splicing the asker's
    // `Edward de Vere` over the answer's `John de Vere` made the father his own
    // son.  The corpus's minimal pairs decide (`bestHaloMate`).
    const form = answer.subarray(s.start, s.end);
    let asks: Span[] | null = null;
    const voice = bestHaloMate(
      ctx,
      h,
      mates,
      (v) => v.halo,
      (v) => [form, v.bytes],
      ({ at, node }) => {
        asks ??= askings(
          ctx,
          voices,
          s.payload,
          form,
          answer.length + query.length,
        );
        return asks.some(([a, b]) => a <= at[0] && at[1] <= b) ||
          leadsTo(ctx, s.payload, node) || answerApart(ctx, node, s.payload);
      },
    )?.item;
    if (voice === undefined) continue;
    substitutions.set(s.payload, voice.bytes);
  }
  if (substitutions.size === 0) {
    return keep("no answer form is a synonym of an asker concept");
  }
  ctx.trace?.step(
    "substitute",
    [...substitutions.keys()].map((n) => rNode(ctx, n, "answer-form")),
    [...substitutions.values()].map((b) => rItem(b, "asker-voice")),
    `revoice ${substitutions.size} answer form(s) in the asker's own words (synonym splice)`,
  );

  const voicedSites = ans.sites.filter((s) => substitutions.has(s.payload));
  const tArtCover = ctx.trace?.enter("cover", [
    ...voicedSites.map((s) =>
      rItem(answer.subarray(s.start, s.end), "form", s.payload, [
        s.start,
        s.end,
      ])
    ),
  ]);
  const solved = ctx.search.cover(
    answer.length,
    voicedSites,
    noLicence(),
    ans.leaves,
    substitutions,
    undefined,
    ctx.trace ? (steps) => traceDerivation(ctx, steps) : undefined,
  );
  const segs = solved && solved.segs;
  tArtCover?.done(
    segs === null
      ? []
      : segs.map((s) =>
        rItem(s.bytes, s.rec ? "voiced" : "kept", s.node, [s.i, s.j])
      ),
    segs === null
      ? "the revoiced cover did not compose"
      : "lightest derivation of the revoiced answer",
  );
  if (segs?.some((s) => s.rec)) {
    const result = concatBytes(segs.map((s) => s.bytes));
    t?.done(
      [rItem(
        result,
        "voiced",
        ctx.store.findLeaf(result.subarray(0, 1)) ?? undefined,
      )],
      "splice the asker's wording into the answer where the same concept appears",
    );
    return result;
  }
  return keep("the revoiced cover did not compose — answer unchanged");
}
