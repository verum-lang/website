---
sidebar_position: 1
title: meta
description: "Programmazione a tempo di compilazione — token, AST, reflection, quote, contesti di capability."
status: partial
locale: "it"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/it/docs/stdlib/meta"
---

# `core.meta` — Metaprogrammazione a tempo di compilazione {#core-meta-compile-time-metaprogramming}

`core.meta` fornisce la superficie di metaprogrammazione a tempo di compilazione
della libreria standard: flussi di token, quasi-quotation, span sorgente, reflection di tipi
e elementi, parsing di attributi e `@cfg`, contesti di capability e
metaprogrammazione delle tattiche.

## Mappa dei moduli {#module-map}

| Modulo | Ruolo | Elementi chiave |
|---|---|---|
| `core.meta.token` | Flussi di token e alberi lessicali | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasi-quotation e builder sintattici | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Reflection a tempo di compilazione a costo zero | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Metadati per attributi e `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Span e posizioni sorgente | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Contesti di capability a tempo di compilazione e handle AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Metaprogrammazione delle tattiche su `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Controlli a tempo di compilazione per `@framework` e `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Attributi consultivi di classificazione fondazionale | Annotazioni dell'asse Diakrisis |
| `core.meta.oracle` | Interfaccia sperimentale dell'oracolo per suggerimenti di prova | Suggerimenti non attendibili verificati prima dell'accettazione |

## Leggere un predicato di configurazione {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` accetta un attributo `cfg`
con un solo argomento. Un identificatore posizionale rappresenta un flag. Una stringa con nome
rappresenta una chiave e il suo valore. Per `@cfg(target_os = "linux")`, la chiamata a
`as_key_value()` sul predicato analizzato restituisce `Maybe.Some` contenente
la coppia `("target_os", "linux")`. I campi restano privati. I flag e i
predicati composti restituiscono `Maybe.None` da questo accessore.

Quando si costruiscono metadati, usare `AttributeArg.named` con un
`MetaAttributeValue.string` per una condizione con nome. Un identificatore con nome
non può sostituire una stringa. Un figlio malformato invalida l'intera
espressione `all`, `any` o `not`. Il lettore di metadati accetta al massimo
128 nodi predicato lungo qualsiasi percorso, includendo la radice.

## Vedi anche {#see-also}

- **[Linguaggio → metaprogrammazione](/it/docs/language/meta/overview)** — superficie utente.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — le forme `@` supportate da questo modulo.
- **[proof](/it/docs/stdlib/proof)** — la reflection delle prove consuma `TypeInfo` / `FunctionInfo`.
- **[riferimento → tattiche](/it/docs/reference/tactics)** — nomi delle tattiche registrate a cui `Custom` si risolve.
