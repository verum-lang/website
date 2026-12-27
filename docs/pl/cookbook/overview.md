---
sidebar_position: 1
title: Przepisy
description: "Przepisy zorientowane na zadania — rzeczywisty kod do typowych zadań w języku Verum."
slug: "/pl/docs/cookbook"
locale: "pl"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Przepisy {#cookbook}

Krótkie, konkretne przepisy do codziennych zadań. Każdy przepis stanowi
samodzielną całość — skopiuj go do swojego projektu jako punkt wyjścia.

Szukasz dłuższych projektów krok po kroku? Zobacz **[Samouczki](/pl/docs/tutorials)**.

## Szybki start {#quick-start}

Każdy przepis w tym zbiorze jest samodzielny i można go uruchomić poleceniem `verum run`:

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

## Wczytywanie danych {#getting-data-in}

- **[Czytanie pliku linia po linii](/pl/docs/cookbook/file-io)** — `BufReader`,
  warianty asynchroniczne, bezpieczny zapis.
- **[Parsowanie i walidacja JSON](/pl/docs/cookbook/json)** — ścisłe
  parsowanie w czasie wykonania do `JsonValue`, jawne dekodowanie typowanych
  rekordów, obsługa błędów i JSON Lines.
- **[Walidacja na granicach systemu](/pl/docs/cookbook/validation)** — typy
  uściślające na brzegach systemu; typowane odpowiedzi o błędach.
- **[Wyrażenia regularne](/pl/docs/cookbook/regex)** — kompilacja wzorców
  za pomocą `Regex.new`, wyodrębnianie dopasowań i grup przechwytujących,
  zastępowanie i dzielenie.

## Komunikacja ze światem {#talking-to-the-world}

- **[Klient HTTP](/pl/docs/cookbook/http-client)** — typowane odpowiedzi,
  ponawianie prób, konfiguracja TLS.
- **[Serwer HTTP](/pl/docs/cookbook/http-server)** — minimalny typowany
  serwer z trasowaniem, wstrzykiwaniem zależności opartym na kontekstach
  oraz mockami testowymi.
- **[Gniazda TCP](/pl/docs/cookbook/tcp)** — serwer echo, podział na ramki,
  obsługa półzamknięcia (half-close).
- **[Zapytania DNS](/pl/docs/cookbook/dns)** — rekordy A/AAAA, SRV, MX,
  limity czasu.
- **[Klient QUIC](/pl/docs/cookbook/quic-client)** — ogłoszenie klienta
  QUIC i parametry transportowe.
- **[Serwer QUIC](/pl/docs/cookbook/quic-server)** — parametry transportowe
  serwera QUIC i API nasłuchiwania.
- **[Klient HTTP/3](/pl/docs/cookbook/h3-client)** — ustawienia `H3Client`,
  żądania i odpowiedzi przez QUIC.
- **[Serwer HTTP/3](/pl/docs/cookbook/h3-server)** — punkt końcowy UDP
  z wywołaniem zwrotnym lub asynchronicznym handlerem HTTP/3.

## Uruchamianie kodu {#running-code}

- **[Podstawy programowania asynchronicznego](/pl/docs/cookbook/async-basics)** —
  `spawn`, `.await`, `select`, anulowanie.
- **[Kanały](/pl/docs/cookbook/channels)** — MPSC, rozgłaszanie (broadcast),
  kanały jednorazowe z mechanizmem przeciwciśnienia (back-pressure).
- **[Generatory](/pl/docs/cookbook/generators)** — synchroniczne `fn*`
  oraz asynchroniczne iteratory `async fn*`.
- **[Współbieżność strukturalna z `nursery`](/pl/docs/cookbook/nursery)** —
  równoległe pobieranie, ograniczona równoległość, semantyka anulowania.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponawianie prób, wyłączniki
  obwodu (circuit breakers), polityki nadzoru.
- **[Harmonogram](/pl/docs/cookbook/scheduler)** — pętle `TimerInterval` i
  `Interval`, timery z rozrzutem losowym, harmonogramy `CronExpr` oraz
  kopce terminów końcowych.

## Kolekcje i stan {#collections-state}

- **[Idiomy kolekcji](/pl/docs/cookbook/collections)** — grupowanie,
  zliczanie, sortowanie, wzorce `Map.entry`.
- **[Wewnętrzna mutowalność](/pl/docs/cookbook/interior-mutability)** —
  drzewo decyzyjne dla `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Współdzielenie stanu między zadaniami](/pl/docs/cookbook/shared-state)** —
  `Shared<T>`, typy atomowe, `Mutex<T>`, `RwLock<T>` oraz aktorzy oparci na kanałach.
- **[Współdzielona własność](/pl/docs/cookbook/shared-ownership)** — semantyka
  `Shared<T>`, przerywanie cykli za pomocą `Weak<T>`.

## Typy, które dowodzą własności {#types-that-prove-things}

- **[Wzorce uściśleń](/pl/docs/cookbook/refinements)** — wartości dodatnie /
  niezerowe / w zakresie, kolekcje indeksowane długością, tekst walidowany
  wzorcem, uściślenia międzyparametrowe.
- **[Tablice bezpieczne kształtowo](/pl/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` ze sprawdzaniem wymiarów w czasie kompilacji
  oraz dynamicznie kształtowany `DynTensor<T>`.
- **[Dowody `calc`](/pl/docs/cookbook/calc-proofs)** — wnioskowanie
  równościowe wewnątrz ciała funkcji.
- **[Dodawanie `@verify(formal)`](/pl/docs/cookbook/adding-verification)** —
  podnoszenie sprawdzeń w czasie wykonania do niezmienników udowodnionych przez SMT.
- **[Predykaty przyjazne refleksji](/pl/docs/cookbook/logic-functions)** —
  pisanie czystych funkcji, które weryfikator rozwija automatycznie.
- **[Debugowanie niepowodzeń SMT](/pl/docs/cookbook/smt-debug)** — diagnostyka
  kontrprzykładów, limity czasu, eskalacja strategii.
- **[Wnioskowanie OWL 2](/pl/docs/cookbook/owl2-reasoning)** — klasyfikacja
  ontologii, sprawdzanie spójności, `count_o` oraz dwukierunkowa wymiana
  w składni Functional-Style Syntax.

## Pamięć {#memory}

- **[Referencje w praktyce](/pl/docs/cookbook/references)** — kiedy używać
  `&T`, `&checked T` lub `&unsafe T`.
- **[Areny](/pl/docs/cookbook/arenas)** — `GenerationalArena`, migawki
  i reset zbiorczy, `MemStackAllocator` oraz zakresowe konteksty alokacji.

## Metaprogramowanie {#metaprogramming}

- **[Pisanie `@derive(...)`](/pl/docs/cookbook/write-a-derive)** — kompletny
  przewodnik po `@derive(DisplayAll)` i `@derive(Getters)`.

## Systemy {#systems}

- **[Narzędzie CLI](/pl/docs/cookbook/cli-tool)** — aplikacje i podpolecenia
  `core.cli`, pliki konfiguracyjne TOML, łańcuchy błędów, kody wyjścia oraz
  kręciołki (spinners).
- **[TUI z pętlą Elm](/pl/docs/cookbook/tui)** — 7-warstwowy szkielet
  terminalowy, sceny, obsługa zdarzeń.
- **[FFI](/pl/docs/cookbook/ffi)** — wywoływanie bibliotek C, kontrakty
  brzegowe, przekazywanie własności.
- **[Skrypty powłoki](/pl/docs/cookbook/shell-scripting)** — bezpieczne
  typowo cytowanie, współbieżność strukturalna, typowane DSL poleceń.

## Testowanie i lintowanie {#testing-linting}

- **[Przepisy testowe](/pl/docs/cookbook/testing-recipes)** — testy
  `@property`, `@test_case`, zamockowane konteksty, `catch_unwind` oraz
  punkty odniesienia dla testów wydajnościowych.
- **[Przepisy dla lintera](/pl/docs/cookbook/linter-recipes)** — punkty
  odniesienia, hooki pre-commit, bramki tylko dla PR oraz własne reguły AST.

## Zobacz także {#see-also}

- **[Samouczki](/pl/docs/tutorials)** — dłuższe kompletne projekty:
  skracacz adresów URL, kombinator parserów, zweryfikowana struktura
  danych, potok ETL oraz klasyfikator MNIST.
- **[Przewodniki](/pl/docs/guides/best-practices)** — FAQ, wydajność,
  bezpieczeństwo, rozwiązywanie problemów.
