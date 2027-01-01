// instances.ts — the exchanges a question is an instance of, and the relation read off them.

import {
  type AnswerFrame,
  holdsAnswer,
  refutes,
  restatedSpelling,
  satisfies,
  Spellings,
  startsWith,
  type Step,
  stepAround,
  stepAt,
} from "./steps.js";
import { type Asked, type AskedEntry, witnessedEntry } from "./asked.js";
import { HeldByAll, instanceSteps, pathToFact, replayOf } from "./paths.js";
import { LifeMemo, recordBytes } from "../memo.js";
import type { MindContext } from "./types.js";
import {
  cachedHasNext,
  capped,
  derivedTable,
  getStructCache,
  type StructCache,
} from "./traverse.js";
import {
  indexedSpans,
  isSaidIn,
  saysIn,
  type WindowIndex,
  windowIndex,
} from "./evidence.js";
import { clipped, unexplainedSpans } from "./derivation.js";
import { bytesKey, indexOf } from "../bytes.js";
import { AGREEMENT, chainReach, instanceCap } from "../geometry.js";
import {
  closingEntity,
  coInstanceFrame,
  entitiesBetween,
  entitiesIn,
  heldEntity,
  slotEntity,
} from "./entities.js";
import { contextCap, hubBound, readAllowance } from "./scale.js";
import { decodeText } from "./rationale.js";
import { offsetCanon, pastShared } from "./align.js";
import { pastHub, siblingInstances } from "./windows.js";
import { rNode } from "./trace.js";
import { distinct, instancesOf, substituteAll } from "./match.js";
import { canonResolve, foldNodes, read, resolve } from "./primitives.js";
import { holdersFrom } from "./holders.js";

/** THE INSTANCES THE FOLD KEEPS BESIDE THE QUESTION.  What two instances write
 *  alike folds alike, so what the question's own tree has in the store stands
 *  under the others, and the longest of it under few else: a window of it is
 *  everyone's.  The forms above are read until `chainReach(W)` are instances
 *  (`coInstanceFrame`), within `readAllowance` for them all. */
export function instancesAbove(
  ctx: MindContext,
  query: Uint8Array,
): readonly number[] {
  const { store } = ctx, W = ctx.space.maxGroup, limit = chainReach(W);
  const asked = offsetCanon(ctx, query), index = [windowIndex(asked, W)];
  const cap = instanceCap(query.length), budget = { n: readAllowance(ctx) };
  const met = new Set<number>();
  for (const { at: [start, end], id } of foldNodes(ctx, query)) {
    if (end - start <= W || budget.n <= 0 || met.size >= limit) break;
    const isInstance = (form: () => Uint8Array, x: number): boolean =>
      !met.has(x) && store.hasNext(x) && store.contentLen(x, cap + 1) <= cap &&
      coInstanceFrame(ctx, form(), index, asked) !== null;
    holdersFrom(ctx, [id], (form, x) => isInstance(form, x) ? x : null, {
      maxBytes: cap,
      budget,
      limit: limit - met.size,
      visits: "holderVisits",
    }).found.forEach((x) => met.add(x));
  }
  return [...met];
}

/** THE QUESTION IN THE OTHER WORDS THE MEMORY HAS FOR IT: a is to b as the
 *  question is to … (test/63, 3.5).  An instance of the question and another
 *  form that leads to the same fact say one thing in two wordings; with what the
 *  question writes where the instance has its own, the other form is what the
 *  question asks, and it is stored or it is not.  AGREEMENT instances show it,
 *  and one told another fact in those words refutes it: two relations may meet in
 *  one by chance.  A fact more forms lead to than one climb reads (`yes`) shows
 *  no wording. */
export function rewordedWholes(
  ctx: MindContext,
  query: Uint8Array,
  ids: readonly number[],
): number[] {
  const { store } = ctx, W = ctx.space.maxGroup, reach = chainReach(W);
  const find = (bytes: Uint8Array): number | null => {
    const id = resolve(ctx, bytes) ?? canonResolve(ctx, bytes);
    return id !== null && store.hasNext(id) ? id : null;
  };
  const told = (fact: number): Uint8Array => read(ctx, fact, contextCap(ctx));
  // One fact, or one that says all the other does.
  const isSame = (a: number, b: number): boolean =>
    a === b || isSaidIn(told(a), told(b), W) || isSaidIn(told(b), told(a), W);
  const instances = instancesOf(ctx, query, ids).filter((inst) =>
    inst.slots.length > 0 && store.hasNext(inst.id) &&
    inst.slots.every((s) => s.kind === "substitution") &&
    inst.matched.some(([s, e]) => e - s >= W) &&
    distinct(inst.slots.map((s) => s.filler))
  ).map((inst) => ({
    id: inst.id,
    facts: store.nextFirst(inst.id, W),
    parts: inst.slots.map(({ qs, qe, filler }) => ({
      needle: filler,
      repl: query.subarray(qs, qe),
    })),
  }));
  const said = new Set(
    instances.flatMap(({ id, facts, parts }) =>
      facts.flatMap((fact) => {
        const forms = store.prevFirst(fact, reach);
        return forms.length === reach ? [] : forms.flatMap((form) => {
          // A piece leads where its wholes do: only a deposited form is a wording.
          if (form === id || !store.learntWhole(form)) return [];
          const bytes = read(ctx, form, contextCap(ctx));
          if (parts.some(({ needle }) => indexOf(bytes, needle, 0) < 0)) {
            return [];
          }
          // What the question holds is no other wording: a thing it names.
          const other = substituteAll(bytes, parts);
          return indexOf(query, other, 0) >= 0 ? [] : find(other) ?? [];
        });
      })
    ),
  );
  const shown = [...said].filter((id) => {
    const bytes = read(ctx, id, contextCap(ctx));
    // Each instance asked in those words: whether both are told one fact.
    const own = instances.flatMap((inst) => {
      const back = inst.parts.map(({ needle, repl }) => ({
        needle: repl,
        repl: needle,
      }));
      if (back.some(({ needle }) => indexOf(bytes, needle, 0) < 0)) return [];
      const form = find(substituteAll(bytes, back));
      return form === null || form === inst.id || form === id ? [] : [
        store.nextFirst(form, W).some((a) =>
          inst.facts.some((b) => isSame(a, b))
        ),
      ];
    });
    return own.length >= AGREEMENT && own.every((same) => same);
  });
  if (shown.length > 0) {
    ctx.trace?.step(
      "askedInOtherWords",
      instances.map(({ id }) => rNode(ctx, id, "instance")),
      shown.map((id) => rNode(ctx, id, "wording")),
      "the question's instances are asked in other words too, and so is it",
    );
  }
  return shown;
}

