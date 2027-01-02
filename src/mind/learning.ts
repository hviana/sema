// learning.ts — ingest and deposition.
//
//   Learning is DEPOSITION: perceive a stream into a tree and intern every
//   node.  A fact is an EDGE between node ids; recall traverses edges.

import { LifeMemo } from "../memo.js";
import { addInto, normalize, Vec, zeros } from "../vec.js";
import { bindSeat, companySignature, Sema } from "../sema.js";
import type { Input, MindContext } from "./types.js";
import {
  foldTree,
  inputBytes,
  perceiveDeposit,
  resolve,
} from "./primitives.js";
import { canonicalWindows, flatId } from "./canonical.js";
import { formsHolding } from "./traverse.js";
import { hashOf, latin1, SpanHashes } from "../bytes.js";
import { flatBytesKids } from "../store.js";
import { rItem, rNode } from "./trace.js";
import { readAllowance } from "./scale.js";
import {
  dominates,
  estimatorNoise,
  profileCapacity,
  twoQuanta,
} from "../geometry.js";
import { bindRow } from "../position.js";

/** Intern a perceived tree into node ids, bottom-up, sharing equal subtrees.
 *  Returns the root node id and a map from tree nodes to their ids.
 *
 *  Memoized by NODE IDENTITY (ctx._internIds): an accumulated context's
 *  deposits share their prefix's subtree OBJECTS, and a node already interned
 *  needs nothing again — its id is permanent (content-addressed) and its
 *  intern-time side effects (gist capture, kid rows) fired at first mint.  A
 *  memo hit therefore skips the WHOLE shared subtree, making the intern walk
 *  O(new nodes) per deposit instead of O(context).  Only the hit node
 *  itself enters `ids`; descendants stay reachable via the memo (see
 *  idOf in indexSubSpans). */
export async function internTreeIds(
  ctx: MindContext,
  node: Sema,
  ids: Map<Sema, number>,
): Promise<number> {
  const known = ctx._internIds.get(node);
  if (known !== undefined) {
    ids.set(node, known);
    return known;
  }
  let id: number;
  if (node.kids === null) {
    id = await ctx.store.putLeaf(node.leaf ?? new Uint8Array(0), node.v);
  } else {
    const kds: number[] = [];
    for (const k of node.kids) kds.push(await internTreeIds(ctx, k, ids));
    id = await ctx.store.putBranch(kds, node.v);
  }
  ids.set(node, id);
  ctx._internIds.set(node, id);
  return id;
}

/** Index flat branches for the windows of a deposit's byte stream, each linked by
 *  a durable CONTAINMENT edge to the SMALLEST node of the tree that holds it
 *  whole: whatever holds that node holds the window, wherever the fold cut.
 *  A deposit mints the windows it does not find; a rebuild reads a store that
 *  already holds them, and mints nothing.  `known` names the nodes whose windows
 *  are linked already.  False where a leaf is not stored. */
async function indexWindows(
  ctx: MindContext,
  tree: Sema,
  idOf: (n: Sema) => number | undefined,
  mint: boolean,
  known?: ReadonlySet<number>,
): Promise<boolean> {
  const W = ctx.space.maxGroup; // write side of the canonical contract
  const leafIds: number[] = [], vecs: Vec[] = [];
  let stored = true;
  // The windows [off, off + len) that no stored kid of the node holds, by offset.
  const held: Array<{ off: number; len: number; by: number }> = [];
  const walk = (n: Sema, seen: boolean): void => {
    const by = idOf(n), from = leafIds.length;
    const old = seen || (by !== undefined && known?.has(by) === true);
    const cuts: number[] = [];
    for (const k of n.kids ?? []) {
      if (leafIds.length > from) cuts.push(leafIds.length);
      if (k.kids) walk(k, old);
      else {
        const lid = k.leaf ? ctx.store.findLeaf(k.leaf) : null;
        if (lid === null) stored = false;
        leafIds.push(lid ?? 0);
        vecs.push(k.v);
      }
    }
    if (old || by === undefined) return;
    const to = leafIds.length;
    // Named by its bytes' flat twin, it is no parent of these kids, and what one
    // of them holds does not lead to it: it holds every window for itself.
    if (
      cuts.length < to - from - 1 && (ctx.store.get(by)?.kids?.[0] ?? 0) < 0
    ) {
      cuts.length = 0;
      for (let at = from + 1; at < to; at++) cuts.push(at);
    }
    for (const len of canonicalWindows(W)) {
      let off = from;
      for (const cut of cuts) {
        off = Math.max(off, cut - len + 1);
        for (; off < cut && off + len <= to; off++) held.push({ off, len, by });
      }
    }
  };
  walk(tree, false);
  if (!stored) return false;
  for (const { off, len, by } of held) {
    const kids = leafIds.slice(off, off + len);
    const id = ctx.store.findBranch(kids) ??
      (mint
        ? await ctx.store.putBranch(
          kids,
          normalize(bindRow(vecs.slice(off, off + len))),
        )
        : null);
    if (id !== null && id !== by) ctx.store.addContainer(id, by);
  }
  return true;
}

