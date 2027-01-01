// primitives.ts — Address + Read primitives.
//
//   Address  — bytes → node   (perceive, foldTree, resolve)
//   Read     — node → bytes   (read)

import { Vec } from "../vec.js";
import type { Sema } from "../sema.js";
import { bindRow } from "../position.js";
import {
  bytesToTree,
  contentFoldIncremental,
  contentIdentity,
  FOLD_ARITY,
  Grid,
  gridToTree,
  hilbertBytes,
  stackGrids,
} from "../geometry.js";
import { bytesEqual, concatBytes, hashOf, latin1 } from "../bytes.js";
import { ALL } from "./types.js";
import { flatId, learntAt } from "./canonical.js";
import { hubBound } from "./scale.js";
import type { Input, MindContext } from "./types.js";
import type { ContentFold } from "../geometry.js";

// ── Address: bytes → node ──────────────────────────────────────────────

/** Perceive input into a content-defined tree.
 *  Deterministic — identical bytes always produce an identical tree. */
export function perceive(
  ctx: MindContext,
  input: Input,
): Sema {
  if (typeof input === "string" || input instanceof Uint8Array) {
    const bytes = typeof input === "string"
      ? new TextEncoder().encode(input)
      : input;
    // Per-response memo (see MindContext.perceiveMemo), keyed by CONTENT so
    // byte-identical spans in fresh arrays still hit.  The tree is shared by
    // reference; Sema nodes are never mutated.
    const memo = ctx.perceiveMemo;
    const key = memo ? latin1(bytes) : "";
    const hit = memo?.get(key);
    if (hit !== undefined) {
      if (ctx.meter) ctx.meter.perceiveHits++;
      return hit;
    }
    if (ctx.meter) {
      ctx.meter.perceptions++;
      ctx.meter.perceivedBytes += bytes.length;
    }
    const tree = bytesToTree(ctx.alphabet, bytes);
    memo?.set(key, tree);
    return tree;
  }
  if (Array.isArray(input)) {
    return gridToTree(ctx.alphabet, stackGrids(input));
  }
  return gridToTree(ctx.alphabet, input as Grid);
}

/** The DEPOSIT-shaped perceive: bit-identical to what inference computes for the
 *  same bytes.  That train/inference agreement is the whole contract: the trained
 *  context node and the node `resolve(query)` reaches must be the SAME node.
 *
 *  An input that EXTENDS a previously deposited one — a conversation context
 *  grown by a turn, or a resumed replay — reuses that deposit's already-folded
 *  segments ({@link contentFoldIncremental}), so it folds the new bytes and not
 *  the context.  A segment is a pure function of its own bytes, so nothing has to
 *  prove that the extending deposit is "really" a next turn. */
export function perceiveDeposit(
  ctx: MindContext,
  bytes: Uint8Array,
  conversational = false,
): Sema {
  // Longest cached PROPER prefix first — the most segments to reuse.
  let prev: ContentFold | undefined;
  const lens = [...ctx._depositLens]
    .filter((L) => L >= 2 && L < bytes.length)
    .sort((a, b) => b - a);
  for (const L of lens) {
    const hit = ctx._depositTrees.get(latin1(bytes, 0, L));
    if (hit !== undefined) {
      prev = hit;
      break;
    }
  }
  const folded = contentFoldIncremental(ctx.alphabet, bytes, prev);
  // Only a CONVERSATIONAL deposit writes the cache: reuse is sound for any
  // deposit, but the budget is 8 entries and a corpus of unrelated facts would
  // evict the live chains for nothing.
  if (conversational && bytes.length >= 2) {
    // The lengths set drifts as the map evicts; past the probe budget the
    // drift itself becomes the cost (each stale length is an O(len) key
    // build), so both reset together — losing only warm-up on live chains.
    if (ctx._depositLens.size > 64) {
      ctx._depositLens.clear();
      ctx._depositTrees.clear();
    }
    ctx._depositTrees.set(latin1(bytes), folded.fold);
    ctx._depositLens.add(bytes.length);
  }
  return folded.tree;
}

/** The raw bytes of an input — modality-neutral conversion. */
export function inputBytes(ctx: MindContext, input: Input): Uint8Array {
  if (typeof input === "string") return new TextEncoder().encode(input);
  if (input instanceof Uint8Array) return input;
  if (Array.isArray(input)) return hilbertBytes(stackGrids(input));
  return hilbertBytes(input as Grid);
}

/** Convenience: the gist vector of a byte span. */
export function gistOf(ctx: MindContext, bytes: Uint8Array): Vec {
  return perceive(ctx, bytes).v;
}

