// 13-conversation.test.mjs — multi-turn conversation context.
//
// The question under test: when a conversation has many turns, does a later
// turn still have the context established earlier? Plain adjacency (each
// episode = previous turn → next turn) keeps only ONE turn of context, so it
// cannot tell apart two conversations that share a turn but differ earlier.
//
// ─────────────────────────────────────────────────────────────────────────
// Two functions drive every test:
//
//   teachConversation(mind, turns)  — accumulate prior turns into the context
//   predictNext(mind, priorTurns)   — join prior turns and recall the next
//
// The assertions describe BEHAVIOUR only — they never mention how context is
// represented — so they stay valid for any implementation.
//
// Sema trains on the raw concatenation of prior turns and queries the same
// accumulated bytes at inference.  The Conversation API tracks turn-boundary
// offsets explicitly so no separator character is needed — the geometry never
// inspects content to find turn boundaries.
//
// "NO SEPARATOR IS NEEDED" ≠ "A SEPARATOR IS A PROBLEM".  This file joins its
// turns with nothing; example/train_base joins its oasst2 turns with "\n".
// Both are correct, and neither is a convention the other has to match: a
// separator is CORPUS CONTENT, folded like any other byte, while a turn
// boundary is an OFFSET the API carries beside the bytes.  A harness replaying
// a "\n"-joined corpus simply passes `"\n" + turnText` to addTurn and gets the
// trained byte stream back exactly.  See Mind.addTurn's "ON SEPARATORS" note
// for the full statement — it exists because a review read the mismatch
// between this file's join and the trainer's as an architectural
// incompatibility, and it is not one.  If you are comparing this harness to a
// corpus and getting poor recall, check that you are feeding the bytes that
// were actually trained before concluding anything about the engine.
// ─────────────────────────────────────────────────────────────────────────

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const newMind = () => new Mind({ seed: 7 });

