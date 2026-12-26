// parser.ts — the ALU's query parser: recognise and evaluate every computation
// a raw byte query invokes.
//
// This is the intelligence layered over the Alu facade, and the ONLY module
// that reaches outside the kernel — through one narrow port, {@link AluHost}.
// The host (SEMA's Mind, or nothing) supplies exactly the two things bytes
// alone cannot answer:
//
//   • MEMORY — which operation a span names when it spells none exactly, and
//     what the opposite of a symbol is.  Both are async and both are resolved
//     here, before any synchronous computation.
//   • GEOMETRY (segmentation) — where coherent runs begin and end.  The parser
//     never decides for itself whether the bytes between two tokens are "just a
//     separator": it asks the host's geometric segmenter (the same one the
//     perception tree uses), so what counts as spacing is a property of the
//     learnt alphabet space, not a hardcoded character class.  `reach` bounds
//     how far an operator may look for its operand — the host's own grouping
//     capacity, so "not … 4" across prose stays silent while "not 4" fires.
//
// Everything else — what a numeral is, which symbols are operators, how infix
// binds, which ops act on expressions — is read off the operation registry via
// the facade.  The parser therefore has NO vocabulary of its own: extend the
// registry and the parser understands the new notation.
//
// The parser LEXES the query once into a single ascending TOKEN stream —
// numeric OPERANDS and symbolic OPERATORS from the facade's scanner, and the
// unclaimed runs between them as TERMS — and every recogniser reads that one
// stream.  Tokens are disjoint and cover every non-spacing byte, so the gap
// between two consecutive tokens is pure spacing by construction.  What it finds (independent of any
// content-defined chunking, so a number a chunker would split is read whole):
//
//   1. INFIX ARITHMETIC RUNS — maximal alternations of numeric operands and
//      symbolic operators ("2+3*4", "3 + 3"), evaluated wholesale through the
//      registry-derived expression grammar, so chaining and precedence are a
//      recursive application of the same kernel.
//   2. OPERATIONS NAMED BY MEANING — a term (word, glyph, image/audio fragment)
//      that names an operation, spelled or damaged, applied to a
//      following operand ("opposite large" → "small"), or, for the numerical
//      layer, to a following EXPRESSION ("derivative of x^2 at 3").

import type { Alu } from "./alu.js";
import {
  type AluResonance,
  type ConceptAnchor,
  prefetchResonance,
  withOppositesOnDemand,
} from "./resonance.js";
import { isNd, symbol, symbolSpans, type Value } from "./value.js";
import { nonSpaceRuns, PAREN_CLOSE, PAREN_OPEN } from "./text.js";
import { latin1 } from "../../bytes.js";

/** A half-open byte range. */
export interface Span {
  i: number;
  j: number;
}

/** A computation the parser recognised and evaluated: the query span [i, j) it
 *  is authoritative for, and the canonical result bytes. */
export interface ComputedSpan extends Span {
  bytes: Uint8Array;
}

/** The port through which the parser reaches its host.  This interface is the
 *  ENTIRE coupling surface between the ALU and any host: the ALU imports
 *  nothing from a mind or store, and every member is a GENERIC capability the
 *  host already has — nothing here mentions operations, vocabularies, or any
 *  ALU notion, so the host holds no ALU-specific logic either.
 *
 *  MEMORY:
 *   • meaningOf — which of the given labelled forms does a span write?  The
 *     ALU supplies the anchors (its operations' forms); the host answers the
 *     one the span is, but for damage, or null.
 *   • continuation — the grounded form the host's corpus continues a form to
 *     (the same grounding its recall uses), or null.  The ALU is the one that
 *     READS this as the opposite: it asks for the continuation of an
 *     operand under an inverse, and a corpus that learnt "opposite of large →
 *     small" grounds exactly that.  The host stays neutral — it only ever
 *     answers "where does this form lead?".
 *
 *  GEOMETRY (perception):
 *   • segment — coherent runs by the host's own geometric perception.  The
 *     parser uses this to ask "is this gap pure separator?" (one segment or
 *     none) — never a character class of its own.
 *   • reach — how far (in bytes) an operator may look for its operand: the
 *     host's own grouping capacity, so adjacency is judged by the same
 *     geometry that groups the host's perception. */
