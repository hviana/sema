// geometry.ts — every modality is a stream; geometry is only a reading order.
//
//   1. Each byte is a leaf — an atom carrying its own vector straight from
//      the alphabet.
//   2. The bytes themselves say where the stream is cut (`contentLevels`), and a
//      segment between two cuts is one flat node.
//   3. The cuts carry levels, so the same rule groups the segments, level after
//      level, until one root remains.

import { normalize } from "./vec.js";
import { SpanHashes } from "./bytes.js";
import { Sema, sema, Space } from "./sema.js";
import { bindRow, sameNode, SCALES } from "./position.js";
import { Alphabet } from "./alphabet.js";

// ---- geometric constants ----
//
// Every threshold below is a derived function of the fold's own geometry —
// dimension D, maxGroup, etc. — never a tuned magic number.  They live here
// (not in a config file) because they follow from the structure itself.
//
// MEASUREMENT CAVEAT: the cosine bars are compared against RaBitQ-ESTIMATED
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
 *  {@link significanceBar} takes three of).  It is the smallest difference in
 *  cosine that is distinguishable from the rotation-uniformised RaBitQ
 *  estimation error (see the MEASUREMENT CAVEAT above).  Derived, never tuned. */
export function estimatorNoise(D: number): number {
  return 1 / Math.sqrt(D);
}

/** The statistical-significance bar for whole-query resonance: 3/√D.
 *  In D dimensions the expected cosine of two independent random vectors is 0
 *  with standard deviation 1/√D.  A cosine ≥ 3/√D is three standard deviations
 *  above chance — the query is statistically related to the store, not merely
 *  sharing random byte noise.  Below this bar the consensus climb (which trusts
 *  sub-region resonance) is skipped: there is no evidence the query belongs to
 *  the same distribution as the stored content.  Derived, never tuned. */
export function significanceBar(D: number): number {
  return 3 / Math.sqrt(D);
}

/** The concept (halo) threshold: the cosine above which two nodes share a
 *  distributional concept.  A halo is a superposition of episode signatures in
 *  D-dimensional space, so the expected cosine between two unrelated halos is 0
 *  with standard deviation 1/√D.  The structural midpoint 0.5 separates "more
 *  similar than not" from noise; the +0.5/√D term adds one half-sigma margin
 *  that vanishes as D → ∞, accounting for the wider noise band at lower D
 *  without inventing a tuned constant.  At D=1024 this gives 0.516, within
 *  3% of 0.5 — existing behavior is preserved while threshold and D move
 *  together.  Derived, never tuned. */
export function conceptThreshold(D: number): number {
  return 0.5 + 0.5 / Math.sqrt(D);
}

/** The HALF-DOMINANCE predicate: whether a part covering `partLen` of a
 *  whole of `wholeLen` covers STRICTLY more than half of it.  A span that
 *  dominates its whole can no longer discriminate the whole's own content —
 *  the one test behind liftAnswer's keep-the-frame rule, collectRegions'
 *  wrapper exclusion, and CAST's frame-depth majority (each cites this).
 *  CAST's frame-FRACTION gate is the deliberately CLOSED variant (≥ ½ is
 *  already unusable there) and stays inline where it is documented.
 *  Derived from the structural midpoint, never tuned. */
export function dominates(partLen: number, wholeLen: number): boolean {
  return partLen * 2 > wholeLen;
}

/** THE COHORT'S CUT (commonality.md): a byte is FRAME when more than
 *  AGREEMENT of the `aligned` structures cover it and they are most of them —
 *  what a cohort shares, against what one member shares by coincidence.  The
 *  one cut CAST reads over its weave and an instance reading over the slot it
 *  parts. */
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
 *  PREMISE: that per-region ceiling is an IDF, `ln(N/c)` — attention.ts's
 *  `inverse` mode, the mode every non-test caller runs.  The other two modes
 *  weight a region by `ln(1+c)` (`direct`) or `ln(N/c) + ln(1+c)` (`combined`),
 *  i.e. `ln N + ln(1 + 1/c)`, so they exceed the premise's ceiling by at most
 *  `ln 2` — a DERIVED bound, not a hole: the floor stays within `ln 2` of its
 *  own premise in every mode, and exactly on it in `inverse`.
 *
 *  MEASURED: the floor is read on the pooled vote (`commitVotes`, `recall`,
 *  `cast`).  Across 27 anchors on 6 queries, 11 cleared it by the sum and NONE
 *  by a single region's peak — gating on one region would refuse every elected
 *  root.
 */
