// 38-reason-restate-guard.test.mjs — reason()'s multi-hop walk must not land on
// bytes ALREADY PRESENT in the query.
//
// A question can ground on an anchor that leads on, hop after hop, to content the
// query itself holds: `Hello`, from its own first turn.  Voicing that back only
// restates part of the question.  So a hop is refused where what it lands on is
// already said, in whatever spelling, unless the question still asks it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { closeOver } from "../dist/src/mind/derivation.js";
import { walkLayer } from "../dist/src/mind/reasoning.js";
import { resolve } from "../dist/src/mind/primitives.js";
import { contentOf } from "../dist/src/kernel.js";

/** The walk alone, as one layer of the closure engine. */
const reason = (m, q, state, consumed, pre) =>
  closeOver(state, q, m.space.maxGroup, [walkLayer(m, q, consumed, pre)]);

const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b);

const mk = (seed) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

test("reason(): a forward hop landing on bytes already present in the query is refused", async () => {
  const m = mk(1);
  // "bridge context" is a learnt fact SOURCE whose continuation is "Hello" —
  // the multi-hop chain's next, and only, forward step.
  await m.ingest([["ask topic", "bridge context"], [
    "bridge context",
    "Hello",
  ]]);

  // The query already contains "Hello" verbatim — e.g. a prior turn's own
  // greeting, exactly the accumulated-conversation shape from the live
  // trace.  The grounded starting answer is "bridge context" (as if some
  // upstream mechanism already grounded it) — reason()'s job is only to
  // decide whether to hop FURTHER from it.
  const query = enc("Hello, ask topic what happens next");
  const answer = enc("bridge context");
  const pre = {
    content: contentOf(query),
    queryResolved: resolve(m, query),
  };

  // `reason()` reports the WHOLE extension (bytes + what it carried + how many
  // steps) so a caller can price it; these assertions measure the bytes, and
  // that is all this change touches — the law they pin is untouched.
  // `reason()` now consumes and returns the derivation STATE; with no remainder
  // the derivation is CLOSED, so the law admits any contained continuation —
  // which is exactly what these two cases exercise.  The assertions below are
  // untouched.
  const state = {
    product: answer,
    accounted: [],
    remainder: [],
    cost: 0,
  };
  const out = (await reason(m, query, state, new Set(), pre)).product;
  assert.equal(
    dec(out),
    "bridge context",
    `must not hop onto "Hello" — it already restates content the query itself contains, got "${
      dec(out)
    }"`,
  );
  await m.store.close();
});

test("a forward hop onto what the question still asks is taken, and no other", async () => {
  const m = mk(1);
  const fact = "a wholly new fact of the bridge";
  await m.ingest([["ask topic", "bridge context"], ["bridge context", fact]]);
  assert.equal(await m.respondText("ask topic"), "bridge context");
  assert.equal(await m.respondText("ask topic: wholly new fact?"), fact);
  await m.store.close();
});

test("what the question says in another spelling is said", async () => {
  const m = mk(1);
  await m.ingest([["ask topic", "bridge context"], [
    "bridge context",
    "The Harbour",
  ]]);
  for (const said of ["The Harbour", "the harbour", "THE  HARBOUR"]) {
    assert.equal(
      await m.respondText(`${said}, ask topic`),
      "bridge context",
      said,
    );
  }
  await m.store.close();
});