/** THE GIST OF A STORED NODE, from the node alone — what the derived layer
 *  regenerates its content index from (`Mind.rebuildDerived`; the base keeps no
 *  gist).  The algebra the fold wrote it with: a byte atom is its alphabet
 *  vector, any other node `bindRow` over its children's gists.  A node wider than
 *  {@link FOLD_ARITY} is no single fold — a whole stream's flat twin — and
 *  carries its stream's perceived root, as the deposit gave it.  `memo` keeps
 *  shared subtrees folded once. */
export function storedGist(
  ctx: MindContext,
  id: number,
  memo: { get(id: number): Vec | undefined; set(id: number, v: Vec): void },
): Vec {
  if (id < 0) return ctx.alphabet.vecs[-(id + 1)];
  const hit = memo.get(id);
  if (hit !== undefined) return hit;
  const kids = ctx.store.get(id)?.kids ?? null;
  const v = kids === null || kids.length > FOLD_ARITY
    ? perceive(ctx, ctx.store.bytes(id)).v
    : bindRow(kids.map((k) => storedGist(ctx, k, memo)));
  memo.set(id, v);
  return v;
}

/** Fold a perceived tree bottom-up against the store's content-addressed maps:
 *  every leaf is named by findLeaf, every branch by {@link branchNaming}: its
 *  kids' ids first, its bytes when they name nothing.  `visit`, when given, sees
 *  each node with its byte span and resolved id.  Returns the node's byte end
 *  and resolved id. */
export function foldTree(
  ctx: MindContext,
  n: Sema,
  start: number,
  visit?: (n: Sema, start: number, end: number, node: number | null) => void,
): { end: number; node: number | null } {
  if (n.kids === null) {
    const b = n.leaf ?? new Uint8Array(0);
    const end = start + b.length;
    const node = ctx.store.findLeaf(b);
    visit?.(n, start, end, node);
    return { end, node };
  }
  let pos = start;
  const kids: Array<number | null> = [];
  for (const k of n.kids) {
    const r = foldTree(ctx, k, pos, visit);
    kids.push(r.node);
    pos = r.end;
  }
  const node = branchNaming(ctx, kids, treeBytes(n));
  visit?.(n, start, pos, node);
  return { end: pos, node };
}

/** The nodes the store has of the tree `bytes` fold to, with where each stands,
 *  the longest first. */
export function foldNodes(
  ctx: MindContext,
  bytes: Uint8Array,
): Array<{ at: [number, number]; id: number }> {
  const nodes: Array<{ at: [number, number]; id: number }> = [];
  foldTree(ctx, perceive(ctx, bytes), 0, (_n, start, end, id) => {
    if (id !== null) nodes.push({ at: [start, end], id });
  });
  const length = ({ at: [start, end] }: { at: [number, number] }): number =>
    end - start;
  return nodes.sort((a, b) => length(b) - length(a));
}

/** A perceived subtree's bytes, its leaves in order. */
function treeBytes(n: Sema): Uint8Array {
  const parts: Uint8Array[] = [];
  const walk = (x: Sema): void => {
    if (x.kids === null) parts.push(x.leaf ?? new Uint8Array(0));
    else for (const k of x.kids) walk(k);
  };
  walk(n);
  return concatBytes(parts);
}

/** The EXACT content-addressed node of a byte stream — `foldTree(perceive)`,
 *  read for identity alone.
 *
 *  Identity needs the fold's SHAPE and the store's answer per node, never its
 *  vectors:
 *  {@link contentIdentity} walks the same shape (geometry.ts — one grouping
 *  rule, two algebras) and asks the store bottom-up, building no D-dimensional
 *  gist and leaving nothing in the perception memo.  Each node is named the
 *  way the store's write side names it ({@link branchNaming}).  `test/148` pins
 *  the agreement with the full fold over random and corpus spans. */
export function exactNode(ctx: MindContext, bytes: Uint8Array): number | null {
  if (bytes.length === 0) return foldTree(ctx, perceive(ctx, bytes), 0).node;
  if (ctx.meter) ctx.meter.identityBytes += bytes.length;
  return contentIdentity(
    bytes,
    (from, to) =>
      to - from === 1
        ? ctx.store.findLeaf(bytes.subarray(from, to))
        : flatId(ctx, bytes.subarray(from, to)),
    (kids, from, to) => branchNaming(ctx, kids, bytes.subarray(from, to)),
  );
}

