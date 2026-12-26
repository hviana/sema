// paths.ts — the path of stored facts from an entity to a fact.

import type { MindContext } from "./types.js";
import { RECORD_BYTES, recordBytes } from "../memo.js";
import {
  emptyStep,
  holds,
  satisfies,
  type Step,
  stepAround,
  stepAt,
} from "./steps.js";
import { bytesKey, indexOf, latin1 } from "../bytes.js";
import { capped, derivedTable, heldWithin } from "./traverse.js";
import { entitiesIn } from "./entities.js";
import { hubBound, searchReads } from "./scale.js";
import { offsetCanon } from "./align.js";
import { read } from "./primitives.js";

/** The relations an instance `q` carries from its filler `z`: every
 *  DERIVATION the corpus holds from the filler to the instance's continuation,
 *  of whatever length, read by the one path search (`pathSteps`).  One step
 *  is a context of the continuation that holds the filler, other than the
 *  instance itself (`Peter Jackson place of birth`); longer ones are paths of
 *  facts.  All lengths are read: a context holding the filler may be another
 *  way to ask the same question (`Who among the children of Y is the medic?`
 *  beside `Which child of Y is a medic?`), a one-step reading that names
 *  nothing at a new question, and it must not hide the derivation — agreement
 *  and the question's evidence decide among them. */
export function instanceSteps(
  ctx: MindContext,
  q: number,
  z: number,
  formCap: number,
  allowance: number,
): Array<[Step, Step[] | undefined]> {
  const W = ctx.space.maxGroup;
  // The filler as the corpus spells it — the co-instance may spell it only
  // under the response's equivalence.
  const filler = read(ctx, z, formCap);
  const out: Array<[Step, Step[] | undefined]> = [];
  for (const f of ctx.store.nextFirst(q, W)) {
    for (
      const [one, ...rest] of pathSteps(
        ctx,
        z,
        filler,
        f,
        q,
        allowance,
        formCap,
      )
    ) {
      out.push([one, rest.length > 0 ? rest : undefined]);
    }
  }
  return out;
}

const factsKept = derivedTable<string, Map<string, Step>>((m) =>
  recordBytes(m.size)
);

/** The facts an entity holds, each spelled with the entity cut out (`The
 *  occupation of · is surgeon.`): what a derivation's instances may agree the
 *  entities it stands on are.  A hub's facts come back at the bound and say
 *  nothing (bounded-reads.md). */
function factFrames(
  ctx: MindContext,
  to: { id: number; bytes: Uint8Array },
): Map<string, Step> {
  // Keyed by the id AND the spelling the steps are cut around: one id can
  // arrive spelled two ways (a canonical form).
  const memo = factsKept(ctx);
  const key = `${to.id}:` + latin1(to.bytes);
  const hit = memo?.get(key);
  if (hit !== undefined) return hit;
  const bound = hubBound(ctx);
  const out = new Map<string, Step>();
  const facts = ctx.store.nextFirst(to.id, bound);
  if (facts.length < bound) {
    for (const g of facts) {
      const step = stepAround(read(ctx, g), to.bytes);
      if (step === null) continue;
      out.set(bytesKey(step.prefix, step.suffix), step);
    }
  }
  memo?.set(key, out);
  return out;
}

/** WHAT EVERY INSTANCE'S ENTITY AT ONE POSITION HOLDS — its facts, each
 *  spelled with the entity cut out (`factFrames`): what a derivation says of
 *  the entities it stands on, not only how it leaves them (`Which child of Y
 *  is a medic?` stands on a child that is a surgeon in every instance).  An
 *  instance may stand there on several entities (several ways); a fact counts
 *  for it when ONE of them holds it — joined over an instance's entities, met
 *  across instances, so no entity the corpus deposited first becomes a
 *  requirement.  Read lazily: the first instance's entities are only kept;
 *  once a second instance comes, their facts are read, and every later entity
 *  tests only those still shared — an exact lookup each, the test the
 *  question's own entity will take. */