export function consensusFloor(N: number): number {
  return Math.log(N) + 1 / 2;
}

/** AGREEMENT — the fewest independent instances that make a pattern rather
 *  than an accident: one is a coincidence, two agree.  Anti-unification's
 *  minimum (Plotkin 1970), and the one count behind every "instances agree",
 *  "the weave has a pair", "a window is reused" and "another context
 *  establishes it too" reading.  Scale-free, like {@link dominates}. */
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

/** The READ side's chain reach: how many leaf ids a canonical chain may grow
 *  to from one position — W², the deepest two-level composite the write side's
 *  windows can spell.  Also the floor of the read allowance
 *  (`readAllowance` = max(√N, W²)). */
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
 *  one cap on every per-query read (bounded-reads.md).  `traverse.ts` reads
 *  it over the corpus (`hubBound`); a module holding a bare store reads it
 *  over `edgeSourceCount()` (`GraphSearch`). */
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
// which parent is decided by the cut levels and, inside an over-long row, by the
// hash of the items' bytes: never by what an item IS.  So it runs unchanged over
// the vector fold (perception) and over the identity fold
// ({@link contentIdentity}), which can therefore never disagree about the tree.
//
// Interior gists are NOT normalized; only the final root is.  A node keeps the
// magnitude of what its bytes say that is new (position.ts), which its parent
// composes and no length stands in for.

// ---- public API ----

/** {@link contentBoundaries} plus, for each cut, its LEVEL — how deep in the
 *  tree that cut reaches.
 *
 *  One rolling hash serves every scale.  A cut is level 0 when its hash vanishes
 *  mod W, level 1 when mod W², and so on: level-L cuts are by construction a
 *  subset of level-(L−1) cuts, which is exactly the nesting a tree needs.  The
 *  fraction of cuts at level L or above is W^−L, so a level-L node holds about
 *  W^L segments, with boundaries the content chose, so a shift moves one node at each level instead of all.
 *
 *  Levels are read from the hash the cut was ACCEPTED at, not recomputed, so
 *  they cost nothing beyond the divisions already being done. */

