// 29-counterfactual.test.mjs — COUNTERFACTUAL ANALYSIS AND STRUCTURAL ANALOGY.
//
// Counterfactual reasoning asks "what if X were different?" — substitute one
// element of a known structure for an analog and trace what changes.  It composes
// three capabilities the reasoner does not yet have:
//
//   1. STRUCTURAL ANALOGY — given a form F in context C, find an analog F' that
//      plays the SAME role in a structurally-similar context C'.  Halos already
//      capture distributional roles; the missing piece is validating that the
//      CONTEXTS (not just the forms) are structurally alike.
//
//   2. COUNTERFACTUAL PROJECTION — given an analog F' and a property P
//      associated with F, project what would follow if F' carried P instead of
//      its own property.
//
//   3. ANALOGICAL COMPARISON — given two forms from different domains whose
//      structural roles align, articulate HOW they are alike.
//
// Analysis via Structural Transfer) is implemented in mind.ts.
//
// The tests use only the existing API: respond / respondText.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Mind } from "../dist/src/index.js";
import { Held } from "../dist/src/mind/held.js";
import { SQliteStore } from "../dist/src/store-sqlite.js";

const mk = (seed = 7) =>
  new Mind({ seed, store: new SQliteStore({ path: ":memory:" }) });
const ask = async (m, q) =>
  (await m.respondText(q)).replace(/\s+/g, " ").trim();

// ═══════════════════════════════════════════════════════════════════════════
// Section A — structural analogy: same role, different filler
// ═══════════════════════════════════════════════════════════════════════════

// A1 — "Steel" and "Ice" both play the role "material with a property" in the
// frame "X is Y".  When asked "What if steel were cold?", the system must:
//   1. Find that "steel" is structurally analogous to "ice" (both appear in
//      "X is Y" frames)
//   2. Substitute "cold" (ice's property) for "hard" (steel's property)
//   3. Answer with what steel would be like if it were cold
//
// Today: the system cannot find structural analogs.  It returns "" (nothing
// resonates cleanly) or "hard" (steel's own property, ignoring the
// counterfactual).  Neither is correct.
test("A1 — find structural analog and substitute property", async () => {
  const m = mk();
  await m.ingest([
    ["Ice is cold", "cold"],
    ["Fire is hot", "hot"],
    ["Steel is hard", "hard"],
    ["Water is wet", "wet"],
  ]);

  const got = await ask(m, "What if steel were cold?");
  // When CAST lands: the answer must reference steel AND a cold-like property
  // (e.g. "steel would be brittle", "steel would feel cold", or similar).
  // Today: returns "" or "hard" — the counterfactual substitution is absent.
  assert.ok(
    /steel/i.test(got) && /cold|brittle|chill/i.test(got),
    `CAST not yet implemented — expected steel+cold, got "${got}"`,
  );
  await m.store.close();
});

