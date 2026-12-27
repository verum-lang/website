---
sidebar_position: 12
title: Przewodnik po testowaniu
description: "Dokumentacja Verum: Przewodnik po testowaniu."
locale: "pl"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/pl/docs/tutorials/testing-walkthrough"
---

# Przewodnik po testowaniu — od zera do dojrzałego zestawu testów {#testing-walkthrough-from-zero-to-a-mature-suite}

Praktyczny samouczek: zbudujemy niewielki pakiet (`cog`) z narzędziami do obsługi tekstu i rozbudujemy jego zestaw testów od pojedynczej trywialnej asercji po testy oparte na własnościach, przypadki parametryzowane, utrwalanie regresji, benchmarki oraz dane wyjściowe dla CI. Każdy fragment kodu kompiluje się za pomocą dostarczonego pliku binarnego `verum` — bez hipotetycznej składni.

Jeśli zamiast ścieżki krok po kroku szukasz dokumentacji referencyjnej, przejdź do **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**.

## Szybki start {#quick-start}

Uruchom samodzielne sprawdzenie narzędzia tekstowego pokazujące zarówno konkretne
asercje, jak i własność idempotentności, zanim wygenerujesz szkielet pełnego
projektu `verum test`:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Konfiguracja {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Zbudujemy drobną bibliotekę do manipulacji tekstem: `reverse`, `is_palindrome`, `title_case`. Zastąp zawartość `src/lib.vr` następującym kodem:

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Zwróć uwagę na subtelny błąd ukryty w `title_case`: próbowaliśmy pominąć zamianę na wielką literę znaków, które już są wielkimi literami, co kieruje je do gałęzi `else` i zamiast tego zamienia je na małe litery. W kroku 4 testowanie oparte na własnościach (PBT) automatycznie go znajdzie i zredukuje przypadek testowy.

Usuń wygenerowany plik `tests/lib_test.vr` przed dodaniem naszych plików testowych.

## Krok 1 — pierwszy test `@test` {#step-1-the-first-test}

Utwórz plik `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Uruchom go:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Dwie rzeczy, o których warto wiedzieć:

- Program uruchamiający testy znalazł `reverse_hello` dzięki atrybutowi `@test` i nadał mu nazwę `reverse::reverse_hello` (`plik::funkcja`).
- Domyślny poziom AOT kompiluje natywny plik binarny dla każdego pliku testowego. Aby uzyskać szybką pętlę zwrotną podczas pracy lokalnej, użyj flagi `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Krok 2 — wiele przypadków za pomocą `@test_case` {#step-2-many-cases-with-testcase}

Moglibyśmy napisać `reverse_world`, `reverse_empty`, … jako osobne funkcje. Lepiej jednak nałożyć wiele atrybutów `@test_case` na jedną funkcję i pozwolić programowi uruchamiającemu rozwinąć je w osobne testy.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Każdy przypadek otrzymuje własną nazwę testu:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Jeśli wiersz 3 zawiedzie, zobaczysz `reverse::reverse_table[3] ... FAILED` — nie musisz analizować komunikatu błędu, aby wiedzieć, który wiersz nie przeszedł. Porównaj to z antywzorcem jednej dużej pętli `for`: pierwsze niepowodzenie przerywa pętlę i ukrywa wszystkie kolejne wiersze.

Filtrowanie pojedynczego wiersza działa z dokładnym porównaniem nazwy:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Krok 3 — pierwszy test własności {#step-3-the-first-property-test}

Zauważamy, że `reverse(reverse(x)) == x` zachodzi *dla każdego tekstu (`Text`)*. To jest własność — pozwól środowisku testowemu generować losowe dane wejściowe (domyślnie 256 przypadków, konfigurowane przez `[test].proptest_cases` w `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

Środowisko testowe generuje losowe łańcuchy za pomocą generatora `Text` (zarówno drukowalne znaki ASCII, jak i wielobajtowe punkty kodowe Unicode).

Jeśli chcesz dokładniejszej eksploracji:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Krok 4 — znalezienie błędu za pomocą PBT {#step-4-find-a-bug-with-pbt}

Teraz przetestujmy `is_palindrome` i `title_case`. Utwórz `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Uruchom:

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Środowisko testowe:

1. Losowało łańcuchy znaków, aż jeden z nich złamał własność (iteracja 4).
2. Zredukowało 16-znakowe nieudane wejście do pojedynczego znaku `("c")`.
3. Zapisało ziarno losowania (`seed`) w `target/test/pbt-regressions.json`.
4. Wypisało jednolinijkowe polecenie odtworzenia błędu.

Podejrzyj zapisane ziarno:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Zatwierdź ten plik w repozytorium. Od teraz każde uruchomienie CI **najpierw odtworzy to ziarno**; jeśli błąd kiedykolwiek powróci, zestaw testów natychmiast go wychwyci.

## Krok 5 — naprawa błędu i automatyczne czyszczenie bazy regresji {#step-5-fix-the-bug-watch-the-db-prune}

Zredukowane wejście `("c")` od razu ujawnia usterkę: pierwsze przejście zamienia `"c"` na `"C"`, a w drugim przejściu warunek `start_of_word && !c.is_uppercase()` daje `false`, więc gałąź `else` zamienia `"C"` z powrotem na `"c"`. Napraw `title_case` w `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Uruchom ponownie:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Ziarno z bazy regresji zostało odtworzone jako pierwsze (wciąż przypięte do nieudanego ziarna), poprawka przeszła test, a wpis został **automatycznie usunięty**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

Baza przechowuje wyłącznie *aktualnie zawodzące* ziarna. Naprawy błędów nie wymagają żadnej ręcznej obsługi bazy.

## Krok 6 — ograniczone generatory sterowane typami uściślającymi {#step-6-bounded-refinement-driven-generators}

Dodaj test z ograniczeniem długości:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

To już jest bardzo zwięzłe. Załóżmy jednak, że chcesz przetestować funkcję, która *wymaga* małych danych wejściowych. Typy uściślające zasilają generator:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Ręcznie dostrojona dla małych wartości n; granice sprawdzane przez typ.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Generator odczytuje `Int{ it >= 1 && it <= 64 }` i generuje wartości z tego przedziału; reduktor również pozostaje w tym zakresie. Zero zbędnego kodu szablonowego.

## Krok 7 — utrwalenie regresji za pomocą `seed` {#step-7-locking-down-a-regression-with-seed}

Załóżmy, że błąd w `title_case` powrócił podczas refaktoryzacji. Po naprawieniu chcesz na stałe zaszyć w zestawie testów *dokładne* historyczne ziarno:

```verum
// Test regresji — wielkie litery na początku słów w title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Gdy ustawiono `seed`, środowisko testowe uruchamia *dokładnie jedną iterację* na tym ziarnie. W praktyce działa to jak `@test` z udokumentowanym historycznym wejściem.

## Krok 8 — świadomy wybór poziomu wykonania {#step-8-pick-a-tier-on-purpose}

Domyślnym poziomem jest AOT. Użyj `--interp` do szybkiej informacji zwrotnej podczas programowania, a `--aot` do kompilacji uruchamianej w CI:

```bash
verum test --interp                       # cykl programistyczny
verum test --interp --filter title_case   # skupienie na jednym obszarze
verum test --aot                          # weryfikacja przed scaleniem
verum test --aot --coverage               # instrumentacja liczników wejść na poziomie funkcji
```

`--coverage` instrumentuje binaria testów AOT licznikami wejść dla każdej
funkcji i raportuje liczbę zinstrumentowanych funkcji (eksport do formatów
zewnętrznych, takich jak `.profraw` / `llvm-cov`, nie jest jeszcze
zaimplementowany). Testy własności **zawsze** uruchamiają się w interpreterze,
niezależnie od `--tier` — zobacz
**[Narzędzia → Testowanie własności](/pl/docs/tooling/property-testing#how-a-property-is-run)**.

## Krok 9 — integracja z CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Dla skanowania kodu (niepowodzenia pojawiają się bezpośrednio w diffach PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Dla infrastruktury obsługującej TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Nie zapomnij zatwierdzić pliku `target/test/pbt-regressions.json` w repozytorium — to niewielki plik JSON, który na stałe utrwala każde historyczne niepowodzenie PBT w zestawie testów.

## Krok 10 — napisanie benchmarku {#step-10-write-a-benchmark}

Aby zmierzyć koszt `reverse`, uruchom funkcję wielokrotnie na tych samych danych wejściowych i porównaj wyniki między zmianami. `verum bench` wywołuje wielokrotnie każdą bezargumentową funkcję `@bench` w fazach rozgrzewki i pomiaru:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Zapisz punkt odniesienia przed optymalizacją:

```bash
verum bench --aot --save-baseline pre-opt
```

Po wprowadzeniu zmiany porównaj z punktem odniesienia:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Środowisko benchmarkowe zgłasza regresję tylko wtedy, gdy zmiana przekracza 5 % ORAZ 95 % przedziały ufności bieżącego wyniku i punktu odniesienia nie zachodzą na siebie — muszą być spełnione oba warunki, dzięki czemu pojedyncze zaszumione uruchomienia nie wywołują fałszywych alarmów.

## Krok 11 — debugowanie konkretnego niepowodzenia {#step-11-debugging-a-specific-failure}

Ziarno wypisywane przy każdym niepowodzeniu pozwala zdebugować problem jednym poleceniem:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Przejdź krok dalej z interaktywnym interpreterem — wypisz wartości pośrednie, zawęź problem:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // pojedyncza iteracja -> bezpieczne wypisywanie
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` pozwala, aby komunikaty `print` trafiły do Twojego terminala.

## Krok 12 — podsumowanie najważniejszych poleceń {#step-12-summary-of-muscle-memory}

| Zadanie | Polecenie |
|---------|-----------|
| Szybka lokalna informacja zwrotna | `verum test --interp` |
| Tylko jeden test | `verum test --interp --filter foo` |
| Odtworzenie pojedynczego błędu testu własności | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Przed scaleniem | `verum test --aot` |
| Wypisanie wykrytych testów | `verum test --list` |
| Uruchomienie tylko ignorowanych | `verum test --ignored` |
| Wszystkie, włącznie z ignorowanymi | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Pokrycie kodu | `verum test --aot --coverage` |
| Zapisanie punktu odniesienia benchmarku | `verum bench --aot --save-baseline main` |
| Porównanie z punktem odniesienia | `verum bench --aot --baseline main` |

## Co dalej {#what-next}

- **[Narzędzia → Testowanie](/pl/docs/tooling/testing)** — pełna dokumentacja referencyjna.
- **[Narzędzia → Testowanie własności](/pl/docs/tooling/property-testing)** — szczegółowe omówienie generatorów i reduktorów.
- **[Przewodniki → Dobre praktyki testowania](/pl/docs/guides/testing-best-practices)** — konwencje projektowe i antywzorce.
- **[Dokumentacja → Polecenia CLI](/pl/docs/reference/cli-commands#verum-test)** — wszystkie flagi.
- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry#testing)** — wszystkie atrybuty.