function contentLevels(
  space: Space,
  bytes: Uint8Array,
): { cuts: number[]; levels: number[] } {
  const W = space.maxGroup;
  const maxLen = FOLD_ARITY;
  // A BOUNDARY IS A PROPERTY OF THE BYTES THAT CLOSE IT.  The register holds the
  // last `k` raw bytes and nothing else, the avalanche spreads them over the
  // word, and a hit is a cut only where none of the GAP places before it hit:
  // every term reads a window of k + GAP bytes.  How far a change may reach is
  // what the rule chooses, and it is that window.  A least length counted from
  // the previous cut would carry the phase of all that stands before: on a
  // periodic stream, for ever.
  //
  // THE REGISTER IS A 32-BIT WORD: `h << 8 | byte` keeps the last FOUR bytes,
  // whatever W is — the window below is four bytes by the word, not by W.
  const k = 4;
  const cuts: number[] = [];
  const levels: number[] = [];
  const n = bytes.length;
  let h = 0;
  let prev = 0;
  let recent = 0; // the last GAP raw hits, one bit each

  // The SCALE of a segment, and no function of W: cuts fall GAP + 1 bytes apart
  // or more, and one place in W hits, so a segment runs to 5-7 bytes, the flat
  // unit the W-ary groups are built from and not a group of W itself.
  const GAP = 2;
  const GAPMASK = (1 << GAP) - 1;

  // One node holds `maxLen` children, so a longer segment is split by stride from
  // its own start: the same bytes split alike wherever they stand, as far as
  // the next cut the content makes.
  const emit = (at: number, lvl: number): void => {
    while (at - prev > maxLen) {
      prev += maxLen;
      cuts.push(prev);
      levels.push(0);
    }
    if (at <= prev || at >= n) return;
    cuts.push(at);
    levels.push(lvl);
    prev = at;
  };

  for (let i = 0; i < n; i++) {
    h = ((h << 8) | bytes[i]) >>> 0;
    if (i + 1 >= n) break;
    if (i < k - 1) continue;
    // Two-round avalanche.  The window holds four RAW bytes, whose entropy may
    // sit in only a few bits (a gradient's low bits, a sparse stream's zeros);
    // one multiply leaves that structure partly intact and the boundary test
    // inherits it.  A second round spreads every input bit across the word,
    // which is what makes the rule behave the same on a ramp as on prose.
    let mixv = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    mixv = Math.imul(mixv ^ (mixv >>> 13), 0xc2b2ae35) >>> 0;
    mixv = (mixv ^ (mixv >>> 16)) >>> 0;
    const hit = mixv % W === 0;
    if (hit && (recent & GAPMASK) === 0) {
      // Level: how many further powers of W divide the mixed value — level-L
      // cuts stay a subset of level-(L-1) cuts, the nesting the tree needs.
      let lvl = 0;
      let m = W;
      while (lvl < 24 && m <= 0x40000000 && mixv % (m * W) === 0) {
        lvl++;
        m *= W;
      }
      emit(i + 1, lvl);
    }
    recent = ((recent << 1) | (hit ? 1 : 0)) & GAPMASK;
  }
  while (n - prev > maxLen) {
    prev += maxLen;
    cuts.push(prev);
    levels.push(0);
  }
  return { cuts, levels };
}

/** CONTENT-DEFINED FOLD BOUNDARIES — where a byte stream segments, chosen by
 *  the bytes rather than by arithmetic.
 *
 *  Grouping by a FIXED arity from byte 0 makes where a byte is grouped a
 *  function of its ABSOLUTE OFFSET: the same content is a different SUBTREE at a
 *  different position, whatever the modulus.
 *
 *  Here the cut lands where the hash of the last four bytes vanishes mod W, so a
 *  change
 *  upstream moves only the cut it falls inside — every downstream boundary, and
 *  therefore every downstream segment, is unchanged.  Byte-identical content
 *  then produces byte-identical subtrees, and hash-consing makes it the SAME NODE ID wherever it appears.  That — not the
 *  root cosine, which should and does still move when content is added — is
 *  what recognition, cover and resolve need.
 *
 *  Measured over 400 real deposits, shifts of 1..7 bytes, downstream cuts
 *  preserved / segments byte-identical:
 *
 *      content-defined, deposit text        99.7% / 98.4%   mean seg 6.61 B
 *      content-defined, non-Latin scripts   99.6% / 98.3%   mean seg 6.43 B
 *      content-defined, random binary       99.9% / 99.2%   mean seg 6.92 B
 *      the arithmetic grid, same corpus     14.3%           (only the k≡0 mod W
 *                                                           shifts survive)
 *
 *  The three content-defined rows agreeing is the load-bearing part: this reads
 *  BYTES, never text.  Mind is not a text engine — the same fold carries grids
 *  and any other modality — so a boundary rule justified by where words or
 *  sentences fall would be importing an assumption the architecture rejects.
 *  Random binary must, and does, behave exactly like prose.
 *
 *  The cut mask is W, so a cut is offered once per quantum of bytes, and one is
 * taken only where the previous GAP positions offered none — so content cuts
 * are at least GAP + 1 = 3 bytes apart, and the expected segment is 5-7 bytes:
 * the flat PHRASE-scale unit the W-ary groups are built from, not a group of W.
 * The maximum is {@link FOLD_ARITY}: a segment is ONE flat node, where splitting
 * it into W-groups plus a remainder would cost two or three and the remainders
 * barely share (measured: partial-arity nodes 504 → 3,590, and total distinct
 * nodes 8,142 → 9,712, when segments folded as [W][rest]). */
