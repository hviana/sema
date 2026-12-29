// geometry.ts — every modality is a stream; geometry is only a reading order.
//
//   1. Each byte is a leaf — an atom, whose vector is the alphabet's and the
//      fold of that one byte.
//   2. The bytes themselves say where the stream is cut (`closings`), and a
//      segment between two cuts is one flat node.
//   3. The same rule, over the cuts that remain, groups the segments, row after
//      row, until one root remains.

import { normalize } from "./vec.js";
import { Sema, sema, Space } from "./sema.js";
import { bindRow, sameNode, SCALES } from "./position.js";
import { Alphabet } from "./alphabet.js";

// ---- geometric constants ----
//
// Every threshold below is a derived function of the fold's own geometry —
// dimension D, maxGroup, etc. — never a tuned magic number.  They live here
// (not in a config file) because they follow from the structure itself.
//
// MEASUREMENT CAVEAT: a bar read on an index's hits meets RaBitQ-ESTIMATED
// cosines (1-bit stored codes scored against an 8-bit-quantized query; the
// index never reranks with exact vectors), and the small, rotation-uniformised
// error of the estimate is not in them.  Benign for inequality gates over broad
// regions, and why NO bar decides identity: the bytes do, by content-addressed
// resolve().

/** THE DAMAGE A FORM TOLERATES: half a window's share of its symbols, each
 *  changed on its own. */
export const DAMAGE = 1 / (2 * SCALES[1]);

/** The reach bar: what is left of a form when that share of its symbols
 *  ({@link DAMAGE}) changed.  Half a window is less than the
 *  smallest thing perception groups, so a form nearer than that is the same
 *  content damaged, and one further off is another.
 *
 *  A gram of m symbols survives when all of them do, (1 − 1/(2W))^m
 *  ({@link damageLeaves}), so the bar of a cosine is the mean of that over the
 *  fold's {@link SCALES}.  Derived, never tuned. */
export function reachThreshold(): number {
  const left = SCALES.map(damageLeaves);
  return left.reduce((a, b) => a + b, 0) / left.length;
}

/** What the damage {@link reachThreshold} tolerates leaves of a gram that has
 *  `symbols` of it where the damage is: all of them must survive.  What tells
 *  two contents apart is not spread evenly over the scales — where symbols are
 *  few, only the long grams differ — and damage takes the long grams first, so
 *  a reading of what is TOLD asks this of each gram ({@link standing}). */
export function damageLeaves(symbols: number): number {
  return (1 - DAMAGE) ** symbols;
}

/** The estimator's own noise floor: 1/√D — ONE standard deviation of the
 *  cosine between two independent random vectors in D dimensions (the same σ
 *  {@link significanceBar} takes three of).  Derived, never tuned. */
export function estimatorNoise(D: number): number {
  return 1 / Math.sqrt(D);
}

/** The significance bar of a cosine: 3/√D, three standard deviations above what
 *  two independent random vectors in D dimensions show ({@link estimatorNoise}).
 *  It bars what is read off VECTORS: the company of two spans, a role, a hit too
 *  long for its bytes to be read.  Derived, never tuned. */
export function significanceBar(D: number): number {
  return 3 / Math.sqrt(D);
}

/** The concept (halo) threshold: the cosine above which two nodes share a
 *  distributional concept.  A halo is a superposition of episode signatures in
 *  D-dimensional space, so the expected cosine between two unrelated halos is 0
 *  with standard deviation 1/√D.  The structural midpoint 0.5 separates "more
 *  similar than not" from noise; the +0.5/√D term adds one half-sigma margin
 *  that vanishes as D → ∞, accounting for the wider noise band at lower D
 *  without inventing a tuned constant.  At D=1024 this gives 0.516.
 *  Derived, never tuned. */
export function conceptThreshold(D: number): number {
  return 0.5 + 0.5 / Math.sqrt(D);
}

/** The HALF-DOMINANCE predicate: whether a part covering `partLen` of a
 *  whole of `wholeLen` covers STRICTLY more than half of it.  A span that
 *  dominates its whole can no longer discriminate the whole's own content.
 *  Derived from the structural midpoint, never tuned. */
export function dominates(partLen: number, wholeLen: number): boolean {
  return partLen * 2 > wholeLen;
}

