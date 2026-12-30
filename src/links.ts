// links.ts — the graph's links as memory reads them (caches.md).
//
// A climb reads who holds a node and who leads to it, a thousand nodes to tell
// that one window is common, and almost never the same node twice: what it
// repeats is no node but the reading itself.  So what is kept is not what was
// read but the relations whole, packed, for as long as they fit their budget.
// Rows stand in the order the store reads them, so a read here IS that read.

/** Ids start at the byte leaves' −256 (store.ts). */
const LEAVES = 256;

/** How many relations stand side by side: a visit asks a node for all three, so
 *  what each says of it is one place in memory. */
const RELATIONS = 3;

/** A bit for each id under `top`. */
const wholeBytes = (top: number): number => (top + LEAVES >> 3) + 1;

/** How many of `rows` are `ahead`, where all that are stand before the rest. */
export function countAhead(
  rows: readonly number[],
  ahead: (row: number) => boolean,
): number {
  let at = rows.length;
  if (at === 0 || ahead(rows[at - 1])) return at;
  for (let least = 0; least < at;) {
    const mid = (least + at) >> 1;
    if (ahead(rows[mid])) least = mid + 1;
    else at = mid;
  }
  return at;
}

/** ONE RELATION, read by id: `at` says where each id's rows begin in `to`, in
 *  the relation's own `lane` of it. */
class Links {
  private readonly to: Int32Array;
  /** All the rows of each id that gained one since the relation was packed. */
  private readonly grown = new Map<number, number[]>();

  /** The rows `from[i] → to[i]`, each id's kept in the order given. */
  constructor(
    private readonly at: Uint32Array,
    private readonly lane: number,
    { from, to }: LinkRows,
  ) {
    for (const id of from) at[this.place(id)]++;
    // Each place says where its rows end; filled from the last back, where they
    // begin, which is where those of the id before it end.
    for (let i = lane + RELATIONS; i < at.length; i += RELATIONS) {
      at[i] += at[i - RELATIONS];
    }
    this.to = new Int32Array(to.length);
    for (let i = to.length - 1; i >= 0; i--) {
      this.to[--at[this.place(from[i])]] = to[i];
    }
  }

  private place(id: number): number {
    return (id + LEAVES) * RELATIONS + this.lane;
  }

  /** The first `limit` rows of `id`. */
  first(id: number, limit: number): number[] {
    // Made at its length: most are of one row, and a list that grows sets
    // seventeen places aside for it.
    const out = new Array<number>(this.count(id, limit));
    this.into(id, limit, out, 0);
    return out;
  }

  /** The first `limit` rows of `id`, written over `out` from `from` on; how many. */
  into(id: number, limit: number, out: number[], from: number): number {
    const n = this.count(id, limit);
    if (n === 0) return 0;
    const grown = this.grown.size > 0 ? this.grown.get(id) : undefined;
    const rows = grown ?? this.to;
    const s = grown === undefined ? this.at[this.place(id)] : 0;
    for (let i = 0; i < n; i++) out[from + i] = rows[s + i];
    return n;
  }

  /** How many rows `id` has, up to `limit`. */
  count(id: number, limit: number): number {
    const grown = this.grown.size > 0 ? this.grown.get(id) : undefined;
    if (grown !== undefined) return Math.min(grown.length, limit);
    const i = this.place(id), end = i + RELATIONS;
    // An id minted since has none but what it gained.
    return end < this.at.length
      ? Math.min(this.at[end] - this.at[i], limit)
      : 0;
  }

  /** The row of `id`, where it has just one. */
  only(id: number): number | undefined {
    if (this.count(id, 2) !== 1) return undefined;
    return this.grown.get(id)?.[0] ?? this.to[this.at[this.place(id)]];
  }

  /** All the rows of `id`, to be written. */
  private growing(id: number): number[] {
    let rows = this.grown.get(id);
    if (rows === undefined) {
      this.grown.set(id, rows = this.first(id, Infinity));
    }
    return rows;
  }

