---
sidebar_position: 9
title: Meta Functions
description: The complete registry of @-prefix compile-time functions and expression-position compiler primitives.
---

# Meta Functions

Verum uses the `@` prefix consistently for compile-time and compiler-intrinsic
constructs: declaration attributes (`@derive(Clone)`), user-defined macros
(`@sql_query("...")`), and the expression-position **meta functions**
documented here. No Rust-style `!` suffix exists anywhere in the language.

The compiler validates every expression-position `@name(...)` call against a
single authoritative registry (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
shared by the parser (`verum_fast_parser`), type checker (`verum_types`), and
VBC code generator (`verum_vbc`).

## Mental model and grammar

The grammar enumerates twenty-one core meta-function names directly under
`meta_function_name`; the remaining registered expression-position forms reach
expression position through `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

A minimal example combining compile-time configuration, token stringification,
and polymorphic numeric operations:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Registry enforcement and diagnostics

Every `@name(...)` in expression position is checked against
`verum_ast::meta_fn::REGISTRY` (plus the open `@builtin_*` namespace) before
type inference assigns a result type. Nothing silently falls through to `Unit`
or `nil`.

| Code | Condition | Example |
|------|-----------|---------|
| `E0410` | Unknown meta-function (hard compile error): `@name` is neither in `verum_ast::meta_fn::REGISTRY`, nor in `@builtin_*`, nor a `meta` declaration in scope. Includes a "did you mean" suggestion when within edit distance 3. | `@zzznotathing(1)` |
| `E0441` | `@name` matches a `meta` macro declared in the module, but expression-level macro expansion is not yet lowered. | `@my_macro(1)` |
| `E0442` | `@name` is registered with `Status::Unimplemented` (reserved by the language, no lowering exists). Refused by name rather than returning `nil`. | `@type_name(Int)` |
| `E0443` | Argument count violates the registered `Arity` contract (`Exact`, `Range`, or `AtLeast`). | `@abs(1, 2, 3)` or `@abs()` |
| `E0444` | Argument kind violates the registered `ArgKind` contract (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), or a cubical type marker is used in value position. | `@sqrt("text")` or `@intrinsic(foo)` |
| `E0445` | Compile-time diagnostic raised by the program's own `@error("...")` call. | `@error("unsupported target")` |
| `E0446` | Non-zero-arity meta-function named bare without parentheses (cannot be passed as a first-class value; wrap in a lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Bare @name vs @name()"}

Zero-arity meta-functions (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) may be written with or without parentheses:
`@file` and `@file()` are identical.

Meta-functions with non-zero exact arity cannot be passed bare as function
values. Wrap them in a lambda:

```verum
// Refused with E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Valid:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Compile-time evaluation and cubical intervals

### `@const(expr, ...)`

- **Arity:** `AtLeast(1)` (`[Any]`) · **Grammar list:** yes · **Status:** Implemented

Forces compile-time evaluation of an expression in contexts where constant
evaluation is required (for example array sizes or constant declarations).
`@const` requires compile-time value lowering; an expression that cannot be
materialised before VBC code generation is rejected.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Cubical interval primitives

Six registered interval operations execute in the cubical type kernel with
checked `Interval` operands:

| Function | Arity | Arguments | Returns | Status |
|----------|-------|-----------|---------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implemented |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implemented |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implemented |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implemented |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implemented |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implemented |

- `@builtin_i0` and `@builtin_i1` produce the interval endpoints `0` and `1`.
- `@builtin_interval_rev(i)` computes endpoint reversal (`1 - i`).
- `@builtin_interval_meet(i, j)` and `@builtin_interval_join(i, j)` compute the
  De Morgan lattice meet (`i ∧ j`) and join (`i ∨ j`).
- `@builtin_interval_eq(i, j)` compares two interval terms for equality.

### `Glue` on the empty face {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` constructs a value of `Glue<A>(@builtin_i0, family, evidence)`. Pass the primitive endpoint directly. A variable named `i0` cannot establish that the face is empty. The compiler checks `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (where `core.math.hott.I` is the stdlib alias for `Interval`), and `base: A`. There are no walls on this face, so no equivalence map runs.

Repeated projections can return the same base. To preserve ownership, `@builtin_glue_empty` rejects an affine base or an exclusive borrow with `E405`.

`@builtin_unglue(g)` returns the global base of type `A` stored in the checked value `g`. Passing a value outside `Glue` raises `E0444`. This runtime rule does not construct graphs on nonempty faces or admit unchecked `Glue` terms in the kernel.

### The open `@builtin_*` namespace

The `@builtin_*` namespace includes the registered interval and `Glue` operations above. For names without an entry in `REGISTRY`, the compiler uses the standard-library declaration and any dedicated typing rule. The following cubical operations have their own rules.

- `@builtin_hcomp(phi, walls, base)` — homogeneous composition over an interval
  extent `phi: Interval`, wall family `Interval -> A`, and base witness `base: A`
  (3 arguments).
- `@builtin_path_app(p, i)` — applies a cubical `Path` `p` at `i: Interval`
  (2 arguments).
- `@builtin_transport(p, x)` — transports `x` along a path of types `p`
  (2 arguments).

Using a cubical **type** marker (such as a type-level `@builtin_*` alias
target) in value position is rejected with `E0444`.

## Compile-time diagnostics

### `@error("msg")`

- **Arity:** `Exact(1)` (`[TextLiteral]`) · **Grammar list:** yes · **Status:** Implemented

Emits a compile-time error (`E0445`) carrying the literal message and aborts
compilation. The argument must be a text literal (`E0444` otherwise).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")`

- **Arity:** `Exact(1)` (`[TextLiteral]`) · **Grammar list:** yes · **Status:** Implemented

Emits a compile-time warning carrying the literal message and continues
compilation, evaluating to `()`. The argument must be a text literal.

```verum
@warning("deprecated configuration flag enabled");
```

## Token manipulation

### `@stringify(expr)`

- **Arity:** `Exact(1)` (`[Any]`) · **Grammar list:** yes · **Status:** Implemented

Returns the formatted source text of `expr` as a compile-time `Text` constant
without evaluating `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)`

- **Arity:** `AtLeast(0)` (`[Any]`) · **Grammar list:** yes · **Status:** Implemented

Folds zero or more literal arguments into a single `Text` constant at compile
time. `@concat()` with zero arguments is valid and evaluates to the empty
string `""`. Non-literal arguments are refused at lowering time.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Build configuration

### `@cfg(predicate)`

- **Arity:** `Exact(1)` (`[CfgPredicate]`) · **Grammar list:** yes · **Status:** Implemented

Evaluates a compile-time configuration predicate via `CfgEvaluator` and
produces a `Bool` constant. Supported predicate forms:

- Feature flag: `@cfg(feature = "async")`
- Target OS / arch / pointer width / endian: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Platform family / mode: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Combinators: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

As a declaration or block attribute, `@cfg` excludes inactive items, methods,
variant cases, payload fields, and statement blocks before type checking. See
[Attributes](/docs/language/attributes#conditional-compilation-cfg) and
[Attribute Registry](/docs/reference/attribute-registry#conditional-compilation).

## Source location

All five source-location meta-functions take zero arguments (`Exact(0)`), are
listed in `meta_function_name`, and may be written bare (`@file`) or called
(`@file()`).

:::caution{title="Current codegen output for @file, @line, and @column"}

`@module()` and `@function()` produce the enclosing module path and function
name. `@line()` and `@column()` currently evaluate to `0`, and `@file()`
returns the enclosing module prefix while per-call source positions are not
yet threaded into VBC code generation.

:::

### `@file()`

Returns the current source location file identifier as `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()`

Returns the source line number as `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()`

Returns the 1-based source column number as `Int`.

### `@module()`

Returns the current module's dotted path as `Text` (for example
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()`

Returns the enclosing function's simple name as `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numeric

Fourteen numeric meta-functions lower directly to single VBC instructions. They
enter expression position through `meta_call`, and every one is implemented
with fixed arity and numeric argument checks.

Five are **polymorphic over `Numeric`** (`Int` or `Float`): if all arguments
are `Int`, the result is `Int`; if any argument is `Float`, the result widens
to `Float`:

| Function | Arity | Arguments | Returns | Status |
|----------|-------|-----------|---------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` or `Float` | Implemented |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` or `Float` | Implemented |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` or `Float` | Implemented |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` or `Float` | Implemented |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` or `Float` | Implemented |

Nine are **float-in, `Float`-out** (integer arguments coerce):

| Function | Arity | Arguments | Returns | Status |
|----------|-------|-----------|---------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implemented |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Polymorphic Int recurrence:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Backend escape hatches

These low-level forms target VBC, inline assembly, LLVM, or MLIR directly.
Application code should prefer normal standard-library functions; these names
exist primarily for `core/` and low-level systems code.

| Function | Arity | Arguments | Returns | Status | Notes |
|----------|-------|-----------|---------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferred from intrinsic | Implemented | Dispatches a named VBC intrinsic. First argument must be a text literal (`E0444` on bare identifiers). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | context-inferred | Implemented | Emits a VBC intrinsic by bare opcode identifier (used in `core/math/`). First argument must be an identifier. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implemented | Inline assembly / barrier statement (e.g. `@asm("lfence")`). Evaluates to `()` as a no-op in the sequential Tier 0 interpreter; native emission targets Tier 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | context-inferred / `()` | Implemented | LLVM-backend escape hatch in expression position; evaluates to `()` in Tier 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | context-inferred / `()` | Implemented | Usually written as a declaration attribute (`@llvm_only(reason = "...")`); also accepted in expression position with the same lowering as `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Unimplemented** (`E0442`) | Reserved; refused at call time. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Unimplemented** (`E0442`) | Reserved; refused at call time. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Unimplemented** (`E0442`) | Reserved; refused at call time. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Unimplemented** (`E0442`) | Reserved; refused at call time. |

## Runtime introspection

| Function | Arity | Arguments | Returns | Status | Notes |
|----------|-------|-----------|---------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implemented | Extracts the discriminant tag index of a sum-type value via VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Unimplemented** (`E0442`) | Reserved; refused at call time. |

## Error handling and async

| Function | Arity | Arguments | Returns | Status | Notes |
|----------|-------|-----------|---------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implemented | Evaluates `expr` (invoking a zero-argument closure if given) inside a VBC `TryBegin`/`TryEnd` boundary, returning `Result.Ok(v)` or `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implemented | Captures CBGR memory-safety violations from `expr` or a zero-argument closure as `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implemented | Runs an async expression synchronously in Tier 0 and produces its result. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implemented | Accepts 1 or 2 arguments (used both as a 1-argument nursery modifier such as `nursery @timeout(100.ms) { ... }` and in 2-argument call form); yields the evaluated first argument. |

## Memory and CBGR

| Function | Arity | Arguments | Returns | Status | Notes |
|----------|-------|-----------|---------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implemented | Transfers ownership of `val` and suppresses its destructor. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implemented | Tests reference/pointer identity (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implemented | Reads the CBGR generation carried by a reference. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implemented | Reads the CBGR generation stored in the allocation header. |

## Collections and unwrapping

| Function | Arity | Arguments | Returns | Status | Notes |
|----------|-------|-----------|---------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implemented | Extracts payload field 0 of a `Maybe<T>` or data-carrying variant; panics if absent. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implemented | Allocates an empty `List<T>` with an optional capacity hint. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implemented | Allocates an empty packed-byte `List<Byte>` (1 byte per element; defaults to capacity 16 when omitted). |

## Type introspection

:::caution{title="Reserved and refused (E0442)"}

All thirteen expression-position type-introspection meta-functions below are
registered in `verum_ast::meta_fn::REGISTRY` with `Status::Unimplemented`.
Calling any of them in expression position is refused with `E0442` naming the
meta-function rather than returning `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

For size, alignment, stride, type name, and type ID, use
[Type Properties](/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). Inside `meta fn` declarations, use the
`TypeInfo` meta-context (`core.meta.contexts.TypeInfo`).

:::

All type-taking forms pass the type as a **positional argument** in
parentheses (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), not as a
generic type argument.

| Function | Arity | Arguments | Grammar list | Intended return | Status |
|----------|-------|-----------|--------------|-----------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | yes | `Text` (prefer `T.name`) | **Unimplemented** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | yes | `List<(Text, Type)>` | **Unimplemented** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | yes | `Type` | **Unimplemented** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | yes | `List<(Text, Type)>` | **Unimplemented** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | yes | `List<(Text, Type)>` | **Unimplemented** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | yes | field expression | **Unimplemented** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | yes | `Bool` | **Unimplemented** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | yes | `Bool` | **Unimplemented** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | yes | `Bool` | **Unimplemented** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | yes | `Bool` | **Unimplemented** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (use `T.size`) | **Unimplemented** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (use `T.alignment`) | **Unimplemented** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (use `T.id`) | **Unimplemented** (`E0442`) |

### Intended surface signatures

- **`@type_name(T)`** — canonical name of `T` as `Text` (for example
  `"cog.models.User"`). Equivalent to `T.name`.
- **`@type_of(expr)`** — compile-time type value of `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — field descriptors of a record type
  in declaration order.
- **`@variants_of(T)`** — variant descriptors of a sum type.
- **`@field_access(instance, "field")`** — compile-time field access by literal
  field name.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool` classification
  predicates.
- **`@implements(T, P)`** — `Bool` protocol conformance test.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — superseded by type
  properties `T.size`, `T.alignment`, and `T.id`.

```verum
// Intended reflection shape inside a meta fn (using TypeInfo methods):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Build-asset and project-info meta builtins

:::caution{title="Not in the @-expression registry (E0410 if called with @)"}

The asset-loading and version-stamping helpers below are registered as
meta-interpreter builtins under `BuildAssets` and `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` and
`project_info.rs`), **not** in `verum_ast::meta_fn::REGISTRY`. Writing
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()`, or `@project_build_time_ms()` in ordinary
expression position fails with hard compile error `E0410`.

Inside a `meta fn`, access build assets and project metadata through the
`BuildAssets` and `ProjectInfo` contexts (`core.meta.contexts`).

:::

### Build-asset sandbox builtins (`BuildAssets`)

All paths are resolved relative to the project root and configured asset
directories:

- Absolute paths (such as `/etc/passwd`) are rejected before any filesystem
  call.
- Path traversal (`..`) fails with a sandbox error.
- Symlinks escaping the project root fail the path-resolution check.
- Paths are literal project-relative paths with no environment-variable
  expansion.

| Builtin | Signature | Description | `@`-expr status |
|---------|-----------|-------------|-----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Load file bytes relative to project root | `E0410` as `@embed` (meta builtin only) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Recursively match project files in lexicographic order (max walk depth 64; supports `*`, `?`, and standalone `**`) | `E0410` as `@embed_glob` (meta builtin only) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Read UTF-8 text relative to project root | meta builtin only |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Parse a root-table TOML file into a compile-time `Map` | meta builtin only |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Parse a TOML file (`1` arg returns `Map<Text, Any>`); with `fn_name` (`2` args), invoke user `meta fn` `fn_name` on that map and return `Any` (typically `List<Item>`) | `E0410` as `@codegen` (meta builtin only) |
| `asset_exists(path)` | `(Text) -> Bool` | Check whether an asset path exists | meta builtin only |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | List directory entries under project root | meta builtin only |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Return `(size, mtime_ns, is_dir, is_file, is_symlink)` | meta builtin only |

### Version-stamping builtins (`ProjectInfo`)

The pipeline populates project metadata (`Verum.toml` version, git revision,
and build timestamp) into the meta context. When git revision or system clock
capture is unavailable (or not populated in the meta context),
`project_git_revision()` falls back to `""` and `project_build_time_ms()`
falls back to `0`:

| Builtin | Signature | Fallback | `@`-expr status |
|---------|-----------|----------|-----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` as `@version_stamp` (meta builtin only) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` as `@project_git_revision` (meta builtin only) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` as `@project_build_time_ms` (meta builtin only) |

## Complete registry summary {#complete-registry-summary-all-66-rows-builtin}

All 68 registered entries below match `crates/verum_ast/src/meta_fn.rs::REGISTRY`
verbatim (plus the open `@builtin_*` namespace). Rows marked **Unimplemented**
are refused with `E0442` at call time.

| Meta function | Arity | Arg kinds | Grammar list | Returns | Status |
|---------------|-------|-----------|--------------|---------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | yes | value of expr | Implemented |
| `@builtin_i0` | `Exact(0)` | `[]` | no | `Interval` | Implemented |
| `@builtin_i1` | `Exact(0)` | `[]` | no | `Interval` | Implemented |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | no | `Interval` | Implemented |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implemented |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implemented |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | no | `Bool` | Implemented |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | no | `Glue<A>(@builtin_i0, family, evidence)` | Implemented |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | no | `A` | Implemented |
| `@builtin_*` (open namespace) | declaration-defined | declaration-defined | no | declaration-defined | declaration-defined |
| `@error` | `Exact(1)` | `[TextLiteral]` | yes | `!` (`E0445`) | Implemented |
| `@warning` | `Exact(1)` | `[TextLiteral]` | yes | `()` | Implemented |
| `@stringify` | `Exact(1)` | `[Any]` | yes | `Text` | Implemented |
| `@concat` | `AtLeast(0)` | `[Any]` | yes | `Text` | Implemented |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | yes | `Bool` | Implemented |
| `@file` | `Exact(0)` | `[]` | yes | `Text` | Implemented (module prefix) |
| `@line` | `Exact(0)` | `[]` | yes | `Int` | Implemented (returns `0`) |
| `@column` | `Exact(0)` | `[]` | yes | `Int` | Implemented (returns `0`) |
| `@module` | `Exact(0)` | `[]` | yes | `Text` | Implemented |
| `@function` | `Exact(0)` | `[]` | yes | `Text` | Implemented |
| `@type_name` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | yes | — | Unimplemented (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | yes | — | Unimplemented (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | yes | — | Unimplemented (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | no | — (use `T.size`) | Unimplemented (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | no | — (use `T.alignment`) | Unimplemented (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | no | — (use `T.id`) | Unimplemented (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | no | intrinsic-defined | Implemented |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | no | context-inferred | Implemented |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | no | — | Unimplemented (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | Unimplemented (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | Unimplemented (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | `()` | Implemented |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | context-inferred | Implemented |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | no | context-inferred | Implemented |
| `@with_params` | `AtLeast(1)` | `[Any]` | no | — | Unimplemented (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | no | `Int` | Implemented |
| `@has_gpu` | `Exact(0)` | `[]` | no | — | Unimplemented (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | no | `Int` or `Float` | Implemented |
| `@sqrt` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@sin` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@cos` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@tan` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@log` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@exp` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@floor` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@ceil` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@round` | `Exact(1)` | `[Float]` | no | `Float` | Implemented |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` or `Float` | Implemented |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` or `Float` | Implemented |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | no | `Int` or `Float` | Implemented |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` or `Float` | Implemented |
| `@catch` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implemented |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implemented |
| `@block_on` | `Exact(1)` | `[Any]` | no | `T` | Implemented |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | no | `T` | Implemented |
| `@forget` | `Exact(1)` | `[Any]` | no | `()` | Implemented |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | no | `Bool` | Implemented |
| `@get_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implemented |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implemented |
| `@unwrap` | `Exact(1)` | `[Any]` | no | `T` | Implemented |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<T>` | Implemented |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<Byte>` | Implemented |

## See also

- **[Attributes](/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, and declaration attribute rules.
- **[Attribute Registry](/docs/reference/attribute-registry)** — every
  registered declaration attribute with targets and semantics.
- **[Metaprogramming](/docs/language/meta/overview)** — `meta fn`,
  `quote`, and staged macros.
- **[Built-in Functions](/docs/reference/builtins)** — runtime
  counterparts (`print`, `assert`, `panic`).
- **[Type Properties](/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride`, and `T.id`.
