// recognition.ts — decompose a byte stream into its known forms.
//
//   recognise — every stored form a stream writes that leads somewhere (has a
//               continuation edge or a halo), wherever the fold cut either.
//   thingsIn  — those a deposit learnt whole.
import { rItem } from "./trace.js";
import { writesForm } from "./role.js";

import type { MindContext, Recognition } from "./types.js";
import { resolve } from "./primitives.js";
import {
  bearsEdge,
  edgeAncestors,
  heldWithin,
  leadsSomewhere,
  sharedReachMemo,
} from "./traverse.js";
import { corpusN, hubBound } from "./scale.js";
import { offsetCanon } from "./align.js";
import { rarestWindow } from "./windows.js";
import { atomIsHub } from "../geometry.js";
import { flatId, sweepReach } from "./canonical.js";
import { bytesEqual, indexOf, latin1, SpanHashes } from "../bytes.js";
import { spansWithin } from "./derivation.js";
import type { Leaf, Site } from "./graph-search.js";

/** Decompose a byte stream into every stored form that leads somewhere
 *  (has a continuation edge or a halo).  Three readings of ONE question —
 *  "which spans of these bytes are stored forms?":
 *
 *   • the exact sweep — every span within one reach of every start, and the
 *     stream's edges beyond it, probed by its flat twin (one hash extended a
 *     byte at a time) and resolved where it hits.  Every form that leads
 *     somewhere HAS a flat twin, so this names a stored form at whatever
 *     offset it sits;
 *   • the canonical sweep — the same sweep over the stream's canonical bytes,
 *     against the canon index;
 *   • the climb, for a form longer than the reach inside the stream.
 *
 *  None reads where the fold cut the stream: that says the last bytes ranked
 *  high, and nothing about what a form is.
 *
 *  Probes are content-addressed and filtered (bloom) — never a scan of the
 *  corpus.
 *
 *  ONE READING PER BYTE STREAM, deliberately: a per-caller variant would key
 *  the memo by the variant and break "computed at most once" (memoization.md):
 *  the walk recognises a grounded answer for `spokenFor`, and the pivot
 *  then recognises the same bytes again. */
export function recognise(
  ctx: MindContext,
  bytes: Uint8Array,
): Recognition {
  // Content-keyed memo — works for both single-turn respond() and multi-turn
  // respondTurn() (where the map persists across calls).  ALWAYS consulted,
  // regardless of tracing — matching perceive()'s own memo, which carries no
  // trace gate at all.
  //
  // This memo is only an accelerator: recognising one query again is ordinary
  // within a response (cover, reason and articulate all do), and each time is
  // O(n · reach) probes.
  //
  // Tracing must not change what the pipeline computes, so the trace flag touches
  // nothing but the trace: a cache hit is not silent, and its step is emitted
  // here.
  if (ctx.recogniseMemo) {
    const key = latin1(bytes);
    const hit = ctx.recogniseMemo.get(key);
    if (hit !== undefined) {
      if (ctx.meter) ctx.meter.recogniseHits++;
      ctx.trace?.step(
        "recognise",
        [rItem(bytes, "query")],
        hit.sites.map((s) =>
          rItem(bytes.subarray(s.start, s.end), "form", s.payload, [
            s.start,
            s.end,
          ])
        ),
        `decompose the query into ${hit.sites.length} learnt form(s) that ` +
          `lead somewhere (over ${hit.leaves.length} perceived leaves) [cached]`,
      );
      return hit;
    }
    const fresh = recogniseImpl(ctx, bytes);
    ctx.recogniseMemo.set(key, fresh);
    return fresh;
  }
  return recogniseImpl(ctx, bytes);
}

/** The atoms of a stream, one per byte: the search's covering axioms. */
function atoms(bytes: Uint8Array): Leaf[] {
  return Array.from(bytes, (b, at) => ({
    start: at,
    end: at + 1,
    bytes: bytes.subarray(at, at + 1),
    node: -(b + 1),
  }));
}

