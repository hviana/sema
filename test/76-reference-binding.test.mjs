// 76-reference-binding.test.mjs — REFERENCE: voicing a slot with the
// context's own bytes.
//
// WHAT A SLOT TELLS APART.  Every other matcher and gate compares ground bytes;
// only a POSITION whose occupant comes from the context rather than the corpus
// can tell
//
//     "the corpus does not explain these bytes"        (PASS — refuse)
//
// apart from
//
//     "these bytes occupy a place the corpus keeps open"   (bind).
//
// Both arrive as unaligned residue.  Asked `How do I compile main.c?`, a corpus
// that knows hello.c / server.c / parser.c attests, three times over, exactly
// what to do with a name in that slot.
//
// WHY IT IS NOT A SUBSTITUTION.  A substitution asserts EQUIVALENCE, and
// nothing can corroborate an equivalence claim about bytes the corpus has never
// seen.  A reference asserts no
// equivalence.  It asserts POSITION, and the bytes come from the asker, so
// voicing them cannot fabricate corpus knowledge.  The only thing that can be
// fabricated is the RELATION claimed about them — the licence's whole subject.
//
// THE LICENCE, IN ONE BYTE CONSTRUCTION (reference.ts).  Each instance i of
// one frame proposes the answer
//
//     substituteAll(cont_i, fillers_i -> referents)
//
// and every instance must propose the same bytes: the corpus then attests
// byte-exactly that the continuation is a function of the fillers and nothing
// else.  No threshold, no similarity, no
// new constant.  Three readings, all pinned below:
//
//   CARRIED    the continuation quotes the fillers  -> splice the referents
//   ABSORBED   the continuation is constant         -> the precedents' to say
//   REFUSED    the continuation carries filler-DEPENDENT content
//
// THE FABRICATION THIS FORBIDS.  `What is the capital of Zamunda?` has an
// unambiguous slot and a pure cohort of instances of `What is the capital of X?`.
// Every structural gate passes; only the licence refuses, on
// `replace("Tokyo", "Japan" -> "France") != "Paris"`.  That refusal is the only
// thing between this mechanism and invented capitals.
//
// THE SLOT IS AN ALIGNMENT GAP, NOT "THE NOVEL PART".  Novelty fails as a
// delimiter, however it is read:
//   * "positions covered by no stored W-window" only BRACKETS the slot — it is
//     dilated by up to W-1 at each edge (`main.c?` for `main.c`), so
//     splicing it carries the query's punctuation into the answer;
//   * at corpus scale it does not fire at all — every window of `Zamunda` and
//     `flurbish` is already attested somewhere.
// The gap between the query and an instance of its frame IS the varying slot,
// contracted to its core.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { dominates } from "../dist/src/geometry.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { Precomputed } from "../dist/src/mind/pipeline-mechanism.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { bindReference } from "../dist/src/mind/mechanisms/reference.js";
import { frameSlots } from "../dist/src/mind/match.js";
import { resolve } from "../dist/src/mind/primitives.js";
import { contentOf } from "../dist/src/kernel.js";

const dec = new TextDecoder();
const clean = (b) => dec.decode((b ?? new Uint8Array()).filter((x) => x !== 0));

const mindWith = async (pairs) => {
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest(pairs);
  return m;
};

/** The frame whose continuation QUOTES its filler. */
const CARRIED = [
  ["How do I compile hello.c?", "Run gcc hello.c"],
  ["How do I compile server.c?", "Run gcc server.c"],
  ["How do I compile parser.c?", "Run gcc parser.c"],
];

/** The frame whose continuation is CONSTANT across distinct fillers. */
const ABSORBED = [
  ["What is the type of alpha?", "It is a variable."],
  ["What is the type of beta?", "It is a variable."],
  ["What is the type of delta?", "It is a variable."],
];

/** The frame whose continuation depends on WHICH filler — no licence. */
const FABRICATION = [
  ["What is the capital of France?", "Paris"],
  ["What is the capital of Japan?", "Tokyo"],
  ["What is the capital of Peru?", "Lima"],
];

/** Two slots, both carried. */
const TWO_SLOT = [
  ["Copy alpha.txt to beta.txt please", "cp alpha.txt beta.txt"],
  ["Copy gamma.txt to delta.txt please", "cp gamma.txt delta.txt"],
  ["Copy sigma.txt to omega.txt please", "cp sigma.txt omega.txt"],
];

// ── THE SHARED REPRESENTATION ──────────────────────────────────────────────
//
// The slot notion is machinery, not one mechanism's private reading.  It lives
// on Precomputed, reachable by ANY mechanism, and it reports an INVENTORY
// rather than electing a frame — a slot is a property of a PAIRING, not of the
// query, and committing to one reading in the shared container would push
// whichever consumer asked first onto every other.

test("the frame inventory REPORTS without judging", async () => {
  // The shared reading must be usable by consumers other than this one, and
  // that is not a matter of where the code sits — it is a matter of what the
  // code hides.  Four real pairings, only ONE of which reference can voice:
  // every one must come back, correctly typed, so another consumer can apply
  // its own reading.
  const m = await mindWith([
    ["What is the capital of France?", "Paris is the capital of France."],
  ]);
  const enc = (t) => new TextEncoder().encode(t);
  const q = enc(
    "What is the capital of the country where the " +
      "Eiffel Tower is?",
  );
  const cand = enc("What is the capital of France?");

  // 1. A SUBSTITUTION reference cannot voice: the varying part dwarfs the
  //    frame, so reference refuses it — but the matcher must still report it.
  const inst = frameSlots(m, q, cand, 1);
  assert.ok(inst !== null, "the pairing was hidden");
  assert.equal(inst.slots.length, 1);
  assert.equal(inst.slots[0].kind, "substitution");
  assert.equal(
    clean(q.subarray(inst.slots[0].qs, inst.slots[0].qe)),
    "the country where the Eiffel Tower is",
  );
  assert.equal(clean(inst.slots[0].filler), "France");
  // The frame is `What is the capital of ` and the closing `?`, whole: no gap
  // bound cuts it short.
  assert.equal(
    inst.matched.reduce((n, [s, e]) => n + e - s, 0),
    24,
    "coverage must be reported, not judged",
  );

  // 2. An INSERTION — a real variation, and not a slot anything can carry.
  const ins = frameSlots(
    m,
    enc("What is the capital of France, really?"),
    cand,
    1,
  );
  assert.equal(ins.slots[0].kind, "insertion");
  assert.equal(clean(new Uint8Array(ins.slots[0].filler)), "");

  // 3. A DELETION, likewise.
  const del = frameSlots(m, enc("What is the capital of Fran?"), cand, 1);
  assert.equal(del.slots[0].kind, "deletion");
  assert.equal(clean(del.slots[0].filler), "ce");

  await m.store.close();
});