/** Index the windows of a deposit just interned. */
export function indexSubSpans(
  ctx: MindContext,
  tree: Sema,
  ids: Map<Sema, number>,
): Promise<boolean> {
  // A node inside a memo-skipped shared subtree is absent from `ids`; the
  // intern memo still knows it (same object).
  return indexWindows(
    ctx,
    tree,
    (n) => ids.get(n) ?? ctx._internIds.get(n),
    true,
    ctx._prevSeen ?? undefined,
  );
}

/** Re-derive a stored deposit's containment rows (`Mind.rebuildDerived`).
 *  The same bytes fold to the same tree (fold-contract.md), so the deposit's
 *  tree is perceived again from its bytes, and its nodes are named as the
 *  read side names them (`foldTree`) — the nodes the deposit interned.  Its
 *  stored kids would not do: a root named by its bytes' flat twin keeps no
 *  tree below it. */
export async function reindexContainment(
  ctx: MindContext,
  root: number,
): Promise<void> {
  const tree = perceiveDeposit(ctx, ctx.store.bytes(root));
  const ids = new Map<Sema, number>();
  foldTree(ctx, tree, 0, (n, _start, _end, node) => {
    if (node !== null) ids.set(n, node);
  });
  await indexWindows(ctx, tree, (n) => ids.get(n), false);
}

/** Perceive, intern, and index a single input.  Returns the perceived tree,
 *  root id and id map. */
export async function deposit(
  ctx: MindContext,
  input: Input,
  track: boolean,
  conversational = false,
): Promise<
  { tree: Sema; rootId: number; ids: Map<Sema, number> }
> {
  const bytes = inputBytes(ctx, input);
  // An accumulated context reuses its prefix's folded segments, so it folds
  // only its new suffix; the tree is the one inference computes for these
  // bytes, cache or no cache.  `conversational` says which deposits WRITE that
  // cache — a pair's growing context, not every unrelated fact: a budget
  // choice (fold-contract.md).
  const tree = perceiveDeposit(ctx, bytes, conversational);

  const ids = new Map<Sema, number>();
  const rootId = await internTreeIds(ctx, tree, ids);

  const indexed = await indexSubSpans(ctx, tree, ids);

  if (bytes.length >= 2) {
    await ctx.store.putBranch(flatBytesKids(bytes), tree.v);
  }

  if (track) ctx._prevSeen = indexed ? new Set(ids.values()) : null;
  return { tree, rootId, ids };
}

/** Ingest a single input: a bare experience, which nothing followed.  It is
 *  learnt whole, and nothing in it leads on: where the fold cut it is no order
 *  anything was lived in. */
export async function ingestOne(
  ctx: MindContext,
  input: Input,
): Promise<Sema & { id: number }> {
  const { tree, rootId } = await deposit(ctx, input, true);
  await ctx.store.indexTarget(rootId);
  await learnWhole(ctx, rootId);
  return Object.assign(tree, { id: rootId });
}

/** A form the context ENDS with leads where the context leads, where it is a form
 *  in its own right: a deposit learnt it whole and it already leads somewhere.  A
 *  piece the cut left is none, however many wholes hold it.  It INHERITS that,
 *  and is recorded so: the deposit told it of the context, not of the form. */
