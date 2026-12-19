---
sidebar_position: 6
title: Token-Stream API
description: The `TokenStream`, `Token`, `Literal` and `Span` types that macro bodies manipulate — and which parts of this page are not shipped.
---

# The token-stream API

`quote { ... }` is the right tool for **building** code. When a
macro needs to **inspect** code it was given, or build output in a
programmatic shape that `quote` cannot express directly, it reaches
for the token-stream API.

This page documents the types and operations every non-trivial meta
function will touch.

:::caution{title="Half of this page is a design, not an API"}
The available declarations are all in `core/meta/token.vr` unless noted: `TokenStream`,
`TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`,
`Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError`; `Span` and
`MetaSpan` (`span.vr`); `QuoteBuilder`, `GroupBuilder`, `QuotePart`
(`quote.vr`); `TypeKind`, `FieldInfo`, `VariantInfo`, `GenericParam`,
`ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

WHAT IS NOT: `Ident`, `Punct`, `Group`, `HygieneMark`, `Quotable`,
`Param`, and every `*Ast` type — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`,
`AttributeAst`, `BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` and `Hygiene` are declared as
contexts in `core/meta/contexts.vr`. Searches limited to `type` declarations
do not include them.

```bash
# the census, now asking about every keyword a declaration can use
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag and Hygiene — the rest print nothing
```

That pattern is one long line on purpose. Breaking it with a backslash
INSIDE the single quotes puts a literal newline into the alternation and
silently kills the branch that follows it — measured: the broken form
cannot find `AstAccess`, while every other name still matches, so the
answer stays 0 and looks like a measurement.

The scope is `core/meta/`, deliberately. Two of those names DO occur
elsewhere in the library and mean something unrelated —
`core/database/sqlite/native/l5_sql/lexer.vr` has a `Punct` for SQL
punctuation, `core/math/algebra.vr` a `Group` protocol for algebra.
Neither is a meta-programming type, and searching the whole tree for
these names finds them and misleads. Sections that rest on the absent
names carry their own marker below.

The shipped half is corrected against the source in this pass: the
token tree is `| Leaf(Token) | Grouped(TokenGroup)`, not four variants;
the group type is `TokenGroup`, not `Group`; and `Delimiter`'s variants
are `Parenthesis` / `Brace` / `Bracket` / `Invisible`, not `Paren` /
… / `None` (`core/meta/token.vr:409`).
:::

## The data model

Metaprogramming works at two levels of granularity:

1. **Token trees** — the parser's pre-semantic representation of
   source code. Closest to raw syntax. Produced by `quote { ... }`,
   consumed by function-like macros, emitted back into the
   compilation pipeline.

2. **AST nodes** — semantically structured types (`FnAst`, `TypeAst`,
   `ExprAst`, …) with named fields. Produced by parsing or
   reflection, consumed by attribute and derive macros that want to
   treat the input as "a function" or "a type", not as a bag of
   tokens.

Both views are intended to co-exist, with a reduction in each
direction. ONLY THE FIRST IS SHIPPED: token trees are real and the
`*Ast` layer is not, so today the second level is reached through
`core/meta/reflection.vr`'s `FunctionInfo`, `FieldInfo` and their kin
rather than through a parsed `FnAst`. The caution above lists what
exists; the sections below say so where it matters.

## `TokenStream`

The primary type. A `TokenStream` is an ordered sequence of
`TokenTree`s.

```verum
// core/meta/token.vr:436 — two variants, not four. A single token
// carries its own kind; only a delimited run needs its own type.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Core operations

| Method                                 | Returns             | Purpose                                         |
|----------------------------------------|---------------------|------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | an empty stream |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | one leaf or tree |
| `TokenStream.from_trees(trees)` | `TokenStream` | takes ownership of an ordered list of trees |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | consumes the stream and returns the combined trees |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | borrows a top-level tree from the stream |
| `stream.trees()` | `&List<TokenTree>` | borrows all top-level trees in source order |
| `stream.into_trees()` | `List<TokenTree>` | consumes the stream and returns its top-level trees in source order |
| `stream.clone()` | `TokenStream` | copies the stream and its nested groups with their spans |
| `stream.to_trees()` | `List<TokenTree>` | copies every group, delimiter, leaf and span |
| `stream.flatten()` | `List<Token>` | copies the leaves in source order, descending into groups |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | moves the ordered parts at a boundary from zero through `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | transforms top-level trees in source order with a synchronous callback |