/** A RUN'S FORMS ARE THE QUESTION'S, within it: `rec` (the recognition of
 *  `query`) read over `[a, b)` in the run's own coordinates.  A run of the
 *  question is read once, with the question (`MindContext.groundStretch`). */
export function recognitionWithin(
  rec: Recognition,
  query: Uint8Array,
  a: number,
  b: number,
): Recognition {
  return {
    sites: spansWithin(rec.sites, a, b),
    leaves: atoms(query.subarray(a, b)),
  };
}

function recogniseImpl(ctx: MindContext, bytes: Uint8Array): Recognition {
  if (ctx.meter) {
    ctx.meter.recognitions++;
    ctx.meter.recognisedBytes += bytes.length;
  }
  const store = ctx.store;
  const sites: Site[] = [];
  const leaves = atoms(bytes);
  if (bytes.length === 0) return { sites, leaves };

  // Byte atoms (implicit negative-id single-byte leaves) are admitted as
  // recognised sites only while atoms can still DISCRIMINATE at this corpus
  // scale (see {@link atomIsHub}).  On a small store a single-letter fact
  // ("a" → "A") is genuine learnt content and its site is essential; on a
  // large one every letter of every query would otherwise become a
  // "recognised form" — the bridge then finds junction connectors between
  // bare letters, cover follows edges hanging off them, and pure noise
  // ("qq8f3kz9…") grounds to an arbitrary learnt sentence instead of
  // silence.  Atoms stay available as leaves (PASS-carried literals) and
  // through exact tier-0 resolution regardless.
  const atomsAreHubs = atomIsHub(corpusN(ctx), ctx.space.maxGroup);
  // The sweeps and the climb can legitimately re-derive the SAME (start, end,
  // id) site.  Duplicate site entries are not wrong evidence, but they double
  // the weight cover's derivation search gives that span, distorting its cost
  // model — the same span must count once.
  const seen = new Set<string>();
  // The question itself is never a fragment of something longer: a span
  // covering the WHOLE question is exempt from both scale gates below.
  const whole = (start: number, end: number) =>
    start === 0 && end === bytes.length;
  const emit = (start: number, end: number, id: number) => {
    if (id < 0 && atomsAreHubs && !whole(start, end)) return;
    // A SITE MUST SPAN ONE WINDOW.  Below W, byte overlap is chance, not
    // evidence (evidence.ts).
    //
    // A span covering the WHOLE query is exempt: then it is not a fragment of
    // something longer, it is the question ("hi" asked on its own).
    if (
      atomsAreHubs && end - start < ctx.space.maxGroup && !whole(start, end)
    ) return;
    const key = start + "," + end + "," + id;
    if (seen.has(key)) return;
    seen.add(key);
    if (!leadsSomewhere(ctx, id)) return;
    if (!writesForm(ctx, bytes, [start, end], id)) return;
    sites.push({ start, end, payload: id });
  };

  // ── THE ONE EXACT SWEEP ──────────────────────────────────────────────
  // Every form that leads somewhere has a FLAT twin (a deposit is interned
  // whole and flat; a suffix inherits an edge only where its flat twin
  // exists), and with implicit byte leaves the flat probe is exact at any
  // offset.  So "which spans of the question are stored forms?" is one
  // sweep: every span within one reach of every start, the hash extended a
  // byte at a time (Store.flatSpans), each hit resolved; and the whole
  // question's edges beyond the reach.  Where the exact probe misses, the
  // canonical sweep proposes.
  const flatAt = store.flatSpans?.(bytes) ??
    ((start: number, end: number) => flatId(ctx, bytes.subarray(start, end)));
  const n = bytes.length;
  const reach = sweepReach(ctx);
  // Spans the exact probe did not name — what the canonical sweep asks.
  // One bit per span within the reach of its start (`p·(reach+1) + e−p`), so a
  // question of n bytes keeps n·reach bits, not a hash set of every miss; the
  // longer edge spans keep a set.
  const near = new Uint8Array(Math.ceil((n * (reach + 1)) / 8));
  const far = new Set<number>();
  const missed = {
    add: (p: number, e: number): void => {
      const i = p * (reach + 1) + e - p;
      if (e - p <= reach) near[i >> 3] |= 1 << (i & 7);
      else far.add(p * (n + 1) + e);
    },
    has: (p: number, e: number): boolean => {
      const i = p * (reach + 1) + e - p;
      return e - p <= reach
        ? (near[i >> 3] & (1 << (i & 7))) !== 0
        : far.has(p * (n + 1) + e);
    },
  };
  const exact = (p: number, e: number, chained: boolean): boolean => {
    if (ctx.meter) ctx.meter.recogniseSpans++;
    const flat = flatAt(p, e);
    if (flat === null) {
      missed.add(p, e);
      return false;
    }
    // At the scale where atoms are hubs, a stored run is read only when it can
    // lead somewhere: it bears an edge itself, a deposit learnt it whole, or it
    // is the flat twin of one that was — a flat node no larger form holds (a
    // window or a piece always is held).  Existence probes, paid before the
    // fold `resolve` would cost; the canonical sweep asks for the member of its
    // class that leads on.
    if (
      chained && atomsAreHubs && !bearsEdge(ctx, flat) &&
      heldWithin(ctx, flat) && !ctx.store.learntWhole(flat)
    ) {
      missed.add(p, e);
      return false;
    }
    const id = resolve(ctx, bytes.subarray(p, e));
    if (id === null) {
      if (ctx.meter) ctx.meter.bloomFalsePositives++;
      missed.add(p, e);
      return false;
    }
    // A flat entry that leads nowhere resolves to the member of its canonical
    // class that does (`resolve`), and that member's bytes are not the span's.
    emit(p, e, id);
    return true;
  };
  for (let p = 0; p < n; p++) {
    emit(p, p + 1, -(bytes[p] + 1));
    const last = Math.min(n, p + reach);
    for (let e = p + 2; e <= last; e++) exact(p, e, true);
  }
  // The question's own edges beyond the reach: a whole trained form at
  // either end, however long — and, at the end, one byte short of it (a
  // closing separator belongs between forms).
  for (let e = reach + 1; e <= n; e++) exact(0, e, false);
  for (let s0 = n - reach - 1; s0 > 0; s0--) {
    if (!exact(s0, n, false)) exact(s0, n - 1, false);
  }
  // THE CANONICAL SWEEP — the same sweep over the question's canonical
  // bytes.  They keep every offset ({@link offsetCanon}), so the canonical key
  // of a span IS that span of them, its hashes extend a byte at a time exactly
  // as the exact one's does, and the negative filters answer most spans with no
  // I/O.  A member of its class is in the canon index, or is canonical itself
  // and has a flat twin.  A hit only proposes: `resolve` re-canonicalizes and
  // verifies.
  const canonFind = store.canonFind?.bind(store);
  if (ctx.canon !== null && canonFind !== undefined) {
    const canonical = offsetCanon(ctx, bytes);
    const hashes = new SpanHashes(canonical);
    const twin = store.flatSpans?.(canonical) ??
      ((s: number, e: number) => flatId(ctx, canonical.subarray(s, e)));
    // Where the last byte the canonicalizer changed before each place stands.
    const changed = new Int32Array(n + 1).fill(-1);
    for (let i = 0; i < n; i++) {
      changed[i + 1] = canonical[i] === bytes[i] ? changed[i] : i;
    }
    const ask = (p: number, e: number): void => {
      if (e - p < 2 || !missed.has(p, e)) return;
      if (ctx.meter) ctx.meter.recogniseCanonSpans++;
      if (
        canonFind(hashes.of(p, e), 1).length === 0 &&
        (changed[e] < p || twin(p, e) === null)
      ) return;
      const id = resolve(ctx, bytes.subarray(p, e));
      if (id !== null) emit(p, e, id);
      else if (ctx.meter) ctx.meter.canonProbesDenied++;
    };
    for (let p = 0; p < n; p++) {
      const last = p === 0 ? n : Math.min(n, p + reach);
      for (let e = p + 1; e <= last; e++) ask(p, e);
    }
    for (let s0 = 1; s0 < n - reach; s0++) {
      ask(s0, n - 1);
      ask(s0, n);
    }
    // The question itself, where its canonical form keeps no offset.
    const itself = resolve(ctx, bytes);
    if (itself !== null) emit(0, n, itself);
  }
  // A FORM LONGER THAN THE REACH, inside the stream (a deposited paragraph
  // quoted mid-question) is found by structure.  Every stretch of half the
  // reach lies whole inside such a form, so its rarest stored window is the
  // form's own; the contexts that window climbs to are proposed, and the bytes
  // decide (the stream holds the form).
  const half = Math.ceil(reach / 2);
  const climbed = new Set<number>();
  for (let p = 0; n > reach && p + half <= n; p += half) {
    const best = rarestWindow(ctx, bytes, hubBound(ctx), [[p, p + half]]);
    if (best === null) continue;
    const { roots } = edgeAncestors(
      ctx,
      best,
      corpusN(ctx),
      sharedReachMemo(ctx),
    );
    for (const root of roots) {
      if (climbed.has(root)) continue;
      climbed.add(root);
      // The form's first `reach + 1` bytes decide most roots: shorter, it is no
      // long form; absent from the bytes, the bytes do not hold it.
      const head = store.bytesPrefix(root, reach + 1);
      if (head.length <= reach || indexOf(bytes, head, 0) < 0) continue;
      const len = store.contentLen(root, n + 1);
      if (len > n) continue;
      const at = indexOf(bytes, store.bytes(root), 0);
      if (at >= 0) emit(at, at + len, root);
    }
  }

  ctx.trace?.step(
    "recognise",
    [rItem(bytes, "query")],
    sites.map((s) =>
      rItem(bytes.subarray(s.start, s.end), "form", s.payload, [
        s.start,
        s.end,
      ])
    ),
    `decompose the query into ${sites.length} learnt form(s) that lead somewhere` +
      ` (over ${leaves.length} perceived leaves)`,
  );

  return { sites, leaves };
}

