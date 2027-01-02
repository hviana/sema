// derivation.ts — the derivation unit and the one closure it is governed by.
//
// THE CLOSURE, in the quantities this engine already has:
//
//   A derivation is CLOSED for a query when the structure it built accounts for
//   the query's REMAINDER under the engine's own identity and admission rules,
//   and every step is priced on the one ladder.
//
// WHAT THE CLOSURE READS, AND WHAT IT NEVER READS.  It reads the state and the
// proposed continuation, and nothing else: no mechanism, no store, no context,
// no producer.  So a product may be consumed by ANY transition the closure admits,
// and composition is the next transition of the same state.
//
// THE TWO WITNESSES ARE THE LAYER'S.  `contains` (is the step a continuation of
// this product?) and `reaches` (does it reach structure this derivation has not
// consumed?) are resolved by the layer that knows the structure, and handed in:
// a predicate that probed the store for every candidate would raise the cost of
// a step.
//
// WHO ANSWERS WHAT:
//
//   ENGAGEMENT   does the step touch what the question owes?   `carries`: admits,
//                                                              consumes nothing
//   PROGRESS     does it reach structure not yet consumed?     `reaches`: admits,
//                                                              and consumes what
//                                                              its window carries
//   ACCOUNTING   what does the step price?                     the span, into
//                                                              `accounted`
//   CLOSURE      is the question's material accounted for?     `closed`
//   TERMINATION  why does the walk stop?                       the LAYER: its offer
//                                                              ends, or the closure
//                                                              refuses one
//   CYCLES       why is a loop not a walk?                     the LAYER's consumed
//                                                              set
//
// What the closure does not cover, and why, is in docs/architecture/closure.md.
//
// LAYERING: this module imports `../bytes.js` only, so every tier may ask it and
// none may be asked by it.  The span algebra lives here too: gap arithmetic over
// the asker's bytes is the closure's vocabulary.

import { indexOf } from "../bytes.js";

/** A half-open `[start, end)` span of the asker's own bytes. */
export type Span = readonly [number, number];

// ── The span algebra: the closure's vocabulary ──────────────────────────────────

/** The BYTE COUNT of a span list — what the currency calls `unaccounted` in
 *  `weight = moves + PASS·unaccounted`, and every other sum of span lengths. */
export function spanBytes(spans: ReadonlyArray<Span>): number {
  let total = 0;
  for (const [a, b] of spans) total += b - a;
  return total;
}

/** Whether two spans share a byte. */
export const meets = (a: Span, b: Span): boolean => a[0] < b[1] && b[0] < a[1];

/** THE UNION of spans, sorted and merged wherever a span starts at most `join`
 *  bytes past the reach of those before it.  `join` is the one parameter every
 *  reading of "the same run" differs in: `0` merges touching spans, `W − 1`
 *  merges what lies less than one quantum apart (no separate unit fits between,
 *  so they are one cluster), and `1 − W` merges consecutive W-windows only. */
export function unionSpans(
  spans: Iterable<Span>,
  join = 0,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last !== undefined && s - last[1] <= join) {
      if (e > last[1]) last[1] = e;
    } else out.push([s, e]);
  }
  return out;
}

/** The spans `[o, o + W)` of the W-windows at `offsets`. */
export function windowSpans(
  offsets: Iterable<number>,
  W: number,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const o of offsets) out.push([o, o + W]);
  return out;
}

/** The maximal runs of set positions of a mask, as spans. */
export function maskSpans(
  mask: ArrayLike<number | boolean>,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = -1;
  for (let i = 0; i <= mask.length; i++) {
    const set = i < mask.length && !!mask[i];
    if (set && start < 0) start = i;
    else if (!set && start >= 0) {
      out.push([start, i]);
      start = -1;
    }
  }
  return out;
}

/** The items lying wholly in `[a, b)`, in that run's own coordinates. */
export function spansWithin<T extends { start: number; end: number }>(
  items: readonly T[],
  a: number,
  b: number,
): T[] {
  return items.filter((x) => x.start >= a && x.end <= b)
    .map((x) => ({ ...x, start: x.start - a, end: x.end - a }));
}

/** The parts of `spans` that lie in one of `others`. */
export function clipped(
  spans: ReadonlyArray<Span>,
  others: ReadonlyArray<Span>,
): Span[] {
  return spans.flatMap(([a, b]) =>
    others.map(([s, e]): Span => [Math.max(a, s), Math.min(b, e)])
      .filter(([s, e]) => e > s)
  );
}

