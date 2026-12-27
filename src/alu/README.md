# alu

A small, dependency-free **ALU**: a tiny irreducible kernel from which
arithmetic, logic and numerical computation are all _derived_. The operations a
mind should not have to learn one number at a time are declared here once: how
to add 2 and 2, how to negate a truth value. It imports nothing from the rest of
the codebase except the pure byte helpers in `../bytes.ts`, and its tests run
with no Sema dependency.

## One tiny kernel; everything else is a rewrite

Each layer declares only its irreducible primitives and derives everything else
from them.

| Layer                               | Primitives                                                             | Derived                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Logic** (`kernel-logic.ts`)       | `nand`, which is functionally complete on its own                      | `not`, `and`, `or`, `nor`, `xor`, `xnor`, `implies`, `iff`, and `mux(s, a, b)`, the bridge to control flow                                             |
| **Arithmetic** (`kernel-arith.ts`)  | `0`, `1`, `add`, `negate`, `multiply`, `reciprocal`, `sign`, `floor`   | `subtract`, `divide`, every comparison (`sign ∘ subtract`), `abs`, `min`, `max`, `mod`, `power`, `gcd`, `polyEval`, `dot`, `matMul`, `linsolve`        |
| **Numerical** (`kernel-numeric.ts`) | `converge(step, tol)`: iterate until successive results agree within ε | `diff`, `integrate`, `solve`, `limit`, `exp`, `log`, `sin`, `cos`, `sqrt`, `optimize`, `odeSolve`, `regress`, `interpolate`, `powerEig`, `topSingular` |
| **N-dimensional** (`kernel-nd.ts`)  | `nd(a, b, …)`, `length(xs)`, `at(xs, i)`                               | `map`, `filter`, `reduce`, `find`, `concat`, `reverse`, `flatten`, `zip`, `range`, `rank`, `shape`                                                     |

- **`converge` is what makes the engine numerical** rather than a classical,
  exact and finite ALU.
- **The bit-vector bootstrap is exact and exercised.** `kernel-bits.ts` builds
  `full_adder` from the logic layer. From it come ripple `add`, two's-complement
  `negate`, shift-add `multiply`, `sign` and `compare`, all on `bigint`, and
  they are cross-checked against native `bigint`. It lives under a `bits.`
  namespace, as a separately tested exhibit, never as the silent substrate of a
  real-number computation.
- **Arithmetic is polymorphic over domains.** Exact operands (`bit`, `int`) run
  on `bigint`, infix or named alike. Once a `real` appears, the expression lifts
  to IEEE doubles.
- **An expression is a function.** `derivative of x^2 at 3` samples `x^2`, and
  each sample is the same kernel applied again (`expr.ts`): the grammar is read
  off the traits operations are registered with, never off a table of its own.
- **It abstains.** A computation has a budget of steps (`maxSteps`), and one
  that exceeds it, or iterates without converging, has no answer.
- **The higher-order list operations take an operation as an argument.** It is
  named as any operator is: by a surface form, or else by what the host reads it
  as (`OpContext.resolveOp`). For example, `reduce(xs, +)` is a sum, and
  `reduce(rows, +)` is a column sum.

## Values — byte-native, any modality, n-dimensional (`value.ts`)

```ts
type Value =
  | { domain: "bit"; b: 0 | 1 }
  | { domain: "int"; n: bigint }
  | { domain: "real"; x: number }
  | { domain: "symbol"; bytes: Uint8Array } // an opaque byte span of any modality
  | { domain: "nd"; items: Value[] }; // recursive: a list of any-domain values
```

**A symbol carries the polymorphic inverse.** The inverse of a number is its
negation. The inverse of a symbol is what the host's memory continues it to:
where a corpus learnt `large → small`, `inverse large` is `small`. One `inverse`
operation dispatches on the operand's domain.

**An `nd` is the only container.** A matrix is an `nd` of `nd`s, and a ragged or
heterogeneous table needs no new type. Its literal is `[e0,e1,…]`, which
`recogniseValue` reads back: in a query it is one operand.