test("the inventory is shared, lazy, and elects no frame", async () => {
  const m = await mindWith(CARRIED);
  const q = new TextEncoder().encode("How do I compile main.c?");
  m.beginResponse(undefined, null);
  try {
    m._edgeGuide = contentOf(q);
    const pre = new Precomputed(m, q, recognise(m, q), m._edgeGuide);
    const inventory = await pre.frames();
    assert.ok(inventory.length >= 2, "no instances reported");
    for (const inst of inventory) {
      assert.ok(!("chosen" in inst), "the inventory must not elect");
      assert.ok(Array.isArray(inst.matched));
    }
    assert.equal(
      new Set(inventory.map((i) => i.id)).size,
      inventory.length,
      "instances must stay distinct so a consumer can group them",
    );
    // Computed once and shared, not per-consumer.
    assert.equal(await pre.frames(), inventory);
    // ONE inventory: what the resonance ranks and what the climb reaches are
    // both proposals of instances — every form that reads as an instance,
    // from either source, is in it.
    const { instancesOf } = await import("../dist/src/mind/match.js");
    const climbed = (await pre.attention()).ranked.slice(0, pre.k)
      .map((a) => a.anchor);
    const ranked = (await pre.resonance()).map((h) => h.id);
    const ids = new Set(inventory.map((i) => i.id));
    for (const inst of instancesOf(m, q, [...ranked, ...climbed])) {
      assert.ok(ids.has(inst.id), `instance ${inst.id} missing`);
    }
  } finally {
    m.endResponse(q.length);
  }
  await m.store.close();
});

// ── THE NEED ───────────────────────────────────────────────────────────────

test("CARRIED: the asker's name is voiced through the frame's own answer", async () => {
  const m = await mindWith(CARRIED);
  const r = await m.respond("How do I compile main.c?");
  assert.equal(clean(r.bytes).trim(), "Run gcc main.c");
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

test("CARRIED: the answer voices the ASKER's bytes, never the corpus's", async () => {
  // Voicing the CORPUS's filler here is a confident misreference, worse than
  // silence.
  const m = await mindWith(CARRIED);
  const out = clean((await m.respond("How do I compile main.c?")).bytes);
  assert.match(out, /main\.c/);
  for (const foreign of ["hello", "server", "parser"]) {
    assert.ok(
      !out.includes(foreign),
      `answer named the corpus's filler ${foreign}: ${JSON.stringify(out)}`,
    );
  }
  await m.store.close();
});

test("ABSORBED: a filler-independent answer is the precedents' to say", async () => {
  const m = await mindWith(ABSORBED);
  const r = await m.respond("What is the type of gamma?");
  assert.equal(clean(r.bytes).trim(), "It is a variable.");
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

test("the carriage may be structural, not just a copy", async () => {
  // With the slot contracted to its varying core the filler is the BASENAME,
  // carried to two places in the answer.  Refusing this would refuse evidence
  // the corpus actually holds.
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c -o hello"],
    ["How do I compile server.c?", "Run gcc server.c -o server"],
    ["How do I compile parser.c?", "Run gcc parser.c -o parser"],
  ]);
  const r = await m.respond("How do I compile main.c?");
  assert.equal(clean(r.bytes).trim(), "Run gcc main.c -o main");
  await m.store.close();
});

// ── SEVERAL REFERENTS AT ONCE ──────────────────────────────────────────────
//
// A query may name more than one new thing, and a frame with two slots is not
// two frames.  The licence generalises without weakening because it tests the
// WHOLE substitution at once.

test("TWO referents are bound together", async () => {
  const m = await mindWith(TWO_SLOT);
  const r = await m.respond("Copy input.txt to output.txt please");
  assert.equal(clean(r.bytes).trim(), "cp input.txt output.txt");
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

test("THREE referents, one of them carried to two places", async () => {
  const m = await mindWith([
    [
      "Move alpha.txt from aaaa to bbbb now",
      "mv aaaa/alpha.txt bbbb/alpha.txt",
    ],
    [
      "Move gamma.txt from cccc to dddd now",
      "mv cccc/gamma.txt dddd/gamma.txt",
    ],
    [
      "Move sigma.txt from eeee to ffff now",
      "mv eeee/sigma.txt ffff/sigma.txt",
    ],
  ]);
  const r = await m.respond("Move input.txt from gggg to hhhh now");
  assert.equal(clean(r.bytes).trim(), "mv gggg/input.txt hhhh/input.txt");
  await m.store.close();
});

test("MULTI-SLOT licence: inventing around one slot refuses the whole binding", async () => {
  // The command tracks both fillers, but the warning COUNT tracks neither — it
  // is knowledge about the specific pair, which the store cannot have for a new
  // one.  One slot behaving is not a licence.
  const m = await mindWith([
    ["Compile hello.c with clang please", "clang hello.c gives 3 warnings"],
    ["Compile server.c with rustc please", "rustc server.c gives 7 warnings"],
    ["Compile parser.c with swiftc please", "swiftc parser.c gives 1 warnings"],
  ]);
  const r = await m.respond("Compile main.c with zigcc please");
  assert.notEqual(r.provenance, "reference");
  assert.ok(
    !/\d+ warnings/.test(clean(r.bytes)),
    `invented a warning count: ${JSON.stringify(clean(r.bytes))}`,
  );
  await m.store.close();
});

// ── THE LICENCE: what must NEVER be voiced ─────────────────────────────────

test("FABRICATION: a filler-DEPENDENT answer is refused", async () => {
  const m = await mindWith(FABRICATION);
  const r = await m.respond("What is the capital of Zamunda?");
  const out = clean(r.bytes).trim();
  assert.notEqual(r.provenance, "reference");
  for (const city of ["Paris", "Tokyo", "Lima"]) {
    assert.ok(
      !out.includes(city),
      `invented a capital for a place the corpus never saw: ${
        JSON.stringify(out)
      }`,
    );
  }
  await m.store.close();
});

test("INCONSISTENT CARRIAGE: one instance breaking the pattern refuses all", async () => {
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c -o out"],
    ["How do I compile server.c?", "Run gcc server.c -o server"],
    ["How do I compile parser.c?", "Run gcc parser.c -o parser"],
  ]);
  const r = await m.respond("How do I compile main.c?");
  assert.notEqual(r.provenance, "reference");
  assert.ok(
    !/main\.c -o (main|out|server|parser)/.test(clean(r.bytes)),
    `voiced an unattested carriage: ${JSON.stringify(clean(r.bytes))}`,
  );
  await m.store.close();
});

test("ONE INSTANCE: agreement needs two — a lone exemplar licenses nothing", async () => {
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c"],
    ["What is the capital of France?", "Paris"],
  ]);
  const r = await m.respond("How do I compile main.c?");
  assert.notEqual(r.provenance, "reference");
  await m.store.close();
});