/** The `[start, end)` gaps of `[0, queryLen)` NOT covered by `accounted` — the
 *  union-of-spans reading the ladder prices at PASS per byte, and the raw
 *  material every closure decision measures.  Clipped to the question, sorted
 *  and merged, so two overlapping spans account for their union once. */
export function unexplainedSpans(
  queryLen: number,
  accounted: ReadonlyArray<Span>,
): Array<[number, number]> {
  const sorted = accounted
    .map(([s, e]) =>
      [Math.max(0, s), Math.min(queryLen, e)] as [number, number]
    )
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const gaps: Array<[number, number]> = [];
  let reach = 0;
  for (const [s, e] of sorted) {
    if (s > reach) gaps.push([reach, s]);
    if (e > reach) reach = e;
  }
  if (reach < queryLen) gaps.push([reach, queryLen]);
  return gaps;
}

/** WHERE ONE OF SEVERAL ANSWERS STANDS in the question: the longest run it
 *  accounts for of what the others do not, else its longest.  A frame several
 *  are asked in places none of them.  null when it accounts for nothing. */
export function placeOf(
  accounted: ReadonlyArray<Span>,
  others: ReadonlyArray<Span>,
): Span | null {
  const longest = (spans: ReadonlyArray<Span>): Span | null =>
    spans.reduce<Span | null>(
      (long, sp) =>
        long === null || sp[1] - sp[0] > long[1] - long[0] ? sp : long,
      null,
    );
  return longest(
    accounted.flatMap(([s, e]) => unexplainedSpans(e, [[0, s], ...others])),
  ) ?? longest(accounted);
}

/** THE REMAINDER: what no step has accounted for, with every span below one
 *  quantum dropped.  `W` is the mind's own line between bridging
 *  punctuation and a substantive phrase — the same floor `scaffoldingOf`
 *  and the honesty-density bar use — so a remainder under it licenses nothing
 *  and blocks nothing.  This is the closure's measure. */
export function remainderOf(
  queryLen: number,
  explained: ReadonlyArray<Span>,
  W: number,
): Array<[number, number]> {
  return unexplainedSpans(queryLen, explained).filter(([a, b]) => b - a >= W);
}

/** A WITNESS — what a transition carries, in one reading: the SPAN it accounts
 *  for, and the WINDOW of the question the product itself holds.  The window is
 *  present only when the product holds question material, and it is the ONLY
 *  thing the question's remainder may be consumed by. */
export interface Witness {
  readonly span: Span;
  readonly window?: Span;
}

/** The window of `span` that `product` holds, or null: the ONE reading of
 *  coverage — used by {@link carries} and by {@link born}. */
function windowOf(
  span: Span,
  product: Uint8Array,
  query: Uint8Array,
  W: number,
): Span | null {
  const [a, b] = span;
  for (let i = a; i + W <= b; i++) {
    const w = query.subarray(i, i + W);
    if (indexOf(product, w, 0) >= 0) return [i, i + W];
  }
  return null;
}

/** PROGRESS, by coverage: the first member of `remainder` that `product` carries
 *  a whole quantum of, or null when it carries none.  The window is taken from
 *  `query`, the asker's own bytes, so the test is "this product restates a
 *  quantum of what was left unaccounted", never a similarity score.
 *
 *  One witness per step, deterministically the FIRST in remainder order. */
export function carries(
  remainder: ReadonlyArray<Span>,
  product: Uint8Array,
  query: Uint8Array,
  W: number,
): Array<Witness> | null {
  for (const span of remainder) {
    const window = windowOf(span, product, query, W);
    if (window !== null) return [{ span, window }];
  }
  return null;
}

// ── The restatement reading ─────────────────────────────────────────────────

