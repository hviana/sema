// alu.ts — the assembled ALU: registry + the synchronous recogniser the search
// consults.
//
// `Alu` wires the kernels into one OperationRegistry and exposes exactly what a
// host needs to fold computation into its lightest-derivation search:
//
//   • scan(bytes)        — find OPERAND spans (numeric literals) and OPERATOR
//                          spans (literal symbolic forms) directly in the raw
//                          bytes, independent of any host chunking.
//   • recogniseValue     — read a byte span into a Value: a scalar, or a LIST (a
//                          run of element values joined by a consistent separator
//                          — `[1,2,3]`, `1 2 3`, `1, 2, 3`, none privileged).
//   • lookupOperator     — the canonical op(s) a literal surface form names.
//   • applyValues        — apply an op to operand VALUES, encode the result.
//   • applyBytes         — decode operand spans, apply an op, encode the result;
//                          the pure computation a graph rule materialises.
//   • grammar            — the registry-derived expression grammar (expr.ts),
//                          through which infix runs and integrands evaluate by
//                          a recursive application of the same kernel.
//
// The facade is also the sub-library's ONE doorway for a host: it is built
// over an {@link "./parser.js".AluHost} port (resonance + geometry — by default
// a structural stub, so the ALU runs fully decoupled) and exposes
//
//   • parse(query)       — recognise and evaluate every computation a raw byte
//                          query invokes (the query parser, parser.ts);
//   • compute(name, …)   — apply an operation to operand byte spans, structure
//                          recognised and resonance pre-resolved (the
//                          n-dimensional entry point).
//
// Operations recognised by MEANING — a synonym form ("plus", "increased by"), a
// glyph, or an operation the bytes do not spell at all (an integral, a limit) —
// are resolved only through the host port; the kernel itself stays a pure,
// deterministic machine over literal numerals and registered surface forms.

import {
  asReal,
  decimalCodec,
  isFiniteValue,
  isNd,
  nd,
  parseValue,
  type Value,
  type ValueCodec,
} from "./value.js";
import {
  type EvalExpr,
  NO_RESONANCE,
  type Operation,
  OperationRegistry,
  type OpRuntime,
  type ResonanceSync,
} from "./operation.js";
import { registerLogic } from "./kernel-logic.js";
import { registerBits } from "./kernel-bits.js";
import { registerArith } from "./kernel-arith.js";
import { registerNumeric } from "./kernel-numeric.js";
import { registerNd } from "./kernel-nd.js";
import { ExprGrammar } from "./expr.js";
import type { ConceptAnchor } from "./resonance.js";
import {
  type AluHost,
  type ComputedSpan,
  QueryParser,
  STRUCTURAL_HOST,
} from "./parser.js";
import {
  CLOSE,
  isSepByte,
  isSignByte,
  isSpaceByte,
  matchBracket,
  numeralEnd,
  OPEN,
  PAREN_CLOSE,
  trimEnd,
  trimStart,
} from "./text.js";
import { latin1 } from "../../bytes.js";

/** A numeric literal found in the byte stream, with its parsed value. */
export interface OperandSpan {
  i: number;
  j: number;
  value: Value;
}

/** A recognised operator span: the byte range and the canonical op it names. */
export interface OperatorSpan {
  i: number;
  j: number;
  name: string;
  /** Operand count for INFIX use — a fixed arity as registered, or 2 for a
   *  variadic op used as a binary infix operator. */
  arity: number;
}

/** Options for assembling an {@link Alu}. */
export interface AluOptions {
  /** Decimal places a real result is rounded to before encoding (determinism). */
  precision?: number;
  /** Numerical convergence tolerance and iteration ceiling. */
  tol?: number;
  maxIter?: number;
  /** Kernel steps one computation may take before it has no answer. */
  maxSteps?: number;
}

