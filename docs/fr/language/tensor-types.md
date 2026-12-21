---
sidebar_position: 11
title: Types tenseurs
description: "Tableaux multidimensionnels typés par leur forme, avec vérification statique des formes à la compilation et coût d’exécution nul pour les erreurs de forme."
locale: "fr"
canonicalId: "language/tensor-types"
canonicalSha256: "b117c5ed8919bec9"
slug: "/fr/docs/language/tensor-types"
---

# Types tenseurs {#tensor-types}

> **En bref.** Un type tenseur `Tensor<Float32, [3, 224, 224]>` décrit
> un tableau tridimensionnel de flottants 32 bits ayant la forme indiquée.
> Les incompatibilités de forme — produit matriciel mal dimensionné, mauvais axe pour
> une réduction, diffusion (broadcasting) invalide — sont interceptées par le vérificateur
> de types avant l’exécution du programme. À l’exécution, un tenseur n’est qu’un tampon
> contigu accompagné de foulées (strides) connues à la compilation.

```verum
// Forme statique — le système de types l’impose.
fn image_channels(img: Tensor<Float32, [3, H, W]>) -> Int { 3 }

// Polymorphe en forme — H et W peuvent varier, le compilateur en assure le suivi.
fn resize<H, W>(img: Tensor<Float32, [3, H, W]>);
             -> Tensor<Float32, [3, 224, 224]> { ... }

// Produit matriciel : les dimensions internes doivent concorder, sinon le vérificateur de types rejette.
fn matmul<M, K, N>(a: Tensor<Float32, [M, K]>,
                   b: Tensor<Float32, [K, N]>)
               -> Tensor<Float32, [M, N]> { ... }
```

:::info{title="État d’avancement"}
Connecté de bout en bout dans le système de types : `Tensor<Element, [Shape]>`
est analysé syntaxiquement, vérifié en types et valide l’arithmétique des formes à la
compilation sur plus de 40 tests VBC de bout en bout. L’arithmétique des formes à la
compilation est **stable** ; l’inférence de diffusion (broadcasting) est **en cours de maturation** ;
l’indexation raffinée par forme (`t[i]` avec `i < shape[0]`) est **expérimentale**.
:::

## Pourquoi des tenseurs typés par leur forme ? {#why-shape-typed-tensors}

La grande majorité des bogues en apprentissage automatique sont des bogues de forme :
lot vs sans lot, produit matriciel transposé, mauvais axe pour `sum` ou
`mean`, diffusion incompatible. NumPy et PyTorch transforment ces erreurs en
`ValueError` à l’exécution, souvent au cœur d’une boucle d’entraînement après une
heure de calcul.

| Classe de bogue | NumPy/PyTorch | Verum |
|---|---|---|
| `a @ b` avec dimensions internes incompatibles | `ValueError` à l’exécution | Erreur de compilation, forme visible |
| `sum(x, axis=5)` sur `x` de rang 3 | Erreur à l’exécution | Erreur de compilation |
| Diffusion entre `[4, 3, 1]` et `[4, 5]` | Erreur à l’exécution | Erreur de compilation |
| Erreur d’indice décalé d’un cran dans un découpage de lot | Résultat silencieusement faux | Erreur de compilation ou d’indice raffiné |
| `.unsqueeze` oublié | Dérive de forme à l’opération suivante | Erreur de compilation |

Le typage des formes déplace tout cela vers la compilation. Le coût à l’exécution est
**nul** — les formes n’existent que dans le système de types.

## Le type {#the-type}

```ebnf
tensor_type_expr    = 'tensor' , '<' , shape_params , '>' , type_expr ;
shape_params    = expression_list ;
dimension           = integer_lit | identifier | meta_arith_expr ;
```

Deux formes syntaxiques équivalentes :

```verum
// forme générique — utilise une liste au niveau des types
Tensor<Float32, [3, 224, 224]>

// forme explicite — reflète la syntaxe des littéraux tenseurs
tensor<3, 224, 224> Float32
```

