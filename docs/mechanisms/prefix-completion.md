# Prefix Completion — Complete a Known Beginning

`The capital of France is` opens a trained `The capital of France is Paris.`,
and no other. When the question is the opening of exactly one trained form, that
form is voiced whole and nothing is invented
(`src/mind/mechanisms/prefix-completion.ts`).

## Supply — one union, decided once

Resonance cannot rank a proper prefix: a form is as near as the share of it the
question writes, so the longer what it goes on to say, the further it stands,
behind every short form that shares a piece of the opening. So the candidates
come from two supplies:

- **`formsOpenedBy`** (`windows.ts`): the forms that hold the question's rarest
  window, reached by the one bounded ascent (`holders.ts`). Windows are
  addressed by content, wherever they stand in a form.
- **The response's top-`k` resonance.**

The guards decide once over both. A chain that tried one and then the other
would let the approximate tier hide an ambiguity the exact one found.

## Guards

A form **opens with** the question when it goes on past it and every byte of the
question is the form's, in order from offset 0. Of those forms:

1. **They continue alike**, compared by bytes, not by form id: where two differ,
   the corpus does not say which is meant.
2. **By one window at least.** A continuation under `W` carries nothing the fold
   perceives, and is not voiced.
3. **To an end that can be read**, within the phrase cap (`len·W`).

A form that fails 2 or 3 is not dropped: it is a competing reading, and refuses
the others too.

## Cost

`STEP`, and the whole question is `accounted`: every byte of it is matched. The
answer is not `complete`: the walk may go on from it. The floor is `STEP`, and
neither supply is touched until that can still win (`mechanism-market.md`).
There is none for a stretch cut from a question, which is no opening left
unfinished.

Registered after `recall`, whose claim on a tie is the stronger: identity over
containment. Provenance: `prefix`.

## Pins

- `test/70` — the sole form; ambiguity; one continuation reached by two forms; a
  tail under a window; a form past the read bound.
- `test/72`, `test/95` — the window supply proposes what resonance cannot rank.
- `test/74` — a continuation under a window still competes.