  /** A row just written: the last of `id`'s, or of those that are `ahead`, which
   *  stand before the rest. */
  add(id: number, to: number, ahead?: (row: number) => boolean): void {
    const rows = this.growing(id);
    rows.splice(ahead ? countAhead(rows, ahead) : rows.length, 0, to);
  }

  /** A row no longer where it was. */
  drop(id: number, to: number): void {
    const rows = this.growing(id);
    rows.splice(rows.lastIndexOf(to), 1);
  }
}

/** THE LINKS OF A GRAPH: what holds a node, what follows it, what it follows,
 *  and which nodes a deposit learnt whole, a bit each. */
export class Topology {
  readonly parents: Links;
  readonly next: Links;
  readonly prev: Links;
  /** Rows written since it was packed. */
  private since = 0;

  private readonly at: Uint32Array;
  private readonly learnt: Uint8Array;
  /** The wholes minted since. */
  private readonly late = new Set<number>();

  constructor(top: number, kids: LinkRows, edges: LinkRows) {
    this.learnt = new Uint8Array(wholeBytes(top));
    const at = new Uint32Array(RELATIONS * (top + LEAVES + 1));
    this.at = at;
    this.parents = new Links(at, 0, kids);
    this.next = new Links(at, 1, edges);
    this.prev = new Links(at, 2, { from: edges.to, to: edges.from });
  }

  /** The one parent of a node no edge touches, or undefined: the step of a
   *  transparent run ({@link Store.above}). */
  through(id: number): number | undefined {
    const { at } = this, i = (id + LEAVES) * RELATIONS;
    if (this.since === 0 && i + 5 < at.length) {
      // Where the three relations begin, and where they do for the next id.
      return at[i + 3] - at[i] === 1 && at[i + 4] === at[i + 1] &&
          at[i + 5] === at[i + 2]
        ? this.parents.only(id)
        : undefined;
    }
    return this.next.count(id, 1) === 0 && this.prev.count(id, 1) === 0
      ? this.parents.only(id)
      : undefined;
  }

  /** `id` was learnt whole. */
  learn(id: number): void {
    const i = id + LEAVES;
    if (i >> 3 < this.learnt.length) this.learnt[i >> 3] |= 1 << (i & 7);
    else this.late.add(id);
  }

  /** Whether `id` was learnt whole. */
  whole(id: number): boolean {
    const i = id + LEAVES;
    return i >> 3 < this.learnt.length
      ? (this.learnt[i >> 3] & 1 << (i & 7)) !== 0
      : this.late.has(id);
  }

  /** What one takes, packed. */
  static bytes(top: number, kids: number, edges: number): number {
    return 4 * (RELATIONS * (top + LEAVES + 1) + kids + 2 * edges) +
      wholeBytes(top);
  }

  /** `parent` was written holding `child`; whether there is room for more. */
  hold(child: number, parent: number): boolean {
    this.parents.add(child, parent);
    return ++this.since < SINCE_MAX;
  }

  /** `to` was written following `from`, before what is not `told` where that is
   *  given; whether there is room for more. */
  link(
    from: number,
    to: number,
    told?: (from: number, to: number) => boolean,
  ): boolean {
    this.next.add(from, to, told && ((n) => told(from, n)));
    this.prev.add(to, from, told && ((p) => told(p, to)));
    return ++this.since < SINCE_MAX;
  }

  /** That `to` follows `from` is to be written anew. */
  unlink(from: number, to: number): void {
    this.next.drop(from, to);
    this.prev.drop(to, from);
  }
}

/** Rows `from[i] → to[i]`, in the order they are read. */
export interface LinkRows {
  readonly from: Int32Array;
  readonly to: Int32Array;
}

/** Rows kept unpacked: past them it is packed again, on the next climb. */
const SINCE_MAX = 100_000;
