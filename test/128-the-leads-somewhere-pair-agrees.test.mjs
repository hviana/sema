// 128-the-leads-somewhere-pair-agrees.test.mjs — THE PAIR, PINNED
//
// "Does this node lead somewhere?" has ONE raw definition — the store's
// `leadsSomewhere` (`hasNext || hasHalo`) — and ONE memoised reading of it,
// `traverse.ts`'s `leadsSomewhere` (`cachedHasNext || hasHalo`), which the Mind
// lends to the search.  This pins the AGREEMENT, node by node, through the observable surface only:
// `mind.leadsSomewhere(id)` against `store.leadsSomewhere(id)`, and both against
// the two probes the definition is made of.
//
// It is NOT a claim that the two are the same function: one reads a memo, the
// other reads the store.  The claim is that the memoised reading and the store
// reading agree — what would break first if `cachedHasNext` ever outlived a
// store write.
//
// Every node the corpus mints is read, and the guards say that some have an edge
// and some a halo, so an all-false walk cannot pass.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const CORPUS = [
  ["birds fly in the sky", "planes fly in the sky"],
  ["kites fly in the sky", "arrows fly in the sky"],
  ["the sky is blue", "the sea is blue"],
  ["ice is cold", "steel is cold"],
  ["water boils at one hundred degrees", "iron melts at one thousand degrees"],
];

test("the two homes of 'leads somewhere' agree, node by node", async () => {
  const m = new Mind({ seed: 1, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(CORPUS);

  const total = m.store.nodeCount();
  let withEdge = 0;
  let withHalo = 0;
  for (let id = 0; id < total; id++) {
    const named = m.leadsSomewhere(id);
    const stored = m.store.leadsSomewhere(id);
    const hasEdge = m.store.hasNext(id);
    const hasHalo = m.store.hasHalo(id);
    if (hasEdge) withEdge++;
    if (hasHalo) withHalo++;
    assert.equal(
      stored,
      hasEdge || hasHalo,
      `node ${id}: the store's definition must be its two probes`,
    );
    assert.equal(
      named,
      stored,
      `node ${id}: traverse.leadsSomewhere says ${named}, ` +
        `the store says ${stored} (hasNext=${hasEdge}, hasHalo=${hasHalo})`,
    );
  }

  assert.ok(total > 10, `corpus should mint more than 10 nodes, got ${total}`);
  assert.ok(
    withEdge > 0,
    "no node in this corpus has a continuation: the edge side of the pair is untested",
  );
  assert.ok(withHalo > 0, "no node keeps company: the halo side is untested");

  await m.store.close();
});
