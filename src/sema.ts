import { Permutation, permute, randomUnit, rng, Vec } from "./vec.js";
import { LifeMemo } from "./memo.js";

/** The one structure. A node's vector is the gist of its whole subtree; it also
 *  carries the structure the DAG store interns — its leaf bytes, or its kids. */
export interface Sema {
  v: Vec;
  leaf: Uint8Array | null;
  kids: Sema[] | null;
}

export const sema = (
  v: Vec,
  leaf: Uint8Array | null = null,
  kids: Sema[] | null = null,
): Sema => ({ v, leaf, kids });

/** Whether a node is a CHUNK — a leaf-parent whose children are ALL leaves,
 *  the perception tree's smallest grouped unit.  The one predicate behind
 *  region collection, canonical segmentation seams, and sub-span indexing;
 *  named here beside the type so no consumer restates the shape inline. */
export const isChunk = (n: Sema): n is Sema & { kids: Sema[] } =>
  n.kids !== null && n.kids.every((k) => k.kids === null);

/** The medium: dimension, keyring, and noise source. */
export interface Space {
  D: number;
  seats: Permutation[];
  maxGroup: number;
}

/** Bind one vector into a seat — the elementary half of fold. Used to index an
 *  episode from either side and to pour a partner into a form's halo. */
export const bindSeat = (space: Space, v: Vec, seat: number): Vec =>
  permute(v, space.seats[seat].fwd);

// ── Company signatures ──────────────────────────────────────────────────
//
// A halo is a superposition of EPISODE SIGNATURES: it answers "who does this
// form keep company with", and two forms share a concept when they keep the
// SAME company (the same partner nodes).  A signature is a deterministic unit
// vector derived from the partner's IDENTITY, never its GIST: bytes that
// partners share would leak CONTENT similarity into COMPANY similarity and shift
// the null model conceptThreshold's derivation depends on (unrelated halos ⇒
// cosine 0 ± 1/√D).  Two halos correlate exactly as much as their company
// overlaps.
//
// Seeded by the hash of the partner's bytes, which IS its identity.  Its node id
// would do as well for telling partners apart, but ids are mint order, and how
// many nodes were minted before one is where the fold cut every deposit until
// then: by it two halos near the threshold met or not as the cut fell.

const _sigCache = new LifeMemo<Map<number, Vec>>(() => new Map());
/** The signatures' byte budget (caches.md): D·4 bytes each, dropped whole at
 *  the budget — a miss re-draws one from the hash. */
const SIG_CACHE_BYTES = 64_000_000;

/** The company signature of the bytes that hash to `content` (`hashOf`) — the
 *  halo's pour unit (see above). */
export function companySignature(space: Space, content: number): Vec {
  const cache = _sigCache.of(space);
  const hit = cache.get(content);
  if (hit) return hit;
  const v = randomUnit(space.D, rng((content ^ 0x9e3779b9) >>> 0));
  if (cache.size * space.D * 4 >= SIG_CACHE_BYTES) cache.clear();
  cache.set(content, v);
  return v;
}
