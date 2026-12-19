---
title: Formensichere Arrays mit abhängigen Typen
description: "Matrix-/Tensor-Formen als Typen — eine nicht passende Multiplikation ist ein Kompilierungsfehler."
locale: "de"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/de/docs/cookbook/shape-safe"
---

# Formensichere Arrays {#shape-safe-arrays}

Abhängige Typen kodieren Array-Formen zur Kompilierungszeit. Das klassische
Beispiel: eine Matrixmultiplikation, die inkompatible Formen ohne
Laufzeitprüfung zurückweist.

### Statischer Matrix-Typ {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// M x N Matrix aus T, Form zur Kompilierungszeit bekannt.
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

Verums `Tensor<T, Shape>` trägt die Form bereits im Typ. `Matrix` ist
lediglich ein handlicherer Alias.

### Konstruktion {#construction}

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

### Multiplikation mit Formen-Inferenz {#multiplication-with-shape-inference}

```verum
/// Matrixmultiplikation: (M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // stdlib-Tensor-Op; Form zur Kompilierungszeit bewiesen
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

Versuchen Sie, `matmul(&a, &a)` aufzurufen — das soll zur Kompilierungszeit
als Form-Konflikt abgewiesen werden. Das Transkript dieser Seite dafür wurde
entfernt statt korrigiert: Jedes heute anderswo auf dieser Website geprüfte
Transkript der Form `error[V####]: ... --> file:line:col` erwies sich als
in der Form erfunden (die tatsächliche Ausgabe von `verum verify` ist ein
Bericht pro Funktion mit einem rohen Gegenbeispiel, keine quellzeilenverankerte
Diagnose — siehe [Tooling → LSP](/de/docs/tooling/lsp#diagnostics) für ein
erfasstes Beispiel), und dieses konkrete Beispiel wurde nicht unabhängig
reproduziert, bevor dieses Muster entdeckt wurde.

Der Fehler tritt zur **Kompilierungszeit** auf. Keine Tests erforderlich.

### Verfeinerung auf Formdimensionen {#refinement-on-shape-dimensions}

```verum
/// Quadratische Matrix der Größe N.
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // Form ist [N, N]; lässt sich sicher per LU-Zerlegung behandeln.
    m.det()
}
```

### Broadcasting mit Formbedingungen {#broadcasting-with-shape-constraints}

```verum
/// Elementweise Addition mit Broadcasting.
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // Zeilenvektor
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

Der Aufruf `broadcast<shape![M, N]>()` teilt dem Compiler die Zielform mit;
lässt sich die Ausgangsform nicht darauf broadcasten, entsteht ein
Kompilierungsfehler.

### Konkatenation {#concatenation}

```verum
/// Zwei Matrizen zeilenweise stapeln.
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` ist Arithmetik auf Typebene — der Compiler löst sie bei der
Monomorphisierung auf.

### Dynamische Formen bei Bedarf {#dynamic-shapes-when-you-need-them}

```verum
/// Gleiche Funktion, dynamische Formen. Schlägt zur Laufzeit fehl, falls inkompatibel.
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

Verwenden Sie `DynTensor<T>`, wenn Formen erst zur Laufzeit bekannt sind
(z. B. aus einer Datei geladene Tensoren). Kombinieren Sie sie frei mit
statischen Tensoren — `tensor.to_dyn()` und `tensor.try_reshape_static<Shape>()`
konvertieren zwischen beiden.

### Abhängiger Typ in Funktionssignatur {#dependent-type-in-function-signature}

```verum
/// Nullvektor der Länge n zurückgeben (n am Aufrufort bestimmt).
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### Häufige Muster {#common-patterns}

| Was | Wie |
|---|---|
| Vektor fester Größe | `Tensor<T, shape![N]>` |
| Matrix fester Größe | `Matrix<M, N, T>` (Alias oben) |
| Gebatchte Matrix | `Tensor<T, shape![B, M, N]>` |
| Laufzeit-Form | `DynTensor<T>` |
| Form-polymorph | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### Siehe auch {#see-also}

- **[math → Tensor](/de/docs/stdlib/math#layer-4-tensor-system)**
- **[Abhängige Typen](/de/docs/language/dependent-types)** — die
  zugrundeliegende Typsystem-Funktion.
- **[Tutorial: Kleines neuronales Netz](/de/docs/tutorials/small-nn)** —
  realer Einsatz formtypisierter Tensoren beim Training.
