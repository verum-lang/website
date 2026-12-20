---
sidebar_position: 8
title: Literal Handlers
description: Compile-time tagged literals (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), tagged interpolation (`${expr}`), `@tagged_literal`, and `@interpolation_handler`.
---

# Literal handlers

Verum validates domain-specific literals at compile time rather than leaving
SQL queries, regular expressions, dates, URIs, JSON documents, or shell
commands as unchecked `Text` strings.

The grammar (`grammar/verum.ebnf`) supports:

- **Tagged literals** — `tag#"content"` (plain string with escapes) and
  `tag#"""content"""` (raw multiline string).
- **Tagged interpolated literals** — `tag#"prefix ${expr} suffix"` and
  `tag#"""... ${expr} ..."""`, combining compile-time domain parsing with
  safe `${expr}` interpolation.
- **Format strings and safe interpolation handlers** — built-in `f"..."` /
  `fmt"..."` and custom handlers declared with `@interpolation_handler("name")`.

## Why literal handlers

```verum
// Without tagged literals — plain Text, errors wait until runtime:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// With tagged literals — parsed and validated at compile time:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Syntax errors inside a tagged literal are reported at compile time with the
literal's source span.

## Tagged literals

Syntax (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Multi-line form

Triple quotes `"""..."""` are raw multiline strings (no backslash escape
processing; write `""""` for a literal triple quote) while still permitting
`${expr}` interpolation in tagged interpolated literals:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Built-in tagged literals shipped with the compiler

The compiler pre-registers these built-in tagged literal parsers in
`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Tag(s) | Parsed representation | Description |
|--------|-----------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix timestamp) | ISO 8601 date / datetime (e.g. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanoseconds) | Duration literal (e.g. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Compile-time validated regular expression |
| `interval#` | `Interval` | Numeric interval with inclusive/exclusive bounds (e.g. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Floating-point matrix in row-major order (e.g. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 validated URI / URL |
| `email#` | `Email` | Validated email address |
| `uuid#`, `guid#` | `Uuid` | Validated, normalized UUID |
| `json#` | `Json` | Compile-time validated JSON value |
| `xml#` | `Xml` | Compile-time validated XML document |
| `yaml#`, `yml#` | `Yaml` | Compile-time validated YAML document |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Compile-time validated SQL with dialect tag, `${expr}` parameter slots, and 64-bit statement fingerprint |
| `sh#` | `ShellCmd` | Shell command template lowered to `core.shell.exec.sh()` with `${expr}` auto-escaped via `core.shell.escape.Escaper.posix` (`$unsafe{...}` bypasses escaping inside `unsafe`) |

In addition, `contract#"..."` is recognised in the grammar for formal
verification contract annotations.

### Registering a custom `@tagged_literal` handler

Custom tagged literal handlers are registered in Pass 1 (`MetaRegistryPhase`)
by attaching `@tagged_literal("tag")` to a `meta fn`. The registry phase
validates that the handler:

1. Is declared as a `meta fn`.
2. Accepts **exactly one parameter** (the literal text).
3. Declares an explicit return type.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Current dispatch for custom `@tagged_literal` handlers"}

The built-in tags listed above run full compile-time parsers in
`LiteralRegistry`. User-defined `@tagged_literal("tag")` handlers are
validated and registered in `LiteralRegistry` during Pass 1, while
compile-time invocation of arbitrary user Verum handler functions currently
produces `ParsedLiteral::Custom` rather than executing the user body inline.

:::

## Interpolation handlers

Built-in string interpolation uses `f"Hello {name}"` (or `fmt"..."`), formatting
each `{expr}` via `Display` with optional format specifiers (`{val:.2}`).

For domain-specific safe interpolation (such as parameterized queries or
auto-escaped markup), Pass 1 (`MetaRegistryPhase`) supports
`@interpolation_handler("name")` on a two-parameter `meta fn`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

For SQL and shell templates in ordinary code today, prefer the built-in tagged
interpolated forms `sql#"SELECT * FROM users WHERE id = ${id}"` and
`sh#"ls -la ${dir}"`, which perform compile-time parsing, parameterization, and
POSIX escaping directly in the compiler.

## Linter safety annotations (`@safe` / `@unsafe`)

The meta linter (`crates/verum_compiler/src/meta/linter/`) analyses `meta fn`
handlers — including interpolation handlers — for injection and safety hazards
(SQL injection, command injection, path traversal, unescaped string
concatenation or formatting of external inputs):

- `@safe` asserts that the handler passes all meta-linter safety checks; if an
  unsafe pattern is found, the linter emits a hard error.
- `@unsafe` marks a handler that intentionally emits unescaped input; call
  sites emit warnings.
- An unannotated handler with detected unsafe patterns is warned and
  auto-marked `@unsafe`.

## Composite and context-adaptive literals

The grammar (`grammar/verum.ebnf` §1.5.4) also defines syntactic productions
for composite literals (`ident#"..."`, `ident#(...)`, `ident#[...]`,
`ident#{...}`) and bare context-adaptive literals (`#RRGGBB` / `#RRGGBBAA` hex
color literals, `@ident`, `$ident`). Custom registration attributes such as
`@suffixed_literal` or `@context_adaptive_literal` are not part of the
compiler's attribute registry; use the built-in tagged literals above or
ordinary typed constructors (`Duration.from_millis(500)`, `Money.from_cents(...)`)
for domain units.

## See also

- **[Tagged literals (language page)](/docs/language/tagged-literals)** —
  user-facing guide to Verum's literal syntax.
- **[Macro kinds](./macro-kinds)** — how literal handlers fit among the four
  macro forms.
- **[Token-stream API](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`,
  and `CompileDiag`.
- **[Compilation model](./compilation-model)** — Pass-1 registration and
  sandbox rules.
- **[Diagnostics](./error-codes)** — meta error codes and linter advisories.
