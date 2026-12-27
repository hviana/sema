<h6 align="center">

```
███████╗ ███████╗ ███╗   ███╗  █████╗
██╔════╝ ██╔════╝ ████╗ ████║ ██╔══██╗
███████╗ █████╗   ██╔████╔██║ ███████║
╚════██║ ██╔══╝   ██║╚██╔╝██║ ██╔══██║
███████║ ███████╗ ██║ ╚═╝ ██║ ██║  ██║
╚══════╝ ╚══════╝ ╚═╝     ╚═╝ ╚═╝  ╚═╝
```

</h6>

<div align="center"><sub>

```
███████╗ ███████╗ ███╗   ███╗  █████╗
██╔════╝ ██╔════╝ ████╗ ████║ ██╔══██╗
███████╗ █████╗   ██╔████╔██║ ███████║
╚════██║ ██╔══╝   ██║╚██╔╝██║ ██╔══██║
███████║ ███████╗ ██║ ╚═╝ ██║ ██║  ██║
╚══════╝ ╚══════╝ ╚═╝     ╚═╝ ╚═╝  ╚═╝
```

</sub></div>

$$\Huge\textsf{\textbf{\color{#0969da}S\color{#8250df}E\color{#bf3989}M\color{#bc4c00}A}}$$

$$\Huge\color{#0969da}{\mathbf{S}}\ \color{#8250df}{\mathbf{E}}\ \color{#bf3989}{\mathbf{M}}\ \color{#bc4c00}{\mathbf{A}}$$

$$\colorbox{#8250df}{\color{white}\textsf{ Deterministic }}\ \colorbox{#1a7f37}{\color{white}\textsf{ Auditable }}$$

$$\bbox[#8250df,8px]{\color{white}\textsf{Deterministic}}$$

$$\color{#8250df}\rule{300px}{4px}$$

## $\color{#8250df}{✦}$ Why Sema

<table><tr><td>

> [!CAUTION]
> **Commercial use requires a separate paid license.** This includes

</td></tr></table>

<table>
<tr><th align="left">🟣&nbsp;&nbsp;© Sema is not a large language model.</th></tr>
<tr><td>

Today's LLMs compress the world into opaque floating-point weights and answer by sampling from them.

</td></tr></table>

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
  Q --> W
  W --- R1 & R2 & R3 & R4
  R1 & R2 & R3 & R4 --> P
  P ==> A
```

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
  E --> S
  S --> Y
  Q --> Y
  Y ==> A
```

<table>
<tr><th width="50%">⬡ The blocker</th><th width="50%">⬢ What Sema puts on the table</th></tr>
<tr><th colspan="2">🏥 Healthcare</th></tr>
<tr><td>Patient data cannot leave; a recommendation must be explicable</td><td>Runs in the building, cites the record behind every answer</td></tr>
<tr><th colspan="2">🏦 Finance & credit</th></tr>
<tr><td>An adverse decision must be justified, and reproduced on demand</td><td>The same inputs give the same decision, with the reasoning attached</td></tr>
</table>
