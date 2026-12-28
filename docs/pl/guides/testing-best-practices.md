---
sidebar_position: 7
title: Najlepsze praktyki testowania
description: "Dokumentacja Verum: Najlepsze praktyki testowania."
locale: "pl"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/pl/docs/guides/testing-best-practices"
---

# Najlepsze praktyki testowania {#testing-best-practices}

Kompleksowy przewodnik po pisaniu łatwych w utrzymaniu, szybkich i *wiarygodnych*
zestawów testów w Verum. Każde zawarte tu zalecenie jest zgodne z programem
uruchomieniowym testów — wszystkie atrybuty, asercje i flagi CLI pokazane
w przykładach są obsługiwane przez `verum test` i `verum bench`.

:::tip{title="Oparte na programie uruchomieniowym testów verum"}
Wszystkie wywołania asercji, atrybuty i flagi CLI przedstawione poniżej odpowiadają
implementacji programu uruchomieniowego w plikach `test.rs`, `property.rs` i `bench.rs`
wraz z `core/base/panic.vr`. Mocki oparte na kontekstach wykorzystują standardowe
wiązania `provide` z fałszywymi implementacjami zdefiniowanymi przez użytkownika.
:::

Aby zapoznać się z interfejsem użytkownika (polecenia, formaty wyjściowe, baza regresji),
zobacz **[Narzędzia → Testowanie](/pl/docs/tooling/testing)** oraz **[Narzędzia →
Testowanie własnościowe](/pl/docs/tooling/property-testing)**. Ta strona poświęcona jest
temu, *jak dobrze z nich korzystać*.

## Szybki start {#quick-start}

Utrzymuj testy jednostkowe deterministyczne i oparte na tabelach przypadków
za pomocą wbudowanych w Verum funkcji `assert_eq` oraz `assert_ne`:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## W skrócie {#tl-dr}

1. Domyślnie wybieraj `@property` zamiast `@test`, gdy funkcja przyjmuje
   typowane argumenty — generatory sterowane typami uściślającymi dają darmowe pokrycie.
2. Jedna asercja na ścieżkę testową; pozwól raportowaniu per test w środowisku
   uruchomieniowym wskazać, która ścieżka zawiodła.
3. Oznaczaj wolne testy za pomocą `@ignore("…")`, zamiast je
   zakomentowywać — flaga `--include-ignored` pozwala nadal je uruchamiać.
4. Używaj `@test_case` do testów tabelarycznych; unikaj pętli `for`
   wewnątrz jednego testu — przyrostek `[N]` daje precyzyjne adresy błędów.
5. Porównania liczb zmiennoprzecinkowych zabezpieczaj przez `assert_approx_eq`. Zawsze.
6. Zatwierdzaj plik `target/test/pbt-regressions.json` w repozytorium — utrwala on
   niestabilne przypadki (flakes), a CI chroni przed każdym z nich w przyszłości.
7. Domyślnym poziomem jest AOT nie bez powodu; `--interp` służy do szybkiej
   iteracji lokalnej, a `--aot` do kompilacji, którą uruchomi użytkownik.
8. W CI wybieraj `--format junit`; tryb pretty/terse jest dla ludzi. JSON
   przydaje się, gdy budujesz własny panel raportowy.

## Nazewnictwo, układ, zakres {#naming-layout-scope}

