// links.ts — the graph's links as a climb reads them (caches.md): what holds a
// node, what follows it, what it follows, and whether a deposit learnt it whole.
//
// Rows stand in the order the store reads them, so a read here IS that read.

import { type BlockRoom, Blocks, type Held, LINKS } from "./blocks.js";
import type { NodeId } from "./store.js";

/** The relations. */
export const PARENTS = 0, NEXT = 1, PREV = 2, RELATIONS = 3;
export type Relation = typeof PARENTS | typeof NEXT | typeof PREV;

/** Nodes a block of links holds.  Reading it is one call a relation, and work a
 *  row: here the two cost the same, so it is at most twice what its one node would
 *  have cost read singly, and at most twice what its rows would in a scan. */
const BLOCK = 64;

/** Rows kept of one node in one relation.  One that has more is a hub: past them
 *  its rows are read from the backend, where they are one run. */
const ROWS = 64;

/** Rows `from[i] → to[i]`, in the order they are read. */
export interface LinkRows {
  readonly from: readonly number[];
  readonly to: readonly number[];
}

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

/** Where the links are read from. */
export interface LinkSource {
  /** The first `limit` rows of one node. */
  rows(of: Relation, id: NodeId, limit: number): NodeId[];
  /** How many rows a node has, up to `limit`. */
  count(of: Relation, id: NodeId, limit: number): number;
  /** The first `limit` rows of the nodes in `[from, to)`, a node's together. */
  block(of: Relation, from: NodeId, to: NodeId, limit: number): LinkRows;
  /** Whether a deposit learnt a node whole. */
  whole(id: NodeId): boolean;
  /** Those it did in `[from, to)`. */
  wholes(from: NodeId, to: NodeId): readonly NodeId[];
}

/** {@link BLOCK} nodes' links, in one array: which were learnt whole, a bit each;
 *  where each one's rows end, one relation after the other, two to a word; and the
 *  rows, of a hub one more than {@link ROWS}. */
interface LinkBlock extends Held {
  readonly first: NodeId;
  readonly data: Int32Array;
}

/** Where the ends begin in a block, and the rows. */
const ENDS = BLOCK >> 5, TO = ENDS + (RELATIONS * BLOCK >> 1);

/** What a block takes beside its array: the objects, and its place in the map. */
const BLOCK_HEAD = 256;

export class Links {
  private readonly blocks: Blocks<LinkBlock>;
  /** The rows found last: `n` of them in `rows`, the first at `at`. */
  private rows: Int32Array = new Int32Array(0);
  private at = 0;
  private n = 0;

  /** `top` is the first id not written yet. */
  constructor(
    private readonly source: LinkSource,
    room: BlockRoom,
    private readonly top: () => NodeId,
  ) {
    this.blocks = new Blocks(room, LINKS, BLOCK, (first) => this.read(first));
  }

  /** The first `limit` rows of `id`. */
  first(of: Relation, id: NodeId, limit: number): NodeId[] {
    if (!this.find(of, id, limit)) return this.source.rows(of, id, limit);
    const out = new Array<number>(Math.min(this.n, limit));
    for (let i = 0; i < out.length; i++) out[i] = this.rows[this.at + i];
    return out;
  }

  /** The same written over `out` from `start` on; how many. */
  into(
    of: Relation,
    id: NodeId,
    limit: number,
    out: NodeId[],
    start: number,
  ): number {
    if (!this.find(of, id, limit)) {
      const rows = this.source.rows(of, id, limit);
      for (let i = 0; i < rows.length; i++) out[start + i] = rows[i];
      return rows.length;
    }
    const n = Math.min(this.n, limit);
    for (let i = 0; i < n; i++) out[start + i] = this.rows[this.at + i];
    return n;
  }

  /** How many rows `id` has, up to `limit`. */
  count(of: Relation, id: NodeId, limit: number): number {
    return this.find(of, id, limit)
      ? Math.min(this.n, limit)
      : this.source.count(of, id, limit);
  }

  /** Whether `id` was learnt whole. */
  whole(id: NodeId): boolean {
    const block = this.blocks.of(id, this.top());
    if (block === undefined) return this.source.whole(id);
    const i = id - block.first;
    return (block.data[i >> 5] & 1 << (i & 31)) !== 0;
  }

  /** Whether the links of `id` are in memory. */
  has(id: NodeId): boolean {
    return this.blocks.has(id);
  }

  /** What `id` says was written. */
  drop(id: NodeId): void {
    this.blocks.drop(id);
  }

  /** Everything was. */
  clear(): void {
    this.blocks.clear();
  }

  /** Find the rows of `id`; false where they are to be asked of the backend. */
  private find(of: Relation, id: NodeId, limit: number): boolean {
    const block = this.blocks.of(id, this.top());
    if (block === undefined) return false;
    const place = of * BLOCK + id - block.first;
    const from = place === 0 ? 0 : endOf(block.data, place - 1);
    this.rows = block.data;
    this.at = TO + from;
    this.n = endOf(block.data, place) - from;
    return this.n <= ROWS || limit <= this.n;
  }

  private read(first: NodeId): LinkBlock {
    const counts = new Uint16Array(RELATIONS * BLOCK), to: number[] = [];
    const end = first + BLOCK, page = 4 * BLOCK;
    for (const of of [PARENTS, NEXT, PREV] as const) {
      for (let from = first; from < end;) {
        const rows = this.source.block(of, from, end, page), n = rows.to.length;
        for (let i = 0; i < n; i++) {
          const place = of * BLOCK + rows.from[i] - first;
          if (counts[place] > ROWS) continue;
          counts[place]++;
          to.push(rows.to[i]);
        }
        if (n < page) break;
        // The last may have more: it is read again, unless it has enough.
        from = rows.from[n - 1];
        const place = of * BLOCK + from - first;
        if (counts[place] > ROWS) from++;
        else {
          to.length -= counts[place];
          counts[place] = 0;
        }
      }
    }
    const data = new Int32Array(TO + to.length);
    for (const id of this.source.wholes(first, end)) {
      const i = id - first;
      data[i >> 5] |= 1 << (i & 31);
    }
    for (let i = 0, at = 0; i < counts.length; i++) {
      at += counts[i];
      data[ENDS + (i >> 1)] |= at << ((i & 1) << 4);
    }
    data.set(to, TO);
    return { first, data, bytes: BLOCK_HEAD + data.byteLength };
  }
}

/** Where the rows of the `place`-th node and relation of a block end. */
function endOf(data: Int32Array, place: number): number {
  return data[ENDS + (place >> 1)] >>> ((place & 1) << 4) & 0xffff;
}
