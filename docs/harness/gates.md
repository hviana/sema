# Gates

There are four executable gates. The principles in `docs/architecture/` are
enforced by these and by the pins each lists.

## 1. Correctness — every suite

```bash
npm test   # tsc, then node --test against dist/
```

It runs `test/**/*.test.mjs` and the sublibraries' own tests, `src/alu/test/`
and `src/derive/test/`.

This gate guards every pinned contract, and two in particular:

- **Honest silence.** An unrelated question grounds to nothing (`test/28`,
  `test/50`, `test/56`, `test/67`, `test/76-reference-binding`, `test/84`).
- **Determinism.** The same seed, deposit order and question give a
  byte-identical answer (`test/20`, `test/03`, `test/04`).

`test/137` reads the source itself: a definition spelled twice, or an export
nothing in `src/` consumes, whoever describes or tests it, fails.

## 2. Work accounting — the profiler

```js
const mind = new Mind({ profile: true });
await mind.respondText(q);
console.log(formatReport(mind.lastCost)); // sumReports() over several
```

The public path is the harness: there is no separate bench script (`AGENTS.md`
§6, `meter.md`). Compare cold runs by their counters. Attaching an
`inspectRationale` callback, or the meter, must not change the answer
(`test/42`, `test/155.4`, `test/55`).

## 3. Dependency footprint

```bash
node --test test/88-dependency-footprint.test.mjs
```

`dist/src` may import only `node:` builtins and relative paths, and
`package.json` declares no `dependencies` and no entry point outside `dist/src`
(`AGENTS.md` §7).

## 4. Fold invariance and sublinear scaling

```bash
node --test test/59-fold-invariance.test.mjs test/63-fold-invariants.test.mjs
node --test test/196-another-cut-the-same-memory.test.mjs
node --test test/14-scaling.test.mjs
```

- `test/59` and `test/63`: segmentation is content-defined, so the grid's 14.3%
  shift survival cannot pass (`fold-contract.md`). `test/196`: one training
  under several cuts is one memory.
- `test/14`: inference is sublinear in corpus size, measured as a log–log slope
  over independent corpora, and about linear in input length
  (`bounded-reads.md`). It measures time, so run it on an idle machine.