Les deux s’élaborent vers le même nœud `Type.Tensor`. Utilisez la forme générique
dans le code courant ; utilisez la forme explicite dans les contextes numériques
où la ressemblance avec le littéral facilite la lecture.

## Premier exemple : produit scalaire vérifié par forme {#first-example-shape-checked-dot-product}

```verum
fn dot<N>(a: Tensor<Float32, [N]>, b: Tensor<Float32, [N]>) -> Float32 {
    let mut acc = 0.0;
    for i in 0..N { acc += a[i] * b[i]; }
    acc
}

let x: Tensor<Float32, [3]> = tensor<3> Float32 { 1.0, 2.0, 3.0 };
let y: Tensor<Float32, [3]> = tensor<3> Float32 { 4.0, 5.0, 6.0 };
let z = dot(x, y);  // ok, N = 3 inféré

let w: Tensor<Float32, [4]> = tensor<4> Float32 { 1, 2, 3, 4 };
// dot(x, w);  // ERREUR : attendu Tensor<_, [3]>, trouvé Tensor<_, [4]>
```

## Arithmétique des formes {#shape-arithmetic}

Les formes sont des expressions évaluées à la compilation sur des entiers naturels et
des identifiants liés. Verum prend en charge les opérateurs usuels dans les positions
de forme :

```verum
fn concat<A, B>(
    a: Tensor<Float32, [A]>,
    b: Tensor<Float32, [B]>,
) -> Tensor<Float32, [A + B]> { ... }

fn reshape_flat<H, W>(
    img: Tensor<Float32, [3, H, W]>,
) -> Tensor<Float32, [3 * H * W]> { ... }

fn kron<A, B, C, D>(
    x: Tensor<Float32, [A, B]>,
    y: Tensor<Float32, [C, D]>,
) -> Tensor<Float32, [A * C, B * D]> { ... }
```

Les opérateurs disponibles dans les positions de forme sont les mêmes qu’en
méta-arithmétique : `+`, `-`, `*`, `/` (division entière) et le
groupement entre parenthèses. L’égalité entre expressions de forme utilise SMT
afin que `[A + B]` et `[B + A]` s’unifient.

## Diffusion (broadcasting) {#broadcasting}

La diffusion est vérifiée par `tensor_shape_checker`. Deux règles :

1. Les formes sont alignées par la droite. Les dimensions de tête manquantes valent
   implicitement `1`.
2. Deux dimensions s’alignent si elles sont égales, ou si l’une des deux vaut `1`.

Le vérificateur calcule symboliquement la forme issue de la diffusion :

```verum
// Types d’entrée
let x: Tensor<Float32, [4, 3, 1]>;
let y: Tensor<Float32, [   3, 5]>;

// Forme de sortie calculée à la compilation
let z: Tensor<Float32, [4, 3, 5]> = x + y;
```

Une diffusion invalide est *destinée* à provoquer une erreur de compilation signalant
l’axe en cause.

:::danger{title="ce n’est pas le cas, et le programme fait planter le"}
compilateur à l’exécution
Le texte précédent indiquait ici que le message ci-dessous était « illustratif plutôt
qu’une transcription capturée » parce que deux tentatives de construire une
incompatibilité s’étaient heurtées à des problèmes de syntaxe sans rapport. Construit avec
la propre forme de littéral tenseur de la grammaire, on obtient ceci :

```verum
let a = tensor<2, 3> Float32 { };
let b = tensor<5, 4> Float32 { };
let c = a + b;                      // axes 2 vs 5 et 3 vs 4, aucune diffusion
```

    verum check   propre, zéro diagnostic

le diagnostic promis n’apparaît donc pas.

**Le comportement à l’exécution est pire, et ne concerne même pas les formes.**
Isolé à l’aide de témoins après qu’une première lecture de cette mesure s’est révélée
erronée :

