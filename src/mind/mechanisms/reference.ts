// mechanisms/reference.ts — Reference: read the question through the instances
// of its frame (Grounding IV).
//
// THE READING.  A stored form that aligns with the question as ONE structure
// with variable positions (`frameSlots`) is an INSTANCE of the question's frame.
// Each instance shows how ITS answer depends on what fills its slots: carry the
// asker's referents through that answer — its fillers replaced by the bytes the
// question holds in the same slots — and the instance PROPOSES the question's
// answer: `Run gcc hello.c` carries `main.c`.  The limit where the answer IS the
// filler is extraction (`The dog is named Rex.` → `Rex` reads `Clover`).  One
// that holds no filler carries nothing, and is the precedents' to say.
//
// THE LICENCE IS AGREEMENT ON THE OUTCOME.  The instances of one frame — the
// same variable positions, wherever chance shared bytes move a slot's border
// (`Darwin`/`Einstein` both end in `in`; `Poland` read against `England` keeps
// `land` in the template and still says `England`) — must ALL propose the same
// bytes, and at least AGREEMENT of them must exist: one instance cannot tell a
// carriage from a fact about its filler, and one breaking the pattern refuses
// all.  An answer that is a fact filed under its filler (`The place of birth of
// Peter Jackson is Wellington.`) is knowledge ABOUT that filler, a derivation,
// not a carriage: two such facts can agree by chance (test/76-reference-binding,
// Goodman 1955).
//
// THE PRECEDENTS, WHEN NO FRAME CARRIES.  Each part of the question is read by
// all the proposed forms that say it, and tells the answer most of them lead to,
// said verbatim: nothing is carried, so the frame's positions do not matter.  A
// question new to the memory recombines what many forms say, so none has to
// resemble it.  AGREEMENT or more on what most of the question tells is a
// derivation; anything less is silence (`bindPrecedent`), and the nearest form
// alone is recall's to say, under the law it holds (held.ts).
//
// WHAT KIND OF ACT THIS IS.  Recall refuses this shape and is right to:
// `licensedReading` demands that the corpus show the swap, because a
// SUBSTITUTION asserts equivalence ("these two spans mean the same").  A
// REFERENCE asserts POSITION — "this is the thing you named, where the corpus
// keeps one" — and the bytes come from the asker, so voicing them cannot
// fabricate corpus knowledge; what could is the relation claimed about them,
// which the licence withholds.

import type { MindContext } from "../types.js";
import type { FrameInstance, Projection } from "../match.js";
import { distinct, follow, substituteAll } from "../match.js";
import { resolve } from "../primitives.js";
import { heldWithin, leadsTo } from "../traverse.js";
import { offsetCanon } from "../align.js";
import { scaffoldSpans } from "../windows.js";
import { AGREEMENT, dominates, twoQuanta } from "../../geometry.js";
import { bytesEqual, concatBytes, indexOf } from "../../bytes.js";
import { argmaxBy } from "../choice.js";
import {
  clipped,
  restates,
  type Span,
  spanBytes,
  unexplainedSpans,
  unionSpans,
} from "../derivation.js";
import {
  explainsMost,
  indexedSpans,
  saysIn,
  windowIndex,
} from "../evidence.js";
import { STEP } from "../graph-search.js";
import type {
  MechanismResult,
  PipelineMechanism,
  Precomputed,
} from "../pipeline-mechanism.js";
import { rItem, rNode, traceFail } from "../trace.js";
import type { Scope } from "../rationale.js";

/** One frame is one set of variable positions: the same number of slots, each
 *  overlapping its counterpart.  Where a slot's borders fall is decided by
 *  bytes two forms share by chance, so the borders do not name the frame — the
 *  positions do. */
function sameFrame(a: FrameInstance, b: FrameInstance): boolean {
  return a.slots.length === b.slots.length &&
    a.slots.every((s, i) => {
      const o = b.slots[i];
      return s.gq[0] < o.gq[1] && o.gq[0] < s.gq[1];
    });
}

/** Voice the question's answer as the instances of its frame agree it is, or
 *  null when they do not. */
