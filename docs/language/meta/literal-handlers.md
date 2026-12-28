---
sidebar_position: 8
title: Literal Handlers
description: Tagged literals (sql#"...", rx#"...", json#"...", sh#"..."), LiteralRegistry parsers, tagged interpolation (${expr}), @tagged_literal, and @interpolation_handler.
---

# Literal handlers

Verum's literal-handler architecture separates domain-specific literals — SQL
queries, regular expressions, dates, URIs, JSON documents, and shell commands —
from untyped `Text` strings via nominal domain types and compile-time parsers
in `LiteralRegistry`.

The grammar (`grammar/verum.ebnf`) supports:

- **Tagged literals** — `tag#"content"` (plain string with escapes) and
  `tag#"""content"""` (raw multiline string).
- **Tagged interpolated literals** — `tag#"prefix ${expr} suffix"` and
  `tag#"""... ${expr} ..."""`, combining domain tags with `${expr}`
  interpolation.
- **Format strings and safe interpolation handlers** — built-in `f"..."` /
  `fmt"..."` and custom handlers declared with `@interpolation_handler("name")`.

:::warning{title="Pipeline scope: MacroExpansionPhase vs default CLI"}

Full compile-time parsing through `LiteralRegistry::parse_literal` runs in
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) when
processing `LiteralKind::Tagged` nodes.

The default CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) does **not** currently invoke `LiteralRegistry::parse_literal`:
it runs basic parse-time structural checks on `json#` and `sh#`
(`verum_fast_parser`), assigns nominal tag types in `verum_types`, and lowers
`sh#` directly to `core.shell.command.ShellCommand.new(...)` with POSIX
escaping (`Escaper.posix`), without validating content in other tags. See
**[Tagged literals](/docs/language/tagged-literals)** for the complete default
CLI type table and lowering behavior.

:::

## Quick Start {#quick-start}

Use built-in format literals (`f"..."`) and typed integer literals (`0xFF_u8`)
checked directly by the compiler:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Why literal handlers

```verum
// Plain Text — no domain type:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Tagged literals — nominal domain types, with LiteralRegistry parsers:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

When `MacroExpansionPhase` invokes `LiteralRegistry::parse_literal`, syntax
errors inside a supported tagged literal are reported at compile time with the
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
processing; embedded `"` and `""` are literal, and a run of `N >= 3`
consecutive quotes closes the literal with `N - 3` trailing literal quotes)
while still permitting `${expr}` interpolation in tagged interpolated literals:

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

### Built-in tagged literals in `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
pre-registers these built-in tagged literal parsers for `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`):

| Tag(s) | `ParsedLiteral` variant | Description |
|--------|-------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix timestamp) | ISO 8601 date / datetime (e.g. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanoseconds) | Duration literal (e.g. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Regular expression validator |
| `interval#` | `Interval` | Numeric interval with inclusive/exclusive bounds (e.g. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Floating-point matrix in row-major order (e.g. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC 3986 URI / URL parser |
| `email#` | `Email` | Email address parser |
| `uuid#`, `guid#` | `Uuid` | Normalized UUID parser |
| `json#` | `Json` | JSON parser (also structurally checked at parse time in the default CLI) |
| `xml#` | `Xml` | XML document parser |
| `yaml#`, `yml#` | `Yaml` | YAML document parser |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL parser with dialect tag, `${expr}` parameter slots, and 64-bit statement fingerprint |

Two additional tags are handled outside `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: not pre-registered in `LiteralRegistry`'s handler table (despite having a `ParsedLiteral::ShellCmd` arm); in VBC codegen (`verum_vbc`) it lowers directly to `core.shell.command.ShellCommand.new(...)` with `${expr}` auto-escaped via `core.shell.escape.Escaper.posix` (`$unsafe{...}` bypasses escaping).
- **`contract#"..."`**: recognised in the grammar for formal verification contract annotations.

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

:::note{title="Current dispatch for built-in and custom @tagged_literal handlers"}

In `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), the
built-in tags listed above run their compile-time parsers in `LiteralRegistry`
for `LiteralKind::Tagged` nodes, while user-defined `@tagged_literal("tag")`
handlers are validated and registered during Pass 1 and currently produce
`ParsedLiteral::Custom` rather than executing the user Verum body inline.

In the default CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`), `LiteralRegistry::parse_literal` is not invoked: tagged
literals receive nominal types in `verum_types`, basic parse-time structural
checks run for `json#` and `sh#`, and `sh#` lowers directly to
`ShellCommand.new(...)`. See
**[Tagged literals](/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

In executable code on the default CLI pipeline, `sh#"ls -la ${dir}"` lowers
directly to `ShellCommand.new(...)` with automatic POSIX escaping on `${expr}`
across both Tier 0 and Tier 1 AOT; `sql#"SELECT * FROM users WHERE id = ${id}"`
parameter-slot parsing runs in `LiteralRegistry` under `MacroExpansionPhase`
(outside `MacroExpansionPhase`, use parameterized query APIs in `core.database`
when executing queries at runtime).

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