export interface AluHost {
  meaningOf(
    bytes: Uint8Array,
    anchors: ReadonlyArray<ConceptAnchor>,
  ): Promise<string | null>;
  continuation(bytes: Uint8Array): Promise<Uint8Array | null>;
  segment(bytes: Uint8Array): Span[];
  reach: number;
  /** Told the kernel steps a computation took: the host's own accounting. */
  spent?(steps: number): void;
}

/** A host that knows nothing beyond structure: no resonance, whitespace-run
 *  segmentation, unbounded reach.  This is what "the ALU runs fully decoupled"
 *  means — the parser still reads literal notation, and only the meaning-based
 *  paths stay silent. */
export const STRUCTURAL_HOST: AluHost = {
  meaningOf: async () => null,
  continuation: async () => null,
  segment: (bytes) => nonSpaceRuns(bytes),
  reach: Number.POSITIVE_INFINITY,
};

export class QueryParser {
  /** The host's generic capabilities, specialised once into the {@link
   *  AluResonance} the prefetch bridges consume — the ONE place the ALU gives
   *  the host's neutral answers their computational reading: op recognition is
   *  meaningOf over the ALU's own concept anchors, and the polymorphic INVERSE
   *  of a symbol is the corpus's grounded continuation of it (a learnt
   *  opposition relation leads from a form to its opposite; the host never
   *  needs to know that is what it grounded). */
  private readonly resonance: AluResonance;

  constructor(
    private readonly alu: Alu,
    private readonly host: AluHost = STRUCTURAL_HOST,
  ) {
    this.resonance = {
      recogniseOp: (bytes) => host.meaningOf(bytes, alu.conceptAnchors()),
      opposite: (bytes) => host.continuation(bytes),
    };
  }

  /** Recognise and evaluate every computation `query` invokes.  All async
   *  resonance is resolved in here, so the caller receives finished spans it
   *  can fold synchronously into its search.  Results are deduplicated; a span
   *  that fails to compute is simply absent (the "rule does not fire"
   *  contract).
   *
   *  The pipeline is one composition ladder, iterated to a FIXPOINT:
   *
   *   1. infix arithmetic RUNS are found and evaluated through the
   *      registry-derived grammar;
   *   2. every computed span — a run, or a fired operation — is COLLAPSED
   *      into a single virtual operand, so the next round consumes it as one
   *      finished value: "sum 1*3 4" is add(3, 4), and "sqrt sum 9 16" is
   *      sqrt(25) — nesting by iteration, exactly as the grammar nests
   *      expressions, with no recursion machinery of its own;
   *   3. rounds repeat while operations still fire (each round consumes at
   *      least one term, so the ladder is bounded by the term count).
   *
   *  One AUTHORITY law then reconciles the readings: a span strictly
   *  contained in a larger computed span is that computation's MATERIAL (the
   *  "2-4" inside a solve's "x^2-4", the inner sum under a sqrt), not a rival
   *  result — the same rule by which the host's search lets a computed span
   *  override colliding learned facts. */
  async parse(query: Uint8Array): Promise<ComputedSpan[]> {
    const tokens = this.lex(query);
    const runs = this.arithmeticRuns(query, tokens).map(([i, j]) => ({
      i,
      j,
      bytes: this.alu.evaluate(query.subarray(i, j)),
    }));
    // BRACKETED runs — "(3 + 4) * (10 - 2)" — extend across grouping
    // notation the flat alternation cannot cross.  The expression grammar
    // (expr.ts) already nests and parenthesizes; this only hands it the
    // WHOLE bracketed span instead of the fragments between brackets.  A
    // bracketed run that evaluates ABSORBS the flat runs inside it (the
    // authority law: contained spans are its material); one that does not
    // evaluate leaves the flat readings untouched.
    const bracketed = this.bracketedRuns(query, tokens)
      .map(([i, j]) => ({
        i,
        j,
        bytes: this.alu.evaluate(query.subarray(i, j)),
      }))
      .filter((r): r is ComputedSpan => r.bytes !== null);
    const absorbed = (r: { i: number; j: number }) =>
      bracketed.some((b) => b.i <= r.i && r.j <= b.j);
    const composedRuns = [
      ...runs.filter((r) => !absorbed(r)),
      ...bracketed,
    ].sort((a, b) => a.i - b.i);
    const spans: ComputedSpan[] = [
      ...runs.filter((r): r is ComputedSpan => r.bytes !== null),
      ...bracketed,
    ];
    let stream = compose(tokens, composedRuns);
    const readings = new Map<Token, readonly string[]>();
    for (;;) {
      const fired = await this.operations(query, stream, readings);
      if (fired.length === 0) break;
      spans.push(...fired);
      stream = compose(stream, fired);
    }
    return authoritative(dedup(spans));
  }