export class Alu {
  readonly registry = new OperationRegistry();
  readonly codec: ValueCodec;
  private readonly rt: OpRuntime & { steps: number };
  private readonly maxSteps: number;
  /** Symbolic operator forms (no ASCII letter/digit), as byte patterns, sorted
   *  longest-first so the scanner matches "<=" before "<". */
  private readonly symbolicForms: Array<
    { bytes: Uint8Array; name: string; arity: number }
  >;
  private _grammar?: ExprGrammar;
  private _anchors?: ReadonlyArray<ConceptAnchor>;
  /** How many {@link apply} calls ended in a caught throw this session, and
   *  the most recent caught error.  A caught throw is USUALLY a routine
   *  decline (a symbol fed to arithmetic — the "rule does not fire"
   *  contract), but the same catch would also swallow a genuine kernel bug;
   *  these two fields make that observable instead of silent.  Zero cost when
   *  nothing throws. */
  applyCaught = 0;
  lastApplyError: unknown = null;
  private readonly decoder = new TextDecoder();
  /** The query parser, wired to the host port — internal; hosts reach it only
   *  through {@link parse} and {@link compute}. */
  private readonly parser: QueryParser;

  constructor(
    opts: AluOptions = {},
    private readonly host: AluHost = STRUCTURAL_HOST,
  ) {
    const precision = opts.precision ?? 6;
    this.codec = decimalCodec(precision);
    this.maxSteps = opts.maxSteps ?? 1 << 18;
    this.rt = {
      tol: opts.tol ?? 1e-10,
      maxIter: opts.maxIter ?? 1000,
      steps: this.maxSteps,
    };

    registerLogic(this.registry);
    registerBits(this.registry);
    registerArith(this.registry);
    registerNumeric(this.registry);
    registerNd(this.registry);

    this.symbolicForms = this.buildSymbolicForms();
    this.parser = new QueryParser(this, host);
  }

  /** Recognise and evaluate every computation `query` invokes — infix
   *  arithmetic runs, and operations named literally or by meaning (through the
   *  host port).  All async resonance is resolved inside, so the caller
   *  receives finished spans it can fold synchronously into its search.  See
   *  {@link "./parser.js".QueryParser.parse}. */
  parse(query: Uint8Array): Promise<ComputedSpan[]> {
    return this.parser.parse(query);
  }

  /** Apply an operation to operand byte spans — operand STRUCTURE recognised
   *  into Values, every reachable symbol's resonance pre-resolved through the
   *  host port — and encode the result canonically; null when the computation
   *  declines.  See {@link "./parser.js".QueryParser.compute}. */
  compute(
    name: string,
    operandBytes: Uint8Array[],
    asSymbol: (idx: number) => boolean = () => false,
  ): Promise<Uint8Array | null> {
    return this.parser.compute(name, operandBytes, asSymbol);
  }

  /** Infix arity of an op: its fixed arity, or 2 for a variadic op (an infix
   *  operator binds two operands; the registry's variadic fold still accepts
   *  the pair). */
  private infixArity(op: Operation): number {
    return op.arity === "variadic" ? 2 : op.arity;
  }

  /** Collect the symbolic surface forms (punctuation, no letters/digits) as
   *  UTF-8 byte patterns.  Each maps to the binary claimant when one exists, so
   *  an infix scan resolves a shared symbol to its two-operand reading. */
  private buildSymbolicForms(): Array<
    { bytes: Uint8Array; name: string; arity: number }
  > {
    const enc = new TextEncoder();
    const isSymbolic = (s: string) => s.length > 0 && !/[A-Za-z0-9]/.test(s);
    const byForm = new Map<string, string[]>();
    for (const { form, name } of this.registry.formEntries()) {
      if (!isSymbolic(form)) continue;
      const a = byForm.get(form);
      if (a) a.push(name);
      else byForm.set(form, [name]);
    }
    const out: Array<{ bytes: Uint8Array; name: string; arity: number }> = [];
    for (const [form, names] of byForm) {
      // Prefer a binary/variadic claimant for infix matching.
      let chosen = names[0];
      let chosenArity = this.infixArity(this.registry.get(chosen)!);
      for (const n of names) {
        const a = this.infixArity(this.registry.get(n)!);
        if (a === 2) {
          chosen = n;
          chosenArity = a;
          break;
        }
      }
      out.push({ bytes: enc.encode(form), name: chosen, arity: chosenArity });
    }
    // Longest first so a longer form wins over a prefix of it ("<=" before "<").
    out.sort((a, b) => b.bytes.length - a.bytes.length);
    return out;
  }