/** THE COHORT'S CUT (commonality.md): a byte is FRAME when more than
 *  AGREEMENT of the `aligned` structures cover it and they are most of them —
 *  what a cohort shares, against what one member shares by coincidence.  Read by
 *  the weave, by the slot of a question about two things, and by the licence. */
export function cohortFrame(depth: number, aligned: number): boolean {
  return depth > AGREEMENT && dominates(depth, aligned);
}

/** SUPERPOSITION CAPACITY — how many quasi-orthogonal terms one vector can
 *  carry before an individual term stops being readable.  `√D`.
 *
 *  A superposition of m unit signatures has ‖acc‖² ≈ m, so one term's
 *  contribution to any cosine taken against that vector is ≈ 1/m.  Setting
 *  that against the representation's own floor {@link estimatorNoise} = 1/√D:
 *
 *      1/m < 1/√D   ⟺   m > √D
 *
 *  Past √D terms a single shared constituent can no longer move a halo cosine
 *  above quantisation noise — and because the result is normalized, each extra
 *  term also shrinks every ALREADY-accepted term toward that floor.  So this is
 *  not a budget that trades accuracy for time: beyond capacity, more evidence
 *  makes the representation strictly worse.  It composes with
 *  {@link significanceBar} (3/√D) as it should — three shared units of √D is
 *  exactly the significance bar.
 *
 *  Consumer: `companyProfile` (mind/learning.ts), which sizes its constituent
 *  sketch at this capacity instead of a visit budget. */
export function profileCapacity(D: number): number {
  return Math.max(1, Math.floor(Math.sqrt(D)));
}

/**
 *  The POOLED-vote significance floor, and the derivation lives here because
 *  its PREMISE is a property of the caller's weighting.
 *
 *  DERIVATION (docs/architecture/thresholds.md): a maximally-specific region
 *  contributes at most `ln N` to a pooled vote, so `ln(N) + 1/2` sits half a
 *  unit above ONE region's ceiling — it demands corroboration BEYOND a single
 *  region, which is what makes it a consensus bar rather than a resonance bar.
 *
 *  PREMISE: that per-region ceiling is an IDF, `ln(N/c)` (traverse.ts,
 *  `idfOf`).
 *
 *  Every point after the strongest is held to it, by its pooled vote
 *  (attention.ts, `commitVotes`): no single region's peak can clear it.
 */
export function consensusFloor(N: number): number {
  return Math.log(N) + 1 / 2;
}

/** AGREEMENT — the fewest independent instances that make a pattern rather
 *  than an accident: one is a coincidence, two agree.  Anti-unification's
 *  minimum (Plotkin 1970), and the one count behind every "instances agree"
 *  reading; the cohort's cut asks for more ({@link cohortFrame}).  Scale-free, like {@link dominates}. */
export const AGREEMENT = 2;

/** THE PHRASE SCALE of a span of `len` bytes: `len·W`, the longest form that can
 *  still BE that span with a slot replaced — its glue may be up to one window per
 *  byte it holds.  Past it a form is a document quoting the span, not a phrase
 *  standing for it.  The one cap on reading a candidate against a question. */
export function phraseCap(len: number, W: number): number {
  return len * W;
}

/** THE INSTANCE SCALE of a question of `len` bytes: `2·len`, the longest form
 *  that can be the question's frame around ONE other filler — a filler no
 *  longer than the question itself.  The one cap on reading a form as another
 *  instance of a question (relation frames, convergence, descriptions). */
export function instanceCap(len: number): number {
  return 2 * len;
}

/** THE LEAST A READING LOOKS AT, whatever the corpus: W², the chunks and
 *  branches one deposit's own fold may hold a window in.  The contexts sampled
 *  to name one thing, the bytes a name may run past its slot, and the floor of
 *  the read allowance (`readAllowance` = max(√N, W²)). */
export function chainReach(W: number): number {
  return W * W;
}

/** The most children one node holds, the longest segment and the widest group:
 *  the longest gram a vector reads ({@link SCALES}), so one flat node says a
 *  segment whole. */
export const FOLD_ARITY = SCALES[SCALES.length - 1];