/** Whether `bytes` RESTATES the question — says nothing the asker did not just
 *  say — and is therefore not an answer.  This is a closure condition: a
 *  derivation whose product is already the question has added nothing.  ONE
 *  definition, asked everywhere, with the DIFFERENCES between those places
 *  supplied as WITNESSES by the caller — never as a mechanism or a producer.
 *
 *  `floor` is one quantum: below it, byte overlap is chance, not
 *  evidence — the same line recognition's site floor draws.  `0` disables the floor, which is the
 *  reading the callers that ask before any structure exists use.
 *
 *  THE THREE READINGS the callers need, and why each is a witness rather than a
 *  branch here:
 *
 *   • `proper` — a PROPER part of the question (strictly shorter).  This is the
 *     reading every tier that rejects a fragment uses.
 *   • `whole` — the EQUALITY reading: only "the answer IS the question" counts,
 *     because the caller has already handled a proper fragment elsewhere (a
 *     recall tier's own subspan tests).
 *   • `equate` — the response's own notion of "the same text" (whatever
 *     `src/canon.ts` equates: case, width, whitespace), read where the bytes do
 *     not say it: the same fallback `resolve` makes when an exact lookup misses.
 *     Every caller of a response passes it, but for an answer taught as the
 *     other spelling of what is asked.
 *
 *  The LITERAL EXEMPTION is deliberately NOT here: whether a span is the site's
 *  own bytes at its own position is the CALLER's knowledge, and a caller states
 *  it by not asking (see `voicedParts` in composition.ts, which exempts
 *  a literal span before reaching this). */
export function restates(
  query: Uint8Array,
  bytes: Uint8Array,
  floor = 0,
  witnesses: {
    equate?: ((b: Uint8Array) => Uint8Array) | null;
    proper?: boolean;
    whole?: boolean;
    /** THE POSITIONAL WITNESS: search from this offset, because the caller has
     *  established that only material at or after it counts.  A transcript pasted
     *  into a single response is the case that needs it — a caller's own prior
     *  answer lies LATER in the query, after the root that would restate it — and
     *  the reasoner's per-root `alreadyAnswered` guard asks exactly that question.
     *  Omitted, the search starts at 0 and the reading is the plain one. */
    from?: number;
  } = {},
): boolean {
  const { equate = null, from = 0, whole = false, proper = false } = witnesses;
  const reads = (q: Uint8Array, b: Uint8Array): boolean =>
    b.length <= q.length && b.length >= floor &&
    !(whole && b.length < q.length) && !(proper && b.length === q.length) &&
    indexOf(q, b, 0) >= 0;
  const asked = query.subarray(from);
  return reads(asked, bytes) ||
    (equate !== null && reads(equate(asked), equate(bytes)));
}

/** Whether the query span `[from, to)` lies inside a COMPLETED ASSISTANT TURN —
 *  material the engine has already produced, so it is context rather than
 *  something the asker is asserting.  Recognition and attention still see the
 *  full transcript; what excludes these spans is the closure reading "this was
 *  already answered", and it is a closure reading rather than a budget: a window
 *  inside a prior reply is not a fresh constraint.
 *
 *  ONE definition of it.  `cursor` is the CALLER's own progress through `turns`
 *  (they are ascending and each caller scans its candidates in ascending order),
 *  so the amortised search is preserved exactly and a caller passes the same
 *  holder for a whole scan. */
export function insideAnsweredTurn(
  turns: ReadonlyArray<Span>,
  cursor: { at: number },
  from: number,
  to: number,
): boolean {
  while (cursor.at < turns.length && turns[cursor.at][1] <= from) cursor.at++;
  const turn = turns[cursor.at];
  return turn !== undefined && turn[0] <= from && to <= turn[1];
}

// ── The unit ────────────────────────────────────────────────────────────────

/** THE derivation state — the unit that crosses one inference.
 *
 *  Every field is read by the closure or by the market's one cost ladder, and
 *  nothing else travels.  A count of steps is a consequence (the cost), and
 *  cycle protection belongs to the layer that walks a graph. */
export interface DerivationState {
  /** PRODUCT — the structure produced: what this derivation stands on. */
  readonly product: Uint8Array;
  /** ACCOUNTED — the asker's spans the producing transition priced.  A COST
   *  quantity, and the producing mechanism's own judgement of what its answer
   *  explains: cover leaves its computed spans out so the PASS-bridged bytes
   *  they account for stay charged, while a corroborated substitution DOES
   *  account for its span, because the mechanism paid a move for it. */
  readonly accounted: ReadonlyArray<Span>;
  /** REMAINDER — the asker's material no step has accounted for, each member at
   *  or above one quantum.  Empty means the derivation is CLOSED. */
  readonly remainder: ReadonlyArray<Span>;
  /** COST — position on the one ladder (`graph-search.ts`'s MICRO/STEP/CONCEPT/
   *  PASS); the market takes the lattice minimum over it. */
  readonly cost: number;
  /** FIXED — the producer SUPPLIED a fixed point: the product is its own
   *  construction, which no deposit says, so no transition may consume this
   *  state.  Declared, never inferred. */
  readonly fixed?: boolean;
  /** PREMISE — the product is where the question starts from, not what it asks:
   *  a derivation that ends here has not answered.  Declared by the grounding;
   *  any step taken leaves it. */
  readonly premise?: boolean;
  /** USED — what the product speaks for.  An EMPTY set is itself a declaration
   *  ("this answer voices nothing"); omitted means the layer must re-recognise
   *  the product to decide for itself. */
  readonly used?: ReadonlySet<number>;
  /** FOLLOWED — what of the question the steps it declares were asked by: it is
   *  answered, where what is only priced may be owed still. */
  readonly followed?: ReadonlyArray<Span>;
  /** THROUGH — the products this derivation stood on before this one, in order.
   */
  readonly through?: ReadonlyArray<Uint8Array>;
}

