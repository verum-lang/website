---
sidebar_position: 6
title: Token-Stream API
description: The TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag, and core.meta.reflection types shipped in the Verum standard library.
---

# The token-stream API

`quote { ... }` is the declarative way to construct syntax. When a meta
function needs to inspect incoming tokens, manipulate spans, query type
metadata, or emit structured diagnostics, it uses the standard library modules
under `core.meta`:

| Module | Key declarations |
|--------|------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Fourteen meta contexts (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), opaque AST handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), and `ToTokens` |

## Quick start {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## The data model

Metaprogramming inspects syntax at two levels:

1. **Token trees (`core.meta.token`)** — balanced sequences of `TokenTree`
   items (`Leaf(Token)` or `Grouped(TokenGroup)`). Produced by `quote { ... }`,
   `QuoteBuilder`, and `TokenStream.from_str(...)`.
2. **Reflection and opaque AST handles (`core.meta.reflection` and `AstAccess`)**
   — structured reflection records (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
   `ProtocolInfo`, `TypeKind`) returned by `TypeInfo`, alongside opaque
   compiler AST handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
   `Pattern`, `Statement`, `MetaBlock`) parsed and visited through `AstAccess`.

:::info{title="No separate Ident, Punct, or *Ast struct family"}

Identifiers and punctuation are `TokenKind` variants on `Token`
(`TokenKind.Ident(Text)` and `TokenKind.Punct(Char, Spacing)`), not standalone
struct types. Similarly, there are no public `FnAst`, `TypeAst`, `BlockAst`,
or `Quotable` structs in `core.meta`: use `Token` / `TokenStream` for tokens,
`ToTokens` for token conversion, `AstAccess` handles (`MetaExpr`, `Item`,
`MetaBlock`, …) for parsed AST nodes, and `core.meta.reflection` (`FunctionInfo`,
`FieldInfo`, `VariantInfo`) for structured metadata.

:::

## `TokenStream`

