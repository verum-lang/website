---
sidebar_position: 1
title: meta
description: Programmation à la compilation — jetons, AST, réflexion, quotation, contextes de capacités.
status: partial
locale: "fr"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/fr/docs/stdlib/meta"
---

# `core.meta` — métaprogrammation à la compilation {#core-meta-compile-time-metaprogramming}

`core.meta` fournit la surface de métaprogrammation à la compilation de la bibliothèque standard : flux de jetons, quasi-citation, plages de code source, réflexion sur les types et les éléments, analyse d’attributs et de `@cfg`, contextes de capacités et métaprogrammation de tactiques.

## Carte des modules {#module-map}

| Module | Rôle | Éléments clés |
|---|---|---|
| `core.meta.token` | Flux de jetons et arbres lexicaux | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasi-citation et constructeurs syntaxiques | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Réflexion à la compilation sans surcoût | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Métadonnées d’attributs et `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Plages et emplacements source | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Contextes de capacités de compilation et descripteurs AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Métaprogrammation de tactiques sur `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Vérifications à la compilation pour `@framework` et `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Attributs consultatifs de classification fondationnelle | Annotations d’axes Diakrisis |
| `core.meta.oracle` | Interface expérimentale d’oracle de suggestions de preuve | Suggestions non fiables vérifiées avant acceptation |

## Lire un prédicat de configuration {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` accepte un attribut `cfg`
avec un seul argument. Un identifiant positionnel représente un drapeau. Une
chaîne nommée représente une clé et sa valeur. Pour `@cfg(target_os = "linux")`,
l’appel à `as_key_value()` sur le prédicat analysé renvoie `Maybe.Some`
contenant la paire `("target_os", "linux")`. Les champs restent privés. Les
drapeaux et les prédicats composés renvoient `Maybe.None` depuis cet accesseur.

Lors de la construction de métadonnées, utilisez `AttributeArg.named` avec un
`MetaAttributeValue.string` pour une condition nommée. Un identifiant nommé ne
peut pas tenir lieu de chaîne. Un enfant malformé invalide l’ensemble de
l’expression `all`, `any` ou `not`. Le lecteur de métadonnées accepte au plus
128 nœuds de prédicat le long de tout chemin, en comptant la racine.

## Voir aussi {#see-also}

- **[Langage → métaprogrammation](/fr/docs/language/meta/overview)** — interface utilisateur.
- **[Langage → attributs](/fr/docs/language/attributes)** — les formes en `@` prises en charge par ce module.
- **[proof](/fr/docs/stdlib/proof)** — la réflexion de preuves consomme `TypeInfo` / `FunctionInfo`.
- **[référence → tactiques](/fr/docs/reference/tactics)** — noms des tactiques enregistrées vers lesquelles `Custom` se résout.
