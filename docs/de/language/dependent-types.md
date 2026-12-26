---
sidebar_position: 5
title: Abhängige Typen
description: "Verum-Dokumentation: Abhängige Typen."
locale: "de"
canonicalId: "language/dependent-types"
canonicalSha256: "093fa3fb48e8283a"
slug: "/de/docs/language/dependent-types"
---

# Abhängige Typen {#dependent-types}

Verum unterstützt vollständige abhängige Typen — Typen, die von Werten abhängen. Praktische Anwendungen umfassen längenindizierte Arrays, beweistragende APIs und kubische höhere induktive Typen.

:::caution{title="Der Abschnitt zu Pfadtypen beschreibt die geplante Oberfläche, noch keine funktionierende"}

Σ-Typen, Π-Typen und die längenindizierten Beispiele auf dieser Seite funktionieren. Der **Pfad- / HoTT**-Block weiter unten hat zwei Probleme, auf die man sofort stößt.

**Das Einbinden der mitgelieferten Bibliothek scheitert am Typprüfer.** `core/math/hott.vr` nennt den Typ `HottPath`, nicht `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Schreibt man die Deklarationen selbst aus, kompiliert und läuft das Programm — prüft aber nichts.** Die `@builtin_*`-Aufrufe erreichen zwar echten `CubicalExtended`-Bytecode, sodass ein so gebautes Programm einen Wert erzeugt. Der erzeugte Typ unifiziert jedoch mit allem:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Diese Datei besteht die Typprüfung, läuft und gibt `x=nil` aus — ein Pfadtyp wird dort akzeptiert, wo ein `Int` verlangt war, und liefert nichts. Es liegt nicht daran, dass der Typprüfer diese Form nicht erkennen könnte; ein gewöhnlicher Typ an derselben Stelle wird abgewiesen:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — dieser Block ist ein Gegenbeispiel; genau die Zurückweisung ist der Punkt.
```

Die Zurückweisung bleibt speziell für einen Typ aus, der über `@builtin_path` deklariert wurde, und die Ursache liegt eher im Typprüfer als in der Codegenerierung. `@builtin_*` ist ein offener Namensraum, dessen Bedeutung am Deklarationsort in der Standardbibliothek lebt; daher weist die Inferenz jedem Namen darunter eine *frische Typvariable* zu — die mit `Int`, mit `Wrapped` und mit allem anderen unifiziert, was die umgebende Signatur gerade deklariert.

Obwohl `@builtin_refl(x)` ohne Ausgabe von `E0410` in seinen `CubicalExtended`-Bytecode-Zweig kompiliert wird, weist die Inferenz `@builtin_*`-Aufrufen weiterhin diese frische Typvariable zu — sodass eine nicht passende Signatur wie `let x: Int = myrefl(7);` zur Typprüfungszeit nicht abgewiesen wird. Betrachten Sie die Typgarantien in den folgenden HoTT-Beispielen als Entwurfsabsicht, bis die Typisierung von `@builtin_*` an ihre Deklarationen in der Standardbibliothek angebunden ist.
:::

## Sigma-Typen (abhängige Paare) {#sigma-types-dependent-pairs}

```verum
// Ein Vektor, dessen Länge Teil seines Typs ist.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

Die Syntax `name: Type` in einer `type ... is`-Position führt eine abhängige Bindung ein. Die zweite und alle weiteren Komponenten können sich auf frühere Namen beziehen.

## Pi-Typen (abhängige Funktionen) {#pi-types-dependent-functions}

```verum
// Eine Funktion, deren Rückgabetyp von ihrem Argument abhängt.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Konsument
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π-Typen entstehen ganz natürlich aus verfeinerten Typen: Der Rückgabetyp `[T; n]` hängt vom _Wert_ `n` ab, nicht von einer Zahl auf Typebene.

### Die zwei Oberflächenformen von Π {#the-two-surface-forms-of-π}

Verum erlaubt es, eine abhängige Funktion auf zwei äquivalente Arten zu schreiben. Beide werden im Kernel zu demselben abhängigen Funktionstyp (`Π`) elaboriert.

**1. Wertabhängige `fn`-Signatur** — die alltägliche Form:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `requires`- / `ensures`-Vertragsklausel** — bevorzugt, wenn die Relation komplex ist oder Eingaben und Ausgaben explizit in Beziehung gesetzt werden sollen:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="Es gibt keine explizite `Pi`-Oberflächensyntax"}
`Π` ist der interne Name des Kernels für den abhängigen Funktionstyp, nichts, was man direkt schreibt. `type ReplicateOf<T> is Pi (n: Int) . [T; n];` führt zu einem Parse-Fehler — der Parser stoppt am `.`. Schreiben Sie die abhängige Funktion selbst in einer der beiden obigen Formen und lassen Sie sie elaborieren.

