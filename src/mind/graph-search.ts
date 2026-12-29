// graph-search.ts — the weighted deduction system that thinking runs on.
//
// Thinking is ONE thing: a lightest derivation over the Sema graph (derive's
// adapted A*LD engine).  This file is that one thing, factored out of the mind: it
// states the items, axioms, goal, and weighted rules, and returns the chosen
// spans of the lightest cover.  Every behaviour — covering the query, following
// edges to a fixpoint, jumping a concept (halo) link, fusing fragments into a
// deeper learned form, splicing a learnt connector between two rewrites, and
// re-voicing an answer in the asker's words — is a rule here, not a separate
// algorithm.
//
// It reaches Sema only through the {@link Store} interface and one injected
// host ({@link GraphSearchHost}).  The async hints the synchronous search cannot
// gather for itself — concept targets and connectors — are granted by the caller
// (composition.ts) where the search asks for them ({@link Licence}).  So this
// engine stays decoupled: it knows the graph's shape, never how the
// graph was learnt.

import {
  type DeductionSystem,
  type Derivation,
  lightestDerivation,
  type Rule,
} from "../derive/src/index.js";
import type { Store } from "../store.js";
import { bytesEqual, concat2, concatBytes, indexOf, latin1 } from "../bytes.js";
import type { GraphSearchHost } from "./types.js";

import { ALL } from "./types.js";

/** A recognised form: a span of the query that names a node already in the
 *  store. `payload` is that node id. */
export interface Site {
  start: number;
  end: number;
  payload: number;
}

/** A perceived leaf of the query tree, carrying the node id it resolves to. */
export interface Leaf {
  start: number;
  end: number;
  bytes: Uint8Array;
  node: number | null;
}

/** A stretch of the question another inference already grounded: its answer
 *  bytes over `[i, j)`, the node they name when the store holds them, and what
 *  the grounding cost.  It enters the search as a recognised completion, like
 *  a learnt terminal answer, so every rule that composes, decomposes, fuses,
 *  splices or joins a recognised piece applies to it — whatever grounded it. */
export interface Piece {
  i: number;
  j: number;
  bytes: Uint8Array;
  node?: number;
  cost: number;
}

// ── the deduction system the graph exploration runs on ───────────────────
//
// Three item kinds drive one lightest-derivation search over the Sema graph
// (see {@link GraphSearch.buildSearch}):
//   • Cover(p)            — the query is covered up to position p; the goal is
//                           Cover(query.length).
//   • Form(i,j,node,via)  — node names the span [i,j); `via` marks a node
//                           reached by walking an edge (vs. a recognised entry).
//   • Out(i,j,bytes,…)    — a span of OUTPUT bytes [i,j); `cover` marks it usable
//                           in a bridge, `rec` that it is a recognised
//                           completion (free to cover), `node` its id when known.
export type GItem =
  | { kind: "cover"; p: number }
  | {
    kind: "form";
    i: number;
    j: number;
    node: number;
    via: boolean;
    /** Set when this form was born by RECOMPOSING rewritten parts into a deeper
     *  learned whole (the fuse of ≥2 recognised completions that names an
     *  edge-bearing node).  Its onward continuation is free, not a
     *  STEP: once parts are recomposed into a learned form, following that form
     *  to its grounded answer is the recomposition completing — so the
     *  consolidated, more-explanatory reading wins over leaving the parts split.
     *  See {@link GraphSearch.fuse} and {@link GraphSearch.formRules}. */
    rcmp?: boolean;
    /** Set on a concept hop's ASKING form: the edge-less form `node` whose halo
     *  target the caller has not granted yet, held at the hop's own cost and
     *  span.  Popping it asks for the target; it leads nowhere itself, so it
     *  is never part of a final derivation (see {@link Licence}). */
    ask?: boolean;
    /** Set past a step the question does not name.  What is reached there is no
     *  answer, only MATERIAL: it may spell, with what stands beside it, a form
     *  a deposit learnt whole, and that form is what the question's parts came
     *  to together ({@link GraphSearch.fuse}). */
    unasked?: boolean;
  }
  | {
    kind: "out";
    i: number;
    j: number;
    bytes: Uint8Array;
    cover: boolean;
    rec: boolean;
    node?: number;
    /** Set on the out DERIVE-THROUGH produced: a produced fact's own contained
     *  entity (the subject the query never named) combined with the query's tail
     *  named a learned key, and that key's continuation is this out.  Part of
     *  {@link key} so the derived reading is a distinct chart item from the plain
     *  concatenation of the same bytes.  Named for what it does — derive THROUGH
     *  a produced fact — because `join` is already the confluence mechanism's
     *  `Provenance`, a different act at a different layer. */
    throughFact?: boolean;
  };
type OutItem = Extract<GItem, { kind: "out" }>;

/** What {@link GraphSearch.entityProposals} found inside one fact. */
interface EntityProposals {
  readonly proposed: ReadonlyMap<number, Uint8Array>;
  readonly source: ReadonlyMap<number, string>;
  readonly sites: ReadonlyArray<Site>;
}

// The cost ladder is a strict ORDERING, not tuned magic:
//   • Coverage dominates everything: leaving one query byte unrecognised (PASS)
//     outweighs any chain of graph steps a covering derivation could take, so
//     the search always prefers to recognise.
//   • A direct edge (STEP) is the cheapest move; fusing adjacent fragments is
//     free (cost 0) — it only re-NAMES a span, it does not advance the cover.
//   • A concept jump (CONCEPT) is dearer than a direct edge, so a literal
//     continuation is preferred to a synonym's.
// The ordering is the contract; the ratios set how far a cheaper move may be
// repeated before a dearer one wins (CONCEPT/STEP edges outweigh one hop).
//
// EXPORTED because the ladder is the ONE cost currency of the whole mind:
// think's grounding decider (pipeline.ts) weighs every mechanism's candidate
// answer in these same units, so a mechanism-level choice and a byte-level
// choice are the same kind of decision — a lightest derivation.
export const STEP = 1;
export const CONCEPT = 10;
export const PASS = 1000;
/** The cheapest local cost in the ladder: a recognised completion bridging into
 *  the cover.  Far below STEP, so connecting two recognised spans never disturbs
 *  the ordering — and, being the minimum per-position cost, it is the per-byte
 *  unit of the admissible search heuristic (see {@link GraphSearch.buildSearch}). */
export const MICRO = 1e-3;

/** Append `v` to the list at `mp[k]`, creating the list on first use. */
function pushInto<V>(mp: Map<number, V[]>, k: number, v: V): void {
  const a = mp.get(k);
  if (a) a.push(v);
  else mp.set(k, [v]);
}

/** One chosen span of the cover, left to right.  `node` is the graph node the
 *  span resolved to (when known) — for a recognised completion it is the chain's
 *  terminal node, the foothold the bridge walks edges from. */
export interface Seg {
  i: number;
  j: number;
  bytes: Uint8Array;
  rec: boolean;
  node?: number;
}

/** The BYTE TERM of a derivation's cost: how many bytes its bridge rule charged
 *  at PASS each — read back off the rule that charged them (`bridgeRule`:
 *  `o.rec ? MICRO : PASS * (o.j - o.i)`), so the split exists in ONE place and
 *  the engine's generic accumulator is left alone.
 *
 *  `derivation.cost - PASS * readBridgedBytes(derivation)` is therefore the
 *  derivation's DISCRETE work — the number a mechanism reports as `moves`, which
 *  the pipeline's one formula then prices together with `PASS * unaccounted`.
 *  The two readings of the byte term coincide by construction: the spans this
 *  sums are exactly the ones the chart could not recognise (`rec === false`),
 *  which are the spans the candidate leaves unaccounted. */
