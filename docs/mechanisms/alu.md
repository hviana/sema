# ALU — Computation as a Mechanism

The ALU is a self-contained sublibrary (`src/alu/`, its own README) that takes
nothing from Sema but the pure byte helpers (`src/bytes.ts`), to show that a
mechanism need not be Sema's own. It spells its mechanism itself
(`src/alu/src/mechanism.ts`, `aluMechanism`) and joins as every mechanism does:
one factory in the registration (`src/mechanisms.ts`, `defaultMechanisms`),
handed the mind's port (`ExtensionHost`).

## How it competes

`run` returns one candidate per computed span: the result, the span it explains
(`accounted`), one move (`host.step`), no form read (`reads`), and `piece`, for
it is a function of its span alone. The decider weighs them like any candidate
(`cost-model.md`): `2+2` explains its three bytes at `STEP`, `what is 2+2`
leaves the frame unaccounted, and a piece composes with the rest of the
question: `ice 2+2` → `cold 4`.

`floor` is that one move, or `null` where the question computes nothing. The
parse that tells asks the mind what each word means, so it is made only when one
move can still win, once per response.

Nothing privileges it: no mechanism reads its spans, and at an equal grade the
declared order decides, so a corpus that learnt `2+2 → 5` answers `5` (the
cover, earlier, explains the same bytes at the same price).

Provenance: `alu`. The kernel steps a computation took are the meter's
`computeSteps`.

## Pins

- `test/18` — arithmetic, operations named by word or with a slip, a function's
  derivative and integral, a form's opposite; a learnt fact at the same price; a
  mind registered without it.
- `test/19` — lists, broadcast, and higher-order operations.
- `test/160` — a computed piece beside a learnt one.
- `src/alu/test/` — the ALU alone, with no Sema dependency.