| programme | `verum run` |
|---|---|
| aucun tenseur du tout | s’exécute |
| `let a = tensor<2, 3> Float32 { };` et rien d’autre | **ICE** |
| la même chose avec un corps rempli `{ [[1.0, …], …] }` | **ICE** |
| deux tenseurs de même forme additionnés | **ICE** |
| deux tenseurs de formes incompatibles additionnés | **ICE** |

    internal compiler error (worker thread panicked): Expected int, got Some(0)

Un littéral tenseur ne survit pas à l’exécution, avec ou sans données, avec
ou sans arithmétique. La question des formes ne peut donc même pas être atteinte à
l’exécution aujourd’hui — l’acceptation d’une incompatibilité par `verum check` résume
tout le comportement observable sur les formes.

**La forme d’annotation `Tensor<T, [dims]>` utilisée tout au long de cette page ne
transporte pas du tout les formes.** `Tensor<Float32, [4, 3, 1]>` se résout en
`DynTensor<Float32, [Int; 3]>` — le rang survit, mais pas les tailles.
Seul le littéral `tensor<2, 3> Float32 { }` produit un type porteur de
forme (`Tensor<Float32, Const<Int>, Const<Int>>`), et même là, les
tailles sont `Const<Int>` plutôt que les constantes elles-mêmes.

Tant que cela n’est pas corrigé, considérez les formes dans une annotation de tenseur comme
une documentation pour le lecteur, et non comme une contrainte que le compilateur va
appliquer — et attendez-vous à un plantage plutôt qu’à un diagnostic lorsqu’elles
divergent.
:::

Le message que le vérificateur est censé produire :

```
error<E1311>: cannot broadcast shapes [4, 3, 1] and [4, 5]
  --> src/net.vr:18:13
   |
18 |     let z = x + y;
   |             ^^^^^ dimension 1: 3 vs 5 (neither is 1)
   = note: broadcasting requires each axis to be equal or one of
           the operands to be 1 at that axis.
```

## Multiplication matricielle {#matrix-multiplication}

```verum
fn matmul<M, K, N>(
    a: Tensor<Float32, [M, K]>,
    b: Tensor<Float32, [K, N]>,
) -> Tensor<Float32, [M, N]> { ... }

let a: Tensor<Float32, [3, 4]> = ...;
let b: Tensor<Float32, [4, 5]> = ...;
let c = matmul(a, b);  // Tensor<Float32, [3, 5]>, inféré

let d: Tensor<Float32, [6, 5]> = ...;
// matmul(a, d); // ERREUR : incompatibilité sur les dimensions internes : 4 vs 6
```

La multiplication matricielle par lots suit le même schéma avec des dimensions de
diffusion en tête :

```verum
fn bmm<B, M, K, N>(
    a: Tensor<Float32, [B, M, K]>,
    b: Tensor<Float32, [B, K, N]>,
) -> Tensor<Float32, [B, M, N]> { ... }
```

## Réductions {#reductions}

Les réductions contractent un axe choisi. L’axe est un entier connu à la
compilation ; le vérificateur s’assure qu’il est dans les bornes :

```verum
fn sum_axis<Rank, Axis, S: Shape<Rank>>(
    t: Tensor<Float32, S>,
) -> Tensor<Float32, S.without(Axis)>
    where Axis < Rank;
```

`S.without(Axis)` est une fonction au niveau des types sur les formes : elle supprime
l’élément à l’indice `Axis`. Spécifiée à la compilation, vérifiée par le
vérificateur.

## Remodelage (reshape) {#reshape}

```verum
fn reshape<OldShape, NewShape>(
    t: Tensor<Float32, OldShape>,
) -> Tensor<Float32, NewShape>
    where product(OldShape) == product(NewShape);
```

Le prédicat `product(...)` garantit la conservation du nombre d’éléments —
vérifiée par SMT à la compilation.

## Littéraux tenseurs {#tensor-literals}

Les littéraux tenseurs associent une forme explicite à des éléments imbriqués :

```verum
let eye3: Tensor<Float32, [3, 3]> = tensor<3, 3> Float32 {
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0,
};

let batch: Tensor<Int, [2, 3]> = tensor<2, 3> Int {
    [1, 2, 3],
    [4, 5, 6],
};
```