function readBridgedBytes(derivation: Derivation<GItem>): number {
  let bytes = 0;
  let node: Derivation<GItem> | undefined = derivation;
  while (node && node.rule) {
    const o = node.premises[1]?.item;
    if (o !== undefined && o.kind === "out" && o.rec === false) {
      bytes += o.j - o.i;
    }
    node = node.premises[0];
  }
  return bytes;
}

/** Read the chosen spans back off a derivation: the goal is a chain of bridge
 *  steps, each whose second premise is the `out` it crossed.  Walk the chain to
 *  the axiom and reverse into left-to-right order. */
function readCover(derivation: Derivation<GItem>): Seg[] {
  const segs: Seg[] = [];
  let node: Derivation<GItem> | undefined = derivation;
  while (node && node.rule) {
    const out = node.premises[1].item;
    if (out.kind === "out") {
      segs.push({
        i: out.i,
        j: out.j,
        bytes: out.bytes,
        rec: out.rec,
        node: out.node,
      });
    }
    node = node.premises[0];
  }
  segs.reverse();
  return segs;
}

/** One rule application inside the cover's lightest derivation — the FINEST
 *  grain of Sema's core reasoning, one node of the adapted A*LD proof tree.  `move`
 *  names which deduction rule fired (the reasoning act); `premises` and
 *  `conclusion` are the items it consumed and produced, each rendered as a
 *  positioned, possibly-node-bearing span; `cost` is the rule's local weight
 *  (STEP for a learned edge, CONCEPT for a synonym hop, 0 for a free fuse, …);
 *  `order` is its post-order position so a tracer can replay the proof in the
 *  order it was built (premises before conclusion). */
export interface DerivationStep {
  order: number;
  move: DerivationMove;
  premises: DerivationItem[];
  conclusion: DerivationItem;
  cost: number;
  /** The `order`s of the steps that produced this one's premises — the EXACT
   *  data-flow edges of the proof tree (a `bridge` names the `ground` whose
   *  `out` it crossed and the earlier `cover` it extended).  A premise that is
   *  an axiom (a seed leaf or form, never a rule conclusion) has no
   *  producer and contributes no edge, so this lists only the derived premises —
   *  the finest dependency structure the inference holds. */
  producers: number[];
}

/** A premise or conclusion of a {@link DerivationStep}, flattened from a {@link
 *  GItem} into the fields a rationale cares about. */
export interface DerivationItem {
  kind: "cover" | "form" | "out";
  /** `[i, j)` span for a form/out; for a cover item, `[p, p]`. */
  span: [number, number];
  /** The bytes an `out` carries (the only item kind that holds output bytes). */
  bytes?: Uint8Array;
  /** The graph node a form/out resolves to, when known. */
  node?: number;
}

// CLOSED ON PURPOSE — AND ONLY THIS ONE IS.  A derivation move is BRANCHED ON
// (`classifyMove`, the rationale's readers, MOVE_NOTE's fallback), so it is a
// closed union: adding one without teaching every reader is a compile error,
// which is what a closed vocabulary buys.  The MECHANISM names in
// `rationale.ts` are the opposite case — written and displayed, never
// branched on — and they stay free strings that COMPOSE with the nesting
// (`["respond", "think", "recognise"]`).  That asymmetry is deliberate; do not
// "fix" it by uniting the two (see test/126 for the pipeline half of it).
/** The reasoning act a derivation rule performs — the human name for which of
 *  {@link GraphSearch}'s rules fired, recovered from the rule's premise/
 *  conclusion shape (the rules carry no label, so this classifies by structure,
 *  the single place that maps rule geometry to a name). */
export type DerivationMove =
  | "axiom" // a seed: a perceived leaf or a recognised form
  | "follow-edge" // form→form via a continuation edge (STEP) — the core "what follows what"
  | "concept-hop" // form→form via a halo sibling's edge (CONCEPT) — a synonym jump
  | "voice" // form→out emitting an asker-voice substitute (articulation)
  | "ground" // form→out: a chain reached its terminal answer
  | "splice-connector" // out+out→out joined by a learnt connector (the in-search bridge)
  | "fuse" // out+out→out: adjacent fragments recomposed toward a learned form
  | "recompose" // out+out→form: a fused pair that names an edge-bearing node
  | "derive-through" // out→out: a produced fact's own contained subject + the query's tail names a learned key (derive the answer through the fact)
  | "bridge" // cover+out→cover: the cover frontier advanced across a span
  | "pool-vote" // N premises→conclusion, evidence pooled (combine:"sum" — see derive)
  | "step"; // any other single-premise move (fallback)

/** The chart's canonical key — an item's boundary signature (see
 *  {@link DeductionSystem.key}).  Module-level because the join license
 *  ({@link GraphSearch.cover}) names facts by the same key the chart does. */
function chartKey(it: GItem): string {
  if (it.kind === "cover") return "c" + it.p;
  if (it.kind === "form") {
    return `f${it.i}.${it.j}.${it.node}.${it.via ? 1 : 0}.${it.rcmp ? 1 : 0}${
      it.ask ? "?" : it.unasked ? "~" : ""
    }`;
  }
  return `o${it.i}.${it.j}.${it.cover ? 1 : 0}.${it.rec ? 1 : 0}.${
    it.throughFact ? 1 : 0
  }.${it.node ?? -1}.${latin1(it.bytes)}`;
}

/** The facts a derivation STANDS ON — every node-bearing `out` in its proof
 *  tree, premises before conclusions, each once. */
function factsOf(root: Derivation<GItem>): OutItem[] {
  return premisesFirst(root).flatMap(({ item }) =>
    item.kind === "out" && item.node !== undefined ? [item] : []
  );
}

/** Every derivation under `root`, itself last, each once and after its
 *  premises.  A derivation is as deep as the question is long, so the walk keeps
 *  its own stack. */
function premisesFirst(root: Derivation<GItem>): Derivation<GItem>[] {
  const out: Derivation<GItem>[] = [];
  const seen = new Set([root]);
  const open = [{ d: root, next: 0 }];
  while (open.length > 0) {
    const top = open[open.length - 1];
    if (top.next === top.d.premises.length) {
      out.push(top.d);
      open.pop();
      continue;
    }
    const p = top.d.premises[top.next++];
    if (seen.has(p)) continue;
    seen.add(p);
    open.push({ d: p, next: 0 });
  }
  return out;
}

/** The joins granted to the facts a derivation stood on: fact chart key → the
 *  conclusions {@link GraphSearch.deriveThrough} derives through it, computed
 *  once per fact (an empty list is an answer: that fact joins nothing). */
type JoinLicense = Map<
  string,
  ReadonlyArray<{ conclusion: GItem; cost: number }>
>;

/** THE ASYNC PREMISES A COVER USES, RESOLVED ONLY WHERE THE SEARCH REACHES THEM.
 *
 *  Two of the cover's rules need data the synchronous search cannot fetch — a
 *  connector splice (a bridge between two answers) and a concept hop (an
 *  edge-less form's halo sibling).  A
 *  rule fires only from popped premises, and the agenda pops in cost order up
 *  to the goal, so resolving them for every candidate beforehand would mostly
 *  feed rules the search never reaches: a query recognised whole would pay the
 *  bridges and halo reads of all its sub-forms, whose rewrites never leave the
 *  agenda before the one-STEP goal.
 *
 *  So the caller OFFERS what it can resolve; where the search reaches an offered
 *  key it uses a GRANTED value and ASKS for an ungranted one — a connector when
 *  its splice's premises meet, a concept target when the hop's conclusion, held
 *  as an asking form at the hop's own cost, is popped.  A run that asked
 *  nothing is the run every key resolved in advance would have made: the pops
 *  are decided only by the rules fired from popped items, a granted key fires
 *  the very rule it fired before, and an asking form that was never popped fired
 *  none.  So its cover is final.  A run that asked is PROVISIONAL: the caller
 *  grants the asked keys (the async reads the search cannot run) and covers
 *  again; every round grants at least one offered key, so the rounds end. */
