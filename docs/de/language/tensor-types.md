---
sidebar_position: 11
title: Tensortypen
description: "Formtypisierte mehrdimensionale Arrays mit Formprüfung zur Kompilierzeit und null Laufzeitkosten für Formfehler."
locale: "de"
canonicalId: "language/tensor-types"
canonicalSha256: "b117c5ed8919bec9"
slug: "/de/docs/language/tensor-types"
---

# Tensortypen {#tensor-types}

> **TL;DR.** Ein Tensortyp `Tensor<Float32, [3, 224, 224]>` beschreibt
> ein dreidimensionales Array aus 32-Bit-Gleitkommazahlen mit der angegebenen Form.
> Formabweichungen — fehlerhafte Matrixmultiplikation, falsche Achse bei Reduktionen,
> defektes Broadcasting — werden vom Typprüfer abgefangen, bevor das
> Programm läuft. Zur Laufzeit ist ein Tensor einfach ein zusammenhängender Puffer
> samt zur Kompilierzeit bekannten Strides.

```verum
// Statische Form — das Typsystem erzwingt sie.
fn image_channels(img: Tensor<Float32, [3, H, W]>) -> Int { 3 }

// Formpolymorph — H und W können variieren, der Compiler behält sie im Blick.
fn resize<H, W>(img: Tensor<Float32, [3, H, W]>);
             -> Tensor<Float32, [3, 224, 224]> { ... }

// Matmul: Die inneren Dimensionen müssen übereinstimmen, sonst lehnt der Typprüfer ab.
fn matmul<M, K, N>(a: Tensor<Float32, [M, K]>,
                   b: Tensor<Float32, [K, N]>)
               -> Tensor<Float32, [M, N]> { ... }
```

:::info{title="Status"}
Durchgängig im Typsystem verdrahtet: `Tensor<Element, [Shape]>`
wird geparst, typgeprüft und validiert Formarithmetik zur Kompilierzeit
über mehr als 40 VBC-End-to-End-Tests hinweg. Formarithmetik zur Kompilierzeit ist
**stabil**; Broadcasting-Inferenz befindet sich im **Reifestadium**; formverfeinerte
Indizierung (`t[i]` mit `i < shape[0]`) ist **experimentell**.
:::

## Warum formtypisierte Tensoren? {#why-shape-typed-tensors}

Die überwiegende Mehrheit der Fehler im maschinellen Lernen sind Formfehler:
Batch vs. kein Batch, transponierte Matrixmultiplikation, falsche Achse für `sum` oder
`mean`, inkompatibles Broadcasting. NumPy und PyTorch machen daraus
Laufzeit-`ValueError`s, oft mitten in einer Trainingsschleife nach einer
Stunde Rechenzeit.

| Fehlerklasse | NumPy/PyTorch | Verum |
|---|---|---|
| `a @ b` mit nicht übereinstimmenden inneren Dimensionen | Laufzeit-`ValueError` | Kompilierfehler, Form sichtbar |
| `sum(x, axis=5)` auf Rang-3-`x` | Laufzeitfehler | Kompilierfehler |
| Broadcast zwischen `[4, 3, 1]` und `[4, 5]` | Laufzeitfehler | Kompilierfehler |
| Off-by-one beim Batch-Slicing | Still falsche Ausgabe | Kompilierfehler oder Fehler bei verfeinertem Index |
| Vergessenes `.unsqueeze` | Formversatz bei der nächsten Operation | Kompilierfehler |

Formtypisierung verlagert all dies in die Kompilierzeit. Die Laufzeitkosten sind
**null** — Formen existieren ausschließlich im Typsystem.

## Der Typ {#the-type}

```ebnf
tensor_type_expr    = 'tensor' , '<' , shape_params , '>' , type_expr ;
shape_params    = expression_list ;
dimension           = integer_lit | identifier | meta_arith_expr ;
```

Zwei äquivalente Oberflächenformen:

```verum
// generische Form — verwendet eine Liste auf Typebene
Tensor<Float32, [3, 224, 224]>

// explizite Form — spiegelt die Tensor-Literalsyntax wider
tensor<3, 224, 224> Float32
```

Beide werden zu demselben `Type.Tensor`-Knoten elaboriert. Verwenden Sie die generische
Form in allgemeinem Code; verwenden Sie die explizite Form in numerischen Kontexten,
wo die Ähnlichkeit zum Literal das Lesen erleichtert.

## Erstes Beispiel: formgeprüftes Skalarprodukt {#first-example-shape-checked-dot-product}

```verum
fn dot<N>(a: Tensor<Float32, [N]>, b: Tensor<Float32, [N]>) -> Float32 {
    let mut acc = 0.0;
    for i in 0..N { acc += a[i] * b[i]; }
    acc
}

let x: Tensor<Float32, [3]> = tensor<3> Float32 { 1.0, 2.0, 3.0 };
let y: Tensor<Float32, [3]> = tensor<3> Float32 { 4.0, 5.0, 6.0 };
let z = dot(x, y);  // ok, N = 3 inferiert

let w: Tensor<Float32, [4]> = tensor<4> Float32 { 1, 2, 3, 4 };
// dot(x, w);  // FEHLER: erwartet Tensor<_, [3]>, gefunden Tensor<_, [4]>
```

## Formarithmetik {#shape-arithmetic}

Formen sind Ausdrücke zur Kompilierzeit über natürlichen Zahlen und
gebundenen Bezeichnern. Verum unterstützt die üblichen Operatoren innerhalb von Formpositionen:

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

Die in Formpositionen verfügbaren Operatoren sind dieselben wie in der
Meta-Arithmetik: `+`, `-`, `*`, `/` (Ganzzahldivision) sowie
Klammerung. Gleichheit zwischen Formausdrücken nutzt SMT,
sodass `[A + B]` und `[B + A]` unifizieren.

## Broadcasting {#broadcasting}

Broadcasting wird von `tensor_shape_checker` geprüft. Zwei Regeln:

1. Formen werden rechtsbündig ausgerichtet. Fehlende führende Dimensionen sind implizit
   `1`.
2. Dimensionen passen zusammen, wenn sie gleich sind oder eine von beiden `1` ist.

Der Prüfer berechnet die Broadcast-Form symbolisch:

```verum
// Eingabetypen
let x: Tensor<Float32, [4, 3, 1]>;
let y: Tensor<Float32, [   3, 5]>;

// Ausgabeform zur Kompilierzeit berechnet
let z: Tensor<Float32, [4, 3, 5]> = x + y;
```

Ein fehlschlagendes Broadcasting ist *vorgesehen* als Kompilierfehler, der die
betroffene Achse benennt.

:::danger{title="das ist er nicht, und das Programm lässt den"}
Compiler zur Laufzeit abstürzen
Der frühere Text an dieser Stelle bezeichnete die Meldung unten als „illustrativ statt
als aufgezeichnetes Transkript“, weil zwei Versuche, eine Abweichung zu konstruieren,
auf unzusammenhängende Syntaxprobleme stießen. Mit der eigenen Tensor-Literalform der
Grammatik konstruiert, entsteht Folgendes:

```verum
let a = tensor<2, 3> Float32 { };
let b = tensor<5, 4> Float32 { };
let c = a + b;                      // Achsen 2vs5 und 3vs4, kein Broadcast
```

    verum check   sauber, null Diagnosen

sodass die versprochene Diagnose nicht erscheint.

**Das Laufzeitverhalten ist schlimmer, und es hat gar nichts mit Formen zu tun.**
Mit Kontrollen eingegrenzt, nachdem die erste Deutung dieser Messung
falsch war:

| Programm | `verum run` |
|---|---|
| überhaupt kein Tensor | läuft |
| `let a = tensor<2, 3> Float32 { };` und sonst nichts | **ICE** |
| dasselbe mit gefülltem Rumpf `{ [[1.0, …], …] }` | **ICE** |
| zwei gleich geformte Tensoren addiert | **ICE** |
| zwei unterschiedlich geformte Tensoren addiert | **ICE** |

    internal compiler error (worker thread panicked): Expected int, got Some(0)