Le nombre d’éléments doit être égal à `∏ shape_i`, ce qui est vérifié au moment de
l’analyse syntaxique. Les littéraux peuvent être des tableaux imbriqués (style PyTorch) ou
plats (style BLAS) ; les deux sont acceptés.

## Interaction avec les types dépendants {#interaction-with-dependent-types}

Les dimensions de forme vivent (généralement) au niveau des types ; lorsque vous avez besoin
d’une **dimension évaluée à l’exécution**, vous utilisez des types dépendants :

```verum
fn concat_dyn(a: Tensor<Float32, [n]>, b: Tensor<Float32, [m]>)
            -> Tensor<Float32, [n + m]>
    where n: Nat, m: Nat;
```

`n` et `m` sont des indices à typage dépendant ; la forme de retour est
calculée à partir d’eux. À l’exécution, les dimensions deviennent de simples
entiers transportés aux côtés du tampon.

## Interaction avec la différenciation automatique {#interaction-with-autodiff}

Les types tenseurs interagissent avec `@grad` et `@jit` :

```verum
@grad
fn loss(x: Tensor<Float32, [Batch, 10]>, w: Tensor<Float32, [10, 1]>)
       -> Tensor<Float32, [Batch, 1]>
{
    matmul(x, w)
}
```

Les formes des gradients sont calculées à partir des formes directes, ce qui vous donne
des passes arrière statiquement typées.

## Recettes {#cookbook}

### Une couche entièrement connectée {#a-fully-connected-layer}

```verum
type Linear<In, Out> is {
    weight: Tensor<Float32, [Out, In]>,
    bias:   Tensor<Float32, [Out]>,
};

implement Linear<In, Out> {
    fn forward<Batch>(&self, x: Tensor<Float32, [Batch, In]>)
                           -> Tensor<Float32, [Batch, Out]>
    {
        matmul(x, self.weight.transpose()) + self.bias
    }
}
```

Chaque forme dans `forward` est *censée* être vérifiée par rapport à la déclaration
de la couche, afin qu’une incompatibilité de forme dans la boucle d’entraînement apparaisse
comme une erreur de compilation dès la définition de la couche. Voir la mesure dans la
section sur la diffusion ci-dessus : les formes écrites dans une annotation `Tensor<T, [dims]>`
ne sont pas encore portées dans le type aujourd’hui, donc cette vérification n’a
pas encore lieu.

### Une tête d’attention multi-têtes {#a-multi-head-attention-head}

```verum
fn attention<B, H, T, D>(
    q: Tensor<Float32, [B, H, T, D]>,
    k: Tensor<Float32, [B, H, T, D]>,
    v: Tensor<Float32, [B, H, T, D]>,
) -> Tensor<Float32, [B, H, T, D]> {
    let scores   = matmul(q, k.transpose(-1, -2)) / sqrt(D as Float32);
    let weights  = softmax(scores, axis=-1);
    matmul(weights, v)
}
```

Toutes les dimensions des têtes sont polymorphes — une seule implémentation, une infinité
de tailles.

### Convolution (simplifiée) {#convolution-simplified}

```verum
fn conv2d<B, C_in, C_out, Kh, Kw, H, W>(
    input:  Tensor<Float32, [B, C_in, H, W]>,
    weight: Tensor<Float32, [C_out, C_in, Kh, Kw]>,
) -> Tensor<Float32, [B, C_out, H - Kh + 1, W - Kw + 1]>
    where Kh <= H, Kw <= W;
```

La forme spatiale de sortie est *calculée* à partir de l’entrée, et la clause
`where Kh <= H, Kw <= W` est ce qui devrait rejeter un noyau 3×3 sur une
entrée 2×2. Même réserve que ci-dessus : la contrainte est exprimable, mais les
formes qu’elle contraint ne sont pas encore portées par le type, elle ne se déclenche
donc pas aujourd’hui.

## Interaction avec les autres fonctionnalités {#interaction-with-other-features}