export interface Licence<K, V> {
  /** Every key the caller can resolve. */
  readonly offered: ReadonlySet<K>;
  /** The keys resolved so far: their value, or null (nothing learnt). */
  readonly granted: ReadonlyMap<K, V | null>;
  /** Filled by the search: the offered keys it reached ungranted. */
  readonly asked: Set<K>;
}
/** Connectors, keyed `L,R` by answer-node ids, valued by the learnt glue. */
export type ConnectorLicence = Licence<string, Uint8Array>;
/** Concept hops, keyed by an edge-less form's node, valued by the node its
 *  halo sibling's edge leads to. */
export type ConceptLicence = Licence<number, number>;
/** Whether a run asked for anything — its cover is then provisional. */
function asked(
  concepts: ConceptLicence,
  connectors: ConnectorLicence | undefined,
): boolean {
  return concepts.asked.size > 0 || (connectors?.asked.size ?? 0) > 0;
}
/** Nothing offered: a cover with no async premises (a nested completion,
 *  articulation's revoicing). */
export function noLicence<K, V>(): Licence<K, V> {
  return { offered: new Set(), granted: new Map(), asked: new Set() };
}

/** Flatten a {@link GItem} into the {@link DerivationItem} a rationale shows. */
function derivationItem(it: GItem): DerivationItem {
  if (it.kind === "cover") return { kind: "cover", span: [it.p, it.p] };
  if (it.kind === "form") {
    return { kind: "form", span: [it.i, it.j], node: it.node };
  }
  return { kind: "out", span: [it.i, it.j], bytes: it.bytes, node: it.node };
}

/** Name the reasoning act a rule performed, from the shape of what it consumed
 *  and produced — the one mapping from rule geometry to a human move.  Mirrors
 *  the rule set in {@link GraphSearch.coverRules}/{@link formRules}/{@link
 *  outRules}/{@link fuse}; kept here beside {@link readCover} so the two readers
 *  of a derivation sit together. */
function classifyMove(
  premises: ReadonlyArray<GItem>,
  conclusion: GItem,
  articulating: boolean,
): DerivationMove {
  if (premises.length === 1) {
    const [p] = premises;
    if (p.kind === "form" && conclusion.kind === "form") {
      // form→form is an edge step; CONCEPT cost marks the synonym hop, but the
      // cost is on the rule, not the item — the caller passes it to refine this.
      return "follow-edge";
    }
    if (p.kind === "form" && conclusion.kind === "out") {
      // form→out: grounding to a terminal answer, or — under a substitution map —
      // the form emitting the asker's own wording (articulation's `voice`).
      if (!conclusion.rec) return "step";
      return articulating ? "voice" : "ground";
    }
    if (p.kind === "out" && conclusion.kind === "out") {
      // A JOIN derives through a produced fact's own contained subject.
      return "derive-through";
    }
    return "step";
  }
  if (premises.length === 2) {
    const [a, b] = premises;
    if (a.kind === "cover" || b.kind === "cover") return "bridge";
    if (conclusion.kind === "form") return "recompose";
    if (conclusion.kind === "out") {
      // A connector splice concatenates THREE pieces (l + link + r); a plain
      // fuse concatenates two (concat2).  Distinguish by BYTE width: a splice's
      // conclusion is wider than its two premises summed (the link sits between
      // them), whereas a fuse's conclusion is exactly their sum.  Position can't
      // tell them apart — in "icefire" the two rewrites are positionally
      // adjacent yet a connector is still spliced into the bytes.
      if (a.kind === "out" && b.kind === "out") {
        const summed = (a.bytes?.length ?? 0) + (b.bytes?.length ?? 0);
        return (conclusion.bytes?.length ?? 0) > summed
          ? "splice-connector"
          : "fuse";
      }
      return "fuse";
    }
  }
  return "step";
}

/** Walk a finished derivation into its rule applications, in post-order
 *  (premises before the conclusion they feed), deduplicating shared
 *  sub-derivations so a node reached by two rules is reported once.  This is the
 *  whole proof tree — every STEP, CONCEPT, fuse and bridge the lightest cover
 *  was built from — the finest granularity a rationale can reach. */
function readDerivation(
  root: Derivation<GItem>,
  articulating = false,
): DerivationStep[] {
  const steps: DerivationStep[] = [];
  // The `order` assigned to each already-emitted derivation node, so a later
  // step that consumes it as a premise can name it as a producer — the proof
  // tree's data-flow edge, preserved exactly.  Only RULE-bearing nodes (the
  // emitted steps) get an entry; an axiom premise (a seed leaf or form) has
  // no producer and contributes no edge.  `order` therefore stays
  // contiguous with `steps`, so producers index directly into the emitted list.
  const orderOf = new Map<Derivation<GItem>, number>();
  let order = 0;
  for (const d of premisesFirst(root)) {
    if (!d.rule) continue; // an axiom: a seed, reported as its consumer's premise
    const move = classifyMove(d.rule.premises, d.rule.conclusion, articulating);
    // Refine an edge step to a concept hop by its cost (CONCEPT > STEP).
    const refined: DerivationMove =
      move === "follow-edge" && d.rule.cost >= CONCEPT ? "concept-hop" : move;
    const producers: number[] = [];
    for (const p of d.premises) {
      const o = orderOf.get(p); // defined iff p was itself an emitted rule step
      if (o !== undefined) producers.push(o);
    }
    const myOrder = order++;
    orderOf.set(d, myOrder);
    steps.push({
      order: myOrder,
      move: refined,
      premises: d.premises.map((p) => derivationItem(p.item)),
      conclusion: derivationItem(d.item),
      cost: d.rule.cost,
      producers,
    });
  }
  return steps;
}

/** The lightest-derivation search over the Sema graph.  One instance binds the
 *  store, `maxGroup` (the fusible span ceiling), and the host it
 *  consults; {@link cover} then solves one query. */
export class GraphSearch {
  constructor(
    private readonly store: Store,
    private readonly maxGroup: number,
    /** The host whose capabilities the search consults: resolve (canonical node
     *  id of a byte span), recogniseSpan (the forms a produced fact holds, for
     *  the join), and chooseNext (distributional-evidence edge
     *  disambiguation when a recognised form has multiple continuations). */
    private readonly host: GraphSearchHost,
  ) {}

  /** What a form the question holds leads to: of several continuations, the one
   *  the evidence prefers (choice.ts, `chooseNext`). */
  private nextOf(node: number): number | undefined {
    const nx = this.store.nextFirst(node, 2);
    return (nx.length > 1 ? this.host.chooseNext?.(node) : undefined) ?? nx[0];
  }