  /** Apply an ALU operation to operand byte spans, with the host's resonance
   *  wired in — the entry point for computation over n-dimensional values.
   *
   *  Unlike the in-query arithmetic rule (which hands the facade scalar operand
   *  bytes), this recognises each operand's STRUCTURE into a Value first and
   *  runs the kernel on the finished Values, with the full resonance snapshot
   *  pre-resolved — because an nd computation needs meaning in two places the
   *  bare facade cannot reach on its own:
   *
   *   • the polymorphic INVERSE inside a broadcast — `inverse [large, 3, tall]`
   *     lifts element-wise (operation.ts), and each symbol element's opposite
   *     is a resonant lookup, grounded in the host's corpus exactly as a scalar
   *     inverse is;
   *   • the FUNCTION ARGUMENT of a higher-order op — `reduce(xs, ‹+›)`,
   *     `map(xs, ‹negate›)`: the operator value is resolved by
   *     {@link "./operation.js".OpContext.resolveOp}, which falls through to
   *     the host when the bytes are not a literal surface form.
   *
   *  Both are async, so every SYMBOL span reachable in the operands (recursing
   *  through nd nesting, see {@link "./value.js".symbolSpans}) is resolved ONCE
   *  up front into a synchronous snapshot, and the synchronous kernel computes
   *  against it.  Returns null when the op is unknown or the computation
   *  declines — the "this rule does not fire" contract.
   *
   *  `asSymbol(idx)` keeps an operand opaque (not read as structure or a
   *  number) — the numerical-layer convention where operand 0 is an
   *  expression's bytes; it defaults to "recognise everything", which is what
   *  an nd computation wants. */
  async compute(
    name: string,
    operandBytes: Uint8Array[],
    asSymbol: (idx: number) => boolean = () => false,
  ): Promise<Uint8Array | null> {
    const operands: Value[] = [];
    const spans: Uint8Array[] = [];
    for (let i = 0; i < operandBytes.length; i++) {
      const v = asSymbol(i)
        ? symbol(operandBytes[i])
        : this.alu.recogniseValue(operandBytes[i]);
      operands.push(v);
      symbolSpans(v, spans);
    }
    const resonance = await prefetchResonance(this.resonance, spans);
    return this.alu.applyValues(name, operands, resonance);
  }

  // ── the lex: one reading of the query every recogniser shares ────────────

