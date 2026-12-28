---
sidebar_position: 2
title: Style guide
description: Naming, formatting, imports, idioms — the conventions the stdlib follows.
---

# Style guide

Conventions used by `core/` and the compiler itself. Applied by
`verum fmt`; enforced (with overrides) by `verum lint`.

## Quick Start {#quick-start}

Reference snippet following every naming and formatting rule in this guide
(`SCREAMING_SNAKE_CASE` constants, `UpperCamelCase` types and variants,
`snake_case` functions, and qualified variant matching):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Cheat sheet at a glance {#style-cheat-sheet}

| Element | Convention | Example |
|---|---|---|
| Types, records, sum variants, protocols | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Functions, methods, locals, fields, modules | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Constants & statics | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibility | `public`, `public(cog)`, `public(super)`, private default | `public fn open(...)` |
| Formatting (`verum.toml` `[fmt]`) | 4 spaces, `max_width = 100`, trailing commas, sorted mounts | `verum fmt --check` |
| Tests | Top-level `@test` / `@property` under `tests/*.vr` | `verum test` |

## Naming

### Types

`UpperCamelCase`. Type constructors (variants) use the same case.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protocols

`UpperCamelCase`, usually a verb or adjective.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Functions, methods, variables

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Constants & statics

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Modules

`lower_snake_case`, singular for concepts, plural when the module
collects instances.

```
core.net.tcp           // concept
core.collections       // collection of types
core.math.linalg       // sub-area
```

### Generic parameters

One letter, capitalised, meaningful when possible. Use `T` for single
type params, `K`/`V` for keys/values, `E` for errors, `F` for
functions, `S` for state, `I` for iterators.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Lifetimes

Verum does not require lifetime annotations in signatures — CBGR and
escape analysis manage reference safety. Lifetime tokens (`'a`, `'b`)
are accepted by the parser for readability or migration from other
languages, but they are discarded and do not enforce borrow constraints.
Omit them in idiomatic Verum code.

## Formatting

`verum fmt` is the arbiter. Key rules it enforces:

- **4-space indentation.** No tabs.
- **Line width 100 characters.** Exceptions for URLs and long
  literals.
- **Trailing commas** in multi-line lists / tuples / records.
- **One statement per line.** Exception: one-line control flow
  (`if x { foo() } else { bar() }`) up to 80 chars.
- **Type ascriptions go with the binding**: `let x: Int = 42;`, not
  `let x = 42 : Int;`.

### Braces

Opening brace on the same line as the declaration:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Never:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Field initialisers

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` for record update goes last, with no trailing comma:

```verum
let v2 = User { name: "Bob", ..user };
```

## Imports

### Ordering

1. Standard library (`mount core.*`).
2. External cogs.
3. Current cog (`mount self.*`, `mount super.*`, `mount cog.*`, or child-relative `mount .submod.*`).

One blank line between groups. Within a group, alphabetical.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Illustrative external cogs
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Glob imports

Allowed for prelude-style modules (`mount core.*`). Avoid elsewhere;
be explicit about what you're bringing in.

## Visibility

- Default to private. Use `public` (`pub` is an accepted synonym) for
  the exported API.
- Use `public(cog)` (or `pub(cog)`) to express cog-scoped access.
  `internal` is a distinct modifier and remains limited to the defining
  module in the access checker.
- Check the [import visibility limitations](/docs/language/modules#visibility)
  before relying on restricted access: source imports can refuse these items,
  and some project loading paths do not preserve their restrictions.
- Documented public items get `///` doc-comments.

## Documentation

- `///` doc comments attach to the following item.
- `//!` inner doc comments attach to the enclosing module.
- Prefer example-heavy doc comments; the standard library uses them heavily.

```verum
/// Double the value, saturating at `Int.MAX`.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Errors

- Prefer a typed error sum type over text errors for non-trivial functions:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Reserve `core.base.Error` (the text-based catch-all) for quick
  scripts and the innermost wrapper.
- Implement `Display` (and `Debug` where useful) explicitly for your error
  types so error chains render clearly, and use `@derive(Clone, Eq)` for
  structural equality and cloning (avoid `@derive(Debug, Display, Error)` on
  the ordinary source path, which emits `W0507`).

## Refinement conventions

- Keep refinements short and decidable. Long ones belong in pure
  helpers with a named predicate.

  ```verum
  // Good
  type Positive is Int { self > 0 };

  // Refactor
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Don't refine for decoration. If no caller or callee benefits, drop
  the refinement.

## References

- Default to `&T`. Let escape analysis promote.
- Use `&checked T` when you want a compile-time guarantee that the
  check was elided (critical hot paths).
- Use `&unsafe T` only with a `// SAFETY: ...` comment explaining
  the obligation.

## Context clauses

- List injected dependencies in logical order: data resources first,
  logging or notification contexts second, instrumentation/metrics third.
  (Contexts declare runtime dependency injection via `using [...]`;
  compiler-inferred computational properties such as `Pure`, `IO`,
  `Async`, or `Mutates` are tracked separately and never appear in
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Declare exactly what you use — don't add a context "just in case".
  The static analyser flags unused contexts.

## Async

- Name async futures after the task, not the state: `fetch_user`, not
  `user_future`.
- Prefer short `.await` chains over deep nested `match` on `Poll`.
- Prefer `nursery { }` over freestanding `spawn` for concurrent work
  that needs to complete before the caller returns.

## Tests

- Keep tests under `tests/`, separate from `src/` — `verum test`
  discovers `.vr` files recursively under `tests/`.
- Use `@test` for unit and integration cases, `@test_case(...)` for
  parameterised cases, and `@property` for property-based tests.
- Name tests `fn test_<what>_<circumstance>()` or `fn <what>_should_<outcome>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Commit messages (cog-wide convention)

```
feat(area): ...       - new feature
fix(area): ...        - bug fix
perf(area): ...       - performance improvement
refactor(area): ...   - no functional change
docs(area): ...       - documentation only
test(area): ...       - tests only
build(area): ...      - build system
```

## Formatter configuration

Configure `verum fmt` in `verum.toml` (or `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Use `verum fmt --check` in CI and `verum fmt --stdin` for editor
format-on-save integrations. Inline comment markers such as `fmt: off`
are not recognised by `verum fmt`; override parse-error handling per run
with `--on-parse-error fallback|skip|error`.

## See also

- **[Best practices](/docs/guides/best-practices)** — bigger-picture
  patterns.
- **[FAQ](/docs/guides/faq)** — quick answers to common questions.