export class HeldByAll {
  private readonly firstOf: Array<{ id: number; bytes: Uint8Array }> = [];
  private readonly seen = new Set<number>();
  private last: number | null = null;
  private base: Map<string, Step> | null = null;
  private shared: Map<string, Step> | null = null;
  constructor(private readonly ctx: MindContext) {}
  add(
    instance: number,
    e: { id: number; bytes: Uint8Array } | undefined | null,
  ): void {
    if (instance !== this.last) {
      if (this.seen.has(instance)) return;
      this.seen.add(instance);
      if (this.last !== null) {
        this.base = this.shared ?? new Map(
          this.firstOf.flatMap((x) => [...factFrames(this.ctx, x)]),
        );
        this.shared = new Map();
      }
      this.last = instance;
    }
    if (this.shared === null) {
      if (e) this.firstOf.push(e);
      return;
    }
    if (!e || this.base!.size === 0) return;
    for (const [k, c] of this.base!) {
      if (holds(this.ctx, e.bytes, c)) this.shared.set(k, c);
    }
  }
  /** The facts every instance's entity holds; null before a second instance. */
  facts(): Map<string, Step> | null {
    return this.shared;
  }
}

const pathsKept = derivedTable<string, Step[][]>((ws) =>
  ws.reduce((a, w) => a + recordBytes(w.length), RECORD_BYTES)
);

/** A co-instance's continuation `f` read as the end of a DERIVATION from its
 *  filler `z`, of whatever length the corpus shows: a path of facts in which
 *  each fact is established by a context holding the entity the path stands
 *  on (`Z father` → `The father of Z is Y.`) and holds the entity the next one
 *  stands on (`Y`), until an entity that leads to `f` itself through a context
 *  of `f` holding it (`Y mother` → the answer) — the one arrival convergence
 *  reads too (`pathToFact`).  Each step is that context with its entity cut
 *  out, so the derivation is the sequence of frames (`· father`, `· mother`),
 *  replayed in order from the question's own entity.
 *
 *  The path is searched breadth first, so the shortest derivation the corpus
 *  holds is the one read, and its length comes from the corpus, not from a
 *  depth.  Every entity expanded is one read of its facts out of the exact
 *  tier's own allowance (`√N`, floored at `chainReach(W)`); a hub whose facts
 *  come back at the bound is not expanded (bounded-reads.md), and a search that
 *  spends the allowance without reaching `f` reads nothing — metered
 *  (`pathReadsSaturated`), never a silent cut. */
function pathSteps(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  f: number,
  q: number,
  allowance: number,
  formCap: number,
): Step[][] {
  const memo = pathsKept(ctx);
  // The key is every input the search reads: `formCap` follows the question,
  // so a path kept under another question's cap is not this one's.
  const key = `${q}:${z}:${f}:${formCap}:${latin1(filler)}`;
  const hit = memo?.get(key);
  if (hit !== undefined) return hit;
  // The one path search toward a fact (`pathToFact`), its goal the instance's
  // own answer — the arrival convergence reads too.
  //
  // WHO CAN ARRIVE IS READ OFF THE FACT FIRST (`arrivesAt`): where no entity
  // can, no search from `z` arrives at any depth, and none is run.
  const arrives = arrivesAt(ctx, f, z, filler, allowance, formCap, q);
  if (ctx.meter) {
    if (arrives === false) ctx.meter.pathsUnarrivable++;
    else if (arrives === null) ctx.meter.pathArrivalsUnread++;
  }
  const found = arrives === false ? [] : pathToFact(
    ctx,
    z,
    filler,
    (g) => g === f,
    allowance,
    formCap,
    q,
  ).map((p) => p.steps);
  memo?.set(key, found);
  return found;
}

/** WHETHER ANY ENTITY CAN ARRIVE AT FACT `f` — the arrival `pathToFact` asks
 *  of every entity it stands on, read once from the fact's side.  An entity
 *  arrives when it leads to `f` and a context of `f` other than `except`
 *  holds it with something around it (`stepsInto`): so every arrival is among
 *  `f`'s own predecessors, spelled inside another of them.  False is exact —
 *  no derivation of any length ends at `f` — and spares the whole
 *  breadth-first search, as where the predecessors come back at the
 *  allowance and name no step (`establishers`); null where pairing them would
 *  cost more than the allowance, and nothing is known.
 *  The start `z` may arrive spelled as the instance spells it (`filler`). */