async function propagateSuffixes(
  ctx: MindContext,
  src: number,
  dst: number,
): Promise<void> {
  const W = ctx.space.maxGroup;
  const bytes = ctx.store.bytes(src);
  const n = bytes.length;
  if (n < twoQuanta(W)) return;
  // Every deposit interns its WHOLE byte stream as a flat branch (canonical.ts),
  // so a suffix is a stored form exactly when that flat twin exists: one O(1)
  // probe per offset decides, and only a hit pays for `resolve`.
  const probe = ctx.store.flatSpans?.(bytes);
  for (let i = 1; i <= n - W; i++) {
    if (probe && probe(i, n) === null) continue;
    const id = resolve(ctx, bytes.subarray(i));
    if (id === null || id === src) continue;
    if (!ctx.store.learntWhole(id) || !ctx.store.hasNext(id)) continue;
    await ctx.store.inherit(id, dst);
  }
}

/** What one ingested item deposited — reported through {@link ingest}'s
 *  optional `onDeposit` callback.  Pure provenance read-out: node ids are
 *  content-addressed, so two byte-identical items report the SAME ids (that
 *  is content addressing working, not an error), and the callback observes
 *  the deposit without influencing it. */
export interface DepositReport {
  /** Zero-based position of the item in the ingested input (0 for a scalar
   *  or single pair). */
  index: number;
  /** Whether the item was a bare experience or a (context, continuation)
   *  pair. */
  kind: "one" | "pair";
  /** Root node id of the item's (context) bytes. */
  contextId: number;
  /** Root node id of the continuation bytes — pairs only. */
  continuationId?: number;
}

/** The CONSTITUENTS of a partner: the `k` of its W-windows whose bytes hash
 *  lowest.
 *
 *  A window is a unit wherever the fold cut, so two partners that write one
 *  thing share its windows whatever stands around it.  The choice is of the
 *  window's own bytes: a unit two partners share is kept by both or by
 *  neither, whatever was trained first (halo-sketch.md). */
export function constituents(
  ctx: MindContext,
  id: number,
  k: number,
): number[] {
  const W = ctx.space.maxGroup;
  const bytes = ctx.store.bytes(id);
  const hashes = new SpanHashes(bytes);
  const at = new Map<number, number>();
  for (let o = 0; o + W <= bytes.length; o++) at.set(hashes.of(o, o + W), o);
  return [...at].sort(([a], [b]) => a - b).slice(0, k)
    .map(([, o]) => flatId(ctx, bytes.subarray(o, o + W)))
    .filter((unit): unit is number => unit !== null);
}

/** The COMPANY PROFILE of a partner: its own identity signature superposed
 *  with the signatures of its content-defined constituents.
 *
 *  THE WHOLE PARTNER'S SIGNATURE ALONE IS NOT ENOUGH.  The distributional
 *  hypothesis is a claim about TYPES ("occurs near a city name"); a signature
 *  keyed on the whole partner's node id records a TOKEN ("occurred near node
 *  #4711992"), and natural language almost never repeats a whole deposit.  By it alone the halos of genuine
 *  synonyms are quasi-orthogonal: 0.146 for the best sibling of a name whose
 *  translations the corpus attests, against a concept threshold of 0.516.
 *
 *  THE CONSTITUENTS ARE WINDOWS, no pieces of the fold.  A cut depends on the
 *  bytes AROUND a unit, so what "The Eiffel Tower is in Paris" and "Tour Eiffel
 *  dia any Paris" share (" Paris", "ffel ") may be a node of neither.  Nor may
 *  units be told by being already attested twice: recurrence is a
 *  property of the corpus SO FAR, the first of a pair would run past the unit
 *  the second stops at, and whether two synonyms ever meet would depend on which
 *  was trained first.  A partner's own unique chunks dilute but never mislead;
 *  the shared units are the signal.
 *
 *  HUBS ARE THE ONE EXCLUSION, read as {@link formsHolding}: a constituent more
 *  than `readAllowance` forms hold (" is ", "the ") is scaffolding
 *  (commonality.md).  Superposed, it would put a term shared by every deposit
 *  into every profile and collapse the concept threshold's null model (unrelated
 *  halos at 0 ± 1/√D, halo-sketch.md).  It is still read: which unit is a hub
 *  moves with the corpus.
 *
 *  A FUNCTION OF THE NODE AND THE CORPUS STATE.  The constituents are read from
 *  the STORE, never from the depositing tree's id map, which holds only what
 *  THIS deposit newly interned.  The hub test reads forms against √N, and both
 *  grow with training, so a partner poured early and again late can profile
 *  differently: in which terms are dropped as scaffolding, never in which units
 *  are found.  Replay of a fixed training
 *  order is bit-identical (determinism.md).
 *
 *  Every term is a seeded function of a NODE IDENTITY, never a gist, so no
 *  byte-similarity between partners leaks into distributional similarity.  The
 *  result is normalized, so one episode pours one unit of mass and {@link
 *  Store.haloMass} counts episodes.  Two partners sharing j of k discriminating
 *  constituents meet at j/(1+k): above the noise floor, and below
 *  conceptThreshold until the overlap is most of the content.
 *
 *  Bounded: one pass over the partner's bytes, and √D constituents classified,
 *  each by LIMITed reads, so a pour's probes do not grow with the partner. */
