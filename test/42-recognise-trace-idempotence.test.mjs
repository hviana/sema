// 42-recognise-trace-idempotence.test.mjs — recognise() must return the SAME
// result whether or not inspectRationale is attached: tracing never changes what
// the system decides, only whether it explains itself.
//
// The memo (`recogniseMemo`, keyed by exact byte content) is consulted and
// filled with a trace or without one, and a hit emits the trace step itself.  A
// traced turn that recomputed instead would ask once per reader — cover, reason,
// articulate — of a tree whose subtrees `_resolvedSubtrees` already holds.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { recognise } from "../dist/src/mind/recognition.js";

const enc = (s) => new TextEncoder().encode(s);

test("recognise(): a traced call returns the identical cached result, not a degraded recompute", async () => {
  const m = new Mind({ seed: 7 });
  // A long, deeply-chunked query (enough leaf-parents for foldTree's
  // subtree cache to matter) that also recurs as a learnt SOURCE, so its
  // own subtree — and many of its word-level sub-leaves — resolve and get
  // cached into ctx._resolvedSubtrees on the first walk.
  const words = [
    "hello",
    "world",
    "foo",
    "bar",
    "baz",
    "qux",
    "quux",
    "corge",
    "grault",
    "garply",
    "waldo",
    "fred",
    "plugh",
    "xyzzy",
    "thud",
  ];
  const long = words.join(" ") + " " + words.slice().reverse().join(" ");
  await m.ingest([
    [long, "some reply text here"],
    ...words.map((w, i) => [w, `word ${i}`]),
  ]);

  // _resolvedSubtrees is kept by the conversation machinery: reproduce that
  // shape directly for a controlled, deterministic unit test.
  m.perceiveMemo = new Map();
  m.recogniseMemo = new Map();
  m._resolvedSubtrees = new WeakMap();
  m.trace = null;

  const bytes = enc(long);
  const untraced = recognise(m, bytes);
  assert.ok(
    untraced.sites.length > 0,
    "sanity: the untraced call must find sites",
  );

  m.trace = { enter: () => undefined, step: () => undefined };
  const traced = recognise(m, bytes);

  assert.equal(
    traced,
    untraced,
    "a traced call must return the SAME cached Recognition object, not " +
      "recompute (and potentially degrade) it",
  );
  assert.equal(
    traced.sites.length,
    untraced.sites.length,
    `traced and untraced site counts must match, got ${traced.sites.length} ` +
      `vs ${untraced.sites.length}`,
  );
});
