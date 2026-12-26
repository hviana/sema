// convergence.ts — where several things of a question arrive together.

import { AGREEMENT, cohortFrame, instanceCap, phraseCap } from "../geometry.js";
import {
  type AnswerFrame,
  answerFrameOf,
  answerIn,
  frameKey,
  refutes,
  restatedSpelling,
  satisfies,
  Spellings,
  type Step,
  stepAt,
} from "./steps.js";
import { HeldByAll, pathToFact, replayOf } from "./paths.js";
import {
  bookInstance,
  instanceBook,
  instanceProposals,
  type InstanceReading,
} from "./instances.js";
import { LifeMemo, RECORD_BYTES, recordBytes } from "../memo.js";
import type { MindContext } from "./types.js";
import type { WindowIndex } from "./evidence.js";
import { derivedTable, getStructCache } from "./traverse.js";
import { bytesEqual, bytesKey, indexOf } from "../bytes.js";
import { decodeText } from "./rationale.js";
import { endsOfAll, innerRunOfAll, offsetCanon, sharedRuns } from "./align.js";
import { hubBound, readAllowance } from "./scale.js";
import { maskSpans } from "./derivation.js";
import { rNode } from "./trace.js";
import { read } from "./primitives.js";
import { siblingInstances } from "./windows.js";
import { slotEntity, thingIn } from "./entities.js";

/** One CONVERGENCE read off instances of a question about TWO things: the
 *  derivation each thing takes, both ending at the entity the instance is
 *  answered with (`Who is both the mother of A and the spouse of B?` →
 *  `The answer is M.`: `· mother` from A, `· spouse` from B, both to M). */
export interface Convergence {
  by: number[];
  steps: [Step[], Step[]];
  answers: [AnswerFrame, AnswerFrame];
  /** The question's bytes the convergence explains: what EVERY instance that
   *  spells it shares with the question — the frame and the run that parts
   *  the two things — and the question's two things.  Nothing else. */
  explains: Array<[number, number]>;
  /** Per instance, as read, before they are intersected. */
  shared?: Uint8Array[];
  /** The facts EVERY instance's meeting entity holds (one of them, where an
   *  instance met at several), spelled with the entity cut out. */
  cond?: Map<string, Step>;
  /** The ledger `cond` is read from. */
  held?: HeldByAll;
}

/** The two things a question names around its frame — and the convergences
 *  two instances of that frame agree on — or null. */
export interface ConvergenceReading {
  x: [{ span: [number, number]; id: number }, {
    span: [number, number];
    id: number;
  }];
  frames: Convergence[];
}

const convergenceMemo = new LifeMemo<ConvergenceReading | null>();

/** A question that names two things around one frame (`Who is both the
 *  mother of · and the spouse of ·?`) is read the way a one-slot question is
 *  read off its co-instances (`relationFrames`), with the slot parted where
 *  the two forms share a run (` and the spouse of `): each side holds a thing
 *  (`slotEntity`), and an instance whose continuation holds an entity both
 *  its things reach — each by a derivation of its own (`pathTo`) — shows the
 *  frame's CONVERGENCE.  Two instances spelling the same pair of derivations
 *  agree, the agreement every relation read off instances needs.  The
 *  proposals are the consensus climb's points, read once per question. */
export function convergenceOf(ctx: MindContext): ConvergenceReading | null {
  const whole = ctx._edgeAsked;
  if (whole === null || whole.points === undefined) return null;
  const hit = convergenceMemo.peek(whole);
  if (hit !== undefined && !ctx.trace) return hit;
  const out = readConvergence(ctx, whole);
  convergenceMemo.put(whole, out);
  return out;
}

const slotsKept = derivedTable<
  string,
  { span: [number, number]; id: number } | null
>(() => RECORD_BYTES);

const convergesKept = derivedTable<string, Array<[Arrival, Arrival]>>((ps) =>
  ps.reduce(
    (a, [x, y]) =>
      a + recordBytes(x.steps.length) + recordBytes(y.steps.length),
    RECORD_BYTES,
  )
);

