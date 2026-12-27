<div align="center">

<table align="center">
<tr>
<td>
<h6>

```
███████╗ ███████╗ ███╗   ███╗  █████╗
██╔════╝ ██╔════╝ ████╗ ████║ ██╔══██╗
███████╗ █████╗   ██╔████╔██║ ███████║
╚════██║ ██╔══╝   ██║╚██╔╝██║ ██╔══██║
███████║ ███████╗ ██║ ╚═╝ ██║ ██║  ██║
╚══════╝ ╚══════╝ ╚═╝     ╚═╝ ╚═╝  ╚═╝
```

</h6>
</td>
</tr>
</table>

# The mind without weights.

**A reasoning engine grounded in a _vector-symbolic architecture_ and
_instance-based memory_ — not in billions of trained parameters.**

<table align="center">
<tr>
<td>

```diff
- No weights.
- No gradients.
- No training loop.
- No neural network.
- No GPU.
+ Deterministic
+ Auditable
+ CPU-only
```

</td>
</tr>
</table>

[![npm version](https://img.shields.io/npm/v/@hviana/sema.svg)](https://www.npmjs.com/package/@hviana/sema)

🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹

<a href="#-it-chooses-how-to-think"><kbd>🧠&nbsp;It&nbsp;chooses&nbsp;how&nbsp;to&nbsp;think</kbd></a>
<a href="#-why-sema"><kbd>💎&nbsp;Why&nbsp;Sema</kbd></a>
<a href="#-see-it-think"><kbd>👁️&nbsp;See&nbsp;it&nbsp;think</kbd></a>
<a href="#-learn-it-in-one-pass"><kbd>📥&nbsp;Learn&nbsp;it&nbsp;in&nbsp;one&nbsp;pass</kbd></a>
<a href="#-where-it-matters"><kbd>🎯&nbsp;Where&nbsp;it&nbsp;matters</kbd></a>
<a href="#-try-it--one-file-zero-setup"><kbd>🚀&nbsp;Try&nbsp;it</kbd></a>
<a href="#-research-it--one-skill"><kbd>🔬&nbsp;Research&nbsp;it</kbd></a>
<a href="#-learn-more"><kbd>📚&nbsp;Learn&nbsp;more</kbd></a>

</div>

<table>
<tr>
<td>

> [!IMPORTANT]
> **© Sema is not a large language model.** Today's LLMs compress the world into
> opaque floating-point weights and answer by sampling from them. Sema does the
> opposite: it **keeps your knowledge as knowledge** — content-addressed,
> inspectable, exact — and _reasons_ over it on demand.
>
> 🔹 The store **is** the model.<br> 🔹 What it knows, you can **read**.<br> 🔹
> Why it answered, you can **trace**.

</td>
</tr>
</table>

<h3 align="center">The difference is not a matter of degree.</h3>

<table>
<tr>
<td>

A trained model's meanings are real, but nothing in it records where they came
from — provenance is diffused across an entire training run rather than kept.
Sema's meanings are assembled from **enumerable events**, and the record is the
mechanism: for any concept it holds, you can list what taught it, and in what
role.

</td>
</tr>
</table>

<table>
<tr>
<td>

> [!NOTE]
> Formally, Sema is a **non-parametric, instance-based reasoning system**: a
> **Vector Symbolic Architecture** (_Plate 1995; Kanerva 2009_) over a
> **content-addressable memory**, with inference by **weighted automated
> deduction** (_Knuth 1977; Felzenszwalb & McAllester 2007_). Each term is
> grounded in [docs/INDEX.md](docs/INDEX.md).

</td>
</tr>
</table>

<table>
<tr>
<td>

> [!IMPORTANT]
> This project has no ideological motivation. It is simply an expression of my
> dedication to what I love doing and have studied throughout my life. Its
> purpose is neither to benefit nor to harm any side. Should it ever become
> viable, the purpose for which it is used will be up to those who use it.

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ It chooses how to think</h2>

<h3 align="center">A question can be answered in more than one way, and the ways are not interchangeable.</h3>

<p align="center">Sema holds several, lets them compete, and takes the one that leaves the least of your question unaccounted for.</p>

<div align="center">

|     | What Sema claims about your question                                               |
| :-: | :--------------------------------------------------------------------------------- |
| 🔷  | _"I can build this answer out of pieces I already know."_                          |
| 🔷  | _"You've woven two things I know — let me carry structure between them."_          |
| 🔷  | _"You gave me two conditions; the answer is where they meet."_                     |
| 🔷  | _"I've seen this shape of question before — let me read yours the same way."_      |
| 🔷  | _"You've begun something I know the whole of."_                                    |
| 🔷  | _"Part of this answer is **your** words, in a place my memory keeps open."_        |
| 🔷  | _"The nearest thing I hold is this — and I'm telling you it's near, not derived."_ |
|  ◇  | **_"Nothing I hold bears on this."_**                                              |

</div>

```mermaid
---
config:
  flowchart:
    nodeSpacing: 18
    rankSpacing: 38
    diagramPadding: 8
    wrappingWidth: 400
---
flowchart TB
  Q(["your question"])
  W("every route prices its own answer")
  R1(("route"))
  R2(("route"))
  R3(("route"))
  R4(("route"))
  P("one price, one question:<br><i>#quot;how much of what you asked did<br>this route fail to account for?#quot;</i>")
  A(["<b>the lightest answer wins</b><br>— and arrives tagged with<br>the route that produced it"])
  Q q@--> W
  W a1@--- R1
  W a2@--- R2
  W a3@--- R3
  W a4@--- R4
  R1 b1@--> P
  R2 b2@--> P
  R3 b3@--> P
  R4 b4@--> P
  P w@==> A
  q@{ animation: slow }
  a1@{ animation: slow }
  a2@{ animation: slow }
  a3@{ animation: slow }
  a4@{ animation: slow }
  b1@{ animation: slow }
  b2@{ animation: slow }
  b3@{ animation: slow }
  b4@{ animation: slow }
  w@{ animation: fast }
  classDef ask fill:#0969da33,stroke:#0969da,stroke-width:2px
  classDef way fill:#8250df33,stroke:#8250df,stroke-width:2px
  classDef price fill:#bf870033,stroke:#bf8700,stroke-width:2px
  classDef win fill:#1a7f3733,stroke:#1a7f37,stroke-width:3px
  linkStyle default stroke:#8b949e,stroke-width:2px
  linkStyle 9 stroke:#1a7f37,stroke-width:4px
  class Q ask
  class W,R1,R2,R3,R4 way
  class P price
  class A win
```

<table>
<tr>
<td>

Because the price is _unexplained question_ — not speed, not confidence — the
winner is the route that accounts for most of what you actually asked, rather
than the one most eager to answer. It is also why the last line of that table is
a legitimate outcome and not a failure: when no route can account for what you
asked, **silence is a first-class answer.**

</td>
</tr>
</table>

<table align="center">
<tr>
<td align="center">
<br>
🔹&nbsp;🔷&nbsp;🔹<br><br>
<b>A system that must always produce something will always, eventually, produce fiction.</b>
<br><br>
</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Why Sema</h2>

<table>
<tr>
<td align="center" valign="top"><h3>🧩</h3></td>
<td valign="top">

### Symbolic, not statistical

Everything stored carries a vector for what it is _made of_; anything that takes
part in a fact carries a second for the **company it keeps**. The first makes
<kbd>colour</kbd> close to <kbd>colours</kbd>; the second makes
<kbd>colour</kbd> close to <kbd>hue</kbd>, two words whose spellings have
nothing to do with each other. Meaning here is assembled and readable, not
smeared across a weight matrix.

</td>
</tr>
<tr>
<td align="center" valign="top"><h3>🔍</h3></td>
<td valign="top">

### Fully auditable

Every answer is a **derivation** over explicit facts. No black box. Trace any
output back to the exact deposits that produced it — a hard requirement for
regulated, high-stakes, and safety-critical deployments.

</td>
</tr>
<tr>
<td align="center" valign="top"><h3>♻️</h3></td>
<td valign="top">

### Deterministic & reproducible

<kbd>Same&nbsp;seed</kbd> + <kbd>same&nbsp;bytes</kbd> → **identical result,
every time.** No temperature, no sampling, no drift between runs.
Reproducibility is a property of the architecture, not a flag you toggle.

</td>
</tr>
<tr>
<td align="center" valign="top"><h3>📐</h3></td>
<td valign="top">

### Nothing tuned

**No threshold is a chosen number.** Every bar the system decides on is derived
from the representation's own geometry — its dimension, its perception window,
how much it has learned. Nothing was fitted to a benchmark, so there is no dev
set to overfit and no calibration that silently expires when your data stops
resembling someone else's.

</td>
</tr>
<tr>
<td align="center" valign="top"><h3>⚡</h3></td>
<td valign="top">

### Instant training

Training **is** depositing — one pass, no epochs, no gradient descent, no
fine-tuning jobs. Teach it a fact and it knows the fact. Now.

</td>
</tr>
<tr>
<td align="center" valign="top"><h3>🔒</h3></td>
<td valign="top">

### Total data sovereignty

Runs entirely on **your** hardware. No API calls, no telemetry, no weights to
leak. Everything a trained mind knows lives in a few files on your disk.

</td>
</tr>
</table>

<table>
<tr>
<td>

> [!TIP]
>
> ```diff
> - No GPU.
> - No cluster.
> - No cloud bill.
> ```
>
> Sema runs on an ordinary CPU, because it never multiplies a weight matrix — it
> walks a graph. Its resident memory is capped by configuration rather than by
> how much it has learned, so a large store does not become a large machine. The
> economics of deploying intelligence change completely.

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ See it think</h2>

<h3 align="center">Give Sema four plain notes — the way you'd jot them down — then ask things no note answers.</h3>

<table>
<tr>
<td>

From three worked examples it learns the _shape_ of "X was painted by Y", lifts
the painter out of a sentence it has **never seen**, and — in the same pass —
reasons onward to a separate fact about that painter.

</td>
</tr>
</table>

<table align="center">
<tr>
<td align="center">
<br>
🔹&nbsp;🔷&nbsp;🔹<br><br>
<b>The reply contains no word from the question: it is retrieval, generalization, and reasoning composing as a single act.</b>
<br><br>
</td>
</tr>
</table>

```mermaid
---
config:
  flowchart:
    nodeSpacing: 18
    rankSpacing: 38
    diagramPadding: 8
    wrappingWidth: 400
---
flowchart TB
  E("The Mona Lisa was painted by <b>Leonardo da Vinci</b>.<br>The Starry Night was painted by <b>Vincent van Gogh</b>.<br>The Night Watch was painted by <b>Rembrandt van Rijn</b>.")
  S("<i>learns the shape</i><br>X was painted by <b>Y</b>")
  Q(["The Weeping Woman<br>was painted by<br><b>Pablo Picasso</b>."])
  Y("<i>lifts the painter out</i><br><b>Pablo Picasso</b>")
  A(["<i>reasons onward</i><br>Pablo Picasso co-founded<br>the Cubist movement"])
  E e@--> S
  S s@--> Y
  Q q@--> Y
  Y w@==> A
  e@{ animation: slow }
  s@{ animation: slow }
  q@{ animation: slow }
  w@{ animation: fast }
  classDef ask fill:#0969da33,stroke:#0969da,stroke-width:2px
  classDef way fill:#8250df33,stroke:#8250df,stroke-width:2px
  classDef price fill:#bf870033,stroke:#bf8700,stroke-width:2px
  classDef win fill:#1a7f3733,stroke:#1a7f37,stroke-width:3px
  linkStyle default stroke:#8b949e,stroke-width:2px
  linkStyle 3 stroke:#1a7f37,stroke-width:4px
  class Q ask
  class E way
  class S,Y price
  class A win
```

```ts
// demo.ts — one short session that drives the WHOLE pipeline from one memory.
//
// We give Sema a handful of plain notes, then ask things that no single note
// answers. The headline query is the third one: from three worked examples Sema
// learns the shape of "X was painted by Y", lifts the painter out of a sentence
// it has NEVER seen, and then — in the same pass — reasons forward to a separate
// fact about that painter. The reply contains no word from the question. That is
// retrieval, generalization, and reasoning composing as a single act, with every
// step traceable back to the notes behind it.

import { Mind } from "../src/index.js";
import { SQliteStore } from "../src/store-sqlite.js";

async function main(): Promise<void> {
  const mind = new Mind({ store: new SQliteStore({ path: ":memory:" }) });
  const ask = async (q: string) => (await mind.respondText(q)).trim();

  // ── Jot down what we know. Each line is just (context → what follows). ──
  await mind.ingest([
    // One relation, shown three times — a pattern taught purely by example:
    ["The Mona Lisa was painted by Leonardo da Vinci.", "Leonardo da Vinci"],
    ["The Starry Night was painted by Vincent van Gogh.", "Vincent van Gogh"],
    [
      "The Night Watch was painted by Rembrandt van Rijn.",
      "Rembrandt van Rijn",
    ],
    // One stray fact, keyed on a name none of the examples mention:
    ["Pablo Picasso", "Pablo Picasso co-founded the Cubist movement"],
  ]);

  // 1) GENERALIZE — apply the learned pattern to an unseen sentence and read out
  //    the painter. "Pablo Picasso" was never given as an answer; Sema locates it
  //    by analogy to the three examples.
  console.log(await ask("The Weeping Woman was painted by Pablo Picasso."));
  // → "Pablo Picasso co-founded the Cubist movement"
  //   …and, having found the painter, it KEEPS GOING: the name bridges into the
  //   one fact it holds about him. The answer appears in no word of the question.

  // 2) COMPUTE — exact arithmetic, grounded right where the notes go silent.
  console.log(await ask("a museum charges 12*4 for a family ticket"));
  // → "48"

  await mind.store.close();
}

main();
```

```console
$ npm run demo
Pablo Picasso co-founded the Cubist movement
48
```

<table>
<tr>
<td>

> [!NOTE]
> This is **[example/demo.ts](example/demo.ts)**, verbatim — run it yourself
> with `npm run demo`.
>
> 🔹 **Look closely at the first answer:** the question names a painting Sema
> was never shown and asks nothing explicit, yet the reply is a fact about
> Picasso that appears **nowhere** in the question. Sema generalized "_painted
> by_" from three examples to recognize _Pablo Picasso_ as the answer slot, then
> followed that name to the one thing it knows about him — retrieval, an
> analogy, and a reasoning hop, in one query.
>
> 🔹 **The second answer is exact**, not a plausible-looking guess.
>
> 🔹 **Every step traces back** to the four notes above.

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Learn it in one pass</h2>

<h3 align="center">There is no training phase distinct from using it.</h3>

<p align="center"><b>Depositing <i>is</i> learning</b>, and a fact is available the instant it lands.</p>

<div align="center">

<table>
<tr>
<td align="center">📥</td>
<td><b>To teach it</b><br>Hand it the fact. One pass. No epochs, no GPU, no fine-tuning window.</td>
</tr>
<tr>
<td align="center">✏️</td>
<td><b>To correct it</b><br>Deposit the correction — a write, not a retraining run. Nothing is erased; the evidence is weighed.</td>
</tr>
<tr>
<td align="center">🔁</td>
<td><b>To repeat it</b><br>Teaching the same thing twice creates nothing new — identity is content.</td>
</tr>
<tr>
<td align="center">📦</td>
<td><b>To scale it</b><br>Storage grows with <i>distinct</i> content, never with volume.</td>
</tr>
</table>

</div>

<table>
<tr>
<td>

> [!TIP]
> It does not learn by repetition and does not need an enormous corpus. What it
> needs is **coverage of fundamental patterns** — <kbd>conversation</kbd>,
> <kbd>logic</kbd>, <kbd>relationships</kbd>, <kbd>quantities</kbd> — not the
> same pattern ten thousand times. A small, well-chosen curriculum teaches it
> more than a scraped ocean.

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Where it matters</h2>

<h3 align="center">Not "faster than an LLM" —<br>possible where an LLM is not.</h3>

<p align="center">Each of these sectors is blocked by a requirement no sampled model can meet.</p>

<table>
<tr>
<th width="50%">⬡&nbsp; The blocker</th>
<th width="50%">⬢&nbsp; What Sema puts on the table</th>
</tr>
<tr>
<th colspan="2">🏥 Healthcare</th>
</tr>
<tr>
<td>⬡&nbsp; Patient data cannot leave; a recommendation must be explicable</td>
<td>⬢&nbsp; Runs in the building, cites the record behind every answer</td>
</tr>
<tr>
<th colspan="2">🏦 Finance & credit</th>
</tr>
<tr>
<td>⬡&nbsp; An adverse decision must be justified, and reproduced on demand</td>
<td>⬢&nbsp; The same inputs give the same decision, with the reasoning attached</td>
</tr>
<tr>
<th colspan="2">⚖️ Legal & compliance</th>
</tr>
<tr>
<td>⬡&nbsp; A cited authority that does not exist is a career-ending event</td>
<td>⬢&nbsp; Nothing is invented: every answer is a derivation over what was deposited</td>
</tr>
<tr>
<th colspan="2">🛡️ Defense & intelligence</th>
</tr>
<tr>
<td>⬡&nbsp; Air-gapped, no external inference, no telemetry</td>
<td>⬢&nbsp; One binary, no network, no API key, no weights to exfiltrate</td>
</tr>
<tr>
<th colspan="2">🏭 Industrial & safety</th>
</tr>
<tr>
<td>⬡&nbsp; Certification requires deterministic, auditable behaviour</td>
<td>⬢&nbsp; Determinism is architectural, and every answer is a replayable derivation</td>
</tr>
<tr>
<th colspan="2">🏛️ Public sector</th>
</tr>
<tr>
<td>⬡&nbsp; Decisions about citizens must be contestable</td>
<td>⬢&nbsp; A citizen can be shown exactly which rules and records produced the outcome</td>
</tr>
<tr>
<th colspan="2">🛰️ Edge & robotics</th>
</tr>
<tr>
<td>⬡&nbsp; No datacenter, tight power budget, knowledge changes in the field</td>
<td>⬢&nbsp; CPU-only, memory capped by configuration; new knowledge is a write, not a build</td>
</tr>
</table>

<table>
<tr>
<td>

> [!NOTE]
> The common thread: these are settings where **"I don't know" is worth more
> than a confident guess** — and where a wrong answer is not an inconvenience
> but a liability. Sema is built to say it.

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Try it — one file, zero setup</h2>

<h3 align="center">A self-contained app that opens a web chat with Sema.</h3>

<table align="center">
<tr>
<td>

```diff
+ Download, run, start talking
- no install
- no runtime
- no API key
```

</td>
</tr>
</table>

<div align="center">

<table>
<tr>
<th colspan="3">Your machine</th>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<h3>🪟<br>Windows</h3>
<p><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-windows-x64.exe?download=true">⬇️ Download · 85 MB</a></b></p>
</td>
<td align="center" valign="top" width="33%">
<h3>🍎<br>Mac</h3>
<p><kbd>M1–M4</kbd><br><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-macos-arm64?download=true">⬇️ Download · 73 MB</a></b></p>
<p><kbd>Intel</kbd><br><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-macos-x64?download=true">⬇️ Download · 85 MB</a></b></p>
</td>
<td align="center" valign="top" width="33%">
<h3>🐧<br>Linux</h3>
<p><kbd>Intel/AMD</kbd><br><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-linux-x64?download=true">⬇️ Download · 113 MB</a></b></p>
<p><kbd>ARM</kbd><br><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-linux-arm64?download=true">⬇️ Download · 114 MB</a></b></p>
</td>
</tr>
</table>

</div>

<table>
<tr>
<td>

> [!TIP]
> Not sure which Mac you have? Anything sold from 2020 onward is almost
> certainly **M1–M4**. On Linux, if you're on a regular desktop or server, pick
> **Intel/AMD**; **ARM** is for boards like the Raspberry Pi and ARM cloud
> instances. All builds are browsable at
> [🤗 sema-binary-examples](https://huggingface.co/buckets/hviana/sema-binary-examples).

</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Research it — one skill</h2>

<table>
<tr>
<td>

> [!TIP]
> **[`start-research`](.agents/skills/start-research)** pulls the trained memory
> into `data/`, builds a fast harness and a gate harness over it, then loops
> <kbd>💡&nbsp;brainstorm</kbd> → <kbd>🧪&nbsp;hypothesis</kbd> →
> <kbd>🌳&nbsp;Arbor</kbd> →
> <kbd>📏&nbsp;measure</kbd> — admitting a change only when it clears
> [every gate](docs/harness/gates.md) and Sema's quality criteria.

</td>
</tr>
</table>

The skills are versioned in `.agents/skills/`; your `.claude/` stays yours. Link
them in, once:

```bash
mkdir -p .claude/skills &&
  for s in .agents/skills/*/; do
    ln -sfn "../../${s%/}" ".claude/skills/$(basename "$s")"
  done
```

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<h2 align="center">✦ Learn more</h2>

<table>
<tr>
<th></th>
<th align="left">Document · What's inside</th>
</tr>
<tr>
<td align="center">📘</td>
<td><b><a href="docs/INDEX.md">docs/INDEX.md</a></b><br>Architecture docs: single-system laws (docs/architecture/), mechanisms, invariants, and harness gates — the entry point for theory and implementation.</td>
</tr>
<tr>
<td align="center">🛠️</td>
<td><b><a href="AGENTS.md">AGENTS.md</a></b><br>The development manual: repo layout, build/test, internals, invariants, and recipes for extending the system.</td>
</tr>
<tr>
<td align="center">🎓</td>
<td><b><a href="CITATION.cff">CITATION.cff</a></b><br>How to cite Sema in academic work.</td>
</tr>
<tr>
<td align="center">⚖️</td>
<td><b><a href="LICENSE.md">LICENSE.md</a></b><br>PolyForm Noncommercial License 1.0.0.</td>
</tr>
<tr>
<td align="center">📚</td>
<td><b><a href="DATASETS.md">DATASETS.md</a></b><br>Training corpora: provenance, per-corpus attribution, and how a trained memory file is licensed.</td>
</tr>
<tr>
<td align="center">💼</td>
<td><b><a href="COMMERCIAL-LICENSE.md">COMMERCIAL-LICENSE.md</a></b><br>Commercial licensing terms and contact.</td>
</tr>
<tr>
<td align="center">🤗</td>
<td><b><a href="https://huggingface.co/buckets/hviana/sema-trained-v1">Trained examples</a></b><br>Pre-trained memory files you can download and use directly.</td>
</tr>
<tr>
<td align="center">💿</td>
<td><b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples">Binary examples</a></b><br>Ready-to-run web chat apps for Windows, Mac, and Linux — one file, no install.</td>
</tr>
</table>

<br>

<p align="center">🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹</p>

<div align="center">

## ⚖️ Licensing & compliance — please read

</div>

<table>
<tr>
<td>

> [!WARNING]
> **Sema is the product of serious, sustained research — and it is protected.**
> It is released under the **PolyForm Noncommercial License 1.0.0**. Personal
> study, academic research, experimentation, and use by noncommercial
> organizations are welcome and explicitly permitted.

</td>
</tr>
</table>

<table>
<tr>
<td>

> [!CAUTION]
> **Commercial use requires a separate paid license.** This includes — but is
> not limited to —
>
> - use by a company;
> - use to provide paid services or serve clients;
> - use inside a SaaS, hosted product, or any revenue-generating platform;
> - and use to reduce business costs or support business operations.
>
> Operating Sema commercially (artifacts and algorithmic logic) without a
> license is a violation of its terms. See
> **[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)** to obtain one, and
> **[TRADEMARKS.md](TRADEMARKS.md)** — the **Sema** name, logos, and brand are
> _not_ covered by the source license.

</td>
</tr>
</table>

<table>
<tr>
<td>

> [!NOTE]
> **Trained memory files are licensed in two layers.** Sema is non-parametric,
> so a trained store retains its training text verbatim — it is a database that
> contains its corpora, not a weight file.
>
> 🔹 The **engine** (algorithms, geometry, deduction, indexes, formats, and all
> code) is under PolyForm Noncommercial with a separate commercial license.
>
> 🔹 The **corpus content inside a store** stays under each corpus's own
> upstream license, and Sema's license is not extended over it.
>
> 🔹 If you distribute a store, ship **[DATASETS.md](DATASETS.md)** with it — it
> carries the attribution and modification statement those licenses require.

</td>
</tr>
</table>

<div align="center">

<table align="center">
<tr>
<td align="center">
<br>
🔹&nbsp;🔷&nbsp;🔹<br><br>
<b>Respecting these terms funds the research that makes work like this possible.</b><br>If Sema creates value for your business, license it — and help keep independent, weight-free AI research alive.
<br><br>
</td>
</tr>
</table>

<table align="center">
<tr>
<th align="left">© Sema Author</th>
<td>Henrique Viana (creator).</td>
</tr>
<tr>
<th align="left">Academic purpose:</th>
<td><a href="mailto:hv5088@gmail.com">hv5088@gmail.com</a></td>
</tr>
<tr>
<th align="left">Commercial licensing:</th>
<td><a href="mailto:reis.marcelo@gmail.com">reis.marcelo@gmail.com</a></td>
</tr>
<tr>
<th align="left">© Sema Supporters</th>
<td>Marcelo Oliveira dos Reis</td>
</tr>
</table>

🔹&nbsp;🔹&nbsp;🔷&nbsp;🔹&nbsp;🔹

<a href="#the-mind-without-weights">⬆️</a>

</div>
