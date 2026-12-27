---
sidebar_position: 9
title: Meta Diagnostics
description: Complete reference of meta-system error codes (M0xx–M6xx), expression-position meta-function errors (E0410, E0441–E0446), attribute warnings (W0400–W0403), stage warnings (W1000–W1002), and meta-linter advisories.
---

# Meta subsystem diagnostics

The metaprogramming subsystem emits structured diagnostics through the standard
compiler diagnostic pipeline (`verum build`, `verum check`, and the LSP).

This page documents every code emitted by:

1. **Meta-function & attribute validation** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Meta evaluator, sandbox, quoting, and hygiene**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Meta linter** (`crates/verum_compiler/src/meta/linter/`) — security and
   safety checks on `meta fn` bodies.

## Quick Start {#quick-start}

Call implemented expression-position meta-functions (`@file()`, `@stringify(...)`)
whose exact arities are validated by the compiler registry:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Expression-position meta-function errors (`E0410`, `E0441`–`E0446`)

Validated against the single `verum_ast::meta_fn::REGISTRY` authority before
type inference:

| Code | Condition |
|------|-----------|
| `E0410` | Unknown meta-function: `@name(...)` names neither a registered compiler meta-function, nor `@builtin_*`, nor a `meta` declaration in scope. |
| `E0441` | `@name(...)` names a declared `meta` macro in scope, but expression-level macro expansion is not yet lowered. |
| `E0442` | `@name(...)` is registered with `Status::Unimplemented` (reserved by the language, no lowering exists). |
| `E0443` | Meta-function called with the wrong number of arguments (`Arity` violation). |
| `E0444` | Meta-function argument violates its `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), or a cubical type marker is used in value position. |
| `E0445` | Compile-time error raised by the program's own `@error("...")` call. |
| `E0446` | Non-zero-arity meta-function named bare without parentheses (cannot be passed as a value; wrap in a lambda). |
| `E0000` / `W0000` | Diagnostic raised inside a `meta fn` via the `compile_error` / `compile_warning` builtins (`using [CompileDiag]`); in expression position, use `@error("...")` (`E0445`) or `@warning("...")`. |

## Declaration attribute, derive, and stage warnings

| Code | Category | Meaning |
|------|----------|---------|
| `W0400` | Attribute | Unknown attribute (accepted as a no-op warning in default validation mode). |
| `W0401` | Attribute | Valid attribute placed on an unsupported target (note: `@repr` on a function is an unconditional compile error). |
| `W0402` | Attribute | Conflicting attributes on one item (e.g. `@cold` + `@hot`), or unknown attribute rejected in strict mode (`allow_unknown = false`). |
| `W0403` | Attribute | Duplicate non-repeatable attribute on one item (e.g. two `@verify` or two `@inline` attributes). |
| `W0507` | Derive | `@derive(...)` was accepted syntactically but generates no implementation for the requested protocol on this type. |
| `W1000` | Staging | Stage mismatch in a `quote` expression. |
| `W1001` | Staging | Unused meta stage. |
| `W1002` | Staging | Stage downgrade warning. |

## Meta-evaluator error codes (`M0xx`–`M6xx`)

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) groups compile-time
evaluation errors into seven numbered families. Selected codes also carry an
equivalent standard `E`-code suffix (noted in parentheses) for tooling
compatibility.

### `M0xx` — Core meta errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Meta function not found in scope |
| `M002` | `MetaArityMismatch` | Wrong number of arguments to a meta function |
| `M003` | `TypeMismatch` (`E101`) | Type mismatch in a meta expression |
| `M004` | `MetaEvaluationFailed` | General compile-time evaluation failure |
| `M005` | `CircularDependency` | Circular call dependency between meta functions |
| `M006` | `InvalidMetaStage` | Invalid stage level in `meta(N)` or `quote(M)` |
| `M007` | `MetaStageMismatch` | Stage coherence violation (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | Meta function has side effects disallowed at compile time |

### `M1xx` — Meta builtin errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M101` | `UnknownBuiltin` | Unknown meta builtin name |
| `M102` | `ArityMismatch` | Wrong number of arguments to a meta builtin |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Argument type does not match builtin signature |
| `M104` | `BuiltinEvalError` | Meta builtin execution failed |
| `M105` | `BuiltinNotAvailable` | Builtin is not available at the current stage |
| `M106` | `AssertionFailed` | Assertion failed during compile-time execution |

### `M2xx` — Meta context errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M201` | `MissingContext` (`E100/E101`) | Builtin requires a context not declared in `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Unknown context name in a `using` clause |
| `M203` | `ContextCapabilityDenied` | Operation denied by the active context's capabilities |
| `M204` | `ContextScopeViolation` | Meta context used outside its valid scope |
| `M205` | `DuplicateContext` | Same context listed more than once in `using [...]` |