/** What `slotSteps` reads of a slot: its entity and the steps the rest of the
 *  slot applies to it, or an entity whose remainder determines nothing. */
type SlotReading =
  | { x: { span: [number, number]; id: number }; steps: Step[] }
  | { x: { span: [number, number]; id: number }; undetermined: true };

/** What a slot SAYS of its entity: the entity (the longest stored context
 *  with continuations covering the parting byte, `slotEntity`) and the steps
 *  the rest of the slot applies to it.  An entity that fills the slot, up to
 *  less than one window, takes none.  A remainder other forms hold around
 *  another entity is a DESCRIPTION, read off them (`describedSteps`: `Y's
 *  dad`, `the paternal grandmother of Z`).  Else a remainder that names one
 *  fact of the entity, witnessed by the slot's own material, is that step
 *  (`Eleanor of Aquitaine's father`); one that names several is
 *  `undetermined`; one that names none (`(1259–1321)` after `Blanche of
 *  Portugal`) only QUALIFIES an entity the slot opens with, and takes no step.
 *  An entity found only at the slot's close (`closingEntity`) leaves the
 *  forms parting on the remainder, which must then be read, or the slot is
 *  `undetermined`.  null: the slot holds no entity to read. */
function slotSteps(
  ctx: MindContext,
  bytes: Uint8Array,
  open: number,
  end: number,
  instance?: { frame: number },
): SlotReading | null {
  const W = ctx.space.maxGroup;
  const opening = slotEntity(ctx, bytes, open, end);
  const x = opening ?? closingEntity(ctx, bytes, open, end);
  if (x === null) return null;
  const said = Math.max(
    0,
    Math.min(end, x.span[1]) - Math.max(open, x.span[0]),
  );
  if (end - open - said < W) return { x, steps: [] };
  // AN INSTANCE SHARES MORE THAN IT DIFFERS.  A form whose slot says more
  // beyond its entity than the frame it shares with the question (`Who is Y's
  // paternal grandmother?` against `Who is the maternal grandfather of Z?`:
  // `Who is `·`?`, 8 bytes, against 23) is another question, not this one's
  // frame around another filler.
  if (instance !== undefined && end - open - said > instance.frame) {
    return null;
  }
  // The forms that hold the whole remainder read all of it; witnessing reads
  // a word of it (`father` in `Y's grandma on the father's side`) and is asked
  // only where no form does.
  const described = describedSteps(ctx, bytes, x, open, end);
  if (described !== null) return { x, steps: described };
  const slot = bytes.subarray(open, end);
  const nx = ctx.store.nextFirst(x.id, hubBound(ctx));
  const seen = witnessedEntry(ctx, x.id, nx, {
    bytes: slot,
    index: windowIndex(offsetCanon(ctx, slot), W),
  });
  const named = seen?.entry.named ?? null;
  // A remainder nothing reads QUALIFIES an entity the forms part on; where
  // they part on the remainder itself — the entity only at the slot's close —
  // they differ by more than a filler, and the slot determines nothing.
  if (named === null) {
    return opening === null ? { x, undetermined: true } : { x, steps: [] };
  }
  if (named.length !== 1) return { x, undetermined: true };
  // The step is the named fact's establishing context with the entity cut.
  const xb = read(ctx, x.id);
  for (const c of ctx.store.prevFirst(named[0], hubBound(ctx))) {
    if (c === x.id) continue;
    const step = stepAround(read(ctx, c, bytes.length + xb.length + 1), xb);
    if (step !== null) return { x, steps: [step] };
  }
  return { x, undetermined: true };
}

const describedKept = derivedTable<string, Step[] | null>((xs) =>
  recordBytes(xs?.length ?? 0)
);

/** What a DESCRIPTION in a slot names — the sequence of steps it applies to
 *  its entity — read off the forms that hold the same description around
 *  another entity.  `Y's dad` is held by `Who is Z's dad?` (whose derivation
 *  from `Z` is `· father`) and by `Where was Z's dad born?` (`· father →
 *  · place of birth`): a description is applied first, nearest its entity, so
 *  what it names is the BEGINNING those derivations share: the shortest
 *  sequence two forms spell alike; with none, nothing is read.  The
 *  forms come from the description's rarest window (`siblingInstances`).
 *  Kept for the session by the description's bytes and the entity it leaves
 *  out. */