### Gdzie znajdują się pliki {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # kod produkcyjny
├── tests/
│   ├── arith.vr         # jeden plik .vr na spójny obszar
│   ├── parser.vr
│   └── fixtures/        # pliki wzorcowe (golden files), migawki, dane JSON
└── verum.toml
```

Polecenie `verum test` przeszukuje rekurencyjnie katalog `tests/*.vr`. Każdy plik
jest parsowany i kompilowany niezależnie. Nazwa bazowa pliku staje się etykietą
modułu w wynikach testów: `tests/arith.vr` → `arith::test_name`.

### Nazewnictwo testów {#naming-tests}

Wybieraj nazwy, które brzmią jak twierdzenia *o systemie*, a nie polecenia
*dla programu uruchomieniowego testów*:

```verum
// dobrze — brzmi jak stwierdzenie faktu
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// unikaj — powtarza oczywistość
@test fn test_list() { … }
@test fn check_thing() { … }
```

Grupuj powiązane twierdzenia w jednym pliku. Pojedyncza nazwa testu ukryta
w morzu niepowiązanych testów jest później trudna do znalezienia.

### Jeden obszar tematyczny na plik {#one-concern-per-file}

Jeśli plik `tests/parser.vr` rozrośnie się powyżej ~20 testów obejmujących rozłączne
zagadnienia (np. lekser + parser + porównywanie AST), podziel go. Program uruchomieniowy
kompiluje z ziarnistością do pliku; mniejsze pliki pozwalają na szybsze iteracje po zmianach.

## Asercje — wybierz właściwą {#assertions-pick-the-right-one}

| Sytuacja | Asercja |
|----------|---------|
| Predykat logiczny | `assert(cond, "msg")` |
| Równość dla typów `Eq` | `assert_eq(left, right)` |
| Nierówność | `assert_ne(a, b)` |
| Porównanie zmiennoprzecinkowe | `assert_approx_eq(a, b, tol)` |
| Sprawdzenie zakresu | `assert_between(v, lo, hi)` |
| Lista posortowana rosnąco | `assert_is_sorted(&xs)` |
| Przynależność do kolekcji | `assert_contains(&xs, &needle)` |
| Oczekiwanie na panikę | `catch_unwind(\|\| risky())` (z `core.base.panic`) |
| Sukces dla Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Błąd dla Optional/Result | `assert_none`, `assert_err` |

Trzeci literał tekstowy w `assert_eq` lub `assert_ne` dodaje do błędu komunikat specyficzny dla testu.

### Porównywanie liczb zmiennoprzecinkowych — błąd, którego nigdy nie warto popełniać {#float-comparison-the-one-bug-to-never-write}

```verum
// Źle. 0.1 + 0.2 != 0.3 w standardzie IEEE 754. Ten test zawodzi na prawdziwych CPU.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Dobrze.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Domyślna tolerancja to `1e-9`; zawężaj ją lub poszerzaj w poszczególnych testach
w zależności od oczekiwanego błędu operacji.

### Własne komunikaty — powiedz co jest nie tak, a nie co zawiodło {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// szum — makro asercji i tak informuje mnie, że X != Y
assert_eq(a, b, "values not equal");

// sygnał — teraz wiem, dlaczego mogło do tego dojść
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` kontra `@property` — drzewo decyzyjne {#test-vs-property-a-decision-tree}

```
Czy funkcja przyjmuje typowane parametry, które mapują się na generatory PBT
(Bool, Int, uściślony Int, Float, Text, Maybe, Result, List, Ordering, krotki)?
├── Tak
│   ├── Czy własność brzmi „dla WSZYSTKICH wejść z dziedziny X zachodzi P”?  →  @property
│   ├── Tylko kilka konkretnych przypadków?                                →  @test_case (parametryzacja)
│   └── Pojedynczy ręcznie dobrany przypadek?                              →  @test
└── Nie (mutuje stan, zależy od I/O, async, własny typ nieobsługiwany przez PBT)
    └── @test
```

**Przykłady:**

```verum
// twierdzenie o wszystkich liczbach całkowitych — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// ręcznie dobrane przypadki brzegowe — @test_case przyjmuje literały skalarne (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 zawija się do Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// mutacja stanu, brak parametrów — zwykły @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Testy własnościowe — projektowanie pod kątem redukcji (shrinking) {#property-tests-designing-for-shrinking}

Środowisko uruchomieniowe redukuje każdy kontrprzykład do minimum. Aby uzyskiwać
użyteczne redukcje, pisz własności tak, aby **mniejsze błędne dane wejściowe nadal
były poprawne**:

```verum
// Dobrze — każdy Int jest poprawnym wejściem, redukcja działa swobodnie.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Źle — własność działa tylko dla niepustych list; reduktor nie może zredukować
// xs do [] z powodu wczesnego powrotu, więc błędy zatrzymują się na losowej
// długości wylosowanej przez RNG, a nie na minimalnym błędnym przypadku.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Dobrze — zbuduj niepustą listę z osobnego pierwszego elementu i ogona,
// aby każde wygenerowane wejście było poprawne, a `tail` swobodnie redukowało się do [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

W razie wątpliwości uruchom `verum test --filter your_prop` dwukrotnie i sprawdź
ziarna (seeds) w bazie regresji. Jeśli kolejne niepowodzenia redukują się do tej
samej minimalnej wartości, własność jest poprawnie sformułowana.

### Dobór `runs` oraz `seed` {#picking-runs-and-seed}

```verum
// Domyślnie — uruchamia `[test].proptest_cases` (domyślnie 256).
@property fn fast(x: Int) { … }
```

Skonfiguruj liczbę przypadków oraz ziarno deterministycznego powtarzania w pliku
`verum.toml` (`[test].proptest_cases` oraz `[test].property_seed = "0x..."`) albo
przez nadpisania CLI (`-Z test.proptest_cases=10000`,
`-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Nazwane argumenty dla pojedynczych testów, takie jak `@property(runs = ...)` lub
`@property(seed = ...)`, nie są obecnie parsowane przez moduł obsługi argumentów
atrybutów i są ignorowane w czasie wykonania.)

## `@test_case` — dobrze zrobione testy tabelaryczne {#testcase-table-driven-tests-done-right}

Każde wywołanie `@test_case` generuje jeden test `name[N]`. Program uruchomieniowy
raportuje każdy niezależnie — błędy wskazują dokładny wiersz.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — licz znaki, nie bajty
@test_case("a\u{0301}", 2)      // złożony: a + łączący akcent
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Wynik:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← wiersz ze znakiem złożonym
```

**Antywzorzec: pętla `for` wewnątrz jednego testu:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Pierwszy błąd przerywa pętlę; nie dowiesz się o kolejnych wierszach, dopóki nie
naprawisz pierwszego. Dzięki `@test_case` każdy wiersz wykonuje się niezależnie
i od razu widzisz pełny obraz awarii.

## Ignorowanie testów — zostaw ślad w dokumentacji {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Uruchom wszystkie testy łącznie z ignorowanymi:
```bash
verum test --include-ignored
```

Uruchom *wyłącznie* ignorowane (np. podczas przeglądu niestabilnych testów):
```bash
verum test --ignored
```

Argument `reason` jest opcjonalnym opisem; zawsze go podawaj, aby pominięte
testy dokumentowały same siebie.

## Filtrowanie, dokładne dopasowanie i wykluczenia `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# dopasowanie podciągu — szybkie i szerokie
verum test --filter parser

# dokładne dopasowanie — gdy zwykły filtr obejmuje za dużo
verum test --filter "parser::handles_empty_input" --exact

# filtr negatywny — wyklucz coś, co zbyt ochoczo pasuje do podciągu.
# Można podawać wielokrotnie.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Logika filtrowania:
1. `--filter` zachowuje każdą nazwę zawierającą dany ciąg (lub pasującą dokładnie przy `--exact`).
2. `--skip <PAT>` usuwa każdą pozostałą nazwę zawierającą `PAT`.
3. `--ignored` / `--include-ignored` dodatkowo zawężają aktywny zbiór.

## Wybór poziomu wykonania — kiedy którego użyć {#tier-choice-when-to-use-which}

`verum test --interp` (Poziom 0):

| Do czego używać | Do czego nie używać |
|-----------------|---------------------|
| Szybka pętla iteracyjna podczas programowania | Testy integracyjne uruchamiające podprocesy |
| Odtwarzanie błędu `@property` z pełną diagnostyką | Instrumentacja pokrycia (`--coverage` dotyczy kompilacji AOT) |
| Testy intensywnie korzystające z prymitywów FFI | Końcowa weryfikacja przed scaleniem zmian |

`verum test --aot` (Poziom 1, domyślny):

| Do czego używać | Do czego nie używać |
|-----------------|---------------------|
| Bramki CI i walidacja samodzielnego SDK | Szybka informacja zwrotna lokalnie (rozgrzewka LLVM jest odczuwalna) |
| Natywna walidacja zgodna z wydaniem produkcyjnym | Odtwarzanie pojedynczego testu podczas debugowania |
| Asercje rzeczywistej wydajności | Interaktywna pętla edycji kodu |

Gdy AOT i interpreter dają różne wyniki, ta rozbieżność *sama w sobie jest błędem*.
Zgłoś problem.

## Równoległość testów {#test-parallelism}

W pliku `verum.toml`:

```toml
[test]
parallel     = true        # domyślnie: true (ustaw false, aby wykonywać sekwencyjnie)
timeout_secs = 60          # domyślnie: 60; 0 = brak limitu czasu na test
```

Nadpisanie liczby wątków z poziomu CLI, gdy `parallel = true` (domyślnie `--aot`
używa 2 workerów, aby ograniczyć równoległe zużycie pamięci przez LLVM, natomiast
`--interp` używa liczby rdzeni CPU hosta):

```bash
verum test --test-threads 4    # limit do 4 workerów
verum test --test-threads 1    # wykonanie sekwencyjne mimo [test].parallel
```

Wykonanie równoległe jest włączone domyślnie (`parallel = true`), więc testy
nie powinny współdzielić mutowalnego stanu globalnego. Jeśli zestaw testów
polega na współdzielonym stanie zewnętrznym, ustaw `parallel = false` w
`verum.toml` (lub przekaż `--test-threads 1`) i udokumentuj powód, aby podczas
diagnostyki można było od razu wykluczyć współbieżność.

### Testy asynchroniczne {#async-tests}

Zwróć uwagę, że wygenerowana przez `verum test` otoczka uruchomieniowa wywołuje
każdą funkcję `@test` synchronicznie (`public fn {runner}() -> Int { {name}(); 0 }`),
dlatego steruj logiką asynchroniczną jawnie przez synchroniczną funkcję
opakowującą lub lokalny egzekutor środowiska uruchomieniowego zamiast oczekiwać,
że `@test` automatycznie odpyta zwykłą funkcję `async fn`, i jawnie sprawdzaj
wartości `Result` asercjami (test `@test` zwracający `()` nie może propagować
błędów za pomocą `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Potrzebujesz fałszywego zegara lub kontekstu wyłącznie testowego? Zobacz
**[Poradnik → Wzorce odporności](/pl/docs/cookbook/resilience)**, aby poznać
wzorce testów z fałszywym zegarem.

## Integracja z CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Dla Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### Klasyczne systemy CI obsługujące TAP (Jenkins, BuildKite itp.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Własne panele raportowe (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Schemat JSON jest stabilny i zgodny z `verum-pbt-regressions/v1` dla bazy
regresji oraz analogicznym schematem wyników benchmarków. Porównuj wyniki między
uruchomieniami w CI, aby wychwytywać regresje, zanim trafią do głównej gałęzi.

## Pokrycie kodu {#coverage}

```bash
verum test --aot --coverage
```

Flaga `--coverage` instrumentuje binaria testowe AOT tablicą liczników wejść dla
każdej funkcji i raportuje, ile funkcji zostało zinstrumentowanych. Eksport tych
liczników do zewnętrznych formatów profili (takich jak `.profraw` / `llvm-cov`)
nie jest jeszcze zaimplementowany; dokładny zakres opisano w
**[Narzędzia → Testowanie (Pokrycie)](/pl/docs/tooling/testing#coverage)**.

### Co warto śledzić {#what-to-track}

Oceniając rzetelność testów, priorytetowo traktuj **pokrycie gałęzi
(branch coverage)** zamiast surowego pokrycia linii: gałąź `match` z jedną
instrukcją może zostać pokryta jednym wejściem, wciąż ukrywając nieprzetestowane
odgałęzienie. W projektach świadomych weryfikacji łącz testowanie gałęzi
z kontraktami uściślającymi oraz generatorami `@property`.

## Benchmarki — kiedy, co i jak {#benchmarking-when-what-how}

### Kiedy napisać `@bench` {#when-to-write-a-bench}

- Funkcja jest gorącą ścieżką — widnieje na wykresie płomieniowym `--profile`
  lub stanowi mierzalny odsetek czasu wykonania istotnego benchmarku.
- Funkcja ma znaną, wolniejszą alternatywę, którą chcesz wyraźnie prześcignąć
  (np. „konkatenacja tekstów jest 5× wolniejsza niż Builder”).
- Zabezpieczasz konkretną gorącą ścieżkę przed regresjami za pomocą sprawdzenia
  punktu odniesienia (baseline) w CI.

### Kiedy NIE pisać `@bench` {#when-not-to-write-a-bench}

- Funkcja nie jest punktem zapalnym wydajności. Wysiłek na benchmark = szum.
- Wariancja jest na tyle wysoka, że przedział ufności ±CI95 w podsumowaniu jest
  szerszy niż regresja, którą chcesz wykryć. Najpierw obniż wariancję.
- Funkcja wykonuje operacje I/O lub wywołania systemowe — zdominują one wszystko,
  co mierzymy w ciele funkcji. Mikrobenchmarki stosuj do czystych obliczeń.

### Konwencje {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // zamortyzuj narzut pojedynczej iteracji

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Dobierz `ITERS` tak, aby pojedyncze wywołanie `@bench` trwało około 1–10 ms.
Zbyt krótki czas powoduje dominację szumu zegara; zbyt długi spowalnia szybki
cykl edycja–pomiar.

Dla benchmarków w trybie interpretera (`--interp`) środowisko uruchomieniowe
wyłącza limit 100M instrukcji VBC — zobacz **[Narzędzia → Testowanie
własnościowe](/pl/docs/tooling/property-testing#gotchas)**.

### Punkty odniesienia (baselines) {#baselines}

```bash
# Zapisz punkt odniesienia, z którym każdy może porównywać wyniki
verum bench --aot --save-baseline main

# Po wprowadzeniu zmiany porównaj z zapisanym punktem odniesienia (czytelne dla człowieka
# porównanie; zwróć uwagę, że `--format json` pomija dane porównania z punktem
# odniesienia, a `BenchResult` nie zawiera pola `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Test istotności: regresja jest zgłaszana wyłącznie wtedy, gdy (a) mediana
przesunęła się o więcej niż próg szumu ORAZ (b) przedziały ufności 95% dla
bieżącego wyniku i punktu odniesienia nie zachodzą na siebie. Oba warunki muszą
być spełnione.

## Praca z bazą regresji {#regression-db-workflow}

Zatwierdź plik `target/test/pbt-regressions.json` w repozytorium (to mały,
stabilny plik JSON). Uruchomienie CI na świeżym klonie najpierw powtarza każde
historyczne ziarno zakończone błędem, **zanim** wylosuje nowe — Twój zestaw
testów *pamięta* o dawnych błędach.

Gdy ziarno z bazy regresji przechodzi pomyślnie (ponieważ błąd został naprawiony),
wpis jest automatycznie usuwany. Naprawa błędu = jeden wiersz mniej w bazie, bez
ręcznego utrzymania.

Jeśli po refaktoryzacji baza stała się nieporęczna:
```bash
rm target/test/pbt-regressions.json   # usuń; wygeneruje się na nowo przy kolejnym błędzie
```

## Mocki i fałszywe implementacje {#mocks-and-fakes}

System kontekstów w Verum obsługuje wstrzykiwanie zależności bezpośrednio.
Zdefiniuj fałszywą implementację kontekstu i zwiąż ją na czas trwania testu
za pomocą `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// kod produkcyjny
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// test
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Blok z zakresem `provide Database = fake { ... }` wiąże fałszywy kontekst na czas
swojego ciała i przywraca zewnętrznego dostawcę po wyjściu. Stosuj ten wzorzec
do deterministycznych testów wykorzystujących `using [Logger]`, `using [Clock]`,
`using [Random]` i podobne konteksty.

## Typowe antywzorce {#common-anti-patterns}

### Test = kod produkcyjny poprzetykany `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// ŹLE — sprzężenie: takie wierne przepisanie kodu produkcyjnego nie wykryje
// tej samej klasy błędów, którą ma kod produkcyjny.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Test musi być *niezależny* od kodu produkcyjnego. Testuj względem **modelu** —
wolniejszej, lecz oczywistej implementacji referencyjnej, ręcznie wyliczonej wartości
oczekiwanej lub niezmiennika matematycznego. Jeśli implementujesz logikę produkcyjną
wewnątrz testu, to w rzeczywistości nie testujesz.

### Używanie `sleep` w testach {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Wywołanie `sleep` to ukryty wyścig (race condition) zależny od bieżącego obciążenia
Twojej maszyny. Doprowadź system do znanego stanu (prymityw synchronizacji,
pętla odpytująca z limitem czasu, fałszywy zegar) i sprawdź ten stan.

### Wyłączanie niestabilnego testu przez usunięcie {#disabling-a-flaky-test-by-deletion}

Taki test to kanarek w kopalni. Nie zabijaj go. `@ignore("requires external
platform fixture")` sprawia, że problem pozostaje widoczny w `--list` oraz w
uruchomieniach `--include-ignored` bez blokowania CI. A potem *napraw błąd*.

### Ukrywanie logiki w funkcji pomocniczej testu {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 lines of setup */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Funkcje pomocnicze są w porządku; funkcje pomocnicze ukrywające rozgałęzienia logiki
przed ciałem testu już nie. Jeśli `make_request` ma własne drzewo decyzyjne,
powyższe testy testują funkcję pomocniczą, a nie Twój system.

