---
sidebar_position: 1
title: Kochbuch
description: Aufgabenorientierte Rezepte – praxisnaher Code für typische Verum-Aufgaben.
slug: "/de/docs/cookbook"
locale: "de"
canonicalId: "cookbook/overview"
canonicalSha256: "b39c5fb2afb69063"
---

# Kochbuch {#cookbook}

Kurze, fokussierte Rezepte für typische Aufgaben im Alltag. Jedes Rezept
ist eigenständig — übernehmen Sie es als Ausgangspunkt direkt in Ihr
Projekt.

Suchen Sie ausführlichere geführte Projekte? Siehe
**[Tutorials](/de/docs/tutorials)**.

## Daten einlesen {#getting-data-in}

- **[Datei zeilenweise lesen](/de/docs/cookbook/file-io)** — `BufReader`,
  asynchrone Varianten, sicheres Schreiben.
- **[JSON in typisierte Records parsen](/de/docs/cookbook/json)** —
  zur Kompilierzeit validierte JSON-Literale, `@derive(Deserialize)`,
  interpoliertes `json#"""..."""`, dynamischer `Data`-Zugriff.
- **[An Grenzen validieren](/de/docs/cookbook/validation)** —
  Verfeinerungstypen an Systemgrenzen; typisierte Fehlerantworten.
- **[Reguläre Ausdrücke](/de/docs/cookbook/regex)** — zur Kompilierzeit
  validierte `rx#"..."`-Literale, Capture-Gruppen, Verankerung.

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
- **[Scheduler](/de/docs/cookbook/scheduler)** — Intervalle,
  Cron-ähnliche Trigger, Prioritätswarteschlangen.

## Kollektionen und Zustand {#collections-state}

- **[Kollektions-Idiome](/de/docs/cookbook/collections)** — Gruppieren,
  Zählen, Sortieren, `Map.entry`-Muster.
- **[Innere Veränderlichkeit](/de/docs/cookbook/interior-mutability)** —
  Entscheidungsbaum für `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Zustand zwischen Tasks teilen](/de/docs/cookbook/shared-state)** —
  `Shared<Mutex<T>>`, Deadlocks vermeiden, atomare Alternativen.
- **[Geteilte Eigentümerschaft](/de/docs/cookbook/shared-ownership)** —
  Semantik von `Shared<T>`, Zyklen mit `Weak<T>` aufbrechen.

## Typen, die etwas beweisen {#types-that-prove-things}

- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — positiv /
  ungleich null / im Wertebereich, längenindizierte Kollektionen,
  mustervalidierter Text, parameterübergreifende Verfeinerungen.
- **[Shape-sichere Tensoren](/de/docs/cookbook/shape-safe)** —
  `Tensor<T, Shape>` mit Shape-Prüfungen für Matmul / Conv zur
  Kompilierzeit.
- **[`calc`-Beweise](/de/docs/cookbook/calc-proofs)** — gleichungsbasiertes
  Schließen innerhalb eines Funktionsrumpfes.
- **[`@verify(formal)` hinzufügen](/de/docs/cookbook/adding-verification)** —
  Laufzeitprüfungen zu SMT-bewiesenen Invarianten hochstufen.
- **[Reflektierte Prädikate](/de/docs/cookbook/logic-functions)** — das
  Vokabular des Solvers fundiert erweitern.
- **[SMT-Fehlersuche](/de/docs/cookbook/smt-debug)** —
  Gegenbeispiel-Diagnosen, Timeouts, Strategie-Eskalation.

## Speicher {#memory}

- **[Referenzen in der Praxis](/de/docs/cookbook/references)** — wann
  man `&T` vs. `&checked T` vs. `&unsafe T` einsetzt.
- **[Arenas](/de/docs/cookbook/arenas)** — `GenerationalArena<T>`,
  gesammelte Freigabe, Parser-Bäume.

## Metaprogrammierung {#metaprogramming}

- **[Ein `@derive(...)` schreiben](/de/docs/cookbook/write-a-derive)** —
  eine vollständige Schritt-für-Schritt-Anleitung zu
  `@derive(DisplayAll)`. (Der dort gezeigte Schritt `verum
  expand-macros` ist nicht implementiert — die Anleitung beschreibt
  dennoch korrekt, was das Derive erzeugt.)

## Systemprogrammierung {#systems}

- **[CLI-Werkzeug](/de/docs/cookbook/cli-tool)** — Argument-Parsing,
  Unterbefehle, Konfigurationsdateien, farbige Fehler, Exit-Codes.
- **[TUI mit der Elm-Schleife](/de/docs/cookbook/tui)** — 7-Schichten-
  Terminal-Framework, Szenen, Ereignisbehandlung.
- **[FFI](/de/docs/cookbook/ffi)** — C-Bibliotheken aufrufen,
  Grenzverträge, Eigentumsübergang.

## Siehe auch {#see-also}

- **[Tutorials](/de/docs/tutorials)** — längere End-to-End-Projekte für
  einen URL-Shortener, Parser-Kombinatoren, eine verifizierte
  Datenstruktur, eine ETL-Pipeline und einen MNIST-Klassifikator.
- **[Leitfäden](/de/docs/guides/best-practices)** — FAQ, Performance,
  Sicherheit, Fehlerbehebung.
