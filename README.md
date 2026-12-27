<div align="center">

<br>

<kbd>▒▒▒▒▒▒▒▒▒▒▒&nbsp;&nbsp;▒▒▒▒▒▒▒▒▒▒▒&nbsp;&nbsp;▒▒▒&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;▒▒▒&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;▒▒▒▒▒&nbsp;&nbsp;&nbsp;<br>▓▓▓▓▓▓▓▓▓▓▓&nbsp;&nbsp;▓▓▓▓▓▓▓▓▓▓▓&nbsp;&nbsp;▓▓▓▓&nbsp;&nbsp;&nbsp;▓▓▓▓&nbsp;&nbsp;&nbsp;&nbsp;▓▓▓▓▓▓▓&nbsp;&nbsp;<br>███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;█████&nbsp;█████&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;███&nbsp;<br>███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███████████&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███<br>███████████&nbsp;&nbsp;█████████&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;███&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███<br>███████████&nbsp;&nbsp;█████████&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;█&nbsp;&nbsp;███&nbsp;&nbsp;███████████<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███████████<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███<br>███████████&nbsp;&nbsp;███████████&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███<br>███████████&nbsp;&nbsp;███████████&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███&nbsp;&nbsp;███&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;███</kbd>

### The mind without weights.

**A reasoning engine grounded in a _vector-symbolic architecture_ and
_instance-based memory_ — not in billions of trained parameters.**

No weights. No gradients. No training loop. No neural network. No GPU.

`Deterministic` · `Auditable` · `CPU-only`

