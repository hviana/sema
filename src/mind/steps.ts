// steps.ts — one step of a derivation, and the frame an answer is written in, as bytes.

import { AGREEMENT } from "../geometry.js";
import type { MindContext } from "./types.js";
import { bytesEqual, bytesKey, concatBytes, indexOf } from "../bytes.js";
import { offsetCanon } from "./align.js";
import { read, resolve } from "./primitives.js";

/** Whether `steps` begins with `head`, step for step, byte for byte. */
export function startsWith(steps: Step[], head: Step[]): boolean {
  return head.length <= steps.length &&
    head.every((h, i) =>
      bytesEqual(h.prefix, steps[i].prefix) &&
      bytesEqual(h.suffix, steps[i].suffix)
    );
}

/** PARTIAL COMPLETENESS, the one counterexample of every reading off a
 *  population: a member refutes a relation that applies to it — yields
 *  `facts`, read whole (null: unread or not applying) — when none of them
 *  holds its own answer.  An empty or capped read concludes nothing. */
export function refutes(
  facts: number[] | null,
  holds: (g: number) => boolean,
): boolean {
  return facts !== null && facts.length > 0 && !facts.some(holds);
}

/** Where fact bytes `gb` hold an answer piece, exactly under the response's
 *  equivalence (`offsetCanon`, so the offset is the raw bytes' too); -1 when
 *  they do not. */
function answerAt(ctx: MindContext, gb: Uint8Array, piece: Uint8Array): number {
  return indexOf(offsetCanon(ctx, gb), offsetCanon(ctx, piece), 0);
}

/** Whether fact `g` holds every piece of an instance's answer. */
export function holdsAnswer(
  ctx: MindContext,
  g: number,
  answer: Uint8Array[],
  formCap: number,
): boolean {
  const gb = read(ctx, g, formCap + 1);
  return answer.every((p) => answerAt(ctx, gb, p) >= 0);
}

/** One step of a derivation: a frame around the entity it stands on.  A step
 *  read off an instance's path also keeps the entity it REACHED there (`to`),
 *  so what that entity is can be compared across instances. */
export type Step = {
  prefix: Uint8Array;
  suffix: Uint8Array;
  to?: { id: number; bytes: Uint8Array };
  /** What the step's FACT spells before the entity (`The place of birth of `),
   *  at least one window: the relation as the fact itself states it, for an
   *  entity no context states it of (`stepAt`). */
  fact?: Uint8Array;
  /** The relation as the instances' RESTATEMENTS spell it (`· was born in
   *  ·.`), uncontradicted by their cohort (`restatedSpelling`) — read on
   *  first need; the ladder's third rung (`stepAt`). */
  restated?: () => AnswerFrame | null;
};

/** The STEP the bytes `cb` of a context are around `x`: `cb` with its first
 *  occurrence of `x` cut out — or null when `cb` does not hold `x`.  An empty
 *  step (`cb` IS `x`) is returned as such; a caller that reads relations
 *  refuses it. */
export function stepAround(cb: Uint8Array, x: Uint8Array): Step | null {
  const at = indexOf(cb, x, 0);
  return at < 0
    ? null
    : { prefix: cb.subarray(0, at), suffix: cb.subarray(at + x.length) };
}

/** WHAT A STEP REACHES FROM A THING — one ladder, for naming at a node
 *  (`byCoInstance`) and for replaying a derivation (`replayOf`: chains, the
 *  two-thing meet, the cohort's contest): the context the frame spells around
 *  the thing (`Z father`), else — where no context spells it, the thing
 *  established by its bare name alone — the thing's own facts opening with the
 *  relation as the fact states it (`The place of birth of ` + the thing): THE
 *  FACT STATES THE RELATION TOO — else its facts spelled as the instances
 *  restate the step (`restated`, the third rung).  Exact bytes on every rung;
 *  null where none holds. */
export function stepAt(
  ctx: MindContext,
  step: Step,
  thing: { id: number; bytes: Uint8Array },
  own: () => readonly number[],
): { context: number } | { facts: number[] } | null {
  const t = resolve(ctx, filled(step, thing.bytes));
  if (t !== null && t !== thing.id) return { context: t };
  if (step.fact !== undefined) {
    const want = concatBytes([step.fact, thing.bytes]);
    const facts = own().filter((n) =>
      bytesEqual(read(ctx, n, want.length), want)
    );
    if (facts.length > 0) return { facts };
  }
  // …else the thing's facts spelled as the instances restate the step's.
  const as = step.restated?.() ?? null;
  if (as === null) return null;
  const facts = own().filter((n) =>
    answerIn(read(ctx, n), thing.bytes, as) !== null
  );
  return facts.length > 0 ? { facts } : null;
}

/** THE SPELLING A COHORT RESTATES A STEP IN — one reading for a one-thing
 *  frame and for every hop of a derivation.  Each member stands on a thing
 *  (`stand`) whose step reaches `value` (the answer, or the next entity), and
 *  its other facts holding that value restate the step (the ones the rungs
 *  before reach, `own`, excepted): each spelled around stand and value as an
 *  ANSWER FRAME (`· was born in ·.`).  Corroborated as every reading off a
 *  population: agreed by AGREEMENT members, refuted by a member whose stand
 *  holds a fact so spelled none of which holds its value (`refutes`), and a
 *  tie of standing spellings — a coincidence the cohort cannot tell apart —
 *  names none. */