/** A candidate continuation, as reported by the layer that knows the structure.
 *  The layer says what it has; the closure decides. */
export interface Continuation {
  /** The structure the transition would make the derivation's product. */
  readonly product: Uint8Array;
  /** CONTAINS — the transition's structure holds the product: a node in its
   *  tree, or one contiguous byte run of it.  Resolved by the reporter; false is
   *  refused (test/133).  A layer with nothing to offer returns null instead. */
  readonly contains: boolean;
  /** REACHES — the transition MOVES: it reaches structure this derivation has
   *  not consumed
   *  (a node outside the walker's own set).  The second species of progress: a
   *  step need not excuse itself with question material when it moves to new
   *  structure.  Resolved by the reporter, declared by the transition — never
   *  inferred from its producer. */
  readonly reaches?: boolean;
  /** What a move that carries none of the remainder accounts for, when it
   *  declares it; of one that carries, the closure's own witness is used. */
  readonly explains?: ReadonlyArray<Span>;
  /** The transition's own moves, in ladder units. */
  readonly cost: number;
}

/** BORN — the state a grounding starts the derivation from.  It owes everything
 *  its product does not carry: the grounding PRICED the spans it accounts for,
 *  and pricing is not carrying, so one the product holds no window of stays
 *  owed, and a later transition pays it only by carrying it; what a declared step
 *  was asked by is answered, whether the product says it or not.  `common` is what
 *  the corpus holds everywhere and is nobody's debt: a step could claim to pay
 *  it by restating ` is `, which every fact holds. */
export function born(
  grounded: Omit<DerivationState, "remainder" | "through">,
  query: Uint8Array,
  W: number,
  common: ReadonlyArray<Span>,
): DerivationState {
  const carried = grounded.accounted.filter((span) =>
    windowOf(span, grounded.product, query, W) !== null
  );
  return {
    ...grounded,
    remainder: remainderOf(
      query.length,
      [...carried, ...grounded.followed ?? [], ...common],
      W,
    ),
  };
}

/** CLOSED — nothing of the asker's material is left unaccounted. */
export function closed(d: DerivationState): boolean {
  return d.remainder.length === 0;
}

/** ANSWERS — the derivation may end where it stands: a premise may not. */
export function answers(d: DerivationState): boolean {
  return d.premise !== true;
}

/** THE CLOSURE, evaluated once.
 *
 *  Returns the spans the transition accounts for — the witness that lets it be
 *  taken — or `null` when it is inadmissible.  Evaluating it once and advancing
 *  the state with {@link advance} is the whole of a transition.
 *
 *      ¬FIXED  ∧  CONTAINS  ∧  ( CARRIES ∨ MOVES )
 *
 *  A CLOSED derivation owes nothing that could be carried, so only a move goes on
 *  from it: what is answered is not extended for being near.
 *
 *  Neither cost nor any budget is a term: cost is the order the market minimises
 *  over. */