function describedSteps(
  ctx: MindContext,
  bytes: Uint8Array,
  x: { span: [number, number]; id: number },
  open: number,
  end: number,
): Step[] | null {
  const W = ctx.space.maxGroup;
  const s0 = Math.max(open, Math.min(x.span[0], end));
  const e0 = Math.min(end, Math.max(x.span[1], open));
  const before = offsetCanon(ctx, bytes.subarray(open, s0));
  const after = offsetCanon(ctx, bytes.subarray(e0, end));
  if (before.length + after.length < W) return null;
  const memo = describedKept(ctx);
  const key = `d${x.id}:` + bytesKey(before, after);
  if (memo?.has(key)) return memo.get(key)!;
  const allowance = readAllowance(ctx);
  const cache = getStructCache(ctx);
  const spans: Array<[number, number]> = [];
  if (before.length > 0) spans.push([open, s0]);
  if (after.length > 0) spans.push([e0, end]);
  const bySeq = new Spellings<{ by: number[]; steps: Step[]; key: string }>();
  for (const f of siblingInstances(ctx, bytes, spans, allowance)) {
    if (!ctx.store.learntWhole(f) || !cachedHasNext(ctx, f, cache)) continue;
    const raw = read(ctx, f, contextCap(ctx));
    const fb = offsetCanon(ctx, raw);
    for (const z of entitiesBetween(ctx, raw, fb, before, after)) {
      if (z.id === x.id) continue;
      for (
        const [one, rest] of instanceSteps(
          ctx,
          f,
          z.id,
          instanceCap(fb.length),
          allowance,
        )
      ) {
        const steps = [one, ...(rest ?? [])];
        const k = bytesKey(...steps.flatMap((st) => [st.prefix, st.suffix]));
        bySeq.spell(k, f, () => ({ by: [], steps, key: k }));
      }
    }
  }
  // A description is applied first, nearest its entity: what it names is the
  // shortest sequence two forms agree on — when every other agreed sequence
  // CONTINUES it.  Agreement is unanimity, as it is for reference's
  // instances: two agreed readings that part ways make the description
  // ambiguous, and "shortest" is no evidence for either; it names nothing.
  const agreed = bySeq.agreed().sort((a, b) => a.steps.length - b.steps.length);
  let out: Step[] | null = null;
  if (
    agreed.length > 0 &&
    agreed.every((a) =>
      // The key is a prefix-free code of the steps, so one sequence
      // continues another exactly when its key opens with the other's.
      a.key.startsWith(agreed[0].key)
    )
  ) out = agreed[0].steps;
  memo?.set(key, out);
  return out;
}

/** THE RELATION, READ OFF ANOTHER INSTANCE — the exact tier's second reading,
 *  asked where the question's frames say more of it than witnessing did.
 *
 *  `When was the director of film Jinpa born?` reaches `Pema Tseden`, whose
 *  date-of-birth fact is established by `Pema Tseden date of birth`: the
 *  question says `born`, the corpus says `date of birth`, and no window joins
 *  them.  What can join them is ANOTHER INSTANCE of the same question.  A
 *  stored context the question witnesses in every byte but ONE contiguous span
 *  (`When was Peter Jackson born?`, residue `Peter Jackson`) is the question's
 *  own frame around a different filler — a CO-INSTANCE.  Its continuation is
 *  established by other contexts too (`Peter Jackson date of birth`), and one
 *  that holds the filler is the relation spelled the way the corpus spells it.
 *  Put this node where the filler was and look the result up by content:
 *  `Pema Tseden date of birth` exists, and its continuation is named.
 *
 *  Nothing here is stored as a unit — not `born` ≈ `date of birth`, not the
 *  frame — and nothing is approximate: the co-instance is witnessed, the
 *  substitution is bytes, the target is an exact lookup that either exists
 *  with this node's continuation or does not.  A frame the question shares only
 *  partly (`Where was … born?` against `When was …`) leaves two residues and
 *  is no co-instance.
 *
 *  BOUNDED: the frames are a property of the question and are read once per
 *  question (`relationFrames`), off the forms proposed for it
 *  (`instanceProposals`) and the contexts the frame's rarest window reaches
 *  (`siblingInstances`), at most `allowance` of each, each read once.  A node
 *  pays one exact lookup per frame. */