export function restatedSpelling(
  ctx: MindContext,
  members: Array<{
    q: number;
    stand: Uint8Array;
    value: Uint8Array;
    facts: number[] | null;
    own: number[];
  }>,
  formCap: number,
): AnswerFrame | null {
  const spells = new Spellings<{ by: number[]; frame: AnswerFrame }>();
  for (const m of members) {
    for (const g of m.facts ?? []) {
      if (m.own.includes(g)) continue;
      const gb = read(ctx, g, formCap + 1);
      const at = answerAt(ctx, gb, m.value);
      if (at < 0) continue;
      const fr = answerFrameOf(gb, m.stand, [at, at + m.value.length]);
      if (fr !== null) {
        spells.spell(frameKey(fr), m.q, () => ({ by: [], frame: fr }));
      }
    }
  }
  const standing = spells.agreed().filter((sp) =>
    !members.some((m) =>
      refutes(
        m.facts?.filter((g) =>
          answerIn(read(ctx, g, formCap + 1), m.stand, sp.frame) !== null
        ) ?? null,
        (g) => answerAt(ctx, read(ctx, g, formCap + 1), m.value) >= 0,
      )
    )
  );
  return standing.length === 1 ? standing[0].frame : null;
}

/** What a step spells around `x` — the inverse of {@link stepAround}. */
function filled(step: Step, x: Uint8Array): Uint8Array {
  return concatBytes([step.prefix, x, step.suffix]);
}

/** Whether a step says nothing beyond its entity. */
export function emptyStep(step: Step): boolean {
  return step.prefix.length + step.suffix.length === 0;
}

/** Whether the entity spelled `bytes` holds the fact `c` spells around it —
 *  an exact lookup of the whole fact. */
export function holds(ctx: MindContext, bytes: Uint8Array, c: Step): boolean {
  return resolve(ctx, filled(c, bytes)) !== null;
}

/** Whether the entity spelled `bytes` holds every fact `cond` names. */
export function satisfies(
  ctx: MindContext,
  bytes: Uint8Array,
  cond: Map<string, Step>,
): boolean {
  for (const c of cond.values()) if (!holds(ctx, bytes, c)) return false;
  return true;
}

/** THE LEDGER OF A READING OFF INSTANCES: what each instance spells, keyed by
 *  its spelling.  An instance counts once per spelling; a spelling is evidence
 *  only once AGREEMENT distinct instances spell it — one instance agrees with
 *  nothing (a single coincidental alignment is not evidence of what a frame
 *  means).  One ledger for every reading: a frame's relation, a description's
 *  steps, a convergence. */
export class Spellings<M extends { by: number[] }> {
  readonly all = new Map<string, M>();
  /** The entry spelled `key`, made on first sight, with `instance` among the
   *  instances that spell it. */
  spell(key: string, instance: number, make: () => M): M {
    let m = this.all.get(key);
    if (m === undefined) this.all.set(key, m = make());
    if (!m.by.includes(instance)) m.by.push(instance);
    return m;
  }
  /** Whether some spelling is agreed on. */
  anyAgreed(): boolean {
    for (const m of this.all.values()) {
      if (m.by.length >= AGREEMENT) return true;
    }
    return false;
  }
  /** The agreed spellings, most instances first (first spelled on a tie). */
  agreed(): M[] {
    return [...this.all.values()].filter((m) => m.by.length >= AGREEMENT)
      .sort((a, b) => b.by.length - a.by.length);
  }
}

/** What an ANSWER FRAME says of a fact: it is spelled `head`, the entity the
 *  derivation stood on, `mid`, the answer, `tail` (or the answer first, when
 *  `answerFirst`).  Read off the instances' last facts — the answer being
 *  what the fact shares with the instance's continuation — and agreed on like
 *  any frame, it says, exactly, which bytes of a new fact answer. */
export interface AnswerFrame {
  head: Uint8Array;
  mid: Uint8Array;
  tail: Uint8Array;
  answerFirst: boolean;
}

export function answerFrameOf(
  g: Uint8Array,
  stand: Uint8Array,
  [rs0, re0]: [number, number],
): AnswerFrame | null {
  const at = indexOf(g, stand, 0);
  if (at < 0) return null;
  const end = at + stand.length;
  if (at < rs0 || end <= rs0) {
    const rs = Math.max(rs0, end);
    if (rs >= re0) return null;
    return {
      head: g.subarray(0, at),
      mid: g.subarray(end, rs),
      tail: g.subarray(re0),
      answerFirst: false,
    };
  }
  const re = Math.min(re0, at);
  if (rs0 >= re) return null;
  return {
    head: g.subarray(0, rs0),
    mid: g.subarray(re, at),
    tail: g.subarray(end),
    answerFirst: true,
  };
}

/** The answer a fact spells in an answer frame around the entity `stand`, or
 *  null when the fact is not spelled that way. */
export function answerIn(
  g: Uint8Array,
  stand: Uint8Array,
  fr: AnswerFrame,
): Uint8Array | null {
  const pre = fr.answerFirst ? fr.head : concatBytes([fr.head, stand, fr.mid]);
  const post = fr.answerFirst ? concatBytes([fr.mid, stand, fr.tail]) : fr.tail;
  if (g.length <= pre.length + post.length) return null;
  if (!bytesEqual(g.subarray(0, pre.length), pre)) return null;
  if (!bytesEqual(g.subarray(g.length - post.length), post)) return null;
  return g.subarray(pre.length, g.length - post.length);
}

export const frameKey = (fr: AnswerFrame): string =>
  `${fr.answerFirst ? 1 : 0}` + bytesKey(fr.head, fr.mid, fr.tail);