test("the window floor applies PER SLOT, not to the query", async () => {
  // `gcc` / `zig` are three bytes — under one window, where byte overlap
  // is chance.  The first slot is a good referent; the second is not, and one
  // bad slot refuses the binding rather than being dropped.
  const m = await mindWith([
    ["How do I compile hello.c with gcc?", "Run gcc hello.c"],
    ["How do I compile server.c with tcc?", "Run tcc server.c"],
    ["How do I compile parser.c with zcc?", "Run zcc parser.c"],
  ]);
  const r = await m.respond("How do I compile main.c with zig?");
  assert.notEqual(r.provenance, "reference");
  await m.store.close();
});

test("two slots naming the SAME bytes are ambiguous, not a binding", async () => {
  // Which occurrence in the answer stands for which slot?  Nothing says.
  const m = await mindWith(TWO_SLOT);
  const r = await m.respond("Copy input.txt to input.txt please");
  assert.notEqual(r.provenance, "reference");
  await m.store.close();
});

// ── THE FLOW ───────────────────────────────────────────────────────────────

test("post-grounding does not pivot PAST a binding", async () => {
  // A bound answer is a byte string this mechanism CONSTRUCTED; the corpus
  // never said it, so pivoting through it treats the engine's own construction
  // as a trained fact — and here it would also throw the answer away.
  const m = await mindWith([
    ...CARRIED,
    ["Run gcc main.c", "then execute ./a.out"],
  ]);
  const r = await m.respond("How do I compile main.c?");
  assert.equal(clean(r.bytes).trim(), "Run gcc main.c");
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

test("a referent may not be lifted out of the engine's OWN reply", async () => {
  // Quoting a completed answer back as a referent launders the engine's output
  // into evidence — the same rule the weave applies when it aligns only the
  // asker's stream.  Driven at the guard itself: the same query binds or
  // refuses purely on whether the SLOT falls inside an answered span, so the
  // control proves the refusal is the guard's doing and not an accident.
  const m = await mindWith(CARRIED);
  const q = new TextEncoder().encode("How do I compile main.c?");
  const bind = async (answeredSpans) => {
    m.beginResponse(undefined, null);
    try {
      m._edgeGuide = contentOf(q);
      m.answeredSpans = answeredSpans;
      const pre = new Precomputed(m, q, recognise(m, q), m._edgeGuide);
      return await bindReference(m, q, pre);
    } finally {
      m.answeredSpans = [];
      m.endResponse(q.length);
    }
  };
  // The slot is "main" at 17-21 (see the inventory test above).
  assert.equal(await bind([[16, 24]]), null, "bound out of its own reply");
  const control = await bind([[0, 4]]);
  assert.ok(control !== null, "the control did not bind");
  assert.equal(clean(control.bytes).trim(), "Run gcc main.c");
  await m.store.close();
});

// ── THE DISPLACED-FILLER GATE ──────────────────────────────────────────────
//
// Reference needs two instances before it will voice a binding: one instance
// agrees with nothing, so nothing distinguishes "Run gcc hello.c" (a carriage
// that follows the filename) from "hello.c needs -lm" (a fact about that one
// file).  Abstaining there is right.
//
// Nor may a projection voice the ANCHOR's occupant of the very position the
// query fills differently: `How do I compile main.c?` is not answered `Run gcc
// hello.c`.  Fluent, specific, and about the wrong thing.
//
// The gate REFUSES ONLY.  It never puts the asker's referent in the corpus's
// place — that is a stronger claim needing the corpus's own carriage evidence,
// which is what the licence above supplies.  Where the corpus cannot license a
// binding, silence is the honest degradation.

test("a projection may not voice the ANCHOR's occupant of a displaced slot", async () => {
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c"],
    ["How do I compile util.rs?", "Use cargo with util.rs"],
    ["What is the capital of France?", "Paris"],
  ]);
  const out = clean((await m.respond("How do I compile main.c?")).bytes).trim();
  assert.ok(
    !out.includes("hello"),
    `voiced the corpus's filename for the asker's file: ${JSON.stringify(out)}`,
  );
  assert.equal(out, "", "the honest degradation here is silence");
  await m.store.close();
});