| Avec... | Comportement |
|---|---|
| **Types de raffinement** | Les types d’éléments d’un tenseur peuvent être raffinés : `Tensor<Float32 { self >= 0 }, [N]>` — impose la non-négativité élément par élément. |
| **Linéarité** | Les tenseurs résidant sur GPU peuvent être déclarés `linear` afin que `.unmap()` soit obligatoire. |
| **Protocoles** | `Add`, `Mul`, `Matmul`, etc. sont des protocoles paramétrés par des relations de forme. |
| **Étagement méta** | L’arithmétique des formes a lieu à la compilation ; `@stage` peut précalculer les formes tout au long d’un pipeline. |
| **Vérification** | Les réductions et les remodelages émettent automatiquement des obligations SMT. |

## Pièges courants {#common-pitfalls}

### « Le compilateur dit que `[3, 4]` et `[A, B]` ne s’unifient pas » {#the-compiler-says-3-4-and-a-b-don-t-unify}

Vous appelez une fonction polymorphe en forme avec des tenseurs concrets,
mais le compilateur ne parvient pas à déduire `A = 3, B = 4`. Ajoutez des arguments de type :
`f<3, 4>(t)` — ou attendez que l’inférence voie à la fois les arguments et
le type de retour.

### « Mon `reshape` échoue alors que les produits correspondent » {#my-reshape-fails-even-though-the-products-match}

La contrainte SMT est `product(OldShape) == product(NewShape)`,
et l’arithmétique non linéaire est indécidable en général. Fournissez une
indication : `reshape<[A*B, C]>(t)` ou découpez le remodelage en étapes
avec des formes intermédiaires connues.

### « La diffusion dit "dimension 2: 7 vs 7" et échoue quand même » {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Vérifiez les dimensions de tête ; la diffusion est alignée par la droite, donc
`[7, 3, 1]` face à `[3, 1]` possède bien des dimensions *finales* égales, mais il manque
au second opérande un `7` en tête. Utilisez `unsqueeze` ou laissez explicitement la
diffusion insérer des `1`.

### « `shape[0]` a compilé, mais `shape[i]` se plaint » {#shape-0-compiled-but-shape-i-complains}

Les indiçages de forme avec des indices *symboliques* sont typés par raffinement
(`i < Rank`). Soit vous liez `i` avec un type raffiné, soit vous utilisez une
constante connue à la compilation.

## Configuration du vérificateur de formes {#shape-verifier-configuration}

L’outillage qui pilote directement le vérificateur de formes (analyse statique
personnalisée, intégrations IDE, passes de lint avancées) contrôle son
comportement via `verum_verification::tensor_shapes::VerificationConfig`,
la structure détenue par `ShapeVerifier`. Chaque champ documenté est honoré
par le vérificateur (aucune défense inerte) :

| Champ | Défaut | Ce qu’il contrôle |
|-------|--------|-------------------|
| `allow_broadcast` | `true` | Autoriser la diffusion dans les opérations élément par élément. Lorsque `false`, `verify_broadcast` rejette toute paire de formes non identiques. Restreint le vérificateur à une sémantique d’égalité stricte pour les outils souhaitant signaler les diffusions implicites. |
| `require_resolved` | `false` | Lorsque `true`, chaque méta-paramètre doit être résolu — seules les formes statiques entièrement résolues sont acceptées, et les variables de forme polymorphes (par ex. `Tensor<T, [N, M]>`) sont rejetées. Notez la polarité : le réglage permissif est `false`, qui est la valeur par défaut. |
| `max_rank` | `8` | Plafond de rang par tenseur, appliqué à l’entrée de chaque opération `verify_*` : matmul (les deux opérandes), opérations élément par élément (les deux), diffusion (les deux + contrôle du rang résultat), réduction, transposition, remodelage (`input` + `new_shape`), et concaténation (chaque entrée). Une forme dont `rank()` dépasse `max_rank` renvoie `ShapeError::InvalidOperation { operation, requirement: "rank ≤ max_rank (N)", actual: "rank K" }`, en nommant l’opération fautive. Abaissez cette limite sur les cibles contraintes en mémoire pour déceler des architectures de modèles qui feraient exploser le budget d’analyse statique ; relevez-la pour les charges de recherche manipulant des tenseurs de très haut rang. |

