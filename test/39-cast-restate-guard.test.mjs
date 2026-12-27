// 39-cast-restate-guard.test.mjs — CAST's substitution does not append a
// forward-followed edge whose bytes are ALREADY PRESENT in the query (`echoes`,
// cast.ts): what the displaced structure leads to may restate what an earlier
// turn already said.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = (seed) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });

test("CAST substitution: a followed edge landing on bytes already present in the query is refused", async () => {
  const m = mk(7);
  // "Ice is cold" is CAST's displaced structure for "What if steel were
  // cold?" (mirrors test/33's own substitution corpus), and leads on.
  await m.ingest([
    ["Fire is hot", "hot"],
    ["Steel is hard", "hard"],
    ["Water is wet", "wet"],
    ["Ice is cold", "It melts in the sun"],
  ]);

  const steps = [];
  // The query already says what it leads to (as if some earlier turn had
  // already mentioned it) — reason() and CAST both must recognise the
  // followed edge restates it, not append it a second time.
  const r = await m.respond(
    "What if steel were cold? It melts in the sun.",
    (s) => steps.push(s),
  );
  const got = new TextDecoder().decode(r.bytes).replace(/\0/g, "");
  assert.ok(
    !got.includes("melts"),
    `substitution must not append what the query says, got "${got}"`,
  );

  const proj = steps.find((s) =>
    s.mechanism.at(-1) === "projectCounterfactual" &&
    s.inputs.some((i) => i.role === "filler")
  );
  assert.ok(
    proj,
    "expected the substitution schema's projectCounterfactual step",
  );
  const projected = new TextDecoder().decode(
    new TextEncoder().encode(proj.outputs[0].text),
  );
  assert.ok(
    !projected.includes("melts"),
    `the substitution's own projection must stop before the restating hop, got "${projected}"`,
  );
  await m.store.close();
});

test("CAST substitution: an ordinary followed edge onto genuinely new content is unaffected", async () => {
  const m = mk(7);
  await m.ingest([
    ["Fire is hot", "hot"],
    ["Steel is hard", "hard"],
    ["Water is wet", "wet"],
    ["Ice is cold", "It melts in the sun"],
  ]);

  const steps = [];
  await m.respond("What if steel were cold?", (s) => steps.push(s));
  const proj = steps.find((s) =>
    s.mechanism.at(-1) === "projectCounterfactual" &&
    s.inputs.some((i) => i.role === "filler")
  );
  assert.ok(
    proj?.outputs[0].text.includes("It melts in the sun"),
    `an ordinary followed edge onto content the query never mentioned must ` +
      `still fire, got "${proj?.outputs[0].text}"`,
  );
  await m.store.close();
});