export async function bindReference(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<MechanismResult | null> {
  const t = ctx.trace?.enter("bindReference", [rItem(query, "query")]);
  const framed = await bindFrame(ctx, query, pre, t);
  if (typeof framed !== "string") return framed;
  // The frame carries nothing; the precedents may still answer.  They voice no
  // referent, so no frame refusal — all about voicing — bears on them.
  const precedent = await bindPrecedent(ctx, query, pre);
  if (precedent === null) return traceFail(t)(framed);
  t?.done(
    [rItem(precedent.bytes, "answer")],
    "reference — the precedents covering the question carry this answer, " +
      "which holds nothing they vary in",
  );
  return precedent;
}

/** The frame reading (see the file header): the answer, or why the frame
 *  licenses none. */
async function bindFrame(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
  t: Scope | undefined,
): Promise<MechanismResult | string> {
  const fail = (why: string): string => why;
  const W = ctx.space.maxGroup, asked = offsetCanon(ctx, query);

  // THE INSTANCES: forms that lead somewhere (an answer that aligns with the
  // question is no instance of what it asks), read as one structure whose
  // slots are all substitutions (an insertion or deletion has no occupant to
  // carry), sharing at least one window with the question (a frame with no
  // window in common is chance), and saying at least what varies in it does (a
  // frame that says less is another sentence).  Of those that agree, the frame
  // that says most of the question is its own.
  const says = saysIn(asked);
  const classes: FrameInstance[][] = [];
  for (const inst of await pre.frames()) {
    if (inst.slots.length === 0 || !ctx.store.hasNext(inst.id)) continue;
    if (inst.slots.some((s) => s.kind !== "substitution")) continue;
    if (!inst.matched.some(([a, b]) => b - a >= W)) continue;
    // THE FRAME MUST SAY AS MUCH AS WHAT VARIES IN IT, or this is a different
    // sentence that happens to align somewhere: `The capital of Peru is the city
    // of …` aligns with a sliver of `how do you say thank you in the language of
    // Nepal and …`.  Agreement says the instances agree, not that they are
    // instances of THIS question.
    // The frame is one thing, whatever stands in it: its runs are read closed.
    const shared = concatBytes(
      inst.matched.map(([a, b]) => asked.subarray(a, b)),
    );
    const varies = inst.slots.map(({ qs, qe }) => [qs, qe] as const);
    if (saysIn(shared)([[0, shared.length]]) < says(varies)) continue;
    const cls = classes.find((c) => sameFrame(c[0], inst));
    if (cls === undefined) classes.push([inst]);
    else cls.push(inst);
  }
  // On a tie the first class, in resonance order (determinism.md).
  const frame = argmaxBy(
    classes.filter((c) => c.length >= AGREEMENT),
    ([inst]) => says(inst.matched),
  )?.item;
  if (frame === undefined) {
    return fail(`no frame of ${AGREEMENT} instances — agreement needs them`);
  }

  let bound: Uint8Array | null = null;
  let identity = false;
  let voiced: Array<[number, number]> = [];
  let followed = 0;
  for (const inst of frame) {
    const fillers = inst.slots.map((s) => s.filler);
    const referents = inst.slots.map((s) => query.subarray(s.qs, s.qe));
    // A referent is the ASKER's, never the engine's own completed reply —
    // quoting one back would launder the engine's output into evidence.
    if (
      inst.slots.some((s) =>
        ctx.answeredSpans.some(([a, b]) => s.qs < b && a < s.qe)
      )
    ) return fail("a referent lies inside a completed reply — not the asker's");
    // Two slots holding the same bytes make the mapping ambiguous.
    if (!distinct(fillers) || !distinct(referents)) {
      return fail("two slots name the same bytes — the binding is ambiguous");
    }
    const to = await follow(ctx, inst.id, pre.content);
    if (to === null) {
      return fail("an instance of the frame leads nowhere");
    }
    const cont = to.bytes;
    if (inst.slots.some((s) => isFiledUnder(ctx, s.filler, cont))) {
      return fail("the frame's answer is a fact filed under its filler");
    }
    // What the answer carries of the asker: each voiced referent reaches one
    // window (below it, byte agreement is chance).
    const carried: Array<[number, number]> = [];
    for (const [i, s] of inst.slots.entries()) {
      if (indexOf(cont, fillers[i], 0) < 0) continue;
      if (s.qe - s.qs < W) {
        return fail("a voiced referent is shorter than one window");
      }
      carried.push([s.qs, s.qe]);
    }
    const bytes = substituteAll(
      cont,
      fillers.map((needle, i) => ({ needle, repl: referents[i] })),
    );
    if (bytes.length === 0) return fail("the binding produced nothing");
    if (bound !== null && !bytesEqual(bound, bytes)) {
      ctx.trace?.step(
        "referenceLicence",
        [rItem(bound, "proposed"), rNode(ctx, inst.id, "against")],
        [rItem(bytes, "proposed")],
        "refused — the frame's instances carry the asker's referents to " +
          "different answers",
      );
      return fail("the frame's instances propose different answers");
    }
    if (bound === null) {
      voiced = carried;
      followed = to.moves;
    }
    bound = bytes;
    if (referents.some((r) => bytesEqual(r, bytes))) identity = true;
  }
  // WHAT CARRIES NOTHING IS NO CARRIAGE: that two instances lead to it says
  // nothing of the forms that say as much of the question and lead elsewhere.
  // Said verbatim, it is the precedents', which are all heard.
  if (voiced.length === 0) {
    return fail("the frame's answer carries nothing of the asker's");
  }
  // Answering with the question is not answering — unless the instances agree
  // that the answer IS the asker's referent (an identity carriage).
  if (
    !identity && restates(query, bound!, 0, { equate: ctx.canon, proper: true })
  ) {
    return fail("the binding restates part of the question");
  }
  ctx.trace?.step(
    "bindReferent",
    frame.map((i) => rNode(ctx, i.id, "instance")),
    [rItem(bound!, "bound")],
    `${frame.length} instances of one frame carry the asker's referent(s) ` +
      `to the same answer`,
  );
  t?.done(
    [rItem(bound!, "answer")],
    "reference — the asker's referent(s) voiced through a frame whose " +
      "instances agree on the answer",
  );
  return {
    bytes: bound!,
    // WHAT THE ANSWER EXPLAINS: the frame it matched and the referents it
    // carries.  A slot the answer does not carry is not explained.
    accounted: [...frame[0].matched.filter(([s, e]) => e > s), ...voiced]
      .sort((a, b) => a[0] - b[0]),
    // One STEP per carried referent, plus the edges followed.
    moves: STEP * voiced.length + followed,
    // A CONSTRUCTED answer is complete: the walk must not take bytes the corpus
    // never said for a trained fact (`Run gcc main.c` leads nowhere).  The
    // asker's own referent read back is not constructed, and reasoning may go
    // on from it (`Rome` → its fact).
    complete: !identity,
  };
}

/** Whether an answer is told of what fills a slot of the form that leads to it:
 *  it holds the filler, or is a fact filed under it.  Below one window, a filler
 *  turning up in it is chance. */
function tellsOfFiller(
  ctx: MindContext,
  filler: Uint8Array,
  answer: Uint8Array,
): boolean {
  if (filler.length < ctx.space.maxGroup) return false;
  return indexOf(answer, filler, 0) >= 0 || isFiledUnder(ctx, filler, answer);
}

/** Whether what is stored as `filler` leads to `answer`. */
function isFiledUnder(
  ctx: MindContext,
  filler: Uint8Array,
  answer: Uint8Array,
): boolean {
  const f = resolve(ctx, filler), to = resolve(ctx, answer);
  return f !== null && to !== null &&
    leadsTo(ctx, f, to);
}

/** A form that shares with the question what is not frame: where, and how many
 *  times over that explains what it leaves of it. */
interface Precedent {
  inst: FrameInstance;
  said: readonly Span[];
  explains: number;
}

/** An answer, and the precedents that lead to it. */
interface Vote extends Projection {
  by: Precedent[];
}

/** What of the question is one answer's: what it accounts for, and, of that,
 *  what tells it. */
interface Parts {
  own: Span[];
  told: Span[];
}

/** WHAT OF THE QUESTION IS EACH ANSWER'S.  A byte is of the answer that most of
 *  what the precedents saying it explain leads to, and tells it where AGREEMENT
 *  of them do: a part is known best by who knows the question it stands in, not
 *  by how many share it.
 *  Said as much where the answers differ, it is an attribute any of them may
 *  have: it tells none, and none accounts for it. */
function readParts(votes: readonly Vote[], length: number): Parts[] {
  const readings = votes.map(({ by }) => {
    const weight = new Float64Array(length), depth = new Uint32Array(length);
    for (const { said, explains } of by) {
      for (const [a, b] of said) {
        for (let i = a; i < b; i++) {
          depth[i]++;
          weight[i] += explains;
        }
      }
    }
    return { weight, depth };
  });
  // Answer by answer, so that as much for one as for another adds up to a tie.
  const all = new Float64Array(length);
  for (const { weight } of readings) weight.forEach((of, i) => all[i] += of);
  return readings.map(({ weight, depth }) => {
    const own: Span[] = [], told: Span[] = [];
    weight.forEach((of, i) => {
      if (!dominates(of, all[i])) return;
      own.push([i, i + 1]);
      if (depth[i] >= AGREEMENT) told.push([i, i + 1]);
    });
    return { own: unionSpans(own), told: unionSpans(told) };
  });
}

/** THE PRECEDENT READING (see the file header).
 *
 *  A PRECEDENT is a proposed form that leads somewhere and shares a window with
 *  the question past its frame.  Scaffolding is nobody's evidence
 *  (commonality.md): `LEITE DE COCO FRASCO 500ML` shares `FRASCO … 500ML` with
 *  `CRISTAL FRASCO C/500ML` and none of what tells them apart.  A piece inherits
 *  its wholes' edges (`heldWithin`), so `ACAO` held in any question names a
 *  stranger's code: it is one only where it explains most of the question.  And
 *  one whose continuation is told of what it varies in ({@link tellsOfFiller})
 *  testifies of its own filler: it shows nothing, and takes nothing from the
 *  others.
 *
 *  THE EVIDENCE IS THE PARTS', NOT THE FORMS'.  A memory knows a thing by many
 *  forms, and a new question recombines what they say: no one of them has to
 *  resemble it.  So each part of the question is read by all that say it
 *  ({@link readParts}), each as loud as it explains the whole question, and
 *  tells the answer most of that leads to.  The parts whose forms lead to no
 *  one answer are shown to vary without deciding.
 *  This is where the more a memory holds, the more it answers.
 *
 *  THE ANSWER is the one most of what is told tells (`dominates`); without it,
 *  what varies evidently decides: silence.  It is no evidence as a whole unless
 *  what is its own explains most of the question, or the question writes most of
 *  AGREEMENT of its precedents (`2415: FILTRO DE AR` holds `FILTRO DE AR (R)`, and
 *  a code no form has).  A lone precedent shows nothing of what varies: `What is
 *  the capital of France?` says nothing about Peru.
 *
 *  WHAT IS SAID is their continuation, verbatim.
 *
 *  THE PRICE is the floor's shape, one binding and one edge followed; what
 *  neither is the answer's own nor stands in the nearest of its precedents stays
 *  unexplained and pays PASS per byte.  Every reading is credited with what one
 *  form says of the question: with all that so many say between them, whatever
 *  it decides, this one would outweigh whoever explains more.  It
 *  reads the inventory this mechanism already holds and the scaffolding the
 *  cover already read: no new search. */
async function bindPrecedent(
  ctx: MindContext,
  query: Uint8Array,
  pre: Precomputed,
): Promise<MechanismResult | null> {
  const W = ctx.space.maxGroup;
  const scaffold = scaffoldSpans(ctx, query);
  const telling = unexplainedSpans(query.length, scaffold);
  // A question that is all frame says nothing to be near of.
  if (telling.every(([s, e]) => e - s < W)) return null;
  const asked = offsetCanon(ctx, query);
  const votes: Vote[] = [];
  for (const inst of await pre.frames()) {
    if (inst.slots.length === 0 || !ctx.store.hasNext(inst.id)) continue;
    const said = clipped(inst.matched.filter(([a, b]) => b - a >= W), telling);
    if (
      said.length === 0 ||
      (!ctx.store.learntWhole(inst.id) &&
        !explainsMost(asked, inst.matched, scaffold))
    ) continue;
    const to = await follow(ctx, inst.id, pre.content);
    if (
      to === null ||
      inst.slots.some(({ filler }) => tellsOfFiller(ctx, filler, to.bytes))
    ) continue;
    const vote = votes.find((v) => bytesEqual(v.bytes, to.bytes));
    const precedent = {
      inst,
      said,
      explains: pre.held.explains(said, telling),
    };
    if (vote === undefined) votes.push({ ...to, by: [precedent] });
    else vote.by.push(precedent);
  }

  const refuse = (why: string): null => {
    ctx.trace?.step(
      "precedentLicence",
      votes.map((v) => rItem(v.bytes, `proposed by ${v.by.length}`)),
      [],
      `refused — ${why}`,
    );
    return null;
  };
  const parts = readParts(votes, query.length);
  const size = parts.map(({ told }) => spanBytes(told));
  const best = argmaxBy(size.keys(), (i) => size[i])?.item;
  if (best === undefined || size[best] < W) {
    return refuse(
      "no part of the question is said by two forms or more that mostly lead " +
        "to one answer",
    );
  }
  if (!dominates(size[best], size.reduce((sum, n) => sum + n, 0))) {
    return refuse("the parts of the question tell different answers");
  }
  const { own, told } = parts[best];
  const tells = ({ said }: Precedent) => clipped(said, told).length > 0;
  const winner = votes[best];
  const by = winner.by.filter(tells).map((p) => p.inst);
  const dissent = votes.filter((v) => v !== winner)
    .flatMap((v) => v.by.filter(tells).map((p) => p.inst));
  const written = (): FrameInstance[] => {
    const index = windowIndex(asked, W);
    return by.filter((inst) => {
      const form = offsetCanon(ctx, inst.bytes);
      return explainsMost(form, indexedSpans(form, index, W));
    });
  };
  if (
    !explainsMost(asked, own, scaffold) && written().length < AGREEMENT
  ) {
    return refuse(
      "what is the answer's own explains less than half of the question, " +
        "which writes most of none of its precedents",
    );
  }
  ctx.trace?.step(
    "bindPrecedent",
    [
      ...by.map((p) => rNode(ctx, p.id, "precedent")),
      ...dissent.map((p) => rNode(ctx, p.id, "dissent")),
    ],
    [rItem(winner.bytes, "bound")],
    `${by.length} of ${
      by.length + dissent.length
    } precedent(s) carry this answer`,
    undefined,
    {
      version: 1,
      votes: by.length,
      precedents: by.length + dissent.length,
      dissent: dissent.length,
    },
  );
  const nearest = argmaxBy(by, (p) => spanBytes(p.matched))!.item;
  return {
    bytes: winner.bytes,
    reads: by.map((p) => p.id),
    accounted: unionSpans([...own, ...nearest.matched]),
    // The precedent taken for the question, and the edges followed from it.
    moves: STEP + winner.moves,
  };
}

// ── Pipeline mechanism ──────────────────────────────────────────────────────

export const referenceMechanism: PipelineMechanism = {
  name: "reference",
  provenance: "reference",
  async floor(ctx, query, pre, worthRunning) {
    // The floor is exactly one binding plus one follow — the cheapest shape a
    // result can take.  INVESTMENT DISCIPLINE: when that already cannot beat
    // the incumbent, return it UNINVESTED rather than first-touching the shared
    // inventory (cast.ts and extraction.ts are the reference implementations).
    const bound = STEP + STEP;
    if (!worthRunning(bound)) return bound;
    // A frame needs a query long enough to hold one, and a slot needs at least
    // one window of its own beside it.
    if (query.length < twoQuanta(ctx.space.maxGroup)) return null;
    // A query the store holds outright is not a reference to anything — its own
    // edges answer it, and binding would re-derive what recall reads directly.
    // O(|query|) probes, already computed for this response.
    if (pre.queryResolved !== null) return null;
    // NO SCAFFOLDING GATE HERE, DELIBERATELY.  "Every stored window is a hub"
    // refuses a mechanism that grounds THROUGH those windows.  A reference
    // query's discriminative content is the SLOT — exactly the part the corpus
    // cannot attest — so the purest references there are read as all
    // scaffolding (test/76's byte-modality fixture: the frame's windows sit in
    // all three instances and the referents' in none).
    //
    // What holds this honest is not window rarity but the licence: AGREEMENT
    // instances of one frame, each leading somewhere, all proposing the same
    // answer byte for byte.
    return bound;
  },
  async run(ctx, query, pre) {
    const bound = await bindReference(ctx, query, pre);
    return bound === null ? [] : [bound];
  },
};