### `M3xx` — Sandbox and resource-limit errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M301` | `ForbiddenOperation` (`E103`) | Operation forbidden in the meta sandbox (clock, RNG, process spawn, FFI, mutable global) |
| `M302` | `MemoryLimitExceeded` | Memory budget exceeded (sandbox default: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Recursion depth exceeded (sandbox default: `1_000`) |
| `M304` | `IterationLimitExceeded` | Loop iteration budget exceeded (sandbox default: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Execution time budget exceeded (sandbox default: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | File or network I/O attempted in meta context |
| `M307` | `UnsafeNotAllowed` (`E103`) | `unsafe` construct attempted in meta context |
| `M308` | `PathTraversalBlocked` | Absolute path, `..` traversal, or escaping symlink blocked in `BuildAssets` |

When hitting `M301` or `M306`, switch to the sanctioned compile-time
alternative: `BuildAssets.load_text` / `BuildAssets.load` for project-scoped
read-only files, `ProjectInfo.package_version()` / `ProjectInfo.target_triple()`
for deterministic build metadata, and `Hygiene.gensym(...)` for unique
identifiers.

### `M4xx` — Quote and hygiene errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M400` | `InvalidQuoteSyntax` | Malformed syntax inside a `quote { ... }` block |
| `M401` | `UnquoteOutsideQuote` | `$` splice used outside any enclosing `quote` block |
| `M402` | `HygieneViolation` | Accidental name capture detected by hygiene checking |
| `M403` | `GensymCollision` | Internal generated-symbol collision |
| `M404` | `ScopeResolutionFailed` | Binding cannot be resolved in generated code |
| `M405` | `QuoteStageError` | Invalid target stage (`quote(target)` where `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` called on a type without a compile-time token representation |
| `M407` | `InvalidTokenTree` | Malformed token tree inside a quote |
| `M408` | `CaptureNotDeclared` | Identifier captured without an explicit binding or parameter splice |
| `M409` | `RepetitionMismatch` | Mismatched sequence lengths in `$[for ...]` expansion |

### `M5xx` — Type-level computation errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M501` | `TypeReductionFailed` | Type-level computation failed to reduce |
| `M502` | `NormalizationDiverged` | Type normalization exceeded iteration bound |
| `M503` | `SMTVerificationFailed` | SMT solver could not verify a type constraint |
| `M504` | `ProofConstructionFailed` | Failed to construct proof term for goal |
| `M505` | `RefinementViolation` | Refinement predicate violated at compile time |
| `M506` | `MetaWhereUnsatisfied` | `where meta` constraint not satisfied |

### `M6xx` — Const evaluation errors

| Code | Variant | Meaning |
|------|---------|---------|
| `M601` | `NonConstExpression` | Expression cannot be evaluated at compile time |
| `M602` | `ConstOverflow` | Integer overflow during const evaluation |
| `M603` | `DivisionByZero` | Division by zero during const evaluation |
| `M604` | `ConstTypeMismatch` | Type mismatch in a const expression |
| `M605` | `IndexOutOfBounds` | Array or slice index out of bounds in const evaluation |
| `M606` | `PatternNotExhaustive` | Non-exhaustive patterns in a const `match` |
| `M607` | `NoMatchingArm` | No matching arm in a const `match` |

## Emitting diagnostics from meta functions (`CompileDiag`)

Meta authors report caller-facing diagnostics through `core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

There is no `abort` method: emit diagnostics and return `TokenStream.empty()`
so compilation reports all findings in a single pass. `CompileDiag.has_errors()`,
`.error_count()`, and `.warning_count()` inspect accumulated counts.

For multi-span diagnostics with fix suggestions, use `DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Meta linter advisories (`MetaLinter`)

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) checks
`meta fn` bodies against eighteen security and safety patterns:

- **Security errors (always `error`):** SQL injection, command injection, path
  traversal, dynamic code execution, unsafe memory access, hidden I/O, global
  mutation, and sensitive data exposure.
- **Safety and performance warnings (default `warning`):** string concatenation
  with external inputs, unsafe format interpolation, type confusion, unchecked
  casts, possible compile-time panics (`panic` / `unwrap`), unbounded
  recursion, unbounded loops, runtime API access, non-deterministic operations,
  excessive resource usage, and cyclomatic complexity above threshold.
- **Annotation enforcement:** a function marked `@safe` that triggers any
  unsafe pattern fails with a lint error; an unannotated function with unsafe
  patterns receives a warning and is auto-marked `@unsafe`.

## Reading a diagnostic

Every diagnostic reports severity, code, message, primary span, and optional
secondary spans, notes, and help lines:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` and `verum check` render diagnostics in human-readable form on
stderr (neither command currently accepts a `--format json` flag). Machine-readable
JSON diagnostics are available through the LSP and on commands that support
JSON output, such as `verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json`, and
`verum verify --lsp-mode`.

## See also

- **[Compilation model](./compilation-model)** — sandbox rules and resource
  budgets.
- **[Quote and hygiene](./quote-and-hygiene)** — sets-of-scopes hygiene and
  `M400`–`M409`.
- **[Staging](./staging)** — stage arithmetic and `M006` / `M007` / `M405` /
  `M406`.
- **[Reference → meta functions](/docs/reference/meta-functions)** — `E0410`
  and `E0441`–`E0446`.
- **[stdlib → meta](/docs/stdlib/meta)** — `CompileDiag` API reference.