### Concatenation shorthand

`TokenStream` implements `Quotable`, so you can splice one into
another quote with `${ts}`:

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Parsing a text literal into tokens

Occasionally a macro receives a string (from a build asset, a
config file, or a tagged literal) and needs to parse it as Verum
tokens:

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` is the lexer-only front end — `TokenStream.from_str(source: Text)
-> Result<TokenStream, LexError>`. It stops at the first character it
cannot lex; it does not parse, so a stream that comes back clean can
still fail `AstAccess.parse_item`.

## `Ident`

:::caution{title="`Ident` is not shipped"}
There is no `Ident` type in `core/`, and no `Hygiene` or `HygieneMark`
either. A single token is `Token { kind: TokenKind, … }`
(`core/meta/token.vr:505`), and an identifier is a `TokenKind`, not a
type of its own. Everything in this section — the factories, the
rename helpers, `Hygiene.gensym` — describes the API this design
wants, not one a `.vr` program can call today.
:::

An identifier carries a name, a span, and a hygiene context.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Constructing identifiers

| Factory                              | Semantics                                     |
|--------------------------------------|-----------------------------------------------|
| `Ident.from(text)`                   | parse as identifier; default call-site hygiene |
| `Ident.with_span(text, span)`        | as above, with an explicit span                |
| `Hygiene.gensym(prefix)`             | fresh identifier, fresh mark                   |
| `Hygiene.from_caller(name)`          | reuse the caller's hygiene context             |

### Common operations

| Method                           | Returns       | Purpose                            |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | the source form                    |
| `id.span()`                      | `Span`        | the source position                |
| `id.is_keyword()`                | `Bool`        | true for `let`, `fn`, `is`         |
| `id.to_pascal_case()`            | `Ident`       | rename convention                  |
| `id.to_snake_case()`             | `Ident`       | rename convention                  |
| `id.prefix_with(&Text)`          | `Ident`       | derive a new identifier            |
| `id.suffix_with(&Text)`          | `Ident`       | derive a new identifier            |

Creating a setter from a field identifier:

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal`

A literal token carries a `Literal`. Borrow it with `token.as_literal()`.
The constructors `Literal.int`, `Literal.float`, `Literal.string`,
`Literal.char` and `Literal.bool` construct ordinary literal values.
`Literal.raw_string` and `Literal.format_string` retain the corresponding
string kind.

| Accessor | Successful result |
|---|---|
| `literal.as_int()` | The integer as `Maybe<Int>` |
| `literal.as_float()` | The floating-point value as `Maybe<Float64>` |
| `literal.as_string()` | The string contents as `Maybe<&Text>`, borrowed from the literal |

Each accessor returns `Maybe.None` for another literal kind. Match
`Literal.Char(character)` and `Literal.Bool(value)` to read those values.
The enclosing token carries the source span.

## `Punct`

:::caution{title="`Punct` is not shipped"}
`Spacing` IS real (`core/meta/token.vr:700`, variants `Joint` and
`Alone`), and the distinction this section draws is the right one. The
`Punct` type that carries it is not: punctuation reaches a macro body
as a `Token` whose `kind` says so.
:::

A punctuation token — `+`, `->`, `::`, `{`, etc. Rarely
hand-constructed; usually emerges from `quote { ... }` or
`tokenize(...)` and is consumed by pattern-matching.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` tells the parser whether this punctuation is joined with
the next one (like `-` followed by `>` to form `->`). Hand-written
punctuation usually wants `Spacing.Alone`; multi-character operators
use `Joint`.

## `TokenGroup`

A `TokenGroup` is a bracketed sub-stream:

```verum
// core/meta/token.vr:409 and :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // no delimiter

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

`Delimiter.Invisible` is the one worth knowing: it exists for grouping
that the expander needs and the reader must not see — preserving
precedence without introducing visible parentheses. It is the variant
this page previously called `None`, which is also the name of a
`Maybe` variant, so the rename is worth more than a spelling
correction.

## AST node types