function arrivesAt(
  ctx: MindContext,
  f: number,
  z: number,
  filler: Uint8Array,
  allowance: number,
  formCap: number,
  except: number,
): boolean | null {
  const prev = establishers(ctx, f, allowance);
  if (prev === null) return false;
  if (prev.length * prev.length > allowance) return null;
  const holders = prev
    .filter((c) => c !== except && !heldWithin(ctx, c))
    .map((c) => read(ctx, c, formCap + 1));
  if (holders.length === 0) return false;
  // An entity is stood on as the fact that reached it spells it, and a
  // spelling the response's equivalence folds onto the entity (`resolve`) is
  // one a holder may hold: read as written, then under the canon.
  const under = holders.map((cb) => offsetCanon(ctx, cb));
  const around = (cb: Uint8Array, x: Uint8Array): boolean => {
    const step = stepAround(cb, x);
    return step !== null && !emptyStep(step);
  };
  const held = (x: Uint8Array): boolean => {
    if (holders.some((cb) => around(cb, x))) return true;
    const ux = offsetCanon(ctx, x);
    return under.some((cb) => around(cb, ux));
  };
  for (const s of prev) {
    if (held(read(ctx, s, formCap + 1)) || (s === z && held(filler))) {
      return true;
    }
  }
  return false;
}

/** The contexts that establish fact `g`, the read every step into it is cut
 *  from — or null when they come back at the allowance: a read that comes
 *  back full may have been cut off, so which of them holds an entity is not
 *  known and none is named (bounded-reads.md), metered. */
function establishers(
  ctx: MindContext,
  g: number,
  allowance: number,
): number[] | null {
  const prev = ctx.store.prevFirst(g, allowance);
  if (prev.length < allowance) return prev;
  if (ctx.meter) ctx.meter.derivationReadsSaturated++;
  return null;
}

/** The steps that reach fact `g` from an entity spelled `bytes`: those of
 *  g's establishing contexts `prev` ({@link establishers}) that hold the
 *  entity, with it cut out. */
function stepsInto(
  ctx: MindContext,
  bytes: Uint8Array,
  g: number,
  prev: readonly number[],
  formCap: number,
  except?: number,
): Step[] {
  const steps: Step[] = [];
  let fact: Uint8Array | undefined;
  for (const c of prev) {
    if (heldWithin(ctx, c) || c === except) continue;
    const step = stepAround(read(ctx, c, formCap + 1), bytes);
    if (step === null || emptyStep(step)) continue;
    if (fact === undefined) {
      const at = indexOf(read(ctx, g, formCap + 1), bytes, 0);
      fact = at >= ctx.space.maxGroup
        ? read(ctx, g, formCap + 1).subarray(0, at)
        : new Uint8Array(0);
    }
    if (fact.length > 0) step.fact = fact;
    steps.push(step);
  }
  return steps;
}

/** Where a breadth-first derivation search stands: an entity, as the fact that
 *  reached it spells it, with every way the search reached it at this depth. */
type Stand = { id: number; bytes: Uint8Array; ways: Step[][] };

/** One fact an entity opens: the steps a context holding the entity
 *  establishes it by, and the entities the fact holds whole, as it spells
 *  them. */
type Opening = {
  steps: Step[];
  held: Array<{ id: number; bytes: Uint8Array }>;
};

/** What an entity opens, and the establishing contexts read to know it —
 *  past the allowance nothing is kept (`facts` empty): no search can afford
 *  to stand there. */
type Opened = { facts: Opening[]; reads: number };

const openedKept = derivedTable<string, Opened | null>((os) =>
  (os?.facts ?? []).reduce(
    (a, o) =>
      a + recordBytes(o.held.length) + o.steps.reduce(
        (x, t) => x + RECORD_BYTES + t.prefix.length + t.suffix.length,
        0,
      ),
    RECORD_BYTES,
  )
);

/** WHAT STANDING ON AN ENTITY OPENS — its facts a context holding it
 *  establishes, in the store's order, and what reading them cost — or null
 *  for a hub, whose facts come back at the bound.  It depends on the entity
 *  and its spelling alone, never on where a search is headed, so it is read
 *  once (`DerivationCache`) and every search standing there — an instance's
 *  other continuation, another instance of the same filler, the cohort's
 *  arrival — walks what is kept and is charged what it cost. */