/** THE READ SIDE NAMES A BRANCH EXACTLY AS THE WRITE SIDE DID.  `intern`
 *  (store.ts) names a branch by its children; when they name none, it looks up
 *  the flat node over the same bytes and REUSES it (step 1b, "same bytes, same
 *  node") — so a deposit whose fold grouped `ver` + `!` may be stored with the
 *  window `ver!` as that child, and reading by the children alone could not name
 *  it again.  Same order as the write side: the children first, the bytes when they
 *  name nothing — and an unnamed child does not settle it, since the write side minted that child and still
 *  reached step 1b. */
function branchNaming(
  ctx: MindContext,
  kids: ReadonlyArray<number | null>,
  span: Uint8Array,
): number | null {
  if (kids.every((k) => k !== null)) {
    const id = ctx.store.findBranch(kids as number[]);
    if (id !== null) return id;
  }
  if (kids.length < 2) return null;
  const id = flatId(ctx, span);
  if (id !== null && ctx.meter) ctx.meter.flatBranchNames++;
  return id;
}

/** THE FORM THESE BYTES ARE: the node a deposit learnt whole for them, or for
 *  another member of their canonical class, or null.
 *
 *  A node the store merely holds is no form.  Whether a stretch of some deposit
 *  has one is where the fold cut it, and read as knowledge it made facts of
 *  pieces, silenced mechanisms and hid the member the corpus did learn.  Who
 *  asks for the node itself asks {@link exactNode}; for a window, which every
 *  deposit writes wherever it is cut, `windowAt`. */
export function resolve(ctx: MindContext, bytes: Uint8Array): number | null {
  if (bytes.length === 0) return null;
  if (ctx.meter) ctx.meter.resolves++;
  const exact = exactNode(ctx, bytes);
  if (exact !== null && ctx.store.learntWhole(exact)) return exact;
  return canonResolve(ctx, bytes);
}

/** Equivalence-class resolution: where the bytes themselves are no form, find
 *  one learnt whole whose CANONICAL key equals the span's — the
 *  store's canon index proposes candidates by key hash, and each is verified
 *  by re-canonicalizing its bytes (hash-then-verify, like every content
 *  lookup).  Among verified candidates, one that leads somewhere (has a
 *  continuation edge) is preferred; ties break to the first learnt.  Null when
 *  the response carries no canonicalizer, the store has no canon index, or nothing verifies. */
export function canonResolve(
  ctx: MindContext,
  bytes: Uint8Array,
): number | null {
  const canon = ctx.canon;
  const store = ctx.store;
  if (canon === null || !store.canonFind) return null;
  if (bytes.length < 2) return null;
  const memo = ctx.canonMemo;
  const memoKey = memo ? latin1(bytes) : "";
  if (memo) {
    const hit = memo.get(memoKey);
    if (hit !== undefined) return hit;
  }
  const set = (v: number | null): number | null => {
    memo?.set(memoKey, v);
    return v;
  };
  const key = canon(bytes);
  if (key.length === 0) return set(null);
  // A stored form that IS canonical is not in the index (buildCanonIndex
  // skips identity rows) — the exact content-addressed lookup of the
  // canonical bytes finds it directly, and it is a member like the others.
  let best: number | null = null;
  let bestLeads = false;
  if (key.length !== bytes.length || !bytesEqual(key, bytes)) {
    best = exactNode(ctx, key);
    if (best !== null && !store.learntWhole(best)) best = null;
    bestLeads = best !== null && store.leadsSomewhere(best);
    if (bestLeads) return set(best);
  }
  if (ctx.meter) ctx.meter.canonLookups++;
  const candidates = store.canonFind(
    hashOf(key),
    hubBound(ctx),
  );
  for (const id of candidates) {
    const bytesOf = read(ctx, id);
    const stored = canon(bytesOf);
    if (stored.length !== key.length || !bytesEqual(stored, key)) continue;
    // The index stores FLAT content twins; the id the exact path would have
    // resolved for these bytes is their FOLD — the deposit-shaped node that
    // carries the edges and halos.  Re-folding the candidate's bytes lands
    // on exactly the node the canonical-case query would have found.
    const use = exactNode(ctx, bytesOf) ?? id;
    if (!store.learntWhole(use)) continue;
    // THE ADMISSION PREDICATE, asked of the store that owns it (edge or halo).
    const leads = store.leadsSomewhere(use);
    if (
      best === null || (leads && !bestLeads) ||
      (leads === bestLeads && learntAt(ctx, use) < learntAt(ctx, best))
    ) {
      best = use;
      bestLeads = leads;
    }
  }
  return set(best);
}

// ── Read: node → bytes ──────────────────────────────────────────────────

/** Reconstruct a node's byte content from the DAG, up to `maxLen` bytes. */
export function read(
  ctx: MindContext,
  id: number,
  maxLen: number = ALL,
): Uint8Array {
  return ctx.store.bytesPrefix(id, maxLen);
}