export function admissible(
  d: DerivationState,
  t: Continuation,
  query: Uint8Array,
  W: number,
): ReadonlyArray<Witness> | null {
  if (d.fixed) return null;
  // Every producer in the engine declares it true: the claim is what makes an
  // `Offer` answerable, never a way to end a walk (that is offering `null`).
  if (!t.contains) return null;
  // MOVES BEFORE CARRIES: a transition that DECLARES it moves is admitted on that
  // ground alone, and is not refused for the material it does not carry.
  if (t.reaches) {
    // A MOVE IS ITS OWN GROUND — it needs no question material to be admitted.
    // What it CARRIES is nonetheless the one thing the question's remainder may
    // be consumed by, and it is read here by the SAME reading the carries
    // admission uses: one definition, so the closure cannot be told a span it does
    // not hold.  A move that carries nothing consumes nothing.
    const carried = carries(d.remainder, t.product, query, W);
    if (carried !== null) return carried;
    return (t.explains ?? []).map((span) => ({ span }));
  }
  // WHAT THE DERIVATION ALREADY SAID IS NOT CARRIED AGAIN.  A step admitted
  // by carrying holds a window of the remainder its predecessor did not: the
  // remainder never drains on carrying, so a window the product already holds
  // would admit every next fact that repeats it — ` of `, round a cycle of
  // `The father of …` facts back to the asker's own entity (test/110).
  //
  // AND WHAT THE DERIVATION EXPLAINED IS ASKED NO MORE, whether or not its
  // product writes it: `What is the capital of France?`, answered `Paris`, owes
  // nothing that `Paris is famous for its croissants` could pay with its ` is `.
  const unexplained = clipped(
    d.remainder,
    unexplainedSpans(query.length, d.accounted),
  );
  return carries(
    clipped(unexplained, unexplainedSpans(query.length, said(d, query, W))),
    t.product,
    query,
    W,
  );
}

/** What of the question the product says, or the question itself where the
 *  derivation explained it, in whole quanta: `What is the` opens each of two
 *  questions, and is explained where it opens the first.  A quantum astride it
 *  and what is not said is no new one: `t is`, of `What is the`, where ` is ` is
 *  said, is not what `… of Nora Quist is 3 May 1901.` tells. */
function said(d: DerivationState, query: Uint8Array, W: number): Span[] {
  const spans: Span[] = [];
  const by = [
    d.product,
    ...d.accounted.map(([s, e]) => query.subarray(s, e)),
  ];
  for (let i = 0; i + W <= query.length; i++) {
    const quantum = query.subarray(i, i + W);
    if (by.some((text) => indexOf(text, quantum, 0) >= 0)) {
      spans.push([i, i + W]);
    }
  }
  return spans;
}

/** ADVANCE — the transition itself: the state that results from consuming `t`
 *  with the witness {@link admissible} returned.  The product moves, the
 *  accounting accumulates what the step engaged, and the cost is added.
 *
 *  THE REMAINDER DRAINS ONLY ON A DECLARED MOVE: a step admitted by CARRIES holds
 *  question material, which any repetition also holds, and draining on it would
 *  let a cycle empty the remainder and close a derivation whose product never
 *  changed.  A MOVE (structure this
 *  derivation has not consumed) cannot be produced by repetition, so it is the
 *  one evidence on which the question's leftover may be consumed.  The result is
 *  neither a supplied fixed point nor a premise. */
function drain(
  remainder: ReadonlyArray<Span>,
  explains: ReadonlyArray<Span>,
): Array<[number, number]> {
  return remainder.flatMap(([a, b]): Array<[number, number]> => {
    const cut = explains.find(([x, y]) => x >= a && y <= b);
    if (!cut) return [[a, b]];
    const [x, y] = cut;
    const w = y - x;
    const out: Array<[number, number]> = [];
    if (x - a >= w) out.push([a, x]);
    if (b - y >= w) out.push([y, b]);
    return out;
  });
}

export function advance(
  d: DerivationState,
  t: Continuation,
  explains: ReadonlyArray<Witness>,
): DerivationState {
  const spans = explains.map((w) => w.span);
  const carried = t.reaches === true
    ? explains.flatMap((w) => (w.window ? [w.window] : []))
    : [];
  return {
    product: t.product,
    accounted: spans.length === 0 ? d.accounted : [...d.accounted, ...spans],
    remainder: carried.length === 0 ? d.remainder : drain(d.remainder, carried),
    cost: d.cost + t.cost,
    used: d.used,
    through: [...(d.through ?? []), d.product],
  };
}

/** What a layer offers the closure: the next continuation of a state, or null when
 *  it has none.  A layer OFFERS; the closure disposes.
 *
 *  ONE OFFER AT A TIME: {@link closure} asks again only while the closure admits what
 *  was offered, so a refusal ends the walk.  A layer must not offer candidates
 *  one at a time and expect the walk to continue after a refusal: its own
 *  fallbacks belong inside this function (the walk chooses between the forward
 *  absorb and the pivots before offering).
 *
 *  WHAT `null` DOES NOT SAY: it is not a claim of exhaustion.  A layer returns
 *  null for several distinct reasons — it exhausted its enumeration, it refused a
 *  candidate it had reached, or a read bound cut one off — and the closure cannot tell
 *  them apart: it reads every one as "no continuation exists".  The layer's reasons
 *  are therefore made OBSERVABLE where they happen, on the rationale's own channel
 *  (`enumerationExhausted`, `pivotCandidateRefused`, `absorbCandidateRefused`), and
 *  it is there — not here — that a reader learns which of them stopped the walk. */