  /** Explore the Sema graph for the lightest cover of the query and return its
   *  chosen spans left-to-right — WITH the derivation's total weight (the g
   *  value of the goal item, in the exported cost ladder), which think's
   *  grounding decider compares against the other mechanisms' candidates —
   *  or null if the query cannot be covered.
   *
   *  The search enters the graph at the recognised forms, over cover axioms of
   *  the query's atoms, and finds the forms that rewritten parts write together
   *  by fusing adjacent fragments on demand.  When `substitutions` is given,
   *  recognised forms emit substitute bytes directly (cost 0) — articulation
   *  splicing the asker's wording in.
   *
   *  Any learnt connector between two rewrites is spliced IN by the in-search
   *  connector rule (see {@link outRules}), so the returned spans already carry
   *  it — there is no post-pass.  With a {@link ConnectorLicence}, a cover
   *  returned while `connectors.asked` is non-empty is PROVISIONAL: grant the
   *  asked pairs and cover again. */
  cover(
    queryLen: number,
    sites: ReadonlyArray<Site>,
    concepts: ConceptLicence,
    leaves: ReadonlyArray<Leaf>,
    substitutions?: ReadonlyMap<number, Uint8Array>,
    connectors?: ConnectorLicence,
    /** When given, receives the lightest derivation — the full adapted A*LD proof
     *  tree as classified {@link DerivationStep}s.  Off by default, so the
     *  search pays nothing when no one inspects. */
    onDerivation?: (steps: DerivationStep[]) => void,
    /** Stretches of the query already grounded (see {@link Piece}). */
    pieces?: ReadonlyArray<Piece>,
  ): { segs: Seg[]; cost: number; moves: number } | null {
    this.entityMemo = new Map<string, EntityProposals>();
    concepts.asked.clear();
    if (connectors) connectors.asked.clear();
    // The query's own bytes, tiled from its perceived leaves.  A JOIN reads the
    // tail a produced fact's contained entity has to combine with, and the
    // search otherwise only ever sees positions, never the bytes behind them.
    const queryBytes = new Uint8Array(queryLen);
    for (const lf of leaves) {
      queryBytes.set(lf.bytes.subarray(0, lf.end - lf.start), lf.start);
    }
    // The nodes the query's recognition names — read ONCE, on the first join
    // that asks, instead of re-reading the memo per fact.
    let queryNodeSet: ReadonlySet<number> | undefined;
    const queryNodes = (): ReadonlySet<number> =>
      queryNodeSet ??= new Set<number>(
        (this.host.recogniseSpan?.(queryBytes)?.sites ?? []).map((s) =>
          s.payload
        ),
      );
    // THE JOIN DERIVES THROUGH THE FACTS THE DERIVATION STANDS ON — never
    // through every fact the exploration REACHES.  How many facts the search
    // reaches is set by how densely the corpus interconnects the forms on the
    // way (a dialogue hub's continuations, walked to their fixpoints, are
    // thousands), and pricing a join from each of them would make the work track
    // the corpus instead of the answer.  The expensive step runs on what the
    // lightest derivation CHOSE.
    //
    // So the search runs to its lightest derivation, the facts that derivation
    // stands on are LICENSED — their joins computed once — and it runs again
    // with those joins as ordinary rules of the same system, priced at the
    // fact's own cost + STEP.  A join's conclusion is itself a fact
    // the next derivation may stand on, so chains extend round by round until
    // no newly licensed fact joins anything: the depth is the answer's, never a
    // count.  A round is re-run only when a newly licensed fact DOES join, so a
    // query whose facts join nothing pays one search.
    //
    // The joins a covering round licensed are KEPT across a licence's re-covers:
    // a round that asked for nothing is the very round the next re-cover repeats
    // (see {@link Licence}), so its joins are the ones that re-cover would grant
    // again.
    const joins: JoinLicense = this.joinsKept.get(concepts) ?? new Map();
    this.joinsKept.set(concepts, joins);
    // Search-effort accounting (src/meter.ts): the chart's pops/pushes are
    // the cover's real cost, and a heuristic that stops being admissible
    // shows up as a pop count that explodes while the answer stays the same.
    const meter = this.host.meter;
    let derivation: Derivation<GItem> | null;
    for (;;) {
      const system = this.buildSearch(
        queryLen,
        sites,
        concepts,
        leaves,
        joins,
        substitutions,
        connectors,
        pieces,
      );
      const stats = meter ? { pops: 0, pushes: 0 } : undefined;
      derivation = lightestDerivation(system, stats);
      if (meter && stats) {
        meter.searches++;
        meter.searchPops += stats.pops;
        meter.searchPushes += stats.pushes;
      }
      // A round that ASKED for a connector is provisional: return it before any
      // join is licensed from a derivation the granted connectors may change.
      if (derivation === null || asked(concepts, connectors)) break;
      let joined = false;
      for (const fact of factsOf(derivation)) {
        const k = chartKey(fact);
        if (joins.has(k)) continue;
        if (meter) meter.joinFacts++;
        const granted = [
          ...this.deriveThrough(fact, queryBytes, queryLen, queryNodes),
        ].map((r) => ({ conclusion: r.conclusion, cost: r.cost }));
        joins.set(k, granted);
        if (granted.length > 0) joined = true;
      }
      if (!joined) break;
    }
    // When covering under a substitution map (articulation), a form→out rule is
    // the form EMITTING the asker's voice, not grounding to its own answer — so
    // tell the reader to name those moves `voice` rather than `ground`.
    if (derivation && onDerivation) {
      onDerivation(readDerivation(derivation, substitutions !== undefined));
    }
    return derivation
      ? {
        segs: readCover(derivation),
        cost: derivation.cost,
        moves: derivation.cost - PASS * readBridgedBytes(derivation),
      }
      : null;
  }