/** THE TWO-QUANTUM FLOOR: below `2W` bytes a span holds no perceivable unit
 *  beyond the one being matched — the least a composition, a meet or a carried
 *  slot can stand on. */
export function twoQuanta(W: number): number {
  return 2 * W;
}

/** The hub bound `⌈√n⌉` for a count of learnt contexts, floored at 2 — the
 *  one cap on every per-query read (bounded-reads.md).  `scale.ts` reads
 *  it over the corpus (`hubBound`), `edgeAncestors` over the count it is
 *  handed. */
export function boundFor(contextCount: number): number {
  return Math.ceil(Math.sqrt(Math.max(2, contextCount)));
}

/** The uniform-expectation floor on a byte atom's corpus commonality: N
 *  learnt contexts, each at least one perception chunk of up to W of the 256
 *  possible byte values, contain a given atom in ≥ N·W/256 contexts on
 *  average.  An atom's TRUE containment is unmeasurable (atoms carry no
 *  kid/contain links by construction), so this floor is the honest stand-in:
 *  derived entirely from the corpus scale N, the perception window W, and
 *  the alphabet size — never tuned. */
export function atomReach(contextCount: number, W: number): number {
  return Math.max(1, Math.ceil((contextCount * W) / 256));
}

/** Whether a byte atom is a hub at this corpus scale — its commonality floor
 *  {@link atomReach} exceeds the hub bound √N.  Below it (small stores) an
 *  atom is recognised as any stored form; above it the alphabet is scaffolding
 *  everywhere.  It votes at neither: its reach is unknown (saturation.md). */
export function atomIsHub(contextCount: number, W: number): boolean {
  return atomReach(contextCount, W) > boundFor(contextCount);
}

// ---- types ----

export interface Grid {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
  dims?: number[];
}

// ---- folding ----
//
// The tree is the unit of reuse; what a node's vector says depends on its bytes
// alone (position.ts), never on how they are grouped.
//
// THE SHAPE IS WRITTEN ONCE ({@link contentTree}).  Which items group under
// which parent is decided by the rank of the places between them
// ({@link closings}), never by what an item IS.  So it runs unchanged over the
// vector fold (perception) and over the identity fold ({@link contentIdentity}),
// which can therefore never disagree about the tree.
//
// Interior gists are NOT normalized; only the final root is.  A node keeps the
// magnitude of what its bytes say that is new (position.ts), which its parent
// composes and no length stands in for.

// ---- public API ----

/** How far each way a place must stand out to close a segment. */
const REACH = 2;

/** Where a row of items closes, by the RANK of each place in it: the one rule of
 *  the fold, for bytes and for the groups above them alike.  `ranks[i]` is the
 *  rank of the place after item `i`, so a row of `n` items has its places at 1 to
 *  `n - 1`.
 *
 *  A PEAK CLOSES.  A place that nothing within {@link REACH} outranks is one, the
 *  first of those that tie, so two peaks stand REACH + 1 apart or more and the
 *  mean row is 2·REACH + 1.  Only the order of ranks is read, never their size:
 *  there is no rate to set, and what the ranks are distributed like is not asked.
 *  Rows of any length are rare, because a long one needs its ranks in order.
 *
 *  WHERE TWO PEAKS STAND FURTHER APART THAN A NODE HOLDS, the highest place
 *  between them closes, and the highest of what is left on either side of it:
 *  the same reading, of a stretch that has fewer neighbours to outrank.  No cut
 *  is owed to a count, so what changes moves the cuts of its own stretch alone.
 *  Only among places that tie does distance tell, the last a node reaches: a run
 *  of one byte folds in full groups. */
function closings(ranks: ArrayLike<number>, n: number): number[] {
  const cuts: number[] = [];
  let from = 0;
  for (let at = REACH + 1; at <= n - REACH; at++) {
    let peak = true;
    for (let d = 1; d <= REACH && peak; d++) {
      peak = ranks[at - d] < ranks[at] && ranks[at + d] <= ranks[at];
    }
    if (!peak) continue;
    closeWithin(ranks, from, at, cuts);
    cuts.push(from = at);
  }
  closeWithin(ranks, from, n, cuts);
  return cuts;
}

/** The cuts of a stretch that holds no peak, so that no row in it is longer than a
 *  node ({@link closings}). */