[![npm version](https://img.shields.io/npm/v/@hviana/sema.svg)](https://www.npmjs.com/package/@hviana/sema)

⬢ — ⬡ — ⬢ — ⬡ — ⬢

<a href="#-it-chooses-how-to-think"><kbd>&nbsp;It&nbsp;chooses&nbsp;how&nbsp;to&nbsp;think&nbsp;</kbd></a>
<a href="#-why-sema"><kbd>&nbsp;Why&nbsp;Sema&nbsp;</kbd></a>
<a href="#-see-it-think"><kbd>&nbsp;See&nbsp;it&nbsp;think&nbsp;</kbd></a>
<a href="#-learn-it-in-one-pass"><kbd>&nbsp;Learn&nbsp;it&nbsp;in&nbsp;one&nbsp;pass&nbsp;</kbd></a>
<br>
<a href="#-where-it-matters"><kbd>&nbsp;Where&nbsp;it&nbsp;matters&nbsp;</kbd></a>
<a href="#-try-it--one-file-zero-setup"><kbd>&nbsp;Try&nbsp;it&nbsp;</kbd></a>
<a href="#-research-it--one-skill"><kbd>&nbsp;Research&nbsp;it&nbsp;</kbd></a>
<a href="#-learn-more"><kbd>&nbsp;Learn&nbsp;more&nbsp;</kbd></a>

<br>

</div>

> [!IMPORTANT]
> **© Sema is not a large language model.** Today's LLMs compress the world into
> opaque floating-point weights and answer by sampling from them. Sema does the
> opposite: it **keeps your knowledge as knowledge** — content-addressed,
> inspectable, exact — and _reasons_ over it on demand. The store **is** the
> model. What it knows, you can read. Why it answered, you can trace.
>
> The difference is not a matter of degree. A trained model's meanings are real,
> but nothing in it records where they came from — provenance is diffused across
> an entire training run rather than kept. Sema's meanings are assembled from
> **enumerable events**, and the record is the mechanism: for any concept it
> holds, you can list what taught it, and in what role.
>
> Formally, Sema is a **non-parametric, instance-based reasoning system**: a
> Vector Symbolic Architecture (Plate 1995; Kanerva 2009) over a
> content-addressable memory, with inference by weighted automated deduction
> (Knuth 1977; Felzenszwalb & McAllester 2007). Each term is grounded in
> [docs/INDEX.md](docs/INDEX.md).

<br>

> [!IMPORTANT]
> This project has no ideological motivation. It is simply an expression of my
> dedication to what I love doing and have studied throughout my life. Its
> purpose is neither to benefit nor to harm any side. Should it ever become
> viable, the purpose for which it is used will be up to those who use it.

<br>

## ✦ It chooses how to think

A question can be answered in more than one way, and the ways are not
interchangeable. Sema holds several, lets them compete, and takes the one that
leaves the least of your question unaccounted for.

<div align="center">

<table>
<tr>
<th colspan="2">What Sema claims about your question</th>
</tr>
<tr></tr>
<tr>
<td width="50%" align="center">⬢<br><i>"I can build this answer out of pieces I already know."</i></td>
<td width="50%" align="center">⬢<br><i>"You've woven two things I know — let me carry structure between them."</i></td>
</tr>
<tr></tr>
<tr>
<td width="50%" align="center">⬢<br><i>"You gave me two conditions; the answer is where they meet."</i></td>
<td width="50%" align="center">⬢<br><i>"I've seen this shape of question before — let me read yours the same way."</i></td>
</tr>
<tr></tr>
<tr>
<td width="50%" align="center">⬢<br><i>"You've begun something I know the whole of."</i></td>
<td width="50%" align="center">⬢<br><i>"Part of this answer is <b>your</b> words, in a place my memory keeps open."</i></td>
</tr>
<tr></tr>
<tr>
<td colspan="2" align="center">⬢<br><i>"The nearest thing I hold is this — and I'm telling you it's near, not derived."</i></td>
</tr>
<tr></tr>
<tr>
<td colspan="2" align="center">⬡<br><b><i>"Nothing I hold bears on this."</i></b></td>
</tr>
</table>

</div>

```mermaid
---
config:
  flowchart:
    diagramPadding: 8
    wrappingWidth: 440
---
flowchart TB
  Q(["your question"])
  W("every route prices its own answer")
  R1("route")
  R2("route")
  R3("route")
  R4("route")
  P{{"one price, one question:<br><i>&quot;how much of what you asked<br>did this route fail to account for?&quot;</i>&nbsp;"}}
  A(["<b>the lightest answer wins</b> — and arrives<br>tagged with the route that produced it"])
  Q q@--> W
  W r1@--- R1
  W r2@--- R2
  W r3@--- R3
  W r4@--- R4
  R1 a@--> P
  R2 b@--> P
  R3 c@--> P
  R4 d@--> P
  P w@==> A
  q@{ animation: slow }
  a@{ animation: slow }
  b@{ animation: slow }
  c@{ animation: slow }
  d@{ animation: slow }
  r1@{ animation: slow }
  r2@{ animation: slow }
  r3@{ animation: slow }
  r4@{ animation: slow }
  w@{ animation: fast }
  classDef ask fill:#0969da26,stroke:#0969da,stroke-width:2px
  classDef way fill:#8250df26,stroke:#8250df,stroke-width:2px
  classDef price fill:#bf870026,stroke:#bf8700,stroke-width:2px
  classDef win fill:#1a7f3726,stroke:#1a7f37,stroke-width:2px
  linkStyle default stroke:#8b949e,stroke-width:2px
  linkStyle 9 stroke:#1a7f37,stroke-width:4px
  class Q ask
  class R1,R2,R3,R4 way
  class P price
  class A win
  style W fill:#8250df0d,stroke:#8250df,stroke-dasharray:4 4
```

Because the price is _unexplained question_ — not speed, not confidence — the
winner is the route that accounts for most of what you actually asked, rather
than the one most eager to answer. It is also why the last line of that table is
a legitimate outcome and not a failure: when no route can account for what you
asked, **silence is a first-class answer.** A system that must always produce
something will always, eventually, produce fiction.

<br>

## ✦ Why Sema

<table>
<tr>
<td width="50%" valign="top">

### 🧩 Symbolic, not statistical

Everything stored carries a vector for what it is _made of_; anything that takes
part in a fact carries a second for the **company it keeps**. The first makes
_colour_ close to _colours_; the second makes _colour_ close to _hue_, two words
whose spellings have nothing to do with each other. Meaning here is assembled
and readable, not smeared across a weight matrix.

</td>
<td width="50%" valign="top">

### 🔍 Fully auditable

Every answer is a **derivation** over explicit facts. No black box. Trace any
output back to the exact deposits that produced it — a hard requirement for
regulated, high-stakes, and safety-critical deployments.

</td>
</tr>
<tr></tr>
<tr>
<td width="50%" valign="top">

### ♻️ Deterministic & reproducible

Same seed + same bytes → **identical result, every time.** No temperature, no
sampling, no drift between runs. Reproducibility is a property of the
architecture, not a flag you toggle.

</td>
<td width="50%" valign="top">

### 📐 Nothing tuned

**No threshold is a chosen number.** Every bar the system decides on is derived
from the representation's own geometry — its dimension, its perception window,
how much it has learned. Nothing was fitted to a benchmark, so there is no dev
set to overfit and no calibration that silently expires when your data stops
resembling someone else's.

</td>
</tr>
<tr></tr>
<tr>
<td width="50%" valign="top">

### ⚡ Instant training

Training **is** depositing — one pass, no epochs, no gradient descent, no
fine-tuning jobs. Teach it a fact and it knows the fact. Now.

</td>
<td width="50%" valign="top">

### 🔒 Total data sovereignty

Runs entirely on **your** hardware. No API calls, no telemetry, no weights to
leak. Everything a trained mind knows lives in a few files on your disk.

</td>
</tr>
</table>

> [!TIP]
> **No GPU. No cluster. No cloud bill.** Sema runs on an ordinary CPU, because
> it never multiplies a weight matrix — it walks a graph. Its resident memory is
> capped by configuration rather than by how much it has learned, so a large
> store does not become a large machine. The economics of deploying intelligence
> change completely.

<br>

## ✦ See it think

Give Sema four plain notes — the way you'd jot them down — then ask things **no
note answers**. From three worked examples it learns the _shape_ of "X was
painted by Y", lifts the painter out of a sentence it has **never seen**, and —
in the same pass — reasons onward to a separate fact about that painter. The
reply contains no word from the question: it is **retrieval, generalization, and
reasoning composing as a single act**.

```mermaid
---
config:
  flowchart:
    diagramPadding: 8
    wrappingWidth: 440
---
flowchart TB
  E("The Mona Lisa was painted by <b>Leonardo da Vinci</b>.<br>The Starry Night was painted by <b>Vincent van Gogh</b>.<br>The Night Watch was painted by <b>Rembrandt van Rijn</b>.")
  S{{"<i>learns the shape</i><br>X was painted by <b>Y</b>"}}
  Q(["The Weeping Woman was<br>painted by <b>Pablo Picasso</b>."])
  Y("<i>lifts the painter out</i><br><b>Pablo Picasso</b>")
  A(["<i>reasons onward</i><br>Pablo Picasso co-founded the Cubist movement"])
  E e@--> S
  S s@--> Y
  Q q@--> Y
  Y y@==> A
  e@{ animation: slow }
  s@{ animation: slow }
  q@{ animation: slow }
  y@{ animation: fast }
  classDef ask fill:#0969da26,stroke:#0969da,stroke-width:2px
  classDef way fill:#8250df26,stroke:#8250df,stroke-width:2px
  classDef price fill:#bf870026,stroke:#bf8700,stroke-width:2px
  classDef win fill:#1a7f3726,stroke:#1a7f37,stroke-width:2px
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

```text
Pablo Picasso co-founded the Cubist movement
48
```

> [!NOTE]
> This is **[example/demo.ts](example/demo.ts)**, verbatim — run it yourself
> with `npm run demo`. Look closely at the first answer: the question names a
> painting Sema was never shown and asks nothing explicit, yet the reply is a
> fact about Picasso that appears **nowhere** in the question. Sema generalized
> "_painted by_" from three examples to recognize _Pablo Picasso_ as the answer
> slot, then followed that name to the one thing it knows about him — retrieval,
> an analogy, and a reasoning hop, in one query. The second answer is exact, not
> a plausible-looking guess. Every step traces back to the four notes above.

<br>

## ✦ Learn it in one pass

There is no training phase distinct from using it. **Depositing _is_ learning**,
and a fact is available the instant it lands.

<div align="center">

<table>
<tr>
<td nowrap>📥&nbsp;<b>To&nbsp;teach&nbsp;it</b></td>
<td>Hand it the fact. One pass. No epochs, no GPU, no fine-tuning window.</td>
</tr>
<tr>
<td nowrap>✏️&nbsp;<b>To&nbsp;correct&nbsp;it</b></td>
<td>Deposit the correction — a write, not a retraining run. Nothing is erased; the evidence is weighed.</td>
</tr>
<tr>
<td nowrap>🔁&nbsp;<b>To&nbsp;repeat&nbsp;it</b></td>
<td>Teaching the same thing twice creates nothing new — identity is content.</td>
</tr>
<tr>
<td nowrap>📦&nbsp;<b>To&nbsp;scale&nbsp;it</b></td>
<td>Storage grows with <i>distinct</i> content, never with volume.</td>
</tr>
</table>

</div>

> [!TIP]
> It does not learn by repetition and does not need an enormous corpus. What it
> needs is **coverage of fundamental patterns** — conversation, logic,
> relationships, quantities — not the same pattern ten thousand times. A small,
> well-chosen curriculum teaches it more than a scraped ocean.

<br>

## ✦ Where it matters

Not "faster than an LLM" — **possible where an LLM is not.** Each of these
sectors is blocked by a requirement no sampled model can meet.

| Sector                             | ⬡ The blocker                                                     | ⬢ What Sema puts on the table                                                   |
| :--------------------------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| 🏥&nbsp;**Healthcare**             | Patient data cannot leave; a recommendation must be explicable    | Runs in the building, cites the record behind every answer                      |
| 🏦&nbsp;**Finance & credit**       | An adverse decision must be justified, and reproduced on demand   | The same inputs give the same decision, with the reasoning attached             |
| ⚖️&nbsp;**Legal & compliance**     | A cited authority that does not exist is a career-ending event    | Nothing is invented: every answer is a derivation over what was deposited       |
| 🛡️&nbsp;**Defense & intelligence** | Air-gapped, no external inference, no telemetry                   | One binary, no network, no API key, no weights to exfiltrate                    |
| 🏭&nbsp;**Industrial & safety**    | Certification requires deterministic, auditable behaviour         | Determinism is architectural, and every answer is a replayable derivation       |
| 🏛️&nbsp;**Public sector**          | Decisions about citizens must be contestable                      | A citizen can be shown exactly which rules and records produced the outcome     |
| 🛰️&nbsp;**Edge & robotics**        | No datacenter, tight power budget, knowledge changes in the field | CPU-only, memory capped by configuration; new knowledge is a write, not a build |

> [!NOTE]
> The common thread: these are settings where **"I don't know" is worth more
> than a confident guess** — and where a wrong answer is not an inconvenience
> but a liability. Sema is built to say it.

<br>

## ✦ Try it — one file, zero setup

A **self-contained app** that opens a **web chat with Sema**. Download, run,
start talking — no install, no runtime, no API key.

<div align="center">

<table>
<tr>
<th colspan="3">Your machine</th>
</tr>
<tr></tr>
<tr>
<td align="center" valign="top" width="33%">
<h3>🪟<br>Windows</h3>
<p><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-windows-x64.exe?download=true"><kbd>&nbsp;Download · 85 MB&nbsp;</kbd></a></p>
</td>
<td align="center" valign="top" width="33%">
<h3>🍎<br>Mac</h3>
<p><b>M1–M4</b><br><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-macos-arm64?download=true"><kbd>&nbsp;Download · 73 MB&nbsp;</kbd></a></p>
<p><b>Intel</b><br><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-macos-x64?download=true"><kbd>&nbsp;Download · 85 MB&nbsp;</kbd></a></p>
</td>
<td align="center" valign="top" width="33%">
<h3>🐧<br>Linux</h3>
<p><b>Intel/AMD</b><br><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-linux-x64?download=true"><kbd>&nbsp;Download · 113 MB&nbsp;</kbd></a></p>
<p><b>ARM</b><br><a href="https://huggingface.co/buckets/hviana/sema-binary-examples/resolve/sema-demo-linux-arm64?download=true"><kbd>&nbsp;Download · 114 MB&nbsp;</kbd></a></p>
</td>
</tr>
</table>

</div>

> [!TIP]
> Not sure which Mac you have? Anything sold from 2020 onward is almost
> certainly **M1–M4**. On Linux, if you're on a regular desktop or server, pick
> **Intel/AMD**; **ARM** is for boards like the Raspberry Pi and ARM cloud
> instances. All builds are browsable at
> [🤗 sema-binary-examples](https://huggingface.co/buckets/hviana/sema-binary-examples).

<br>

## ✦ Research it — one skill

> [!TIP]
> **[`start-research`](.agents/skills/start-research)** pulls the trained memory
> into `data/`, builds a fast harness and a gate harness over it, then loops
> _brainstorm → hypothesis → Arbor → measure_ — admitting a change only when it
> clears [every gate](docs/harness/gates.md) and Sema's quality criteria.

```mermaid
---
config:
  flowchart:
    diagramPadding: 8
    wrappingWidth: 440
---
flowchart LR
  B("brainstorm") b@--> H("hypothesis") h@--> R("Arbor") a@--> M("measure")
  M m@--> B
  M g@==> G(["every gate"])
  b@{ animation: slow }
  h@{ animation: slow }
  a@{ animation: slow }
  m@{ animation: slow }
  g@{ animation: fast }
  classDef ask fill:#0969da26,stroke:#0969da,stroke-width:2px
  classDef way fill:#8250df26,stroke:#8250df,stroke-width:2px
  classDef price fill:#bf870026,stroke:#bf8700,stroke-width:2px
  classDef win fill:#1a7f3726,stroke:#1a7f37,stroke-width:2px
  linkStyle default stroke:#8b949e,stroke-width:2px
  linkStyle 4 stroke:#1a7f37,stroke-width:4px
  class B ask
  class H,R way
  class M price
  class G win
```

The skills are versioned in `.agents/skills/`; your `.claude/` stays yours. Link
them in, once:

```bash
mkdir -p .claude/skills &&
  for s in .agents/skills/*/; do
    ln -sfn "../../${s%/}" ".claude/skills/$(basename "$s")";
  done
```

<br>

## ✦ Learn more

<table>
<tr>
<th width="35%" align="left">Document</th>
<th align="left">What's inside</th>
</tr>
<tr>
<td>📘&nbsp;<b><a href="docs/INDEX.md">docs/INDEX.md</a></b></td>
<td>Architecture docs: single-system laws (docs/architecture/), mechanisms, invariants, and harness gates — the entry point for theory and implementation.</td>
</tr>
<tr>
<td>🛠️&nbsp;<b><a href="AGENTS.md">AGENTS.md</a></b></td>
<td>The development manual: repo layout, build/test, internals, invariants, and recipes for extending the system.</td>
</tr>
<tr>
<td>🎓&nbsp;<b><a href="CITATION.cff">CITATION.cff</a></b></td>
<td>How to cite Sema in academic work.</td>
</tr>
<tr>
<td>⚖️&nbsp;<b><a href="LICENSE.md">LICENSE.md</a></b></td>
<td>PolyForm Noncommercial License 1.0.0.</td>
</tr>
<tr>
<td>📚&nbsp;<b><a href="DATASETS.md">DATASETS.md</a></b></td>
<td>Training corpora: provenance, per-corpus attribution, and how a trained memory file is licensed.</td>
</tr>
<tr>
<td>💼&nbsp;<b><a href="COMMERCIAL-LICENSE.md">COMMERCIAL-LICENSE.md</a></b></td>
<td>Commercial licensing terms and contact.</td>
</tr>
<tr>
<td>🤗&nbsp;<b><a href="https://huggingface.co/buckets/hviana/sema-trained-v1">Trained examples</a></b></td>
<td>Pre-trained memory files you can download and use directly.</td>
</tr>
<tr>
<td>💿&nbsp;<b><a href="https://huggingface.co/buckets/hviana/sema-binary-examples">Binary examples</a></b></td>
<td>Ready-to-run web chat apps for Windows, Mac, and Linux — one file, no install.</td>
</tr>
</table>

<br>

<div align="center">

## ⚖️ Licensing & compliance — please read

</div>

> [!WARNING]
> **Sema is the product of serious, sustained research — and it is protected.**
> It is released under the **PolyForm Noncommercial License 1.0.0**. Personal
> study, academic research, experimentation, and use by noncommercial
> organizations are welcome and explicitly permitted.

> [!CAUTION]
> **Commercial use requires a separate paid license.** This includes — but is
> not limited to — use by a company; use to provide paid services or serve
> clients; use inside a SaaS, hosted product, or any revenue-generating
> platform; and use to reduce business costs or support business operations.
>
> Operating Sema commercially (artifacts and algorithmic logic) without a
> license is a violation of its terms. See
> **[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)** to obtain one, and
> **[TRADEMARKS.md](TRADEMARKS.md)** — the **Sema** name, logos, and brand are
> _not_ covered by the source license.

> [!NOTE]
> **Trained memory files are licensed in two layers.** Sema is non-parametric,
> so a trained store retains its training text verbatim — it is a database that
> contains its corpora, not a weight file. The **engine** (algorithms, geometry,
> deduction, indexes, formats, and all code) is under PolyForm Noncommercial
> with a separate commercial license. The **corpus content inside a store**
> stays under each corpus's own upstream license, and Sema's license is not
> extended over it. If you distribute a store, ship
> **[DATASETS.md](DATASETS.md)** with it — it carries the attribution and
> modification statement those licenses require.

<div align="center">

**Respecting these terms funds the research that makes work like this
possible.** If Sema creates value for your business, license it — and help keep
independent, weight-free AI research alive.

**© Sema Author** — Henrique Viana (creator).

<table>
<tr>
<td width="50%" align="center">

### Academic purpose:

<a href="mailto:hv5088@gmail.com"><kbd><b>hv5088@gmail.com</b></kbd></a>

</td>
<td width="50%" align="center">

### Commercial licensing:

<a href="mailto:reis.marcelo@gmail.com"><kbd><b>reis.marcelo@gmail.com</b></kbd></a>

</td>
</tr>
</table>

**© Sema Supporters** — Marcelo Oliveira dos Reis

⬢ — ⬡ — ⬢ — ⬡ — ⬢

</div>
