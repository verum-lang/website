---
sidebar_position: 7
title: Implémentations de protocoles dérivées
description: Générer des implémentations vérifiées de Clone, d’égalité et de hachage à partir des champs d’un type Verum.
locale: "fr"
canonicalId: "language/meta/derives"
canonicalSha256: "a61f72da076bcdc5"
slug: "/fr/docs/language/meta/derives"
---

# Implémentations de protocoles dérivées {#derived-protocol-implementations}

Utilisez `@derive` lorsque le comportement d’un type découle de ses champs stockés. Le compilateur génère des implémentations de protocoles ordinaires. Un appelant générique peut exiger ces implémentations dans sa signature.

| Attribut | Comportement |
| --- | --- |
| `@derive(Clone)` | Reconstruit l’enregistrement ou la variante active à partir de ses champs. |
| `@derive(PartialEq)` | Compare les champs correspondants via leur opération d’égalité déclarée. Des variantes différentes sont jugées inégales. |
| `@derive(Eq)` | Génère la comparaison structurelle et exige l’égalité réflexive pour ses composants. |
| `@derive(Hash)` | Hache les champs dans l’ordre de déclaration. Un type somme hache également le discriminant de sa variante active. |

## Clone {#clone}

La méthode générée emprunte la source. Pour chaque champ ordinaire, elle appelle l’implémentation `Clone` du type exact stocké. Une implémentation personnalisée peut allouer, partager du stockage ou calculer une nouvelle valeur. Le conteneur hérite de ces choix. Un type somme préserve son discriminant et ne visite que la charge utile de la variante sélectionnée.

Un champ nommé peut demander explicitement une copie exacte de valeur avec `@clone(copy)`. Le porteur du champ doit implémenter `Copy`. Pour un champ raffiné, le compilateur lit la valeur originale avec son type déclaré complet, en préservant son prédicat. Appeler le `clone` d’un porteur arbitraire n’offrirait aucune garantie de ce type.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Ici, la séquence est copiée sans modification et la charge utile utilise sa propre implémentation de `Clone`. Un appelant utilisant `Sample<T>` doit fournir une preuve pour `T: Clone`. Donner à un type une méthode inhérente nommée `clone` ne fournit que cette méthode. Les bornes de protocole exigent une implémentation de protocole.

Utilisez un `implement Clone` manuel lorsque la copie dépend d’une relation entre champs, ou qu’un champ nécessite une opération propre au domaine pour préserver son invariant. L’implémentation doit construire une valeur complète. Le [contrat de copie de valeur](/fr/docs/language/memory-model#copy-depth) décrit l’affectation et le traitement du stockage possédé et des références.

## Égalité et hachage {#equality-and-hashing}

Utilisez `PartialEq` pour une relation qui admet des valeurs non réflexives. Ne choisissez `Eq` que lorsque chaque composant stocké prend en charge l’égalité réflexive. Un enregistrement contenant un champ à virgule flottante, par exemple, ne peut pas acquérir une preuve de réflexivité à partir de sa forme d’enregistrement.

Lorsque vous définissez l’égalité ou le hachage manuellement pour une clé, assurez-vous que deux clés égales fournissent des données équivalentes au hacheur. Pour une somme dérivée, la variante active contribue à la fois à l’égalité et au hachage.

## Ordre et valeurs par défaut {#ordering-and-defaults}

Le compilateur du projet peut générer `Ord` et `Default` pour les enregistrements non vides. L’ordre dérivé compare les champs lexicographiquement dans l’ordre de déclaration. Les valeurs par défaut dérivées appellent le constructeur par défaut de chaque type de champ. La bibliothèque standard fournit `PartialOrd` pour les types qui implémentent `Ord`.

## Dérivations non prises en charge {#unsupported-derives}

Un derive de projet non appliqué produit `W0507`. Cela inclut les demandes de derives définis par l’utilisateur ainsi que la génération de sérialisation, d’affichage ou de constructeurs (*builders*). Fournissez explicitement l’implémentation de protocole requise. La [référence des attributs](/fr/docs/reference/attribute-registry#derive) répertorie les formes disponibles.