  /** The canonical op name(s) a literal surface form names (exact lookup). */
  lookupOperator(form: string): readonly string[] {
    return this.registry.lookupForm(form);
  }

  /** The operation CONCEPT anchors: the (canonical name, form bytes) pairs a
   *  span's MEANING is read against, so an operation the bytes do not
   *  literally spell (an integral, a derivative, a limit, …, in any modality)
   *  is recognised as a writing of one of these forms.  This is what makes
   *  operation recognition generic and modality-agnostic rather than a fixed
   *  symbol table — and the ALU, not the host, decides which of its surface
   *  forms are anchors, using its own machinery:
   *
   *   • a form the SCANNER already reads in full (a pure operator symbol like
   *     "<=", a numeral like "0") is excluded — the literal path owns it, and
   *     its meaning-space image would only add noise;
   *   • a form must be COMPOUND (≥ 2 runes): a single atom is a coordinate of
   *     the alphabet and names nothing.
   *
   *  Cached once; the stable array identity lets the host memoise whatever it
   *  derives from it. */
  conceptAnchors(): ReadonlyArray<ConceptAnchor> {
    if (this._anchors) return this._anchors;
    const enc = new TextEncoder();
    const out: ConceptAnchor[] = [];
    for (const { form, name } of this.registry.formEntries()) {
      if ([...form].length < 2) continue; // a lone atom names nothing
      const bytes = enc.encode(form);
      // Fully claimed by the literal scanner → the literal path owns it.
      const { operands, operators } = this.scan(bytes);
      let claimed = 0;
      for (const t of [...operands, ...operators]) claimed += t.j - t.i;
      if (claimed === bytes.length) continue;
      out.push({ name, form: bytes });
    }
    return (this._anchors = out);
  }

  /** The registry-derived expression grammar, built once: infix binding and
   *  prefix/function/constant resolution all read off the registered ops, and
   *  every evaluation step routes back through this registry's own arithmetic —
   *  recursion all the way down (see expr.ts). */
  get grammar(): ExprGrammar {
    if (!this._grammar) {
      const scalarCtx = this.registry.context(NO_RESONANCE, this.rt);
      this._grammar = new ExprGrammar(
        this.registry,
        (name, args) => scalarCtx.apply(name, args),
        (bytes) => this.recogniseValue(bytes),
      );
    }
    return this._grammar;
  }

  /** Evaluate an expression's bytes at a variable binding, through this
   *  registry's own arithmetic (see {@link grammar}). */
  evalExpression(
    bytes: Uint8Array,
    variable: string,
    at: number,
  ): number | null {
    const v = this.budgeted(() => this.evalWhole(bytes, variable, at));
    return v === null ? null : asReal(v);
  }

  /** The canonical bytes of a closed expression's value, or null. */
  evaluate(bytes: Uint8Array): Uint8Array | null {
    const v = this.budgeted(() => this.evalWhole(bytes, "", 0));
    return v === null ? null : this.codec.encode(v);
  }

  private evalWhole(
    bytes: Uint8Array,
    variable: string,
    at: number,
  ): Value | null {
    return this.grammar.eval(this.decoder.decode(bytes), variable, at);
  }

  /** Run one computation under its budget of steps, and tell the host what it
   *  took. */
  private budgeted<T>(compute: () => T): T {
    this.rt.steps = this.maxSteps;
    try {
      return compute();
    } finally {
      this.host.spent?.(this.maxSteps - Math.max(0, this.rt.steps));
    }
  }

  /** Whether a surface form binds two operands in infix notation. */
  isInfix(form: Uint8Array): boolean {
    return this.lookupOperator(this.decoder.decode(form)).some((name) =>
      this.registry.get(name)!.infix !== undefined
    );
  }

  /** Whether a sign stands before its operands and names its operation there. */
  isPrefix(form: Uint8Array): boolean {
    return this.lookupOperator(this.decoder.decode(form)).some((name) => {
      const op = this.registry.get(name)!;
      return op.prefix === true || op.expression === true;
    });
  }

