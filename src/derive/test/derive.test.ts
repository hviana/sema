// Self-contained tests for the `derive` library: the lightest-derivation
// engine (including a multi-premise *bridge* rule). Uses node:test; no
// dependency on sema.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type DeductionSystem,
  lightestDerivation,
  MinHeap,
} from "../src/index.js";

// ── engine: Dijkstra/Knuth core with a bridge (multi-premise) rule ─────────

test("lightestDerivation solves a hypergraph with a bridge premise", () => {
  // Items: "A", "B", "AB". Axioms A (3) and B (4). A binary bridge A ∧ B → AB
  // at cost 1. The only derivation of AB costs 3 + 4 + 1 = 8.
  const A = "A", B = "B", AB = "AB";
  const system: DeductionSystem<string> = {
    key: (s) => s,
    axioms: () => [{ item: A, cost: 3 }, { item: B, cost: 4 }],
    isGoal: (s) => s === AB,
    *rules(item) {
      // Bridge fires from either premise; the engine waits until both are known.
      if (item === A) yield { premises: [A, B], conclusion: AB, cost: 1 };
      if (item === B) yield { premises: [A, B], conclusion: AB, cost: 1 };
    },
  };
  const d = lightestDerivation(system);
  assert.ok(d);
  assert.equal(d.item, AB);
  assert.equal(d.cost, 8);
  assert.equal(d.premises.length, 2); // it really used the bridge
});

test("lightestDerivation picks the cheaper of competing derivations", () => {
  // Two ways to reach the goal G from axiom S: S→G cost 10, or S→M→G cost 3+3.
  const system: DeductionSystem<string> = {
    key: (s) => s,
    axioms: () => [{ item: "S", cost: 0 }],
    isGoal: (s) => s === "G",
    *rules(item) {
      if (item === "S") {
        yield { premises: ["S"], conclusion: "G", cost: 10 };
        yield { premises: ["S"], conclusion: "M", cost: 3 };
      }
      if (item === "M") yield { premises: ["M"], conclusion: "G", cost: 3 };
    },
  };
  const d = lightestDerivation(system);
  assert.ok(d);
  assert.equal(d.cost, 6); // via M, not the direct 10
  assert.equal(d.rule?.premises[0], "M");
});

test("lightestDerivation returns null when the goal is unreachable", () => {
  const system: DeductionSystem<number> = {
    key: (n) => "" + n,
    axioms: () => [{ item: 0, cost: 0 }],
    isGoal: (n) => n === 99,
    *rules(n) {
      if (n < 3) yield { premises: [n], conclusion: n + 1, cost: 1 };
    },
  };
  assert.equal(lightestDerivation(system), null);
});

test("the agenda's ties surface in the order they were pushed", () => {
  const heap = new MinHeap<string>();
  for (const v of ["a", "b", "c", "d", "e"]) heap.push(1, v);
  // Whatever else the heap holds, before them or among them.
  heap.push(0, "first");
  heap.push(1, "f");
  assert.equal(heap.pop()?.value, "first");
  heap.push(1, "g");
  const out = [];
  while (heap.size > 0) out.push(heap.pop()?.value);
  assert.deepEqual(out, ["a", "b", "c", "d", "e", "f", "g"]);
});

test("a pooling rule counts once, on the final costs of all its premises", () => {
  // B is reachable at 9, and at 2 + 1 = 3 through C: the bridge is offered at
  // A and at B, and pools 1 + 3 + 1 = 5 once.
  const rule = {
    premises: ["A", "B"],
    conclusion: "P",
    cost: 1,
    combine: "sum" as const,
  };
  const system: DeductionSystem<string> = {
    key: (s) => s,
    axioms: () => [
      { item: "A", cost: 1 },
      { item: "B", cost: 9 },
      { item: "C", cost: 2 },
    ],
    isGoal: () => false,
    *rules(item) {
      if (item === "C") yield { premises: ["C"], conclusion: "B", cost: 1 };
      if (item === "A" || item === "B") yield rule;
    },
    pool: new Map(),
  };
  assert.equal(lightestDerivation(system), null);
  const pooled = system.pool!.get("P")!;
  assert.equal(pooled.cost, 5);
  assert.equal(pooled.contributions.length, 1);
});
