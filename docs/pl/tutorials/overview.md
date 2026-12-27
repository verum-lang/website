---
sidebar_position: 1
title: Samouczki
description: Wieloetapowe przewodniki krok po kroku. Przejdź od zera do działającego programu.
slug: "/pl/docs/tutorials"
locale: "pl"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Samouczki {#tutorials}

Dłuższe przewodniki krok po kroku. Każdy samouczek prowadzi do
uruchamialnego programu i uczy spójnego wycinka języka. Zostały
zaprojektowane tak, aby można je było czytać **w dowolnej kolejności** —
każdy wymienia wymagania wstępne i wyczerpująco omawia jedno zagadnienie.

**Wymagania wstępne dla wszystkich samouczków**:
[Instalacja](/pl/docs/getting-started/installation) oraz
[Przegląd języka](/pl/docs/getting-started/tour).

Szukasz krótkich fragmentów kodu pod konkretne zadania?
Zobacz **[Książkę kucharską](/pl/docs/cookbook)**.

## Szybki start {#quick-start}

Zweryfikuj swój zestaw narzędzi za pomocą 15-wierszowego programu przed rozpoczęciem dowolnej z poniższych ścieżek:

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

## Wybór ścieżki {#picking-a-track}

| Jeśli chcesz poznać…                                            | Zacznij od                                                                   |
|-----------------------------------------------------------------|------------------------------------------------------------------------------|
| Język od początku do końca na przykładzie małego projektu       | **[Typowane narzędzie CLI](/pl/docs/tutorials/cli-tool)**                    |
| Testy jednostkowe, `@test_case`, testy właściwościowe i benchmarki | **[Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough)**       |
| Typy uściślające i weryfikację formalną                         | **[Typy uściślające](/pl/docs/tutorials/refinement-types)**                  |
| Dopasowywanie wzorców, `match`, wzorce aktywne                  | **[Dopasowywanie wzorców](/pl/docs/tutorials/pattern-matching)**             |
| Protokoły i programowanie generyczne oparte na cechach          | **[Protokoły](/pl/docs/tutorials/protocols)**                                |
| Wstrzykiwanie kontekstów (DI)                                   | **[System kontekstów](/pl/docs/tutorials/context-system)**                   |
| Środowisko wykonawcze async, `nursery`, `select`                | **[Potok asynchroniczny](/pl/docs/tutorials/async-pipeline)**                |
| Model pamięci i trójpoziomowy system referencji                 | **[Bezpieczeństwo pamięci](/pl/docs/tutorials/memory-safety)**               |
| Budowę nietrywialnego programu (parser, ML)                     | **[Parser](/pl/docs/tutorials/parser)** / **[Mała sieć neuronowa](/pl/docs/tutorials/small-nn)** |

## Dla początkujących {#for-beginners}

### [Budowa typowanego narzędzia CLI](/pl/docs/tutorials/cli-tool) — 30 min {#build-a-typed-cli-tool-30-min}

Zbuduj `wordcount`, wierszowy licznik wierszy, słów i bajtów z flagami,
formatami wyjściowymi tekst/JSON/CSV, testami jednostkowymi i
benchmarkiem.

- **Czego uczy**: `Result`, propagacja błędów `?`, argumenty wiersza
  poleceń (`core.base.env`), operacje na plikach (`core.io.fs`, `Path`),
  ciągi formatujące, testy jednostkowe w `tests/` oraz `@bench`.
- **Wymagania**: brak.
- **Zobacz także**: [cookbook/cli-tool](/pl/docs/cookbook/cli-tool),
  [cookbook/file-io](/pl/docs/cookbook/file-io),
  [language/error-handling](/pl/docs/language/error-handling).

### [Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough) — 30 min {#testing-walkthrough-30-min}

Zbuduj małą bibliotekę narzędzi tekstowych i rozbuduj jej zestaw testów
od pojedynczego `@test` przez tabele `@test_case`, zmniejszanie
(shrinking) i blokowanie regresji w `@property`, formaty CI, aż po
punkty odniesienia `@bench`.

- **Czego uczy**: `@test`, `@test_case`, `@property`, zintegrowane
  zmniejszanie, `pbt-regressions.json`, `--interp` vs `--aot`, wyjście
  JUnit / SARIF / TAP oraz punkty odniesienia `verum bench`.
- **Wymagania**: brak.
- **Zobacz także**: [tooling/testing](/pl/docs/tooling/testing),
  [tooling/property-testing](/pl/docs/tooling/property-testing),
  [guides/testing-best-practices](/pl/docs/guides/testing-best-practices).

### [Dopasowywanie wzorców](/pl/docs/tutorials/pattern-matching) — 30 min {#pattern-matching-30-min}

Poznaj każdą formę dopasowywania wzorców, pisząc mikroskopijny
interpreter języka Scheme: lekser, parser i ewaluator.

- **Czego uczy**: `match`, wzorce rekordowe, destrukturyzacja wariantów,
  strażnicy (`if` / `where`), wzorce `or` i `and`, testy typów `is`.
- **Wymagania**: brak.
- **Zobacz także**: [language/patterns](/pl/docs/language/patterns),
  [language/active-patterns](/pl/docs/language/active-patterns),
  [language/destructuring](/pl/docs/language/destructuring).

## Dla teorii typów {#for-type-theory}

### [Typy uściślające](/pl/docs/tutorials/refinement-types) — 45 min {#refinement-types-45-min}

Zaimplementuj bufor cykliczny, którego niezmienniki — niepustość,
ograniczenie, posortowanie — są sprawdzane przez solwer SMT w czasie
kompilacji, a nie w czasie wykonania.

- **Czego uczy**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` w pętlach.
- **Wymagania**: podstawowa znajomość `match`.
- **Zobacz także**: [language/refinement-types](/pl/docs/language/refinement-types),
  [verification/smt-routing](/pl/docs/verification/smt-routing),
  [cookbook/refinements](/pl/docs/cookbook/refinements).

### [Protokoły](/pl/docs/tutorials/protocols) — 45 min {#protocols-45-min}

Zbuduj niewielki framework serializacji: zdefiniuj protokół `Serialize`,
zaimplementuj go dla typów podstawowych i wygeneruj przez derive dla
typów użytkownika.

- **Czego uczy**: `type X is protocol { ... }`, `implement ... for ...`,
  typy powiązane, ograniczenia generyczne, rozszerzanie protokołów przez
  `extends`, `@derive`.
- **Wymagania**: typy generyczne.
- **Zobacz także**: [language/protocols](/pl/docs/language/protocols),
  [language/generics](/pl/docs/language/generics),
  [cookbook/write-a-derive](/pl/docs/cookbook/write-a-derive).

## Dla aplikacji {#for-applications}

### [Budowa zweryfikowanej usługi HTTP](/pl/docs/tutorials/http-service) — 60 min {#build-a-verified-http-service-60-min}

Mały skracacz adresów URL z trasami z typami uściślającymi, magazynem
wstrzykiwanym przez kontekst i współbieżnością strukturalną.

- **Czego uczy**: routing, uściślenia, `nursery`, pracownicy ograniczeni
  przez `Semaphore`, testowanie z dostarczonymi atrapami (mocks),
  `@verify(formal)` z niezmiennikami pętli.
- **Wymagania**: samouczek CLI (struktura projektu).
- **Zobacz także**: [cookbook/http-server](/pl/docs/cookbook/http-server),
  [language/async-concurrency](/pl/docs/language/async-concurrency).

### [Budowa zweryfikowanej usługi HTTP/3](/pl/docs/tutorials/h3-service) — 75 min {#build-a-verified-http-3-service-75-min}

Zbuduj `tickr`, usługę strumieniowania zdarzeń HTTP/3 po QUIC i TLS 1.3
z tematami o typach uściślających i rozsyłaniem ograniczonym przez
`nursery`.

- **Czego uczy**: konfiguracja certyfikatów TLS 1.3, `H3Server`,
  nasłuchiwacze QUIC, tematy subskrypcji z typami uściślającymi,
  strumieniowanie Server-Sent Events oraz obserwowalność.
- **Wymagania**: samouczek usługi HTTP lub przepis na serwer HTTP/3.
- **Zobacz także**: [cookbook/h3-server](/pl/docs/cookbook/h3-server),
  [cookbook/refinements](/pl/docs/cookbook/refinements).

### [System kontekstów](/pl/docs/tutorials/context-system) — 30 min {#context-system-30-min}

Weź istniejącą funkcję i stopniowo zrefaktoryzuj ją z niejawnego stanu
globalnego do w pełni jawnego `using [...]`.

- **Czego uczy**: `context`, `provide`, konteksty warunkowe
  (`if cfg.feature`), konteksty nazwane/aliasowane, konteksty negatywne
  do dowodów czystości.
- **Wymagania**: samouczek CLI.
- **Zobacz także**: [language/context-system](/pl/docs/language/context-system),
  [`stdlib/context`](/pl/docs/stdlib/context).

## Dla bibliotek {#for-libraries}

### [Pisanie parsera od podstaw](/pl/docs/tutorials/parser) — 45 min {#write-a-parser-from-scratch-45-min}

Parsowanie w stylu kombinatorów dla małego DSL arytmetycznego.

- **Czego uczy**: typy funkcyjne, sukces/porażka oparte na `Maybe`,
  kompozycja kombinatorów, rekurencyjne AST z `Heap<T>`, testy
  właściwościowe.
- **Wymagania**: typy generyczne, wzorce.
- **Zobacz także**: [cookbook/regex](/pl/docs/cookbook/regex),
  [language/functions](/pl/docs/language/functions).

## Dla systemów {#for-systems}

### [Zweryfikowana struktura danych](/pl/docs/tutorials/verified-data-structure) — 60 min {#a-verified-data-structure-60-min}

Zaimplementuj posortowaną listę i udowodnij niezmiennik sortowania za
pomocą `@verify(formal)`.

- **Czego uczy**: odbicie uściśleń (refinement reflection), niezmienniki,
  predykaty odbite, niezmienniki pętli, `decreases` dla terminacji.
- **Wymagania**: samouczek typów uściślających.
- **Zobacz także**: [language/refinement-types](/pl/docs/language/refinement-types),
  [language/proof-dsl](/pl/docs/language/proof-dsl),
  [cookbook/calc-proofs](/pl/docs/cookbook/calc-proofs).

### [Bezpieczeństwo pamięci](/pl/docs/tutorials/memory-safety) — 45 min {#memory-safety-45-min}

Zbuduj samoreferencyjną strukturę danych (listę dwukierunkową) trzy razy:
z `&T` (domyślny Poziom 0), z `&checked T` tam, gdzie dopuszcza to analiza
ucieczki (escape analysis), oraz z `&unsafe T`, gdzie samodzielnie
zapisujesz zobowiązanie dowodowe.

- **Czego uczy**: trójpoziomowy model referencji, CBGR (referencje
  generacyjne oparte na uprawnieniach), znaczniki generacji, `ThinRef` /
  `FatRef`, bezpieczna mutowalność wewnętrzna przez `Cell` / `RefCell`,
  analiza ucieczki, kiedy Poziom 1 działa automatycznie.
- **Wymagania**: brak (ale temat własności jest gęsty).
- **Zobacz także**: [language/memory-model](/pl/docs/language/memory-model),
  [language/references](/pl/docs/language/references),
  [language/cbgr](/pl/docs/language/cbgr),
  [cookbook/arenas](/pl/docs/cookbook/arenas).

## Dla współbieżności {#for-concurrency}

### [Potok asynchroniczny z ciśnieniem wstecznym](/pl/docs/tutorials/async-pipeline) — 55 min {#an-async-pipeline-with-backpressure-55-min}

Rozproszenie i agregacja (fan-out-fan-in) z kanałami o ograniczonej
pojemności, logiką ponawiania i łagodnym zamykaniem po sygnale zabicia.

- **Czego uczy**: kanały, `select`, `Semaphore`, wzorzec nadzorcy,
  obsługa sygnałów, kontrakty etapów oparte na typach uściślających,
  anulowanie strukturalne, procedury obsługi limitu czasu w `nursery`.
- **Wymagania**: samouczek systemu kontekstów.
- **Zobacz także**: [language/async-concurrency](/pl/docs/language/async-concurrency),
  [cookbook/channels](/pl/docs/cookbook/channels),
  [cookbook/scheduler](/pl/docs/cookbook/scheduler),
  [cookbook/resilience](/pl/docs/cookbook/resilience).

## Dla ML / obliczeń numerycznych {#for-ml-numerics}

### [Trenowanie małej sieci neuronowej](/pl/docs/tutorials/small-nn) — 45 min {#train-a-small-neural-net-45-min}

Klasyfikator MNIST używający `math.nn` z automatycznym różniczkowaniem.

- **Czego uczy**: tensory, kształty statyczne, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, pętla treningowa, weryfikacja kształtów przez
  typy zależne.
- **Wymagania**: znajomość typów uściślających jest pomocna, ale
  niewymagana.
- **Zobacz także**: [`stdlib/math`](/pl/docs/stdlib/math),
  [cookbook/shape-safe](/pl/docs/cookbook/shape-safe).

## Co dalej po samouczkach? {#what-s-next-after-tutorials}

- **[Książka kucharska](/pl/docs/cookbook)** — krótkie, konkretne przepisy
  dla typowych zadań.
- **[Dokumentacja języka](/pl/docs/language/overview)** — normatywne
  opisy każdej funkcji języka.
- **[Biblioteka standardowa](/pl/docs/stdlib/overview)** — kompletny
  katalog API.
- **[Architektura](/pl/docs/architecture/overview)** — jak kompilator,
  VBC (kod bajtowy Verum), poziomy uruchomieniowe i backendy SMT łączą
  się w całość.
