---
sidebar_position: 1
title: meta
description: Programmation à la compilation — jetons, AST, réflexion, quotation, contextes de capacités.
status: partial
locale: "fr"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/fr/docs/stdlib/meta"
---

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