test("the gate is not the restated-fragment guard", async () => {
  // The refused projection is not a piece of the QUERY — it passes the
  // restatement guard cleanly — it is a piece of the ANCHOR the query
  // displaced.  Neither guard implies the other.
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c"],
    ["How do I compile util.rs?", "Use cargo with util.rs"],
    ["What is the capital of France?", "Paris"],
  ]);
  const q = "How do I compile main.c?";
  assert.ok(
    !q.includes("Run gcc hello.c"),
    "fixture broken: the projection must NOT be a query fragment",
  );
  assert.equal(clean((await m.respond(q)).bytes).trim(), "");
  await m.store.close();
});

test("a projection that carries the ASKER's own occupant is untouched", async () => {
  // Voicing the anchor's filler AND the query's referent is what a licensed
  // reference does; the gate must not touch it.
  const m = await mindWith(CARRIED);
  const r = await m.respond("How do I compile main.c?");
  assert.equal(clean(r.bytes).trim(), "Run gcc main.c");
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

test("a sub-quantum difference does not trip the gate", async () => {
  // Below one window byte overlap is chance, not a displaced slot.
  const m = await mindWith([
    ["What is the capital of France?", "Paris"],
    ["Who wrote Hamlet?", "Shakespeare"],
  ]);
  const out = clean((await m.respond("What is the capital of Franc?")).bytes);
  assert.match(out, /Paris/, `a near-identical query lost its answer: ${out}`);
  await m.store.close();
});

// ── NO HIJACK ──────────────────────────────────────────────────────────────

test("a trained query is answered by its own edge, not by reference", async () => {
  const m = await mindWith(CARRIED);
  const r = await m.respond("How do I compile server.c?");
  assert.equal(clean(r.bytes).trim(), "Run gcc server.c");
  assert.notEqual(r.provenance, "reference");
  await m.store.close();
});

test("honest silence survives: nothing relates, nothing is bound", async () => {
  const m = await mindWith(CARRIED);
  for (const q of ["xyzzy plugh quux baz?", "qq8f3kz9 vv2m1x7w?"]) {
    const r = await m.respond(q);
    assert.equal(clean(r.bytes).trim(), "", `expected silence for ${q}`);
  }
  await m.store.close();
});

test("the binding is deterministic", async () => {
  const m = await mindWith(CARRIED);
  const a = (await m.respond("How do I compile main.c?")).bytes;
  const b = (await m.respond("How do I compile main.c?")).bytes;
  assert.deepEqual([...a], [...b]);
  await m.store.close();
});

// ── GENERIC: bytes, not text ───────────────────────────────────────────────

test("reference is a BYTE mechanism — no text, no canon, no character class", async () => {
  // The same shape in a modality with no words, no case and no punctuation: a
  // fixed byte frame with a varying region, carried into the reply.  Nothing in
  // the mechanism may consult what a byte MEANS.
  const F = (region) =>
    Uint8Array.from([0x01, 0x02, 0x03, 0x04, ...region, 0xfe, 0xff]);
  const A = (region) => Uint8Array.from([0x10, 0x11, 0x12, 0x13, ...region]);
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  await m.ingest([
    [F([0x41, 0x42, 0x43, 0x44, 0x45]), A([0x41, 0x42, 0x43, 0x44, 0x45])],
    [F([0x51, 0x52, 0x53, 0x54, 0x55]), A([0x51, 0x52, 0x53, 0x54, 0x55])],
    [F([0x61, 0x62, 0x63, 0x64, 0x65]), A([0x61, 0x62, 0x63, 0x64, 0x65])],
  ]);
  const novel = [0x71, 0x72, 0x73, 0x74, 0x75];
  const r = await m.respond(F(novel));
  assert.deepEqual([...r.bytes], [...A(novel)]);
  assert.equal(r.provenance, "reference");
  await m.store.close();
});

// ── OPTIMIZED ──────────────────────────────────────────────────────────────

test("the frame inventory and recall share ONE resonance call", async () => {
  // Precomputed.resonance() is the response's one top-k read.
  const m = new Mind({
    seed: 7,
    store: new SQliteStore({ path: ":memory:" }),
    profile: true,
  });
  await m.ingest(FABRICATION); // refuses, so BOTH mechanisms run to the end
  await m.respond("What is the capital of Zamunda?");
  const phase = m.lastCost.phases["resonance"];
  assert.ok(phase, "the shared resonance phase never ran");
  assert.equal(phase.calls, 1, "the shared resonance ran more than once");
  await m.store.close();
});

// A FACT FILED UNDER ITS FILLER IS NOT A CARRIAGE.  Two one-hop questions whose
// answers happen to agree (two people born in Wellington) pass the carriage
// test byte-exactly for `The place of birth of Zorblax is Wellington.` — but each answer is a fact the corpus files under
// its own filler (`Peter Jackson` leads to it), knowledge ABOUT that filler,
// not a form any occupant takes.  `Run gcc hello.c` is filed under the
// question alone, and still binds.
test("a fact filed under its filler is not a carriage", async () => {
  const fact = (s, r, o) => `The ${r} of ${s} is ${o}.`;
  const m = await mindWith([
    ["Peter Jackson", fact("Peter Jackson", "place of birth", "Wellington")],
    ["Jane Campion", fact("Jane Campion", "place of birth", "Wellington")],
    [
      "Where was Peter Jackson born?",
      fact("Peter Jackson", "place of birth", "Wellington"),
    ],
    [
      "Where was Jane Campion born?",
      fact("Jane Campion", "place of birth", "Wellington"),
    ],
  ]);
  const got = await m.respondText("Where was Zorblax born?");
  assert.doesNotMatch(got, /Zorblax/, `fabricated "${got}"`);
  await m.store.close();
  const carried = await mindWith(CARRIED);
  assert.match(
    await carried.respondText("How do I compile main.c?"),
    /gcc main\.c/,
  );
  await carried.store.close();
});

test("a frame that says less than what varies in it carries nothing", async () => {
  // `The capital of X is the city of Xtown` → `The Xtown parliament sits by the
  // river` carries its filler, and agrees across twelve instances.  But
  // `how do you say thank you in the language of Nepal and in the language of
  // Oman` is not an instance of it: the frame aligns with a sliver of the
  // question and says less than what varies in it.
  const { Mind } = await import("../dist/src/index.js");
  const { SQliteStore } = await import("../dist/src/store-sqlite.js");
  const m = new Mind({ seed: 7, store: new SQliteStore({ path: ":memory:" }) });
  const C = [];
  for (
    const p of ["France", "Sweden", "Japan", "Peru", "Kenya", "Nepal", "Chile"]
  ) {
    C.push([
      `What is the capital of ${p}`,
      `The capital of ${p} is the city of ${p}town`,
    ]);
    C.push([
      `The capital of ${p} is the city of ${p}town`,
      `The ${p}town parliament sits by the river`,
    ]);
  }
  await m.ingest(C);
  const r = await m.respond(
    "how do you say thank you in the language of Nepal and in the language of Oman",
  );
  assert.notEqual(r.provenance, "reference");
  assert.ok(
    !new TextDecoder().decode(r.bytes).includes("parliament"),
    "no frame that says less than what varies in it is carried",
  );
  await m.store.close();
});

// ── THE PRECEDENT READING ──────────────────────────────────────────────────
//
// When no frame carries the asker's bytes, the stored forms that share with the
// question what is not frame are read as PRECEDENTS: each part of the question
// tells the answer most of those that say it lead to, said verbatim.  A form
// whose answer is told of what it varies in shows nothing, a lone precedent says
// nothing, and dissent without a majority is silence.
//
// The fixtures vary the precedents in DIFFERENT places (one the colour, one the
// volume), so no frame holds two instances and only this reading can answer.

const PAINT_Q = "TINTA ACRILICA AZUL 18L SUVINIL";
const COLOUR = ["TINTA ACRILICA BRANCA 18L SUVINIL", "32091010"];
const VOLUME = ["TINTA ACRILICA AZUL 3600ML SUVINIL", "32091010"];
const CAPITAL = ["What is the capital of France?", "Paris"];

const precedentStep = async (m, q) => {
  let step = null;
  const r = await m.respond(q, (s) => {
    if (s.mechanism.at(-1) === "bindPrecedent") step = s;
  });
  return { r, step };
};

test("PRECEDENT: agreeing precedents carry an answer that holds nothing they vary in", async () => {
  const m = await mindWith([COLOUR, VOLUME, CAPITAL]);
  const { r, step } = await precedentStep(m, PAINT_Q);
  assert.equal(clean(r.bytes).trim(), "32091010");
  assert.equal(r.provenance, "reference");
  assert.ok(step !== null, "answered by another reading");
  assert.equal(step.data.votes, 2);
  assert.equal(step.data.dissent, 0);
  assert.equal(step.inputs.filter((i) => i.role === "precedent").length, 2);
  await m.store.close();
});

test("PRECEDENT: a majority of distinct precedents carries the answer, dissent named", async () => {
  const m = await mindWith([
    COLOUR,
    VOLUME,
    ["TINTA ACRILICA AZUL 18L CORAL", "32089010"],
    CAPITAL,
  ]);
  const { r, step } = await precedentStep(m, PAINT_Q);
  assert.equal(clean(r.bytes).trim(), "32091010");
  assert.equal(r.provenance, "reference");
  assert.equal(step?.data?.votes, 2);
  assert.equal(step?.data?.dissent, 1);
  assert.equal(step.inputs.filter((i) => i.role === "dissent").length, 1);
  await m.store.close();
});

test("PRECEDENT: precedents that disagree without a majority say nothing", async () => {
  const m = await mindWith([COLOUR, [VOLUME[0], "32089010"], CAPITAL]);
  const r = await m.respond(PAINT_Q);
  assert.equal(clean(r.bytes).trim(), "", "a tie was broken into an answer");
  await m.store.close();
});

/** Parts drawn at random, as text and as raw bytes. */
const drawn = (seed) => {
  let s = seed;
  const rnd = (n) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >>> 8) % n;
  };
  const code = () => Uint8Array.from({ length: 8 }, () => 48 + rnd(10));
  return {
    rnd,
    code,
    kinds: {
      text: (n) =>
        Uint8Array.from(
          { length: n },
          (_, i) => i === n - 1 ? 32 : 65 + rnd(26),
        ),
      bytes: (n) => Uint8Array.from({ length: n }, () => rnd(256)),
    },
  };
};
const joined = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));