  /** The weighted deduction system the graph exploration solves (the four
   *  reductions of adapted A*LD live in {@link lightestDerivation}; this only states the
   *  items, axioms, goal, and rules — see {@link GItem} for the item kinds).
   *
   *  Forms that span across leaves are discovered BY the rules, which fuse
   *  adjacent fragments: a completion with its neighbour may spell a deeper
   *  learned form, recovered canonically by {@link resolve}. */
  private buildSearch(
    queryLen: number,
    sites: ReadonlyArray<Site>,
    concepts: ConceptLicence,
    leaves: ReadonlyArray<Leaf>,
    joins: JoinLicense,
    substitutions?: ReadonlyMap<number, Uint8Array>,
    connectors?: ConnectorLicence,
    pieces?: ReadonlyArray<Piece>,
  ): DeductionSystem<GItem> {
    const W = this.maxGroup; // fusible span ceiling (shortest composite bound)
    const nodeBytes = (n: number) => this.store.bytesPrefix(n, ALL);

    // Finalised `out` items, indexed for the binary (bridge, fuse) rules.
    const coversDone = new Set<number>();
    const outsByStart = new Map<number, OutItem[]>();
    const outsByEnd = new Map<number, OutItem[]>();
    const outsByNode = new Map<number, OutItem[]>();
    const coverableByStart = new Map<number, OutItem[]>();

    // Index the offered connectors by their left and right answer-node, so the
    // connector rule iterates only this out's FEW offered partners (selective,
    // and for the N-ary case O(parts) keys) instead of scanning every position
    // pair — what keeps the in-search bridge bounded when many parts are
    // recognised at once.
    const linksByLeft = new Map<number, Array<[number, string]>>();
    const linksByRight = new Map<number, Array<[number, string]>>();
    if (connectors) {
      for (const key of connectors.offered) {
        const comma = key.indexOf(",");
        const l = Number(key.slice(0, comma));
        const r = Number(key.slice(comma + 1));
        pushInto(linksByLeft, l, [r, key]);
        pushInto(linksByRight, r, [l, key]);
      }
    }

    // A SPAN'S CHEAPEST COMPLETION DOMINATES THE REST.  Coverage is positional:
    // every recognised completion of [i, j) advances the cover from i to j at
    // the same MICRO, so for the goal only the cheapest matters.  What else a
    // completion can do turns on its BYTES — fuse it with a neighbour, splice a
    // connector, join through it — and those rules fire from the completion the
    // search would stand on for that span, never from every alternative it
    // reached, as the join license does: a greeting's thousands
    // of replies are each a fixpoint at the same depth, and would each be fused
    // with its neighbours and canonically resolved.
    //
    // So a form or completion of [i, j) whose cost has reached that of a
    // completion of [i, j) already yielded is DOMINATED and fires nothing: every
    // completion it could lead to costs at least as much (local costs are
    // non-negative and a form's rules keep its span), and a tie goes to the one
    // yielded first — the evidence-preferred continuation, yielded first by
    // {@link formRules}.  This is also what makes the stop-here offer a real
    // horizon: a chain deeper than its first hop's stop (STEP + CONCEPT) is
    // dominated by it, though the PASS-priced goal would buy a thousand hops to
    // look for one more byte.
    const spanBest = new Map<number, { cost: number; item: GItem }>();
    const spanOf = (i: number, j: number) => i * (queryLen + 1) + j;
    const completes = (it: GItem): it is OutItem =>
      it.kind === "out" && it.rec && it.cover;
    const dominated = (it: GItem, cost: number): boolean => {
      if (it.kind === "cover") return false;
      if (it.kind === "out" && !completes(it)) return false;
      const best = spanBest.get(spanOf(it.i, it.j));
      // Material crosses no span, so what it costs is weighed against nothing
      // but how far a chain is worth following unasked: a concept's hop.
      if (it.kind === "form" && it.unasked) {
        return best !== undefined && best.cost + CONCEPT <= cost;
      }
      if (best === undefined || best.cost > cost) {
        if (completes(it)) spanBest.set(spanOf(it.i, it.j), { cost, item: it });
        return false;
      }
      return best.item !== it &&
        (it.kind !== "out" || chartKey(best.item) !== chartKey(it));
    };
    const completing = function* (
      rules: Iterable<Rule<GItem>>,
      costOf: (it: GItem) => number,
    ): Iterable<Rule<GItem>> {
      for (const r of rules) {
        const c = r.conclusion;
        if (completes(c)) {
          let cost = r.cost;
          for (const p of r.premises) cost += costOf(p);
          const s = spanOf(c.i, c.j);
          const best = spanBest.get(s);
          if (best === undefined || cost < best.cost) {
            spanBest.set(s, { cost, item: c });
          }
        }
        yield r;
      }
    };
    const meter = this.host.meter;

    return {
      key: chartKey,
      *axioms() {
        yield { item: { kind: "cover", p: 0 }, cost: 0 };
        // One out per tree leaf, with the node it is.
        for (const lf of leaves) {
          yield {
            item: {
              kind: "out",
              i: lf.start,
              j: lf.end,
              bytes: lf.bytes,
              cover: true,
              rec: false,
              node: lf.node ?? undefined,
            },
            cost: 0,
          };
        }
        for (const s of sites) {
          yield {
            item: {
              kind: "form",
              i: s.start,
              j: s.end,
              node: s.payload,
              via: false,
            },
            cost: 0,
          };
        }
        for (const p of pieces ?? []) {
          yield {
            item: {
              kind: "out",
              i: p.i,
              j: p.j,
              bytes: p.bytes,
              cover: true,
              rec: true,
              node: p.node,
            },
            cost: p.cost,
          };
        }
      },
      isGoal: (it) => it.kind === "cover" && it.p === queryLen,
      // Whatever an item is, the cover still has to cross it or what lies past
      // it: one bridge at least, and a bridge is never cheaper than MICRO.  It
      // may cross any number of bytes at that price, so no count of them bounds
      // the cost.
      heuristic: (it) => it.kind === "cover" && it.p === queryLen ? 0 : MICRO,
      rules: (it, costOf) => {
        if (it.kind === "cover") {
          return this.coverRules(it, coversDone, coverableByStart);
        }
        if (dominated(it, costOf(it))) {
          if (meter) meter.searchDominated++;
          return [];
        }
        if (it.kind === "form") {
          return completing(
            this.formRules(it, concepts, substitutions, nodeBytes),
            costOf,
          );
        }
        return completing(
          this.outRules(it, {
            W,
            coversDone,
            outsByStart,
            outsByEnd,
            outsByNode,
            coverableByStart,
            linksByLeft,
            linksByRight,
            connectors,
            joins,
          }),
          costOf,
        );
      },
    };
  }

  /** cover(p): the BRIDGE rule — extend the cover across any coverable out that
   *  begins at p, stepping the frontier from p to that out's end.
   *
   *  This is what links the rewritten parts of a multi-form answer.  An out is
   *  either a recognised completion (`rec`, free) or a literal span the query
   *  carried between known forms — the connective: a space, comma, period,
   *  newline, or any run of bytes that was never recognised.  Bridging a literal
   *  costs PASS per byte (so the search still prefers to recognise), but it is
   *  the cheapest — indeed only — way to cross a gap that has no learned form,
   *  and it KEEPS that connective in the cover chain, so the asker's own linking
   *  material reappears when it still coheres ("ice, fire" → "cold, hot", not
   *  "coldhot").  A recognised completion bridges for a tiny ε (1e-3, far below
   *  STEP), so a single connected span beats two separate ones on coherence
   *  without disturbing the cost ladder's ordering.
   *
   *  Marks p finalised so the symmetric out-side bridge ({@link outRules}) can
   *  fire for outs that arrive after their start position is covered. */
  private *coverRules(
    it: Extract<GItem, { kind: "cover" }>,
    coversDone: Set<number>,
    coverableByStart: Map<number, OutItem[]>,
  ): Iterable<Rule<GItem>> {
    coversDone.add(it.p);
    for (const o of coverableByStart.get(it.p) ?? []) {
      yield this.bridgeRule(it, o);
    }
  }

  /** The BRIDGE rule, built once for its two arrival orders (cover-first in
   *  {@link coverRules}, out-first in {@link outRules}): ε for a recognised
   *  completion; PASS per byte for a literal connective — kept in the cover
   *  so the asker's own connector survives where it fits.  ONE definition of
   *  the cost expression, so the ladder's application cannot drift between
   *  the two sides. */
  private bridgeRule(
    cover: Extract<GItem, { kind: "cover" }>,
    o: OutItem,
  ): Rule<GItem> {
    return {
      premises: [cover, o],
      conclusion: { kind: "cover", p: o.j },
      cost: o.rec ? MICRO : PASS * (o.j - o.i),
    };
  }

  /** The connector-SPLICE rule for an oriented (l, r) pair, or null when the
   *  pair does not qualify — the ONE body behind {@link outRules}' two
   *  mirror loops (this-as-left over offered right partners, this-as-right
   *  over offered left partners).  Fires only when both sides are
   *  recognised, r starts at or after l ends, and the gap between them is
   *  empty or wholly recognised — never across the asker's own literal
   *  separator — and the pair's connector is granted and learnt.  A qualifying
   *  pair not yet granted is ASKED for (see {@link ConnectorLicence}). */
  private trySplice(
    l: OutItem,
    r: OutItem,
    key: string,
    licence: ConnectorLicence,
    outsByEnd: Map<number, OutItem[]>,
  ): Rule<GItem> | null {
    if (!l.rec || !r.rec || r.i < l.j) return null;
    if (!this.gapRecognised(l.j, r.i, outsByEnd)) return null;
    const link = licence.granted.get(key);
    if (link === undefined) licence.asked.add(key);
    if (!link) return null;
    return {
      premises: [l, r],
      conclusion: {
        kind: "out",
        i: l.i,
        j: r.j,
        bytes: concatBytes([l.bytes, link, r.bytes]),
        cover: true,
        rec: true,
        node: r.node,
      },
      cost: 0,
    };
  }