  /** Lex the query ONCE into a single ascending token stream: the facade's
   *  scanner claims numeric OPERANDS and symbolic OPERATORS, and every maximal
   *  unclaimed run between spacing bytes is a TERM — a word, glyph, or opaque
   *  fragment that may name an operation.  Terms are deliberately bounded by
   *  the spacing floor, not the host's geometric segmentation: perception may
   *  cut mid-word (its segments are grouping capacity, not word boundaries),
   *  while an operation NAME is a notation-level token.  Geometry still
   *  governs what happens BETWEEN tokens (gap bridging, operand reach).
   *
   *  Tokens are disjoint, ascending, and cover every non-spacing byte — so
   *  the gap between consecutive tokens is pure spacing BY CONSTRUCTION, a
   *  structural fact the run recogniser leans on.
   *
   *  A term FLUSH against a numeral is no notation-level token: it is what
   *  is left of a run the numeral was claimed from — the "nd" of "2nd", the
   *  "dogs" of "3dogs" — so it is marked a `fragment`: it names no operation
   *  and is no operand (the "?" of "7?" is not `times`' second operand).  The
   *  numeral keeps its reading (digits ground a quantity wherever they stand,
   *  and "2+2?" or "(3" glue a numeral to bytes that are no token); only the
   *  cut-off rest loses the claim to be one.  An operator is notation, so a
   *  term it bounds stays whole ("-sqrt 9"). */
  private lex(query: Uint8Array): Token[] {
    const { operands, operators } = this.alu.scan(query);
    const lists = this.alu.lists(query);
    const inList = (o: Span) => lists.some((l) => l.i <= o.i && o.j <= l.j);
    const claimed = [
      ...[...lists, ...operands.filter((o) => !inList(o))]
        .map((o): Token => ({ i: o.i, j: o.j, kind: "operand" })),
      // a sign that stands before its operands names its operation as a word does
      ...operators.filter((o) => !inList(o)).map((o): Token => ({
        i: o.i,
        j: o.j,
        kind: this.alu.isPrefix(query.subarray(o.i, o.j)) ? "term" : "operator",
      })),
    ].sort((a, b) => a.i - b.i);
    const tokens: Token[] = [];
    let prev: Token | null = null;
    for (const c of [...claimed, END]) {
      const p = prev?.j ?? 0;
      for (const t of nonSpaceRuns(query, p, Math.min(c.i, query.length))) {
        const fragment = (t.i === p && prev?.kind === "operand") ||
          (t.j === c.i && c.kind === "operand");
        tokens.push({ ...t, kind: "term", ...(fragment && { fragment }) });
      }
      if (c !== END) tokens.push(c);
      prev = c;
    }
    return tokens;
  }

  // ── (1) infix arithmetic ──────────────────────────────────────────────────

  /** The maximal infix-arithmetic runs in the query: an alternation of numeric
   *  operands and SYMBOLIC operators (e.g. "2+3*4"), returned as [start, end)
   *  ranges that begin and end on an operand.
   *
   *  Consecutive tokens may be SEPARATED — "3 + 3" is the same run as "3+3".
   *  The gap between two tokens is a bridgeable separator exactly when the
   *  host's geometric segmenter reads it as at most one coherent run — the
   *  same judgement the perception tree makes about spacing — so no character
   *  is privileged as "the" separator. */
  private arithmeticRuns(
    query: Uint8Array,
    tokens: Token[],
  ): Array<[number, number]> {
    const bridged = (from: number, to: number): boolean =>
      from >= to || this.host.segment(query.subarray(from, to)).length <= 1;
    // An operand bound past its run to a term — the "2" of "x^2+1", the "3" of
    // "2+3*x" — is part of an expression no run of numerals evaluates.
    const open = (at: number, step: 1 | -1): boolean => {
      const [own, op, past] = [
        tokens[at],
        tokens[at + step],
        tokens[at + 2 * step],
      ];
      const flush = (a: Token, b: Token) =>
        step > 0 ? a.j === b.i : b.j === a.i;
      return op?.kind === "operator" && past?.kind === "term" &&
        this.alu.isInfix(query.subarray(op.i, op.j)) &&
        flush(own, op) && flush(op, past);
    };
    const runs: Array<[number, number]> = [];
    let k = 0;
    while (k < tokens.length) {
      if (tokens[k].kind !== "operand") {
        k++;
        continue;
      }
      let end = k;
      while (
        end + 1 < tokens.length &&
        tokens[end + 1].kind !== "term" && // a term breaks the notation
        tokens[end + 1].kind !== tokens[end].kind && // alternates
        bridged(tokens[end].j, tokens[end + 1].i) // pure-spacing gap coheres
      ) end++;
      while (end > k && tokens[end].kind === "operator") end--; // end on operand
      if (end > k && !open(k, -1) && !open(end, 1)) {
        runs.push([tokens[k].i, tokens[end].j]);
      }
      k = end + 1;
    }
    return runs;
  }

