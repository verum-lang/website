---
sidebar_position: 1
title: Tutorials
description: Mehrstufige geführte Projekte. Von null bis zum lauffähigen Programm.
slug: "/de/docs/tutorials"
locale: "de"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutorials {#tutorials}

Längere, schrittweise aufgebaute Projekte. Jedes Tutorial ergibt ein lauffähiges Programm
und vermittelt einen zusammenhängenden Ausschnitt der Sprache. Sie sind so konzipiert,
dass sie **in beliebiger Reihenfolge** gelesen werden können — jedes nennt seine Voraussetzungen
und behandelt einen konzeptionellen Bereich gründlich.

**Voraussetzungen für alle Tutorials**:
[Installation](/de/docs/getting-started/installation) und
[Sprachrundgang](/de/docs/getting-started/tour).

Sie suchen kurze, aufgabenorientierte Rezepte?
Siehe **[Cookbook](/de/docs/cookbook)**.

## Schnellstart {#quick-start}

Überprüfen Sie Ihre Toolchain mit einem 15-zeiligen Programm, bevor Sie einen der folgenden Lernpfade beginnen:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Den passenden Einstieg wählen {#picking-a-track}

| Wenn Sie Folgendes lernen möchten…                               | Beginnen Sie mit                                                      |
|------------------------------------------------------------------|-----------------------------------------------------------------------|
| Die Sprache durchgängig anhand eines kleinen Projekts            | **[Typisiertes CLI-Werkzeug](/de/docs/tutorials/cli-tool)**           |
| Unit-Tests, `@test_case`, Property-Testing und Benchmarks        | **[Testing-Walkthrough](/de/docs/tutorials/testing-walkthrough)**     |
| Verfeinerungstypen und formale Verifikation                      | **[Verfeinerungstypen](/de/docs/tutorials/refinement-types)**         |
| Pattern Matching, `match`, aktive Muster                         | **[Pattern Matching](/de/docs/tutorials/pattern-matching)**           |
| Protokolle und generische Programmierung nach Trait-Art          | **[Protokolle](/de/docs/tutorials/protocols)**                        |
| Kontext-Injektion (DI)                                           | **[Kontextsystem](/de/docs/tutorials/context-system)**                |
| Asynchrone Laufzeitumgebung, `nursery`, `select`                 | **[Asynchrone Pipeline](/de/docs/tutorials/async-pipeline)**          |
| Speichermodell und das dreistufige Referenzsystem                | **[Speichersicherheit](/de/docs/tutorials/memory-safety)**            |
| Ein nicht-triviales Programm bauen (Parser, ML)                  | **[Parser](/de/docs/tutorials/parser)** / **[Kleines NN](/de/docs/tutorials/small-nn)** |

## Für Einsteiger {#for-beginners}

### [Ein typisiertes CLI-Werkzeug bauen](/de/docs/tutorials/cli-tool) — 30 Min. {#build-a-typed-cli-tool-30-min}

Bauen Sie `wordcount`, einen Kommandozeilen-Zähler für Zeilen, Wörter und Bytes mit
Flags, Text-/JSON-/CSV-Ausgabeformaten, Unit-Tests und einem Benchmark.

- **Vermittelt**: `Result`, `?`-Fehlerweitergabe, Kommandozeilenargumente
  (`core.base.env`), Datei-I/O (`core.io.fs`, `Path`), Format-Strings,
  Unit-Tests in `tests/` und `@bench`.
- **Setzt voraus**: keine.
- **Siehe auch**: [cookbook/cli-tool](/de/docs/cookbook/cli-tool),
  [cookbook/file-io](/de/docs/cookbook/file-io),
  [language/error-handling](/de/docs/language/error-handling).

### [Testing-Walkthrough](/de/docs/tutorials/testing-walkthrough) — 30 Min. {#testing-walkthrough-30-min}

Bauen Sie eine kleine Bibliothek mit Text-Hilfsfunktionen und entwickeln Sie ihre Suite
von einem einzelnen `@test` über `@test_case`-Tabellen, `@property`-Shrinking und
Regressionssicherung bis hin zu CI-Formaten und `@bench`-Baselines weiter.

- **Vermittelt**: `@test`, `@test_case`, `@property`, integriertes
  Shrinking, `pbt-regressions.json`, `--interp` vs. `--aot`, JUnit- /
  SARIF- / TAP-Ausgabe sowie `verum bench`-Baselines.
- **Setzt voraus**: keine.
- **Siehe auch**: [tooling/testing](/de/docs/tooling/testing),
  [tooling/property-testing](/de/docs/tooling/property-testing),
  [guides/testing-best-practices](/de/docs/guides/testing-best-practices).

### [Pattern Matching](/de/docs/tutorials/pattern-matching) — 30 Min. {#pattern-matching-30-min}

Arbeiten Sie sich durch alle Formen des Pattern Matchings, indem Sie einen winzigen Scheme-Interpreter schreiben:
Lexen, Parsen, Auswerten.

- **Vermittelt**: `match`, Record-Muster, Varianten-Destrukturierung,
  Guards (`if` / `where`), `or`- und `and`-Muster, `is`-Typtests.
- **Setzt voraus**: keine.
- **Siehe auch**: [language/patterns](/de/docs/language/patterns),
  [language/active-patterns](/de/docs/language/active-patterns),
  [language/destructuring](/de/docs/language/destructuring).

## Für Typtheorie {#for-type-theory}

### [Verfeinerungstypen](/de/docs/tutorials/refinement-types) — 45 Min. {#refinement-types-45-min}

Implementieren Sie einen Ringpuffer, dessen Invarianten — nicht-leer, begrenzt, sortiert —
zur Kompilierzeit vom SMT-Solver geprüft werden, nicht zur Laufzeit.

- **Vermittelt**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` bei Schleifen.
- **Setzt voraus**: grundlegende Vertrautheit mit `match`.
- **Siehe auch**: [language/refinement-types](/de/docs/language/refinement-types),
  [verification/smt-routing](/de/docs/verification/smt-routing),
  [cookbook/refinements](/de/docs/cookbook/refinements).

### [Protokolle](/de/docs/tutorials/protocols) — 45 Min. {#protocols-45-min}

Entwickeln Sie ein kleines Serialisierungs-Framework: definieren Sie ein `Serialize`-Protokoll,
implementieren Sie es für Kerntypen und leiten Sie es für benutzerdefinierte Typen ab.

- **Vermittelt**: `type X is protocol { ... }`, `implement ... for ...`,
  assoziierte Typen, generische Schranken, Protokollerweiterung über `extends`,
  `@derive`.
- **Setzt voraus**: Generics.
- **Siehe auch**: [language/protocols](/de/docs/language/protocols),
  [language/generics](/de/docs/language/generics),
  [cookbook/write-a-derive](/de/docs/cookbook/write-a-derive).

## Für Anwendungen {#for-applications}

### [Einen verifizierten HTTP-Dienst bauen](/de/docs/tutorials/http-service) — 60 Min. {#build-a-verified-http-service-60-min}

Ein kompakter URL-Kürzer mit Routen auf Basis von Verfeinerungstypen, kontextinjiziertem
Speicher und strukturierter Nebenläufigkeit.

- **Vermittelt**: Routing, Verfeinerungen, `nursery`, durch `Semaphore` begrenzte
  Worker, Testen mit bereitgestellten Mocks, `@verify(formal)` mit
  Schleifeninvarianten.
- **Setzt voraus**: CLI-Tutorial (für die Projektstruktur).
- **Siehe auch**: [cookbook/http-server](/de/docs/cookbook/http-server),
  [language/async-concurrency](/de/docs/language/async-concurrency).

### [Einen verifizierten HTTP/3-Dienst bauen](/de/docs/tutorials/h3-service) — 75 Min. {#build-a-verified-http-3-service-75-min}

Bauen Sie `tickr`, einen ereignisstreamenden HTTP/3-Dienst über QUIC und TLS 1.3
mit verfeinerungstypisierten Topics und `nursery`-begrenztem Fanout.

- **Vermittelt**: TLS-1.3-Zertifikatseinrichtung, `H3Server`, QUIC-Listener,
  verfeinerungstypisierte Abonnement-Topics, Server-Sent-Events-Streaming
  und Observability.
- **Setzt voraus**: HTTP-Dienst-Tutorial oder HTTP/3-Server-Rezept.
- **Siehe auch**: [cookbook/h3-server](/de/docs/cookbook/h3-server),
  [cookbook/refinements](/de/docs/cookbook/refinements).

### [Kontextsystem](/de/docs/tutorials/context-system) — 30 Min. {#context-system-30-min}

Nehmen Sie eine bestehende Funktion und refaktorisieren Sie sie schrittweise von
implizitem globalem Zustand hin zu vollständig explizitem `using [...]`.

- **Vermittelt**: `context`, `provide`, bedingte Kontexte
  (`if cfg.feature`), benannte/aliaste Kontexte, negative Kontexte für
  Reinheitsbeweise.
- **Setzt voraus**: CLI-Tutorial.
- **Siehe auch**: [language/context-system](/de/docs/language/context-system),
  [`stdlib/context`](/de/docs/stdlib/context).

## Für Bibliotheken {#for-libraries}

### [Einen Parser von Grund auf schreiben](/de/docs/tutorials/parser) — 45 Min. {#write-a-parser-from-scratch-45-min}

Kombinator-basiertes Parsing für eine kleine arithmetische DSL.

- **Vermittelt**: Funktionstypen, `Maybe`-basierter Erfolg/Misserfolg,
  Kombinator-Komposition, rekursiver AST mit `Heap<T>`, eigenschaftsbasiertes
  Testen (Property Testing).
- **Setzt voraus**: Generics, Muster.
- **Siehe auch**: [cookbook/regex](/de/docs/cookbook/regex),
  [language/functions](/de/docs/language/functions).

## Für Systemprogrammierung {#for-systems}

### [Eine verifizierte Datenstruktur](/de/docs/tutorials/verified-data-structure) — 60 Min. {#a-verified-data-structure-60-min}

Implementieren Sie eine sortierte Liste und beweisen Sie die Sortierinvariante mit
`@verify(formal)`.

- **Vermittelt**: Verfeinerungsreflektion, Invarianten, reflektierte Prädikate,
  Schleifeninvarianten, `decreases` für Terminierung.
- **Setzt voraus**: Tutorial zu Verfeinerungstypen.
- **Siehe auch**: [language/refinement-types](/de/docs/language/refinement-types),
  [language/proof-dsl](/de/docs/language/proof-dsl),
  [cookbook/calc-proofs](/de/docs/cookbook/calc-proofs).

### [Speichersicherheit](/de/docs/tutorials/memory-safety) — 45 Min. {#memory-safety-45-min}

Bauen Sie eine selbstreferentielle Datenstruktur (eine doppelt verkettete Liste) dreimal:
mit `&T` (Stufe-0-Standard), mit `&checked T`, wo die Escape-Analyse es zulässt,
und mit `&unsafe T`, wo Sie die Beweispflicht selbst übernehmen.

- **Vermittelt**: das dreistufige Referenzmodell, CBGR, Generationen-Tags,
  `ThinRef` / `FatRef`, sichere innere Veränderlichkeit über `Cell` / `RefCell`,
  Escape-Analyse, wann Stufe 1 automatisch greift.
- **Setzt voraus**: keine (aber das Besitzmodell ist dicht).
- **Siehe auch**: [language/memory-model](/de/docs/language/memory-model),
  [language/references](/de/docs/language/references),
  [language/cbgr](/de/docs/language/cbgr),
  [cookbook/arenas](/de/docs/cookbook/arenas).

## Für Nebenläufigkeit {#for-concurrency}

### [Eine asynchrone Pipeline mit Backpressure](/de/docs/tutorials/async-pipeline) — 55 Min. {#an-async-pipeline-with-backpressure-55-min}

Fan-out/Fan-in mit begrenzten Kanälen, Retry-Logik und geordnetem
Herunterfahren bei einem Abbruchsignal.

- **Vermittelt**: Kanäle, `select`, `Semaphore`, Supervisor-Muster,
  Signalbehandlung, Stufenverträge mit Verfeinerungstypen, strukturierter
  Abbruch, Timeout-Handler an `nursery`.
- **Setzt voraus**: Kontextsystem-Tutorial.
- **Siehe auch**: [language/async-concurrency](/de/docs/language/async-concurrency),
  [cookbook/channels](/de/docs/cookbook/channels),
  [cookbook/scheduler](/de/docs/cookbook/scheduler),
  [cookbook/resilience](/de/docs/cookbook/resilience).

## Für ML / Numerik {#for-ml-numerics}

### [Ein kleines neuronales Netz trainieren](/de/docs/tutorials/small-nn) — 45 Min. {#train-a-small-neural-net-45-min}

MNIST-Klassifikator mit `math.nn` und Autodiff.

- **Vermittelt**: Tensoren, statische Formen, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, Trainingsschleife, Formverifikation über
  abhängige Typen.
- **Setzt voraus**: Verfeinerungstypen sind hilfreich, aber nicht erforderlich.
- **Siehe auch**: [`stdlib/math`](/de/docs/stdlib/math),
  [cookbook/shape-safe](/de/docs/cookbook/shape-safe).

## Wie geht es nach den Tutorials weiter? {#what-s-next-after-tutorials}

- **[Cookbook](/de/docs/cookbook)** — kurze, fokussierte Rezepte für typische
  Aufgaben.
- **[Sprachreferenz](/de/docs/language/overview)** — normative
  Beschreibungen jedes Sprachfeatures.
- **[Standardbibliothek](/de/docs/stdlib/overview)** — der vollständige
  API-Katalog.
- **[Architektur](/de/docs/architecture/overview)** — wie Compiler,
  VBC, Laufzeitstufen und SMT-Solver-Backends zusammenspielen.
