---
sidebar_position: 25
title: "core.action — DC-seitige Diakrisis-Enactments"
description: "Die abhängigkeitszentrierte (DC-)Hälfte der AC/OC-Dualität. Artikulationen, Enactments, ε-Primitive, Monaden, Ludics und die Eichkanonisierung."
status: regression-only
slug: "/de/docs/stdlib/action"
locale: "de"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — die DC-seitigen Diakrisis-Enactments {#core-action-the-dc-side-diakrisis-enactments}

Das Modul `core.action` ist die **abhängigkeitszentrierte (Dependency-Centric, DC)**
Hälfte der AC/OC-Dualität von Verum. Während `core.math` die *Objekte*
liefert — Artikulationen, Theoreme, mathematische Strukturen — liefert
`core.action` die *Aktionen*: die operationale Aufzeichnung darüber, *welches
ε-Primitiv* für jede Artikulation *aktiviert wurde*.

Die beiden Hälften sind durch das Diakrisis-Theorem 108.T (die
AC/OC-Morita-Dualität) verbunden: Jede Artikulation `α` besitzt ein
kanonisches Enactment `ε(α)`, und jedes Enactment trägt eine eindeutige
Artikulation. Die Adjunktion α ⊣ ε wird in Verum über das Operatorenpaar
`epsilon` / `alpha_of` realisiert, wobei die Einheitsidentität vom Kernel
erzwungen und die Koeinheitsidentität bis auf Eichkanonisierung bezeugt wird.

Für die konzeptionelle Darstellung siehe
[Verifikation → actic-dual](../verification/actic-dual.md). Diese Seite
dokumentiert die tatsächliche Stdlib-Oberfläche.

## 1. Die acht ε-Primitive {#1-the-eight-ε-primitives}

Die DC-Seite erkennt acht ε-Primitive — die sieben kanonischen
Diakrisis-Actic-Primitive plus `EpsilonClassify` für die
Ontologie-Klassifikation:

```verum
public type Primitive is
    EpsilonMath        // eine mathematische Behauptung artikulieren
  | EpsilonCompute     // eine Berechnung ausführen
  | EpsilonObserve     // eine Beobachtung aufzeichnen
  | EpsilonProve       // einen Beweis konstruieren
  | EpsilonDecide      // eine Entscheidung treffen (algorithmisch)
  | EpsilonTranslate   // zwischen Darstellungen abbilden
  | EpsilonConstruct   // einen Zeugen konstruieren
  | EpsilonClassify;   // ein Objekt in eine Taxonomie einordnen
```

Jede Variante trägt das Präfix `Epsilon`, und insgesamt gibt es acht —
`EpsilonClassify` muss neben den sieben klassischen Primitiven in einem
erschöpfenden `match` behandelt werden.

Jede Aktion im System hebt sich auf *genau ein* Primitiv. Das Audit-Gate
`verum audit --epsilon` zählt jeden `@enact(epsilon = ...)`-Marker
gruppiert nach Primitiv auf — das DC-seitige Gegenstück zu `--framework-axioms`.

## 2. Die vier Kerntypen {#2-the-four-core-types}

Neben dem oben gezeigten `Primitive` definiert `core.action` drei zentrale
Datentypen — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) und `EffectKind` (`core.action.effects`):

```verum
// Ein Enactment ist eine benannte Sequenz von Primitiven mit einem
// Aktivierungsrang und der Artikulation, die es vollzieht.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // z. B. "lurie_htt"
    citation:  Text,                // z. B. "HTT 6.2.2.7"
    lineage:   Text,
};

// Acht Effekte, benannt nach der Monadenfamilie, die jeder bezeichnet.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` verknüpft eine `Articulation` (was behauptet wird) mit der
geordneten Liste `steps: List<Primitive>` (wie es vollzogen wird) und
`activation_rank: Int`. Die Eichkanonisierung für die Koeinheitsidentität
stellt separat `core.action.gauge.canonicalise` bereit.

## 3. Monadenprotokolle — die kategoriale Infrastruktur {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` liefert drei Monadenprotokolle für den
Kleisli-Effektkatalog:

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

Konkrete Monaden-Datentypen und eigenständige Operatoren liegen in
`core/action/monads/`:

| Datei | Typ | Aufgabe |
|------|-------|--------------|
| `monads/pure.vr` | `Pure<A>` | Identitätsmonade `Identity(A)` (kommutativ) |
| `monads/reader.vr` | `Reader<R, A>` | schreibgeschützte Umgebung `R` durch Enactments fädeln (kommutativ) |
| `monads/writer.vr` | `Writer<W, A>` | eine monoidale Ausgabe `W` über Enactment-Ketten akkumulieren (kommutativ, wenn `W` kommutativ ist) |
| `monads/state.vr` | `State<S, A>` | Zustand vom Typ `S` von einer Berechnung zur nächsten weiterreichen und einen Wert vom Typ `A` erzeugen (nicht-kommutativ) |
| `monads/probability.vr` | `Probability<A>` | gewichtete endliche diskrete Verteilungen (kommutativ unter unabhängigem Tensor) |
| `monads/quantum.vr` | `Quantum<A>` | amplitudengewichtete Quanten-Effektmonade |
| `monads/nondeterm.vr` | `Nondeterm<A>` | endliche Alternativen geordnet aufzählen (kommutativ) |
| `monads/exception.vr` | `Exception<E, A>` | kurzschließende Fehlermonade `Throw(E) \| Done(A)` (nicht-kommutativ) |
| `monads/io.vr` | `Io<A>` | verzögerter Laufzeit-E/A-Effekt (nicht-kommutativ) |