`TokenStream` is an ordered sequence of `TokenTree` values carrying a covering
`MetaSpan` (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Core operations

| Method | Returns | Purpose |
|--------|---------|---------|
| `TokenStream.empty()` | `TokenStream` | Create an empty stream |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Single leaf or token tree |
| `TokenStream.from_trees(trees)` | `TokenStream` | Take ownership of an ordered `List<TokenTree>` |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Convenience single-token stream constructors |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Lex a `Text` source string into tokens |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Stream size and covering span |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Consume and combine streams (also supports `+` via `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Borrow the first or last top-level tree |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Borrow top-level trees in source order |
| `stream.into_trees()` | `List<TokenTree>` | Consume the stream into its top-level trees |
| `stream.clone()` | `TokenStream` | Deep-copy the stream and nested groups with spans |
| `stream.to_trees()` | `List<TokenTree>` | Copy every tree, delimiter, leaf, and span |
| `stream.flatten()` | `List<Token>` | Copy all leaf tokens in source order across nested groups |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Slice or split at top-level tree boundaries |
| `stream.wrap(delimiter)` | `TokenStream` | Wrap the stream in a `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Transform top-level trees in source order |
| `stream.with_span(span)` | `TokenStream` | Apply `span` to the stream and its trees |

### Combining token streams

`TokenStream` implements `Add` (`a + b`) and can be spliced directly into
`quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Lexing text into tokens

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` runs the
lexer only. It stops at the first invalid lexical sequence, without checking
higher-level grammar; pass the resulting stream to `AstAccess.parse_expr` or
`AstAccess.parse_item` to validate grammar:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind`, and `Spacing`

A leaf in a `TokenTree` is a `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // followed immediately by another punct (e.g. `-` in `->`)
    | Alone;  // separated from following tokens
```

### Constructors and accessors on `Token`

| Method | Returns | Purpose |
|--------|---------|---------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Create an identifier token |
| `Token.keyword(kw)` | `Token` | Create a keyword token |
| `Token.literal(lit)` | `Token` | Create a literal token |
| `Token.punct(ch, spacing)` | `Token` | Create a punctuation token |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Test and extract an identifier name |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Test and extract a keyword |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Test and borrow a literal payload |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Test and extract punctuation |
| `token.with_span(span)` | `Token` | Replace the token's `MetaSpan` |

To construct fresh hygienic identifier names, call `Hygiene.gensym("prefix")`
or `Hygiene.stage_unique_ident("prefix")` (both return `Text`), then wrap with
`Token.ident(...)` or `TokenStream.ident(...)`.

## `Literal`

Borrow a token's literal payload with `token.as_literal()`. Constructors
`Literal.int`, `Literal.float`, `Literal.string`, `Literal.char`, and
`Literal.bool` construct standard literals; `Literal.raw_string` and
`Literal.format_string` preserve string kind metadata.

| Accessor | Result |
|----------|--------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (borrowed from the literal) |

Each accessor returns `Maybe.None` for other literal kinds. Match
`Literal.Char(c)` and `Literal.Bool(b)` directly for character and boolean
literals. The enclosing `Token` carries the source `MetaSpan`.

## `TokenGroup` and `Delimiter`

A `TokenGroup` represents a balanced delimited sub-stream:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // grouping without visible delimiters

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` preserves operator precedence during expansion without
introducing visible parentheses in diagnostics or formatted output. Use
`group.delimiter()`, `group.tokens()`, `group.tokens_mut()`, and
`group.into_tokens()` to inspect or unwrap groups.

## `AstAccess` and opaque AST handles

`core.meta.contexts.AstAccess` parses `TokenStream` values into opaque compiler
handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`,
`MetaBlock`), supports error-recovery parsing (`parse_*_recovery`), AST
visiting (`visit_expr`, `visit_type`, `visit_item`, `visit_all_exprs`), and
pretty-printing (`pretty_print`, `pretty_print_expr`, `pretty_print_type`).

Four of these handle types (`MetaExpr`, `core.meta.contexts.Type`, `Item`, and `Pattern`, along with `TokenStream`) implement `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), preserving original token order and spans (`Statement` and `MetaBlock` do not implement `ToTokens`).

## Reflection — `TypeInfo` and `core.meta.reflection`

Use `TypeInfo` when inspecting a generic type parameter `T` at compile time:

| Method | Returns |
|--------|---------|
| `TypeInfo.name_of<T>()` | Canonical dotted type name (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Unqualified type name (`Text`) |
| `TypeInfo.module_of<T>()` | Defining module path (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (type properties) |

`FieldInfo` and `VariantInfo` carry `name`, `index`, `attributes`, `doc`, and
`span`, plus `has_attribute(name)` and `get_attribute(name) -> Maybe<&Attribute>`
(returning the first matching attribute in source order). An empty field name
or an ASCII decimal name identifies a tuple field.

`ProtocolInfo.all_methods()` borrows required methods followed by provided
methods in order. `FunctionInfo.self_param()` borrows the receiver when present
and `non_self_params()` borrows the remaining parameters. `VariantInfo.pattern()`,
`FunctionInfo.signature()`, and `LifetimeParam.declaration()` return owned
`Text`.

### Checking constraints before emitting

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan`

Tokens, attributes, and reflection records carry a `MetaSpan` from
`core.meta.span` (distinct from `core.tracing.data.Span`). Call `location()` to
resolve a `MetaSpan` to a `SourceLocation` (file, line, column, offset) when
source information is available.

| Method | Returns | Purpose |
|--------|---------|---------|
| `MetaSpan.call_site()` | `MetaSpan` | Macro invocation site |
| `MetaSpan.def_site()` | `MetaSpan` | Macro definition site |
| `MetaSpan.mixed_site()` | `MetaSpan` | Call-site location with def-site hygiene |
| `MetaSpan.synthetic()` | `MetaSpan` | Synthetic span with no source position |
| `span.location()` | `Maybe<SourceLocation>` | File, line, column, offset (when non-synthetic) |
| `span.start()` / `span.end()` | `Int` | Byte offsets |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Byte width |
| `span.join(other)` | `MetaSpan` | Smallest covering span |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Narrower half-open subspan |
| `span.source_text()` | `Maybe<Text>` | Source text covered by the span |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Range predicates |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Origin flags |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Re-tag span hygiene |

When called in ordinary runtime code, the four site constructors return
synthetic spans with distinct hygiene identities (`call_site()`, `def_site()`,
and `mixed_site()` are distinct; `synthetic()` shares the call-site hygiene
identity). For locationless runtime spans, `a.join(b)` returns a span with `a`'s
hygiene, and `a.subspan(0, 0)` returns `Maybe.Some(...)` while any other
interval returns `Maybe.None`.

Always pattern-match `location()` and `source_text()` because synthetic spans
have no file or source bytes:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Iterating diagnostic spans (`MultiSpan`)

`MultiSpan.iter()` returns an owned snapshot yielding the primary span first
with label `Maybe.None`, followed by labelled spans in insertion order. Mutating
the original `MultiSpan` does not affect an existing iterator; use `into_iter()`
when transferring ownership.

## Diagnostics — `CompileDiag`

`core.meta.contexts.CompileDiag` is the diagnostic surface for meta functions:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

There is no `abort`: emit an error and return `TokenStream.empty()` so multiple
diagnostics can accumulate in a single compilation pass.

### Structured diagnostics (`DiagnosticBuilder`)

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Use `.warning(...)` for non-fatal diagnostics and
`.suggest(message, span, replacement)` for machine-applicable code actions.

## Worked example — extracting and validating a token-stream literal

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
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
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Validate bind-parameter syntax (all errors collected in one pass).
    // Scope resolution happens later in Pass 3 type checking.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## See also

- **[Compilation model](./compilation-model)** — when meta functions run.
- **[Macro kinds](./macro-kinds)** — the four macro forms.
- **[Quote and hygiene](./quote-and-hygiene)** — `quote { ... }` and
  `QuoteBuilder`.
- **[`stdlib → meta`](/docs/stdlib/meta)** — complete API reference for all
  fourteen meta contexts.
- **[Diagnostics](./error-codes)** — meta error codes and linter advisories.
