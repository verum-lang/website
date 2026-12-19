---
title: Tableaux à types dépendants sûrs vis-à-vis des dimensions
description: "Dimensions de matrices et tenseurs comme types — une multiplication incompatible provoque une erreur de compilation."
locale: "fr"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/fr/docs/cookbook/shape-safe"
---

# Tableaux sûrs vis-à-vis des dimensions {#shape-safe-arrays}

Les types dépendants encodent les dimensions des tableaux à la compilation. L'exemple
classique : une multiplication matricielle qui rejette les dimensions incompatibles
sans vérification à l'exécution.

### Type de matrice statique {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// Matrice M x N de T, dimensions connues à la compilation.
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

`Tensor<T, Shape>` de Verum porte déjà les dimensions dans le type. `Matrix`
est simplement un alias plus commode.

### Construction {#construction}

```verum
let a: Matrix<2, 3, Float> = Tensor.from_slice<Float, [2, 3]>(&[
    1.0, 2.0, 3.0,
    4.0, 5.0, 6.0,
]);

let b: Matrix<3, 2, Float> = Tensor.from_slice<Float, [3, 2]>(&[
    7.0,  8.0,
    9.0, 10.0,
    11.0, 12.0,
]);
```

### Multiplication avec inférence de dimensions {#multiplication-with-shape-inference}

```verum
/// Multiplication matricielle : (M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // opération tenseur de la stdlib ; dimensions prouvées à la compilation
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

Essayez d'appeler `matmul(&a, &a)` — cela doit provoquer un rejet pour incompatibilité
de dimensions à la compilation. La transcription sur cette page a été
retirée plutôt que corrigée : chaque transcription `error[V####]: ...
--> file:line:col` vérifiée ailleurs sur ce site s'est révélée
fabriquée dans sa forme (la sortie réelle de `verum verify` est un
rapport par fonction avec un contre-exemple brut, et non un diagnostic ancré
sur les sources — voir [outillage → LSP](/fr/docs/tooling/lsp#diagnostics) pour un
exemple capturé), et ce cas précis n'a pas été reproduit
indépendamment avant que ce schéma ne soit détecté.

L'erreur survient à la **compilation**. Aucun test requis.

### Raffinement sur les dimensions {#refinement-on-shape-dimensions}

```verum
/// Matrice carrée de taille N.
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // Les dimensions sont [N, N] ; peut être traité en toute sûreté par décomposition LU.
    m.det()
}
```

### Diffusion avec contraintes de dimensions {#broadcasting-with-shape-constraints}

```verum
/// Addition élément par élément avec diffusion.
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // vecteur ligne
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

L'appel `broadcast<shape![M, N]>()` indique au compilateur les dimensions
cibles ; si les dimensions sources ne peuvent pas s'y diffuser, une erreur de compilation survient.

### Concaténation {#concatenation}

```verum
/// Empiler deux matrices par lignes.
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` est de l'arithmétique au niveau des types — le compilateur la résout lors de
la monomorphisation.

### Dimensions dynamiques au besoin {#dynamic-shapes-when-you-need-them}

```verum
/// Même fonction, dimensions dynamiques. Échoue à l'exécution si incompatibles.
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

Utilisez `DynTensor<T>` lorsque les dimensions ne sont connues qu'à l'exécution (par ex.,
des tenseurs chargés depuis un fichier). Mélangez-les librement avec des tenseurs statiques —
`tensor.to_dyn()` et `tensor.try_reshape_static<Shape>()` assurent la conversion.

### Type dépendant dans une signature de fonction {#dependent-type-in-function-signature}

```verum
/// Renvoie un vecteur nul de longueur n (n déterminé au site d'appel).
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### Modèles courants {#common-patterns}

| Quoi | Comment |
|---|---|
| Vecteur de taille fixe | `Tensor<T, shape![N]>` |
| Matrice de taille fixe | `Matrix<M, N, T>` (alias ci-dessus) |
| Matrice par lots | `Tensor<T, shape![B, M, N]>` |
| Dimensions à l'exécution | `DynTensor<T>` |
| Polymorphe sur les dimensions | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### Voir aussi {#see-also}

- **[math → tenseur](/fr/docs/stdlib/math#layer-4-tensor-system)**
- **[Types dépendants](/fr/docs/language/dependent-types)** — la fonctionnalité
  sous-jacente du système de types.
- **[Tutoriel petit réseau de neurones](/fr/docs/tutorials/small-nn)** — utilisation réelle de
  tenseurs typés par dimensions lors de l'entraînement.