function companyProfile(ctx: MindContext, id: number): Vec {
  const acc = zeros(ctx.space.D);
  const sign = (n: number): Vec =>
    addInto(acc, companySignature(ctx.space, hashOf(ctx.store.bytes(n))));
  sign(id);
  const bound = readAllowance(ctx);
  const k = profileCapacity(ctx.space.D);
  const whole = Math.max(1, ctx.store.contentLen(id));
  const sketch = constituents(ctx, id, k);

  // The two CORPUS-RELATIVE readings: which terms count as scaffolding moves as
  // N grows, which units are read does not.
  let accepted = 0, hubDropped = 0, dominating = 0;
  for (const n of sketch) {
    const len = ctx.store.contentLen(n, whole);
    if (dominates(len, whole)) {
      dominating++;
      continue;
    }
    if (common(ctx, n, bound)) {
      hubDropped++;
      continue;
    }
    sign(n);
    accepted++;
  }

  // FALSIFIABILITY.  The claim this function makes is that it stops because the
  // representation is FULL, never because a budget ran out — so the diagnostics
  // report the capacity and the mass actually reached.  `saturated` says the
  // sketch filled the capacity; `marginal` is what one term contributes to a
  // downstream cosine (1/mass), against `noiseFloor`; `residual` is what was
  // sketched and not superposed.  A `residual` other than `hubDropped +
  // dominating` would mean readable evidence was dropped.
  const mass = accepted + 1; // the node's own signature counts
  const marginal = 1 / mass;
  const noiseFloor = estimatorNoise(ctx.space.D);
  ctx.trace?.step(
    "companyProfile",
    [rNode(ctx, id, "partner")],
    [rItem(new Uint8Array(0), "profile", id)],
    `superposed ${accepted} of ${sketch.length} sketched constituents ` +
      `(capacity ${k}); marginal ${marginal.toFixed(4)} vs noise floor ` +
      `${noiseFloor.toFixed(4)}`,
    undefined,
    {
      capacity: k,
      sketched: sketch.length,
      accepted,
      hubDropped,
      dominating,
      residual: sketch.length - accepted,
      mass,
      marginal,
      noiseFloor,
      saturated: sketch.length >= k,
      stopReason: sketch.length >= k ? "capacity" : "constituents-exhausted",
      wholeLen: whole,
    },
  );
  return normalize(acc);
}

const COUNTS_MAX = 1_000_000;

/** How many forms hold a unit: `all` of them, or at least so many, where the
 *  count ended at a bound. */
interface Holding {
  forms: number;
  all: boolean;
}

/** That count of each unit a profile asked about, per store: climbed on the
 *  first ask ({@link formsHolding}) and kept by every form learnt after ({@link
 *  learnWhole}), so a training climbs once a unit, not once a pour.  Past the
 *  budget they are climbed again (caches.md). */
const holding = new LifeMemo<Map<string, Holding>>(
  () => new Map(),
  (counts) => counts.size >= COUNTS_MAX,
);

/** Record that a deposit learnt `id` whole, one form more for its windows. */
async function learnWhole(ctx: MindContext, id: number): Promise<void> {
  if (ctx.store.learntWhole(id)) return;
  await ctx.store.markWhole(id);
  const counts = holding.of(ctx.store), W = ctx.space.maxGroup;
  const text = latin1(ctx.store.bytes(id)), met = new Set<string>();
  for (let o = 0; o + W <= text.length; o++) {
    const unit = text.slice(o, o + W), known = counts.get(unit);
    if (known === undefined || met.has(unit)) continue;
    met.add(unit);
    known.forms++;
  }
}