function closeWithin(
  ranks: ArrayLike<number>,
  from: number,
  to: number,
  cuts: number[],
): void {
  const left = [to];
  while (left.length > 0) {
    const end = left[left.length - 1];
    if (end - from <= FOLD_ARITY) {
      left.pop();
      if (end < to) cuts.push(end);
      from = end;
      continue;
    }
    let high = 0;
    for (let at = from + REACH + 1; at < end - REACH; at++) {
      high = Math.max(high, ranks[at]);
    }
    const highest: number[] = [];
    let row = from, last = 0;
    for (let at = from + REACH + 1; at < end - REACH; at++) {
      if (ranks[at] !== high) continue;
      if (last > 0 && at > row + FOLD_ARITY) {
        highest.push(row = last);
        last = 0;
      }
      if (at > row + REACH) last = at;
    }
    if (last > 0) highest.push(last);
    while (highest.length > 0) left.push(highest.pop()!);
  }
}

/** The rank of every place of a stream: the two bytes that close it, scattered by
 *  one multiplication (the golden ratio's, whose multiples keep apart), since only
 *  their order is read. */
function placeRanks(bytes: Uint8Array): Uint32Array {
  const ranks = new Uint32Array(bytes.length + 1);
  for (let i = 0, pair = 0; i < bytes.length; i++) {
    pair = ((pair << 8) | bytes[i]) & 0xffff;
    ranks[i + 1] = Math.imul(pair + 1, 0x9e3779b1);
  }
  return ranks;
}

/** CONTENT-DEFINED FOLD BOUNDARIES — where a byte stream segments, chosen by
 *  the bytes rather than by arithmetic.
 *
 *  Grouping by a FIXED arity from byte 0 makes where a byte is grouped a
 *  function of its ABSOLUTE OFFSET: the same content is a different SUBTREE at a
 *  different position, whatever the modulus.
 *
 *  Here the cut lands where a place outranks its neighbours ({@link closings}),
 *  so a change upstream moves only the cut it falls inside: every downstream
 *  boundary, and therefore every downstream segment, is unchanged.
 *  Byte-identical content then produces byte-identical subtrees, and
 *  hash-consing makes it the SAME NODE ID wherever it appears.  That — not the
 *  root cosine, which moves when content is added — is what recognition, cover
 *  and resolve need.
 *
 *  Measured over shifts of 1..7 bytes, downstream cuts preserved / segments
 *  byte-identical:
 *
 *      343 paragraphs of prose        99.9% / 99.9%   mean segment 4.8 B
 *      400 streams of random bytes    99.8% / 99.7%   mean segment 4.7 B
 *      the arithmetic grid            14.3%           (only k ≡ 0 mod W survives)
 *
 *  The two content-defined rows agreeing is the load-bearing part: this reads
 *  BYTES, never text.  Mind is not a text engine — the same fold carries grids
 *  and any other modality — so a boundary rule justified by where words or
 *  sentences fall would be importing an assumption the architecture rejects.
 *  Random binary must, and does, behave exactly like prose.
 *
 *  The longest segment is {@link FOLD_ARITY}: a segment is ONE flat node, where
 *  splitting it into groups plus a remainder would cost two or three, and the
 *  remainders barely share. */
export function contentBoundaries(space: Space, bytes: Uint8Array): number[] {
  return closings(placeRanks(bytes), bytes.length);
}

/** THE ONE SHAPE a byte stream folds to, over whatever its nodes are: `segment`
 *  makes the node of one level-0 segment, `join` the parent of two or more.
 *
 *  A segment is ONE FLAT NODE, every byte its child: the smallest thing the cuts
 *  claim is a unit.  Above the segments the SAME RULE reads the ranks of the
 *  cuts that remain, row after row until one root does.  Grouping segments by
 *  count from index 0 would tie the tree to offsets one level up: a form
 *  spanning segments 12..17 straddles the [12-15] and [16-17] groups and is no
 *  node at all. */
