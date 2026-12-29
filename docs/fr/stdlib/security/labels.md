---
sidebar_position: 12
title: "labels — étiquettes de classification à l'exécution"
description: "Valeurs d'étiquettes, comparaisons explicites de flux et API de l'enveloppe Labeled."
status: partial
status_detail: "Anneau 5 (domain). core-tests/security/labels réussit sous l'interpréteur et couvre les variantes de Label, la construction de Labeled, l'ordre flows_to et join ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/fr/docs/stdlib/security/labels"
---

# `core.security.labels` — étiquettes de classification à l'exécution {#core-security-labels-runtime-classification-tags}

**Anneau 5 (`domain`) — Étiquettes de classification de flux d'information à l'exécution**

`core.security.labels` associe des valeurs à des étiquettes de classification et
fournit des fonctions pour comparer et combiner ces étiquettes. Une étiquette
est une valeur à l'exécution : un `Labeled<Text>` portant `Secret` et un
`Labeled<Text>` portant `Public` ont le même type. L'enveloppe n'empêche pas
automatiquement une information d'atteindre un journal, une réponse ou toute
autre sortie.

## Prise en main rapide {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Résumé de l'API {#api-summary}

| Symbole | Signature | Rôle |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Attache une étiquette de classification à l'exécution (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Vérifie l'ordre canonique (`Public <= Internal <= Secret <= TopSecret`) ou `Custom { name }` identique |
| `join` | `fn(a: Label, b: Label) -> Label` | Borne supérieure minimale sur les étiquettes canoniques (les étiquettes personnalisées incomparables se replient sur `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Applique `op` aux charges utiles et étiquette le résultat avec `join(a.label, b.label)` |

## Étiquettes et ordre {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` implémente `PartialEq`, `Eq`, `Clone`, `Display` et `Debug`.
`flows_to(lo, hi)` renvoie un `Bool` selon cet ordre canonique :

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

La fonction compare les étiquettes ; l'appelant décide de l'usage à faire de sa
réponse. Par exemple, la comparaison de `Secret` vers `Public` renvoie `false`,
tandis que la comparaison inverse renvoie `true`.

Une étiquette personnalisée ne s'écoule que vers une étiquette personnalisée de
même nom. Elle ne s'écoule ni vers ni depuis aucune étiquette canonique, y
compris `Public` et `TopSecret`. Le module ne dispose d'aucune API pour déclarer
des relations d'ordre supplémentaires. Si votre application nécessite un autre
ordre, elle doit implémenter et appliquer cette politique séparément.

## L'enveloppe `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` expose deux champs publics : `public label: Label` et
`public value: T` (et `Label.Custom` expose `public name: Text`).
Utilisez la fabrique `labeled` pour construire des valeurs étiquetées et
`combine` pour propager les étiquettes lors d'opérations binaires ; le code
externe peut inspecter `x.label` et `x.value` directement le cas échéant :

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` attache l'étiquette fournie sans valider comment la valeur a été
obtenue. `combine` appelle `op` avec les deux valeurs brutes, puis renvoie son
résultat avec les étiquettes combinées par `join`. La fonction de rappel renvoie
`T`, si bien que `combine` n'est pas une conversion générale de `Labeled<T>`
vers `Labeled<U>`.

La fonction de rappel est une fonction ordinaire. La propagation d'étiquettes ne
restreint pas ses effets de bord et ne l'empêche pas d'exposer ses arguments.
Examinez le comportement des fonctions de rappel et les opérations de sortie
partout où la confidentialité importe ; les étiquettes à l'exécution portent des
métadonnées de classification explicites plutôt qu'un confinement de flux
d'information à la compilation.

## Comparer et combiner les étiquettes {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Entrées | Résultat de `join` |
|---|---|
| Deux étiquettes canoniques | L'étiquette la plus élevée dans l'ordre canonique |
| Étiquettes personnalisées de même nom | Cette étiquette personnalisée |
| Étiquettes personnalisées différentes, ou une personnalisée et une canonique | `TopSecret` |

Pour les étiquettes canoniques, `join` calcule la borne supérieure minimale. Le
repli `TopSecret` pour les étiquettes personnalisées incomparables n'est qu'une
valeur de retour : `flows_to` rejette toujours un flux d'une étiquette
personnalisée vers `TopSecret`. Ne considérez pas ce repli comme une preuve que
les deux entrées peuvent s'écouler vers le résultat sous une politique
personnalisée.

## Utiliser les étiquettes dans une application {#using-labels-in-an-application}

Utilisez `Label` et `flows_to` pour les décisions explicites de classification
là où votre application dispose des étiquettes pertinentes. Vérifiez le
résultat avant l'opération dont vous souhaitez faire appliquer la politique ;
le module ne fournit pas d'adaptateurs intégrés de journalisation ou de
sérialisation vérifiées, de sorte que l'application de la politique reste
explicite au point d'appel.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Maintenez les secrets hors des journaux et des réponses publiques grâce au code
applicatif qui produit ces sorties. Créer un `Labeled<T>` ne fait pas suivre son
étiquette par le journaliseur, et un `Text` ordinaire ne devient pas un type
statiquement restreint du simple fait d'être passé par cette enveloppe.

Le module ne fournit ni opération `declassify(Labeled<T>)`, ni audit automatique
de déclassement d'étiquettes, ni commande `verum analyze --label-lattice`. Les
annotations de classification du compilateur constituent un mécanisme
distinct ; un champ `Label` à l'exécution ne les configure pas. Consultez les
[limitations des capacités](/fr/docs/stdlib/security/capabilities) avant de vous
appuyer sur des annotations pour autoriser une opération.

## Source et recommandations connexes {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — déclarations et implémentations des fonctions ci-dessus.
- [Guide de sécurité](/fr/docs/guides/security) — pratiques de sécurité applicative.
- [Régions](/fr/docs/stdlib/security/regions) — API des régions mémoire et limitations.