test("PRECEDENT: two instances of one frame do not speak over those that say as much and disagree", async () => {
  // A memory knows a stem by many forms, and what varies stands after it in some
  // and before it in others: another frame, the same evidence.  Two of one frame
  // agree by chance as soon as the stem is common, so whether the stem decides is
  // told by all that say it, over text or over raw bytes.
  const { kinds, code } = drawn(5);
  for (const [kind, part] of Object.entries(kinds)) {
    const stems = Array.from({ length: 24 }, (_, i) => ({
      stem: part(18),
      code: code(),
      decides: i % 2 === 0,
    }));
    const m = await mindWith(stems.flatMap((x) => [
      ...[8, 9].map((n) => [joined(x.stem, part(n)), x.code]),
      ...[7, 8, 9].map((n) => [
        joined(part(n), x.stem),
        x.decides ? x.code : code(),
      ]),
    ]));
    for (const { stem, code, decides } of stems) {
      const said = `${(await m.respond(joined(stem, part(8)))).bytes}`;
      assert.equal(said, decides ? `${code}` : "", `${kind}: ${decides}`);
    }
    await m.store.close();
  }
});

test("PRECEDENT: a part said as much for one answer as for another tells neither, however many say it", async () => {
  // As many examples with one answer as with another, alike in all but what they
  // add of their own: how many there are is no reason to hear one side.
  const { rnd, kinds, code } = drawn(7);
  for (const [kind, part] of Object.entries(kinds)) {
    const topics = Array.from({ length: 12 }, () => ({
      both: part(14 + rnd(8)),
      rest: part(6 + rnd(12)),
      own: part(9),
      codes: [code(), code()],
    }));
    // What a form adds shares nothing with what the question goes on to say.
    const added = (n, rest) => {
      const p = part(n);
      return p[0] === rest[0] ? added(n, rest) : p;
    };
    for (const each of [2, 3, 5]) {
      const m = await mindWith(topics.flatMap(({ both, rest, own, codes }) => [
        ...Array.from({ length: each }, (_, i) => i).flatMap((i) =>
          codes.map((of) => [joined(both, added(7 + i, rest)), of])
        ),
        ...[14, 15].map((n) => [joined(part(n), own), codes[0]]),
      ]));
      for (const { both, rest, own } of topics) {
        const { step } = await precedentStep(m, joined(both, rest, own));
        assert.equal(step, null, `${kind}: ${each} for each answer`);
      }
      await m.store.close();
    }
  }
});