Dasselbe gilt für die unten beschriebene Schreibweise mit implizitem Binder: `Pi { k: K } (m: Map<K, V>) . Maybe<V>` wird ebenfalls nicht geparst. Implizite Parameter stehen in der eigenen generischen Parameterliste der Funktion. In Theoremsignaturen, die unter `verum-source-pi-id/1` elaboriert werden, lassen sich abhängige Gesetzeshypothesen höherer Ordnung auch als rein Meta-parametrisierte Rang-2-Funktionstypen `fn<i: meta X>() -> E(...)` schreiben und per expliziter Termanwendung `law(j)` instanziieren, entsprechend `forall i: X. ...` im nativen Replay.
:::

### Implizite Parameter {#implicit-parameters}

Ein mit geschweiften Klammern geschriebener Π-Binder ist **implizit** — er wird am Aufrufort durch Inferenz eingesetzt, so wie Agda und Lean es handhaben:

In Verum ist dieser Binder die eigene generische Parameterliste der Funktion — es gibt keine separate `Pi`-Schreibweise dafür:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Der Aufrufer schreibt `lookup(my_map)` und der Compiler synthetisiert `K` und `V` aus dem Argument. Verwenden Sie implizite Parameter für beweisrelevante Indizes, die den Aufrufort nicht überfrachten sollen.

### Universum eines Π {#universe-of-a-π}

Ein Π-Typ lebt standardmäßig in `max(u_domain, u_codomain)`, wobei die Universen diejenigen des Binders und des Rumpfs sind. Landet der Rumpf in `Prop`, landet das Π in `Prop` — dies ist die `imax`-Regel, die Aussagen imprädikativ macht. Siehe [Universen](./universes.md) für die vollständige Darstellung.

### Verhältnis zu Verfeinerungstypen {#relationship-to-refinement-types}

Eine Verfeinerung `T { P(self) }` ist exakt ein Σ (abhängiges Paar) `Σ (x: T) . P(x)` mit `P(x) : Prop`. Das Dual dazu, eine Verfeinerung an der *Ausgabe* einer Funktion, ist exakt ein Π: `Π (x: A) . { y: B | Q(x, y) }`. Beide sind hier in mathematischer Notation geschrieben, nicht in Verum-Syntax. Verfeinerungen und abhängige Typen sind **zwei Syntaxen für denselben Mechanismus**.

## Berechnung auf Typebene {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // Form wird auf Typebene geprüft
    ...
}
```

Der Aufruf von `mul` mit inkompatiblen Formen ist ein Kompilierungsfehler, kein Laufzeit-Panic.

## Pfadtypen (kubisch) {#path-types-cubical}

Ein `Path<A>(a, b)` ist ein Beweis dafür, dass `a` und `b` als Elemente von `A` gleich sind. Pfadtypen sind in Verum rechnerisch bedeutungsvoll — Gleichheitsbeweise sind _Daten_, entlang derer Sie transportieren können.

```verum
// Reflexivität: Jeder Wert ist pfadgleich zu sich selbst.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Symmetrie: Einen Pfad umkehren.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transport entlang eines Pfads: überführt einen Wert von einem gleichen Typ in einen anderen.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Wie `@builtin_refl` oben erreichen `@builtin_sym` und `@builtin_transport` ihre `CubicalExtended`-Bytecode-Zweige ohne `warning<E0410>`, während die Typinferenz `@builtin_*`-Aufrufen derzeit eine frische Typvariable zuweist — betrachten Sie diesen Block daher als vorgesehene Oberfläche und nicht als typgeprüfte Pfadgleichheit.

Die Standardbibliothek liefert diese in `core/math/hott.vr` unter dem Namen `HottPath` aus — hier der Lesbarkeit halber als `Path` geschrieben; übernehmen Sie die Namen also aus der Bibliothek und nicht aus diesem Block. Die `@builtin_*`-Intrinsics auf der rechten Seite sind vom Compiler tatsächlich an die VBC-Opcode-Familie `CubicalExtended` gebunden, jeweils ein Zweig in `verum_vbc::codegen::expressions::try_compile_builtin`.

Was *noch nicht* vorhanden ist, ist ihr TYP — und der Grund ist spezifischer als „kein Zweig“. Die Inferenz hat einen eigenen Zweig für das gesamte `builtin_`-Präfix, und dieser Zweig gibt eine *frische Typvariable* zurück: Der echte Typ des Namens lebt am Deklarationsort in der Standardbibliothek, nicht in einer Tabelle im Compiler, sodass die bidirektionale Prüfung die Variable gegen den von der umgebenden Signatur deklarierten Typ unifizieren soll. Eine frische Variable unifiziert mit allem — genau deshalb wird die Signatur akzeptiert, ohne dass der Rumpf ihr jemals widerspricht. Siehe den Hinweis ganz oben auf dieser Seite zu den Konsequenzen.

