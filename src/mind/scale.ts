// scale.ts — the corpus's size, and every cap read off it (bounded-reads.md).

import type { MindContext } from "./types.js";
import { boundFor, chainReach } from "../geometry.js";

/** The corpus scale N — the count of DISTINCT learnt contexts, floored at 2
 *  so its derived readings (ln N in the consensus floor, √N in the hub bound)
 *  stay meaningful on a near-empty store.  The one definition every consumer
 *  of "how big is this corpus?" reads. */
export function corpusN(ctx: { store: MindContext["store"] }): number {
  return Math.max(2, ctx.store.edgeSourceCount());
}

/** The hub bound √N itself (≥ 2 always, since N is floored at 2) — for
 *  consumers that pass it to the store's LIMITed reads instead of capping a
 *  materialised list.  {@link hubCap} is the list-side reading of the same
 *  convention. */
export function hubBound(ctx: MindContext): number {
  return boundFor(corpusN(ctx));
}

/** THE HUB BOUND, FLOORED: `max(√N, W²)`.  On a store of a few facts √N alone
 *  would call every window scaffolding and could not read even one fact's
 *  questions.  It is the window-hub bar ({@link hubWindows}) and the read allowance of
 *  every decision made over a question's instances. */
export function readAllowance(ctx: MindContext): number {
  return Math.max(hubBound(ctx), chainReach(ctx.space.maxGroup));
}

/** THE NET OF A HOLDERS WALK, in forms: `W` to each context a hub may have.  A
 *  walk starts from every spelling of a span, and what holds one is a context,
 *  what followed it, or a deposit that leads nowhere: with one form to a context
 *  it ran out below the hub bound, and abstained where nothing was common. */
export function holdersNet(ctx: MindContext): number {
  return readAllowance(ctx) * ctx.space.maxGroup;
}

/** THE MOST READ OF A STORED FORM that is only evidence, never voiced: `D` times
 *  a naming's reach, whatever length the corpus taught it at. */
export function contextCap(ctx: MindContext): number {
  return ctx.store.D * chainReach(ctx.space.maxGroup);
}

/** The establishing contexts ONE derivation search may read — every entity
 *  it stands on, together: the same √N, floored at one naming's own floor
 *  (`chainReach(W)` contexts) for each of the `chainReach(W)` entities the
 *  smallest store lets a search stand on. */
export function searchReads(ctx: MindContext): number {
  return Math.max(hubBound(ctx), chainReach(ctx.space.maxGroup) ** 2);
}

/** Cap a candidate list at the hub bound √N (insertion order) — the ONE
 * fan-out convention every walk and disambiguation uses (see bounded-reads.md).
 * A node connected to more than √N others is a hub whose individual connections
 * carry ~no discriminative information; materialising or scoring them all would
 * make single decisions scale with the corpus. */
export function hubCap<T>(
  ctx: MindContext,
  ids: readonly T[],
): readonly T[] {
  const bound = hubBound(ctx);
  return ids.length > bound ? ids.slice(0, bound) : ids;
}