function readConvergence(
  ctx: MindContext,
  whole: { bytes: Uint8Array; index: WindowIndex; points?: readonly number[] },
): ConvergenceReading | null {
  const W = ctx.space.maxGroup;
  const Q = whole.bytes;
  const formCap = instanceCap(Q.length);
  const allowance = readAllowance(ctx);
  const cache = getStructCache(ctx);
  const proposals = instanceProposals(ctx, whole, allowance, cache);
  // What a slot holds, by its span — the question's read once per question,
  // a form's once per session (it does not depend on the question).
  const slots = slotsKept(ctx), converges = convergesKept(ctx);
  const held = new Map<string, ReturnType<typeof slotEntity>>();
  // Each side holds a thing LEARNT WHOLE (`entitiesIn`'s law): a word of the
  // frame (` mother`, `-law?`) holds continuations by inheritance and no
  // company of its own, and a slot that parts on it holds one thing, not two.
  const entity = (
    q: number | null,
    raw: Uint8Array,
    s0: number,
    e0: number,
  ) => {
    const k = `${q ?? "Q"}:${s0}:${e0}`;
    const store = q === null ? held : slots ?? held;
    if (!store.has(k)) {
      const e = slotEntity(ctx, raw, s0, e0, q !== null);
      store.set(k, e !== null && ctx.store.learntWhole(e.id) ? e : null);
    }
    return store.get(k)!;
  };
  const things = new Map<string, ConvergenceReading["x"] | null>();
  // The question's two things, parted where an instance's frame and run say.
  const askedAt = (key: string): ConvergenceReading["x"] | null => {
    if (!things.has(key)) {
      const [o, cl, qa, len] = key.split(":").map(Number);
      const q1 = entity(null, Q, o, o + qa);
      const q2 = entity(null, Q, o + qa + len, Q.length - cl);
      things.set(key, q1 && q2 && q1.id !== q2.id ? [q1, q2] : null);
    }
    return things.get(key)!;
  };
  const spelled = new Spellings<Convergence>();
  const candidates: Array<{
    q: number;
    raw: Uint8Array;
    e1: { span: [number, number]; id: number };
    e2: { span: [number, number]; id: number };
    key: string;
    /** The question's partings at the slots' other shared runs. */
    alts: string[];
    f: Uint8Array;
  }> = [];
  // An answer's length is the corpus's: only its opening is read.
  const mostOf = phraseCap(Q.length, W);
  // Set by `spellShown` (a closure), so not narrowed here.
  let x = null as ConvergenceReading["x"] | null;
  // The forms are the ones `relationFrames` read as instances of this
  // question: their bytes are on the question's book.
  const book = instanceBook(whole);
  // The forms that share the question's frame, each with the runs its slot
  // shares with the question's.
  const forms: Array<{
    q: number;
    r: InstanceReading;
    co: { spans: Array<[number, number]>; open: number; close: number };
    runs: Array<[number, number, number]>;
  }> = [];
  let shownFrame: Array<[number, number]> | null = null;
  const gather = (q: number): void => {
    const read_ = bookInstance(ctx, book, q, formCap, whole);
    if (read_ === null) return;
    const { r, co } = read_;
    const form = offsetCanon(ctx, r.raw);
    const fs = form.subarray(co.open, form.length - co.close);
    const qs = Q.subarray(co.open, Q.length - co.close);
    const runs = sharedRuns(fs, qs, W);
    if (runs.length === 0) return;
    forms.push({ q, r, co, runs });
    shownFrame ??= co.spans;
  };
  for (const q of proposals) gather(q);
  // ONE REGION VOTES FOR ONE CONTEXT, so the points hold a draw of the
  // frame's instances: the frame an instance has shown reads its siblings, as
  // the one-thing reading does (`siblingInstances`).
  if (shownFrame !== null) {
    for (const q of siblingInstances(ctx, Q, shownFrame, allowance)) {
      if (proposals.includes(q)) continue;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      gather(q);
    }
  }
  // THE COHORT PARTS THE SLOT (commonality.md): a byte of the question is
  // frame where more than AGREEMENT of the forms share it and they are most of
  // the forms read — CAST's cut, over this cohort.  A form's names sharing
  // letters with the question's (`Juliana Ashcombe and …` against
  // `Cedric Ashcombe and …`) is one form's coincidence, not the frame.
  const depth = new Uint16Array(Q.length);
  for (const f of forms) {
    const cover = new Uint8Array(Q.length);
    for (const [, qa, len] of f.runs) {
      cover.fill(1, f.co.open + qa, f.co.open + qa + len);
    }
    for (let i = 0; i < Q.length; i++) depth[i] += cover[i];
  }
  const isFrame = (i: number): boolean => cohortFrame(depth[i], forms.length);
  const consider = (form: (typeof forms)[number]): void => {
    const { q, r, co } = form;
    const raw = r.raw;
    // Each shared run parts the slot only where the cohort's frame lies: its
    // longest frame segment, at least one window, is where it parts.
    const runs = form.runs.flatMap(
      ([fa, qa, len]): Array<[number, number, number]> => {
        let best: [number, number, number] | null = null;
        for (let i = 0; i < len;) {
          if (!isFrame(co.open + qa + i)) {
            i++;
            continue;
          }
          let j = i;
          while (j < len && isFrame(co.open + qa + j)) j++;
          if (j - i >= W && (best === null || j - i > best[2])) {
            best = [fa + i, qa + i, j - i];
          }
          i = j;
        }
        return best === null ? [] : [best];
      },
    ).sort((a, b) => b[2] - a[2] || a[1] - b[1]);
    if (runs.length === 0) return;
    const [fa, qa, len] = runs[0];
    // What the instance shows comes first: its things, and the derivation
    // each takes to its answer.  Only an instance that shows a convergence
    // makes the question's own things worth reading.
    // The thing the slot opens with is the one the one-thing reading found
    // there, when it read this form for this question.
    const known = r.filler != null && r.filler.span[1] < co.open + fa + W &&
        ctx.store.learntWhole(r.filler.id)
      ? { id: r.filler.id, span: r.filler.span }
      : undefined;
    const e1 = known ?? entity(q, raw, co.open, co.open + fa);
    if (e1 === null) return;
    const e2 = entity(q, raw, co.open + fa + len, raw.length - co.close);
    if (e2 === null || e1.id === e2.id) return;
    const at = (b: number, n: number) => `${co.open}:${co.close}:${b}:${n}`;
    const key = at(qa, len);
    const alts = runs.slice(1).map(([, b, n]) => at(b, n));
    for (const f of ctx.store.nextFirst(q, W)) {
      candidates.push({ q, raw, e1, e2, key, alts, f: read(ctx, f, mostOf) });
    }
  };
  for (const form of forms) consider(form);
  const cohort: Array<{
    c: (typeof candidates)[number];
    answers: Piece[];
    shown: Array<[Arrival, Arrival]>;
  }> = [];
  // Spells what one instance shows, at the question's own things.
  const spellShown = (
    c: (typeof candidates)[number],
    shown: Array<[Arrival, Arrival]>,
  ): void => {
    if (shown.length === 0) return;
    let asked = askedAt(c.key);
    for (const k of c.alts) {
      if (asked !== null) break;
      asked = askedAt(k);
      if (asked !== null) c.key = k;
    }
    if (asked === null) return;
    if (c.e1.id === asked[0].id && c.e2.id === asked[1].id) return;
    // Forms part the slot where their names happen to share letters
    // (`Rains and ` against `Evans and `); the question's things are what
    // the instances are about, whichever parting read them.
    const about = `${asked[0].id}:${asked[1].id}`;
    for (const [a, b] of shown) {
      const k = about + "|" +
        [a, b].map(({ steps, frame }) =>
          bytesKey(...steps.flatMap((t) => [t.prefix, t.suffix])) + "\u0003" +
          frameKey(frame)
        ).join("\u0002");
      const [o, cl, qa, len] = c.key.split(":").map(Number);
      const mask = new Uint8Array(Q.length);
      for (
        const [s0, e0] of [[0, o], [Q.length - cl, Q.length], [
          o + qa,
          o + qa + len,
        ]]
      ) mask.fill(1, s0, e0);
      const fresh = !spelled.all.get(k)?.by.includes(c.q);
      const cv = spelled.spell(k, c.q, () => ({
        by: [],
        steps: [a.steps, b.steps],
        answers: [a.frame, b.frame],
        explains: [],
        shared: [],
        held: new HeldByAll(ctx),
      }));
      if (fresh) cv.shared!.push(mask);
      cv.held!.add(c.q, thingIn(ctx, a.name));
      x ??= asked;
    }
  };
  // WHAT AN INSTANCE ANSWERS is what its continuation holds beyond the frame
  // every instance's continuation shares (`The answer is ` … `.`) — the filler
  // of the answers, read as a co-instance's is: frame shared, filler differs.
  // Where they close alike by chance too (`…way.`, `…bury.`), the fact an
  // answer is found in says where it ends (`pieceIn`).  One that is itself a
  // fact (`Konrad Fenwick is Ignatius Fenwick.`) holds more than one thing: the
  // run every instance's answer holds inside it too (` is `) parts it into
  // pieces, as a shared run parts a slot.
  const [open, close] = candidates.length < AGREEMENT
    ? [0, Infinity]
    : endsOfAll(candidates.map(({ f }) => f));
  const from = open < W ? 0 : open;
  const answered = candidates.filter(({ f }) => f.length - from - close >= W);
  const part = answered.length < AGREEMENT ? null : innerRunOfAll(
    answered.map(({ f }) => f.subarray(from, f.length - close)),
    W,
  );
  for (const [i, c] of answered.entries()) {
    const to = c.f.length - close;
    const pieces: Piece[] = [{ of: c.f, from, to, most: c.f.length }];
    if (part !== null) {
      const [a, b] = [from + part.at[i], from + part.at[i] + part.length];
      if (a - from >= W) pieces.push({ of: c.f, from, to: a, most: b });
      if (to - b >= W) {
        pieces.push({ of: c.f, from: b, to, most: c.f.length });
      }
    }
    const ik = `${c.q}:${c.e1.id}:${c.e2.id}:${formCap}:` +
      pieces.map((p) => `${p.from}-${p.to}`).join() + ":" + bytesKey(c.f);
    let shown = converges?.get(ik);
    if (shown === undefined) {
      if (ctx.meter) ctx.meter.convergenceReads++;
      shown = instanceConvergence(
        ctx,
        c.raw,
        c.e1,
        c.e2,
        pieces,
        allowance,
        formCap,
      );
      converges?.set(ik, shown);
    }
    cohort.push({ c, answers: pieces, shown });
    spellShown(c, shown);
  }
  // THE COHORT CONTESTS WHAT IT AGREED ON — partial completeness, the one
  // counterexample of every reading off a population (`refutes`): a side's
  // derivation is refuted by an instance whose own thing takes it, replayed
  // whole, to facts none of which holds its answer (a patron who is every
  // grandfather but one).  The relation contested is the derivation WITH what
  // every instance's meeting entity holds (`HeldByAll`): a value lacking it is
  // filtered, not a counterexample — of two shared grandparents, the surgeon
  // is the answer on whichever side it stands.  The instances that showed a
  // refuted derivation read on to the shortest the cohort does not refute.
  const stepsKey = (steps: Step[]) =>
    bytesKey(...steps.flatMap((t) => [t.prefix, t.suffix]));
  const refused = [new Set<string>(), new Set<string>()];
  let contested = false;
  for (const cv of spelled.agreed()) {
    const cond = cv.held!.facts();
    cv.steps.forEach((steps, k) => {
      const key = stepsKey(steps);
      if (refused[k].has(key)) return;
      const out = cohort.some(({ c, answers }) => {
        const facts: number[] = [];
        replayOf(
          ctx,
          (k === 0 ? c.e1 : c.e2).id,
          steps,
          formCap,
          allowance,
          [],
          (g, stand) => {
            if (cond !== null && cond.size > 0) {
              const name = answerIn(read(ctx, g), stand, cv.answers[k]);
              const t = name === null ? null : thingIn(ctx, name);
              if (t === null || !satisfies(ctx, t.bytes, cond)) return;
            }
            facts.push(g);
          },
        );
        return refutes(
          facts.length < allowance ? facts : null,
          (g) => answers.some((a) => pieceIn(read(ctx, g), a) !== null),
        );
      });
      if (out) {
        refused[k].add(key);
        contested = true;
      }
    });
  }
  if (contested) {
    for (const m of cohort) {
      if (
        !m.shown.some(([a, b]) =>
          refused[0].has(stepsKey(a.steps)) || refused[1].has(stepsKey(b.steps))
        )
      ) continue;
      if (ctx.meter) ctx.meter.convergenceReads++;
      const again = instanceConvergence(
        ctx,
        m.c.raw,
        m.c.e1,
        m.c.e2,
        m.answers,
        allowance,
        formCap,
        [
          (st) => refused[0].has(stepsKey(st)),
          (st) => refused[1].has(stepsKey(st)),
        ],
      );
      m.shown.push(...again);
      spellShown(m.c, again);
    }
  }
  const frames = spelled.agreed().filter((cv) =>
    cv.steps.every((st, k) => !refused[k].has(stepsKey(st)))
  );
  for (const c of frames) {
    const all = new Uint8Array(Q.length).fill(1);
    for (const m of c.shared!) {
      for (let i = 0; i < all.length; i++) all[i] &= m[i];
    }
    for (const t of x ?? []) all.fill(1, t.span[0], t.span[1]);
    // WHAT THE DERIVATIONS SAY OF THE ENTITY THEY MEET AT, read as a path's
    // entities are (`HeldByAll`).
    const cond = c.held!.facts();
    if (cond !== null && cond.size > 0) c.cond = cond;
    delete c.held;
    c.explains = maskSpans(all);
    delete c.shared;
    // EVERY HOP CARRIES THE SPELLING ITS COHORT RESTATES IT IN
    // (`restatedSpelling`), read on first need by the ladder's third rung:
    // a question's thing stating a hop only another way (`x is a child of f.`)
    // is replayed through it, as a one-thing node is named.
    const bound = hubBound(ctx);
    c.steps.forEach((side, k) =>
      side.forEach((step, i) => {
        let as: AnswerFrame | null | undefined;
        step.restated = () =>
          as ??= restatedSpelling(
            ctx,
            cohort.flatMap(({ c: m, shown }) => {
              const pair = shown.find(([a, b]) =>
                stepsKey(a.steps) === stepsKey(c.steps[0]) &&
                stepsKey(b.steps) === stepsKey(c.steps[1])
              );
              if (pair === undefined) return [];
              const way = pair[k].steps;
              const e = k === 0 ? m.e1 : m.e2;
              const stand = i === 0
                ? { id: e.id, bytes: m.raw.subarray(e.span[0], e.span[1]) }
                : way[i - 1].to;
              const value = i === way.length - 1
                ? pair[k].name
                : way[i].to?.bytes;
              if (stand === undefined || value === undefined) return [];
              const read_ = ctx.store.nextFirst(stand.id, bound);
              const facts = read_.length < bound ? read_ : null;
              const own = stepAt(
                ctx,
                { ...way[i], restated: undefined },
                stand,
                () => facts ?? [],
              );
              return [{
                q: m.q,
                stand: stand.bytes,
                value,
                facts,
                own: own === null
                  ? []
                  : "context" in own
                  ? ctx.store.nextFirst(own.context, bound)
                  : own.facts,
              }];
            }),
            formCap,
          );
      })
    );
  }
  if (ctx.trace && spelled.all.size > 0) {
    const show = (steps: Step[]): string =>
      steps.map((t) => `${decodeText(t.prefix)}·${decodeText(t.suffix)}`)
        .join(" → ");
    ctx.trace.step(
      "convergenceFrames",
      [...new Set([...spelled.all.values()].flatMap((c) => c.by))].map((q) =>
        rNode(ctx, q, "co-instance")
      ),
      [],
      [...spelled.all.values()].map((c) =>
        `${show(c.steps[0])} ⋈ ${show(c.steps[1])} (${c.by.length})` +
        (c.cond === undefined
          ? ""
          : ` [${
            [...c.cond.values()].map((t) =>
              `${decodeText(t.prefix)}·${decodeText(t.suffix)}`
            ).join(", ")
          }]`)
      ).join("; ") + ` — ${frames.length} spelled alike by two or more`,
    );
  }
  return frames.length === 0 || x === null ? null : { x, frames };
}

