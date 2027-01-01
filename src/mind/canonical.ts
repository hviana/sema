// canonical.ts — THE canonical-segmentation convention, defined once.
//
// The store's canonical reading of a byte stream — "the id of each single-byte
// leaf, chained into flat branches" — is a WRITE/READ CONTRACT:
//
//   WRITE side (training):
//     • learning.indexSubSpans — interns sliding windows of the two
//       {@link canonicalWindows} lengths over the stream's leaf ids;
//     • learning.deposit — interns the WHOLE stream as one flat branch so
//       every deposit has a byte-level identity.
//   READ side (inference):
//     • recognition's sweep — every span from every start probed as a flat
//       branch, its hash extended a byte at a time, within W⁴ + 2r;
//     • every W-window reading — {@link windowIds}, the one table of the
//       content address of each W-slice of a byte stream.
//
// A single-byte leaf needs no lookup: its id is implicit, −(b+1), so every
// byte span HAS a kid run and its flat identity is one probe ({@link flatId}).
//
// If the write side's windows or the read side's reach ever change, they must
// change HERE — a drift between them silently makes recognition stop finding
// what training indexed, which no type checker catches.

import type { MindContext } from "./types.js";
import { LifeMemo } from "../memo.js";
import { chainReach, FOLD_ARITY } from "../geometry.js";
import { hashOf } from "../bytes.js";
import { flatBytesKids } from "../store.js";

/** The two sliding-window lengths the WRITE side interns over a stream's leaf
 *  ids: W−1 and W (the perceptual quantum and its off-by-one neighbour,
 *  so a form straddling a group boundary is reachable from either cut).
 *
 *  Windows of longer lengths would multiply the store and find nothing more:
 *  recognition's sweep extends a window a byte at a time. */
export function canonicalWindows(W: number): [number, number] {
  return [W - 1, W];
}

/** How far recognition's exact sweep reaches from every start: `W⁴ + 2r`.
 *  A stored form longer than this is read only at the stream's edges. */
export function sweepReach(ctx: MindContext): number {
  const W = ctx.space.maxGroup;
  return chainReach(W) * W * W + 2 * FOLD_ARITY;
}

/** THE FLAT NODE over a byte span — the node the write side interns for a
 *  whole deposit and for each canonical window — or null when none was
 *  interned.  One content-addressed probe; the store's negative filter refuses
 *  most misses without I/O. */
export function flatId(ctx: MindContext, span: Uint8Array): number | null {
  const store = ctx.store;
  return store.findFlatBranch
    ? store.findFlatBranch(span)
    : store.findBranch(flatBytesKids(span));
}

/** WHEN A FORM WAS LEARNT, as a number that orders forms: every "oldest first"
 *  and every tie is by it (determinism.md).  A form with an edge stands where its
 *  first one does ({@link Store.learntAt}).  A bare experience has none and
 *  stands after them, by the flat node its deposit minted ({@link mintedAt}) or,
 *  as short as one the fold itself may have left, by its content. */
export function learntAt(ctx: MindContext, id: number): number {
  const memo = learntTables.of(ctx._structMemoKey);
  let at = memo.get(id);
  if (at === undefined) {
    memo.set(
      id,
      at = ctx.store.learntAt(id) ??
        BARE + (mintedAt(ctx, id) ??
            BARE + hashOf(ctx.store.bytes(id))),
    );
  }
  return at;
}

/** Past the place of any edge, and of any node. */
export const BARE = 2 ** 50;

/** Where among the ids a form was learnt: by the flat node that the first deposit
 *  that learnt it minted last, whatever ids the fold's own nodes over those bytes
 *  have.  A node that is part of nothing no other deposit left: that deposit
 *  minted it too, so its own id tells the same order and its bytes are not read.
 *  Null for one no longer than a fold's node may be ({@link FOLD_ARITY}). */
export function mintedAt(ctx: MindContext, id: number): number | null {
  const memo = mintedTables.of(ctx._structMemoKey);
  let at = memo.get(id);
  if (at === undefined) {
    at = ctx.store.contentLen(id, FOLD_ARITY + 1) <= FOLD_ARITY
      ? null
      : ctx.store.hasParents(id)
      ? flatId(ctx, ctx.store.bytes(id))
      : id;
    memo.set(id, at);
  }
  return at;
}