function opensFrom(
  ctx: MindContext,
  s: { id: number; bytes: Uint8Array },
  allowance: number,
  formCap: number,
): Opened | null {
  const memo = openedKept(ctx);
  const key = `${s.id}:${formCap}:${allowance}:${latin1(s.bytes)}`;
  const hit = memo?.get(key);
  if (hit !== undefined) return hit;
  const bound = hubBound(ctx);
  const most = searchReads(ctx);
  const facts = ctx.store.nextFirst(s.id, bound);
  let out: Opened | null = null;
  if (facts.length < bound) {
    out = { facts: [], reads: 0 };
    for (const g of facts) {
      const prev = establishers(ctx, g, allowance);
      if (prev === null) continue;
      out.reads += prev.length;
      if (out.reads > most) {
        out.facts = [];
        break;
      }
      const steps = stepsInto(ctx, s.bytes, g, prev, formCap);
      if (steps.length === 0) continue;
      const { fact, held } = entitiesIn(ctx, g);
      out.facts.push({
        steps,
        held: held.map((e) => ({
          id: e.id,
          bytes: fact.subarray(e.span[0], e.span[1]),
        })),
      });
    }
  }
  memo?.set(key, out);
  return out;
}

/** The breadth-first search a derivation is read by (`pathSearch`,
 *  `pathTo`): from `z`, through facts each established by a context holding
 *  the entity the search stands on, until `arrive` completes some ways at the
 *  depth it stands at — the shortest the corpus holds.  Each entity expanded
 *  is one read of its facts out of `allowance`, each establishing context read
 *  one out of `searchReads`; a hub is not expanded, and a search that spends
 *  either reads nothing (`pathReadsSaturated`). */
function searchWays(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  allowance: number,
  formCap: number,
  arrive: (s: Stand, charge: (reads: number) => void) => Step[][],
): Step[][] {
  // An entity stands once per depth, with EVERY way the search reached it
  // there: two relations that lead to the same child (`· child`, `· heir`)
  // are two derivations an instance carries, and which one the corpus
  // deposited first is no reason to read only it.  An entity reached at a
  // shallower depth is not stood on again.
  let front: Stand[] = [{ id: z, bytes: filler, ways: [[]] }];
  const seen = new Set<number>([z]);
  let budget = allowance;
  // …AND EVERY ESTABLISHING CONTEXT READ IS WORK, of its own account
  // (`searchReads`): an entity expanded reads the contexts of each fact it
  // leads to, and counted by entities alone a search that found nothing had
  // read a hundred thousand of them (measured on the trained store, where
  // the searches that found a derivation read 13 at the median).
  let reads = searchReads(ctx);
  const spent = (): Step[][] => {
    if (ctx.meter) ctx.meter.pathReadsSaturated++;
    return [];
  };
  const charge = (n: number): void => {
    reads -= n;
  };
  while (front.length > 0) {
    const out = front.flatMap((s) => arrive(s, charge));
    if (reads < 0) return spent();
    if (out.length > 0) return out;
    const next = new Map<number, Stand>();
    for (const s of front) {
      if (budget-- <= 0) return spent();
      if (ctx.meter) ctx.meter.pathExpansions++;
      const opened = opensFrom(ctx, s, allowance, formCap);
      if (opened === null) continue;
      if ((reads -= opened.reads) < 0) return spent();
      for (const { steps, held } of opened.facts) {
        for (const e of held) {
          let at = next.get(e.id);
          if (at === undefined) {
            if (seen.has(e.id)) continue;
            seen.add(e.id);
            next.set(e.id, at = { id: e.id, bytes: e.bytes, ways: [] });
          }
          const to = { id: e.id, bytes: at.bytes };
          for (const step of steps) {
            for (const way of s.ways) {
              // EVERY WAY IS WORK.  The first way into an entity is the
              // expansion already charged; each further one is carried,
              // spelled and later replayed, and is charged to the same
              // allowance — chained fans multiply ways while entities only
              // add up, and a search that would carry more than its allowance
              // reads nothing, metered, rather than materialising them.
              if (at.ways.length > 0 && budget-- <= 0) return spent();
              if (ctx.meter) ctx.meter.pathWays++;
              at.ways.push([...way, { ...step, to }]);
            }
          }
        }
      }
    }
    front = [...next.values()];
  }
  return [];
}