:::caution{title="The `*Ast` types below do not exist; the contexts they are used through do"}
Every `*Ast` type below — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`,
`StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst` — occurs nowhere in `core/`, and neither do `Quotable` or
`Param`. Read those sections as the shape the macro layer is being
built towards.

**The contexts they are used through exist.** `core/meta/contexts.vr` declares fourteen
contexts, among them `TypeInfo` with 37 methods, `AstAccess` with 30,
`StageInfo` with 24, `CompileDiag` with 10 and `Hygiene` with 6. What is
missing is the AST vocabulary they would hand you, not the contexts
themselves.

WHAT DOES EXIST for the two jobs these sections describe. For
reflection: `core/meta/reflection.vr` declares `TypeKind`,
`FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`,
`ProtocolInfo`, `AssociatedTypeInfo` and `FunctionInfo` — structured,
and reachable — so the "what fields does this type have" question has
an answer; it is simply not spelled `TypeInfo.of<T>()`. For building
output: `core/meta/quote.vr` has `QuoteBuilder`, `GroupBuilder` and the
`quote { … }` form, which is where the `Building code` page starts.
:::

`AstAccess.parse_*` functions turn a `TokenStream` into a typed AST
node. The structured types are:

| Type             | What it represents                             |
|------------------|------------------------------------------------|
| `FnAst`          | A function declaration                         |
| `TypeAst`        | A `type ... is ...` declaration                |
| `ImplAst`        | An `implement ... for ...` block               |
| `ProtocolAst`    | A `type ... is protocol { ... }` declaration   |
| `ContextAst`     | A `context ... { ... }` declaration            |
| `ExprAst`        | Any expression                                 |
| `StmtAst`        | Any statement                                  |
| `BlockAst`       | A `{ ... }` block                              |
| `PatternAst`     | A match/destructure pattern                    |
| `AttributeAst`   | A single `@...(...)` attribute                 |

### `FnAst` — the most common

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

Every field is quotable, so you can build a new `FnAst` by starting
from an existing one and substituting one field:

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`, `ImplAst`, …

Each AST node type has a constructor family (`FnAst.builder()`,
`TypeAst.builder()`, …), a pattern for deconstruction, and
`to_tokens()` for re-serialisation. See [`stdlib →
meta`](/docs/stdlib/meta) for the per-type method surface.

## Reflection — `TypeInfo`

The `TypeInfo` context reflects on types without going through the
AST. Use `AstAccess` when you have source tokens; use `TypeInfo`
when you have a type parameter.

| Method                                  | Returns                  |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()`                 | canonical dotted path    |
| `TypeInfo.simple_name_of<T>()`          | last component           |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>` (records) |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>` (sums) |
| `TypeInfo.kind_of<T>()`                 | `TypeKind` enum           |
| `T.size`                              | bytes                     |
| `T.alignment`                         | bytes                     |
| `TypeInfo.implements<T, P>()`           | `Bool` — compile-time    |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`      |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`     |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`     |

`FieldInfo` and `VariantInfo` are records supplied by the reflection context.
Both support `has_attribute(name)` and `get_attribute(name)`. The latter
returns `Maybe<&Attribute>` and selects the first matching attribute in
source order. The returned reference borrows the metadata record. An empty
field name or an ASCII decimal name identifies a tuple field.

`ProtocolInfo.all_methods()` borrows the required methods followed by the
provided methods, preserving each list's order. `FunctionInfo.self_param()`
borrows the leading receiver when present, and `non_self_params()` borrows
the remaining parameters. `VariantInfo.pattern()`, `FunctionInfo.signature()`
and `LifetimeParam.declaration()` return owned text.

### Checking before emitting