  /** form(i,j,node,via): follow the graph out of `node`, or (in articulation)
   *  emit its substitute voice directly. */
  private *formRules(
    it: Extract<GItem, { kind: "form" }>,
    concepts: ConceptLicence,
    substitutions: ReadonlyMap<number, Uint8Array> | undefined,
    nodeBytes: (n: number) => Uint8Array,
  ): Iterable<Rule<GItem>> {
    // An asking form reached the agenda's front: the hop it stands for is due.
    if (it.ask) {
      concepts.asked.add(it.node);
      return;
    }
    // Articulation: emit voice bytes at the recognised span; the hop/concept/
    // emit chain is suppressed — the form contributes only its substitute.
    if (substitutions) {
      const voice = substitutions.get(it.node);
      if (voice !== undefined) {
        yield {
          premises: [it],
          conclusion: {
            kind: "out",
            i: it.i,
            j: it.j,
            bytes: voice,
            cover: true,
            rec: true,
            node: it.node,
          },
          cost: 0,
        };
      }
      return;
    }

    if (it.via) {
      // A CHAIN hop (this form was itself reached by following an edge): the
      // question names it, or the node is what the chain reached (choice.ts,
      // `chainNext`) and it stops here at no cost.
      const next = it.unasked ? undefined : this.host.chainNext?.(it.node);
      const stop = (cost: number): Rule<GItem> => ({
        premises: [it],
        conclusion: {
          kind: "out",
          i: it.i,
          j: it.j,
          bytes: nodeBytes(it.node),
          cover: !it.unasked,
          rec: true,
          node: it.node,
        },
        cost,
      });
      if (next !== undefined) {
        // An edge costs STEP, the first hop as the fifth, so a chain costs its
        // length and the lightest derivation is the SHORTEST that ends.
        yield {
          premises: [it],
          conclusion: { kind: "form", i: it.i, j: it.j, node: next, via: true },
          cost: STEP,
        };
        // Stopping before what the question names is dearer than one more hop:
        // it wins only where going on dead-ends in what was already reached.
        yield stop(CONCEPT);
        return;
      }
      const onward = this.store.nextFirst(it.node, 2);
      if (onward.length > 0) {
        yield stop(0);
        // At a fork nothing says which way: no step is explored.
        if (onward.length === 1) {
          yield {
            premises: [it],
            conclusion: {
              kind: "form",
              i: it.i,
              j: it.j,
              node: onward[0],
              via: true,
              unasked: true,
            },
            cost: STEP,
          };
        }
        return;
      }
      // The chain reached a node nothing follows: a genuine fixpoint, and what
      // was reached.  Its parts may lead on, but the question holds none of them:
      // a hop from one is a step nobody asked, like any past the first.  This out
      // costs 0, so a fixpoint beats any premature stop at the same depth.
      yield {
        premises: [it],
        conclusion: {
          kind: "out",
          i: it.i,
          j: it.j,
          bytes: nodeBytes(it.node),
          cover: !it.unasked,
          rec: true,
          node: it.node,
        },
        cost: 0,
      };
    } else {
      // The FIRST hop out of a recognised site.
      const next = this.nextOf(it.node);
      if (next !== undefined) {
        yield {
          premises: [it],
          conclusion: {
            kind: "form",
            i: it.i,
            j: it.j,
            node: next,
            via: true,
            rcmp: it.rcmp,
          },
          // A recomposed form's continuation is FREE: the two (or more) parts
          // were already paid for as their own rewrites, and the single
          // consolidated span saves one cover-bridge versus leaving them
          // split — so charging 0 here makes the grounded whole (e.g.
          // "DE"→F) strictly beat the split ("D","E") by exactly that saved
          // bridge, deterministically.
          cost: it.rcmp ? 0 : STEP,
        };
        return;
      }
      // Recognised but edge-less: borrow a concept (halo) sibling's edge.  No
      // edge and no concept means the form leads nowhere — it yields no rule, so
      // a query of only such forms produces no derivation, and think is silent.
      // An offered form not yet granted yields the hop's ASKING form at the
      // hop's own cost and span (see {@link Licence}).
      if (!concepts.offered.has(it.node)) return;
      const target = concepts.granted.get(it.node);
      if (target === undefined) {
        yield {
          premises: [it],
          conclusion: {
            kind: "form",
            i: it.i,
            j: it.j,
            node: it.node,
            via: true,
            ask: true,
          },
          cost: CONCEPT,
        };
      } else if (target !== null) {
        yield {
          premises: [it],
          conclusion: {
            kind: "form",
            i: it.i,
            j: it.j,
            node: target,
            via: true,
          },
          cost: CONCEPT,
        };
      }
    }
  }

  /** {@link entityProposals}, per fact BYTES — a pure function of them while
   *  the store is read-only (one response), so a fact the chart reaches as
   *  several items is scanned once.  Reset at the top of {@link cover}. */
  private entityMemo = new Map<string, EntityProposals>();
  /** The joins licensed under one cover's {@link Licence}, kept across its
   *  re-covers (see {@link cover}). */
  private readonly joinsKept = new WeakMap<ConceptLicence, JoinLicense>();
  /** The ENTITIES a produced fact's bytes hold — the candidates a join may
   *  travel through: the THINGS (`thingsIn`, lent by the host), the same set
   *  the walk's pivot reads.  The SOURCE of each proposal (exact or canonical
   *  spelling) travels with it, so a refusal names which reading proposed the
   *  candidate.  Memoised per fact bytes ({@link entityMemo}). */
  private entityProposals(factBytes: Uint8Array): EntityProposals {
    const memoKey = latin1(factBytes);
    const hit = this.entityMemo.get(memoKey);
    if (hit !== undefined) return hit;
    const sites = this.host.recogniseSpan?.(factBytes)?.sites ?? [];
    const proposed = new Map<number, Uint8Array>();
    const source = new Map<number, string>();
    // THE THINGS THE FACT HOLDS — the walk's pivot reads the same (`thingsIn`):
    // learnt whole, leading on, in the fact's spelling or its canonical one.
    // The key is formed from the thing's STORED spelling (`gustaf molander` +
    // the tail), so its bytes are the store's.  A bare host keeps the
    // recognised sites that are things.
    const things = this.host.thingsIn?.(factBytes) ??
      sites.filter((s) =>
        s.payload >= 0 && this.store.hasNext(s.payload) &&
        this.store.learntWhole(s.payload)
      ).map((s) => ({ id: s.payload, canonical: false }));
    for (const t of things) {
      proposed.set(t.id, this.store.bytesPrefix(t.id, ALL));
      source.set(t.id, t.canonical ? "canonical spelling" : "recognised site");
    }
    const out = { proposed, source, sites };
    this.entityMemo.set(memoKey, out);
    return out;
  }

