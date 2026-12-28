// idset.ts — a set of node ids that is emptied, not made again.

/** The ids one walk has met.  A question walks the graph hundreds of times and
 *  each walk meets thousands of ids: a `Set` of them grown and thrown away every
 *  time is most of what a walk allocates.  This one is a table of ids and of the
 *  round each was put in, so emptying it is starting another round. */
export class IdSet {
  private ids = new Int32Array(1024);
  private rounds = new Uint32Array(1024);
  private round = 1;
  /** How many ids it holds. */
  size = 0;

  /** Where `id` stands, or where it would. */
  private place(id: number): number {
    const { ids, rounds, round } = this, mask = ids.length - 1;
    // Ids are dense and what one walk meets is close together: the product
    // spreads them.
    let at = Math.imul(id, 0x9e3779b1) >>> 7 & mask;
    while (rounds[at] === round && ids[at] !== id) at = at + 1 & mask;
    return at;
  }

  has(id: number): boolean {
    return this.rounds[this.place(id)] === this.round;
  }

  /** Whether `id` was not in it. */
  add(id: number): boolean {
    const at = this.place(id);
    if (this.rounds[at] === this.round) return false;
    this.ids[at] = id;
    this.rounds[at] = this.round;
    if (++this.size * 2 > this.ids.length) this.grow();
    return true;
  }

  /** Empty, and fit for as many again. */
  clear(): this {
    this.size = 0;
    if (++this.round === 2 ** 32) {
      this.rounds.fill(0);
      this.round = 1;
    }
    return this;
  }

  private grow(): void {
    const { ids, rounds, round } = this;
    this.ids = new Int32Array(ids.length * 2);
    this.rounds = new Uint32Array(ids.length * 2);
    for (let i = 0; i < ids.length; i++) {
      if (rounds[i] !== round) continue;
      const at = this.place(ids[i]);
      this.ids[at] = ids[i];
      this.rounds[at] = round;
    }
  }
}