The canonical pattern inside a derive:

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span`

Tokens and macro AST nodes carry a `MetaSpan` from `core.meta.span`.
The handle records source identity and hygiene. Call `location()` to
resolve it to a file, line and column when source information is available.

| Method                          | Returns                 | Purpose                                        |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`              | `MetaSpan`                  | the caller's span — the usual choice           |
| `MetaSpan.def_site()`               | `MetaSpan`                  | the macro definition's own span                 |
| `MetaSpan.mixed_site()`             | `MetaSpan`                  | call-site hygiene, def-site resolution          |
| `MetaSpan.synthetic()`              | `MetaSpan`                  | no source position at all                       |
| `span.location()`               | `Maybe<SourceLocation>` | file, line and column — MAYBE, see below        |
| `span.start()` / `span.end()`   | `Int`                   | byte offsets                                    |
| `span.len()` / `span.is_empty()`| `Int` / `Bool`          | width                                           |
| `span.join(other)`              | `MetaSpan`                  | smallest containing range                       |
| `span.subspan(start, end)`      | `Maybe<MetaSpan>`           | a narrower span inside this one                 |
| `span.source_text()`            | `Maybe<Text>`           | the source bytes, when there are any            |
| `span.overlaps` / `.contains`   | `Bool`                  | range relations                                  |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`        | where this span came from                       |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | re-hygiene an existing span          |

When called by an ordinary program, the four site constructors return synthetic
spans. `call_site()`, `def_site()` and `mixed_site()` retain distinct hygiene
identities. `synthetic()` shares the call-site hygiene identity. These identities
are preserved when the program is saved and loaded as VBC.

For these locationless spans, `a.join(b)` returns an owned span with the
hygiene of `a`. The valid empty range `a.subspan(0, 0)` yields `Maybe.Some`
with that identity. Any other offsets yield `Maybe.None`.

THE TWO `Maybe`s ARE THE POINT. `location()` and `source_text()` both
return `Maybe` because a synthetic span — one a macro invented — has no
file and no source bytes, and a macro that assumes otherwise crashes on
its own output. `SourceLocation` (`span.vr:295`) is where `file`, `line`
and `column` actually live:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Spans are mostly handled for you — any identifier, literal, or AST
node you receive already has one, and `to_tokens()` preserves them.

### Iterating diagnostic spans

`MultiSpan.iter()` returns an owned snapshot. The primary span, when
present, comes first with a `Maybe.None` label. Additional spans follow in
insertion order with their labels. Changing the original `MultiSpan` or
a returned label leaves the other values independent. Use `into_iter()`
when passing ownership of the collection to the iterator.

## Diagnostics — `CompileDiag`

The `CompileDiag` context is how macros emit diagnostics:

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Emitted diagnostics participate in the standard error pipeline.
They appear in `verum build`, the LSP, and CI test runners.

There is no `abort`. A macro that cannot proceed emits its
diagnostic and returns `TokenStream.empty()`; the compilation
fails because an error was emitted, not because expansion was
cut short. This is deliberate — a macro that aborts on the first
problem reports one error per build, and the worked example below
finishes checking every bind parameter before giving up.

### Structured diagnostics

For anything richer than a message and a span, `CompileDiag`
hands out a builder. Each method returns the builder, and `emit`
consumes it:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` adds a machine-applicable
fix, which is what the LSP offers as a code action; `warning`
replaces `error` for a non-fatal diagnostic.

## Worked example — an SQL DSL with a proper error path

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // There is no `TokenStream.as_text_literal()`. The stream's members
    // are `TokenTree`s; a single string literal is reached by walking
    // one — `first()` -> `as_token()` -> the `Literal.String` variant.
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Validate every bind parameter, and report ALL the bad ones —
    // a macro that returns on the first error costs the caller a
    // build per mistake.
    //
    // NOTE the limit: the meta API has no scope query. Nothing in
    // `AstAccess` or `Hygiene` can answer "is this name bound at the
    // call site", so a macro cannot check that `:user_id` matches a
    // Verum binding — that error surfaces later, when the expansion
    // is type-checked. What a macro CAN check is the shape of what
    // it was handed.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

The helper follows the public views from the first tree to its string
contents and returns an owned copy of that text.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

The macro (1) validates the input is a string literal, (2) parses
the SQL and emits a rich diagnostic on parse error, (3)
cross-validates bind parameters against the outer scope, and (4)
emits the call to `Database.execute` with parameters
properly marshalled. The error path is just as important as the
success path; production macros rarely have fewer diagnostics than
quote-lines.

## See also

- **[Compilation model](./compilation-model)** — when macro bodies
  run.
- **[Macro kinds](./macro-kinds)** — which inputs each macro form
  receives.
- **[Quote and hygiene](./quote-and-hygiene)** — the declarative
  side of code construction.
- **[`stdlib → meta`](/docs/stdlib/meta)** — the full API surface
  for every meta-context method.
- **[Diagnostics](./error-codes)** — diagnostic categories and
  the shape of every message.
