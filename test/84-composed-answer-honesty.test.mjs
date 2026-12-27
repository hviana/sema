// 84-composed-answer-honesty.test.mjs — a two-hop query must COMPOSE or stay
// SILENT. It must never fabricate: never return an answer built from content
// belonging to an unrelated deposit.
//
// The chain stands among dialogue-shaped distractors, whose sentences no
// legitimate answer to it holds.  Generated filler is more forgiving than real
// text: this pins the contract at this scale, and says nothing of a large corpus
// of real dialogue.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const CHAIN = [
  ["Eiffel Tower country", "The country of Eiffel Tower is France."],
  ["France capital", "The capital of France is Paris."],
  // The pivot fact: a bare entity that also opens hop 2.
  ["France", "The capital of France is Paris."],
];
const TWO_HOP = "What is the capital of the country of Eiffel Tower?";

// Dialogue-shaped distractors — natural sentences rather than word salad, so
// the corpus looks like the one the trainer actually deposits.
const NOUN =
  "coffee latte pizza cinema hotel taxi museum concert train dentist library market garden harbour"
    .split(" ");
const ADJ =
  "small large iced hot early late extra plain double single quick quiet"
    .split(" ");
const SUBJ = "order booking ticket table room flight delivery payment account"
  .split(" ");
const pick = (a, i, n) => a[(i * n) % a.length];
const filler = (i) => [
  `Can I book ${pick(ADJ, i, 7)} ${pick(NOUN, i, 13)} for ${i}?`,
  `Does your ${pick(SUBJ, i, 11)} look correct? I have ${pick(ADJ, i, 3)} ${
    pick(NOUN, i, 17)
  } number ${i}.`,
];
const DEPOSITS = 1500;

async function storeWithDistractors() {
  const store = new SQliteStore({ path: ":memory:", D: 1024 });
  const mind = new Mind({ seed: 7, store });
  await mind.ingest(CHAIN);
  await mind.ingest(Array.from({ length: DEPOSITS }, (_, i) => filler(i)));
  return mind;
}

test("each hop still answers on its own — the substrate is intact", async () => {
  // The control: when composition fails it is NOT because a hop was lost.
  const mind = await storeWithDistractors();
  const hop1 = await mind.respondText("Eiffel Tower country");
  const hop2 = await mind.respondText("France capital");
  assert.ok(
    hop1.includes("France"),
    `hop 1 lost: ${JSON.stringify(hop1)}`,
  );
  assert.ok(
    hop2.includes("Paris"),
    `hop 2 lost: ${JSON.stringify(hop2)}`,
  );
});

test("a two-hop query composes or stays silent — it never fabricates", async () => {
  // Three outcomes are conceivable, and two acceptable: it composes (the answer
  // holds Paris), or it is silent, which is honest (INVARIANTS.md).  The third,
  // an assembly carrying content of an unrelated deposit, is a fabrication.
  const mind = await storeWithDistractors();
  const answer = await mind.respondText(TWO_HOP);

  if (answer === "") return; // honest silence is acceptable

  assert.ok(
    answer.includes("Paris"),
    `neither composed nor silent — fabricated: ${JSON.stringify(answer)}`,
  );

  // Composing is not enough: the answer must not have dragged an unrelated
  // deposit along with it. Every distractor continuation contains "look
  // correct" or "Can I book", and no legitimate answer to this question does.
  for (const foreign of ["look correct", "Can I book", "number "]) {
    assert.ok(
      !answer.includes(foreign),
      `answer glued unrelated deposit content (${JSON.stringify(foreign)}): ${
        JSON.stringify(answer)
      }`,
    );
  }
});

test("an unanswerable two-hop query stays silent, not inventive", async () => {
  // The same contract where NO chain exists: there is no second hop to find,
  // so the only honest outcomes are silence or an answer about the first hop —
  // never a distractor's sentence.
  const mind = await storeWithDistractors();
  const answer = await mind.respondText(
    "What is the capital of the country of the Statue of Zamunda?",
  );
  for (const foreign of ["look correct", "Can I book"]) {
    assert.ok(
      !answer.includes(foreign),
      `invented an answer from an unrelated deposit: ${JSON.stringify(answer)}`,
    );
  }
});
