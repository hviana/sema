// 196-another-cut-the-same-memory.test.mjs — one training under several cuts.
//
// The fold cuts where the ranks of the byte pairs say, and any other ranking
// would do as well.  So the engine is copied here with another ranking, nothing
// else changed, and the same facts are learnt by both: whatever one memory says
// and the other does not was read off the cut.  The things are drawn bytes, long
// and short, each told of alone and inside longer facts, so that the cut leaves
// some as nodes of one memory and not of the other.
//
//   196.1 a form is what was learnt: neither what holds it, nor who it keeps
//         company with, nor when it was learnt hangs on the cut;
//   196.2 what is asked of a memory, in full, in part, in another case or by
//         chance, is answered the same;
//   196.3 so is what is browsed and searched in it.
//   196.4 so are the forms a vector proposes, and in the same order.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { rng } from "../dist/src/vec.js";

const RANKS = [1, 131, 569];

/** The engine under each ranking of the cuts. */
const dir = mkdtempSync(join(tmpdir(), "sema-cuts-"));
const engines = [];
for (const rank of RANKS) {
  const src = join(dir, `${rank}`, "src");
  cpSync(fileURLToPath(new URL("../dist/src", import.meta.url)), src, {
    recursive: true,
  });
  writeFileSync(join(dir, `${rank}`, "package.json"), '{"type":"module"}');
  const path = join(src, "geometry.js");
  const text = readFileSync(path, "utf8");
  const ranked = text.replace(
    /Math\.imul\(pair \+ 1,/g,
    `Math.imul(pair + ${rank},`,
  );
  assert.ok(rank === 1 || ranked !== text, "the ranking is where it was");
  writeFileSync(path, ranked);
  const load = (file) => import(pathToFileURL(join(src, file)).href);
  engines.push({
    ...await load("index.js"),
    ...await load("mind/traverse.js"),
    ...await load("mind/primitives.js"),
    ...await load("mind/match.js"),
    ...await load("mind/scale.js"),
  });
}
test.after(() => rmSync(dir, { recursive: true, force: true }));

const latin = (b) => Buffer.from(b).toString("latin1");
const joined = (...parts) => Uint8Array.from(parts.flat());

/** Things of 3 to 14 bytes, each with a fact of its own and in facts of two. */
function lived(seed) {
  const next = rng(seed);
  const drawn = (n) => Array.from({ length: n }, () => 65 + (next() * 26 | 0));
  const some = (list) => list[next() * list.length | 0];
  const things = Array.from({ length: 24 }, () => drawn(3 + (next() * 12 | 0)));
  const ties = Array.from({ length: 3 }, () => drawn(6));
  const pairs = [];
  for (const thing of things) {
    pairs.push([joined(some(things), some(ties), thing), joined(drawn(9))]);
    pairs.push([joined(thing, some(ties), some(things)), joined(some(things))]);
    if (next() < 0.6) pairs.push([joined(thing), joined(drawn(5), thing)]);
  }
  return { things, ties, pairs, next };
}

async function memories(seed, use) {
  const told = lived(seed), said = [];
  for (const engine of engines) {
    const { Mind, SQliteStore } = engine;
    const mind = new Mind({
      seed: 7,
      store: new SQliteStore({ path: ":memory:" }),
    });
    await mind.ingest(told.pairs);
    await mind.buildCanonIndex();
    said.push(await use(mind, engine, lived(seed)));
    said.at(-1).nodes = mind.store.nodeCount();
    await mind.store.close();
  }
  assert.ok(
    said.some(({ nodes }) => nodes !== said[0].nodes),
    "the cuts must differ",
  );
  for (const other of said) delete other.nodes;
  for (const other of said.slice(1)) assert.deepEqual(other, said[0]);
  return said[0];
}

test("196.1 a form is what was learnt, wherever it was cut", async () => {
  for (const seed of [1, 2, 3]) {
    const { held } = await memories(seed, async (mind, engine, { pairs }) => {
      const { store } = mind;
      const text = (id) => latin(store.bytes(id));
      const forms = [...new Set(pairs.flat().map(latin))]
        .map((form) => Uint8Array.from(Buffer.from(form, "latin1")));
      const held = {}, reached = {}, company = {};
      for (const form of forms) {
        const id = engine.resolve(mind, form), name = latin(form);
        held[name] = engine.formsHolding(mind, id, Infinity);
        const reach = engine.edgeAncestors(mind, id, engine.corpusN(mind));
        reached[name] = reach.saturated
          ? "many"
          : [reach.contextsReached, ...reach.roots.map(text).sort()];
        company[name] = (await engine.haloSiblings(mind, id)).map((h) =>
          text(h.id)
        );
      }
      return {
        held,
        reached,
        company,
        first: engine.oldest(
          mind,
          forms.map((form) => engine.resolve(mind, form)).sort((a, b) => b - a),
          Infinity,
        ).map(text),
      };
    });
    const said = lived(seed).pairs.flat().map(latin);
    for (const form in held) {
      assert.equal(
        held[form],
        form.length < 3
          ? 1
          : new Set(said.filter((other) => other.includes(form))).size,
        "as many forms hold it as write it",
      );
    }
  }
});

test("196.2 what is asked is answered the same, wherever the memory was cut", async () => {
  for (const seed of [4, 5]) {
    const { answers } = await memories(
      seed,
      async (mind, _engine, { things, ties, pairs, next }) => {
        const some = (list) => list[next() * list.length | 0];
        const answers = {};
        for (let i = 0; i < 48; i++) {
          const [asked] = some(pairs);
          const at = next() * 5 | 0;
          const question = [
            () => asked,
            () => asked.subarray(at),
            () => asked.subarray(0, asked.length - at),
            () => joined(some(things), some(ties)),
            () => asked.map((b) => b + 32),
            () => joined(some(things), [32], some(things)),
          ][i % 6]();
          answers[latin(question)] = await mind.respondText(latin(question));
        }
        return { answers };
      },
    );
    assert.ok(
      Object.values(answers).filter((a) => a !== "").length >= 12,
      "the memories must answer",
    );
  }
});

test("196.3 what is browsed and searched is the same, wherever the memory was cut", async () => {
  await memories(6, (mind, _engine, { things }) => {
    const contexts = (r) => r.pairs.map((p) => latin(p.context));
    return {
      browsed: [0, 0.3, 0.7].map((from) =>
        contexts(mind.sampleCorpus(4, from))
      ),
      searched: things.map((t) => contexts(mind.searchCorpus(joined(t), 5))),
    };
  });
});

test("196.4 a vector proposes the same forms, wherever the memory was cut", async () => {
  for (const seed of [7, 8, 9]) {
    await memories(seed, async (mind, engine, { things, ties }) => {
      const asked = things.flatMap((t) => [joined(t), joined(t, ties[0])]);
      const near = [];
      for (const bytes of asked) {
        const hits = await mind.store.resonate(
          engine.gistOf(mind, Uint8Array.from(bytes)),
          24,
        );
        near.push(hits.map((h) => latin(mind.store.bytes(h.id))));
      }
      return { near };
    });
  }
});