  /** DERIVE-THROUGH — one more `premises → conclusion + cost` rule of the system
   *  {@link buildSearch} hands to {@link lightestDerivation}, the same kind of
   *  rule as `fuse`/`recompose`.  It derives the answer THROUGH a produced fact,
   *  without the intermediate key being named in the query.
   *
   *  A produced fact (`fact.node`) carries the subject the query reached but
   *  never wrote; the query's remaining tail names the relation to follow from
   *  it.  The pair IS a learned key — `"<entity><tail>"` — so the rule asks the
   *  store for that key's continuation and, when it exists, concludes with the
   *  fact reached through it.  On the ladder it is one STEP: a direct edge,
   *  exactly as following a literal continuation is.  Deterministic and
   *  point-probed (`resolve` + `nextFirst`, no scan), so it adds no read that
   *  grows with the corpus.  Asked ONCE per fact a lightest derivation stood on
   *  (the join license, {@link cover}) — never per fact the exploration merely
   *  reached — so the number of facts it prices is the answer's, not the
   *  corpus's.  The move is visible in the rationale as its own act
   *  (`classifyMove` reports `derive-through`), distinct from the
   *  byte-concatenating `fuse`/`splice` — and named `derive-through` rather than
   *  `join` so it cannot be read as the confluence mechanism's `Provenance`. */
  private *deriveThrough(
    fact: OutItem,
    queryBytes: Uint8Array,
    queryLen: number,
    queryNodes: () => ReadonlySet<number>,
  ): Iterable<Rule<GItem>> {
    if (!this.host.recogniseSpan) return;
    const tail = queryBytes.subarray(fact.j, queryLen);
    if (tail.length === 0) return;
    // Report ONLY the invocations that could have joined: a derivation stands on
    // node-bearing outs of every width, including the one-byte outs the cover
    // bridges with.  A form shorter than one window is
    // not a fact a join could travel through, so it is not a refusal worth
    // reporting; W is the same line the rest of the mind draws between a chance
    // overlap and a form.
    const reportable = fact.bytes.length >= this.maxGroup;
    // The entity candidates are the forms the fact's own bytes CONTAIN — the
    // same recogniser the query went through, so the evidence standard is the
    // query's.  A byte atom is never a subject; the fact's own node is the span
    // itself, not an entity inside it.  An entity is a thing: learnt whole,
    // leading on (`entityProposals`).
    const { proposed, source, sites: factSites } = this.entityProposals(
      fact.bytes,
    );
    // THE QUERY'S OWN SUBJECT, CANONICALLY: the store's nodes are canonical, so
    // `Eiffel Tower country` in the query is the deposited `eiffel tower
    // country`.  Read from the recognition the response already computed
    // (`queryNodes`, once per cover), never from a second offset scan.
    const leading = [...proposed]
      .filter(([payload]) =>
        payload !== fact.node && !queryNodes().has(payload)
      )
      .map(([payload, bytes]) => ({ payload, bytes }));
    // …then prefer the entity the query did NOT name, and the MAXIMAL one.  The
    // join exists to reach the subject the query never wrote, so:
    //   • a candidate the query already contains is the query's OWN subject, and
    //     following its fact answers about that subject instead of the inferred
    //     one ("Gustaf Molander spouse date of death" is not asking for
    //     Gustaf's);
    //   • a candidate contained in a longer one is not the entity the fact
    //     introduces ("Timur" must not win over "Timur Bekmambetov").
    // Byte work over bytes already read, and the pruning REMOVES the
    // resolve()/nextFirst() probes these candidates would have paid.
    if (leading.length === 0) {
      if (this.host.meter) this.host.meter.joinNoEntity++;
      if (reportable) {
        // Report WHAT the recognition returned, not just that nothing led: the
        // count and the first few site texts are the difference between "the
        // fact was not recognised" and "it was recognised but nothing led".
        const seen = factSites.slice(0, 3).map((s) =>
          this.store.bytesPrefix(s.payload, ALL)
        );
        this.host.reportSearch?.(
          "deriveThroughMiss",
          [fact.bytes, tail, ...seen],
          `no entity inside the fact leads anywhere — ${factSites.length} site(s) recognised inside it`,
        );
      }
    }
    const candidates = leading
      .filter((c, _i, all) =>
        !all.some((o) =>
          o.bytes.length > c.bytes.length && indexOf(o.bytes, c.bytes, 0) >= 0
        )
      );
    for (const c of candidates) {
      // THE SHORTEST TAIL PREFIX WHOSE KEY ALSO LEADS SOMEWHERE.
      //
      // The conclusion covers only that prefix, so the rest of the tail stays
      // for the step after — which is what CHAINING is.
      //
      // A KEY THAT RESOLVES IS NOT ENOUGH: `Sweden ` (a trailing space) may be a
      // node that leads NOWHERE while the key that names the fact (`sweden
      // capital`) sits one prefix further.  The loop asks BOTH questions before
      // accepting, and keeps looking otherwise.
      //
      // EXACT FIRST, THEN CANONICAL: the corpus holds both identities.
      let key: number | null = null;
      let used = 0;
      // The continuation the accepted key leads to, which the loop read to
      // accept it.
      let next: number | null = null;
      let keyBytes = c.bytes;
      // THE CANDIDATE ENDS ARE THE PREFIXES THAT ARE STORED NODES, ASCENDING.
      // The key is `entity + prefix`, and it names a relation exactly when that
      // concatenation IS a node — so the ends come from a content-addressed
      // probe per offset (the host's `contentKeyEnds`, the learning path's own
      // mechanism: one leaf walk plus one `findBranch` per offset, no `resolve`),
      // never from the fold's boundaries.  A boundary is not a proxy: a stored
      // member's end is the end of ITS OWN stream, and the fold never cuts at a
      // stream's end.  The order stays SHORTEST FIRST, which is a semantic law,
      // not an optimisation (test/106, test/108 pin it).
      //
      // A host that cannot answer falls back to every prefix: exact and
      // complete, at a `resolve` per offset.  A host that CAN answer is
      // authoritative even when it answers "none" — if no prefix is a node then
      // no key exists to resolve, so enumerating would only pay nulls.  (A key
      // reachable through the CANONICAL equivalence alone and ending off every
      // node end is therefore not tried here; that dimension is unreachable on
      // this path by construction and is not part of the exact-key law.)
      const ends = this.host.contentKeyEnds?.(c.bytes, tail);
      const candidateEnds = function* (): Generator<number> {
        if (ends !== undefined) {
          yield* ends;
          return;
        }
        for (let p = 1; p <= tail.length; p++) yield p;
      };
      for (const len of candidateEnds()) {
        keyBytes = concat2(c.bytes, tail.subarray(0, len));
        const k = this.host.resolve(keyBytes) ??
          this.host.canonResolve?.(keyBytes) ??
          null;
        if (k === null) continue;
        const chosen = this.nextOf(k);
        if (chosen === undefined) continue;
        key = k;
        used = len;
        next = chosen;
        break;
      }
      if (key === null) {
        if (this.host.meter) this.host.meter.joinNoKey++;
        if (reportable) {
          this.host.reportSearch?.(
            "deriveThroughMiss",
            [c.bytes, tail, keyBytes],
            `no learnt key names this entity and tail together ` +
              `(candidate #${c.payload}, from the ${
                source.get(c.payload) ?? "unknown"
              } source)`,
          );
        }
        continue;
      }
      if (this.host.meter) this.host.meter.joinFired++;
      yield {
        premises: [fact],
        conclusion: {
          kind: "out",
          i: fact.i,
          j: fact.j + used,
          bytes: this.store.bytesPrefix(next!, ALL),
          cover: true,
          rec: true,
          node: next!,
          throughFact: true,
        },
        cost: STEP,
      };
    }
  }