test("the inventory holds what says most of the question, however many share a rarer piece of it", async () => {
  // The more a memory holds, the more of its forms share some rare piece of any
  // question, and only so many can be read.  The forms that write most of this
  // one, each part of it a common one, are proposed too: they are what to read.
  const met = {}, worlds = [3, 13].map(drawn);
  for (
    const [kind, part, code] of worlds.flatMap(({ kinds, code }) =>
      Object.entries(kinds).map(([kind, part]) => [kind, part, code])
    )
  ) {
    const topics = Array.from({ length: 4 }, () => {
      const most = [part(14), part(14), part(14)];
      return {
        most,
        rare: Array.from({ length: 6 }, () => part(6)),
        forms: [0, 1, 2].map((k) =>
          joined(...most.flatMap((p, i) => [part(39 + i + k), p]))
        ),
      };
    });
    const around = (p, n) =>
      Array.from({ length: 20 }, () => [joined(part(n), p, part(n)), code()]);
    const m = await mindWith(topics.flatMap(({ most, rare, forms }) => {
      const of = code();
      return [
        ...[...most, ...most].flatMap((p) => around(p, 8)),
        ...rare.flatMap((p) => around(p, 3)),
        ...forms.map((form) => [form, of]),
      ];
    }));
    for (const { most, rare, forms } of topics) {
      const q = joined(...rare.slice(0, 3), ...most, ...rare.slice(3));
      m.beginResponse(undefined, null);
      try {
        m._edgeGuide = contentOf(q);
        const pre = new Precomputed(m, q, recognise(m, q), m._edgeGuide);
        const by = new Set([
          ...(await pre.resonance()).map((h) => h.id),
          ...(await pre.attention()).ranked.map((a) => a.anchor),
        ]);
        const held = new Set((await pre.frames()).map((inst) => inst.id));
        for (const form of forms) {
          const id = resolve(m, form);
          if (!by.has(id)) continue;
          met[kind] = (met[kind] ?? 0) + 1;
          assert.ok(held.has(id), `${kind}: one of its own left out`);
        }
      } finally {
        m.endResponse(q.length);
      }
    }
    await m.store.close();
  }
  for (const [kind, proposed] of Object.entries(met)) {
    assert.ok(proposed > 4, `${kind}: ${proposed} proposed`);
  }
});

test("PRECEDENT: a form that says more of the question speaks louder than those that say a part of it", async () => {
  // A part many forms of another thing share is said by more of them than the
  // thing asked is.  How many say a part is not how well any of them knows the
  // question.
  const { kinds, code } = drawn(9);
  for (const [kind, part] of Object.entries(kinds)) {
    const topics = Array.from({ length: 8 }, () => ({
      a: part(9),
      b: part(9),
      c: part(9),
      code: code(),
      other: code(),
    }));
    const m = await mindWith(topics.flatMap(({ a, b, c, code: of, other }) => [
      [joined(a, b, c, part(7)), of],
      [joined(a, b, c, part(8)), of],
      ...Array.from({ length: 2 }, () => [joined(part(8), a, part(8)), other]),
      ...Array.from({ length: 2 }, () => [joined(part(8), b, part(8)), other]),
      ...Array.from({ length: 2 }, () => [joined(part(8), c, part(8)), other]),
    ]));
    let right = 0;
    for (const { a, b, c, code: of } of topics) {
      const said = `${(await m.respond(joined(a, b, c, part(6)))).bytes}`;
      if (said === `${of}`) right++;
      else assert.equal(said, "", `${kind}: a stranger's answer`);
    }
    assert.ok(right >= topics.length - 1, `${kind}: ${right} right`);
    await m.store.close();
  }
});

test("PRECEDENT: forms that say all of a question answer it, though a piece of it has other answers", async () => {
  // A name told of several things, and a piece of the forms that say more: asked
  // with a word too common to name anything, nothing names which is meant.  But
  // the forms that say both say all that is asked.
  for (const kind of ["text", "bytes"]) {
    const { kinds: { [kind]: part }, code } = drawn(5);
    const common = part(8);
    const topics = Array.from(
      { length: 24 },
      () => ({ name: part(9), code: code() }),
    );
    const m = await mindWith([
      ...Array.from({ length: 120 }, () => [joined(common, part(12)), code()]),
      ...topics.flatMap(({ name, code: of }) => [
        ...[0, 1, 2].flatMap(() => [
          [joined(common, part(8), name), of],
          [joined(common, name, part(8)), of],
        ]),
        [name, of],
        [name, code()],
        [name, code()],
      ]),
    ]);
    for (const { name, code: of } of topics) {
      const { bytes } = await m.respond(joined(common, name));
      assert.equal(`${bytes}`, `${of}`, kind);
    }
    await m.store.close();
  }
});

