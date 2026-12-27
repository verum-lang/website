---
sidebar_position: 11
title: Tensortypen
description: Tensorliterale auf der CPU, Formerkennung und frühe Fehlerdiagnose für elementweise Operationen.
locale: "de"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/de/docs/language/tensor-types"
---

# Tensortypen {#tensor-types}

Für zwei Zeilen und drei Spalten auf der CPU steht `tensor<2,3> Float32` vor den Werten.

## Warum formtypisierte Tensoren? {#why-shape-typed-tensors}

Der Compiler verfolgt die Form über `let`-Bindungen und meldet unvereinbare Achsen direkt im Ausdruck.

## Der Typ {#the-type}

Die Form `[2,3]` hat Rang 2. Ein Literal erlaubt bis zu 8 Achsen. Verwenden Sie für beide Operanden denselben Elementtyp aus `Float32`, `Float64` und `Float`.

## Erstes Beispiel: formgeprüftes Skalarprodukt {#first-example-shape-checked-dot-product}

Jede Zeile wird mit den Gewichten multipliziert. Die zweite beginnt am linearen Index 3. Ihre Produkte ergeben `4 + 10 + 18 = 32`. Bei korrekter Summe gibt das Programm 0 zurück.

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

## Kurzreferenz der Tensoroperationen {#tensor-ops-reference}

| Operation | Formregel | Beispiel | Diagnose bei Nichtübereinstimmung |
|---|---|---|---|
| Elementweises `+`, `-`, `*`, `/` | Rechtsbündiges Broadcasting; Größe `1` erweitert sich | `[2,3] * [3] → [2,3]` | `E405` bei inkompatiblen Längen &gt; 1 |
| Matrixmultiplikation | Kontrahiert die innere Dimension | `[2,3] × [3,4] → [2,4]` | Formkonflikt vor der Ausführung |
| Achsenreduktion | Lässt die reduzierte Achse weg | `[2,3] → [2]` | Achse außerhalb der Ranggrenzen |
| Reshape | Erhält die Gesamtzahl der Elemente | `[2,3] → [6]` | Nichtübereinstimmung der Elementanzahl |
| Nullgefülltes Literal | Leeres `{}` initialisiert alle Elemente mit `0.0` | `tensor<2,3> Float32 {}` | Rang &gt; 8 abgewiesen |

## Formarithmetik {#shape-arithmetic}

Das Produkt der Achsenlängen ergibt die Elementzahl. `[2,3]` und `[3,2]` enthalten je sechs Werte, unterscheiden sich aber in den Achsen.

## Broadcasting {#broadcasting}

Bei `+`, `-`, `*` und `/` werden die Achsen rechtsbündig ausgerichtet. Fehlende linke Achsen haben Länge 1. Gleiche Längen passen zusammen und Länge 1 erweitert sich auf die andere Länge. Zwei verschiedene Längen über 1 führen vor der Ausführung zu `E405`.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Matrixmultiplikation {#matrix-multiplication}

Die Matrixmultiplikation kontrahiert eine Achse. Hier multipliziert `*` entsprechende Elemente und erhält beide Achsen.

```text
[2,3] × [3,4] → [2,4]
```

## Reduktionen {#reductions}

Zeilensummen ergeben zwei Werte. Das Beispiel liest nur die drei Produkte der zweiten Zeile.

```text
[2,3] → [2]
```

## Reshape {#reshape}

Eine Formänderung erhält die Elementzahl und transponiert die Matrix nicht.

```text
[2,3] → [6]
```

## Tensor-Literale {#tensor-literals}

Schreiben Sie Gleitkommawerte wie `1.0` ausdrücklich aus. Eine leere Initialisierung füllt den Tensor mit Nullen.

```text
tensor<2,3> Float32 {}
```

## Zusammenspiel mit abhängigen Typen {#interaction-with-dependent-types}

Die Inferenz geht von konkreten Längen aus. Symbolische Gleichheiten erfordern einen separaten Nachweis.

## Zusammenspiel mit Autodiff {#interaction-with-autodiff}

Prüfen Sie die Form des Gradienten gesondert. Eine Summe kann eine falsche Achsenwahl verdecken.

## Kochbuch {#cookbook}

Diese Formen zeigen die Verteilung von Bias oder Maske.

### Eine vollständig verbundene Schicht {#a-fully-connected-layer}

Ein Bias pro Ausgabespalte gilt für alle vier Beispiele.

```text
[4,3] + [3] → [4,3]
```

### Ein Multi-Head-Attention-Kopf {#a-multi-head-attention-head}

Eine quadratische Maske gilt für alle Batches und Köpfe.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Faltung (vereinfacht) {#convolution-simplified}

Bei vorangestellten Kanälen hat der Bias einen Wert pro Kanal und räumliche Achsen der Länge 1.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Zusammenspiel mit anderen Features {#interaction-with-other-features}

Benennen Sie Zwischenergebnisse mit `let`, um die fehlerhafte Operation einzugrenzen.

## Häufige Stolpersteine {#common-pitfalls}

### „Der Compiler sagt, `[3, 4]` und `[A, B]` unifizieren nicht“ {#the-compiler-says-3-4-and-a-b-don-t-unify}

Geben Sie konkrete Längen im Literal an und prüfen Sie beide Operanden einzeln.

### „Mein `reshape` schlägt fehl, obwohl die Produkte übereinstimmen“ {#my-reshape-fails-even-though-the-products-match}

Prüfen Sie auch die Speicheranordnung und die Achsenfolge.

### „Broadcasting meldet ‚dimension 2: 7 vs 7‘ und schlägt trotzdem fehl“ {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Vergleichen Sie alle Achsen. Die letzten Längen stimmen überein, die ersten unterscheiden sich.

```text
[2,7] + [3,7] → E405
```

### „`shape[0]` kompiliert, aber `shape[i]` beschwert sich“ {#shape-0-compiled-but-shape-i-complains}

Prüfen Sie, ob der berechnete Index mindestens null und kleiner als der Rang ist.

## Konfiguration des Formverifizierers {#shape-verifier-configuration}

Speichern Sie das Beispiel als `tensor_example.vr` und starten Sie `verum check tensor_example.vr`. Ersetzen Sie die Gewichte durch `tensor<2> Float32 { 1.0, 2.0 }`, um `E405` zu sehen.

## Implementierungsstatus {#implementation-status}

Die Prüfung umfasst CPU-Literale und elementweise Ausdrücke. Für Typannotationen und dynamische Tensoren gelten eigene Regeln.

## FAQ {#faq}

**Wie gewichte ich jede Zeile einzeln?** Verwenden Sie `[2,1]`. Ein Vektor `[2]` würde an den drei Spalten ausgerichtet.

## Siehe auch {#see-also}

- [Typen](./types.md)
- [Verfeinerungstypen](./refinement-types.md)
- [Abhängige Typen](./dependent-types.md)
- [Tutorial: Kleines neuronales Netz](../tutorials/small-nn.md)
- [Grammatikreferenz — Typen](../reference/grammar-ebnf.md#2-7-types)
