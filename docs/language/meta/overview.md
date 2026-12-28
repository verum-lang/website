---
sidebar_position: 1
title: Metaprogramming
description: The Verum metaprogramming system — a single language used at compile time and run time, unifying attributes, derives, macros, quotes, literal handlers, and compile-time reflection.
---

# Metaprogramming

Metaprogramming in Verum is not a separate dialect. **The language you use at
compile time is the same language you use at run time**, with the same type
system, module resolution, contexts, and tooling — executed at an earlier
stage. There is no `macro_rules!`-versus-procedural-macro split and no `!`
suffix anywhere in the syntax.

This page is the map of the subsystem. Every compile-time surface form in
Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`,
`f"..."`, `meta fn`, and `quote { ... }` — resolves through the machinery
described here.

Compile-time evaluation supports a subset of expression forms; accepting the
syntax does not establish evaluator support. Parentheses preserve computation.
Unsupported evaluation produces a diagnostic rather than an implicit quotation:
use `quote { ... }` when the result should be syntax rather than an evaluated
value. Meta declarations with uninstantiated generic parameters are not
executed merely because they have no value parameters.

## Quick Start {#quick-start}

Evaluate a `@const` function at compile time to populate a `const` item and
inspect compile-time source metadata with `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## What compile-time Verum gives you

Four capabilities, in increasing order of expressiveness:

1. **Compile-time evaluation** — `@const`, constant folding, and pure
   compile-time computation. Values computed during compilation and folded into
   the output.
2. **Code generation** — derives (`@derive`), custom derive macros
   (`@derive_macro`), attribute transformations, function-like `meta fn`s, and
   declarative `meta` rules.
3. **Compile-time reflection** — inspect types, fields, variants, protocols,
   attributes, project metadata, and module dependencies through typed meta
   contexts.
4. **Literal extension** — tagged literals (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) and safe interpolation handlers
   (`@interpolation_handler`).

All four run in a deterministic, sandboxed compile-time environment with
explicit capability requirements declared through the same `using [...]` clause
used for runtime contexts.

## Mental model in one picture

```text
source (.vr)
    │
    │  pass 1: parse every file, register items and meta handlers
    ▼
meta registry  ────────┐
    │                  │
    │  pass 2:         │  handlers run with:
    │  expand macros   │  • full type metadata
    │                  │  • token stream / AST input
    │  ◄──────────────┘  • hygiene context
    ▼
expanded AST
    │
    │  pass 3: type checking, CBGR, contexts, verification
    ▼
VBC bytecode → interpreter / AOT
```

The multi-pass architecture resolves the chicken-and-egg problem: macros need
declarations to inspect, while type checking needs macros expanded first. By
registering declarations across all modules before expansion, both passes see
a coherent program. See [Compilation model](./compilation-model).

## The surface forms, at a glance

### Attributes — compile-time annotations

Every declaration-position `@`-prefixed construct is an attribute validated
against the compiler's attribute registry:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — synthesise `implement P for T`. See [Derives](./derives) for
  the derives expanded on the ordinary source path.
- `@verify(strategy)` — select the verification strategy for the item.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  control type memory layout.
- `@cfg(predicate)` — conditional compilation on items, methods, fields,
  variants, and blocks.
- `@differentiable(wrt = "...")` — automatic differentiation.
- `@specialize` — protocol implementation specialisation.

See [Attributes](/docs/language/attributes) and
[Attribute Registry](/docs/reference/attribute-registry) for the full list.

### `meta fn` — the compile-time function