/** Whether more than `bound` forms hold the unit `id`. */
function common(ctx: MindContext, id: number, bound: number): boolean {
  const counts = holding.of(ctx.store), unit = latin1(ctx.store.bytes(id));
  let known = counts.get(unit);
  if (known === undefined || (!known.all && known.forms <= bound)) {
    const forms = formsHolding(ctx, id, bound);
    counts.set(unit, known = { forms, all: forms <= bound });
  }
  return known.forms > bound;
}

/** Ingest a pair (context, continuation) — learn an edge and pour halos.
 *  Returns the deposited root ids (context, continuation).  `rootOf` deposits the
 *  continuation (untracked: it must not break the tracked deposit chain); the ingest cache passes its memo of the same deposit, so
 *  the one pair reading serves both paths. */
export async function ingestPair(
  ctx: MindContext,
  ctxInput: Input,
  cont: Input,
  rootOf: (input: Input) => Promise<number> = async (input) =>
    (await deposit(ctx, input, false)).rootId,
): Promise<{ ctxId: number; contId: number }> {
  const c = await deposit(ctx, ctxInput, true, true);
  const ctxId = c.rootId, contId = await rootOf(cont);

  await ctx.store.link(ctxId, contId);
  await learnWhole(ctx, ctxId);
  await learnWhole(ctx, contId);
  await propagateSuffixes(ctx, ctxId, contId);

  // Halos pour company SIGNATURES (identity), not gists (content) — see
  // companySignature in sema.ts — as a TYPE-level profile: the partner's own
  // signature superposed with its discriminating constituents' (see
  // companyProfile), so company is shared by what partners are MADE OF and
  // not only by partner identity.  The two WHOLES keep each other's company:
  // the context what it led to, the continuation what led to it.  A part's
  // company inside its context is the context's (halo-sketch.md).
  await ctx.store.pourHalo(
    ctxId,
    bindSeat(ctx.space, companyProfile(ctx, contId), 1),
  );
  await ctx.store.pourHalo(
    contId,
    bindSeat(ctx.space, companyProfile(ctx, ctxId), 0),
  );
  return { ctxId, contId };
}

/** Dispatch the public ingest input shapes onto one-input / pair handlers —
 *  THE one reading of ingest's polymorphic surface (scalar, (context,
 *  continuation) pair, or a list mixing bare inputs and pairs). */
export async function dispatchIngest(
  input: Input | (Input | [Input, Input])[],
  second: Input | undefined,
  onOne: (input: Input) => Promise<Sema & { id: number }>,
  onPair: (ctxInput: Input, cont: Input) => Promise<void>,
): Promise<(Sema & { id: number }) | undefined> {
  if (
    Array.isArray(input) && !(input instanceof Uint8Array) &&
    (input as { width?: unknown }).width === undefined
  ) {
    const arr = input as (Input | [Input, Input])[];
    if (
      arr.length === 2 && !Array.isArray(arr[0]) && !Array.isArray(arr[1])
    ) {
      await onPair(arr[0] as Input, arr[1] as Input);
      return undefined;
    }
    for (const item of arr) {
      if (Array.isArray(item) && item.length === 2) {
        await onPair(item[0], item[1]);
      } else await onOne(item as Input);
    }
    return undefined;
  }
  if (second === undefined) return onOne(input as Input);
  await onPair(input as Input, second);
  return undefined;
}

/** Ingest an input or array of inputs/pairs.  The public ingest entry point.
 *
 *  `onDeposit`, when given, is invoked once per ingested item with the
 *  deposited root node ids ({@link DepositReport}) — item-level provenance
 *  for tooling that needs to know which stored node an ingested item became.
 *  Purely observational: the callback runs after the item's deposit
 *  completed and nothing reads its result. */
export async function ingest(
  ctx: MindContext,
  input: Input | (Input | [Input, Input])[],
  second?: Input,
  onDeposit?: (report: DepositReport) => void,
): Promise<(Sema & { id: number }) | undefined> {
  let index = 0;
  return dispatchIngest(
    input,
    second,
    async (i) => {
      const r = await ingestOne(ctx, i);
      onDeposit?.({ index: index++, kind: "one", contextId: r.id });
      return r;
    },
    async (a, b) => {
      const { ctxId, contId } = await ingestPair(ctx, a, b);
      onDeposit?.({
        index: index++,
        kind: "pair",
        contextId: ctxId,
        continuationId: contId,
      });
    },
  );
}