  /** out(i,j,bytes,…): index it for the binary rules, then offer splicing a
   *  learnt connector (the in-search bridge), bridging (cover(i) ∧ this →
   *  cover(j)), fusing with an adjacent finalised out, and — for a LICENSED
   *  fact — JOINING the entity it contains with the query's tail
   *  ({@link deriveThrough}, granted in {@link cover}). */
  private *outRules(
    it: OutItem,
    ctx: {
      W: number;
      coversDone: Set<number>;
      outsByStart: Map<number, OutItem[]>;
      outsByEnd: Map<number, OutItem[]>;
      outsByNode: Map<number, OutItem[]>;
      coverableByStart: Map<number, OutItem[]>;
      linksByLeft: ReadonlyMap<number, Array<[number, string]>>;
      linksByRight: ReadonlyMap<number, Array<[number, string]>>;
      connectors?: ConnectorLicence;
      joins: JoinLicense;
    },
  ): Iterable<Rule<GItem>> {
    const { coversDone, outsByStart, outsByEnd, coverableByStart } = ctx;
    const outsByNode = ctx.outsByNode;
    const byRight = ctx.linksByRight;
    pushInto(outsByStart, it.i, it);
    pushInto(outsByEnd, it.j, it);
    if (it.rec && it.cover && it.node !== undefined) {
      pushInto(outsByNode, it.node, it);
    }
    if (it.cover) pushInto(coverableByStart, it.i, it);

    // ── connector rule (the BRIDGE, in-search) ──────────────────────────
    // A connector keyed `L,R` carries everything a learnt whole holds BETWEEN
    // answer L and answer R — for an N-ary whole, that includes the interior
    // answers (see {@link Mind.resolveGroupConnectors}).  Splicing it joins L and
    // R into one recognised span L+connector+R, priced inside the search.  The
    // rule fires for ADJACENT parts (R begins where L ends) AND across a gap that
    // is ITSELF wholly recognised (an interior answer absorbed into the whole,
    // Points 2 & 5) — but NEVER across the asker's own unrecognised separator (a
    // space, comma), so "ice fire" stays "cold hot", never "cold or hot".
    //
    // Cost stays bounded by iterating only the FEW offered connector targets of
    // this out's node (links are selective and, for the N-ary case, keyed first→
    // later — O(parts), not O(parts²)), and matching them against finalised outs
    // by node id, rather than scanning every position pair.  A pair is bridged
    // only once its two premises have met here ({@link ConnectorLicence}).
    const byLeft = ctx.linksByLeft;
    const licence = ctx.connectors;
    if (licence && it.rec && it.cover && it.node !== undefined) {
      // L = this out, R = a later out whose node is an offered target.
      for (const [rNode, key] of byLeft.get(it.node) ?? []) {
        for (const r of outsByNode.get(rNode) ?? []) {
          const rule = this.trySplice(it, r, key, licence, outsByEnd);
          if (rule) yield rule;
        }
      }
      // R = this out, L = an earlier out whose node has an offered target here.
      for (const [lNode, key] of byRight.get(it.node) ?? []) {
        for (const l of outsByNode.get(lNode) ?? []) {
          const rule = this.trySplice(l, it, key, licence, outsByEnd);
          if (rule) yield rule;
        }
      }
    }

    // The BRIDGE, fired from the out side: cover(i) ∧ this → cover(j).  Same
    // rule as coverRules, the other order of arrival — an out finalised after
    // its start was already covered.  Either way the connective (this out, when
    // unrecognised) is carried into the cover chain so the asker's own link
    // survives between the rewritten parts.
    if (it.cover && coversDone.has(it.i)) {
      yield this.bridgeRule({ kind: "cover", p: it.i }, it);
    }

    for (const r of outsByStart.get(it.j) ?? []) yield* this.fuse(it, r, ctx.W);

    for (const l of outsByEnd.get(it.i) ?? []) yield* this.fuse(l, it, ctx.W);

    // ── DERIVE-THROUGH (one more rule of the DeductionSystem this module builds)
    // A produced fact may CONTAIN the subject the query never named; the query's
    // remaining tail then names the relation to follow FROM that subject.  The
    // pair (contained entity, tail) is itself a learned key, and its
    // continuation is the derived answer — a genuine relational join, distinct
    // from the confluence mechanism's `join` PROVENANCE — and not the
    // juxtaposition the cover produces when the intermediate key IS named.
    // On the ladder and memoised by {@link key} like every rule, but fired only
    // for a fact the cover has LICENSED (a fact a lightest derivation stood on —
    // see {@link cover}), from the joins computed for it once.
    for (const g of ctx.joins.get(chartKey(it)) ?? []) {
      yield { premises: [it], conclusion: g.conclusion, cost: g.cost };
    }
  }

  /** Whether the query span [from, to) is wholly covered by RECOGNISED outs —
   *  the test that lets a connector jump across INTERIOR answers (an N-ary whole)
   *  but never across the asker's own unrecognised framing (a space or comma the
   *  asker wrote between parts).  Empty span (from === to, the adjacent case) is
   *  trivially recognised.  Otherwise step right-to-left: from `to`, find a
   *  recognised out ending there and continue from its start, until reaching
   *  `from`.  Greedy-longest is sufficient here — the spans in play are the few
   *  recognised answers of one query, not a general interval cover. */
  private gapRecognised(
    from: number,
    to: number,
    outsByEnd: Map<number, OutItem[]>,
  ): boolean {
    let pos = to;
    while (pos > from) {
      let stepped = -1;
      for (const o of outsByEnd.get(pos) ?? []) {
        if (o.rec && o.cover && o.i >= from && o.i < pos) {
          stepped = Math.min(
            stepped === -1 ? o.i : stepped,
            o.i,
          );
        }
      }
      if (stepped < 0) return false; // a position not spanned by a recognised out
      pos = stepped;
    }
    return true;
  }

  /** Fuse two adjacent finalised outs — the search's own discovery of forms the
   *  question does not write: a completion and its neighbour may spell a form a
   *  deposit learnt whole.  The forms the question writes are no discovery here:
   *  recognition read every one, wherever it was cut, and the gates chose among
   *  them.  The fused span enters the graph as a form the moment it names one,
   *  and lives on as an intermediate out while no wider than a window, so that a
   *  completion fuses with a neighbour of several bytes and not only of one. */
  private *fuse(l: OutItem, r: OutItem, W: number): Iterable<Rule<GItem>> {
    const bytes = concat2(l.bytes, r.bytes);
    // A completed rewrite (rec) must not be absorbed into an INTERIOR piece of a
    // one-shot phrase: that lets the piece's continuation swallow the inter-part
    // gap and corrupt the answer ("cold"+" " → "cold " ⊂ "cold or hot").  So a
    // completion fuses into a node only where a deposit learnt it whole (`4+3`,
    // a fact's context).
    const named = l.rec || r.rec ? this.host.resolve(bytes) : null;
    const node = named !== null && this.store.learntWhole(named)
      ? named
      : undefined;
    if (node === undefined && bytes.length > W) return;
    yield {
      premises: [l, r],
      conclusion: {
        kind: "out",
        i: l.i,
        j: r.j,
        bytes,
        cover: false,
        rec: false,
        node,
      },
      cost: 0,
    };
    if (node !== undefined) {
      // A RECOMPOSITION: two already-rewritten parts (both rec completions)
      // fused into a node that itself CONTINUES.  Tag the form so its onward
      // step is free (see formRules) — the graph learned this whole,
      // so following it to its grounded answer must win over leaving the parts
      // apart.  One side rewritten alone keeps the normal STEP cost.
      const recomposed = l.rec && r.rec && this.store.hasNext(node);
      yield {
        premises: [l, r],
        conclusion: {
          kind: "form",
          i: l.i,
          j: r.j,
          node,
          via: false,
          rcmp: recomposed,
        },
        cost: 0,
      };
    }
  }
}
