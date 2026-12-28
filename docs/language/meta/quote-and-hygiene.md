---
sidebar_position: 4
title: Quote, Splice, and Hygiene
description: The quote { ... } template language, splice forms, QuoteBuilder, and sets-of-scopes hygiene.
---

# `quote { ... }`, splicing, and hygiene

Verum exposes two ways to construct code at compile time: the declarative
`quote { ... }` template (the primary form inside `meta fn` bodies) and the
imperative `QuoteBuilder` / `TokenStream` API (covered in
[Building token streams](#building-token-streams) and
[Token-stream API](./token-api)).

This page explains quoting, every splice operator in `grammar/verum.ebnf`, and
the **sets-of-scopes hygiene model** that prevents accidental name capture.

## Quick Start {#quick-start}

Capture an identifier's token spelling at compile time with `@stringify(...)`
alongside a compile-time `@const` calculation:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — a token-stream expression

`quote { tokens }` evaluates to a `TokenStream` containing the balanced token
tree inside the braces. Quoted tokens are checked syntactically as a balanced
token tree at quote time and type-checked at the splice site once expanded:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Multi-token quotes

A quote can produce any grammatical unit valid at its target splice site:

- **Expression quote**: `quote { x + 1 }`
- **Statement quote**: `quote { let y = f(); }`
- **Item quote**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Block quote**: `quote { { let a = 1; a + 1 } }`

Malformed quote syntax or mismatched splice forms emit `M400`
(`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`), or `M409` (`RepetitionMismatch`).

## Splice forms

The grammar (`grammar/verum.ebnf` `quote_expr`) defines five splice constructs
inside `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — expression splice

Evaluates `expr` at compile time and splices the resulting tokens into the
enclosing quote. Accepts `TokenStream`, `Token`, literals, or values
implementing `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // splices literal 42
}
```

Four compiler-provided AST handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
and `Pattern`, alongside `TokenStream`) implement `ToTokens` (`Statement` and
`MetaBlock` do not implement `ToTokens`). Calling `to_tokens()` preserves token
order and source spans (note: spell the type syntax handle as
`core.meta.contexts.Type`, since bare `Type` names a universe):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — identifier shorthand

Shorthand for `${var}` when splicing a single variable binding:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Use `${expr}` whenever splicing compound expressions, field accesses, or
method calls.

### `$[for pattern in iter { ... }]` — repetition

Repeats a quoted template over a compile-time list bound to a bare identifier
(`iter` must be an identifier, not a method call like `fields.iter()`, and the
`{ ... }` body expands as raw quoted token trees rather than stage-1 statements):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

When you need explicit separators between repeated streams (such as commas in
an argument list), build a `List<TokenStream>` and combine them with
`core.meta.quote.join_with(streams, sep)`.

### Conditional emission

`quote` does not introduce a separate `$[if ...]` syntax. Compute conditional
fragments with ordinary Verum `if` expressions and splice the resulting
`TokenStream`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }`, and `lift(expr)` — multi-stage splices

`quote(M) { ... }` targets an explicit lower stage `M` (always strictly less
than the enclosing stage — for example `quote(1) { ... }` inside `meta(2) fn`,
and `quote(2) { ... }` inside `meta(3) fn`). Inside nested quotes:

- `$var` splices into the immediately enclosing quote (stage `N - 1`).
- `$$var` crosses one outer quote boundary (stage `N - 2`); `$$$var` crosses
  two, and so on.
- `$(stage N){ expr }` evaluates `expr` explicitly at stage `N`.
- `lift(expr)` lifts a compile-time value at the current stage into tokens.

See [Multi-stage quoting](./staging) for full examples and stage arithmetic.

## Building token streams

`core.meta.quote.QuoteBuilder` constructs token streams programmatically.
Use `ident` for names and `keyword` for a source spelling represented by
`core.meta.token.Keyword`. Spellings are case-sensitive: `"fn"`, `"Some"`, and
`"mount"` produce distinct keyword tokens. `Keyword.from_name(&name)` returns
`Maybe.None` for an unrecognized spelling; passing an unrecognized spelling
directly to `QuoteBuilder.keyword` panics.

