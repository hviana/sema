// 76-reference-binding.test.mjs — REFERENCE: voicing a slot with the
// context's own bytes.
//
// THE GAP THIS CLOSES.  Sema is otherwise a fully GROUND system: every item of
// the deduction system, every matcher and every gate compares ground bytes.
// Nothing represents a POSITION whose occupant comes from the context rather
// than the corpus, so no mechanism can tell
//
//     "the corpus does not explain these bytes"        (PASS — refuse)
//
// apart from
//
//     "these bytes occupy a place the corpus keeps open"   (bind).
//
// Both arrive as unaligned residue.  Asked `How do I compile main.c?` against a
// corpus that knows hello.c / server.c / parser.c, the engine returned SILENCE
// — while the corpus attests, three times over, exactly what to do with a name
// in that slot.
//
// WHY IT IS NOT A SUBSTITUTION.  bridge.ts refuses this shape and is right to:
// `attestedQ` demands the query-side span be corpus-attested, because a
// substitution asserts EQUIVALENCE, and nothing can corroborate an equivalence
// claim about bytes the corpus has never seen.  A reference asserts no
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
//   ABSORBED   the continuation is constant         -> the same test, vacuously
//   REFUSED    the continuation carries filler-DEPENDENT content
//
// THE MEASURED FABRICATION THIS FORBIDS.  On the trained 15.7M-node store,
// `What is the capital of Zamunda?` resonates to a PURE cohort — every one of
// the top 14 hits an instance of `What is the capital of X?` — with an
// unambiguous slot.  Every structural gate passes; only the licence refuses,
// on `replace("Tokyo", "Japan" -> "France") != "Paris"`.  That refusal is the
// only thing between this mechanism and invented capitals, so the FABRICATION
// tests here are not decoration.
//
// THE SLOT IS AN ALIGNMENT GAP, NOT "THE NOVEL PART".  Two readings of novelty
// were measured and both fail as a delimiter:
//   * "positions covered by no stored W-window" only BRACKETS the slot — it is
//     dilated by up to W-1 at each edge (measured: `main.c?` for `main.c`), so
//     splicing it carries the query's punctuation into the answer;
//   * at corpus scale it does not fire at all — at 325,615 contexts every
//     window of `Zamunda` and `flurbish` is already attested somewhere.
// The gap between the query and an instance of its frame IS the varying slot,
// contracted to its core: the mirror of the bridge, which EXPANDS a gap until
// the query side attests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";
import { Precomputed } from "../dist/src/mind/pipeline-mechanism.js";
import { recognise } from "../dist/src/mind/recognition.js";
import { bindReference } from "../dist/src/mind/mechanisms/reference.js";
import { frameSlots } from "../dist/src/mind/match.js";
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
  //
  // Measured before the gates were moved out of frameSlots: three of these
  // four were reported as NOTHING, including a definite description standing
  // where a proper noun stands — the shape the frame filler exists for.  A
  // shared layer with one usable consumer is private code at a public address.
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
  //    frame (covered 23 of 61), so `voiceable` refuses it — but the matcher
  //    must still report it.
  const inst = frameSlots(m, q, cand, 1);
  assert.ok(inst !== null, "the pairing was hidden");
  assert.equal(inst.slots.length, 1);
  assert.equal(inst.slots[0].kind, "substitution");
  assert.equal(
    clean(q.subarray(inst.slots[0].qs, inst.slots[0].qe)),
    "the country where the Eiffel Tower is",
  );
  assert.equal(clean(inst.slots[0].filler), "France");
  // 24, not 23: the alignment's gap bound is the PAIR's extent now (budgeted),
  // so the frame's constant run is no longer cut one byte short by
  // chainReach(W).  The contract this test pins — REPORT without judging — is
  // untouched: the substitution is still reported (and still refused by
  // `voiceable` below).
  assert.equal(inst.covered, 24, "coverage must be reported, not judged");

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
      assert.equal(typeof inst.covered, "number");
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
  // The regression that matters most.  The engine's nearest behaviour on this
  // shape is to voice the CORPUS's filler — a confident misreference, worse
  // than silence.  Measured live on the trained store: `How do you say
  // 'flurbish' in French?` answers "the way to say hello is \"Bonjour\"".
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

