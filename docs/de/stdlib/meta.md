---
sidebar_position: 1
title: meta
description: "Programmierung zur Kompilierzeit — Token, AST, Reflektion, Quote, Capability-Kontexte."
status: partial
locale: "de"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/de/docs/stdlib/meta"
---

# `core.meta` — Metaprogrammierung zur Kompilierzeit {#core-meta-compile-time-metaprogramming}

`core.meta` stellt die Schnittstelle der Standardbibliothek für Metaprogrammierung zur Kompilierzeit bereit: Token-Streams, Quasiquotation, Quelltext-Spans, Typ- und Element-Reflexion, Attribut- und `@cfg`-Parsing, Fähigkeitskontexte sowie Taktik-Metaprogrammierung.

## Modulübersicht {#module-map}

| Modul | Rolle | Zentrale Elemente |
|---|---|---|
| `core.meta.token` | Token-Streams und lexikalische Bäume | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasiquotation und Syntax-Builder | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Kostenlose Reflexion zur Kompilierzeit | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Attribut- und `@cfg`-Metadaten | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Quelltext-Spans und -Positionen | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Kompilierzeit-Fähigkeitskontexte und AST-Handles | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Taktik-Metaprogrammierung über `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Kompilierzeit-Prüfungen für `@framework` und `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Hinweisende Grundlagen-Klassifikationsattribute | Diakrisis-Achsenannotationen |
| `core.meta.oracle` | Experimentelle Orakel-Schnittstelle für Beweisvorschläge | Nicht vertrauenswürdige Vorschläge, die vor Annahme verifiziert werden |

## Ein Konfigurationsprädikat lesen {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` akzeptiert ein `cfg`-Attribut
mit einem Argument. Ein positionaler Bezeichner stellt ein Flag dar. Eine benannte Zeichenkette
stellt einen Schlüssel und seinen Wert dar. Für `@cfg(target_os = "linux")` liefert der Aufruf von
`as_key_value()` auf dem geparsten Prädikat `Maybe.Some` mit dem Paar
`("target_os", "linux")`. Die Felder bleiben privat. Flags und
zusammengesetzte Prädikate liefern bei diesem Zugriff `Maybe.None` zurück.

Verwenden Sie beim Konstruieren von Metadaten `AttributeArg.named` mit einem
`MetaAttributeValue.string` für eine benannte Bedingung. Ein benannter Bezeichner
kann nicht für eine Zeichenkette einspringen. Ein fehlerhaftes Kindelement macht den gesamten
`all`-, `any`- oder `not`-Ausdruck ungültig. Der Metadaten-Leser akzeptiert entlang jedes Pfads
höchstens 128 Prädikatknoten, einschließlich der Wurzel.

## Siehe auch {#see-also}

- **[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)** — Benutzerschnittstelle.
- **[Sprache → Attribute](/de/docs/language/attributes)** — die `@`-Formen, die dieses Modul unterstützt.
- **[proof](/de/docs/stdlib/proof)** — Beweisreflektion nutzt `TypeInfo` / `FunctionInfo`.
- **[Referenz → Taktiken](/de/docs/reference/tactics)** — Namen der registrierten Taktiken, zu denen `Custom` aufgelöst wird.
