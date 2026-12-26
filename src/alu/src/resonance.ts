// resonance.ts — what the ALU asks its host, and how the synchronous kernel
// reads it.
//
// The kernel computes on bytes of any modality, and two things about them only
// a host's memory can say:
//
//   • which operation a span names when it is no registered form exactly — the
//     host says which of the operations' forms it writes, but for damage;
//   • what the opposite of a SYMBOL is — the inverse of a number is its
//     negation, the inverse of a learnt form is what the memory continues it to
//     under an inverse.
//
// Both are asynchronous for the host and the kernel is not, so each is split in
// two: AluResonance (async) is what the host implements; ResonanceSync (sync,
// operation.ts) is the snapshot the operations read, resolved ahead
// ({@link prefetchResonance}) or as an application asks
// ({@link withOppositesOnDemand}).
//
// This file is the ALU's ENTIRE coupling surface to Sema: it imports nothing
// from the mind or the store.

import type { ResonanceSync } from "./operation.js";

/** A labelled concept form: the canonical operation name and one of its
 *  surface forms, as bytes: what the host reads a span against to say which
 *  operation it names (see parser.ts AluHost). */
export interface ConceptAnchor {
  name: string;
  form: Uint8Array;
}
import { latin1 } from "../../bytes.js";

/** The async resonance capability the host provides.  Both methods may return
 *  null when resonance finds nothing above the host's own threshold — ALU then
 *  declines to guess (operation unrecognised, inverse left unchanged).  This
 *  keeps synthesis graph-evidenced: ALU never invents meaning resonance did not
 *  supply. */
export interface AluResonance {
  /** The canonical operation a span's MEANING names, found by resonance over the
   *  operation concepts — the GENERIC, modality-agnostic recognition path.  This
   *  is how an operation that is NOT literally spelled (no "∫" for an integral,
   *  no "+" for a sum drawn or spoken) is still recognised: the
   *  span writes one of the operation's concept forms.  Returns the canonical
   *  op name, or null when it writes none. */
  recogniseOp(bytes: Uint8Array): Promise<string | null>;
  /** The resonant opposite of a symbol's bytes (its antonym / inverse in the
   *  resonance space, any modality), or null.  The host finds it by halo
   *  resonance over the negated concept. */
  opposite(bytes: Uint8Array): Promise<Uint8Array | null>;
}

/** A AluResonance that knows nothing — the default when the host wires none in,
 *  so the kernel runs fully decoupled (operations resolve by literal forms only,
 *  and a symbol inverse is left unchanged). */
export const NO_ALU_RESONANCE: AluResonance = {
  recogniseOp: async () => null,
  opposite: async () => null,
};

/** THE OPPOSITES A COMPUTATION READS, RESOLVED WHEN IT READS THEM: run `apply`
 *  against a synchronous snapshot of the opposites resolved so far; where it
 *  asked for one of `symbols` not yet among them, resolve it through the host
 *  and run it again, until a run asks for nothing new.  `apply` is pure, so the
 *  last run is what it would return with every opposite at hand, and the host
 *  is asked only what is read: only the polymorphic inverse reads any.  An
 *  opposite outside `symbols` reads null. */
export async function withOppositesOnDemand<R>(
  resonance: AluResonance,
  symbols: Iterable<Uint8Array>,
  apply: (sync: ResonanceSync) => R,
): Promise<R> {
  const allowed = new Set<string>();
  for (const bytes of symbols) allowed.add(latin1(bytes));
  const table = new Map<string, Uint8Array | null>();
  const asked = new Map<string, Uint8Array>();
  const sync: ResonanceSync = {
    opposite: (bytes: Uint8Array) => {
      const key = latin1(bytes);
      if (!allowed.has(key)) return null;
      const known = table.get(key);
      if (known !== undefined) return known;
      asked.set(key, bytes);
      return null;
    },
    recogniseOp: () => null,
  };
  for (;;) {
    const out = apply(sync);
    if (asked.size === 0) return out;
    for (const [key, bytes] of asked) {
      table.set(key, (await resonance.opposite(bytes)) ?? null);
    }
    asked.clear();
  }
}

/** Pre-resolve BOTH capabilities a computation may need synchronously — the
 *  resonant opposite of a symbol (for the polymorphic inverse) AND the operation
 *  a symbol's MEANING names (for a higher-order nd op's function argument) — over
 *  one set of candidate spans, and return a single {@link ResonanceSync}.  Each
 *  distinct span is awaited once per capability.  This is the unified async→sync
 *  bridge the host uses for an nd computation, where the same spans may serve as
 *  inverse operands and as a reduce/map/filter operator.  Either lookup yields
 *  null for a span that resonates with nothing, so callbacks decline rather than
 *  guess. */
export async function prefetchResonance(
  resonance: AluResonance,
  spans: Iterable<Uint8Array>,
): Promise<ResonanceSync> {
  const opposites = new Map<string, Uint8Array>();
  const ops = new Map<string, string>();
  const seen = new Set<string>();
  for (const bytes of spans) {
    const key = latin1(bytes);
    if (seen.has(key)) continue;
    seen.add(key);
    const [opp, op] = await Promise.all([
      resonance.opposite(bytes),
      resonance.recogniseOp(bytes),
    ]);
    if (opp) opposites.set(key, opp);
    if (op) ops.set(key, op);
  }
  return {
    opposite: (bytes: Uint8Array) => opposites.get(latin1(bytes)) ?? null,
    recogniseOp: (bytes: Uint8Array) => ops.get(latin1(bytes)) ?? null,
  };
}
