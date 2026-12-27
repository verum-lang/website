---
title: Tableaux à types dépendants sûrs vis-à-vis des dimensions
description: "Vecteurs et matrices de dimensions fixes avec vérification à la compilation, aux côtés de DynTensor<T> à forme dynamique."
locale: "fr"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/fr/docs/cookbook/shape-safe"
---

# Tableaux sûrs vis-à-vis des dimensions {#shape-safe-arrays}

Les types dépendants et les paramètres de dimension à la compilation encodent
les formes des tableaux et des matrices dans le type lui-même. Les dimensions
incompatibles — par exemple multiplier une matrice `2 × 3` par une autre
matrice `2 × 3` — sont rejetées à la compilation au lieu d’échouer à
l’exécution.

Dans la bibliothèque standard, les dimensions à la compilation résident sur
les tableaux de taille fixe (`[T; N]`) ainsi que sur `StaticVector<T, N>` et
`StaticMatrix<T, M, N>` dans `core.math.linalg`. Les tenseurs N-dimensionnels
de `core.math.tensor` (`DynTensor<T>`, aliasés par `Tensor<T>` et
`RuntimeShapedTensor<T>`) portent leur forme à l’exécution.

## Démarrage rapide {#quick-start}

Construisez des valeurs `StaticVector<Float, 2>` et `StaticMatrix<Float, M, N>`
dimensionnées à la compilation via `from_array` et `from_rows`, empruntez
leurs tampons sous-jacents avec `as_array()` et `as_rows()`, et multipliez
`2 × 3` par `3 × 2` pour obtenir une matrice `2 × 2` :

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