## Wskazówki wydajnościowe dla samego zestawu testów {#performance-tips-for-the-test-suite-itself}

- **Kompiluj każdy plik testowy raz.** Program uruchomieniowy robi to automatycznie;
  nie używaj `mount` na ogromnych drzewach przechodnich tylko po to, by wywołać
  jedną funkcję pomocniczą.
- **Asercje wyłącznie dla `--release`** należą do `@cfg(debug_assertions)`,
  a nie do testów. Utrzymuj szybkie testy w trybie deweloperskim.
- **Duże dane testowe** trzymaj w `tests/fixtures/` i wczytuj przez
  `fs.read_to_string`. Nie wklejaj 10-tysięcznowierszowego literału JSON do
  pliku testowego — parser płaci za niego przy każdej rekompilacji.
- **Grupuj powiązane testy**, aby plik miał niewielką liczbę importów.
  20 testów współdzielących jeden zamontowany moduł kompiluje się szybciej niż
  20 plików, z których każdy montuje własną kopię.
- **Dobieraj odpowiednią wartość `[test].proptest_cases`.** Domyślne 256
  przypadków jest szybkie w pętli deweloperskiej; dla nocnych przebiegów CI
  zwiększ je flagą `-Z test.proptest_cases=10000`.

## Zobacz także {#see-also}

- **[Narzędzia → Testowanie](/pl/docs/tooling/testing)** — dokumentacja flag.
- **[Narzędzia → Testowanie własnościowe](/pl/docs/tooling/property-testing)** — dogłębne omówienie PBT.
- **[Dokumentacja → Polecenia CLI](/pl/docs/reference/cli-commands#verum-test)** — wszystkie flagi.
- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry#testing)** — wszystkie atrybuty.
- **[Dokumentacja → verum.toml](/pl/docs/reference/verum-toml)** — schemat `[test]`.
- **[Migracja z Rusta → testowanie](/pl/docs/migrating/from-rust#testing)** — ściągawka `cargo test` ↔ `verum test`.