export function byCoInstance(
  ctx: MindContext,
  id: number,
  nx: readonly number[],
  asked: Asked,
  formCap: number,
  allowance: number,
): AskedEntry {
  const none: AskedEntry = { named: null, spans: new Map() };
  const frames = relationFrames(ctx, asked, allowance).filter((fr) =>
    fr.then === undefined
  );
  // A DERIVATION is the question's, not the walk's: its steps are read off the
  // whole question once, and each step is offered only where the derivation
  // stands (below) — so the material a product has already said does not
  // withhold the second step the way it withholds a frame said twice.  One that
  // asks several things is no one derivation: `the father and the mother of X`; and
  // one the answer already explains is taken.
  const { left } = asked;
  const whole = asked.several ? null : ctx._edgeAsked;
  const chains = whole === null
    ? []
    : relationFrames(ctx, whole, allowance).filter((fr) =>
      fr.then !== undefined &&
      (left === undefined ||
        clipped(fr.spans, left).some(([s, e]) => e - s >= ctx.space.maxGroup))
    );
  if (frames.length === 0 && chains.length === 0) return none;
  const node = read(ctx, id, formCap);
  // What names each continuation: the question material of the strongest
  // frame naming it.
  const strength = new Map<number, number>();
  const spans = new Map<number, Array<[number, number]>>();
  const via = new Map<number, { q: number; t: number; chain: boolean }>();
  const named: Array<{ n: number; said: number; by: number[] }> = [];
  const says = saysIn(asked.bytes);
  const credit = (
    fr: RelationFrame,
    t: number,
    chain: boolean,
    cond?: Map<string, Step>,
    direct = false,
  ): void => {
    const said = says(fr.spans);
    for (const n of direct ? [t] : capped(ctx, t, allowance)) {
      if (!nx.includes(n)) continue;
      // A step the derivation says more of names only a fact holding an
      // entity that is what every instance's was.
      if (cond !== undefined && cond.size > 0) {
        const { fact, held } = entitiesIn(ctx, n);
        if (
          !held.some((h) =>
            h.id !== id &&
            satisfies(ctx, fact.subarray(h.span[0], h.span[1]), cond)
          )
        ) {
          if (ctx.meter) ctx.meter.conditionWithheld++;
          continue;
        }
      }
      named.push({ n, said, by: fr.by });
      if (said > (strength.get(n) ?? -1)) {
        strength.set(n, said);
        spans.set(n, fr.spans);
        via.set(n, { q: fr.by[0], t, chain });
      }
    }
  };
  // A step names at this node by the one ladder (`stepAt`).
  const reach = (
    step: Step,
    fr: RelationFrame,
    chain: boolean,
    cond?: Map<string, Step>,
  ): boolean => {
    const r = stepAt(ctx, step, { id, bytes: node }, () => nx);
    if (r === null) return false;
    if ("context" in r) credit(fr, r.context, chain, cond);
    else for (const n of r.facts) credit(fr, n, chain, cond, true);
    return true;
  };
  for (const fr of frames) if (fr.not !== id) reach(fr, fr, false);
  for (const fr of chains) {
    // The FIRST step applies to the thing the question names — its own filler,
    // resolved — and step i+1 only to an entity the replay of steps 1..i from
    // that same thing reaches: the derivation is followed in order, from where
    // the question stands, or not at all.
    const x = resolve(ctx, fr.filler!);
    if (x === null) continue;
    const all: Step[] = [fr, ...fr.then!];
    let i = x === id ? 0 : -1;
    if (i < 0) {
      fr.replay ??= replayOf(ctx, x, all, formCap, allowance, fr.cond);
      i = fr.replay.findIndex((reached) => reached.has(id)) + 1;
      if (i === 0) continue;
    }
    reach(all[i], fr, true, fr.cond?.[i]);
  }
  // ONE MEASURE.  The frames naming a continuation rank by what they share of the
  // question says — the measure witnessing is ranked by — so `· father`, which a
  // partial frame spells, does not tie with the whole derivation that spells
  // `· mother` at the same node; the strongest names.
  const top = Math.max(-1, ...named.map((x) => x.said));
  const tier = named.filter((x) => x.said === top);
  const best = nx.filter((n) => tier.some((x) => x.n === n));
  const most = new Set(tier.flatMap((x) => x.by)).size;
  if (best.length === 0) return none;
  const first = via.get(best[0]);
  if (ctx.meter) {
    ctx.meter.coInstanceNamings++;
    if (first?.chain) ctx.meter.chainNamings++;
  }
  if (ctx.trace && first !== undefined) {
    ctx.trace.step(
      "askedByCoInstance",
      [
        rNode(ctx, id, "node"),
        rNode(ctx, first.q, "co-instance"),
        rNode(ctx, first.t, "asked"),
      ],
      best.map((n) => rNode(ctx, n, "named")),
      `${nx.length} continuations — no establishing context is witnessed; ` +
        `${most} co-instance(s) of the question carry the ` +
        `${first.chain ? "derivation's step" : "relation"} to ` +
        `${best.length === 1 ? "one" : best.length} of them`,
    );
  }
  const evidence = new Map<number, Array<[number, number]>>();
  for (const n of best) evidence.set(n, spans.get(n) ?? []);
  return { named: best, spans: evidence };
}

/** One RELATION FRAME read off a co-instance: an establishing context of the
 *  co-instance's continuation with the filler cut out (`Peter Jackson place
 *  of birth` → `` + · + ` place of birth`).  Any node put in the gap spells
 *  that node's context for the same relation.
 *
 *  A DERIVATION FRAME carries a second step (`then`): the co-instance's
 *  continuation is reached from its filler in two hops that meet at an entity
 *  (`Who is the paternal grandmother of Z?` → `The mother of Y is W.`, where
 *  `Z father` leads to `The father of Z is Y.` and `Y mother` to the answer),
 *  so the relation is the pair `· father`, `· mother`, followed in order from
 *  the question's own filler (`filler`). */