fn matmul_2x3_3x2(
    a: &StaticMatrix<Float, 2, 3>,
    b: &StaticMatrix<Float, 3, 2>,
) -> StaticMatrix<Float, 2, 2> {
    let ar = a.as_rows();
    let br = b.as_rows();
    let mut out = [[0.0; 2]; 2];
    for i in 0..2 {
        for j in 0..2 {
            let mut sum = 0.0;
            for k in 0..3 {
                sum += ar[i][k] * br[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

fn main() {
    let bias: StaticVector<Float, 2> = StaticVector.from_array([1.0, 2.0]);
    assert_eq(bias.as_array()[0] + bias.as_array()[1], 3.0);

    let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
        [1.0, 2.0, 3.0],
        [4.0, 5.0, 6.0],
    ]);
    let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
        [7.0, 8.0],
        [9.0, 10.0],
        [11.0, 12.0],
    ]);
    let c = matmul_2x3_3x2(&a, &b);
    let rows = c.as_rows();
    assert_eq(rows[0][0], 58.0);
    assert_eq(rows[1][1], 154.0);
    print(f"shape-safe v2 ok: c00={rows[0][0]}, c11={rows[1][1]}");
}
```

### Type de matrice statique {#static-matrix-type}

`core.math.linalg` définit des vecteurs et des matrices de taille connue à la
compilation, adossés à des tableaux de taille fixe avec des bornes raffinées
`meta USize` :

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Définitions cœur dans core.math.linalg :
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Vous pouvez aussi définir un alias méta-paramétré personnalisé lorsque
vous souhaitez un type métier plus compact :

```verum
/// Matrice M x N de T, dimensions connues à la compilation.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Construction {#construction}

```verum
mount core.math.linalg.{StaticMatrix};

let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
    [1.0, 2.0, 3.0],
    [4.0, 5.0, 6.0],
]);

let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
    [7.0,  8.0],
    [9.0, 10.0],
    [11.0, 12.0],
]);
```

`StaticMatrix.from_rows` accepte directement `[[T; N]; M]`, de sorte qu’un
nombre incorrect de lignes ou de colonnes produit une erreur de type avant
toute exécution.

### Multiplication avec inférence de dimensions {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Multiplication matricielle : (M x K) x (K x N) -> (M x N)
fn matmul_static<
    M: meta USize{M > 0},
    K: meta USize{K > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M, K>,
    b: &StaticMatrix<Float, K, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            let mut sum = 0.0;
            for k in 0..K {
                sum += a.as_rows()[i][k] * b.as_rows()[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

let c = matmul_static(&a, &b);   // c: StaticMatrix<Float, 2, 2>
```

Appeler `matmul_static(&a, &a)` échoue à la vérification de types parce que
la dimension interne `K` ne peut pas unifier `3` et `2` — aucun garde
d’exécution ni test unitaire n’est nécessaire pour écarter des dimensions
internes incompatibles.

### Raffinement sur les dimensions {#refinement-on-shape-dimensions}

Ajoutez un prédicat de raffinement au paramètre de dimension `meta USize`
lorsqu’une opération n’a de sens que pour des formes non vides ou carrées :

```verum
mount core.math.linalg.{StaticMatrix};

/// Matrice carrée de taille strictement positive N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Diffusion avec contraintes de dimensions {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Ajouter un vecteur ligne de longueur N à chaque ligne d'une matrice M x N.
fn add_row_bias<M: meta USize{M > 0}, N: meta USize{N > 0}>(
    a: &StaticMatrix<Float, M, N>,
    bias: &StaticVector<Float, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            out[i][j] = a.as_rows()[i][j] + bias.as_array()[j];
        }
    }
    StaticMatrix.from_rows(out)
}
```

Puisque les deux paramètres partagent `N: meta USize{N > 0}`, un vecteur de
biais dont la longueur ne correspond pas au nombre de colonnes de la matrice est
rejeté à la compilation.

### Concaténation avec arithmétique au niveau des types {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Empiler deux matrices par lignes : (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
fn vstack<
    M1: meta USize{M1 > 0},
    M2: meta USize{M2 > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M1, N>,
    b: &StaticMatrix<Float, M2, N>,
) -> StaticMatrix<Float, M1 + M2, N> {
    let mut out = [[0.0; N]; M1 + M2];
    for i in 0..M1 {
        out[i] = a.as_rows()[i];
    }
    for i in 0..M2 {
        out[M1 + i] = b.as_rows()[i];
    }
    StaticMatrix.from_rows(out)
}
```

`M1 + M2` est de l’arithmétique au niveau des types — le compilateur résout
le nombre de lignes combiné lors de la monomorphisation.

### Taille dépendante dans la signature d’une fonction {#dependent-size-in-a-function-signature}

```verum
/// Retourne un vecteur de zéros de longueur N connue à la compilation.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tenseurs à forme dynamique avec `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Lorsque les dimensions proviennent de fichiers, d’entrées utilisateur ou de
graphes tensoriels de rang N arbitraire, utilisez `DynTensor<T>` (aliasé par
`Tensor<T>`) depuis `core.math.tensor`. Des opérations telles que `matmul`,
`add` (avec diffusion de style NumPy), `expand`, `cat` et `det` sont des
fonctions libres sur `&DynTensor<T>`, et les vérifications de forme ont lieu
à l’exécution :

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Produit matriciel vérifié sur des tenseurs 2D à forme dynamique.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Addition par diffusion et concaténation selon l'axe 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Construisez un `DynTensor<Float>` à partir de données à plat avec
`DynTensor.from_slice(data, shape)` ou allouez un tenseur rempli de zéros
avec `DynTensor.zeros(shape)` — les deux constructeurs exigent
`using [ComputeDevice]`.

### Motifs courants {#common-patterns}

| Besoin | Forme |
|---|---|
| Tableau de taille fixe | `[T; N]` |
| Vecteur statique (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Matrice statique (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Matrice à forme dynamique | `Matrix<T>` (`core.math.linalg`) |
| Tenseur N-D à forme dynamique | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Voir aussi {#see-also}

- **[math → tensor](/fr/docs/stdlib/math#layer-4-tensor-system)** —
  opérations, diffusion et décompositions sur `DynTensor<T>` / `Tensor<T>`.
- **[Types dépendants](/fr/docs/language/dependent-types)** — la
  fonctionnalité sous-jacente du système de types.
- **[Tutoriel petit réseau de neurones](/fr/docs/tutorials/small-nn)** —
  utilisation des tenseurs dans une boucle d’entraînement.
