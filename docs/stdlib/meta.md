---
sidebar_position: 1
title: meta
description: Compile-time programming — tokens, AST, reflection, quote, capability contexts.
status: partial
---

# `core.meta` — Compile-time metaprogramming

`core.meta` provides the standard library's compile-time metaprogramming
surface: token streams, quasi-quotation, source spans, type and item
reflection, attribute and `@cfg` parsing, capability contexts, and tactic
metaprogramming.

## Module map

| Module | Role | Key items |
|---|---|---|
| `core.meta.token` | Token streams and lexical trees | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasi-quotation and syntax builders | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Zero-overhead compile-time reflection | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Attribute and `@cfg` metadata | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Source spans and locations | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Compile-time capability contexts and AST handles | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Tactic metaprogramming over `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Compile-time checks for `@framework` and `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Advisory foundational classification attributes | Diakrisis axis annotations |
| `core.meta.oracle` | Experimental proof-suggestion oracle interface | Untrusted suggestions verified before acceptance |

## Read a configuration predicate

`core.meta.attribute.CfgPredicate.from_attribute` accepts a `cfg` attribute
with one argument. A positional identifier represents a flag. A named string
represents a key and its value. For `@cfg(target_os = "linux")`, calling
`as_key_value()` on the parsed predicate returns `Maybe.Some` containing
the pair `("target_os", "linux")`. The fields stay private. Flags and
compound predicates return `Maybe.None` from this accessor.

When constructing metadata, use `AttributeArg.named` with a
`MetaAttributeValue.string` for a named condition. A named identifier
cannot stand in for a string. A malformed child invalidates the entire
`all`, `any` or `not` expression. The metadata reader accepts at most
128 predicate nodes along any path, counting the root.

## See also

- **[Language → metaprogramming](/docs/language/meta/overview)** — user surface.
- **[Language → attributes](/docs/language/attributes)** — the `@` forms this module supports.
- **[proof](/docs/stdlib/proof)** — proof reflection consumes `TypeInfo` / `FunctionInfo`.
- **[reference → tactics](/docs/reference/tactics)** — names of the registered tactics that `Custom` resolves to.