  /** Whether a name is a registered operation. */
  has(name: string): boolean {
    return this.registry.has(name);
  }

  /** The infix arity of a registered op (for the host to size a rule), or 0. */
  arityOf(name: string): number {
    const op = this.registry.get(name);
    return op ? this.infixArity(op) : 0;
  }

  /** Whether an op takes as many operands as it is given. */
  isVariadic(name: string): boolean {
    return this.registry.get(name)?.arity === "variadic";
  }

  /** Whether an op folds what it is given into one: a list is many operands. */
  isFold(name: string): boolean {
    return this.isVariadic(name) && !this.registry.get(name)!.structural;
  }

  /** The explicit lists of quantities in `bytes`, outermost first: each is one
   *  operand.  A bracket around anything else is no list. */
  lists(bytes: Uint8Array): Array<{ i: number; j: number }> {
    const counts = (v: Value): boolean =>
      isNd(v)
        ? v.items.length > 0 && v.items.every(counts)
        : v.domain !== "symbol";
    const out: Array<{ i: number; j: number }> = [];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] !== OPEN) continue;
      const j = matchBracket((k) => bytes[k], bytes.length, i) + 1;
      if (j <= i || !counts(this.recogniseValue(bytes.subarray(i, j)))) {
        continue;
      }
      out.push({ i, j });
      i = j - 1;
    }
    return out;
  }

  /** Whether an op acts on an EXPRESSION (a function) rather than plain numbers
   *  — declared by the op itself at registration (the `expression` trait), so
   *  there is no side table of names here. */
  isExpressionOp(name: string): boolean {
    return this.registry.get(name)?.expression === true;
  }

  /** Scan a byte span for operand (numeric) and operator (symbolic) spans.  A
   *  pure, deterministic left-to-right lexer: at each position take a numeral if
   *  one starts there (the one grammar, `numeralEnd`), else the longest
   *  symbolic operator form, else skip one byte.  A sign glued to a numeral is
   *  the numeral's own where an operand is expected — nothing before it, or
   *  before it something that ends no operand and closes no bracket — so
   *  "-3+5" is 2 and "3 - -2" is 5, while "7-3" subtracts. */
  scan(bytes: Uint8Array): {
    operands: OperandSpan[];
    operators: OperatorSpan[];
  } {
    const operands: OperandSpan[] = [];
    const operators: OperatorSpan[] = [];
    const n = bytes.length;
    const at = (k: number) => bytes[k];
    const expectsOperand = (i: number): boolean => {
      let p = i - 1;
      while (p >= 0 && isSpaceByte(bytes[p])) p--;
      return p < 0 || (operands.at(-1)?.j !== p + 1 &&
        bytes[p] !== PAREN_CLOSE && bytes[p] !== CLOSE);
    };
    let i = 0;
    while (i < n) {
      const signed = isSignByte(bytes[i]) && expectsOperand(i) &&
        numeralEnd(at, n, i + 1) > i + 1;
      const j = numeralEnd(at, n, signed ? i + 1 : i);
      if (j > i + (signed ? 1 : 0)) {
        operands.push({ i, j, value: parseValue(bytes.subarray(i, j)) });
        i = j;
        continue;
      }
      // The longest symbolic operator form starting here.
      const op = this.matchSymbolic(bytes, i);
      if (op) {
        operators.push({
          i,
          j: i + op.bytes.length,
          name: op.name,
          arity: op.arity,
        });
        i += op.bytes.length;
        continue;
      }
      i++;
    }
    return { operands, operators };
  }

  private matchSymbolic(
    bytes: Uint8Array,
    at: number,
  ): { bytes: Uint8Array; name: string; arity: number } | null {
    for (const f of this.symbolicForms) {
      const len = f.bytes.length;
      if (at + len > bytes.length) continue;
      let ok = true;
      for (let k = 0; k < len; k++) {
        if (bytes[at + k] !== f.bytes[k]) {
          ok = false;
          break;
        }
      }
      if (ok) return f;
    }
    return null;
  }

  /** Read a byte span into a {@link Value} by recognising its STRUCTURE — the
   *  byte⇄Value boundary the host computes across.  The kernel itself only knows
   *  the irreducible scalar floor (a numeral's digits → a quantity, via {@link
   *  parseValue}); recognising whether a span is one quantity or a LIST of them is
   *  layered here, over {@link scan}, so no caller re-implements it.
   *
   *  A LIST is a run of element values joined by a CONSISTENT separator.  No
   *  spelling is privileged: two complementary readings cover the forms a list
   *  takes —
   *
   *   • CONTAINER — an explicit `[ … ]` group delimits a list whose elements may
   *     be anything (symbols, nested groups, mixed): split its interior at the TOP
   *     level (bracket-depth aware) on separator runs, each element recognised in
   *     turn (so nesting and heterogeneity recurse for free).  This is also the
   *     codec's canonical OUTPUT spelling, so a computed list feeds straight back
   *     in as an operand.
   *   • SEQUENCE — a bare run of ≥2 numeric operands with a consistent connective
   *     between them (`1 2 3`, `1, 2, 3`, `1 and 2 and 3`): the operands {@link
   *     scan} finds are the elements, and whatever sits between them — a space, a
   *     comma, " and " — is the separator, accepted as long as it is the same
   *     throughout and the run has no leftover edges.
   *
   *  Anything else is a SCALAR ({@link parseValue}): a numeral, or an opaque
   *  symbol of any modality (a learnt form, an operator name a higher-order op
   *  will resolve, a single word). */
  recogniseValue(bytes: Uint8Array): Value {
    const s = bytes.subarray(trimStart(bytes), trimEnd(bytes));
    // CONTAINER: a balanced [ … ] group spanning the whole (trimmed) span.
    if (
      s.length >= 2 && s[0] === OPEN &&
      matchBracket((k) => s[k], s.length, 0) === s.length - 1
    ) {
      return nd(this.recogniseContainer(s.subarray(1, s.length - 1)));
    }
    // SEQUENCE: ≥2 numeric operands with a consistent connective between them.
    const seq = this.recogniseSequence(s);
    if (seq !== null) return nd(seq);
    // SCALAR floor.
    return parseValue(s);
  }

  /** Split a CONTAINER's interior into its element values — top-level (bracket-
   *  depth aware) spans divided by separator RUNS (maximal runs of {@link
   *  isSepByte}).  The brackets are the explicit delimiter, so the divider's
   *  spelling is not privileged (`[1,2,3]`, `[1, 2, 3]`, `[1 2 3]` are the same
   *  list).  Each element is recognised in turn, so a nested `[ … ]` element
   *  recurses and a symbol element stays opaque.  An empty interior is `[]`. */
  private recogniseContainer(inner: Uint8Array): Value[] {
    if (trimEnd(inner) <= trimStart(inner)) return []; // empty / all space → []
    const elements: Uint8Array[] = [];
    let depth = 0;
    let start = 0;
    let p = 0;
    while (p < inner.length) {
      const c = inner[p];
      if (c === OPEN) depth++;
      else if (c === CLOSE) depth--;
      if (depth === 0 && isSepByte(c)) {
        let q = p;
        while (q < inner.length && isSepByte(inner[q])) q++;
        elements.push(inner.subarray(start, p));
        start = q;
        p = q;
        continue;
      }
      p++;
    }
    elements.push(inner.subarray(start));
    return elements.map((e) => this.recogniseValue(e));
  }

  /** Recognise a bare SEQUENCE — ≥2 numeric operands separated by a consistent
   *  connective, with no leftover material at the edges — or null when the span
   *  is not such a sequence.  The operands are exactly the ones {@link scan}
   *  finds; the bytes between consecutive operands are the separator, which need
   *  only be the SAME throughout (a space, a comma, " and ", …) — its spelling is
   *  not constrained, so no separator is privileged. */
  private recogniseSequence(s: Uint8Array): Value[] | null {
    const { operands } = this.scan(s);
    if (operands.length < 2) return null;
    // No leftover before the first operand or after the last (a clean sequence).
    if (trimStart(s) !== operands[0].i) return null;
    if (trimEnd(s) !== operands[operands.length - 1].j) return null;
    let sep: string | null = null;
    for (let k = 0; k + 1 < operands.length; k++) {
      const gap = latin1(s.subarray(operands[k].j, operands[k + 1].i));
      if (gap.length === 0) return null; // operands must be separated
      if (sep === null) sep = gap;
      else if (gap !== sep) return null; // inconsistent → not one sequence
    }
    return operands.map((o) => this.recogniseValue(s.subarray(o.i, o.j)));
  }

  /** Apply an op to operand values, with the given pre-resolved resonance.
   *  Returns the result value, or null if the op is unknown or the computation
   *  throws (e.g. a symbol fed to arithmetic) — the caller treats null as "this
   *  rule does not fire", never as a wrong answer. */
  apply(
    name: string,
    operands: Value[],
    resonance: ResonanceSync = NO_RESONANCE,
  ): Value | null {
    if (!this.registry.has(name)) return null;
    try {
      const ctx = this.registry.context(
        resonance,
        this.rt,
        this.makeEvalExpr(),
      );
      const out = this.budgeted(() => ctx.apply(name, operands));
      return isFiniteValue(out) ? out : null;
    } catch (err) {
      // The "rule does not fire" contract — but never invisibly: the counter
      // and lastApplyError let a debugger distinguish a routine decline from
      // a kernel bug that would otherwise read as "computation unknown".
      this.applyCaught++;
      this.lastApplyError = err;
      return null;
    }
  }

  /** The expression evaluator handed to op contexts, bound to the cached {@link
   *  grammar}: the numerical layer's integrand is evaluated by a recursive
   *  application of the same derived-from-nand arithmetic. */
  private makeEvalExpr(): EvalExpr {
    return (bytes, variable, at) => {
      const v = this.evalWhole(bytes, variable, at);
      return v === null ? null : asReal(v);
    };
  }

  /** Decode operand byte spans, apply `name`, and encode the result — the pure
   *  computation the graph rule materialises into an output span.  Returns null
   *  on any failure (unknown op, undecodable operand, thrown computation), so a
   *  rule that cannot compute simply does not fire.  The result bytes are
   *  canonical (see {@link decimalCodec}), so two derivations of the same value
   *  agree byte-for-byte — required for the search's chart memoization. */
  applyBytes(
    name: string,
    operandBytes: Uint8Array[],
    resonance: ResonanceSync = NO_RESONANCE,
  ): Uint8Array | null {
    return this.applyBytesTyped(name, operandBytes, () => false, resonance);
  }

  /** Apply `name` to operand VALUES (a scalar, or an `nd` recognised by {@link
   *  recogniseValue}), and encode the result canonically.  This is the entry
   *  point for computation over STRUCTURE: the scalar kernel and the nd kernel
   *  both consume Values, so once a span is recognised the computation is the
   *  same whether the operand came in as a number or a list.  Returns null on any
   *  failure (unknown op, thrown computation), the same "this rule does not fire"
   *  contract as {@link applyBytes}. */
  applyValues(
    name: string,
    operands: Value[],
    resonance: ResonanceSync = NO_RESONANCE,
  ): Uint8Array | null {
    const result = this.apply(name, operands, resonance);
    if (result === null) return null;
    return this.codec.encode(result);
  }

  /** Like {@link applyBytes}, but `asSymbol(idx)` marks operand positions that
   *  must be kept as an opaque SYMBOL (not parsed as a number) — the convention
   *  the numerical layer needs, where operand 0 is an EXPRESSION (a function's
   *  bytes) the kernel samples via the expression evaluator, not a numeral. */
  applyBytesTyped(
    name: string,
    operandBytes: Uint8Array[],
    asSymbol: (idx: number) => boolean,
    resonance: ResonanceSync = NO_RESONANCE,
  ): Uint8Array | null {
    const operands: Value[] = [];
    for (let i = 0; i < operandBytes.length; i++) {
      const b = operandBytes[i];
      const v = asSymbol(i)
        ? { domain: "symbol" as const, bytes: b }
        : this.codec.decode(b);
      if (v === null) return null;
      operands.push(v);
    }
    const result = this.apply(name, operands, resonance);
    if (result === null) return null;
    return this.codec.encode(result);
  }
}