Ein Tensor-Literal überlebt die Ausführung nicht — weder mit noch ohne Daten, weder
mit noch ohne Arithmetik. Die Formfrage lässt sich daher zur Laufzeit heute
gar nicht erst erreichen — dass `verum check` eine Abweichung akzeptiert, ist das gesamte
beobachtbare Formverhalten.

**Die hier durchgängig verwendete Annotationsform `Tensor<T, [dims]>`
trägt überhaupt keine Formen.** `Tensor<Float32, [4, 3, 1]>` wird aufgelöst zu
`DynTensor<Float32, [Int; 3]>` — der Rang bleibt erhalten, die Größen nicht.
Nur das Literal `tensor<2, 3> Float32 { }` erzeugt einen formtragenden
Typ (`Tensor<Float32, Const<Int>, Const<Int>>`), und selbst dort sind die
Größen `Const<Int>` statt der Konstanten selbst.

Bis dies behoben ist, betrachten Sie die Formen in einer Tensor-Annotation als
Dokumentation für den Leser, nicht als Einschränkung, die der Compiler
durchsetzt — und rechnen Sie bei Abweichungen mit einem Absturz statt mit einer Diagnose.
:::

Die Meldung, die der Prüfer eigentlich erzeugen soll:

```
error<E1311>: cannot broadcast shapes [4, 3, 1] and [4, 5]
  --> src/net.vr:18:13
   |
18 |     let z = x + y;
   |             ^^^^^ dimension 1: 3 vs 5 (neither is 1)
   = note: broadcasting requires each axis to be equal or one of
           the operands to be 1 at that axis.
```

## Matrixmultiplikation {#matrix-multiplication}

```verum
fn matmul<M, K, N>(
    a: Tensor<Float32, [M, K]>,
    b: Tensor<Float32, [K, N]>,
) -> Tensor<Float32, [M, N]> { ... }

let a: Tensor<Float32, [3, 4]> = ...;
let b: Tensor<Float32, [4, 5]> = ...;
let c = matmul(a, b);  // Tensor<Float32, [3, 5]>, inferiert

let d: Tensor<Float32, [6, 5]> = ...;
// matmul(a, d); // FEHLER: innere Dimensionen stimmen nicht überein: 4 vs 6
```

Gebatchte Matrixmultiplikation folgt demselben Muster mit führenden
Broadcast-Dimensionen:

```verum
fn bmm<B, M, K, N>(
    a: Tensor<Float32, [B, M, K]>,
    b: Tensor<Float32, [B, K, N]>,
) -> Tensor<Float32, [B, M, N]> { ... }
```

## Reduktionen {#reductions}

Reduktionen schrumpfen eine gewählte Achse. Die Achse ist eine Kompilierzeit-Ganzzahl;
der Prüfer verifiziert, dass sie im gültigen Bereich liegt:

```verum
fn sum_axis<Rank, Axis, S: Shape<Rank>>(
    t: Tensor<Float32, S>,
) -> Tensor<Float32, S.without(Axis)>
    where Axis < Rank;
```

`S.without(Axis)` ist eine Funktion auf Typebene über Formen: Entferne das
Element an `Axis`. Zur Kompilierzeit angegeben, vom Prüfer verifiziert.

## Reshape {#reshape}

```verum
fn reshape<OldShape, NewShape>(
    t: Tensor<Float32, OldShape>,
) -> Tensor<Float32, NewShape>
    where product(OldShape) == product(NewShape);
```

Das Prädikat `product(...)` stellt die Erhaltung der Elementanzahl sicher —
geprüft durch SMT zur Kompilierzeit.

## Tensor-Literale {#tensor-literals}

Tensor-Literale kombinieren eine explizite Form mit verschachtelten Elementen:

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