Une surcharge typique conserve toutes les valeurs par défaut sauf le plafond de
rang — par ex., pour abaisser `max_rank` à `4` pour une cible
contrainte en mémoire, construisez une `VerificationConfig` dont
`max_rank` vaut `4` et passez-la à `ShapeVerifier`.

La vérification s’exécute en `O(1)` par appel (la comparaison de rang est une
simple lecture de champ), de sorte que resserrer le plafond ne coûte rien au moment
de la vérification tout en offrant un diagnostic précoce sur des pathologies de forme
qui n’apparaîtraient autrement que bien plus tard lors de la génération de code.

## État de l’implémentation {#implementation-status}

| Fonctionnalité | État | Notes |
|---|---|---|
| Type `Tensor<E, [Shape]>` | **Stable** | de première classe dans le système de types |
| Analyseur / vérificateur de littéraux tenseurs | **Stable** | forme inférée à partir de la structure du littéral |
| Arithmétique des formes dans les types | **Stable** | `*`, `+`, `Min`, `Max` à la compilation sur les dimensions |
| Inférence de diffusion (broadcasting) | **En cours de maturation** | règles d’alignement à la NumPy |
| Matmul / matmul par lots | **Stable** | le vérificateur de formes impose l’égalité des dimensions internes |
| Surcharge d’opérations élément par élément via protocoles | **Expérimental** | unifiée entre backends CPU / GPU |
| Indexation raffinée par forme (`t[i]` avec `i < shape[0]`) | **Expérimental** | intégration partielle des raffinements |
| Dimensions dépendantes (évaluées à l’exécution) | **Expérimental** | schéma établi dans la stdlib |
| Typage de la différenciation automatique (`@grad`) | **Non implémenté** | — |

## FAQ {#faq}

**Les formes sont-elles effacées à l’exécution ?** Oui. La représentation à
l’exécution n’est qu’un tampon accompagné d’un tuple de foulées entières, calculées à
la compilation pour les formes statiques.

**Quelle est la différence entre `Float32` et `Float64` — le type d’élément est-il aussi effacé ?**
Les types d’éléments ne sont *pas* effacés — ils déterminent la disposition mémoire. Seuls
les indices de forme sont effacés.

**Puis-je avoir `Tensor<T, S>` générique sur `T` ?** Oui, et vous devriez souvent
le faire. Les protocoles numériques (`Num`, `Float`, `Int`) contraignent `T`
de manière appropriée.

**D’où vient le nom `tensor` dans la grammaire ?** Le mot en minuscules
`tensor<...>` est un en-tête de littéral qui reflète l’en-tête de type. Le
`Tensor<T, S>` avec majuscule est la forme générique utilisée dans les types.
Les deux aboutissent à la même représentation interne.

**Existe-t-il une prise en charge de première classe pour les tenseurs creux ?** Pas au niveau
des types — les dispositions creuses reposent sur des abstractions fondées sur des
protocoles (`SparseTensor<T, S>` avec ses propres méthodes).

**Qu’en est-il des tenseurs irréguliers (ragged, de longueur variable) ?** Utilisez une rangée de
tenseurs à typage dépendant (`List<Tensor<T, [n_i]>>`) avec les longueurs
dans un tenseur de formes compagnon.

## Voir aussi {#see-also}

- [Types](./types.md) — les formes de types de base.
- [Types de raffinement](./refinement-types.md) — les prédicats au niveau
  des éléments.
- [Types dépendants](./dependent-types.md) — les dimensions dynamiques.
- [Tutoriel : petit réseau de neurones](../tutorials/small-nn.md) — un modèle réel
  construit sur les types tenseurs.
- [Référence de grammaire — Types](../reference/grammar-ebnf.md#2-7-types) —
  la production formelle `Tensor<E, [Shape]>`.