  /** The maximal BRACKETED arithmetic runs: like {@link arithmeticRuns} but
   *  grouping brackets participate — an all-'(' term opens depth where an
   *  operand is expected, a term beginning with ')' closes it where an
   *  operator could follow (only its bracket prefix joins the run; anything
   *  after — a trailing "?" — ends it).  A run is recorded only when it is
   *  BALANCED, actually crossed a bracket, and contains an operator — the
   *  bracket-free case is {@link arithmeticRuns}' own.  Evaluation is the
   *  same registry-derived grammar, whose lexer already reads the brackets. */
  private bracketedRuns(
    query: Uint8Array,
    tokens: Token[],
  ): Array<[number, number]> {
    const bracketPrefix = (t: Token, b: number): number => {
      if (t.kind !== "term") return 0;
      let n = 0;
      while (t.i + n < t.j && query[t.i + n] === b) n++;
      return n;
    };
    const allOf = (t: Token, b: number): boolean =>
      bracketPrefix(t, b) === t.j - t.i;
    const bridged = (from: number, to: number): boolean =>
      from >= to || this.host.segment(query.subarray(from, to)).length <= 1;
    const runs: Array<[number, number]> = [];
    let k = 0;
    while (k < tokens.length) {
      const first = tokens[k];
      if (first.kind !== "operand" && !allOf(first, PAREN_OPEN)) {
        k++;
        continue;
      }
      let depth = 0;
      let ops = 0;
      let brackets = 0;
      let expectOperand = true;
      let end = -1; // byte end of the last VALID run state (balanced, after operand/close)
      let endTok = k; // token index just past the accepted prefix
      let m = k;
      let prevJ = -1;
      while (m < tokens.length) {
        const t = tokens[m];
        if (prevJ >= 0 && !bridged(prevJ, t.i)) break;
        if (expectOperand) {
          if (allOf(t, PAREN_OPEN)) {
            depth += t.j - t.i;
            brackets++;
          } else if (t.kind === "operand") {
            expectOperand = false;
            if (depth === 0) {
              end = t.j;
              endTok = m + 1;
            }
          } else break;
        } else {
          const c = bracketPrefix(t, PAREN_CLOSE);
          if (c > 0 && depth > 0) {
            const take = Math.min(c, depth);
            depth -= take;
            brackets++;
            if (depth === 0) {
              end = t.i + take;
              endTok = m + 1;
            }
            // A term with content beyond its usable bracket prefix ("?")
            // ends the run inside the term.
            if (take < t.j - t.i) break;
          } else if (t.kind === "operator") {
            expectOperand = true;
            ops++;
          } else break;
        }
        prevJ = t.j;
        m++;
      }
      if (end >= 0 && ops > 0 && brackets > 0) {
        runs.push([first.i, end]);
        k = endTok;
      } else {
        k++;
      }
    }
    return runs;
  }

  // ── (2) operations named by NAME or MEANING ───────────────────────────────