/** The entities a derivation's replay from `x` stands on: entry i holds those
 *  reached after steps 1..i+1 (the last step is never replayed — it is the one
 *  the walk takes).  Each step is an exact lookup of the frame around the
 *  entity, and the entities are those its continuations hold whole.  The facts
 *  it reads are one derivation's (`searchReads`): a replay that would read more
 *  stands nowhere, metered. */
export function replayOf(
  ctx: MindContext,
  x: number,
  steps: Step[],
  formCap: number,
  allowance: number,
  cond: Array<Map<string, Step>> = [],
  last?: (fact: number, stand: Uint8Array) => void,
): Array<Set<number>> {
  const out: Array<Set<number>> = [];
  const ends: Array<[fact: number, stand: Uint8Array]> = [];
  let reads = searchReads(ctx);
  let front = new Map<number, Uint8Array>([[x, read(ctx, x, formCap)]]);
  for (const [i, step] of steps.entries()) {
    const final = i === steps.length - 1;
    if (final && last === undefined) break;
    const next = new Map<number, Uint8Array>();
    for (const [e, bytes] of front) {
      const r = stepAt(
        ctx,
        step,
        { id: e, bytes },
        () => capped(ctx, e, allowance),
      );
      if (r === null) continue;
      const facts = "context" in r
        ? capped(ctx, r.context, allowance)
        : r.facts;
      if ((reads -= facts.length) < 0) {
        if (ctx.meter) ctx.meter.pathReadsSaturated++;
        return [];
      }
      for (const g of facts) {
        if (final) {
          ends.push([g, bytes]);
          continue;
        }
        const { fact, held } = entitiesIn(ctx, g);
        for (const h of held) {
          // The derivation stands only where it would have named: on an
          // entity holding every fact its instances' entity there held.
          const hb = fact.subarray(h.span[0], h.span[1]);
          if (
            h.id !== e && (cond[i] === undefined || satisfies(ctx, hb, cond[i]))
          ) {
            next.set(h.id, hb);
          }
        }
      }
    }
    if (!final) out.push(new Set(next.keys()));
    front = next;
  }
  for (const [fact, stand] of ends) last!(fact, stand);
  return out;
}

/** The derivations from `z` whose last step reaches a fact `goal` accepts,
 *  shortest first, by the search a co-instance's derivation is read by
 *  (`searchWays`) — each with that fact and the entity it was reached from,
 *  as the search spelled it. */
export function pathToFact(
  ctx: MindContext,
  z: number,
  filler: Uint8Array,
  goal: (g: number) => boolean,
  allowance: number,
  formCap: number,
  /** A context that may not spell a step: the instance itself, whose own
   *  spelling is the question's frame, not a relation. */
  except?: number,
  /** Derivations the instances' cohort refuted: an arrival by one is no
   *  arrival, so the search reads on to the next shortest. */
  refused?: (steps: Step[]) => boolean,
): Array<{ steps: Step[]; fact: number; stand: Uint8Array }> {
  const bound = hubBound(ctx);
  let found: Array<{ steps: Step[]; fact: number; stand: Uint8Array }> = [];
  const ways = searchWays(ctx, z, filler, allowance, formCap, (s, charge) => {
    const out: Step[][] = [];
    const facts = ctx.store.nextFirst(s.id, bound);
    if (facts.length >= bound) return out;
    for (const g of facts) {
      if (!goal(g)) continue;
      const prev = establishers(ctx, g, allowance);
      if (prev === null) continue;
      charge(prev.length);
      for (const step of stepsInto(ctx, s.bytes, g, prev, formCap, except)) {
        for (const way of s.ways) {
          if (refused?.([...way, step])) continue;
          out.push([...way, step]);
          found.push({ steps: [...way, step], fact: g, stand: s.bytes });
        }
      }
    }
    return out;
  });
  // A search that spent its allowance reads nothing, arrivals included.
  if (ways.length === 0) return [];
  // Only the depth the search stopped at: the shortest.
  const depth = Math.min(...found.map((f) => f.steps.length));
  found = found.filter((f) => f.steps.length === depth);
  return found;
}