/** THE THINGS a span of bytes holds — the one entity reader of the walk's
 *  pivot (`pivotsOf`) and the engine's derive-through (`entityProposals`):
 *  every stored form recognition reads in the bytes, and in their canonical
 *  spelling, that a deposit learnt WHOLE and that leads on.  The canonical
 *  spelling is the canonical class read WITHOUT an index — a deposit spelled
 *  `gustaf molander` is found in `Gustaf Molander` — at the cost of one more
 *  memoised recognition.  Each thing with its span in the bytes and whether
 *  the canonical spelling held it; first occurrence per node, exact spelling
 *  first, in recognition's order. */
export function thingsIn(
  ctx: MindContext,
  bytes: Uint8Array,
): Array<{ id: number; span: [number, number]; canonical: boolean }> {
  const out: Array<{ id: number; span: [number, number]; canonical: boolean }> =
    [];
  const seen = new Set<number>();
  const take = (b: Uint8Array, canonical: boolean): void => {
    for (const s of recognise(ctx, b).sites) {
      if (s.payload < 0 || seen.has(s.payload)) continue;
      if (!ctx.store.hasNext(s.payload) || !ctx.store.learntWhole(s.payload)) {
        continue;
      }
      seen.add(s.payload);
      out.push({ id: s.payload, span: [s.start, s.end], canonical });
    }
  };
  take(bytes, false);
  const c = offsetCanon(ctx, bytes);
  if (!bytesEqual(c, bytes)) take(c, true);
  return out;
}