A `meta fn` is a pure compile-time function. It uses ordinary Verum syntax for
parameters, generic bounds, refinements, and `using [...]` meta contexts, and
typically returns a `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

A `meta fn` runs at stage 1 (compile time) inside the
[meta sandbox](./compilation-model#the-meta-sandbox).

### `quote { ... }` — structured code construction

`quote { ... }` builds a `TokenStream` directly from Verum syntax, with splice
operators pulling in compile-time values:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` splices a value into the quoted syntax. For programmatic
  construction from names, literals, and streams, see
  [Building token streams](./quote-and-hygiene#building-token-streams).
- `$var` is shorthand for `${var}` on an identifier.
- `$[for x in xs { ... }]` repeats a token template over a sequence.
- `$(stage N){ expr }` evaluates `expr` at stage `N` and splices the result.
- `$$var` crosses a stage boundary inside nested quotes (see
  [Staging](./staging)).
- `lift(value)` lifts a compile-time value into tokens at the current stage.

Full reference: [Quote and hygiene](./quote-and-hygiene).

### Token streams and reflection

When a meta function needs to inspect tokens or type metadata directly, it
uses `TokenStream` / `TokenTree` / `Token` from `core.meta.token`, opaque AST
handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`,
`MetaBlock`) through `AstAccess`, and reflection records (`FieldInfo`,
`VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) from
`core.meta.reflection`. See [Token-stream API](./token-api).

### Literal handlers

Tagged literals (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)
assign nominal domain types in `verum_types` and pair with compile-time parsers
in `LiteralRegistry` (invoked during `MacroExpansionPhase` in
`verum_compiler::api::compile_with_config`). In the default CLI
`CompilationPipeline` (`verum check`, `verum run`, `verum build`),
`LiteralRegistry` content validation is not run — `json#` and `sh#` receive
basic parse-time structural checks and `sh#` lowers directly to
`ShellCommand.new(...)`. User-defined handlers are declared with
`@tagged_literal("tag")` and `@interpolation_handler("name")`. See
[Tagged literals](/docs/language/tagged-literals) and
[Literal handlers](./literal-handlers).

### The four macro kinds

Verum organises compile-time syntax generation into four surface forms (see
[Macro kinds](./macro-kinds)):

- **Derive** — `@derive(P)` on a type declaration; emits `implement` blocks.
- **Attribute** — `@name(args)` on an item; inspects or transforms declarations.
- **Function-like** — `@name(args)` / `@name[...]` / `@name{...}` in
  expression or statement position, using the `@` prefix (never `!`).
- **Declarative** — `meta name(x: expr) { pattern => expr }` rule-based
  rewriting (`grammar/verum.ebnf` `meta_def`).

## The fourteen compile-time contexts

Every meta function declares its compile-time capabilities with `using [...]`.
Fourteen meta contexts are defined in `core.meta.contexts`:

| Context | Primary role |
|---------|--------------|
| `TypeInfo` | Type reflection — names, fields, variants, generics, protocols, layout |
| `AstAccess` | Parsing token streams into AST handles, AST visiting, formatting, spans |
| `CompileDiag` | Errors, warnings, notes, help, and structured diagnostic builders |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Project-scoped file reads (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Build configuration, compiler version, active sandbox resource limits |
| `MacroState` | Cross-invocation caching (`cache_get`, `cache_set`, `memo`) and dependency tracking |
| `SourceMap` | Provenance tracking and span mapping for generated code |
| `StageInfo` | Current stage, quote target stage, generation chain, per-stage limits |
| `ProjectInfo` | Cog manifest metadata, dependencies, enabled features, target triple |
| `CodeSearch` | Codebase queries for functions, types, usages, and modules |
| `Schema` | Structural validation of generated `TokenStream`s |
| `DepGraph` | Module dependency graph, cycle detection, topological order |
| `MetaBench` | Compile-time timing, memory usage, and counters |

Standard context groups (also in `core.meta.contexts`) bundle common subsets:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
and `MetaFull`. Full API details live at **[stdlib → meta](/docs/stdlib/meta)**.

## Hygiene, in one sentence

Identifiers introduced inside a `quote { ... }` cannot accidentally capture
caller bindings, and identifiers spliced into a quote retain their original
scope marks. See [Quote and hygiene](./quote-and-hygiene).

## Staging, in one paragraph

An ordinary `meta fn` runs at stage 1; `quote { ... }` or `quote(0) { ... }`
inside it generates stage-0 runtime code. When you need a compile-time function
that generates another compile-time function, write `meta(2) fn` with
`quote(1) { ... }` (the target stage is always strictly less than the current
stage). Cross-stage values use `lift(value)` or `$(stage N){ expr }`. See
[Staging](./staging).

## The meta sandbox, in one paragraph

Every `meta fn` executes in a deterministic sandbox that forbids network I/O,
clocks, randomness, process spawning, `unsafe` code, and mutable globals. The
only permitted filesystem access is read-only project-scoped loading through
`BuildAssets`. This keeps compilation a pure function of its inputs, enabling
reproducible builds and incremental caching. See
[Compilation model → sandbox](./compilation-model#the-meta-sandbox).

## When to reach for what

| Problem | Tool |
|---------|------|
| Add `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, or `Default` | `@derive(...)` |
| Define a custom derive handler | `@derive_macro("Name")` on a `meta fn` |
| Inline compile-time evaluation into a constant | `@const(expr)` or a `meta fn` |
| Write a domain-typed SQL, regex, JSON, URI, or shell literal | Built-in tagged literal (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Add a domain-specific tagged literal | `@tagged_literal("tag")` on a `meta fn` |
| Escape interpolated values automatically | `@interpolation_handler("name")` on a `meta fn` |
| Pattern-match syntax into simpler syntax | Declarative `meta name(params) { pattern => expr }` |
| Generate code from a project schema file | `meta fn` with `using [BuildAssets, Schema, CompileDiag]` |
| Produce a stage-1 `meta fn` from a stage-2 generator | `meta(2) fn` returning `quote(1) { ... }` |

## A complete small example

A custom derive handler that synthesises `to_url_query()` and
`from_url_query()` for a record type using `TypeInfo`, `Hygiene`, and
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError`, and `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) live in `core.net.url` (`parse_query_map` is an application-local
helper splitting `k=v&...` pairs into a `Map<Text, Text>`). Note that `$[for item in list { ... }]`
takes a bare list identifier (not `list.iter()`) and expands raw quoted token
trees — compute stage-1 identifiers (`Token.ident`, `lift`) before `quote` and
splice the resulting token streams into the repetition.

:::note{title="Current expansion status for user-defined derives"}

`@derive_macro("Name")` registers handlers in the compiler's `MetaRegistry`
during Pass 1. On the ordinary source compilation path, built-in derives
(`Clone`, `PartialEq`, `Eq`, `Hash`, plus `Ord` and `Default` in project
builds) expand directly, while unapplied derive names produce `W0507`. See
[Derived protocol implementations](./derives).

:::

## Observability

- `CompileDiag` diagnostics flow through the standard compiler pipeline
  (`verum build`, `verum check`, LSP, and CI).
- Compile-time timing and memory metrics are available programmatically via the
  `MetaBench` context.
- Dedicated CLI macro-expansion dump flags (`expand-macros`,
  `--show-expansions`) are not currently implemented on `verum build` or
  `verum check`.

## Further reading

The rest of the metaprogramming guide:

- **[Compilation model](./compilation-model)** — multi-pass pipeline, sandbox,
  determinism guarantees, and resource limits.
- **[Macro kinds](./macro-kinds)** — derive, attribute, function-like, and
  declarative forms.
- **[Quote and hygiene](./quote-and-hygiene)** — `quote { ... }`, splice
  operators, `QuoteBuilder`, and sets-of-scopes hygiene.
- **[Staging](./staging)** — multi-stage `meta(N)` and `quote(M)`, `lift`,
  `$(stage N){ ... }`, and `$$` escapes.
- **[Token-stream API](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag`, and `core.meta.reflection`.
- **[Derives](./derives)** — shipped derives and exact generated-code semantics.
- **[Literal handlers](./literal-handlers)** — built-in tagged literals,
  `@tagged_literal`, and `@interpolation_handler`.
- **[Diagnostics](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002`, and `MetaLinter` advisories.

And in related sections:

- **[Attributes](/docs/language/attributes)** — usage guide for declaration
  attributes.
- **[Reference → meta functions](/docs/reference/meta-functions)** — the
  complete registry of expression-position `@name(...)` functions.
- **[Reference → attribute registry](/docs/reference/attribute-registry)** —
  every registered declaration attribute with targets and semantics.
- **[stdlib → meta](/docs/stdlib/meta)** — API surface of every meta context.
- **[Cookbook → write a derive](/docs/cookbook/write-a-derive)** —
  task-oriented walkthrough.
- **[Proof DSL](/docs/language/proof-dsl)** — tactic and proof integration.