interface RelationFrame extends Step {
  /** The co-instances that spell the relation this way (first one traced). */
  by: number[];
  spans: Array<[number, number]>;
  /** The steps after the first, in order (a derivation of any length). */
  then?: Step[];
  filler?: Uint8Array;
  /** An entity a one-step relation does not apply at: the question slot's,
   *  when what the slot says of it determines nothing. */
  not?: number;
  /** Per position, the entities the replay from `filler` reaches. */
  replay?: Array<Set<number>>;
  /** Per position (the entity after step i), the facts EVERY instance's entity
   *  there holds, spelled with the entity cut out — what the derivation says
   *  of the entities it stands on, not only how it leaves them. */
  cond?: Array<Map<string, Step>>;
  /** Per position, the ledger `cond` is read from. */
  held: HeldByAll[];
}

/** Whether other instances of the question carry a relation — a frame two
 *  co-instances spell alike — once the consensus climb has shown its points.
 *  It is the one piece of a question's evidence the climb adds: a reading made
 *  before it is stale only where this holds (pipeline.ts, `runOf`). */
export function readsOffInstances(ctx: MindContext): boolean {
  const whole = ctx._edgeAsked;
  if (whole === null || whole.points === undefined) return false;
  return relationFrames(ctx, whole, readAllowance(ctx)).length > 0;
}

/** ONE INVENTORY.  The forms proposed as instances of the question: the
 *  climb's points and the response's resonance inventory — the forms
 *  `reference` reads instances of (`Precomputed.frames`) — taken alternately,
 *  each most corroborated first, forms that lead somewhere only, at most
 *  `chainReach(W)` of them: the exact tier's own floor.  The points alone miss
 *  co-instances the resonance ranks. */
export function instanceProposals(
  ctx: MindContext,
  whole: { points?: readonly number[]; forms?: readonly number[] },
  allowance: number,
  cache: StructCache | null,
): number[] {
  const budget = Math.min(allowance, chainReach(ctx.space.maxGroup));
  const sources = [whole.points ?? [], whole.forms ?? []].map((xs) =>
    xs.filter((c) => cachedHasNext(ctx, c, cache))
  );
  return inTurn(sources, budget);
}

/** Several ranked proposals as one, each source's best first in turn. */
function inTurn(
  sources: ReadonlyArray<readonly number[]>,
  budget: number,
): number[] {
  const taken = new Set<number>();
  const most = Math.max(...sources.map((xs) => xs.length));
  for (let i = 0; i < most; i++) {
    for (const xs of sources) {
      if (taken.size >= budget) return [...taken];
      if (i < xs.length) taken.add(xs[i]);
    }
  }
  return [...taken];
}

/** The relation frames the question's co-instances carry — a property of the
 *  QUESTION, not of the node asked about, so it is read once per question
 *  (and once per walk material) and every node only pays the exact lookups. */