  /** Recognise and apply the operations the query's TERMS name — the generic,
   *  multimodal path.  A term may name an operation literally (its bytes are a
   *  registered surface form — no resonance cost) or by MEANING (the
   *  host reads it as an operation's concept, any modality).
   *
   *  Recognition PROPOSES, application DISPOSES: a surface form may be shared
   *  by several operations ("zero" is both the constant and solve's
   *  root-finding), so every literal claimant is kept, in registration order,
   *  and the first whose application actually fires wins — disambiguation by
   *  what the query supplies, not by a precedence table.  Recognition runs
   *  CONCURRENTLY — each term's reading is independent — and is memoised in
   *  `readings` across fixpoint rounds (a surviving term is the same token
   *  object), so each term resonates at most once per parse.  Application is
   *  then ordered and deterministic: an EXPRESSION op takes the function that
   *  follows it ({@link applyToExpression}), any other op takes its arity's
   *  worth of operands from the stream ({@link applyToStream}).  Both read
   *  the same composed stream — an expression's TEXT comes from the raw query
   *  bytes by position, so composition never disturbs it, while a composed
   *  operand serves as a finished point/bound or argument. */
  private async operations(
    query: Uint8Array,
    tokens: Token[],
    readings: Map<Token, readonly string[]>,
  ): Promise<ComputedSpan[]> {
    const terms = tokens.filter((t) => t.kind === "term" && !t.fragment);
    const anchors = this.alu.conceptAnchors();
    await Promise.all(terms.map(async (term) => {
      if (readings.has(term)) return;
      const span = query.subarray(term.i, term.j);
      const literal = this.alu.lookupOperator(TEXT.decode(span));
      if (literal.length > 0) {
        readings.set(term, literal);
        return;
      }
      const m = await this.host.meaningOf(span, anchors);
      readings.set(term, m ? [m] : []);
    }));
    const out: ComputedSpan[] = [];
    for (const term of terms) {
      for (const name of readings.get(term)!) {
        const result = this.alu.isExpressionOp(name)
          ? this.applyToExpression(query, name, term, tokens)
          : await this.applyToStream(query, name, term, tokens);
        if (result) {
          out.push(result);
          break; // the first claimant that fires owns the term
        }
      }
    }
    return out;
  }

  /** Apply a NUMERICAL-LAYER op — one whose first operand is an EXPRESSION (a
   *  function), declared by the op's own `expression` trait.  The registry's
   *  arity says how many trailing numeric operands are its points/bounds
   *  (arity − 1); the bytes between the operator and those points — with
   *  non-math filler stripped by {@link cleanExprText} — are the expression,
   *  evaluated by a recursive application of the kernel. */
  private applyToExpression(
    query: Uint8Array,
    name: string,
    term: Span,
    tokens: Token[],
  ): ComputedSpan | null {
    const operands = tokens.filter((t) =>
      t.kind === "operand" && t.i >= term.j
    );
    const arity = this.alu.arityOf(name);
    const points = arity - 1;
    const exprEnd = operands.length > points
      ? operands[operands.length - points].i
      : operands[0]?.i ?? query.length;
    const cleaned = this.cleanExprText(
      TEXT.decode(query.subarray(term.j, exprEnd)),
    );
    if (cleaned.length === 0) return null;
    const args: Uint8Array[] = [UTF8.encode(cleaned)];
    for (const o of operands.slice(-points)) {
      args.push(o.value ?? query.subarray(o.i, o.j));
    }
    if (args.length !== arity) return null; // under-supplied → decline
    const bytes = this.alu.applyBytesTyped(name, args, (idx) => idx === 0);
    if (bytes === null) return null;
    return { i: term.i, j: operands[operands.length - 1].j, bytes };
  }