type Arrival = { steps: Step[]; frame: AnswerFrame; name: Uint8Array };

/** A piece of an instance's answer: it opens at `from` and closes no earlier
 *  than `to` and no later than `most`, past which every answer reads alike. */
type Piece = { of: Uint8Array; from: number; to: number; most: number };

/** Where a fact holds a piece, as far as it does; null where it does not. */
function pieceIn(fact: Uint8Array, piece: Piece): [number, number] | null {
  const { of, from, to, most } = piece;
  const core = of.subarray(from, to);
  let best: [number, number] | null = null;
  for (
    let s = indexOf(fact, core, 0);
    s >= 0;
    s = indexOf(fact, core, s + 1)
  ) {
    let n = core.length;
    while (
      from + n < most && s + n < fact.length && of[from + n] === fact[s + n]
    ) {
      n++;
    }
    if (best === null || n > best[1] - best[0]) best = [s, s + n];
  }
  return best;
}

/** What one instance shows of a convergence: for each pair of derivations by
 *  which its two things reach a fact holding its answer exactly, the steps and
 *  that fact's answer frame on each side, the answer as far as both hold it.  It
 *  is the instance's whole filler (`G.` of `The answer is G.`) where both things
 *  reach it; else each
 *  of its pieces both reach (`Ignatius Fenwick.` of `Konrad Fenwick is
 *  Ignatius Fenwick.`) is a reading, and the agreement between instances
 *  decides among them. */