export function relationFrames(
  ctx: MindContext,
  asked: Asked,
  allowance: number,
): RelationFrame[] {
  // A co-instance is the question's frame around ONE other filler, so it is
  // read at most to twice the question's length.
  const formCap = instanceCap(asked.bytes.length);
  const hit = frameMemo.peek(asked);
  if (hit !== undefined && !ctx.trace) return hit;
  const whole = ctx._edgeAsked;
  // THE PROPOSALS ARE THE RESPONSE'S INVENTORY (`instanceProposals`): the
  // climb's points with the resonance inventory, so the tier climbs nothing of
  // its own.  Before the climb has run there is nothing to read, and nothing is
  // remembered: a later ask, after the climb, reads them.
  const points = whole?.points;
  if (points === undefined) return [];
  const frames: RelationFrame[] = [];
  frameMemo.put(asked, frames);
  const W = ctx.space.maxGroup;
  const cache = getStructCache(ctx);
  // What a form says as an instance does not depend on the material it is
  // read against — only whether its frame is held does — so the reading of
  // each form (its bytes, filler and relations) is kept on the question
  // (`instanceBook`) and every later material pays only the frame check.
  const book = instanceBook(whole!);
  // What the question's own slot says between a frame — read by the rule an
  // instance's is, once per frame.
  const slotAt = (
    co: { open: number; close: number },
  ): SlotReading | null => {
    const at = `${co.open}:${co.close}`;
    let x = book.entity.get(at);
    if (x === undefined) {
      x = slotSteps(ctx, whole!.raw, co.open, whole!.raw.length - co.close);
      book.entity.set(at, x);
    }
    return x;
  };
  const spelled = new Spellings<RelationFrame>();
  const spell = (
    q: number,
    co: { spans: Array<[number, number]>; open: number; close: number },
    step: Step,
    then: Step[] | undefined,
    tos: Array<Step["to"]>,
  ): void => {
    // THE QUESTION'S DERIVATION is what its slot says of its entity, then what
    // the frame says: `Where was the paternal grandmother of Z born?` is
    // `· father → · mother` (the description, read off the forms that hold it)
    // then `· place of birth` (the frame, read off its instances), followed in
    // order from Z.  A frame whose slot says nothing is a relation any node may
    // take; anything longer starts at the slot's entity.
    // A slot whose remainder determines nothing leaves a one-step relation
    // to any node but its own entity (`Where was the maternal great-grandmother
    // of Z born?` is not about Z's birth); one with no entity to read leaves it
    // to any node.
    const read_ = slotAt(co);
    const not = read_ !== null && "undetermined" in read_
      ? read_.x.id
      : undefined;
    const said = read_ === null || "undetermined" in read_ ? null : read_;
    if (said === null && then !== undefined) return;
    const all = [...(said?.steps ?? []), step, ...(then ?? [])];
    let key = bytesKey(...all.flatMap((t) => [t.prefix, t.suffix]));
    if (not !== undefined) key += `|not:${not}`;
    // WHAT THE DERIVATION SAYS OF THE ENTITIES IT STANDS ON (`HeldByAll`):
    // the entity after each step, where the instance stood on it.
    const at = said?.steps.length ?? 0;
    const to = all.slice(0, -1).map((_, i) => i < at ? undefined : tos[i - at]);
    const fr = spelled.spell(key, q, () => {
      const made: RelationFrame = {
        by: [],
        ...all[0],
        spans: co.spans,
        held: to.map(() => new HeldByAll(ctx)),
      };
      if (not !== undefined) made.not = not;
      if (all.length > 1) {
        made.then = all.slice(1);
        made.filler = whole!.raw.subarray(said!.x.span[0], said!.x.span[1]);
      }
      return made;
    });
    fr.held.forEach((h, i) => h.add(q, to[i]));
  };
  // The FRAME's relation is what follows what the slot already said: an
  // instance whose derivation does not begin with its slot's steps reads
  // nothing, and one whose slot says it all asks for the entity it names.
  const spellSteps = (
    q: number,
    co: { spans: Array<[number, number]>; open: number; close: number },
    said: Step[],
    steps: Array<[Step, Step[] | undefined]>,
  ): void => {
    for (const [one, two] of steps) {
      const all = [one, ...(two ?? [])];
      if (!startsWith(all, said)) continue;
      const own = all.slice(said.length);
      if (own.length === 0) continue;
      spell(
        q,
        co,
        own[0],
        own.length > 1 ? own.slice(1) : undefined,
        own.slice(0, -1).map((st) => st.to),
      );
    }
  };
  const seen = new Set<number>();
  // The instances read with a filler, and whether their derivation reached
  // the node they are answered with.
  const instances: Array<{
    q: number;
    co: { spans: Array<[number, number]>; open: number; close: number };
    filler: { id: number; said: Step[] };
    reached: boolean;
  }> = [];
  let frame: Array<[number, number]> | null = null;
  let framed = 0;
  const said = saysIn(asked.bytes);
  // Whether `q` shares a frame with the question — what the question-entity
  // fallback asks of its siblings — whether or not its slot then reads as an
  // instance's.
  const consider = (q: number): boolean => {
    if (seen.has(q)) return false;
    seen.add(q);
    const read_ = bookInstance(ctx, book, q, formCap, asked);
    if (read_ === null) return false;
    const { r, co } = read_;
    // What the instance's slot SAYS of its entity, by the question's rule:
    // `Where was Y's dad born?` applies `· father` to Y before the frame does.
    if (r.filler === undefined) {
      const said = slotSteps(ctx, r.raw, co.open, r.raw.length - co.close, {
        frame: co.open + co.close,
      });
      r.filler = said === null || "undetermined" in said
        ? null
        : { id: said.x.id, span: said.x.span, said: said.steps };
    }
    if (r.filler === null) return true;
    // The frame that says most of the question leads to the siblings.
    const says = said(co.spans);
    if (frame === null || says > framed) [frame, framed] = [co.spans, says];
    r.steps ??= instanceSteps(
      ctx,
      q,
      r.filler.id,
      formCap,
      allowance,
    );
    instances.push({ q, co, filler: r.filler, reached: r.steps.length > 0 });
    // What the slot says past its entity is no relation of the frame, though no
    // form reads it: `Who is · mother?` asks no `· father` of Y for `Y's father?`.
    const beside = unexplainedSpans(r.raw.length, [
      [0, co.open],
      r.filler.span,
      [r.raw.length - co.close, r.raw.length],
    ]).map(([s, e]) => offsetCanon(ctx, r.raw.subarray(s, e)));
    const isBeside = ({ prefix, suffix }: Step): boolean =>
      beside.some((part) =>
        [prefix, suffix].some((by) =>
          indexedSpans(part, windowIndex(offsetCanon(ctx, by), W), W).length > 0
        )
      );
    spellSteps(
      q,
      co,
      r.filler.said,
      r.filler.said.length > 0
        ? r.steps
        : r.steps.filter(([one]) => !isBeside(one)),
    );
    return true;
  };
  const proposals = instanceProposals(ctx, whole!, allowance, cache);
  for (const q of proposals) consider(q);
  // ONE REGION VOTES FOR ONE CONTEXT, so the climb's points hold one instance
  // of a frame that several instances share.  The siblings are what the
  // frame's rarest window reaches — the climb's own memoised reach — read only
  // once a co-instance has shown what the frame is, and once per question.
  // A frame shared past the hub bound is read by a sample (`siblingInstances`):
  // the instances that make a frame a frame are common by construction.
  if (frame !== null) {
    // The question's own frame decides them; a later material — fewer windows
    // held, a narrower frame — reads the question's.
    const siblings = book.siblings ??
      siblingInstances(
        ctx,
        asked.bytes,
        frame,
        allowance,
        !spelled.anyAgreed(),
      );
    if (asked === whole) book.siblings = siblings;
    // Read past a hub, the siblings are a sample: read until two instances
    // agree, and refuted — as the question's own frame is below — when the
    // first `chainReach(W)` show no instance at all.
    const past = pastHub.has(siblings);
    let shownPast = false, triedPast = 0;
    for (const q of siblings) {
      if (past && spelled.anyAgreed()) break;
      if (past && !shownPast && triedPast >= chainReach(W)) break;
      if (seen.has(q)) continue;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      triedPast++;
      if (consider(q)) shownPast = true;
    }
  }
  // THE QUESTION'S OWN ENTITY SHOWS ITS FRAME where no two co-instances
  // agree.  The climb's points hold the thing the question names (`Ingegerd
  // Olofsdotter`) even when they hold no instances of what it asks; what the question
  // says around it is the frame to read siblings by.  It is a hypothesis, not
  // a frame a co-instance has shown, so it is refuted as soon as it shows
  // nothing: when the first `chainReach(W)` siblings hold no co-instance —
  // the exact tier's own floor — the rest are not read (on the trained store a
  // question's frame reached hundreds of contexts and no instance).
  if (!spelled.anyAgreed()) {
    if (book.held === undefined && asked === whole) {
      const x = heldEntity(ctx);
      book.held = x === null ? [] : siblingInstances(
        ctx,
        asked.bytes,
        [[0, x[0]], [x[1], asked.bytes.length]],
        allowance,
        true,
      );
    }
    let shown = false;
    let tried = 0;
    const pastH = book.held !== undefined && pastHub.has(book.held);
    for (const q of book.held ?? []) {
      if (!shown && tried >= chainReach(W)) break;
      if (pastH && spelled.anyAgreed()) break;
      if (seen.has(q)) continue;
      tried++;
      if (ctx.meter) ctx.meter.coInstanceSiblings++;
      if (consider(q)) shown = true;
    }
  }
  // ONE FACT, TWO SPELLINGS.  An instance answered `Y was born in P.` whose
  // filler's context establishes `The place of birth of Y is P.` holds one
  // fact as two nodes.  The instances read are a cohort: each continuation,
  // its filler cut out, holds what every one shares there (the frame) and what
  // differs (its answer, `P`).  A fact the filler's shortest derivation
  // reaches holding that answer exactly — the arrival a question about two
  // things reads too (`pathToFact`) — RESTATES it.  Two readings follow, each
  // only where the exact one leaves the question:
  //   - no instance's own node named a relation: the restatement's
  //     establishing contexts spell it, as the corpus files it;
  //   - one did: the restatement spells the relation as a FACT, so a node no
  //     context states it of is named by its fact so spelled (`X was born in
  //     W.`), where the frame's lookup finds nothing.
  // A RESTATEMENT IS INFERRED, NOT FILED: shared participants also witness a
  // relation that only coincides (born and living in one place).  So each
  // reading is contested by the cohort: an instance whose filler holds the
  // relation, and no fact of it holding its answer, is a counterexample (read
  // whole: a capped read concludes nothing); a cohort that leaves two
  // relations standing cannot tell which its answers are, and names none.
  let restated: RelationFrame[] | undefined;
  const exact = spelled.anyAgreed();
  // The cohort and its restatements — read only when a reading needs them.
  let cohortMemo: ReturnType<typeof readCohort> | undefined;
  const readCohort = () => {
    const bound = hubBound(ctx);
    const cut = instances.flatMap((u) => {
      const filler = read(ctx, u.filler.id, formCap);
      return ctx.store.nextFirst(u.q, W).flatMap((f) => {
        const s = stepAround(read(ctx, f, formCap + 1), filler);
        return s === null ? [] : [{ u, f, filler, s }];
      });
    });
    const cohort = cut.flatMap((c) => {
      const others = cut.filter((o) => o.u.q !== c.u.q);
      const answer = (["prefix", "suffix"] as const).flatMap((side) => {
        const a = c.s[side];
        // What the WHOLE cohort shares at an end is its frame, however
        // short: the `.` every answer closes with is no part of `P`, which a
        // spelling opening with the answer (`P is the birthplace of Y.`)
        // never follows with it.
        const at = pastShared(a, others.map((o) => o.s[side]), W, 1);
        return at === null ? [] : [a.subarray(at[0], a.length - at[1])];
      });
      if (answer.length === 0) return [];
      if (ctx.meter) ctx.meter.answerArrivals++;
      const facts = ctx.store.nextFirst(c.u.filler.id, bound);
      return [{ ...c, answer, facts: facts.length < bound ? facts : null }];
    });
    // Whether the cohort contradicts a relation (`refutes`): `factsAt` reads
    // what it yields at an instance's filler — null where it holds none.
    const refuted = (
      factsAt: (c: (typeof cohort)[number]) => number[] | null,
    ): boolean =>
      cohort.some((c) =>
        refutes(factsAt(c), (g) => holdsAnswer(ctx, g, c.answer, formCap))
      );
    return { cohort, refuted };
  };
  const cohortRead = () => (cohortMemo ??= readCohort());
  if (instances.length > 1 && !exact && instances.some((u) => !u.reached)) {
    const { cohort, refuted } = cohortRead();
    for (const c of cohort) {
      if (c.u.reached) continue;
      // The ARRIVAL BY THE ANSWER a two-thing reading reads too
      // (`pathToFact`): the shortest derivation from the thing to a fact
      // holding what the instance answers.
      spellSteps(
        c.u.q,
        c.u.co,
        c.u.filler.said,
        pathToFact(
          ctx,
          c.u.filler.id,
          c.filler,
          (g) => g !== c.f && holdsAnswer(ctx, g, c.answer, formCap),
          allowance,
          formCap,
          c.u.q,
        ).map(({ steps: [one, ...rest] }): [Step, Step[] | undefined] => [
          one,
          rest.length > 0 ? rest : undefined,
        ]),
      );
    }
    const standing = spelled.agreed().filter((fr) =>
      fr.then !== undefined ||
      !refuted((c) => {
        // What the relation yields at the member's thing, by the one ladder.
        const r = stepAt(
          ctx,
          fr,
          { id: c.u.filler.id, bytes: c.filler },
          () => c.facts ?? [],
        );
        if (r === null) return null;
        const fs = "context" in r
          ? ctx.store.nextFirst(r.context, allowance)
          : r.facts;
        return fs.length < allowance ? fs : null;
      })
    );
    restated = standing.length === 1 ? standing : [];
  }
  const one = spelled.agreed().filter((fr) => fr.then === undefined);
  if (exact && instances.length > 1 && one.length === 1) {
    // Read only when a node's frame lookup and fact both find nothing.
    let as: AnswerFrame | null | undefined;
    one[0].restated = () =>
      as ??= restatedSpelling(
        ctx,
        cohortRead().cohort.flatMap((c) =>
          c.u.reached && c.answer.length === 1
            ? [{
              q: c.u.q,
              stand: c.filler,
              value: c.answer[0],
              facts: c.facts,
              own: [c.f],
            }]
            : []
        ),
        formCap,
      );
  }
  // ONE INSTANCE AGREES WITH NOTHING.  A relation is read off the corpus only
  // where two co-instances spell it the same way — the agreement `reference`
  // demands of a frame (AGREEMENT), for the same reason: a single
  // coincidental alignment is not evidence of what the frame means, and long
  // dialogue turns propose hundreds of one-off "frames", each an exact lookup for
  // every node asked about.
  for (const fr of spelled.all.values()) {
    if (fr.held.every((h) => h.facts() !== null)) {
      fr.cond = fr.held.map((h) => h.facts()!);
    }
  }
  frames.push(...(restated ?? spelled.agreed()));
  if (ctx.trace && seen.size > 0) {
    const show = (fr: RelationFrame): string =>
      `${decodeText(fr.prefix)}·${decodeText(fr.suffix)}` +
      (fr.then ?? []).map((t) =>
        ` → ${decodeText(t.prefix)}·${decodeText(t.suffix)}`
      ).join("") +
      ` (${fr.by.length})` +
      (fr.cond ?? []).map((m, i) =>
        m.size === 0
          ? ""
          : ` [${i + 1}: ${
            [...m.values()].map((c) =>
              `${decodeText(c.prefix)}·${decodeText(c.suffix)}`
            ).join(", ")
          }]`
      ).join("");
    ctx.trace.step(
      "relationFrames",
      [...new Set([...spelled.all.values()].flatMap((fr) => fr.by))].map((q) =>
        rNode(ctx, q, "co-instance")
      ),
      [],
      `${seen.size} form(s) read; frames ${
        [...spelled.all.values()].map(show).join("; ")
      } — ${frames.length} spelled alike by two or more` +
        (restated === undefined
          ? ""
          : `, read by the answer where no instance reached its own node ` +
            `(${spelled.agreed().length} agreed, ${restated.length} named: ` +
            `a relation stands if no instance contradicts it, and alone)`),
    );
  }
  return frames;
}