// A2 — CROSS-DOMAIN ANALOG BY SHARED STRUCTURAL ROLE.
//
// Michelangelo (sculpture) and Homer (literature) share no distributional
// company at all — nothing in this corpus mentions them together, and halos
// measure company by IDENTITY (see sema.ts's signatures).  What they DO share
// is a learnt FRAME: each is established by a context of the form
// "<work> was <verbed> by <person>."  That frame is the whole structural
// content of "plays the same role", and analogyStrength's frame tier is the
// gate that reads it.
//
// A ROLE IS A PROPERTY OF THE CONTEXT THAT ESTABLISHES A NAME, NEVER OF THE
// NAME'S OWN BYTES — so the tier is read on each analog's establishing
// context, the same one `seatOf` uses to VOICE it.  Measured on
// this corpus: "Michelangelo" against "Homer" reads 0.000, while "The David
// was sculpted by Michelangelo." against "The Iliad was written by Homer."
// reads 0.452.
//
// WHAT THIS TEST DELIBERATELY DOES NOT ASSERT.  It used to ask
// "Michelangelo is to sculpture as who is to literature?" and accept any
// answer matching /Shakespeare|Homer|writer|literature/.  That passed, but
// never through this mechanism: the trace read `analogy strength 0.0000`
// and `no candidate passed the similarity gates — using the best-supported
// structural hub`, and Homer entered the ranked set last of seven, at 0.237,
// through a graded 0.50 near-match on the region "omer" — which shares no
// byte with that query.  The assertion was satisfied by a blind fallback
// landing on a writer.  Selecting an analog in a domain the query NAMES is
// a capability nothing here implements; asserting it while the hub fallback
// happened to satisfy the regex measured luck.  So this test asserts what
// the mechanism actually decides, and reads the decision from the rationale
// rather than from a string the pipeline may reach by other means.
test("A2 — cross-domain analog via shared structural role", async () => {
  // The analogy decision itself: its strength, and whether it was reached on
  // evidence or by the structural-hub fallback (which carries none).
  const analogy = async (m, query) => {
    let strength = -1;
    let fellBack = false;
    await m.respond(new TextEncoder().encode(query), (step) => {
      if (!step.mechanism?.join("/").endsWith("tryAnalog")) return;
      if (/structural hub/.test(step.note ?? "")) fellBack = true;
      const best = /best analog with strength ([0-9.]+)/.exec(step.note ?? "");
      if (best) strength = Number(best[1]);
      if (/no analog candidate passed/.test(step.note ?? "")) strength = 0;
    });
    return { strength, fellBack };
  };

  for (const seed of [7, 1, 42, 99]) {
    const m = mk(seed);
    await m.ingest([
      // painting exemplars
      ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
      ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
      [
        "The Night Watch was painted by Rembrandt van Rijn.",
        "Rembrandt van Rijn",
      ],
      // sculpture exemplars
      ["The David was sculpted by Michelangelo.", "Michelangelo"],
      ["The Thinker was sculpted by Auguste Rodin.", "Auguste Rodin"],
      // writing exemplars
      ["Hamlet was written by William Shakespeare.", "William Shakespeare"],
      ["The Odyssey was written by Homer.", "Homer"],
      ["Macbeth was written by William Shakespeare.", "William Shakespeare"],
      ["The Iliad was written by Homer.", "Homer"],
      // domain facts — each artist grounded in their field
      ["Leonardo da Vinci", "Leonardo was a Renaissance painter"],
      ["Michelangelo", "Michelangelo was a sculptor and painter"],
      ["William Shakespeare", "Shakespeare was an English playwright"],
      ["Homer", "Homer was an ancient Greek poet"],
      // CONTROL DOMAIN — established by a genuinely different frame
      // ("<substance> melts at <temperature>."), so it shares no role with
      // the artists.  Without it, "strength > 0" would be unfalsifiable.
      [
        "Mercury melts at minus thirty nine degrees.",
        "minus thirty nine degrees",
      ],
      ["Tungsten melts at three thousand degrees.", "three thousand degrees"],
      ["Mercury", "Mercury is a liquid metal"],
    ]);

    // Different domains, same role: the gate must fire, ON EVIDENCE.
    const role = await analogy(m, "How is Michelangelo like Homer?");
    assert.ok(
      !role.fellBack,
      `seed ${seed}: the analogy fell back to the structural hub, which ` +
        `carries no similarity evidence at all — this test would then be ` +
        `measuring the fallback's arbitrary pick, not the shared-role gate.`,
    );
    assert.ok(
      role.strength > 0,
      `seed ${seed}: expected shared-frame evidence between the contexts ` +
        `establishing Michelangelo and Homer ("...was sculpted by..." and ` +
        `"...was written by..."), got strength ${role.strength}.`,
    );

    // Different domains, DIFFERENT role: the same gate must stay silent.
    // This is what makes the assertion above falsifiable — a gate that fired
    // on everything would pass it while measuring nothing.
    const none = await analogy(m, "How is Michelangelo like Mercury?");
    assert.equal(
      none.strength,
      0,
      `seed ${seed}: "Mercury" is established by a different frame entirely ` +
        `("...melts at..."), so it shares no structural role with a sculptor` +
        ` — the gate must read 0, got ${none.strength}.`,
    );

    await m.store.close();
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// Section B — counterfactual projection: what changes under substitution?
// ═══════════════════════════════════════════════════════════════════════════

// B1 — The graph knows:
//   • Ice → cold, Fire → hot, Steel → hard  (properties)
//   • "If ice were hot, it would melt"       (a counterfactual relation)
// Query: "What if steel were hot?"
// Correct: steel is analog to ice (both materials), hot substitutes for hard,
//   the counterfactual relation projects: steel would melt.
//
// Today: the system cannot do this.  It returns "" or "hard" or "melt" (the
//   last by accident — whole-query resonance on "were hot" → the ice fact,
//   ignoring steel).
test("B1 — project counterfactual outcome through analog substitution", async () => {
  const m = mk();
  await m.ingest([
    ["Ice is cold", "cold"],
    ["Fire is hot", "hot"],
    ["Steel is hard", "hard"],
    ["If ice were hot, it would melt", "melt"],
  ]);

  const got = await ask(m, "What if steel were hot?");
  // When CAST lands: the answer must mention steel AND the projected outcome
  // (melt, soften, etc.).
  assert.ok(
    /steel/i.test(got) && /melt|soften|liquid/i.test(got),
    `CAST not yet implemented — expected steel+melt, got "${got}"`,
  );
  await m.store.close();
});

// B2 — Counterfactual in a multi-hop chain.  The graph knows:
//   • Extraction skill: "X was painted by Y → Y" (3 exemplars)
//   • Picasso → co-founded Cubism (downstream fact)
//   • Michelangelo → painted Sistine Chapel (downstream fact for the
//     counterfactual substitute)
// Baseline (works today): "The Weeping Woman was painted by Pablo Picasso."
//   → "Pablo Picasso co-founded the Cubist movement"
// Counterfactual: "What if The Weeping Woman had been painted by
//   Michelangelo?" — must substitute Michelangelo for Picasso and return
//   Michelangelo's fact, not Picasso's.
//
// Today: the counterfactual query either returns Picasso's fact (no
//   substitution), or a jumble of exemplar names + Michelangelo's fact
//   (the climb finds the exemplars but cannot redirect the hop).
test("B2 — counterfactual substitution redirects the downstream hop", async () => {
  const m = mk();
  await m.ingest([
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    ["Pablo Picasso", "Pablo Picasso co-founded the Cubist movement"],
    ["Michelangelo", "Michelangelo painted the Sistine Chapel ceiling"],
  ]);

  // Baseline must work first (extraction + hop, same as the demo).
  const baseline = await ask(
    m,
    "The Weeping Woman was painted by Pablo Picasso.",
  );
  assert.ok(
    baseline.includes("Cubist"),
    `baseline extraction+hop failed — got "${baseline}"`,
  );

  // Counterfactual: substitute Michelangelo for Picasso.
  const got = await ask(
    m,
    "What if The Weeping Woman had been painted by Michelangelo?",
  );
  // When CAST lands: must carry Michelangelo's fact AND NOT Picasso's fact
  // AND NOT the exemplar painters' names.  Clean substitution.
  assert.ok(
    /Sistine/i.test(got) &&
      !/Cubist/i.test(got) &&
      !/Leonardo|van Gogh|Rembrandt/i.test(got),
    `CAST not yet implemented — expected clean Michelangelo substitution, got "${got}"`,
  );
  await m.store.close();
});

// B3 — The system must DISTINGUISH "What is X?" from "What if X were Y?".
// The counterfactual framing changes the answer.  When the graph knows facts
// about both the original and the substitute, the counterfactual must follow
// the substitute, not the original.
//
// Today: "What if the capital of France were Lyon?" returns the Paris fact
//   (or both Paris and Rome facts jumbled together).  The word "if" is just
//   bytes; no mechanism interprets it as a substitution directive.
test("B3 — counterfactual framing is distinguished from factual recall", async () => {
  const m = mk();
  await m.ingest([
    ["what is the capital of France?", "Paris is the capital of France"],
    ["what is the capital of Italy?", "Rome is the capital of Italy"],
    ["Lyon is a city in France", "Lyon is known for its cuisine"],
  ]);

  // Factual baseline.
  assert.ok(
    (await ask(m, "what is the capital of France?")).includes("Paris"),
  );

  // Counterfactual: substitute Lyon for Paris.
  const got = await ask(m, "what if the capital of France were Lyon?");
  // When CAST lands: must talk about LYON (the substitute), not Paris.
  assert.ok(
    /Lyon/i.test(got) && !/Paris/i.test(got),
    `CAST not yet implemented — expected Lyon (not Paris), got "${got}"`,
  );
  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════
// Section C — analogical comparison: "how is X like Y?"
// ═══════════════════════════════════════════════════════════════════════════

// C1 — Comparing two forms across domains by their shared structural role.
// "How is ice like steel?" — both are materials that appear in "X is Y"
// frames.  The answer must identify the shared structure, not just list
// individual properties and not just echo the query words.
//
// Today: returns "ice like steel?" (an echo) or "" or "cold"/"hard"
//   individually.  No comparison.
test("C1 — analogical comparison identifies shared structure", async () => {
  for (const seed of [1, 2, 7]) {
    const m = mk(seed);
    await m.ingest([
      ["Ice is cold", "cold"],
      ["Steel is hard", "hard"],
      ["Fire is hot", "hot"],
    ]);
    const got = await ask(m, "How is ice like steel?");
    // What each of the two is, and nothing of the third.
    assert.match(got, /cold/, `seed ${seed}: "${got}"`);
    assert.match(got, /hard/, `seed ${seed}: "${got}"`);
    assert.doesNotMatch(got, /hot/, `seed ${seed}: "${got}"`);
    await m.store.close();
  }
});

// C2 — Cross-domain comparison.  "How is Shakespeare like Leonardo da Vinci?"
// Both are creators in their domains (writer, painter).  The answer must
// identify the shared ROLE without confusing the domains or listing
// individual biographies.
//
// Enough exemplars on both sides give the halos mass to detect the shared
// creator role across painting, sculpture, and writing.
test("C2 — cross-domain comparison identifies shared role", async () => {
  const m = mk();
  await m.ingest([
    // painting exemplars
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    ["The Last Supper was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Scream was painted by Edvard Munch.", "Edvard Munch"],
    [
      "The Girl with a Pearl Earring was painted by Johannes Vermeer.",
      "Johannes Vermeer",
    ],
    // sculpture exemplars
    ["The David was sculpted by Michelangelo.", "Michelangelo"],
    ["The Thinker was sculpted by Auguste Rodin.", "Auguste Rodin"],
    ["The Pietà was sculpted by Michelangelo.", "Michelangelo"],
    ["The Gates of Hell were sculpted by Auguste Rodin.", "Auguste Rodin"],
    // writing exemplars
    ["Hamlet was written by William Shakespeare.", "William Shakespeare"],
    ["The Odyssey was written by Homer.", "Homer"],
    ["Macbeth was written by William Shakespeare.", "William Shakespeare"],
    ["The Iliad was written by Homer.", "Homer"],
    ["King Lear was written by William Shakespeare.", "William Shakespeare"],
    [
      "The Hymn to Demeter was written by Homer.",
      "Homer",
    ],
    // domain facts
    ["Leonardo da Vinci", "Leonardo was a Renaissance polymath"],
    ["William Shakespeare", "Shakespeare wrote 39 plays"],
    ["Michelangelo", "Michelangelo was a sculptor and painter"],
    ["Homer", "Homer was an ancient Greek poet"],
  ]);

  const got = await ask(m, "How is Shakespeare like Leonardo da Vinci?");
  // When CAST lands: must articulate the shared role (both created works in
  // their domains), not just dump one person's biography.
  assert.ok(
    got.length > 0 &&
      !/39 plays/i.test(got) &&
      !/Renaissance polymath/i.test(got),
    `CAST not yet implemented — expected shared-role comparison, got "${got}"`,
  );
  await m.store.close();
});

// C3 — CAST's terminal treatment is the walk's law, not a rule of its own.  A
// comparison's seat sentence can contain a further pivotable term with its OWN
// downstream fact ("Mona Lisa" inside "The Mona Lisa was painted by Leonardo
// da Vinci" leads on to "Mona Lisa hangs in the Louvre").  This test used to
// require that hop: a grounding that declared what it voiced was allowed to
// step past it unasked.  On the trained store the same licence turned "Who is
// the director of The Jerk?" into "The country of citizenship of Carl Reiner
// is American." — a step nobody asked for, taken because CAST grounded the
// first hop.  A further hop is now taken when the question NAMES it or the
// step carries what the question still owes, whichever mechanism grounded the
// first hop (evidence.md; test/154.3 pins a CAST grounding followed by a named
// second hop).  "How is Shakespeare like Leonardo da Vinci?" asks for neither
// the Louvre nor either analog's biography, so the comparison stands alone.
test("C3 — a further hop inside a comparison's seat waits to be asked", async () => {
  const m = mk();
  await m.ingest([
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    ["The David was sculpted by Michelangelo.", "Michelangelo"],
    ["The Thinker was sculpted by Auguste Rodin.", "Auguste Rodin"],
    ["Hamlet was written by William Shakespeare.", "William Shakespeare"],
    ["The Odyssey was written by Homer.", "Homer"],
    ["Macbeth was written by William Shakespeare.", "William Shakespeare"],
    ["The Iliad was written by Homer.", "Homer"],
    ["Leonardo da Vinci", "Leonardo was a Renaissance polymath"],
    ["William Shakespeare", "Shakespeare wrote 39 plays"],
    // the further hop: a term INSIDE the seat sentence, not the analog itself
    ["Mona Lisa", "Mona Lisa hangs in the Louvre"],
  ]);

  const got = await ask(m, "How is Shakespeare like Leonardo da Vinci?");
  assert.match(
    got,
    /Leonardo da Vinci/,
    `the comparison must answer — got "${got}"`,
  );
  assert.match(got, /Shakespeare/, `the comparison must answer — got "${got}"`);
  assert.ok(
    !/Louvre/i.test(got),
    `the question named no further hop — got "${got}"`,
  );
  assert.ok(
    !/39 plays/i.test(got) && !/Renaissance polymath/i.test(got),
    `the analogs' own biographies must stay untouched — got "${got}"`,
  );
  await m.store.close();
});

// C4 — A CAST analog can be referenced INDIRECTLY, by a synonym/concept
// (halo) link, not just by its own literal node id.  "Il Divino" is
// concept-merged with "Michelangelo" (three shared contexts give the halos
// mass); Michelangelo's own fact happens to mention the nickname by name.
// Redirecting to Michelangelo must stay terminal on the SYNONYM too — never
// hopping from "Il Divino" (inside the substitute's own fact) into "Il
// Divino"'s unrelated nickname trivia, the same class of leak C2 pins for
// the literal analog name.
test("C4 — a synonym of a CAST analog is protected the same as the analog itself", async () => {
  const m = mk();
  await m.ingest([
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    ["Pablo Picasso", "Pablo Picasso co-founded the Cubist movement"],
    ["Michelangelo", "Il Divino painted the Sistine Chapel ceiling"],
    // concept-merge "Michelangelo" with "Il Divino" via three shared contexts
    ["a nickname meaning the divine one", "Michelangelo"],
    ["a nickname meaning the divine one", "Il Divino"],
    ["also called", "Michelangelo"],
    ["also called", "Il Divino"],
    ["known as", "Michelangelo"],
    ["known as", "Il Divino"],
    // "Il Divino"'s own further fact — must NOT leak via the synonym link
    ["Il Divino", "Il Divino was a nickname coined by his contemporaries"],
  ]);

  const baseline = await ask(
    m,
    "The Weeping Woman was painted by Pablo Picasso.",
  );
  assert.ok(
    baseline.includes("Cubist"),
    `baseline extraction+hop failed — got "${baseline}"`,
  );

  const got = await ask(
    m,
    "What if The Weeping Woman had been painted by Michelangelo?",
  );
  assert.ok(
    /Sistine/i.test(got),
    `the substitution itself must still fire — got "${got}"`,
  );
  assert.ok(
    !/nickname coined by his contemporaries/i.test(got),
    `the analog's SYNONYM must stay unconsumed-but-untouched too — got "${got}"`,
  );
  await m.store.close();
});

// ═══════════════════════════════════════════════════════════════════════════
// Section D — graded alignment and site-aware consensus climb
// ═══════════════════════════════════════════════════════════════════════════
//
// D1 verifies the SITE-REGIONS fix: the consensus climb now uses recognised
// sites as additional voting regions, so words crossing W-boundaries (which
// perceived sub-regions split into non-resonant chunks) can still vote for
// their containing contexts.  Without this fix, the climb sees only W-byte
// fragments; with it, the full word "frigid" votes for contexts that contain
// it, enabling CAST to find a weave across diverse anchors.
//
// Three template facts share the same structure ("X is Y so X is Z") but
// differ in the Y-property word.  The query uses a Y-word ("frigid") that IS
// literally in one anchor but NOT in another — the weave forms because the
// climb now sees anchors from BOTH the subject and predicate domains via the
// recognised site, and CAST's graded alignment bridges the gap where literal
// coverage is absent for a given anchor.

test("D1 — site-aware climb finds diverse anchors for CAST weave", async () => {
  const m = mk(7);
  await m.ingest([
    ["ice is cold so ice is brittle", "brittle"],
    ["steel is hard so steel is strong", "strong"],
    ["water is frigid so water is freezing", "freezing"],
  ]);

  // "steel is frigid" — "frigid" literally aligns with water/frigid
  // context but NOT with ice/cold.  The site-regions fix lets the climb
  // vote with the full word "frigid" (which perception splits at W=4).
  // CAST substitution fires: the deepest displaced seat wins.
  const r = await m.respond("steel is frigid");
  assert.equal(r.provenance, "cast", `CAST must fire — got ${r.provenance}`);
  const got = await ask(m, "steel is frigid");
  // The substitution transfers "steel" into the displaced property
  // seat.  The deepest seat is "frigid" in the water context, whose
  // continuation is "freezing".
  assert.ok(
    /freezing/i.test(got),
    `expected property transfer containing "freezing", got "${got}"`,
  );
  await m.store.close();
});

// D2 asserted `provenance === "cast"` — a PROXY, and it hid the very thing this
// test is named for.  The climb here elects between two anchors whose votes sit
// 0.54σ–1.04σ apart, i.e. inside the estimator's own resolution: `steel is hard
// so steel is strong` scores 0.897–1.013 depending on the seed while `water is
// frigid so water is freezing` holds ~0.983, so the TOP FLIPS on 6 of 24 seeds
// (measured; the SD tracks 1/√D and the flip rate collapses 19/60 → 12/60 →
// 2/60 as D goes 256 → 1024 → 4096).  CAST voiced the runner-up regardless of
// which anchor the climb had committed, so the proxy stayed green while the
// climb was demonstrably seed-dependent.  See `test/87-codominant-commitment`.
//
// The strong form asserts the property in the title: every seed must produce
// the SAME OUTCOME — same provenance and same bytes.  Uniformity alone is not
// enough (all seeds could agree on a wrong answer), so correctness is asserted
// too: the property transfer must still land on "freezing" via CAST.
//
// The seed set deliberately includes 1, 8, 18, 20, 22 and 23 — the seeds whose
// noise puts the OTHER anchor on top.  A seed set that never flips would not
// exercise the defect at all.
test("D2 — site-aware climb is seed-independent", async () => {
  const outcomes = new Map();
  for (const seed of [1, 7, 8, 18, 20, 22, 23, 42, 99]) {
    const m = mk(seed);
    await m.ingest([
      ["ice is cold so ice is brittle", "brittle"],
      ["steel is hard so steel is strong", "strong"],
      ["water is frigid so water is freezing", "freezing"],
    ]);
    const r = await m.respond("steel is frigid");
    const text = new TextDecoder().decode(r.bytes ?? new Uint8Array());
    outcomes.set(seed, `${r.provenance}|${text}`);
    await m.store.close();
  }
  const distinct = new Set(outcomes.values());
  assert.equal(
    distinct.size,
    1,
    `the outcome depends on the seed — ${
      [...outcomes].map(([s, o]) => `seed ${s}: ${JSON.stringify(o)}`).join(
        "; ",
      )
    }`,
  );
  const [only] = distinct;
  assert.ok(
    only.startsWith("cast|"),
    `seed-independent, but not through CAST: ${JSON.stringify(only)}`,
  );
  assert.ok(
    /freezing/i.test(only),
    `seed-independent, but the property transfer was lost: ${
      JSON.stringify(only)
    }`,
  );
});

// The SUBJECT of a substitution is a structure of this question.  Where suffix
// inheritance gives `director` every `… director` fact, the fragment is a
// point of the weave — but the question names none of its
// continuations, so it answers other questions, and filling `Premium (film)`'s
// seat with it glued `directorfilm)` onto a stranger's fact.  (Minimised from
// the 2Wiki fixture; the honest answer is silence.)
test("a fragment answering other questions is no substitution subject", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([
    ["Swedenhielms", "The director of Swedenhielms is Gustaf Molander."],
    [
      "The Slayer (film) director",
      "The director of The Slayer (film) is J. S. Cardone.",
    ],
    [
      "The Slayer (film)",
      "The director of The Slayer (film) is J. S. Cardone.",
    ],
    ["Moscow Heat director", "The director of Moscow Heat is Jeff Celentano."],
    [
      "Zhu Chen country of citizenship",
      "The country of citizenship of Zhu Chen is China.",
    ],
    ["Zhu Chen", "The country of citizenship of Zhu Chen is China."],
    ["Gammat Jammat director", "The director of Gammat Jammat is Sachin."],
    ["Gammat Jammat", "The director of Gammat Jammat is Sachin."],
    ["Anees Bazmee", "The country of citizenship of Anees Bazmee is Indian."],
    [
      "The King is the Best Mayor director",
      "The director of The King is the Best Mayor is Rafael Gil.",
    ],
    [
      "Premium (film) publication date",
      "The publication date of Premium (film) is 2006.",
    ],
    ["Premium (film)", "The publication date of Premium (film) is 2006."],
    [
      "Week-End with Father publication date",
      "The publication date of Week-End with Father is 1951.",
    ],
    [
      "Week-End with Father",
      "The publication date of Week-End with Father is 1951.",
    ],
    ["Gevherhan Sultan father", "The father of Gevherhan Sultan is Selim II."],
    [
      "Which country Hans J. Salter is from?",
      "The country of citizenship of Hans J. Salter is Austrian.",
    ],
    [
      "Summer Is Over director",
      "The director of Summer Is Over is Rolan Bykov.",
    ],
    [
      "Where was Bruce Guthro (Bruce Guthro Song) born?",
      "The place of birth of Bruce Guthro is Cape Breton Island.",
    ],
    [
      "Alina Fernández father",
      "The father of Alina Fernández is Fidel Castro.",
    ],
    ["Alina Fernández", "The father of Alina Fernández is Fidel Castro."],
    [
      "Sanjay Leela Bhansali",
      "The educated at of Sanjay Leela Bhansali is Film and Television Institute of India.",
    ],
    [
      "Where did Sanjay Leela Bhansali graduate from?",
      "The educated at of Sanjay Leela Bhansali is Film and Television Institute of India.",
    ],
    [
      "Dark Valley director",
      "The director of Dark Valley is Carlos F. Borcosque.",
    ],
    ["René Gimpel", "The place of death of René Gimpel is Neuengamme."],
    [
      "Where did René Gimpel die?",
      "The place of death of René Gimpel is Neuengamme.",
    ],
    [
      "Belle Toujours director",
      "The director of Belle Toujours is Manoel de Oliveira.",
    ],
    [
      "What is the award that Eddie Garcia won?",
      "The award received of Eddie Garcia is Asian Film Award for Best Actor.",
    ],
    [
      "American Casino director",
      "The director of American Casino is Leslie Cockburn.",
    ],
    ["American Casino", "The director of American Casino is Leslie Cockburn."],
    [
      "Leslie Cockburn award received",
      "The award received of Leslie Cockburn is George Polk Award.",
    ],
    [
      "Leslie Cockburn",
      "The award received of Leslie Cockburn is George Polk Award.",
    ],
    [
      "What is the award that Leslie Cockburn received?",
      "The award received of Leslie Cockburn is George Polk Award.",
    ],
  ]);
  assert.equal(
    await m.respondText(
      "Are both directors of films The Princess Bride (Film) and I Never Sang For My Father from the same country?",
    ),
    "",
  );
});

// A run NAMES a substitute only by what is not scaffolding.  `The ` of `The Fj
// Holden` opens `The Hobbit: An Unexpected Journey director` too: redirection
// took that as the question naming `The Hobbit`, and voiced Peter Jackson over
// the director of the film the question does name; nor may a comparison set
// it beside `Michael Thornhill place of birth`, since ` director` names every
// `… director` (cast.ts, TWO THINGS NAMED).  (Minimised from the 2Wiki
// fixture.)
test("scaffolding names no redirection substitute", async () => {
  const m = new Mind({ seed: 7 });
  await m.ingest([
    [
      "Princess Augusta of Waldeck-Pyrmont",
      "The father of Princess Augusta of Waldeck-Pyrmont is George II.",
    ],
    ["The Marquise of O", "The director of The Marquise of O is Éric Rohmer."],
    ["Éric Rohmer", "The employer of Éric Rohmer is Cahiers du cinéma."],
    ["Caligula", "The mother of Caligula is Agrippina the Elder."],
    [
      "Timothy John Russert presenter",
      "The presenter of Timothy John Russert is Tim Russert.",
    ],
    [
      "A Little Sister of Everybody director",
      "The director of A Little Sister of Everybody is Robert Thornby.",
    ],
    [
      "The FJ Holden director",
      "The director of The FJ Holden is Michael Thornhill.",
    ],
    [
      "Michael Thornhill place of birth",
      "The place of birth of Michael Thornhill is Sydney, Australia.",
    ],
    [
      "Lisbeth Cathrine Amalie Rose date of birth",
      "The date of birth of Lisbeth Cathrine Amalie Rose is 25 September 1738.",
    ],
    [
      '"Step Into The Light performer',
      'The performer of "Step Into The Light is Myra.',
    ],
    [
      "The Hobbit: An Unexpected Journey director",
      "The director of The Hobbit: An Unexpected Journey is Peter Jackson.",
    ],
    [
      "Vladimir Vengerov award received",
      "The award received of Vladimir Vengerov is People's Artist of the RSFSR.",
    ],
    ["The Unholy Wife", "The director of The Unholy Wife is John Farrow."],
    [
      "Elizabeth Garrett Anderson",
      "The place of death of Elizabeth Garrett Anderson is Aldeburgh.",
    ],
    [
      "Suicide Commandos director",
      "The director of Suicide Commandos is Camillo Bazzoni.",
    ],
    [
      "Suicide Commandos",
      "The director of Suicide Commandos is Camillo Bazzoni.",
    ],
    [
      "Where was Camillo Bazzoni born?",
      "The place of birth of Camillo Bazzoni is Salsomaggiore Terme.",
    ],
    [
      "Krisztina Nyáry",
      "The spouse of Krisztina Nyáry is Nikolaus, Count Esterházy.",
    ],
    [
      "What nationality is Nikolaus, Count Esterházy?",
      "The country of citizenship of Nikolaus, Count Esterházy is Hungarian.",
    ],
    [
      "Hospitals: The White Mafia director",
      "The director of Hospitals: The White Mafia is Luigi Zampa.",
    ],
  ]);
  const answer = await m.respondText(
    "What is the place of birth of the director of film The Fj Holden?",
  );
  assert.ok(!answer.includes("Peter Jackson"), answer);
  assert.ok(!answer.includes("The Hobbit"), answer);
  assert.ok(answer.includes("Michael Thornhill"), answer);
});

// C5 — NO ANALOG BY POPULARITY.  When no candidate passes the similarity
// gates, the only warrant left for a comparison is the question naming its
// analog.  A fallback once elected the best-supported structural hub (edge
// support, then poured mass): on this corpus it elected `Michelangelo` for a
// sentence about Pablo Picasso — a name the question never says.  The elected
// analog must now be named by the question (two windows of its bytes).
test("C5 — an analog without similarity is one the question names", async () => {
  const m = mk(2);
  await m.ingest([
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    ["Pablo Picasso", "Pablo Picasso co-founded the Cubist movement"],
    ["Michelangelo", "Il Divino painted the Sistine Chapel ceiling"],
    ["a nickname meaning the divine one", "Michelangelo"],
    ["a nickname meaning the divine one", "Il Divino"],
    ["also called", "Michelangelo"],
    ["also called", "Il Divino"],
    ["known as", "Michelangelo"],
    ["known as", "Il Divino"],
    ["Il Divino", "Il Divino was a nickname coined by his contemporaries"],
  ]);
  for (
    const q of [
      "The Weeping Woman was painted by Pablo Picasso.",
      "How is Pablo Picasso like the Mona Lisa?",
    ]
  ) {
    const elected = [];
    await m.respond(q, (s) => {
      if (s.mechanism.at(-1) !== "tryAnalog") return;
      for (const o of s.outputs) {
        if (o.role === "named" || o.role === "fallback") elected.push(o);
      }
    });
    for (const o of elected) {
      assert.notEqual(o.role, "fallback", `${q}: no analog by popularity`);
      const named = [...Array(q.length).keys()].some((i) =>
        o.text.includes(q.slice(i, i + 8))
      );
      assert.ok(named, `${q}: the elected "${o.text}" holds question bytes`);
    }
  }
  await m.store.close();
});

// D2 — REDIRECTION REPLACES A DISPLACED ANSWER ONLY.  A question that already
// restates the dominant's established continuation keeps it: `the capital of
// France is and the capital of Japan is and Paris is in` restates France's
// ` Paris`, and redirecting to `Paris is in` voiced ` Europe` alone, dropping
// ` Tokyo` (once the displacement test was withdrawn).
test("D2 — redirection does not replace an answer the question restates", async () => {
  const m = mk(7);
  await m.ingest([
    ["the capital of France is", " Paris"],
    ["the capital of Japan is", " Tokyo"],
    ["Paris is in", " Europe"],
  ]);
  const got = await ask(
    m,
    "the capital of France is and the capital of Japan is and Paris is in",
  );
  assert.match(got, /Tokyo/, `got "${got}"`);
  await m.store.close();
});

// A SUBSTITUTION VOICES A STRUCTURE THE QUESTION NAMES.  The displaced
// structure is the one the answer speaks, so the question must name it with
// material of its own, as a comparison must name both of its structures
// (`Held.apart`): `When did Orlan's mother die?` displaced `Where did Orlan
// Vesk study at?` on ` did ` and `Orlan`, which other contexts hold too, and
// voiced `When did Orlan Vesk study at?` with that question's answer (2Wiki:
// `When did Prince John Konstantinovich Of Russia's mother die?` →
// `When did Eunseong Kim study at?…`).
test("a substitution does not voice a structure the question names only by shared windows", async () => {
  const m = mk();
  await m.ingest([
    [
      "Where did Orlan Vesk study at?",
      "The employer of Orlan Vesk is Tarrow University.",
    ],
    [
      "When Were You Born",
      "The director of When Were You Born is Halden Prye.",
    ],
    [
      "Where did Tamsin Holt work?",
      "The employer of Tamsin Holt is Brack Institute.",
    ],
    ["Why did Ilse Varn leave?", "Ilse Varn left for Odo."],
    ["Who is the father of Ilse Varn?", "The father of Ilse Varn is Odo Varn."],
  ]);
  const got = await ask(m, "When did Orlan's mother die?");
  assert.ok(!got.includes("When did Orlan Vesk"), `got "${got}"`);
});

// …AND THE SUBJECT THE QUESTION NAMES TOO.  Both structures a substitution
// transfers between are the question's, so the subject is named apart as the
// displaced structure is: where `When` opens forty `When was … born?`
// questions, the title `When Were You Born` is named by nothing of its own,
// and its `When` filled the seat of `Where did Orlan Vesk study at?` for a
// question about someone the store does not know.
test("a substitution subject named only by a common opening fills no seat", async () => {
  const SYL = ["ba", "ko", "ri", "ten", "mar", "lo", "vi", "sun", "del", "ga"];
  const name = (n) =>
    `${SYL[n % 10][0].toUpperCase()}${SYL[n % 10].slice(1)}${
      SYL[(3 * n + 7) % 10]
    } ${SYL[(7 * n + 1) % 10][0].toUpperCase()}${
      SYL[(7 * n + 1) % 10].slice(1)
    }${SYL[Math.floor(n / 10) % 10]}`;
  const m = mk();
  const items = [];
  for (let i = 1; i <= 40; i++) {
    const x = name(i);
    items.push([
      `When was ${x} born?`,
      `The date of birth of ${x} is ${1800 + i}.`,
    ]);
    items.push([`Where did ${x} work?`, `The employer of ${x} is Firm ${i}.`]);
  }
  items.push([
    "Where did Orlan Vesk study at?",
    "The employer of Orlan Vesk is Tarrow University.",
  ]);
  items.push([
    "When Were You Born",
    "The director of When Were You Born is Halden Prye.",
  ]);
  await m.ingest(items);
  const got = await ask(m, "When did Corin Maldove study at?");
  assert.ok(!got.includes("Orlan Vesk"), `got "${got}"`);
});

test("a piece of another's name is no substitute", async () => {
  const fact = (n, d) => `The date of birth of ${n} is ${d}.`;
  const weiss = fact("Herman Weiss", "February 19, 1856");
  const others = [["Anna Bell", "May 2, 1901"], ["Otto Kern", "June 3, 1870"]]
    .map(([n, d]) => [`${n} date of birth`, fact(n, d)]);
  // Alone, or among others told of the same: `illkie` stands where `eiss` does.
  for (const beside of [[], others]) {
    const m = mk();
    await m.ingest([
      ["What is the capital of Jordan?", "Amman"],
      ["Herman Weiss", weiss],
      ["Herman Weiss date of birth", weiss],
      ...beside,
    ]);
    for (
      const q of [
        "What is the father of Philip Herman Willkie?",
        "What is the capital of Herman Willkie?",
      ]
    ) assert.equal(await ask(m, q), "", q);
    assert.ok((await ask(m, "Herman Weiss date of birth")).includes("1856"));
    await m.store.close();
  }
});

test("a form is opened with another's thing only where the question names what stands past it", async () => {
  const m = mk();
  const river = "Which of the glaciers melts slowly under the pale summer sun?";
  await m.ingest([
    [river, "The one that feeds the lake."],
    ["Mirel", "The director of Mirel is Kearen Pang."],
  ]);
  const enc = (s) => new TextEncoder().encode(s);
  const opens = (q) =>
    new Held(m, enc(q)).opening(m.resolve(enc(river)), m.resolve(enc("Mirel")));
  assert.equal(opens("Does Mirel melts"), null);
  assert.equal(
    new TextDecoder().decode(opens("Does Mirel melts slowly under").put),
    "Mirel",
  );
  await m.store.close();
});