function instanceConvergence(
  ctx: MindContext,
  raw: Uint8Array,
  e1: { span: [number, number]; id: number },
  e2: { span: [number, number]; id: number },
  answers: Piece[],
  allowance: number,
  formCap: number,
  refused?: [(steps: Step[]) => boolean, (steps: Step[]) => boolean],
): Array<[Arrival, Arrival]> {
  const found: Array<[Arrival, Arrival]> = [];
  for (const [i, answer] of answers.entries()) {
    const ends = (e: { id: number; span: [number, number] }, k: number) =>
      pathToFact(
        ctx,
        e.id,
        raw.subarray(e.span[0], e.span[1]),
        (g) => pieceIn(read(ctx, g), answer) !== null,
        allowance,
        formCap,
        undefined,
        refused?.[k],
      ).map((p) => {
        const fact = read(ctx, p.fact);
        return { ...p, fact, at: pieceIn(fact, answer)! };
      });
    const p1 = ends(e1, 0);
    if (p1.length === 0) continue;
    for (const b of ends(e2, 1)) {
      for (const a of p1) {
        const n = Math.min(...[a, b].map(({ at }) => at[1] - at[0]));
        const [one, two] = [a, b].map((p): Arrival | null => {
          const span: [number, number] = [p.at[0], p.at[0] + n];
          const frame = answerFrameOf(p.fact, p.stand, span);
          return frame === null
            ? null
            : { steps: p.steps, frame, name: p.fact.subarray(...span) };
        });
        if (one !== null && two !== null) found.push([one, two]);
      }
    }
    if (i === 0 && found.length > 0) return found;
  }
  return found;
}