Die Anzahl der Elemente muss gleich `∏ shape_i` sein, was zur Parse-Zeit
verifiziert wird. Literale können verschachtelte Arrays (PyTorch-Stil) oder flach
(BLAS-Stil) sein; beides wird akzeptiert.

## Zusammenspiel mit abhängigen Typen {#interaction-with-dependent-types}

Formdimensionen liegen (üblicherweise) auf Typebene; wenn Sie eine
**Dimension mit Laufzeitwert** benötigen, verwenden Sie abhängige Typen:

```verum
fn concat_dyn(a: Tensor<Float32, [n]>, b: Tensor<Float32, [m]>)
            -> Tensor<Float32, [n + m]>
    where n: Nat, m: Nat;
```

`n` und `m` sind abhängig typisierte Indizes; die Rückgabeform wird
aus ihnen berechnet. Zur Laufzeit werden die Dimensionen zu gewöhnlichen
Ganzzahlen, die neben dem Puffer mitgeführt werden.

## Zusammenspiel mit Autodiff {#interaction-with-autodiff}

Tensortypen interagieren mit `@grad` und `@jit`:

```verum
@grad
fn loss(x: Tensor<Float32, [Batch, 10]>, w: Tensor<Float32, [10, 1]>)
       -> Tensor<Float32, [Batch, 1]>
{
    matmul(x, w)
}
```

Gradientenformen werden aus den Vorwärtsformen berechnet und liefern Ihnen
statisch typisierte Rückwärtsdurchläufe.

## Kochbuch {#cookbook}

### Eine vollständig verbundene Schicht {#a-fully-connected-layer}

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

Jede Form in `forward` *soll* gegen die Deklaration der Schicht geprüft werden,
sodass eine Formabweichung in der Trainingsschleife als
Kompilierfehler in der Schichtdefinition sichtbar wird. Siehe die Messung im
Abschnitt zum Broadcasting oben: Formen, die in einer `Tensor<T, [dims]>`-Annotation
stehen, werden heute noch nicht in den Typ übernommen, sodass diese Prüfung derzeit
noch nicht stattfindet.

### Ein Multi-Head-Attention-Kopf {#a-multi-head-attention-head}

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

Alle Kopfdimensionen sind polymorph — eine Implementierung, unendlich viele
Größen.

### Faltung (vereinfacht) {#convolution-simplified}

```verum
fn conv2d<B, C_in, C_out, Kh, Kw, H, W>(
    input:  Tensor<Float32, [B, C_in, H, W]>,
    weight: Tensor<Float32, [C_out, C_in, Kh, Kw]>,
) -> Tensor<Float32, [B, C_out, H - Kh + 1, W - Kw + 1]>
    where Kh <= H, Kw <= W;
```

Die räumliche Ausgabeform wird aus der Eingabe *berechnet*, und die
Klausel `where Kh <= H, Kw <= W` soll einen 3×3-Kernel auf einer
2×2-Eingabe ablehnen. Gleiche Einschränkung wie oben: Die Bedingung lässt sich ausdrücken, doch die
Formen, die sie einschränkt, werden vom Typ noch nicht mitgeführt, sodass sie heute
noch nicht greift.

## Zusammenspiel mit anderen Features {#interaction-with-other-features}

| Mit... | Verhalten |
|---|---|
| **Verfeinerungstypen** | Tensorelementtypen können verfeinert werden: `Tensor<Float32 { self >= 0 }, [N]>` — erzwingt Nichtnegativität elementweise. |
| **Linearität** | GPU-residente Tensoren können als `linear` deklariert werden, sodass `.unmap()` verpflichtend ist. |
| **Protokolle** | `Add`, `Mul`, `Matmul` usw. sind über Formrelationen parametrisierte Protokolle. |
| **Meta-Staging** | Formarithmetik erfolgt zur Kompilierzeit; `@stage` kann Formen über eine Pipeline hinweg vorberechnen. |
| **Verifikation** | Reduktionen und Reshape emittieren automatisch SMT-Verifikationsverpflichtungen. |

## Häufige Stolpersteine {#common-pitfalls}