test("PRECEDENT: a part of the question the answer's own forms say is no other question; one they never say is", async () => {
  // A part the answer does not stand on, which leads elsewhere by itself.  Told
  // in one form beside what the answer stands on, it is of the one thing asked;
  // never told with it, it is asked too.
  for (const kind of ["text", "bytes"]) {
    const { kinds: { [kind]: part }, code } = drawn(11);
    const topics = Array.from({ length: 12 }, () => ({
      head: part(12),
      tail: part(18),
      beside: part(12),
      other: part(12),
      code: code(),
      apart: code(),
    }));
    const m = await mindWith(
      topics.flatMap(({ head, tail, beside, other, code: of, apart }) => [
        [joined(head, part(9), tail), of],
        [joined(head, part(8), tail), of],
        [joined(head, beside, part(9)), of],
        ...[beside, other].flatMap((p) =>
          [6, 7, 8, 9].map((n) => [joined(p, part(n)), code()])
        ),
        [beside, code()],
        [other, apart],
      ]),
    );
    for (const { head, tail, beside, other, code: of, apart } of topics) {
      const one = await m.respond(joined(head, beside, tail));
      assert.equal(`${one.bytes}`, `${of}`, `${kind}: one thing`);
      const { bytes: two } = await m.respond(joined(head, other, tail));
      for (const said of [of, apart]) {
        assert.ok(`${two}`.includes(`${said}`), `${kind}: two things`);
      }
    }
    await m.store.close();
  }
});

test("PRECEDENT: that what varies does not decide the answer is shown by a second one", async () => {
  // One precedent shows nothing of whether what varies decides the answer
  // (test/193.1).  A second that varies elsewhere and says the same shows it.
  const m = await mindWith([COLOUR, CAPITAL, VOLUME]);
  const { r, step } = await precedentStep(m, PAINT_Q);
  assert.equal(clean(r.bytes).trim(), "32091010");
  assert.equal(step?.data?.votes, 2);
  await m.store.close();
});

test("PRECEDENT: one fact about France says nothing derived about Peru", async () => {
  const m = await mindWith([CAPITAL, [
    "Do you like thrillers?",
    "Yes, I love them.",
  ]]);
  const r = await m.respond("What is the capital of Peru?");
  assert.notEqual(r.provenance, "reference");
  await m.store.close();
});

test("PRECEDENT: an answer holding the precedent's own filler is never voiced", async () => {
  // The carriage-or-fact ambiguity stays with the frame licence: precedents
  // saying `Run gcc <their file>` do not let this reading voice their file for
  // the asker's.
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c"],
    ["How do I compile server.c now?", "Run gcc server.c"],
  ]);
  const out = clean((await m.respond("How do I compile main.c?")).bytes);
  for (const foreign of ["hello", "server"]) {
    assert.ok(
      !out.includes(foreign),
      `voiced ${foreign}: ${JSON.stringify(out)}`,
    );
  }
  await m.store.close();
});

test("PRECEDENT: a precedent told of its own filler takes no vote from the others", async () => {
  // `COBERT` alone leads where the third precedent does, so that one may be a
  // fact of its filler: it shows nothing.  The other two still show it.
  const m = await mindWith([
    COLOUR,
    VOLUME,
    ["TINTA ACRILICA AZUL 18L COBERT", "32091010"],
    ["COBERT", "32091010"],
    CAPITAL,
  ]);
  const { r, step } = await precedentStep(m, PAINT_Q);
  assert.equal(clean(r.bytes).trim(), "32091010");
  assert.equal(step?.data?.votes, 2);
  assert.equal(step?.data?.precedents, 2);
  await m.store.close();
});

test("PRECEDENT: the more examples of a class a memory holds, the more of its questions it answers", async () => {
  // Instances of a class recombine the same parts, so in a memory that knows it
  // well no example says anything alone, some disagree, and some of the parts
  // are stored by themselves.  None of that is evidence against the class, over
  // text or over raw bytes.  A silence here is a miss, and is counted as one.
  const ascii = (t) => new TextEncoder().encode(t);
  const SYLLABLES = "KA RO MI TU VE LO SA NE PI DU GA FO RI ZE BU TA".split(
    " ",
  );
  const kinds = {
    text: (rnd) =>
      ascii(
        Array.from({ length: 3 }, () => SYLLABLES[Math.floor(rnd() * 16)])
          .join("") + " ",
      ),
    bytes: (rnd) =>
      Uint8Array.from({ length: 7 }, () => Math.floor(rnd() * 256)),
  };
  const asked = 24;
  for (const [kind, part] of Object.entries(kinds)) {
    const right = [];
    for (const examples of [4, 40]) {
      let s = 19;
      const rnd = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
      const attrs = Array.from({ length: 60 }, () => part(rnd));
      const classes = Array.from({ length: 16 }, (_, i) => ({
        code: ascii(String(10000000 + i * 7919)),
        parts: Array.from({ length: 4 }, () => part(rnd)),
      }));
      const instance = (c) =>
        Uint8Array.from(
          [pick(c.parts), pick(c.parts), pick(attrs), pick(attrs)]
            .map((bytes) => [rnd(), bytes])
            .sort(([a], [b]) => a - b)
            .flatMap(([, bytes]) => [...bytes]),
        );
      const questions = Array.from({ length: asked }, () => {
        const c = pick(classes);
        return [instance(c), c.code];
      });
      const deposits = classes.flatMap((c) => [
        [c.parts[0], c.code],
        ...Array.from({ length: examples }, (_, i) => [
          instance(c),
          // One example in twenty is filed under another class.
          i % 20 === 19 ? pick(classes).code : c.code,
        ]),
      ]);
      const m = await mindWith(deposits);
      let count = 0, wrong = 0;
      for (const [q, code] of questions) {
        const said = `${(await m.respond(q)).bytes}`;
        if (said === `${code}`) count++;
        else if (said !== "") wrong++;
      }
      right.push(count);
      await m.store.close();
      assert.ok(wrong <= 1, `${kind}, ${examples} examples: ${wrong} wrong`);
    }
    const [few, many] = right;
    assert.ok(
      many > few && dominates(many - few, asked - few),
      `${kind}: ${few} right of ${asked} with few examples, ${many} with many`,
    );
  }
});

