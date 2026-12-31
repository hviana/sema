// blocks.ts — the graph in memory, a block of ids at a time (caches.md).
//
// A deposit's pieces are minted side by side, and who holds a common window is
// read oldest first: what is asked next stands near what was asked.  A block is
// read as one of its nodes is asked for, and is right until one is written.

import { BoundedMap, type NodeId } from "./store.js";

/** What a block takes. */
export interface Held {
  readonly bytes: number;
}

/** The memory every kind of block is held in. */
export type BlockRoom = BoundedMap<number, Held>;

/** Room for blocks of every kind, `maxBytes` in all. */
export const blockRoom = (maxBytes: number): BlockRoom =>
  new BoundedMap(maxBytes, (b) => b.bytes, "lru", "clock");

/** The kinds of block one room holds. */
export const LINKS = 0, NODES = 1, KINDS = 2;

/** One kind of block, each of `size` nodes. */
export class Blocks<B extends Held> {
  /** The block asked of last, and which it is. */
  private last: B | undefined;
  private at = NaN;

  /** `read` gives the block of ids from `first` on, or null where one of them is
   *  missing. */
  constructor(
    private readonly room: BlockRoom,
    private readonly kind: number,
    readonly size: number,
    private readonly read: (first: NodeId) => B | null,
  ) {}

  /** The block of `id`, or undefined where the node is to be read singly: a block
   *  is read once all of it is written, and `top` is the first id that is not. */
  of(id: NodeId, top: NodeId): B | undefined {
    const at = Math.floor(id / this.size);
    if (at === this.at) return this.last;
    const key = at * KINDS + this.kind;
    let block = this.room.get(key) as B | undefined;
    if (block === undefined) {
      const first = at * this.size;
      if (first + this.size > top || this.room.maxBytes === 0) return undefined;
      const read = this.read(first);
      if (read === null) return undefined;
      this.room.set(key, block = read);
    }
    this.at = at;
    return this.last = block;
  }

  /** Whether the block of `id` is in memory. */
  has(id: NodeId): boolean {
    const at = Math.floor(id / this.size);
    return at === this.at || this.room.has(at * KINDS + this.kind);
  }

  /** What a node says was written: its block is to be read anew. */
  drop(id: NodeId): void {
    const at = Math.floor(id / this.size);
    if (at === this.at) this.at = NaN;
    this.room.delete(at * KINDS + this.kind);
  }

  /** What every node says was. */
  clear(): void {
    this.at = NaN;
    this.room.clear();
  }
}