**Broadcast is defined once** (`OperationRegistry.context`). A scalar operation
applied to a list lifts element-wise and recurses into nesting:
`add([1,2,3], 10)` is `[11,12,13]`, and `inverse([large,3,tall])` is
`[small,-3,short]`. Structural operations, registered with the `structural`
trait, are exempt, because they consume a list whole.

## How it joins a host

The ALU is a plain class (`alu.ts`) exposing `parse(query) → ComputedSpan[]`,
each `{ i, j, bytes }`: a half-open byte range and its result. `aluMechanism`
(`mechanism.ts`) makes each a host mechanism's answer: its bytes, the span it
explains, one move, and a piece (a function of its span alone, which the host
may compose). Sema registers it like any mechanism (`docs/mechanisms/alu.md`).

**The host port.** At construction the ALU receives its `AluHost`, four neutral
capabilities, and gives each its own reading:

- `meaningOf(bytes, anchors)`: which of these labelled forms does a span write?
  The ALU lends its operations' names (`conceptAnchors`), so `multipy` is
  `multiply`.
- `continuation(bytes)`: where does this form lead? The opposite of a symbol.
- `segment(bytes)`: is the gap between two tokens one separator?
- `reach`: how far, in bytes, an operation may look for its operand.

It may also take `spent`, told the kernel steps each computation took; the
mechanism reads `step`, the price of one move. Without a host
(`STRUCTURAL_HOST`), the parser still reads literal notation, and only the paths
that depend on meaning stay silent.

**The parser** (`parser.ts`, with its grammar in `expr.ts` and byte classes in
`text.ts`) finds two kinds of computation:

- **Infix arithmetic** (`2+3*4`), read with precedence climbing and independent
  of any chunking. One numeral grammar (`numeralEnd`) serves the scanner, the
  evaluator and `parseValue`; a sign is the numeral's where an operand is
  expected (`-3+5`, `2^-1`).
- **Operations named by a word** (`sqrt 144`, `7 minus 2`,
  `integral of x from 0 to 1`): a term that spells an operation's form, or that
  the host reads as one. A term is a whole token: what a numeral was cut from
  (the `nd` of `2nd`) names nothing. An operation takes every operand it governs
  or computes nothing (`sqrt 9 16`). Over symbols alone, a result that read no
  opposite is no computation, nor is a value that is no number.

A computed span is an operand of the next operation (`sqrt sum 9 16`), until
none fires; only the outermost results stand.

**The host answers asynchronously, and the kernel is synchronous.** A question's
opposites are resolved on demand (`withOppositesOnDemand`): the kernel runs
against those resolved so far, and again only if it asked for a missing one, so
a turn that computes nothing pays for none. `Alu.compute`, which applies one
operation to operand bytes directly, resolves all of them first
(`prefetchResonance`).

## Adding an operation

Add one declarative call:

```ts
registry.derive("hypot", 2, ["hypot"], (args, ctx) =>
  ctx.apply("sqrt", [
    ctx.apply("add", [
      ctx.apply("multiply", [args[0], args[0]]),
      ctx.apply("multiply", [args[1], args[1]]),
    ]),
  ]));
```

Give it a name, its surface forms, and a body made of existing operations. No
kernel, search or resonance edit is needed. A scalar operation broadcasts over
`nd` automatically.

## Layout

```
src/value.ts           the Value union and the byte ⇄ value codec
src/operation.ts       Operation records and the registry; derivations compose by name
src/parser.ts          QueryParser: infix arithmetic and operations by meaning
src/expr.ts, text.ts   the expression grammar and the byte classes
src/resonance.ts       what the kernel asks the host, async → sync
src/kernel-*.ts        logic, bits, arith, numeric, nd
src/alu.ts             the assembled Alu
src/mechanism.ts       the Alu as a host's grounding mechanism
src/index.ts           public surface
test/alu.test.ts       self-contained tests: node --test dist/src/alu/test/alu.test.js
```