`state_run` gibt den berechneten Wert gefolgt vom Endzustand zurück. In diesem Beispiel inkrementiert `state_modify` die Eingabe und `state_bind` übergibt den aktualisierten Zustand an `state_get`. Der Aufruf `value_and_state(18)` liefert `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` dupliziert den eingehenden Wert über seine `Clone`-Implementierung. Ein Klon kann eine bereits in diesem Wert gespeicherte geteilte Referenz mitführen. Die Rückgabe einer Referenz auf ein Inline-Feld des Zustands würde den Aufruf überleben und wird zurückgewiesen. Wird dieselbe lokale Berechnung zweimal an `state_run` übergeben, kann der zweite Aufruf einen möglichen Schreibzugriff melden. Binden Sie bei einer kopierbaren Berechnung deren zweite Kopie vor dem ersten Aufruf.

`nondeterm_map(m, f)` ruft `f` einmal pro Kandidat auf und bewahrt deren Reihenfolge.
`nondeterm_bind(m, f)` verkettet die von jedem Aufruf zurückgegebenen Alternativen in
derselben Reihenfolge. Leere Alternativen tragen keine Werte bei. Beide Funktionen
inferieren den aufrufbaren Typ aus einer benannten Funktion oder einer Closure. Eine
aus einer Eingabe oder einer Capture zurückgegebene Referenz muss das Ergebnis
überleben, in dem sie gespeichert wird.

`nondeterm_strength` und `prob_strength` leihen ihre gemeinsame Eingabe aus und rufen
für jede Alternative deren `Clone`-Implementierung auf. Die Alternativen behalten
ihre Reihenfolge und jede Wahrscheinlichkeit behält ihr Gewicht. Enthält ein Klon
eine Referenz auf seine Quelle, halten Sie die Quelle während der Verwendung des
Ergebnisses am Leben. `prob_bind` multipliziert jedes äußere Gewicht mit dem Gewicht
des entsprechenden inneren Ergebnisses. `writer_bind` kombiniert die frühere Ausgabe
mit der Callback-Ausgabe in dieser Reihenfolge.

## 4. Ludics — interaktive Beweisstruktur {#4-ludics-interactive-proof-structure}

`core.action` liefert eine **Ludics**-Schicht (Girards interaktionsbasierte
Beweistheorie), die *Spiele* als First-Class-Objekte bereitstellt:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Zwei Loci und die Korekursionsstellen, die eine Produktivitätsprüfung abläuft.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Zwei tiefenbegrenzte Urteile in `core.action.ludics_lazy`:

| Urteil | Varianten und Bedeutung |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — Ergebnis von `bounded_cut_elim` (Standardtiefe `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — Ergebnis von `orthogonal`. |

Die Ludics-Schicht wird von der Verifikationsstrategie `coherent`
([Stufenweise Verifikation](../verification/gradual-verification.md))
verwendet, um bidirektionale α/ε-Spiele zu erkennen.

## 5. Eichkanonisierung — der Koeinheitszeuge {#5-gauge-canonicalisation-the-counit-witness}

Die Kanonisierung ersetzt jede Folge aufeinanderfolgender `EpsilonObserve`-Schritte
durch eine einzige Beobachtung und bewahrt die Reihenfolge der übrigen Primitive.
Ein leeres Enactment wird zur Identität vom Rang null für seine ursprüngliche
Artikulation. Ein nichtleeres Enactment behält seinen Rang und seine Artikulation.

`gauge_equivalent` vergleicht die Aktivierungsränge und die geordneten
Primitivsequenzen zweier kanonischer Formen. Lesen Sie den Rang mit
`activation_rank()`, die Länge mit `step_count()` und ein einzelnes Primitiv mit
`step(index)`. Indizes beginnen bei null. Ein Index außerhalb der Sequenz liefert
`Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Das Audit-Gate `verum audit --round-trip` durchläuft den α ⊣ ε-Roundtrip
jedes Theorems und meldet die Zugehörigkeit zur eichkanonischen
Äquivalenzklasse.

## 6. AuditVerdict, ConsistencyReport und CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` stellt die DC-seitige *Audit*-Schicht bereit:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Beide sind auf ein Epsilon beschränkt und zählen, statt zu sammeln.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // das erste konsistente Enactment
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Keiner der beiden Typen aggregiert über Primitive hinweg: Ein Bericht bezieht
sich auf ein einzelnes ε, das in seinem eigenen Feld `epsilon` benannt ist, und
die Zähler sind `Int`-Werte statt Listen aus Einzelzählungen pro Primitiv oder
Framework. Es gibt keine Liste `gauge_violations` — eine Divergenz erhöht
`divergent_count`, und das aufbewahrte Enactment ist `representative`, das erste
konsistente, an dem die übrigen gemessen wurden.

## 7. Querverweise {#7-cross-references}

- [Verifikation → actic-dual](../verification/actic-dual.md) —
  das Dualitätstheorem.
- [Verifikation → Stufenweise Verifikation](../verification/gradual-verification.md)
  — die Strategien `coherent_static` / `coherent_runtime` / `coherent`,
  die `core.action` konsumieren.
- [Werkzeuge → CLI](../tooling/cli.md#audit-subcommands) — die
  Audit-Gates `--epsilon` und `--coherent`.
- [Verifikation → Kohärenz](../verification/coherence.md) — die
  operationale Kohärenzschicht.
- [Stdlib → math](./math.md) — das AC-seitige Gegenstück (die
  *Objekte*, auf die die Enactments zielen).
