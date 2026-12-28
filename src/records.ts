// records.ts — the graph's nodes in memory, a block of ids at a time.
//
// A node is written once and never changes, so a block of them read once is
// right for as long as the store is open.  A question reads tens of thousands,
// hardly any twice, each a point read and a row decoded: a cache of the nodes
// read holds none of the next, and a block of their neighbours costs what a few
// of them do.

import {
  flatBytesKids,
  type NodeId,
  type NodeRec,
  unpackKids,
} from "./store.js";

/** Nodes a block holds. */
export const RECORD_BLOCK = 256;

/** What a node's bytes are: a leaf's own, a flat branch's (each a leaf), or the
 *  ids of a branch's children. */
export const LEAF = 0, FLAT = 1, BRANCH = 2;

/** Where a held node ends stands in its entry of `ends` above these bits, and its
 *  kind in them. */
const KIND_BITS = 2, KIND = (1 << KIND_BITS) - 1;

/** {@link RECORD_BLOCK} nodes, their bytes one after the other. */
export interface NodeBlock {
  /** Each one's length and kind (`length * 4 + kind`). */
  readonly sizes: readonly number[];
  readonly data: Uint8Array;
}

/** A branch of single-byte leaves: its bytes are its children. */
class FlatBranch implements NodeRec {
  readonly leaf = null;
  constructor(readonly id: NodeId, readonly flat: Uint8Array) {}
  get kids(): NodeId[] {
    return flatBytesKids(this.flat);
  }
}

/** The node whose bytes are these. */
export function nodeOf(id: NodeId, kind: number, bytes: Uint8Array): NodeRec {
  if (kind === FLAT) return new FlatBranch(id, bytes);
  return kind === LEAF
    ? { id, leaf: bytes, kids: null }
    : { id, leaf: null, kids: unpackKids(bytes) };
}

export class Records {
  /** By block: null where it was not read whole, or found no room. */
  private readonly blocks: Array<
    { ends: Uint32Array; data: Uint8Array } | null
  > = [];

  /** `read` gives the nodes from an id on, where all of them are there, and
   *  `room` is the bytes they may take. */
  constructor(
    private readonly read: (from: NodeId) => NodeBlock | null,
    private room: number,
  ) {}

  /** The node, or undefined where its block is not held.  `top` is the first id
   *  not written yet: a block is read once all of its nodes are. */
  get(id: NodeId, top: NodeId): NodeRec | undefined {
    const at = Math.floor(id / RECORD_BLOCK), first = at * RECORD_BLOCK;
    let block = this.blocks[at];
    if (block === undefined) {
      if (first + RECORD_BLOCK > top) return undefined;
      this.blocks[at] = block = this.hold(first);
    }
    if (block === null) return undefined;
    const i = id - first, end = block.ends[i + 1];
    return nodeOf(
      id,
      end & KIND,
      block.data.subarray(block.ends[i] >> KIND_BITS, end >> KIND_BITS),
    );
  }

  private hold(first: NodeId) {
    const block = this.room > 0 ? this.read(first) : null;
    if (block === null) return null;
    const ends = new Uint32Array(RECORD_BLOCK + 1);
    for (let i = 0; i < RECORD_BLOCK; i++) {
      ends[i + 1] = (ends[i] >> KIND_BITS << KIND_BITS) + block.sizes[i];
    }
    this.room -= ends.byteLength + block.data.length;
    return { ends, data: block.data };
  }
}
