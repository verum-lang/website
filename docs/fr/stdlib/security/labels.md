---
sidebar_position: 12
title: "labels — étiquettes de classification à l'exécution"
description: "Valeurs d'étiquettes, comparaisons explicites de flux et API de l'enveloppe Labeled."
locale: "fr"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/fr/docs/stdlib/security/labels"
---

# `core.security.labels` — étiquettes de classification à l’exécution {#core-security-labels-runtime-classification-tags}

`core.security.labels` associe des valeurs à des étiquettes de classification et
fournit des fonctions pour comparer et combiner ces étiquettes. Une étiquette
est une valeur à l’exécution : un `Labeled<Text>` portant `Secret` et un
`Labeled<Text>` portant `Public` ont le même type. L’enveloppe n’empêche pas
automatiquement une information d’atteindre un journal, une réponse ou toute
autre sortie.

## Étiquettes et relation d’ordre {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` retourne un `Bool` selon cette relation d’ordre canonique :

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

La fonction compare les étiquettes ; l’appelant décide de l’usage à faire de sa
réponse. Par exemple, la comparaison de `Secret` vers `Public` retourne `false`,
tandis que la comparaison inverse retourne `true`.

Une étiquette personnalisée ne circule que vers une étiquette personnalisée
portant le même nom. Elle ne circule ni vers ni depuis aucune étiquette
canonique, y compris `Public` et `TopSecret`. Le module ne propose aucune API
permettant de déclarer des relations d’ordre supplémentaires. Si votre
application nécessite un ordre différent, elle doit implémenter et appliquer
cette politique séparément.

## L’enveloppe `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` stocke un champ `label: Label` et un champ `value: T`. Les deux
champs sont privés dans sa déclaration. L’API publique fournit la fabrique
`labeled` et `combine` ; elle ne fournit aucun accesseur de champ, aucune
méthode d’extraction ni aucune fonction `map`. Le code externe doit utiliser les
opérations exportées plutôt que construire l’enregistrement ou lire ses champs
directement.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` attache l’étiquette fournie sans valider la manière dont la valeur a
été obtenue. `combine` appelle `op` avec les deux valeurs brutes, puis retourne
son résultat muni des étiquettes combinées par `join`. La fonction de rappel
retourne `T` ; `combine` n’est donc pas une conversion générale de `Labeled<T>`
vers `Labeled<U>`.

La fonction de rappel est une fonction ordinaire. La propagation des étiquettes
ne restreint pas ses effets de bord et ne l’empêche pas d’exposer ses
arguments. Passez en revue le comportement des fonctions de rappel et des
opérations de sortie partout où la confidentialité importe ; les champs privés à
eux seuls n’établissent pas de contrôle du flux d’information.

## Comparer et combiner des étiquettes {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Entrées | Résultat de `join` |
|---|---|
| Deux étiquettes canoniques | L’étiquette la plus élevée dans l’ordre canonique |
| Étiquettes personnalisées portant le même nom | Cette étiquette personnalisée |
| Étiquettes personnalisées différentes, ou une étiquette personnalisée et une étiquette canonique | `TopSecret` |

Pour les étiquettes canoniques, `join` calcule la borne supérieure minimale. La
valeur de repli `TopSecret` pour les étiquettes personnalisées incomparables
n’est qu’une valeur de retour : `flows_to` rejette toujours un flux d’une
étiquette personnalisée vers `TopSecret`. Ne considérez pas cette valeur de
repli comme une preuve que les deux entrées peuvent circuler vers le résultat
selon une politique personnalisée.

## Utiliser les étiquettes dans une application {#using-labels-in-an-application}

Utilisez `Label` et `flows_to` pour les décisions de classification explicites
là où votre application dispose des étiquettes pertinentes. Vérifiez le
résultat avant l’opération dont vous souhaitez faire respecter la politique.
Comme l’enveloppe ne possède aucune API d’inspection publique, elle ne fournit
pas d’adaptateur générique de journalisation ou de sérialisation vérifiée via
son interface publique.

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

Gardez les secrets hors des journaux et des réponses publiques via le code
applicatif qui produit ces sorties. Créer un `Labeled<T>` ne fait pas suivre
son étiquette par le journaliseur, et un `Text` ordinaire ne devient pas un type
statiquement restreint simplement parce qu’il est passé par cette enveloppe.

Le module ne fournit aucune opération `declassify(Labeled<T>)`, aucun audit
automatique de déclassement d’étiquettes ni aucune commande
`verum analyze --label-lattice`. Les annotations de classification du
compilateur constituent un mécanisme distinct ; un champ `Label` à l’exécution
ne les configure pas. Consultez les
[limitations des capacités](/fr/docs/stdlib/security/capabilities) avant de
vous fier aux annotations pour autoriser une opération.

## Sources et guides associés {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — déclarations et implémentations des fonctions ci-dessus.
- [Guide de sécurité](/fr/docs/guides/security) — pratiques de sécurité applicative.
- [Régions](/fr/docs/stdlib/security/regions) — API des régions mémoire et limitations.