test("ABSORBED: a filler-independent answer is licensed by the same test", async () => {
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
  // `gcc` / `zig` are three bytes — under one river window, where byte overlap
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
  // as a trained fact — and here it also throws the answer away.
  //
  // Measured before `complete`: this answered "then execute ./a.out" — the
  // referent gone AND the question unanswered.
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
// What is NOT right is what used to happen next.  Recall's
// scaffolding-dominated tier grounds the anchor the climb elected and voices
// that anchor's continuation — which speaks the ANCHOR's occupant of the very
// position the query fills differently.  Measured on a one-example corpus,
// `How do I compile main.c?` answered `Run gcc hello.c`; on the trained
// 15.7M-node store, `How do you say 'flurbish' in French?` answers "the way to
// say hello is \"Bonjour\"".  Fluent, specific, and about the wrong thing.
//
// The gate REFUSES ONLY.  It never puts the asker's referent in the corpus's
// place — that is a stronger claim needing the corpus's own carriage evidence,
// which is what the licence above supplies.  Where the corpus cannot license a
// binding, silence is the honest degradation.

test("a projection may not voice the ANCHOR's occupant of a displaced slot", async () => {
  const m = await mindWith([
    ["How do I compile hello.c?", "Run gcc hello.c"],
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
  // Below one river window byte overlap is chance, not a displaced slot.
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
  // Precomputed.resonance() is the response's one top-k read.  Before it
  // existed, a query reaching both paid two identical ANN queries.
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
// test byte-exactly, and the binding used to construct `The place of birth of
// Zorblax is Wellington.` — but each answer is a fact the corpus files under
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

test("a frame the question does not dominate carries nothing", async () => {
  // `The capital of X is the city of Xtown` → `The Xtown parliament sits by the
  // river` carries its filler, and agrees across twelve instances.  But
  // `how do you say thank you in the language of Nepal and in the language of
  // Oman` is not an instance of it: the frame aligns with a sliver of the
  // question, and carrying the slot `Nepal and in the language of Oman` voiced
  // "The Nepal and in the language of Oman parliament sits by the river" once
  // the gate that the frame must dominate the question was dropped.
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
    "no frame the question does not dominate is carried",
  );
  await m.store.close();
});

// ── THE PRECEDENT READING ──────────────────────────────────────────────────
//
// When no frame has AGREEMENT instances, the stored forms that cover most of
// the question's discriminating bytes are read as PRECEDENTS: each is one vote
// for its own continuation, said verbatim and only when it holds nothing the
// precedent varies in.  A majority of distinct precedents is a derivation; a
// lone precedent is offered as what it is — the nearest stored form, under
// recall's provenance — and dissent without a majority is silence.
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

test("PRECEDENT: a lone precedent answers no question but its own", async () => {
  // `TINTA … AZUL …` against the one deposit `TINTA … BRANCA …` is `the capital
  // of Peru` against the one deposit `the capital of France`: one precedent
  // shows nothing of whether what varies decides the answer, and saying it for
  // being near voiced `Paris` for Peru.  A second deposit that varies elsewhere
  // and says the same is what shows it.
  const m = await mindWith([COLOUR, CAPITAL]);
  for (const q of [PAINT_Q, "What is the capital of Peru?"]) {
    assert.equal(clean((await m.respond(q)).bytes).trim(), "", q);
  }
  await m.ingest([VOLUME]);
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

test("PRECEDENT: a subject's answer is asked when the precedents share more than the subject", async () => {
  // A dense corpus of recombined descriptions: each class has its own words,
  // every description draws two of them and two attributes shared by all
  // classes, in any order.  A class word is the subject of many forms, so it
  // leads to its class — and the precedents' answer is that class.  Refusing
  // it as another question's answer about the subject (`answersUnasked`) is
  // right only when the precedents share nothing with the question beyond the
  // subject (`When did Brian Gibson die?` for `… born?`); here they share
  // further class words and attributes, and every such refusal was a right
  // answer turned into silence.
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
    if (steps.includes("unaskedPrecedent")) refused++;
    if (steps.includes("bindPrecedent")) {
      bound++;
      if (clean(r?.bytes) !== code) wrong++;
    }
  }
  assert.equal(refused, 0);
  assert.ok(bound > 0 && wrong <= 1, `bound ${bound}, wrong ${wrong}`);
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