### „Der Compiler sagt, `[3, 4]` und `[A, B]` unifizieren nicht“ {#the-compiler-says-3-4-and-a-b-don-t-unify}

Sie rufen eine formpolymorphe Funktion mit konkreten Tensoren auf,
aber der Compiler kann `A = 3, B = 4` nicht ableiten. Fügen Sie Typargumente hinzu:
`f<3, 4>(t)` — oder warten Sie, bis die Inferenz sowohl die Argumente als auch
den Rückgabetyp sieht.

### „Mein `reshape` schlägt fehl, obwohl die Produkte übereinstimmen“ {#my-reshape-fails-even-though-the-products-match}

Die SMT-Bedingung lautet `product(OldShape) == product(NewShape)`,
und nichtlineare Arithmetik ist im Allgemeinen unentscheidbar. Geben Sie einen
Hinweis: `reshape<[A*B, C]>(t)` oder zerlegen Sie das Reshape in Schritte
mit bekannten Zwischenformen.

### „Broadcasting meldet ‚dimension 2: 7 vs 7‘ und schlägt trotzdem fehl“ {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Prüfen Sie die führenden Dimensionen; Broadcasting ist rechtsbündig, sodass
`[7, 3, 1]` vs. `[3, 1]` gleiche *hintere* Dimensionen hat, dem zweiten
Operanden jedoch eine führende `7` fehlt. Verwenden Sie `unsqueeze` oder lassen Sie
Broadcasting explizit `1`en einfügen.

### „`shape[0]` kompiliert, aber `shape[i]` beschwert sich“ {#shape-0-compiled-but-shape-i-complains}

Formindizes mit *symbolischen* Indizes sind verfeinerungstypisiert
(`i < Rank`). Binden Sie `i` entweder mit einem verfeinerten Typ oder verwenden Sie eine
Kompilierzeitkonstante.

## Konfiguration des Formverifizierers {#shape-verifier-configuration}

Werkzeuge, die den Formverifizierer direkt ansteuern (benutzerdefinierte statische
Analysen, IDE-Integrationen, erweiterte Lint-Durchläufe), steuern sein
Verhalten über `verum_verification::tensor_shapes::VerificationConfig`,
die Struktur, die `ShapeVerifier` hält. Jedes dokumentierte Feld wird
vom Verifizierer berücksichtigt (keine wirkungslosen Schutzschalter):

| Feld | Standard | Was es steuert |
|-------|---------|------------------|
| `allow_broadcast` | `true` | Erlaubt Broadcasting bei elementweisen Operationen. Wenn `false`, lehnt `verify_broadcast` jedes nicht-identische Formpaar ab. Beschränkt den Verifizierer auf strikte Gleichheitssemantik für Werkzeuge, die implizite Broadcasts kennzeichnen wollen. |
| `require_resolved` | `false` | Wenn `true`, muss jeder Meta-Parameter aufgelöst sein — nur vollständig aufgelöste statische Formen werden akzeptiert, und polymorphe Formvariablen (z. B. `Tensor<T, [N, M]>`) werden abgelehnt. Beachten Sie die Polarität: Die permissive Einstellung ist `false`, was dem Standard entspricht. |
| `max_rank` | `8` | Obergrenze für den Rang pro Tensor, durchgesetzt am Eingang jeder `verify_*`-Operation: Matmul (beide Operanden), elementweise (beide), Broadcast (beide + Ergebnisrangprüfung), Reduktion, Transposition, Reshape (Eingabe + neue Form) und Concat (jede Eingabe). Eine Form, deren `rank()` größer als `max_rank` ist, liefert `ShapeError::InvalidOperation { operation, requirement: "rank ≤ max_rank (N)", actual: "rank K" }` und nennt die betroffene Operation. Senken Sie diesen Wert auf speicherbeschränkten Zielen, um Modellarchitekturen frühzeitig aufzudecken, die das Budget der statischen Analyse sprengen würden; erhöhen Sie ihn für Forschungs-Workloads mit Tensoren sehr hohen Rangs. |