const mintedTables = new LifeMemo<Map<number, number | null>>(
  () => new Map(),
  (m) => m.size >= LEARNT_MAX,
);
const learntTables = new LifeMemo<Map<number, number>>(
  () => new Map(),
  (m) => m.size >= LEARNT_MAX,
);
const LEARNT_MAX = 100_000;

/** Whether every form that holds a node is above it: true of a window, and of
 *  whatever is longer than one, whose windows are.  What holds less is linked
 *  only where the cut left it as a chunk, which says nothing of who holds it. */
export function isIndexed(ctx: MindContext, id: number): boolean {
  const [least] = canonicalWindows(ctx.space.maxGroup);
  return id >= 0 && ctx.store.contentLen(id, least) >= least;
}

/** Which prefixes of `prefix ‖ tail` are STORED NODES — as lengths in the
 *  tail's own coordinates, ascending, excluding the empty one.  This is the
 *  candidate set a rule needs to join an already-stored prefix to a suffix it
 *  has not stored: a key names a relation exactly when `prefix ‖ tail[0..p]` IS
 *  a node, and a key can end strictly inside the tail without sitting on any
 *  fold boundary (a stored member's end is the end of ITS OWN stream, and the
 *  fold never emits a cut at a stream's end).
 *
 *  ONE cheap content-addressed probe per offset, the hash extended by one byte
 *  per probe ({@link Store.flatSpans}), and NO `resolve`, which is what keeps
 *  this off the O(suffix) vector folds the recognition path pays. */
export function keyEnds(
  ctx: MindContext,
  prefix: Uint8Array,
  tail: Uint8Array,
): number[] {
  if (prefix.length === 0 || tail.length === 0) return [];
  const joined = new Uint8Array(prefix.length + tail.length);
  joined.set(prefix, 0);
  joined.set(tail, prefix.length);
  const probe = ctx.store.flatSpans?.(joined) ??
    ((s: number, e: number) => flatId(ctx, joined.subarray(s, e)));
  const ends: number[] = [];
  for (let p = 1; p <= tail.length; p++) {
    if (probe(0, prefix.length + p) !== null) ends.push(p);
  }
  return ends;
}

/** The content-addressed id of the W-window of `bytes` at offset `o`, or
 *  null when none was interned — THE window identity every W-window reading
 *  of the engine asks (commonness, scaffolding, anchors, shared content).
 *  Memoised per byte array and store state, offset by offset, so a reader that stops early pays only for what it read and a
 *  second reader of the same bytes pays nothing. */
export function windowAt(
  ctx: MindContext,
  bytes: Uint8Array,
  o: number,
): number | null {
  const table = tableOf(ctx, bytes);
  let id = table.at.get(o);
  if (id === undefined) {
    const W = ctx.space.maxGroup;
    id = o + W <= bytes.length ? flatId(ctx, bytes.subarray(o, o + W)) : null;
    table.at.set(o, id);
  }
  return id;
}

/** The canonical W-window node ids of a byte stream, offset → id, ascending —
 *  {@link windowAt} at every offset, with the windows never interned left
 *  out.  Under this identity any content two deposits share IS the same node
 *  (hash-consing paid the comparison at write time). */
export function windowIds(
  ctx: MindContext,
  bytes: Uint8Array,
): Map<number, number> {
  const table = tableOf(ctx, bytes);
  if (table.all === undefined) {
    const W = ctx.space.maxGroup;
    const all = new Map<number, number>();
    for (let o = 0; o + W <= bytes.length; o++) {
      const id = windowAt(ctx, bytes, o);
      if (id !== null) all.set(o, id);
    }
    table.all = all;
  }
  return table.all;
}

interface WindowTable {
  at: Map<number, number | null>;
  all?: Map<number, number>;
}
/** Per store state, then per byte array: a write makes the reading of the
 *  same bytes another one. */
const windowTables = new LifeMemo<WeakMap<Uint8Array, WindowTable>>(() =>
  new WeakMap()
);
function tableOf(ctx: MindContext, bytes: Uint8Array): WindowTable {
  const tables = windowTables.of(ctx._structMemoKey);
  let t = tables.get(bytes);
  if (t === undefined) tables.set(bytes, t = { at: new Map() });
  return t;
}
