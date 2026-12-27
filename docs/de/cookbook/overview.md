---
sidebar_position: 1
title: Kochbuch
description: Aufgabenorientierte Rezepte – praxisnaher Code für typische Verum-Aufgaben.
slug: "/de/docs/cookbook"
locale: "de"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Kochbuch {#cookbook}

Kurze, fokussierte Rezepte für typische Aufgaben im Alltag. Jedes Rezept
ist eigenständig — übernehmen Sie es als Ausgangspunkt direkt in Ihr
Projekt.

Suchen Sie ausführlichere geführte Projekte? Siehe
**[Tutorials](/de/docs/tutorials)**.

## Schnellstart {#quick-start}

Jedes Rezept im Kochbuch ist eigenständig und lässt sich direkt mit `verum run` ausführen:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Daten einlesen {#getting-data-in}

- **[Datei zeilenweise lesen](/de/docs/cookbook/file-io)** — `BufReader`,
  asynchrone Varianten, sicheres Schreiben.
- **[JSON parsen und validieren](/de/docs/cookbook/json)** —
  striktes Laufzeit-Parsing in `JsonValue`, explizite Dekodierung
  typisierter Records, Fehlerbehandlung und JSON Lines.
- **[An Grenzen validieren](/de/docs/cookbook/validation)** —
  Verfeinerungstypen an Systemgrenzen; typisierte Fehlerantworten.
- **[Reguläre Ausdrücke](/de/docs/cookbook/regex)** — Muster mit
  `Regex.new` kompilieren, Treffer- und Capture-Extraktion, Ersetzung und
  Zerlegung.

## Kommunikation nach außen {#talking-to-the-world}

- **[HTTP-Client](/de/docs/cookbook/http-client)** — typisierte
  Antworten, Wiederholungsversuche, TLS-Konfiguration.
- **[HTTP-Server](/de/docs/cookbook/http-server)** — minimaler
  typisierter Server mit Routing, kontextbasierter Dependency Injection
  und Test-Mocks.
- **[TCP-Sockets](/de/docs/cookbook/tcp)** — Echo-Server, Framing,
  Behandlung von Half-Close.
- **[DNS-Abfragen](/de/docs/cookbook/dns)** — A-/AAAA-Records, SRV, MX,
  Timeouts.
- **[QUIC-Client](/de/docs/cookbook/quic-client)** — QUIC-Client-Ankündigung
  und Transportparameter.
- **[QUIC-Server](/de/docs/cookbook/quic-server)** — QUIC-Server-Transportparameter
  und Listener-API.
- **[HTTP/3-Client](/de/docs/cookbook/h3-client)** — `H3Client`-Einstellungen,
  Anfragen und Antworten über QUIC.
- **[HTTP/3-Server](/de/docs/cookbook/h3-server)** — UDP-Endpunkt mit Callback-
  oder asynchronem HTTP/3-Handler.

## Code ausführen {#running-code}

- **[Async-Grundlagen](/de/docs/cookbook/async-basics)** — `spawn`,
  `.await`, `select`, Abbruch.
- **[Kanäle](/de/docs/cookbook/channels)** — MPSC, Broadcast, One-Shot
  mit Gegendruck (Backpressure).
- **[Generatoren](/de/docs/cookbook/generators)** — synchrone `fn*`- und
  asynchrone `async fn*`-Iteratoren.
- **[Strukturierte Nebenläufigkeit mit `nursery`](/de/docs/cookbook/nursery)** —
  paralleles Abrufen, begrenzte Parallelität, Abbruchsemantik.
- **[Resilienz](/de/docs/cookbook/resilience)** — Wiederholungsversuche,
  Circuit Breaker, Supervisions-Richtlinien.
- **[Scheduler](/de/docs/cookbook/scheduler)** — `TimerInterval`- und
  `Interval`-Schleifen, gejitterte Timer, `CronExpr`-Zeitpläne und
  Deadline-Heaps.

## Kollektionen und Zustand {#collections-state}

- **[Kollektions-Idiome](/de/docs/cookbook/collections)** — Gruppieren,
  Zählen, Sortieren, `Map.entry`-Muster.
- **[Innere Veränderlichkeit](/de/docs/cookbook/interior-mutability)** —
  Entscheidungsbaum für `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Zustand zwischen Tasks teilen](/de/docs/cookbook/shared-state)** —
  `Shared<T>`, Atomics, `Mutex<T>`, `RwLock<T>` und kanalbasierte Aktoren.
- **[Geteilte Eigentümerschaft](/de/docs/cookbook/shared-ownership)** —
  Semantik von `Shared<T>`, Zyklen mit `Weak<T>` aufbrechen.

## Typen, die etwas beweisen {#types-that-prove-things}

- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — positiv /
  ungleich null / im Wertebereich, längenindizierte Kollektionen,
  mustervalidierter Text, parameterübergreifende Verfeinerungen.
- **[Shape-sichere Arrays](/de/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` mit Dimensionsprüfungen zur Kompilierzeit
  sowie zur Laufzeit geformte `DynTensor<T>`.
- **[`calc`-Beweise](/de/docs/cookbook/calc-proofs)** — gleichungsbasiertes
  Schließen innerhalb eines Funktionsrumpfes.
- **[`@verify(formal)` hinzufügen](/de/docs/cookbook/adding-verification)** —
  Laufzeitprüfungen zu SMT-bewiesenen Invarianten hochstufen.
- **[Reflexionsfreundliche Prädikate](/de/docs/cookbook/logic-functions)** —
  reine Funktionen schreiben, die der Verifikator automatisch entfaltet.
- **[SMT-Fehlersuche](/de/docs/cookbook/smt-debug)** —
  Gegenbeispiel-Diagnosen, Timeouts, Strategie-Eskalation.
- **[OWL-2-Schlussfolgern](/de/docs/cookbook/owl2-reasoning)** —
  Ontologieklassifikation, Konsistenzprüfungen, `count_o` und
  Functional-Style-Syntax-Roundtrip.

## Speicher {#memory}

- **[Referenzen in der Praxis](/de/docs/cookbook/references)** — wann
  man `&T` vs. `&checked T` vs. `&unsafe T` einsetzt.
- **[Arenas](/de/docs/cookbook/arenas)** — `GenerationalArena`,
  Snapshots und Massenfreigabe, `MemStackAllocator` und bereichsgebundene
  Allokationskontexte.

## Metaprogrammierung {#metaprogramming}

- **[Ein `@derive(...)` schreiben](/de/docs/cookbook/write-a-derive)** —
  eine vollständige Schritt-für-Schritt-Anleitung zu `@derive(DisplayAll)`
  und `@derive(Getters)`.

## Systemprogrammierung {#systems}

- **[CLI-Werkzeug](/de/docs/cookbook/cli-tool)** — `core.cli`-Apps und
  Unterbefehle, TOML-Konfigurationsdateien, Fehlerketten, Exit-Codes und
  Spinner.
- **[TUI mit der Elm-Schleife](/de/docs/cookbook/tui)** — 7-Schichten-
  Terminal-Framework, Szenen, Ereignisbehandlung.
- **[FFI](/de/docs/cookbook/ffi)** — C-Bibliotheken aufrufen,
  Grenzverträge, Eigentumsübergang.
- **[Shell-Skripting](/de/docs/cookbook/shell-scripting)** — typsicheres
  Escaping, strukturierte Nebenläufigkeit, typisierte Befehls-DSLs.

## Testen und Linting {#testing-linting}

- **[Test-Rezepte](/de/docs/cookbook/testing-recipes)** — `@property`-Tests,
  `@test_case`, gemockte Kontexte, `catch_unwind` und Benchmark-Baselines.
- **[Linter-Rezepte](/de/docs/cookbook/linter-recipes)** — Baselines,
  Pre-Commit-Hooks, PR-bezogene Gates und eigene AST-Regeln.

## Siehe auch {#see-also}

- **[Tutorials](/de/docs/tutorials)** — längere End-to-End-Projekte für
  einen URL-Shortener, Parser-Kombinatoren, eine verifizierte
  Datenstruktur, eine ETL-Pipeline und einen MNIST-Klassifikator.
- **[Leitfäden](/de/docs/guides/best-practices)** — FAQ, Performance,
  Sicherheit, Fehlerbehebung.
