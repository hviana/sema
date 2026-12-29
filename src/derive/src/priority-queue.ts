/**
 * Binary min-heap keyed by a numeric priority, carrying an arbitrary payload.
 * Equal priorities surface in the order they were pushed, whatever else the
 * heap holds.
 *
 * It is the agenda of the lightest-derivation search, where the priority is the
 * estimate f = g + h. Stale entries are tolerated by the consumer (lazy
 * deletion), so there is no decrease-key: when an item's cost improves it is
 * simply pushed again, and the older, higher-priority copy is recognised as
 * stale and discarded when it surfaces. Parallel arrays (rather than an array
 * of objects) keep the hot path allocation-free.
 */
export class MinHeap<T> {
  private readonly keys: number[] = [];
  private readonly order: number[] = [];
  private pushed = 0;
  private readonly vals: T[] = [];

  get size(): number {
    return this.keys.length;
  }

  /** The least priority held, Infinity where none is. */
  get first(): number {
    return this.keys[0] ?? Infinity;
  }

  push(priority: number, value: T): void {
    let i = this.keys.length;
    this.keys.push(priority);
    this.order.push(this.pushed++);
    this.vals.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.before(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): { priority: number; value: T } | undefined {
    const last = this.keys.length - 1;
    if (last < 0) return undefined;
    this.swap(0, last);
    const top = {
      priority: this.keys.pop() as number,
      value: this.vals.pop() as T,
    };
    this.order.pop();
    for (let i = 0;;) {
      const left = 2 * i + 1, right = left + 1;
      let best = i;
      if (left < last && this.before(left, best)) best = left;
      if (right < last && this.before(right, best)) best = right;
      if (best === i) return top;
      this.swap(i, best);
      i = best;
    }
  }

  private before(a: number, b: number): boolean {
    return this.keys[a] < this.keys[b] ||
      (this.keys[a] === this.keys[b] && this.order[a] < this.order[b]);
  }

  private swap(a: number, b: number): void {
    const { keys, order, vals } = this;
    const [k, o, v] = [keys[a], order[a], vals[a]];
    keys[a] = keys[b];
    order[a] = order[b];
    vals[a] = vals[b];
    keys[b] = k;
    order[b] = o;
    vals[b] = v;
  }
}
