---
sidebar_position: 3
title: The Four Macro Kinds
description: Derive, attribute, function-like, and declarative macros in Verum — syntax, inputs, grammar fragments, and compiler support.
---

# The four macro kinds

Verum uses a unified `@`-prefix surface across four compile-time macro forms.
There is no `!` macro suffix anywhere in the language; every compile-time
handler is declared using `meta`.

| Kind | Syntax | Registration / declaration | Typical output |
|------|--------|----------------------------|----------------|
| **Derive** | `@derive(Protocol)` on a type | Built-in or `@derive_macro("Name")` on `meta fn` | One or more `implement` blocks |
| **Attribute** | `@name(args)` on an item | Declaration attribute or `meta fn` handler | Annotated / transformed item(s) |
| **Function-like** | `@name(...)`, `@name[...]`, `@name{...}` | Compiler meta-function or `meta fn` | An expression, statement, or item |
| **Declarative** | `@name(...)` | `meta name(params) { pattern => expr }` | Pattern-rewritten expression |

## Quick Start {#quick-start}

Combine a declarative `@derive(...)` attribute macro with a built-in expression
meta-function (`@file()`) in a runnable module:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Supported end-to-end vs diagnosed today {#macro-support-matrix}

| Form | Current compiler status | Notes |
|---|---|---|
| Built-in `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | End-to-end on ordinary source & project builds | `Ord` and `Default` additionally expand in project builds |
| Custom `@derive_macro("Name")` invoked via `@derive(...)` | Registered in `MetaRegistryPhase`; ordinary source path warns `W0507` | Use explicit `implement` blocks when portable source compilation is required |
| Built-in declaration attributes (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | End-to-end across parser, validation, typecheck, and codegen | Checked against the compiler's attribute registry |
| Built-in expression meta-functions (`@cfg(...)`, `@file()`, `@line()`, …) | End-to-end for implemented roster entries | Unimplemented entries in the meta-function registry are refused cleanly at the call site |
| Custom attribute / function-like / declarative `meta` macros | Parsed and staged in the meta evaluator | Check [Metaprogramming overview](./overview) for the current compile-time context matrix |

## Derive macros

Built-in derives inspect a type declaration and emit ordinary, type-checked
`implement` blocks:

- **Ordinary source path:** `Clone` (including `@clone(copy)` on `Copy`
  fields), `PartialEq`, `Eq`, `Hash`, `TypedRow`, and `MysqlTypedRow`.
- **Project builds:** additionally `Ord` (with `PartialOrd` supplied by the
  standard-library blanket implementation) and `Default` for non-empty records.

See [Derived protocol implementations](./derives) for the full rules.

In Pass 1 (`MetaRegistryPhase`), custom derive handlers are registered with
`@derive_macro("Name")` on a `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

On the ordinary source compilation path, requesting an unsupported or
user-defined derive in `@derive(...)` emits warning `W0507`.

## Attribute macros

Attributes attach to declarations (`type`, `fn`, `implement`, `module`,
`field`, `variant`) and stack top-to-bottom. Built-in attributes (`@verify`,
`@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, etc.) are validated by
`attr_validation.rs` and dispatched by compiler passes.

A `meta fn` operating on an item's token stream receives tokens through
`AstAccess` and emits transformed syntax via `quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Stacking and composition

Multiple declaration attributes stack in declared order:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Target compatibility (`W0401`, and hard error for `@repr` on functions),
conflicting pairs (`W0402`), and non-repeatable duplicates (`W0403`) are
checked across the full attribute stack.

## Function-like macros

Function-like invocations use the `@` prefix with parentheses, brackets, or
braces (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

In expression position, the compiler validates every `@name(...)` call against
`verum_ast::meta_fn::REGISTRY`:

- Built-in expression-position meta-functions (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, etc.) are listed in
  [Reference → Meta Functions](/docs/reference/meta-functions).
- An unknown `@name(...)` fails compilation with **`E0410`** (hard error, never
  silently typed as `Unit`).
- Calling a user-declared `meta` macro in expression position fails
  with **`E0441`** (naming the macro); expression-level macro expansion is
  unimplemented.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Invocation syntax (always @ prefix, never !):
let rows = @sql_query("SELECT id, name FROM users");
```

Note on delimiters: in the parser, brace-delimited `@name{ ... }` in
expression position parses its interior as Verum expressions rather than
arbitrary foreign syntax (unlike `quote { ... }`, which accepts balanced token
trees). For embedded domain languages such as SQL, JSON, or shell commands,
prefer [tagged literals](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Declarative macros (`meta` rules)

Verum's declarative macro form uses the `meta` keyword (there is no separate
`macro` keyword). The authoritative grammar
(`grammar/verum.ebnf` `meta_def`, implemented in
`crates/verum_fast_parser/src/decl.rs::parse_meta`) is:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Shape and usage

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Invoked with the @ prefix:
let origin = @vec3(0.0, 0.0, 0.0);
```

And a logging rule using Verum's built-in `print(...)`:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Invoked as:
@log_value("count", count);
```

:::note{title="Expansion status for meta rules"}

The parser accepts `meta name(params) { pattern => expr }` declarations and
suppresses unknown-name warnings (`E0410`) for calls matching a `meta`
declaration in the same module. At type-checking time, calling a user-declared
`meta` macro reports **`E0441`** (expression-level macro expansion is
unimplemented); use an ordinary `fn` where evaluation is required.

:::

### Supported `meta_fragment` specifiers

`grammar/verum.ebnf` defines nine fragment specifiers on `meta` parameters
(note: `parse_meta_fragment` currently matches `TokenKind::Ident` only, so
`type` and `pattern` — which the lexer emits as keyword tokens — are rejected
by the parser today while the other seven parse cleanly):

| Specifier | Matches | Parser status |
|-----------|---------|---------------|
| `expr` | An expression | Accepted |
| `stmt` | A statement | Accepted |
| `type` | A type expression | Grammar only (lexed as keyword) |
| `pattern` | A match or binding pattern | Grammar only (lexed as keyword) |
| `ident` | An identifier | Accepted |
| `path` | A dotted module or type path (e.g. `core.io.print`) | Accepted |
| `tt` | Any balanced token tree | Accepted |
| `item` | A top-level item declaration | Accepted |
| `block` | A `{ ... }` block | Accepted |

Rust fragment names (`ty`, `pat`, `literal`, `meta`) are **not** valid Verum
fragment specifiers.

## Choosing the right form

Pick the narrowest mechanism that fits:

1. **Ordinary `fn` or generic function** — whenever runtime abstraction or
   inlining is sufficient (zero compile-time complexity).
2. **`@derive(...)`** — whenever a protocol implementation follows mechanically
   from a type's fields (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Tagged literal (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   whenever you need compile-time validation of embedded domain syntax.
4. **Declarative `meta` rule** — pure syntactic rewriting over the nine
   `meta_fragment` categories.
5. **`meta fn` with `quote { ... }`** — general compile-time code generation
   combining reflection (`TypeInfo`), diagnostics (`CompileDiag`), and
   project assets (`BuildAssets`).

## Error handling inside meta functions

Emit diagnostics through `CompileDiag` using `MetaSpan` spans (from
`Hygiene.call_site()`, `Hygiene.def_site()`, or `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` has no `abort`: emit the error and return `TokenStream.empty()`
so the compiler can report multiple diagnostics in one build.

## Integration with the meta context system

Every `meta fn` declares its required compile-time capabilities with
`using [...]` from the fourteen contexts in `core.meta.contexts`:

| Task | Recommended contexts |
|------|----------------------|
| Simple derive | `[TypeInfo, AstAccess]` or `MetaCore` |
| Derive with diagnostics and fresh names | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Project-aware generation | `[AstAccess, ProjectInfo, CompileDiag]` |
| Literal handler | `[AstAccess, CompileDiag]` |
| Schema-driven code generation | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Multi-stage generator | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Using a meta builtin without declaring its required context raises **`M201`**
(`MissingContext`). See **[stdlib → meta](/docs/stdlib/meta)** for the full
context APIs.

## See also

- **[Compilation model](./compilation-model)** — multi-pass registration and
  sandbox rules.
- **[Quote and hygiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`,
  and hygiene.
- **[Token-stream API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  and `core.meta.reflection`.
- **[Derives](./derives)** — shipped derive catalogue.
- **[Diagnostics](./error-codes)** — `M0xx`–`M6xx` and `E0410`/`E0441`–`E0446`.