## Intervalltyp {#interval-type}

Das eingebaute Primitiv `Interval` (in `core.math.hott` als `I` aliast) ist der Definitionsbereich von Pfaden: Es besitzt zwei Endpunkte `i0` und `i1` sowie eine stetige De-Morgan-Algebra-Struktur.

```verum
type PathLike<A> is fn(i: Interval) -> A;
// wobei p(i0) = a und p(i1) = b
```

Primitive Operationen:
- `i0, i1` — die Endpunkte.
- `meet(i, j)` — Minimum.
- `join(i, j)` — Maximum.
- `rev(i)` — Umkehrung (`1 - i`).

## Höhere induktive Typen {#higher-inductive-types}

HITs erlauben es, **Pfadkonstruktoren** zu deklarieren — nicht nur Werte, sondern auch Gleichheiten zwischen ihnen.

Verum akzeptiert zwei äquivalente Schreibweisen für die Endpunkt-Metadaten an einem Pfadkonstruktor. Die Bereichsform ist prägnant:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // Pfad von Base nach Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

Die **Typ-Annotationsform** spiegelt die mathematische Darstellung `Path<C>(a, b)` wider (und verwendet in `core/math/hott.vr` `HottPath<...>`, wie bei `Pushout`):

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Beide Formen werden zu denselben `PathConstructor`-Metadaten an der Variante heruntergebrochen, und beide unterstützen Unit-, Tupel- und Record-Nutzlasten am Konstruktor. Variantennamen dürfen aus Verums Schlüsselwortraum stammen (`loop`, `merid` usw.) — Variantenkonstruktoren leben in ihrem eigenen Namensraum und kollidieren niemals mit reservierten Bezeichnern.

Pattern Matching auf einem HIT muss sowohl Punkt- als auch Pfadkonstruktoren behandeln (vom Compiler auf Kohärenz geprüft).

## Univalenz (berechenbar) {#univalence-computational}

Verums kubischer Normalisierer implementiert **berechenbare Univalenz** — eine Äquivalenz zwischen Typen wird zu einem Pfad zwischen ihnen, und der Transport entlang dieses Pfads verhält sich operational.

`ua` wird als Verum-Axiom postuliert (das kanonische Univalenz-Postulat) und befindet sich in `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Da es sich um ein Axiom statt um ein Meta-Intrinsic handelt, ist jede Verwendung von `ua` für nachgelagerte Werkzeuge an der Vertrauensgrenze sichtbar. Mit einer konkreten Äquivalenz können Sie dann transportieren:

```verum
// Nun können wir einen Wert entlang der Äquivalenz transportieren:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Und der kubische Normalisierer berechnet, was transport tut —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — es gibt also keinen Laufzeit-Proxy; die Äquivalenz wird durch die
// kubischen Reduktionsregeln in verum_types::cubical und verum_smt::cubical_tactic rechnerisch eliminiert.
```

## Beweislöschung {#proof-erasure}

Die Maschinerie abhängiger Typen wird während der VBC-Codegenerierungsphase **gelöscht** (erased). Pfadwerte, Univalenz-Anwendungen und Transporte werden zu No-Ops oder Identitätsoperationen im Bytecode. Das Kostenmodell:

- Berechnung auf Typebene: ausschließlich zur Kompilierzeit.
- Beweisterme: werden zu Identitätsfunktionen kompiliert, die der Optimierer eliminiert.
- Abhängiges Pattern Matching: derselbe Code wie bei gewöhnlichem Matching.

## Wann man zu abhängigen Typen greifen sollte {#when-to-reach-for-dependent-types}

- **Array-Operationen, bei denen die Form zählt**: Matrixmultiplikation, Tensor-Reshape, statisches Broadcasting.
- **Protokollinvarianten**: „Dieser Zustandsautomat kehrt nach `Idle` zurück, bevor er eine weitere Anfrage annehmen kann“.
- **Validierung ohne Laufzeitkosten**: Ein `Vec` mit der Länge im Typ bedeutet, dass niemals eine Bereichsprüfung erforderlich ist.
- **HoTT-artiges Schließen**: Quotiententypen, Lokalisierungen und bis auf Äquivalenz ausgedrückte algebraische Strukturen.

## Wann nicht {#when-not-to}

- Gewöhnlicher CRUD-Code. Verfeinerungstypen reichen meist aus.
- Beim ersten Kennenlernen von Verum. Beginnen Sie mit Verfeinerungen und wechseln Sie erst dann, wenn Sie einen konkreten Grund haben.

## Tensoren — statische und Laufzeit-Formen {#tensors-shape-in-the-type}

Verum trennt die Verfolgung von Formen zur Kompilierzeit von N-dimensionalen Tensorberechnungen mit Laufzeitformen über drei Oberflächen hinweg:

1. **Sprachseitige CPU-Tensorliterale** (`tensor<D1, D2> Float32 { ... }`) — konkrete Dimensionen werden direkt vom Compiler verfolgt, wodurch Broadcasting-Fehlanpassungen vor der Ausführung gemeldet werden (siehe **[Tensortypen](/de/docs/language/tensor-types)**).
2. **Arrays und Matrizen mit Kompilierzeitform** (`[T; N]`, sowie `StaticVector<T, N>` und `StaticMatrix<T, M, N>` in `core.math.linalg`) — Dimensionen sind `meta`-Parameter (`N: meta USize`), und Benutzercode kann statisch geformte Wrapper erstellen, die über `Shape: meta [USize]` parametrisiert sind.
3. **N-dimensionale Tensoren mit Laufzeitform** (`core.math.tensor`) — `public type Tensor<T> is DynTensor<T>;` nimmt einen einzelnen Elementtyp-Parameter entgegen und stellt freie Operationen (`matmul`, `transpose`, `permute`, `softmax`, `reshape`) bereit, die Formen dynamisch prüfen.

Ein skalierter Dot-Product-Attention-Kernel über `core.math.tensor.Tensor<T>` nutzt diese freien Funktionen mit Laufzeitform:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // Form [B, H, L, D]
    k: &Tensor<Float>,   // Form [B, H, L, D]
    v: &Tensor<Float>,   // Form [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // Softmax entlang der letzten Achse
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Wenn Forminvarianten über benutzerdefinierte Rang-N-Wrapper statisch geprüft werden sollen, parametrisieren Sie einen Wrapper-Typ mit der kanonischen Syntax `name: meta Type` und fügen `where meta`-Constraints hinzu:

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Ausgearbeitetes Beispiel — eine formsichere Matrix-API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // Kompilierungsfehler: 4 != 3
}
```