export function contentBoundaries(space: Space, bytes: Uint8Array): number[] {
  // ONE implementation of the rule, for the write side and the read side; the
  // levels are computed from the hash the cut
  // was accepted at, so asking for them costs nothing but an array.
  return contentLevels(space, bytes).cuts;
}

/** THE ONE SHAPE a byte stream folds to, over whatever its nodes are: `segment`
 *  makes the node of one level-0 segment, `join` the parent of two or more.
 *
 *  A segment is ONE FLAT NODE, every byte its child: the smallest thing the cuts
 *  claim is a unit.  Above the segments the cutting RECURSES rather than
 *  reverting to a grid: items separated by a cut of level < L belong to the same
 *  parent, and a cut of level ≥ L ends it, level after level until one root
 *  remains.  Grouping segments by count from index 0 would reintroduce the very
 *  bug content cuts exist to remove, one level up: a form spanning segments
 *  12..17 straddles the [12-15] and [16-17] groups and is no node at all, so
 *  recognition could only reach it by an alignment accident (test/44).
 *
 *  A row wider than {@link FOLD_ARITY} is split at its STRONGEST interior cut,
 *  and where the levels say nothing (inside an over-long row they are almost all
 *  0) at the item whose bytes hash highest: the split is the content's, never a
 *  count from the row's start.  Among items that tie, the latest: a run of one
 *  byte folds in full groups and not into a spine. */
function contentTree<T>(
  space: Space,
  bytes: Uint8Array,
  segment: (from: number, to: number) => T,
  join: (kids: T[], from: number, to: number) => T,
): T {
  const { cuts, levels } = contentLevels(space, bytes);
  const edges = [0, ...cuts, bytes.length];
  let row: Array<{ of: T; from: number; to: number }> = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const [from, to] = [edges[i], edges[i + 1]];
    row.push({ of: segment(from, to), from, to });
  }
  let between = levels; // the level of the cut after each item but the last
  let hashes: SpanHashes | undefined;
  const key = (i: number): number =>
    (hashes ??= new SpanHashes(bytes)).of(row[i].from, row[i].to);
  for (let level = 1; row.length > 1; level++) {
    const parents: typeof row = [], after: number[] = [];
    const group = (from: number, to: number): void => {
      const items = row.slice(from, to);
      const start = items[0].from, end = items[items.length - 1].to;
      parents.push(
        items.length === 1 ? items[0] : {
          of: join(items.map((it) => it.of), start, end),
          from: start,
          to: end,
        },
      );
      if (to < row.length) after.push(between[to - 1]);
    };
    let at = 0;
    for (let i = 0; i < row.length; i++) {
      if (i < between.length && between[i] < level) continue;
      while (i + 1 - at > FOLD_ARITY) {
        let best = at;
        for (let j = at + 1; j < at + FOLD_ARITY; j++) {
          if (
            between[j] > between[best] ||
            (between[j] === between[best] && key(j) >= key(best))
          ) best = j;
        }
        group(at, best + 1);
        at = best + 1;
      }
      group(at, i + 1);
      at = i + 1;
    }
    row = parents;
    between = after;
  }
  return row[0].of;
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
 *  tree, only skip work.  And the cuts themselves are stable under APPEND:
 *  {@link contentLevels} decides each cut from a rolling hash over a local
 *  window, so bytes added at the right edge cannot move a cut to their left.  A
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
  // vector is the alphabet's, already a unit.
  const tree = root.kids === null
    ? sema(root.v, root.leaf)
    : sema(sameNode(Float32Array.from(root.v), root.v), null, root.kids);
  if (tree.kids !== null) normalize(tree.v);
  return { tree, fold };
}

/** The node a byte stream's fold NAMES, without building a single vector.
 *
 *  A fold names a node only when every child is named, so identity needs the
 *  tree's shape ({@link contentTree}, the vector fold's own) and the store's
 *  answer for each node.  `segment(from, to)` names a level-0 segment (one flat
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