test("PRECEDENT: a subject's answer is asked when the precedents share more than the subject", async () => {
  // A dense corpus of recombined descriptions: each class has its own words,
  // every description draws two of them and two attributes shared by all
  // classes, in any order.  A class word is the subject of many forms, so it
  // leads to its class — and the precedents' answer is that class.  It is
  // another question's answer about the subject only when the precedents share
  // nothing with the question beyond the subject (`When did Brian Gibson die?`
  // for `… born?`); here they share further class words and attributes.
  let s = 7;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const syl = [
    "ka",
    "ro",
    "mi",
    "tu",
    "ve",
    "lo",
    "sa",
    "ne",
    "pi",
    "du",
    "ga",
    "fo",
    "ri",
    "ze",
    "bu",
    "ta",
  ];
  const word = (n) =>
    Array.from({ length: n }, () => pick(syl)).join("").toUpperCase();
  const attrs = Array.from({ length: 40 }, () => word(2));
  const classes = Array.from({ length: 16 }, (_, i) => ({
    code: String(10000000 + i * 7919),
    words: Array.from({ length: 5 }, () => word(3)),
  }));
  const shuffle = (xs) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  };
  const desc = (c) =>
    shuffle([
      pick(c.words),
      pick(c.words),
      pick(attrs),
      pick(attrs),
      String(Math.floor(rnd() * 90) + 10) + pick(["MM", "CM", "ML", "KG"]),
    ]).join(" ");
  const corpus = [];
  for (const c of classes) {
    for (let i = 0; i < 30; i++) corpus.push([desc(c), c.code]);
  }
  shuffle(corpus);
  const questions = [];
  for (let i = 0; i < 40; i++) {
    const c = pick(classes);
    questions.push([desc(c), c.code]);
  }
  const m = await mindWith(corpus);
  let refused = 0, bound = 0, wrong = 0;
  for (const [q, code] of questions) {
    const steps = [];
    // The question's own grounding: a stretch its answer leaves unexplained is
    // asked again (fuseAttention), and may well add nothing.
    const r = await m.respond(q, ({ mechanism }) => {
      if (!mechanism.includes("fuseAttention")) steps.push(mechanism.at(-1));
    });
    if (steps.includes("unaskedAnswer")) refused++;
    if (steps.includes("bindPrecedent")) {
      bound++;
      if (![code, ""].includes(clean(r?.bytes))) wrong++;
    }
  }
  assert.equal(refused, 0);
  assert.ok(bound > 0 && wrong === 0, `bound ${bound}, wrong ${wrong}`);
  await m.store.close();
});

test("PRECEDENT: a question wider than every stored form is read by the forms it holds", async () => {
  // Each question is a new description of a known class followed by codes the
  // corpus never saw (`2415: FILTRO DE AR` against `FILTRO DE AR (R)`): no
  // stored form covers most of it, so read from the question's side alone
  // every one is silence.  The evidence law reads the other side — the question
  // witnesses most of several deposited descriptions, and they agree.
  let s = 11;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const syl = [
    "ka",
    "ro",
    "mi",
    "tu",
    "ve",
    "lo",
    "sa",
    "ne",
    "pi",
    "du",
    "ga",
    "fo",
    "ri",
    "ze",
    "bu",
    "ta",
  ];
  const word = (n) =>
    Array.from({ length: n }, () => pick(syl)).join("").toUpperCase();
  const attrs = Array.from({ length: 40 }, () => word(2));
  const classes = Array.from({ length: 16 }, (_, i) => ({
    code: String(10000000 + i * 7919),
    words: Array.from({ length: 4 }, () => word(3)),
  }));
  const shuffle = (xs) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  };
  const desc = (c) =>
    shuffle([pick(c.words), pick(c.words), pick(attrs)]).join(" ");
  const al = [..."ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"];
  const code = () => Array.from({ length: 7 }, () => pick(al)).join("");
  const corpus = [];
  for (const c of classes) {
    for (let i = 0; i < 20; i++) corpus.push([desc(c), c.code]);
  }
  shuffle(corpus);
  const m = await mindWith(corpus);
  let bound = 0, wrong = 0;
  for (let i = 0; i < 40; i++) {
    const c = pick(classes);
    const steps = [];
    const r = await m.respond(
      `${desc(c)} ${code()} ${code()}`,
      (st) => steps.push(st.mechanism.at(-1)),
    );
    if (steps.includes("bindPrecedent")) {
      bound++;
      if (clean(r?.bytes) !== c.code) wrong++;
    }
  }
  assert.ok(bound >= 20 && wrong <= 1, `bound ${bound}, wrong ${wrong}`);
  await m.store.close();
});

test("PRECEDENT: a word tells its answer however many forms write it", async () => {
  // Each word below stands in more than √N forms and so does what joins it to the
  // rest: a reading that hears only what is rare hears nothing of the question,
  // and the more a memory of one kind of thing holds, the less it answers.
  let s = 7919;
  const next = (n) => {
    s = Math.imul(s, 1103515245) + 12345 >>> 0;
    return (s >>> 8) % n;
  };
  const word = (n) =>
    Array.from({ length: n }, () => "ABCDEFGHIJKLMNOPRSTUVZ"[next(22)])
      .join("");
  for (let world = 0; world < 2; world++) {
    const kinds = Array.from({ length: 8 }, () => ({
      words: [word(7), word(7)],
      code: String(10000000 + next(89999999)),
    }));
    const m = await mindWith(Array.from({ length: 1600 }, (_, i) => {
      const { words, code } = kinds[i % 8];
      const sides = [words[(i >> 3) % 2], word(4 + next(5))];
      return [(next(2) ? sides : sides.reverse()).join(" DE "), code];
    }));
    for (const { words, code } of kinds) {
      for (const q of [words, [...words].reverse()]) {
        const asked = q.join(" DE ");
        assert.equal(clean((await m.respond(asked)).bytes), code, asked);
      }
      const stranger = `${word(7)} DE ${word(7)}`;
      assert.equal(clean((await m.respond(stranger)).bytes), "", stranger);
    }
    await m.store.close();
  }
});