Der Formfehler ist ein Typfehler, kein Laufzeit-`DimensionError`. Siehe **[Kochbuch → formsichere Tensoren](/de/docs/cookbook/shape-safe)** für `StaticMatrix<T, M, N>` in `core.math.linalg` neben laufzeitgeformtem `DynTensor<T>` / `Tensor<T>` in `core.math.tensor`.

## Verhältnis zum vertrauenswürdigen Kernel {#relation-to-the-trusted-kernel}

Π, Σ, Path, reflexives `Transport` und induktive Elimination besitzen jeweils dedizierte Typisierungsregeln in `verum_kernel` (während benannte `HComp` und `Glue` derzeit mit `UnsupportedCubical` abgewiesen werden), und portables `verum-native/1`-Zertifikats-Replay lebt in `verum_proof`. Beweise abhängiger Typen erreichen den Kernel als `CoreTerm`-Werte mit exakt erhaltener Domain-/Codomain-Struktur, sodass die App-Regel des Kernels Argumente capture-avoiding in Codomains substituiert und die Path-Regel Endpunkttypen gegen den Träger prüft.

Der Kernel ist der **alleinige** vertrauenswürdige Prüfer — ein Fehler im kubischen NbE-Evaluator, im abhängigen Elaborator oder in einer Taktik kann niemals ein falsches Theorem akzeptieren; er kann lediglich daran scheitern, einen gültigen Beweisterm zu konstruieren, oder an der Kernel-Schranke scheitern.

Siehe **[Architektur → vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)** für die vollständige Tabelle der Typisierungsregeln.

## Siehe auch {#see-also}

- **[Kubisch & HoTT](/de/docs/verification/cubical-hott)** — vertiefte Behandlung kubischer Funktionen.
- **[Beweise](/de/docs/verification/proofs)** — Theorem-/Lemma-/Proof-DSL.
- **[Framework-Axiome](/de/docs/verification/framework-axioms)** — Postulieren abhängiger Ergebnisse aus der externen Mathematik (Lurie HTT ∞-Topos-Ergebnisse, Connes-Rekonstruktion usw.), damit geschichtete Korpora prüfbar bleiben.
- **[Architektur → vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)** — die Prüfschleife im LCF-Stil, portables `verum-native/1`-Replay und Kernel-Regelgrenzen.
- **[Kochbuch → formsichere Tensoren](/de/docs/cookbook/shape-safe)**
- **[Kochbuch → calc-Beweise](/de/docs/cookbook/calc-proofs)** — Schreiben von Gleichheitsbeweisen mit `Path` und der Beweis-DSL.
- **[Tutorial: Verifizierte Datenstrukturen](/de/docs/tutorials/verified-data-structure)** — abhängige Typen treffen auf SMT-verifizierte Invarianten.
