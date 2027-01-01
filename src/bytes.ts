// bytes.ts — small, pure byte-span utilities.
//
// Nothing here knows about Sema, the store, or the search; these are the
// mechanical operations on Uint8Arrays that the rest of the code leans on, kept
// together so a reader meets them once and never wonders whether a given helper
// hides a side effect.

/** True when two byte spans are equal in length and content. */
export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Concatenate byte arrays. Takes an array rather than rest params so
 *  a large segment list can never overflow the call stack via spread. */
export function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Join two byte spans — the hot two-operand case of {@link concatBytes},
 *  fused without the array wrapper for the search's inner fuse loop. */
export function concat2(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** The longest span spelt symbol by symbol, which up to here is the shorter way:
 *  most keys are of one window, and a view of it costs more than its spelling. */
const SPELT = 8;

/** Latin-1 view of the bytes `[from, to)` — ONE code unit per byte, so it is
 *  injective and safe as an exact cache key (every byte 0–255 maps to one code
 *  unit).  Batched `String.fromCharCode`, chunked to stay within the engine's
 *  argument limit on long spans; the one definition every content-keyed memo uses.
 *  `apply` takes the typed array as its argument list directly — a spread
 *  walks it through the iterator protocol first, ~2.7× slower per short key. */
export function latin1(b: Uint8Array, from = 0, to = b.length): string {
  let s = "";
  if (to - from <= SPELT) {
    for (let i = from; i < to; i++) s += String.fromCharCode(b[i]);
    return s;
  }
  for (let i = from; i < to; i += 4096) {
    s += String.fromCharCode.apply(
      null,
      b.subarray(i, Math.min(i + 4096, to)) as unknown as number[],
    );
  }
  return s;
}

/** One key for a SEQUENCE of byte strings: each part prefixed by its length,
 *  so the key is injective for arbitrary bytes.  A separator byte is not: with
 *  `\0` between parts, (`A\0`, `B`) and (`A`, `\0B`) share a key. */
export function bytesKey(...parts: Uint8Array[]): string {
  let s = "";
  for (const p of parts) s += `${p.length}:` + latin1(p);
  return s;
}

/** First index ≥ `from` at which `needle` occurs in `hay`, or -1.  A short naive
 *  scan — used only to locate a result span inside a learnt framing form. */
export function indexOf(
  hay: Uint8Array,
  needle: Uint8Array,
  from: number,
): number {
  if (needle.length === 0) return from;
  outer:
  for (let i = Math.max(0, from); i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

/** Everywhere `bytes` writes `part`. */
export function placesIn(
  bytes: Uint8Array,
  part: Uint8Array,
): Array<[number, number]> {
  const at: Array<[number, number]> = [];
  let i = -1;
  while ((i = indexOf(bytes, part, i + 1)) >= 0) at.push([i, i + part.length]);
  return at;
}

/** THE FRAME two byte runs share around what varies: the length of their
 *  longest common PREFIX, then of their longest common SUFFIX in what is left
 *  of the shorter — so the two never overlap.  Over `a[as, ae)` and
 *  `b[bs, be)`; whole arrays by default. */
export function sharedEnds(
  a: Uint8Array,
  b: Uint8Array,
  as = 0,
  ae = a.length,
  bs = 0,
  be = b.length,
): [number, number] {
  const max = Math.min(ae - as, be - bs);
  let p = 0;
  while (p < max && a[as + p] === b[bs + p]) p++;
  let s = 0;
  while (s < max - p && a[ae - 1 - s] === b[be - 1 - s]) s++;
  return [p, s];
}

// The integer content hash `idx_node_h` keys on, 32 bits; collisions are
// resolved by verifying the stored blob, never trusted.  A polynomial in an odd
// base, whose powers have inverses modulo 2^32: from the prefix sums of one
// buffer the hash of ANY of its spans is one subtraction and one product
// ({@link SpanHashes}), so a sweep costs its probes, not their bytes.
const HASH_BASE = 0x9e3779b1;
const HASH_UNBASE = 0x0e8b2f51; // HASH_BASE · HASH_UNBASE ≡ 1 (mod 2^32)

/** Spread a span's sum over the 32 bits, its length with it. */
function hashMix(sum: number, length: number): number {
  let h = sum ^ length;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The hash of a span's content. */
export function hashOf(bytes: Uint8Array): number {
  let sum = 0, power = 1;
  for (let i = 0; i < bytes.length; i++) {
    sum = (sum + Math.imul(bytes[i] + 1, power)) | 0;
    power = Math.imul(power, HASH_BASE);
  }
  return hashMix(sum, bytes.length);
}

/** {@link hashOf} of every span of one buffer, each in O(1). */
export class SpanHashes {
  private readonly sums: Int32Array;
  private readonly unpowers: Int32Array;
  constructor(bytes: Uint8Array) {
    const n = bytes.length;
    this.sums = new Int32Array(n + 1);
    this.unpowers = new Int32Array(n + 1);
    let power = 1;
    this.unpowers[0] = 1;
    for (let i = 0; i < n; i++) {
      this.sums[i + 1] = this.sums[i] + Math.imul(bytes[i] + 1, power);
      this.unpowers[i + 1] = Math.imul(this.unpowers[i], HASH_UNBASE);
      power = Math.imul(power, HASH_BASE);
    }
  }
  of(start: number, end: number): number {
    const sum = (this.sums[end] - this.sums[start]) | 0;
    return hashMix(Math.imul(sum, this.unpowers[start]), end - start);
  }
}