`new_spanned(span)` and `with_span(span)` set the `MetaSpan` for newly emitted
leaves and group delimiters. `splice(stream)` preserves the supplied trees and
their original spans. `operator("->")` emits two punctuation tokens with
`Spacing.Joint` on the first and `Spacing.Alone` on the second.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` inserts a copy of the
separator between neighbouring streams while preserving group boundaries. With
an empty list it returns `TokenStream.empty()`; a singleton keeps its original
tokens.

At compile time, `QuoteBuilder.interpolate` converts a `T: ToTokens` through
`to_tokens()` and splices the resulting stream. `QuoteBuilder.join` takes a
`List<T>` with the same bound and emits separator punctuation between items.
Both methods require the `AstAccess` context.

## The hygiene model

Verum implements **sets-of-scopes hygiene**
(`crates/verum_compiler/src/hygiene/`): every identifier carries a set of
opaque scope marks (`ScopeSet` / `SyntaxContext`). Resolution selects the
binding whose scope set is a subset of the reference's scope set, preferring
the most specific match.

### Marks prevent accidental capture

Each quote expansion mints a fresh mark. Bindings introduced inside a quote
carry that mark and cannot collide with bindings in caller code:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // The macro's `y` and caller's `y` carry different scope sets;
    // caller's `y` remains 100.
}
```

### Spliced identifiers keep caller marks

When a caller passes an identifier into a macro and the macro splices it via
`$name` or `${name}`, the identifier keeps the scope set from its origin so it
continues to resolve to the caller's binding:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Hygiene violations

After splice substitution, the compiler re-checks the expanded tokens for
hygiene violations (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`,
`M408` `CaptureNotDeclared`). If a macro needs to reference a caller's binding,
receive it explicitly as a parameter and splice it rather than naming it
implicitly inside `quote`.

### `Hygiene.gensym`

When a quote introduces temporary variables or labels that must stay distinct
across invocations, request fresh names from the `Hygiene` context:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` returns a unique `Text` name guaranteed not to collide
with user code or other expansions. For multi-stage code,
`Hygiene.stage_unique_ident(base)` incorporates stage information so names stay
distinct across stage boundaries.

### `Hygiene.call_site()`, `def_site()`, and `mixed_site()`

All three return a `MetaSpan`:

- **`Hygiene.call_site()`** — source location and hygiene context where the
  macro was invoked. Use for caller-side diagnostics.
- **`Hygiene.def_site()`** — location and hygiene context where the macro was
  defined. Use for macro-internal helpers and internal errors.
- **`Hygiene.mixed_site()`** — call-site location with definition-site
  resolution semantics.

## Quote debugging and expansion traces

Inside a `meta fn`, emit diagnostic breadcrumbs with `CompileDiag.emit_note(...)`
to inspect generated tokens and spans during compilation. (A CLI
`--show-expansions` flag is not currently implemented on `verum build` or
`verum check`.)

### Programmatic expansion trace

Compiler tooling and tests driving `QuoteExpander` directly can enable
`ExpansionConfig.debug_bindings = true` (default `false`, zero allocation when
disabled) to record an in-order trace of six hygiene choke points:

| Event kind | Recorded when |
|------------|---------------|
| `EnterQuote` | `enter_quote` increases quote nesting depth |
| `ExitQuote` | `exit_quote` decreases quote nesting depth |
| `Binding(BindingKind)` | `process_binding` registers a `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern`, or `Label` |
| `Reference` | `process_reference` processes an identifier use |
| `Splice` | A `$name` splice resolves to a binding lookup |
| `Lift` | A `lift(expr)` expression is processed |

Each `DebugBindingEvent` carries `kind`, `name`, `span`, and `depth`, exposed
via `debug_bindings_log()` (borrow) and `take_debug_bindings_log()` (drain).

## Worked example — hygienic getter/setter generator

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## See also

- **[Compilation model](./compilation-model)** — when quote expansion runs.
- **[Macro kinds](./macro-kinds)** — how quotes fit into each macro kind.
- **[Staging](./staging)** — multi-stage quotes, `lift`, and `$$` escapes.
- **[Token-stream API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  and `CompileDiag`.
- **[Diagnostics](./error-codes)** — `M400`–`M409` quote and hygiene codes.