function contentTree<T>(
  space: Space,
  bytes: Uint8Array,
  segment: (from: number, to: number) => T,
  join: (kids: T[], from: number, to: number) => T,
): T {
  const ranks = placeRanks(bytes);
  let ends = [...closings(ranks, bytes.length), bytes.length];
  let row = ends.map((to, i) => segment(ends[i - 1] ?? 0, to));
  while (row.length > 1) {
    const cuts = closings([0, ...ends.map((to) => ranks[to])], row.length);
    cuts.push(row.length);
    row = cuts.map((to, i) => {
      const from = cuts[i - 1] ?? 0;
      return to - from === 1
        ? row[from]
        : join(row.slice(from, to), ends[from - 1] ?? 0, ends[to - 1]);
    });
    ends = cuts.map((to) => ends[to - 1]);
  }
  return row[0];
}

/** Bytes → Sema tree.  Where a stream segments, and how the segments group, is
 *  decided by its bytes ({@link contentTree}), so the same bytes give the same
 *  subtree wherever they sit. */
export function bytesToTree(
  space: Space,
  alphabet: Alphabet,
  bytes: Uint8Array,
): Sema {
  return contentFoldIncremental(space, alphabet, bytes).tree;
}

/** A fold's reusable state: each segment's root under the offsets it covers.
 *  See {@link contentFoldIncremental}. */
export type ContentFold = Array<{ from: number; to: number; tree: Sema }>;

/** {@link bytesToTree}, reusing the segments a previous fold of a byte-identical
 *  prefix already produced.
 *
 *  WHY THIS IS SOUND.  A level-0 segment is a pure function of its own bytes
 *  ({@link flatFold} reads nothing else), so reusing one whose [start,end) is
 *  unchanged is bit-identical to refolding it: the cache can never change the
 *  tree, only skip work.  And a peak stands under APPEND: bytes
 *  added at the right edge move no cut before the last ({@link closings}), so a
 *  grown stream refolds only the segments at its right edge.
 *
 *  The shape above the segments is re-run whole.  It operates on segment ROOTS
 *  (a few dozen items for a several-hundred-byte context), not on bytes.
 *
 *  PRECONDITION — `prev` MUST have been folded over a BYTE-IDENTICAL PREFIX of
 *  `bytes`.  Reuse is keyed on a segment's [start,end) OFFSETS, which is what
 *  makes it O(1) per segment; offsets alone cannot witness that the underlying
 *  bytes agree, and a mismatched `prev` splices foreign segments in.  Verifying
 *  the bytes here would cost O(prefix), so the obligation sits with the caller,
 *  and every caller discharges it structurally: `perceiveDeposit` looks the
 *  entry up under the prefix's own bytes, and a conversation's fold state
 *  advances only by append.  A caller that cannot make the same argument must
 *  pass no `prev` at all. */
export function contentFoldIncremental(
  space: Space,
  alphabet: Alphabet,
  bytes: Uint8Array,
  prev: ContentFold = [],
): { tree: Sema; fold: ContentFold } {
  if (bytes.length === 0) {
    return { tree: sema(alphabet.vecs[0], new Uint8Array(0)), fold: [] };
  }
  const fold: ContentFold = [];
  const root = contentTree<Sema>(
    space,
    bytes,
    (from, to) => {
      const was = prev[fold.length];
      const tree = was?.from === from && was.to === to
        ? was.tree
        : flatFold(alphabet, bytes, from, to);
      fold.push({ from, to, tree });
      return tree;
    },
    (kids) => sema(bindRow(kids.map((k) => k.v)), null, kids),
  );
  // THE ROOT IS A UNIT VECTOR, A CACHED SEGMENT NEVER IS: a later turn reuses it
  // as an interior node whose magnitude is its bytes' own.  A single byte's
  // fold is its atom, already a unit.
  const tree = root.kids === null
    ? sema(root.v, root.leaf)
    : sema(sameNode(Float32Array.from(root.v), root.v), null, root.kids);
  if (tree.kids !== null) normalize(tree.v);
  return { tree, fold };
}

/** The node a byte stream's fold NAMES, without building a single vector.
 *
 *  Identity needs the tree's shape ({@link contentTree}, the vector fold's own)
 *  and the store's answer for each node.  `segment(from, to)` names a level-0 segment (one flat
 *  node over single-byte atoms, or the atom itself); `branch(kids, from, to)`
 *  names the group covering [from, to).  `kids` holds null for an unnamed child,
 *  because the store names a branch by its BYTES when its children do not name
 *  it (the write side's step 1b, store.ts `intern`), so an unnamed child does
 *  not settle its ancestors.  An empty stream is the caller's: its fold is the
 *  alphabet's zero-byte leaf, not a segment. */
