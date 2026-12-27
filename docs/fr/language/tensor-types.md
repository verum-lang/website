---
sidebar_position: 11
title: Types tenseurs
description: Littéraux tensoriels sur CPU, inférence de forme et diagnostic des opérations élément par élément.
locale: "fr"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/fr/docs/language/tensor-types"
---

# Types tenseurs {#tensor-types}

Sur CPU, écrivez `tensor<2,3> Float32` devant les valeurs pour créer deux lignes et trois colonnes.

## Pourquoi des tenseurs typés par leur forme ? {#why-shape-typed-tensors}

Le compilateur suit la forme à travers les liaisons `let` et signale les dimensions incompatibles dans l’expression qui combine les opérandes.

## Le type {#the-type}

La forme `[2,3]` est de rang 2. Un littéral accepte jusqu’à 8 axes. Choisissez le même type pour les deux opérandes parmi `Float32`, `Float64` et `Float`.

## Premier exemple : produit scalaire vérifié par forme {#first-example-shape-checked-dot-product}

Multipliez chaque ligne par les poids. La deuxième commence à l’indice linéaire 3. Ses produits donnent `4 + 10 + 18 = 32`. Le programme renvoie 0 si la somme est correcte.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Référence rapide des opérations tensorielles {#tensor-ops-reference}

| Opération | Règle de forme | Exemple | Diagnostic en cas d’incompatibilité |
|---|---|---|---|
| `+`, `-`, `*`, `/` élément par élément | Diffusion alignée à droite ; la taille `1` s’étend | `[2,3] * [3] → [2,3]` | `E405` sur des dimensions incompatibles &gt; 1 |
| Multiplication matricielle | Contracte la dimension interne | `[2,3] × [3,4] → [2,4]` | Incompatibilité de forme avant l’exécution |
| Réduction selon un axe | Supprime l’axe réduit | `[2,3] → [2]` | Axe hors des bornes du rang |
| Remodelage (`reshape`) | Préserve le nombre total d’éléments | `[2,3] → [6]` | Incompatibilité du nombre d’éléments |
| Littéral rempli de zéros | `{}` vide initialise tous les éléments à `0.0` | `tensor<2,3> Float32 {}` | Rang &gt; 8 rejeté |

## Arithmétique des formes {#shape-arithmetic}

Multipliez les dimensions pour compter les éléments. Les formes `[2,3]` et `[3,2]` ont chacune six éléments, mais des axes différents.

## Diffusion (broadcasting) {#broadcasting}

Pour `+`, `-`, `*` et `/`, alignez les axes à droite. Les axes manquants à gauche valent 1. Les tailles égales concordent et la taille 1 s’étend à la taille opposée. Deux tailles différentes supérieures à 1 provoquent `E405` avant l’exécution.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Multiplication matricielle {#matrix-multiplication}

Le produit matriciel contracte un axe. Ici, `*` multiplie les éléments correspondants et conserve les deux axes.

```text
[2,3] × [3,4] → [2,4]
```

## Réductions {#reductions}

La somme par ligne donne deux valeurs. L’exemple ne lit que les trois produits de la deuxième ligne.

```text
[2,3] → [2]
```

## Remodelage (reshape) {#reshape}

Changer de forme conserve le nombre d’éléments sans transposer la matrice.

```text
[2,3] → [6]
```

## Littéraux tenseurs {#tensor-literals}

Écrivez des valeurs flottantes explicites comme `1.0`. Un initialiseur vide remplit le tenseur de zéros.

```text
tensor<2,3> Float32 {}
```

## Interaction avec les types dépendants {#interaction-with-dependent-types}

L’inférence part de tailles concrètes. Les égalités symboliques demandent une justification distincte.

## Interaction avec la différenciation automatique {#interaction-with-autodiff}

Vérifiez séparément la forme du gradient. Une somme peut masquer une erreur d’axe.

## Recettes {#cookbook}

Voici comment répartir un biais ou un masque.

### Une couche entièrement connectée {#a-fully-connected-layer}

Appliquez un biais par colonne aux quatre échantillons.

```text
[4,3] + [3] → [4,3]
```

### Une tête d’attention multi-têtes {#a-multi-head-attention-head}

Partagez le même masque carré entre les lots et les têtes.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Convolution (simplifiée) {#convolution-simplified}

Si les canaux précèdent les axes spatiaux, utilisez un biais par canal et des dimensions spatiales unitaires.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interaction avec les autres fonctionnalités {#interaction-with-other-features}

Nommez les résultats intermédiaires avec `let` pour isoler l’opération en cause.

## Pièges courants {#common-pitfalls}

### « Le compilateur dit que `[3, 4]` et `[A, B]` ne s’unifient pas » {#the-compiler-says-3-4-and-a-b-don-t-unify}

Précisez les tailles dans le littéral et examinez chaque opérande.

### « Mon `reshape` échoue alors que les produits correspondent » {#my-reshape-fails-even-though-the-products-match}

Vérifiez aussi la disposition des données et l’ordre des axes.

### « La diffusion dit "dimension 2: 7 vs 7" et échoue quand même » {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Comparez tous les axes. Les dernières tailles concordent, les premières diffèrent.

```text
[2,7] + [3,7] → E405
```

### « `shape[0]` a compilé, mais `shape[i]` se plaint » {#shape-0-compiled-but-shape-i-complains}

Vérifiez que l’indice calculé est positif ou nul et strictement inférieur au rang.

## Configuration du vérificateur de formes {#shape-verifier-configuration}

Enregistrez l’exemple sous `tensor_example.vr` et lancez `verum check tensor_example.vr`. Remplacez les poids par `tensor<2> Float32 { 1.0, 2.0 }` pour obtenir `E405`.

## État de l’implémentation {#implementation-status}

Cette vérification couvre les littéraux sur CPU et les expressions élément par élément. Les annotations de type et les tenseurs dynamiques ont leurs propres règles.

## FAQ {#faq}

**Comment pondérer les lignes ?** Utilisez `[2,1]`. Un vecteur `[2]` s’alignerait sur les trois colonnes.

## Voir aussi {#see-also}

- [Types](./types.md)
- [Types de raffinement](./refinement-types.md)
- [Types dépendants](./dependent-types.md)
- [Tutoriel : petit réseau de neurones](../tutorials/small-nn.md)
- [Référence de grammaire — Types](../reference/grammar-ebnf.md#2-7-types)