  /** Apply any other op to the OPERAND STREAM after the operator: the numeric
   *  operands and symbol terms that follow it, merged nearest-first, each
   *  within the host's reach of the token before it — so "sqrt 144",
   *  "gcd 12 18", and "opposite large" are one rule, and the NEAREST token is
   *  the operand ("opposite large 5" inverts "large", not the 5).
   *
   *  It takes all it governs or computes nothing: a variadic op every operand
   *  that runs on ("sum 1, 2 and 3", "max [4,9,2]"), and one of fixed arity none
   *  past it ("sqrt 9 16" is no notation).
   *
   *  Two structural refinements make this read like notation rather than a
   *  special case:
   *
   *   • WORD-INFIX — an under-supplied operator borrows the numeric operand
   *     immediately BEFORE it (within reach), so "7 minus 2" applies
   *     subtract(7, 2) exactly as "7 - 2" would: a synonym is notation too.
   *     Infix means an operand on BOTH sides, so the span always contains the
   *     operator: a unary op after its number ("9 sqrt") is no notation of the
   *     grammar, and firing it over the number alone left the term in the
   *     stream, to fire again forever ({@link parse}, point 3).
   *   • GROUNDED-ONLY SYMBOLS — when every operand is a symbol, what the
   *     kernel knows of them is what resonance grounds (an opposite the
   *     corpus learnt).  A result that read none only rearranged the query's
   *     own bytes — the list "[Baronet,die?]", the rank 0 of "depth of", an
   *     inverse echoing its operand — so the rule stays silent rather than
   *     invent meaning.  Numeric identities ("max 3 7" → "7") are real
   *     results and pass.
   *
   *  A NULLARY op never fires from a bare term: a computation must consume
   *  something, or any prose word that happens to name a constant would be
   *  rewritten.  Symbol operands get their resonance (the opposite each may
   *  need) pre-resolved in one prefetch. */
  private async applyToStream(
    query: Uint8Array,
    name: string,
    term: Token,
    tokens: Token[],
  ): Promise<ComputedSpan | null> {
    const arity = this.alu.arityOf(name);
    if (arity === 0) return null; // a constant consumes nothing → not a rule
    const many = this.alu.isVariadic(name);

    // What the operator governs: as many tokens as it takes, and past them the
    // operands that run on.
    const picked: Token[] = [];
    let from = term.j;
    for (const tok of tokens) {
      if (tok.i < term.j || tok.kind === "operator" || tok.fragment) continue;
      if (tok.i - from > this.host.reach) break; // next token too far
      from = tok.j;
      const runsOn = picked.length > 0 && isOperand(picked[picked.length - 1]);
      if (
        runsOn && (many || picked.length < arity) && this.joins(query, tok)
      ) continue;
      if (picked.length >= arity && !(runsOn && isOperand(tok))) break;
      picked.push(tok);
    }

    // WORD-INFIX: borrow the numeric operand just before the operator.
    let start = term.i;
    const at = tokens.indexOf(term);
    const before = tokens.slice(0, at).filter(isOperand).pop();
    const lent = before && term.i - before.j <= this.host.reach;
    if (lent && picked.length > 0 && picked.length === arity - 1) {
      picked.unshift(before);
      start = before.i;
    } else if (
      arity > 1 && picked.length >= arity && before !== undefined &&
      tokens[at - 1] === before
    ) return null; // one on this side too: more than one reading takes
    const args = picked.map((t) =>
      this.alu.recogniseValue(t.value ?? query.subarray(t.i, t.j))
    );
    // A list alone is the operands of a fold.
    const [only] = args;
    const operands = args.length === 1 && isNd(only) && this.alu.isFold(name)
      ? only.items
      : args;
    // Under-supplied, or an operand it does not take: it computes nothing.
    if (
      many ? operands === args && args.length < arity : args.length !== arity
    ) {
      return null;
    }
    const symbols = picked.flatMap((t, k) =>
      t.kind === "term" ? [query.subarray(t.i, t.j)] : []
    );
    let grounded = false;
    const bytes = await withOppositesOnDemand(
      {
        ...this.resonance,
        opposite: async (b) => {
          const o = await this.resonance.opposite(b);
          grounded ||= o !== null;
          return o;
        },
      },
      symbols,
      (resonance) => this.alu.applyValues(name, operands, resonance),
    );
    if (bytes === null) return null;
    if (symbols.length === picked.length && !grounded) return null;
    return { i: start, j: picked[picked.length - 1].j, bytes };
  }

  /** Whether a term joins operands into one list: it names conjunction, and
   *  between quantities that is what it says (`sum 1, 2 and 3`). */
  private joins(query: Uint8Array, term: Token): boolean {
    return term.kind === "term" && this.alu.lookupOperator(
      TEXT.decode(query.subarray(term.i, term.j)),
    ).includes("and");
  }

