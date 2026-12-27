---
sidebar_position: 7
title: Implémentations de protocoles dérivées
description: Générez des implémentations vérifiées de Clone, d’égalité, de hachage, d’ordre, de valeur par défaut et de ligne de base de données typée à partir des champs d’un type Verum.
locale: "fr"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/fr/docs/language/meta/derives"
---

# Implémentations de protocoles dérivées {#derived-protocol-implementations}

Utilisez `@derive` lorsque le comportement d’un type découle directement de ses
champs stockés. Le compilateur génère des blocs `implement` ordinaires qui
passent par le vérificateur de types habituel, de sorte que les appelants
génériques peuvent exiger ces bornes de protocole dans leurs signatures.

| Attribut | Cible | Comportement |
| --- | --- | --- |
| `@derive(Clone)` | Type enregistrement ou type somme nominal | Reconstruit l’enregistrement ou la variante active à partir de ses champs. |
| `@clone(copy)` | Champ nommé d’un type dérivant `Clone` | Copie directement la valeur stockée. Exige `Copy` sur son porteur et préserve le raffinement déclaré du champ. |
| `@derive(PartialEq)` | Type enregistrement ou type somme nominal | Compare les champs correspondants via leur opération d’égalité déclarée. Des variantes différentes sont comparées comme inégales. |
| `@derive(Eq)` | Type enregistrement ou type somme nominal | Génère une comparaison structurelle et exige une égalité réflexive (`Eq`) pour ses composants. |
| `@derive(Hash)` | Type enregistrement ou type somme nominal | Hache les champs dans l’ordre de déclaration. Un type somme hache également le discriminant de sa variante active. |
| `@derive(Ord)` | Enregistrement de projet non vide | Génère une comparaison lexicographique dans l’ordre de déclaration. La bibliothèque standard fournit `PartialOrd` via son implémentation générique globale pour `Ord`. |
| `@derive(Default)` | Enregistrement de projet non vide | Construit l’enregistrement en appelant `Default.default()` sur le type de chaque champ. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Enregistrement de ligne de base de données | Génère des implémentations typées de décodage de lignes SQL pour les lignes de résultats PostgreSQL/SQLite ou MySQL. |

## Démarrage rapide {#quick-start}

Dérivez `Clone`, `PartialEq` et `Eq` sur un enregistrement générique, combinez
`@clone(copy)` avec un champ raffiné et passez l’enregistrement à un appelant
générique contraint par `T: Clone` :

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

La méthode générée emprunte la source. Pour chaque champ ordinaire, elle
appelle l’implémentation `Clone` du type exact stocké. Une implémentation
personnalisée peut allouer, partager le stockage ou calculer une nouvelle
valeur ; le conteneur hérite de ces choix. Un type somme préserve son
discriminant et ne parcourt que la charge utile de la variante sélectionnée.

Un champ nommé peut demander explicitement une copie exacte par valeur avec
`@clone(copy)`. Le porteur du champ doit implémenter `Copy`. Pour un champ
raffiné, le compilateur lit la valeur d’origine selon son type déclaré complet,
en préservant son prédicat. Appeler le `clone` d’un porteur arbitraire
n’offrirait aucune garantie de ce type.

Dans `Sample<T>` ci-dessus, `sequence` est copié à l’identique et `value`
utilise sa propre implémentation de `Clone`. Un appelant manipulant `Sample<T>`
doit fournir la preuve pour `T: Clone`. Donner à un type une méthode inhérente
nommée `clone` ne fournit que cette méthode ; les bornes de protocole exigent
une implémentation de protocole.

Utilisez un bloc `implement Clone for T` manuel lorsque la copie dépend d’un
invariant entre plusieurs champs, ou lorsqu’un champ exige une opération
spécifique au domaine pour préserver son invariant. L’implémentation doit
construire une valeur complète. Consultez le
[contrat de copie de valeur](/fr/docs/language/memory-model#copy-depth) pour la
sémantique d’affectation et de stockage possédé.

## Égalité et hachage {#equality-and-hashing}

Utilisez `PartialEq` pour une relation qui admet des valeurs non réflexives
(comme le `NaN` en virgule flottante). Ne choisissez `Eq` que lorsque chaque
composant stocké prend en charge l’égalité réflexive.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Lorsque vous définissez manuellement l’égalité ou le hachage pour une clé,
veillez à ce que des clés égales transmettent des données identiques au hacheur
(`a == b` implique des entrées de hachage identiques). Pour un type somme dérivé,
le discriminant de la variante active contribue à la fois à l’égalité et au
hachage, afin que des variantes distinctes n’entrent jamais en collision par
accident.

## Ordre et valeurs par défaut {#ordering-and-defaults}

Dans les compilations de projet, le compilateur génère `Ord` et `Default` pour
les enregistrements non vides :

- Le `Ord` dérivé enchaîne `self.<field>.cmp(&other.<field>)` avec
  `Ordering.then` dans l’ordre de déclaration. Comme l’ordre des champs définit
  la priorité de tri, placez d’abord la clé de comparaison la plus significative.
  La bibliothèque standard fournit `PartialOrd` via son implémentation générique
  globale `implement<T: Ord> PartialOrd for T`.
- Le `Default` dérivé construit l’enregistrement en appelant
  `<FieldType>.default()` pour chaque champ.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Choisir entre implémentations dérivées et manuelles {#choosing-derived-vs-manual}

| Situation | Approche recommandée |
| --- | --- |
| Chaque champ participe de manière égale au clonage, à l’égalité, au hachage ou à l’ordre | Utilisez `@derive(...)` pour éviter le code répétitif et rester synchronisé lorsque les champs évoluent. |
| Un type met en cache des métadonnées dérivées (comme un hachage précalculé ou un horodatage) qui ne doivent pas affecter l’égalité | Écrivez manuellement `implement PartialEq`, `Eq` et `Hash` afin d’exclure les champs en cache de façon cohérente. |
| Un enregistrement possède un raffinement inter-champs ou une valeur par défaut canonique personnalisée (comme une capacité ou un port non nul) | Écrivez manuellement `implement Default` pour que la valeur par défaut respecte chaque invariant. |
| Un type requiert un formatage lisible ou de diagnostic (`Display`, `Debug`) ou une sérialisation réseau | Écrivez des blocs explicites `implement Display` / `implement Debug` plutôt que de compter sur `@derive`. |

## Dérivations non prises en charge {#unsupported-derives}

Une requête `@derive(...)` non appliquée dans les sources du projet produit
l’avertissement `W0507`. Cela inclut les noms de dérivation définis par
l’utilisateur ainsi que les protocoles dépourvus de générateur source ordinaire
(tels que `Copy`, `Debug`, `Display`, `Serialize`, `Deserialize` ou `Builder`).
Fournissez un bloc explicite `implement Proto for T` pour ces protocoles.
Consultez le
[registre des attributs](/fr/docs/reference/attribute-registry#derive) pour le
tableau complet des dérivations.

## Voir aussi {#see-also}

- [Protocoles](/fr/docs/language/protocols) — écrire des implémentations de protocoles manuelles et des implémentations génériques globales.
- [Modèle mémoire et profondeur de copie](/fr/docs/language/memory-model#copy-depth) — règles de copie par valeur lors de l’affectation et du stockage possédé.
- [Registre des attributs](/fr/docs/reference/attribute-registry#derive) — référence complète du compilateur pour `@derive` et `@clone(copy)`.
