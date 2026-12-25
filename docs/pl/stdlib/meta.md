---
sidebar_position: 1
title: meta
description: "Programowanie w czasie kompilacji — tokeny, AST, refleksja, quote, konteksty uprawnień."
status: partial
locale: "pl"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/pl/docs/stdlib/meta"
---

# `core.meta` — metaprogramowanie w czasie kompilacji {#core-meta-compile-time-metaprogramming}

`core.meta` dostarcza powierzchnię metaprogramowania w czasie kompilacji w bibliotece standardowej:
strumienie tokenów, quasi-cytowanie (quasi-quotation), rozpiętości źródłowe (source spans), refleksję typów i elementów,
parsowanie atrybutów i `@cfg`, konteksty uprawnień oraz metaprogramowanie taktyk.

## Mapa modułów {#module-map}

| Moduł | Rola | Kluczowe elementy |
|---|---|---|
| `core.meta.token` | Strumienie tokenów i drzewa leksykalne | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasi-cytowanie i budowniczowie składni | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Beznarzutowa refleksja w czasie kompilacji | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Metadane atrybutów i `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Rozpiętości źródłowe i lokalizacje | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Konteksty uprawnień czasu kompilacji i uchwyty AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Metaprogramowanie taktyk nad `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Sprawdzenia czasu kompilacji dla `@framework` i `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Doradcze atrybuty klasyfikacji fundamentalnej | Adnotacje osi Diakrisis |
| `core.meta.oracle` | Eksperymentalny interfejs wyroczni sugestii dowodowych | Niezaufane sugestie weryfikowane przed akceptacją |

## Odczytywanie predykatu konfiguracji {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` przyjmuje atrybut `cfg`
z jednym argumentem. Pozycyjny identyfikator reprezentuje flagę. Nazwany ciąg znaków
reprezentuje klucz i jego wartość. Dla `@cfg(target_os = "linux")` wywołanie
`as_key_value()` na sparsowanym predykacie zwraca `Maybe.Some` zawierające
parę `("target_os", "linux")`. Pola pozostają prywatne. Flagi oraz
predykaty złożone zwracają z tego akcesora `Maybe.None`.

Podczas konstruowania metadanych użyj `AttributeArg.named` z
`MetaAttributeValue.string` dla warunku nazwanego. Nazwany identyfikator
nie może zastępować ciągu znaków. Zniekształcony element podrzędny unieważnia całe
wyrażenie `all`, `any` lub `not`. Czytnik metadanych akceptuje co najwyżej
128 węzłów predykatu na dowolnej ścieżce, licząc z korzeniem.

## Zobacz też {#see-also}

- **[Język → metaprogramowanie](/pl/docs/language/meta/overview)** — interfejs użytkownika.
- **[Język → atrybuty](/pl/docs/language/attributes)** — formy `@` obsługiwane przez ten moduł.
- **[proof](/pl/docs/stdlib/proof)** — refleksja dowodowa korzysta z `TypeInfo` / `FunctionInfo`.
- **[dokumentacja referencyjna → taktyki](/pl/docs/reference/tactics)** — nazwy zarejestrowanych taktyk, do których rozwiązuje się `Custom`.