  /** Strip non-math filler tokens from a raw expression string — keep numbers,
   *  operators, parens, names the GRAMMAR resolves (unary functions,
   *  registered constants), and single-RUNE identifiers.  The rune rule is the
   *  mirror of {@link "./alu.js".Alu.conceptAnchors}' compound rule: a compound
   *  name carries distributional meaning (it is either a resolvable operation
   *  or filler — "of", "at", "the"), while a bare atom carries none and can
   *  only be the expression's free variable.  Dropping the filler leaves the
   *  evaluator clean notation. */
  private cleanExprText(raw: string): string {
    const g = this.alu.grammar;
    const toks = g.tokenize(raw);
    if (!toks) return ""; // not a tokenizable expression — stay silent
    const keep: string[] = [];
    for (const t of toks) {
      if (
        t.kind !== "name" ||
        g.isFunction(t.text) || g.isConstant(t.text) || t.text.length === 1
      ) {
        keep.push(t.text);
      }
    }
    return keep.join(" ");
  }
}

const UTF8 = new TextEncoder(), TEXT = new TextDecoder();

/** One token of the query's single lex: a numeric OPERAND or symbolic
 *  OPERATOR (the scanner's reading) or an unclaimed TERM between them.  The
 *  stream is ascending and disjoint and covers every non-spacing byte.  A
 *  COMPOSED operand (a collapsed arithmetic run, see {@link compose}) carries
 *  its evaluated `value`; a plain token's value is its own bytes.  A
 *  `fragment` term is the rest of a run a numeral was claimed from — it names
 *  no operation and is no operand ({@link QueryParser.lex}). */
interface Token extends Span {
  kind: "operand" | "operator" | "term";
  value?: Uint8Array;
  fragment?: boolean;
}

const isOperand = (t: Token): boolean => t.kind === "operand";

/** Sentinel closing the lex walk (never emitted). */
const END: Token = { i: Infinity, j: Infinity, kind: "operator" };

/** Collapse each EVALUATED arithmetic run into one virtual OPERAND token
 *  carrying the run's result — the composed stream named operations consume,
 *  so an infix sub-expression is a single finished operand ("sum 1*3 4"
 *  applies add(3, 4)) exactly as the grammar nests expressions.  A run that
 *  did not evaluate keeps its original tokens.  One ascending merge walk. */
function compose(
  tokens: Token[],
  results: ReadonlyArray<{ i: number; j: number; bytes: Uint8Array | null }>,
): Token[] {
  if (results.length === 0) return tokens;
  const sorted = [...results].sort((a, b) => a.i - b.i);
  const out: Token[] = [];
  let k = 0;
  for (const r of sorted) {
    while (k < tokens.length && tokens[k].i < r.i) out.push(tokens[k++]);
    const inside: Token[] = [];
    while (k < tokens.length && tokens[k].j <= r.j) inside.push(tokens[k++]);
    if (r.bytes !== null) {
      out.push({ i: r.i, j: r.j, kind: "operand", value: r.bytes });
    } else out.push(...inside);
  }
  out.push(...tokens.slice(k));
  return out;
}

/** The AUTHORITY law: a span strictly contained in a larger computed span is
 *  that computation's material — the outer computation consumed it — so only
 *  the outermost readings survive.  Overlapping-but-not-nested spans are
 *  rival readings the host's search may still weigh against each other. */
function authoritative(spans: ComputedSpan[]): ComputedSpan[] {
  return spans.filter((s) =>
    !spans.some((o) =>
      o !== s && o.i <= s.i && s.j <= o.j && o.j - o.i > s.j - s.i
    )
  );
}

/** Keep the first occurrence of each (span, bytes) result. */
function dedup(spans: ComputedSpan[]): ComputedSpan[] {
  const seen = new Set<string>();
  return spans.filter((s) => {
    const key = s.i + "," + s.j + "," + latin1(s.bytes);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
