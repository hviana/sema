// 145-the-instrument-answers.test.mjs — a measurement must move what it claims to
// measure.
//
// Several suites measure structure with `edgeSourceCount()`.  An instrument that
// answers without being alive looks exactly like a result, so the instrument
// itself is pinned here: it must MOVE when a deposit adds structure, and must NOT
// move when the same text is deposited again.  The first says it is alive, the
// second that it discriminates.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Mind, SQliteStore } from "../dist/src/index.js";

async function withStore(fn) {
  const dir = mkdtempSync(join(tmpdir(), "sema-145-"));
  const store = new SQliteStore({ path: join(dir, "store") });
  try {
    return await fn(new Mind({ seed: 7, store }), store);
  } finally {
    await store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("145.1 the instrument is alive: a deposit moves the edge-source count", async () => {
  await withStore(async (mind, store) => {
    const before = store.edgeSourceCount();
    await mind.ingest([["a b c d", "e f g h i"]]);
    const after = store.edgeSourceCount();
    assert.ok(
      after > before,
      `a deposit must move the count (was ${before}, now ${after}) — if it does not, ` +
        `every probe that reads this number measures the wrong quantity`,
    );
  });
});

test("145.2 the instrument discriminates: the same pair moves nothing", async () => {
  await withStore(async (mind, store) => {
    await mind.ingest([["a b c d", "e f g h i"]]);
    const once = store.edgeSourceCount();
    await mind.ingest([["a b c d", "e f g h i"]]);
    assert.equal(
      store.edgeSourceCount(),
      once,
      "the same pair again must not move the count — otherwise the number cannot tell " +
        "new structure from a repeated one, and F of the audit would be unmeasurable",
    );
  });
});