export type Offer = (d: DerivationState) => Promise<Continuation | null>;

/** THE CLOSURE — the walk of {@link advance} over the continuations `offer`
 *  proposes, run until the layer has nothing further to offer or the closure refuses
 *  the one it offered.
 *
 *  ADMISSION is entirely the closure's; TERMINATION is the layer's: a walk cannot run
 *  forever because the layer keeps its own cycle protection over a finite graph.
 *  Nothing here counts steps. */
export async function closure(
  d: DerivationState,
  query: Uint8Array,
  W: number,
  offer: Offer,
  /** Called for each step the closure admits, with the state before and after. */
  onTaken?: (
    before: DerivationState,
    after: DerivationState,
    witnesses: ReadonlyArray<Witness>,
  ) => void,
  /** Called when the closure refused the continuation the layer offered. */
  onRefused?: (at: DerivationState) => void,
): Promise<DerivationState> {
  for (;;) {
    const t = await offer(d);
    if (t === null) return d;
    const explains = admissible(d, t, query, W);
    if (explains === null) {
      onRefused?.(d);
      return d;
    }
    const next = advance(d, t, explains);
    onTaken?.(d, next, explains);
    d = next;
  }
}

// ── The engine: one closure over layers ─────────────────────────────────────

/** A LAYER of the closure — a named producer of continuations for one state.
 *  The layer OFFERS (its {@link Offer} is the whole of what it decides); the
 *  closure admits; the engine sequences.  The hooks are the layer's own
 *  instrumentation, called by the engine at the moments the closure defines. */
export interface ClosureLayer {
  /** The layer's name — its rationale scope and its meter phase. */
  readonly name: string;
  /** Whether the layer has anything to offer this state at all.  A layer that
   *  does not engage is not ENTERED: no offer is asked and no work is charged
   *  to it.  Omitted: it always engages. */
  readonly engages?: (d: DerivationState) => boolean;
  /** The layer's continuations, one at a time ({@link Offer}'s contract). */
  readonly offer: Offer;
  /** Called for each step the closure admits, with the state before and after. */
  readonly onTaken?: (
    before: DerivationState,
    after: DerivationState,
    witnesses: ReadonlyArray<Witness>,
  ) => void;
  /** Called when the closure refused the continuation the layer offered. */
  readonly onRefused?: (at: DerivationState) => void;
  /** Called once the layer's walk has ended — the layer offered nothing more,
   *  or the closure refused — with the state it began from and the one it reached. */
  readonly onEnd?: (from: DerivationState, to: DerivationState) => void;
}

/** THE CLOSURE ENGINE — close a derivation, layer by layer.
 *
 *  Each layer is walked to its own end ({@link closure}: the layer offers, the
 *  closure admits or refuses), and the state it reaches is the state the next layer
 *  is offered against.  Layers are PHASES, in the order given, never revisited:
 *  a later layer composes what an earlier one produced, and nothing it adds is
 *  re-offered to the earlier one.
 *
 *  THE CLOSURE'S FIRST CLAUSE IS APPLIED HERE, ONCE.  A FIXED state admits no
 *  transition (`admissible` refuses it before anything else), so no layer is
 *  entered at all, and none pays for an offer it could never have taken.
 *
 *  `enter` wraps each entered layer's walk — the caller's instrumentation (a
 *  meter phase), which this module cannot import: it reads nothing but the
 *  state and the layers. */
export async function closeOver(
  d: DerivationState,
  query: Uint8Array,
  W: number,
  layers: ReadonlyArray<ClosureLayer>,
  enter?: (
    name: string,
    walk: () => Promise<DerivationState>,
  ) => Promise<DerivationState>,
): Promise<DerivationState> {
  for (const layer of layers) {
    if (d.fixed) return d;
    if (layer.engages !== undefined && !layer.engages(d)) continue;
    const from = d;
    const walk = async (): Promise<DerivationState> => {
      const to = await closure(
        from,
        query,
        W,
        layer.offer,
        layer.onTaken,
        layer.onRefused,
      );
      layer.onEnd?.(from, to);
      return to;
    };
    d = enter === undefined ? await walk() : await enter(layer.name, walk);
  }
  return d;
}