Eine typische Überschreibung behält alle Standardwerte außer der
Rangobergrenze bei — um etwa `max_rank` für ein speicherbeschränktes Ziel auf `4` zu begrenzen,
konstruieren Sie eine `VerificationConfig` mit
`max_rank = 4` und übergeben sie an `ShapeVerifier`.

Die Prüfung läuft in `O(1)` pro Aufruf (der Rangvergleich ist ein einzelner
Feldzugriff), sodass eine Senkung der Obergrenze zur Verifikationszeit nichts kostet,
aber eine frühe Fehlerdiagnose für Formpathologien liefert,
die sonst erst viel später in der Codegenerierung auffallen würden.

## Implementierungsstatus {#implementation-status}

| Feature | Status | Hinweise |
|---|---|---|
| Typ `Tensor<E, [Shape]>` | **Stabil** | erstklassig im Typsystem |
| Tensor-Literal-Parser / -Prüfer | **Stabil** | Form aus Literalstruktur inferiert |
| Formarithmetik in Typen | **Stabil** | Kompilierzeit-`*`, `+`, `Min`, `Max` über Dimensionen |
| Broadcasting-Inferenz | **Reifend** | NumPy-artige Ausrichtungsregeln |
| Matmul / gebatchte Matmul | **Stabil** | Formprüfer erzwingt Gleichheit innerer Dimensionen |
| Elementweise Operatorüberladung über Protokolle | **Experimentell** | vereinheitlicht über CPU- / GPU-Backends |
| Formverfeinerte Indizierung (`t[i]` mit `i < shape[0]`) | **Experimentell** | teilweise Verfeinerungsintegration |
| Abhängige (laufzeitwertige) Dimensionen | **Experimentell** | Muster in der Standardbibliothek etabliert |
| Autodiff-Typisierung (`@grad`) | **Nicht implementiert** | — |

## FAQ {#faq}

**Werden Formen zur Laufzeit gelöscht?** Ja. Die Laufzeitrepräsentation
ist lediglich ein Puffer plus ein Tupel aus Ganzzahl-Strides, die bei statischen Formen
zur Kompilierzeit berechnet werden.

**Was ist `Float32` vs. `Float64` — wird der Elementtyp auch gelöscht?**
Elementtypen werden *nicht* gelöscht — sie bestimmen das Speicherlayout. Nur die
Formindizes werden gelöscht.

**Kann ich `Tensor<T, S>` generisch über `T` definieren?** Ja, und das sollten Sie
oft tun. Numerische Protokolle (`Num`, `Float`, `Int`) schränken `T`
passend ein.

**Woher stammt der Name `tensor` in der Grammatik?** Das
kleingeschriebene `tensor<...>` ist ein Literalkopf, der zum Typkopf
passt. Das großgeschriebene `Tensor<T, S>` ist die generische Form in Typen.
Beide führen zur selben internen Repräsentation.

**Gibt es erstklassige Unterstützung für dünnbesetzte Tensoren (Sparse Tensors)?** Nicht auf
Typebene — dünnbesetzte Layouts leben hinter protokollbasierten
Abstraktionen (`SparseTensor<T, S>` mit eigenen Methoden).

**Was ist mit unregelmäßigen (variabel langen) Tensoren (Ragged Tensors)?** Verwenden Sie eine Zeile aus
abhängig typisierten Tensoren (`List<Tensor<T, [n_i]>>`) mit den Längen
in einem begleitenden Formtensor.

## Siehe auch {#see-also}

- [Typen](./types.md) — Basistypformen.
- [Verfeinerungstypen](./refinement-types.md) — Prädikate auf Elementebene.
- [Abhängige Typen](./dependent-types.md) — dynamische Dimensionen.
- [Tutorial: Kleines neuronales Netz](../tutorials/small-nn.md) — ein reales
  Modell auf Basis von Tensortypen.
- [Grammatikreferenz — Typen](../reference/grammar-ebnf.md#2-7-types) —
  die formale Produktion `Tensor<E, [Shape]>`.