/** One form's reading as an instance of the question, kept for the question:
 *  its bytes, its filler (null: none), and the relations it carries — each a
 *  one-hop step, or a first step with the second it leads to. */
export interface InstanceReading {
  raw: Uint8Array;
  filler?: { id: number; span: [number, number]; said: Step[] } | null;
  steps?: Array<[Step, Step[] | undefined]>;
}

/** Per question: the forms read as instances, their siblings, and the
 *  question's own entity per frame. */
interface InstanceBook {
  forms: Map<number, InstanceReading>;
  siblings?: number[];
  held?: number[];
  entity: Map<string, SlotReading | null>;
}

const bookMemo = new LifeMemo<InstanceBook>(
  () => ({ forms: new Map(), entity: new Map() }),
);

export function instanceBook(whole: object): InstanceBook {
  return bookMemo.of(whole);
}

/** THE INSTANCE READING of one proposed form: a deposited form, read onto the
 *  question's book once (up to `formCap`), and the frame it shares with
 *  `asked` — or null when it is no co-instance.  Every reader of the question's
 *  instances (`relationFrames`, `readConvergence`) reads its forms here. */
export function bookInstance(
  ctx: MindContext,
  book: InstanceBook,
  q: number,
  formCap: number,
  asked: Asked,
): {
  r: InstanceReading;
  co: { open: number; close: number; spans: Array<[number, number]> };
} | null {
  let r = book.forms.get(q);
  if (r === undefined) {
    if (!ctx.store.learntWhole(q)) return null;
    if (ctx.meter) ctx.meter.coInstanceReads++;
    r = { raw: read(ctx, q, formCap + 1) };
    book.forms.set(q, r);
  }
  if (r.raw.length > formCap) return null;
  const co = coInstanceFrame(ctx, r.raw, [asked.index], asked.bytes);
  return co === null ? null : { r, co };
}

const frameMemo = new LifeMemo<RelationFrame[]>();