export function contentIdentity(
  space: Space,
  bytes: Uint8Array,
  segment: (from: number, to: number) => number | null,
  branch: (
    kids: ReadonlyArray<number | null>,
    from: number,
    to: number,
  ) => number | null,
): number | null {
  return contentTree<number | null>(space, bytes, segment, branch);
}

/** One segment as a single unnormalized node: leaf per byte, composed by
 *  {@link bindRow}, a byte's place read from both ends of the content
 *  (position.ts). */
function flatFold(
  alphabet: Alphabet,
  bytes: Uint8Array,
  from: number,
  to: number,
): Sema {
  const kids: Sema[] = [];
  for (let i = from; i < to; i++) {
    kids.push(sema(alphabet.vecs[bytes[i]], bytes.slice(i, i + 1)));
  }
  return kids.length === 1
    ? kids[0]
    : sema(bindRow(kids.map((k) => k.v)), null, kids);
}

// ---- n-D Hilbert curve ----

function gridDims(grid: Grid): number[] {
  if (grid.dims && grid.dims.length > 0) return grid.dims.slice();
  const dims = [grid.height, grid.width];
  if (grid.channels > 1) dims.push(grid.channels);
  return dims;
}

/** The point an index of the curve names.  The index is written in digits of
 *  one bit per axis, coarsest first. */
function hilbertPoint(index: readonly number[], n: number): number[] {
  const x = new Array<number>(n).fill(0);
  for (const digit of index) {
    for (let d = 0; d < n; d++) x[d] = x[d] << 1 | digit >> (n - 1 - d) & 1;
  }
  const N = 1 << index.length;
  let t = x[n - 1] >> 1;
  for (let i = n - 1; i > 0; i--) x[i] ^= x[i - 1];
  x[0] ^= t;
  for (let q = 2; q !== N; q <<= 1) {
    const p = q - 1;
    for (let i = n - 1; i >= 0; i--) {
      if (x[i] & q) x[0] ^= p;
      else {
        t = (x[0] ^ x[i]) & p;
        x[0] ^= t;
        x[i] ^= t;
      }
    }
  }
  return x;
}

export function hilbertBytes(grid: Grid): Uint8Array {
  const dims = gridDims(grid);
  const n = dims.length;
  if (n === 0 || grid.data.length === 0) return new Uint8Array(0);
  if (n === 1) return grid.data.slice(0, dims[0]);
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(...dims))));
  const stride = new Array<number>(n);
  stride[n - 1] = 1;
  for (let d = n - 2; d >= 0; d--) stride[d] = stride[d + 1] * dims[d + 1];
  const out: number[] = [];
  // A prefix of the index fills one aligned subcube: one that starts past the
  // grid on some axis holds none of it, so the walk is the grid's, not the
  // cube's around it.
  const index = new Array<number>(bits).fill(0);
  const walk = (depth: number): void => {
    const at = hilbertPoint(index, n), low = bits - depth;
    if (at.some((x, d) => x >> low << low >= dims[d])) return;
    if (low === 0) {
      out.push(grid.data[at.reduce((sum, x, d) => sum + x * stride[d], 0)]);
      return;
    }
    for (let digit = 0; digit < 1 << n; digit++) {
      index[depth] = digit;
      walk(depth + 1);
    }
    index[depth] = 0;
  };
  walk(0);
  return Uint8Array.from(out);
}

export function gridToTree(space: Space, alphabet: Alphabet, grid: Grid): Sema {
  return bytesToTree(space, alphabet, hilbertBytes(grid));
}

export function stackGrids(frames: Grid[]): Grid {
  if (frames.length === 0) {
    return { width: 0, height: 0, channels: 0, data: new Uint8Array(0) };
  }
  const frameDims = gridDims(frames[0]);
  const per = frames[0].data.length;
  const data = new Uint8Array(per * frames.length);
  for (let i = 0; i < frames.length; i++) data.set(frames[i].data, i * per);
  return {
    width: 0,
    height: 0,
    channels: 0,
    dims: [frames.length, ...frameDims],
    data,
  };
}
