// 96-bytes-walk-termination.test.mjs — `bytes()` must TERMINATE when its
// traversal memo cannot hold the reconstruction's working set.
//
// `bytes()` is an iterative post-order walk: it peeks the top of an explicit
// stack, pushes any child that is not yet resolved, and concatenates once every
// child is.  It terminates only over a memo that GROWS.  `_bytesCache` is not
// one: it EVICTS, and its `"smallest"` policy prefers the cheapest-to-rebuild
// entries, exactly the small, freshly-resolved children the parents still on
// the stack are waiting for, which would then be re-pushed without end.  So the
// walk memoizes into a LOCAL map, and each node resolves at most once per call.
//
// Here the subtree's children sum to more bytes than the ceiling, so no cursor
// position can save a walk that trusts the cache: it would hang, and
// `node --test` would report a timeout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const D = 64;
const gist = () => {
  const v = new Float32Array(D);
  v[0] = 1;
  return v;
};

test("bytes() terminates when its memo cannot hold the working set", async () => {
  // A ceiling small enough to saturate in milliseconds.  The mechanism is
  // scale-free: this is the only thing scaled down from the field case.
  const CEILING = 4096;
  const store = new SQliteStore({
    D,
    bytesCacheMax: CEILING,
    path: ":memory:",
  });

  // One ordinary 9,600-byte form: 300 distinct 32-byte children under a root.
  const KIDS = 300, WIDTH = 32;
  const kids = [];
  for (let b = 0; b < KIDS; b++) {
    const buf = new Uint8Array(WIDTH);
    for (let i = 0; i < WIDTH; i++) buf[i] = (b * 131 + i * 17) & 0xff;
    kids.push(await store.putLeaf(buf, gist()));
  }
  const root = await store.putBranch(kids, gist());
  const expected = store.contentLen(root);
  assert.equal(expected, KIDS * WIDTH);

  // Churn the subtree out of the memo and leave it AT its ceiling — the steady
  // state every long run reaches.
  for (let k = 0; k < 4000; k++) {
    const buf = new Uint8Array(48);
    for (let i = 0; i < 48; i++) buf[i] = (k * 7919 + i * 251) & 0xff;
    await store.putLeaf(buf, gist());
  }

  // The premise the guard rests on: the memo genuinely cannot hold the working
  // set.  If a future change grows the ceiling or shrinks the fixture, this
  // assertion fails LOUDLY rather than letting the test pass vacuously.
  assert.ok(
    KIDS * WIDTH > CEILING,
    `fixture must exceed the memo ceiling (${KIDS * WIDTH} vs ${CEILING})`,
  );

  const out = store.bytes(root);
  assert.equal(out.length, expected);
  for (let b = 0; b < KIDS; b++) {
    for (let i = 0; i < WIDTH; i++) {
      assert.equal(out[b * WIDTH + i], (b * 131 + i * 17) & 0xff);
    }
  }
});