/** Where a question's two things meet by a convergence its instances agree
 *  on: each derivation replayed from the question's own thing, the answer each
 *  last fact spells in its side's answer frame (`answerIn`), and the two
 *  compared byte for byte — the exact tier decides — and the entity met at
 *  holding what every instance's did (`cond`).  Each meet with the two facts,
 *  its evidence. */
export function convergenceMeets(
  ctx: MindContext,
  reading: ConvergenceReading,
): Array<
  {
    name: Uint8Array;
    facts: [number, number];
    by: number;
    explains: Array<[number, number]>;
  }
> {
  const whole = ctx._edgeAsked;
  if (whole === null) return [];
  const formCap = instanceCap(whole.bytes.length);
  const allowance = readAllowance(ctx);
  const out: ReturnType<typeof convergenceMeets> = [];
  for (const c of reading.frames) {
    // The facts each side's full replay ends on, named by its answer frame.
    const side = (k: 0 | 1) => {
      const named: Array<{ fact: number; name: Uint8Array }> = [];
      replayOf(ctx, reading.x[k].id, c.steps[k], formCap, allowance, [], (
        fact,
        stand,
      ) => {
        const name = answerIn(read(ctx, fact), stand, c.answers[k]);
        if (name !== null) named.push({ fact, name });
      });
      return named;
    };
    const two = side(1);
    for (const one of side(0)) {
      for (const other of two) {
        if (bytesEqual(one.name, other.name)) {
          if (c.cond !== undefined) {
            const t = thingIn(ctx, one.name);
            if (t === null || !satisfies(ctx, t.bytes, c.cond)) {
              if (ctx.meter) ctx.meter.conditionWithheld++;
              continue;
            }
          }
          out.push({
            name: one.name,
            facts: [one.fact, other.fact],
            by: c.by.length,
            explains: c.explains,
          });
        }
      }
    }
  }
  return out;
}