// ═══════════════════════════════════════════════════════════════════════
// teachConversation — store one conversation (an ordered list of turns).
//
// Accumulate prior turns by raw concatenation — no separator character.
// Each episode carries the full conversation history: (t₀ → t₁),
// (t₀+t₁ → t₂), (t₀+t₁+t₂ → t₃) … where + is byte concatenation.
// ═══════════════════════════════════════════════════════════════════════
async function teachConversation(mind, turns) {
  let context = "";
  for (let i = 0; i + 1 < turns.length; i++) {
    context += turns[i];
    await mind.ingest(context, turns[i + 1]);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// predictNext — given the turns spoken so far, predict the next turn.
//
// Uses the Conversation API: beginConversation → addTurn for each prior
// turn (BOTH speakers' lines are history being replayed, not questions to
// answer — respondTurn would answer each one AND append its own reply to
// the context) → respondTurnText for the final turn → endConversation.
// Turns are raw strings, concatenated by the Mind — no separator.
// ═══════════════════════════════════════════════════════════════════════
async function predictNext(mind, priorTurns) {
  if (priorTurns.length === 0) return "";
  const conv = mind.beginConversation();
  for (let i = 0; i < priorTurns.length - 1; i++) {
    mind.addTurn(conv, priorTurns[i]);
  }
  const { response } = await mind.respondTurnText(
    conv,
    priorTurns[priorTurns.length - 1],
  );
  mind.endConversation(conv);
  return response;
}

// A small convenience: teach a conversation, then ask for the continuation
// after the first `k` turns.
async function continueAfter(turns, k) {
  const mind = newMind();
  await teachConversation(mind, turns);
  const out = await predictNext(mind, turns.slice(0, k));
  await mind.store.close();
  return out;
}

// ═══════════════════════════════════════════════════════════════════════
// Section A — basic completion (passes with one turn of context)
// ═══════════════════════════════════════════════════════════════════════

const CHAT = [
  "good morning",
  "hello there",
  "are you ready to start?",
  "yes, let us begin",
];

test("A1: first turn completes", async () => {
  assert.equal(await continueAfter(CHAT, 1), "hello there");
});

test("A2: middle turn completes", async () => {
  assert.equal(await continueAfter(CHAT, 2), "are you ready to start?");
});

test("A3: last step completes", async () => {
  assert.equal(await continueAfter(CHAT, 3), "yes, let us begin");
});

// ═══════════════════════════════════════════════════════════════════════
// Section B — context disambiguates a shared pivot turn  (TARGET)
//
// Both conversations contain the identical turn "what is its name?". Adjacency
// binds that turn to two different answers, so without earlier context the
// continuation is ambiguous. The earlier turn ("a cat" vs "a dog") must decide.
// ═══════════════════════════════════════════════════════════════════════

const CAT = ["I adopted a cat", "what is its name?", "her name is Whiskers"];
const DOG = ["I adopted a dog", "what is its name?", "his name is Rex"];

async function teachBoth() {
  const mind = newMind();
  await teachConversation(mind, CAT);
  await teachConversation(mind, DOG);
  return mind;
}

test("B1: earlier context selects the cat's answer", async () => {
  const mind = await teachBoth();
  assert.equal(
    await predictNext(mind, ["I adopted a cat", "what is its name?"]),
    "her name is Whiskers",
  );
  await mind.store.close();
});

test("B2: earlier context selects the dog's answer", async () => {
  const mind = await teachBoth();
  assert.equal(
    await predictNext(mind, ["I adopted a dog", "what is its name?"]),
    "his name is Rex",
  );
  await mind.store.close();
});

test("B3: the same pivot yields DIFFERENT answers per conversation", async () => {
  const mind = await teachBoth();
  const a = await predictNext(mind, ["I adopted a cat", "what is its name?"]);
  const b = await predictNext(mind, ["I adopted a dog", "what is its name?"]);
  assert.notEqual(a, b);
  await mind.store.close();
});

// ═══════════════════════════════════════════════════════════════════════
// Section C — context that lives SEVERAL turns back  (TARGET)
//
// The distinguishing turn ("Japan" vs "Italy") is two turns before the shared
// pivot, so it is invisible to adjacency AND to any fixed small window. Only an
// accumulated context carries it forward.
// ═══════════════════════════════════════════════════════════════════════

const TRIP_JP = [
  "we are planning a vacation",
  "I want to visit Japan",
  "what should we see first?",
  "start with Tokyo",
];
const TRIP_IT = [
  "we are planning a vacation",
  "I want to visit Italy",
  "what should we see first?",
  "start with Rome",
];

async function teachTrips() {
  const mind = newMind();
  await teachConversation(mind, TRIP_JP);
  await teachConversation(mind, TRIP_IT);
  return mind;
}

test("C1: Japan context (2 turns back) selects Tokyo", async () => {
  const mind = await teachTrips();
  assert.equal(
    await predictNext(mind, TRIP_JP.slice(0, 3)),
    "start with Tokyo",
  );
  await mind.store.close();
});

test("C2: Italy context (2 turns back) selects Rome", async () => {
  const mind = await teachTrips();
  assert.equal(
    await predictNext(mind, TRIP_IT.slice(0, 3)),
    "start with Rome",
  );
  await mind.store.close();
});

// ═══════════════════════════════════════════════════════════════════════
// Section D — length & determinism  (TARGET for the long-range case)
//
// A longer conversation that still hinges on an early distinguishing turn:
// there must be no per-conversation turn cap, and repeating the experiment
// must give the same answer.
// ═══════════════════════════════════════════════════════════════════════

const longTrip = (place, first) => [
  "hello",
  `I am organising a long trip to ${place}`,
  "that sounds exciting",
  "we have two weeks",
  "and a generous budget",
  "we love food and history",
  "what should we see first?",
  `start with ${first}`,
];

test("D1: an early turn decides the answer many turns later", async () => {
  const mind = newMind();
  await teachConversation(mind, longTrip("Japan", "Tokyo"));
  await teachConversation(mind, longTrip("Italy", "Rome"));
  const jp = await predictNext(mind, longTrip("Japan", "Tokyo").slice(0, 7));
  const it = await predictNext(mind, longTrip("Italy", "Rome").slice(0, 7));
  assert.equal(jp, "start with Tokyo");
  assert.equal(it, "start with Rome");
  await mind.store.close();
});

test("D2: prediction is deterministic across runs", async () => {
  const run = async () => {
    const mind = newMind();
    await teachConversation(mind, CAT);
    const out = await predictNext(mind, [
      "I adopted a cat",
      "what is its name?",
    ]);
    await mind.store.close();
    return out;
  };
  assert.equal(await run(), await run());
});

// ═══════════════════════════════════════════════════════════════════════
// Section E — Conversation API lifecycle & cache management
//
// Tests for the beginConversation / respondTurn / endConversation API
// itself, independent of the conversation-training pattern above.
// ═══════════════════════════════════════════════════════════════════════

test("E1: begin → respondTurn → end completes a single-turn conversation", async () => {
  const mind = newMind();
  await mind.ingest("hello", "world");

  const conv = mind.beginConversation();
  const { response, state } = await mind.respondTurnText(conv, "hello");
  assert.equal(response, "world");
  // The reply is part of the exchange: one boundary, between the turn and
  // the appended reply.
  assert.equal(state.boundaries.length, 1);
  mind.endConversation(conv);
  await mind.store.close();
});

test("E2: multi-turn conversation accumulates context and boundaries", async () => {
  const mind = newMind();
  await teachConversation(mind, CAT);

  const conv = mind.beginConversation();
  // First turn establishes the subject — scripted history, so it is FED
  // (addTurn), not asked.
  mind.addTurn(conv, "I adopted a cat");

  // Second turn is the pivot query.
  const t2 = await mind.respondTurnText(conv, "what is its name?");
  // Two boundaries: after the first turn, and after the pivot (the reply
  // is part of the exchange).
  assert.equal(t2.state.boundaries.length, 2);
  assert.equal(t2.response, "her name is Whiskers");

  mind.endConversation(conv);
  await mind.store.close();
});

test("E3: save → end → restore → continue works", async () => {
  const mind = newMind();
  await teachConversation(mind, CAT);

  // First two turns (context fed, pivot asked).
  const conv = mind.beginConversation();
  mind.addTurn(conv, "I adopted a cat");
  const { state: saved } = await mind.respondTurnText(
    conv,
    "what is its name?",
  );
  assert.equal(saved.boundaries.length, 2);

  // Save and end.
  mind.endConversation(conv);

  // Restore from the saved state into a new handle.
  const conv2 = mind.beginConversation(saved);
  // Boundaries are intact from the restore, and the conversation continues
  // from where it left off.
  const state2 = mind.addTurn(conv2, "and she likes to nap");
  assert.equal(state2.boundaries.length, saved.boundaries.length + 1);
  const { response } = await mind.respondTurnText(conv2, "what is its name?");
  assert.ok(typeof response === "string");

  mind.endConversation(conv2);
  await mind.store.close();
});

test("E4: endConversation is idempotent", async () => {
  const mind = newMind();
  const conv = mind.beginConversation();
  mind.endConversation(conv);
  // Second end on the same handle — must not throw.
  mind.endConversation(conv);
  await mind.store.close();
});

test("E5: respondTurn on an ended conversation throws", async () => {
  const mind = newMind();
  const conv = mind.beginConversation();
  mind.endConversation(conv);
  await assert.rejects(
    () => mind.respondTurn(conv, "hello"),
    /not found/,
  );
  await mind.store.close();
});

test("E6: conversationState returns null after endConversation", async () => {
  const mind = newMind();
  const conv = mind.beginConversation();
  mind.endConversation(conv);
  assert.equal(mind.conversationState(conv), null);
  await mind.store.close();
});

test("E7: multiple concurrent conversations are independent", async () => {
  const mind = newMind();
  await teachConversation(mind, CAT);
  await teachConversation(mind, DOG);

  const catConv = mind.beginConversation();
  const dogConv = mind.beginConversation();

  // Feed the distinguishing context to each.
  mind.addTurn(catConv, "I adopted a cat");
  mind.addTurn(dogConv, "I adopted a dog");

  // The same pivot turn — different answers.
  const catR = await mind.respondTurnText(catConv, "what is its name?");
  const dogR = await mind.respondTurnText(dogConv, "what is its name?");

  assert.equal(catR.response, "her name is Whiskers");
  assert.equal(dogR.response, "his name is Rex");
  assert.notEqual(catR.response, dogR.response);

  // Each conversation has its own boundaries (turn|pivot, pivot|reply).
  assert.equal(catR.state.boundaries.length, 2);
  assert.equal(dogR.state.boundaries.length, 2);

  // Ending one does not affect the other.
  mind.endConversation(catConv);
  assert.equal(mind.conversationState(catConv), null);
  assert.notEqual(mind.conversationState(dogConv), null);

  // End the second — both are now gone.
  mind.endConversation(dogConv);
  assert.equal(mind.conversationState(dogConv), null);

  // Ending again is idempotent.
  mind.endConversation(dogConv);
  await mind.store.close();
});

test("E8: respondTurn with a forged handle throws", async () => {
  const mind = newMind();
  // { id: 999 } was never returned by beginConversation.
  await assert.rejects(
    () => mind.respondTurn({ id: 999 }, "hello"),
    /not found/,
  );
  await mind.store.close();
});

test("E9: respond and respondTurn give the same answer for the same cumulative bytes", async () => {
  const mind = newMind();
  await teachConversation(mind, CAT);

  // Via respond() — raw concatenation, same as respondTurn.
  const viaRespond = await mind.respondText(
    "I adopted a catwhat is its name?",
  );

  // Via the Conversation API — the first turn is fed (addTurn keeps the
  // cumulative bytes identical to the raw concatenation above; respondTurn
  // would append its own reply between the turns).
  const conv = mind.beginConversation();
  mind.addTurn(conv, "I adopted a cat");
  const { response: viaConv } = await mind.respondTurnText(
    conv,
    "what is its name?",
  );
  mind.endConversation(conv);

  assert.equal(viaRespond, viaConv);
  await mind.store.close();
});

test("E10: an empty turn neither grows the context nor marks a boundary", async () => {
  const mind = newMind();
  await teachConversation(mind, CAT);

  const conv = mind.beginConversation();
  mind.addTurn(conv, "I adopted a cat");
  const before = mind.conversationState(conv);

  // Empty turns are no turns: addTurn and respondTurn alike must leave the
  // context bytes and the (strictly increasing) boundaries untouched.
  const viaAdd = mind.addTurn(conv, "");
  assert.equal(viaAdd.context.length, before.context.length);
  assert.deepEqual(viaAdd.boundaries, before.boundaries);

  // respondTurn("") answers the ACCUMULATED context (an empty turn adds no
  // bytes and no boundary of its own) — only its reply may grow the state,
  // through the same append+boundary path as any turn.
  const { response: r0, state: viaTurn } = await mind.respondTurnText(
    conv,
    "",
  );
  const replyLen = new TextEncoder().encode(r0).length;
  assert.equal(viaTurn.context.length, before.context.length + replyLen);
  assert.equal(
    viaTurn.boundaries.length,
    before.boundaries.length + (replyLen > 0 ? 1 : 0),
  );
  for (let i = 1; i < viaTurn.boundaries.length; i++) {
    assert.ok(viaTurn.boundaries[i] > viaTurn.boundaries[i - 1]);
  }

  // The conversation still answers afterwards — the zero-growth refold must
  // not have corrupted the pyramid's shared raw interiors.  (The empty
  // turn's own reply may have advanced the exchange, so the answer is
  // asserted by content, not byte-exactly.)
  const { response } = await mind.respondTurnText(conv, "what is its name?");
  assert.ok(
    response.includes("her name is Whiskers"),
    `expected the name to surface, got ${JSON.stringify(response)}`,
  );

  mind.endConversation(conv);
  await mind.store.close();
});

// ═══════════════════════════════════════
// Section F — an exchange asked with one local span changed
//
// An accumulated exchange is stored whole at every turn, so a question that
// is one of those wholes answers by identity.  Asked with its last mark gone
// it is none of them: the only whole the question still holds EXACTLY is the
// exchange one turn earlier, whose learnt continuation the question goes on
// to write itself — and answering with that turn echoes the asker.  On the
// 900 MB store such questions went from 9 to 17 answered of 32 with this
// reading (recall's self-match, proposed by structure: `spelledWholes`).
// ═══════════════════════════════════════

const ORDER = [
  "I would like to place an order.",
  "For delivery?",
  "No, pickup.",
  "What size would you like?",
  "Large.",
  "Any toppings?",
];
const RIDE = [
  "I would like to place an order.",
  "For delivery?",
  "Yes, to my office.",
  "What size would you like?",
  "Small.",
  "Which crust?",
];

async function taught() {
  const mind = newMind();
  for (const turns of [ORDER, RIDE]) {
    let context = "";
    for (let i = 0; i + 1 < turns.length; i++) {
      context += (i > 0 ? "\n" : "") + turns[i];
      await mind.ingest(context, turns[i + 1]);
    }
  }
  return mind;
}

test("F1: an exchange asked without its last mark is still that exchange", async () => {
  const mind = await taught();
  const whole = ORDER.slice(0, 5).join("\n");
  assert.equal(await mind.respondText(whole), "Any toppings?", "by identity");
  const notes = [];
  const out = await mind.respondText(whole.slice(0, -1), (s) => {
    if (/learnt exchange but for one local span/.test(s.note ?? "")) {
      notes.push(s.note);
    }
  });
  assert.equal(out, "Any toppings?");
  assert.ok(notes.length > 0, "read by the structure, not by the estimate");
  await mind.store.close();
});

test("F2: a last turn that shares no window with the learnt one is another turn", async () => {
  // `Tiny.` for `Large.`: within W bytes of each other in length, and nothing
  // in common.  Below one window byte identity is not evidence — the question
  // is not that exchange, and its continuation is not offered as if it were.
  const mind = await taught();
  const other = [...ORDER.slice(0, 4), "Tiny."].join("\n");
  const notes = [];
  await mind.respondText(other, (s) => {
    if (/learnt exchange but for one local span/.test(s.note ?? "")) {
      notes.push(s.note);
    }
  });
  assert.equal(notes.length, 0);
  await mind.store.close();
});

// ═══════════════════════════════════════
// Section G — a question the store holds whole reads none of its pieces
//
// A site that is all of the question is one move with nothing unaccounted:
// no cover over its pieces can weigh less.  Judging each piece — every
// earlier turn of the exchange is one, each with continuations of its own —
// was four fifths of a verbatim question's cover on the 900 MB store
// (435 ms → ~60 ms at the median).
// ═══════════════════════════════════════

test("G1: an exchange asked verbatim does not ask its earlier turns anything", async () => {
  const mind = new Mind({ seed: 7, profile: true });
  for (const turns of [ORDER, RIDE]) {
    let context = "";
    for (let i = 0; i + 1 < turns.length; i++) {
      context += (i > 0 ? "\n" : "") + turns[i];
      await mind.ingest(context, turns[i + 1]);
    }
  }
  assert.equal(
    await mind.respondText(ORDER.slice(0, 5).join("\n")),
    "Any toppings?",
  );
  const c = mind.lastCost.counters;
  assert.equal(
    c.askedContinuations ?? 0,
    0,
    "no piece was asked what it names",
  );
  assert.equal(
    c.askedPredecessorReads ?? 0,
    0,
    "and none of its contexts read",
  );
  await mind.store.close();
});

test("G2: a context's opening is read once per question, however many pieces lead on from it", async () => {
  // Every piece of a learnt exchange the question holds leads to the same
  // turns, so each node asked what it names read the same establishing
  // contexts: on the trained store 2.1 million rows for 420 thousand contexts
  // over 63 perturbed questions.  The opening is the context's own.
  const mind = new Mind({ seed: 7, profile: true });
  for (const turns of [ORDER, RIDE]) {
    let context = "";
    for (let i = 0; i + 1 < turns.length; i++) {
      context += (i > 0 ? "\n" : "") + turns[i];
      await mind.ingest(context, turns[i + 1]);
      // Learnt on its own too, a turn inherits what the exchanges it ends led to.
      await mind.ingest(turns[i], turns[i + 1]);
    }
  }
  await mind.respondText("Please, " + ORDER.slice(0, 5).join("\n"));
  const c = mind.lastCost.counters;
  assert.ok((c.askedOpeningsRead ?? 0) > 0, "contexts were read");
  assert.ok(
    c.askedOpeningsRead < c.askedPredecessorReads,
    `${c.askedOpeningsRead} openings for ${c.askedPredecessorReads} rows`,
  );
  await mind.store.close();
});
