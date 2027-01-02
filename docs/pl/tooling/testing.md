---
sidebar_position: 8
title: Testowanie
description: "Dokumentacja języka Verum: Testowanie."
locale: "pl"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/pl/docs/tooling/testing"
---

# Testowanie w języku Verum {#testing-in-verum}

Mechanizmy testowania języka Verum są wbudowane w plik binarny `verum`. Nie ma
osobnego narzędzia uruchamiającego testy do zainstalowania, pliku konfiguracyjnego
do wstępnego utworzenia ani podziału na narzędzia w rodzaju `cargo test` vs
`nextest` vs `proptest` vs `insta` vs `criterion` vs `tap-junit` — każdy styl
testowania potrzebny w produkcyjnej bazie kodu jest dostępny z poziomu jednego
polecenia.

Każdy przykład na tej stronie wykorzystuje standardowe atrybuty, asercje
biblioteki standardowej oraz flagi wiersza poleceń akceptowane przez `verum test`
i `verum bench`. W stosownych miejscach poszczególne sekcje odsyłają do
bardziej szczegółowej dokumentacji.

```bash
verum test                    # uruchom wszystkie @test, @property, @test_case
verum test --interp           # to samo, ale w interpreterze Poziomu 0
verum test --list             # nie uruchamiaj, wypisz tylko wykryte testy
verum test --format junit     # wygeneruj JUnit XML dla CI
verum bench                   # uruchom wszystkie @bench z próbkowaniem ograniczonym czasowo
```

## Szybki start {#quick-start}

Sprawdź zachowanie brzegowe za pomocą wbudowanych w Verum funkcji `assert_eq` oraz `assert_ne`
(bez przyrostka makra `!`), zanim zorganizujesz przypadki pod `@test`:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Wybór stylu testowania lub weryfikacji {#choosing-a-testing-style}

| Mechanizm | Zakres | Kiedy używać |
|---|---|---|
| `@test` | Konkretny przykład / test regresyjny | Konkretne scenariusze, przypadki brzegowe, przepływy integracyjne w katalogu `tests/` |
| `@test_case(...)` | Tabela parametryzowana | Uruchamianie jednego ciała asercji dla wybranych wierszy wejście/wyjście |
| `@property` | Losowy (domyślnie `256` przypadków + upraszczanie) | Prawa algebraiczne, testy tam-i-z-powrotem (round-trip), niezmienniki dla szerokich dziedzin wejściowych |
| `@bench` | Próbkowanie statystyczne z budżetem czasu | Śledzenie wydajności i porównania z punktem odniesienia przez `verum bench` |
| `verum verify` | Wyczerpujący dowód SMT | Gwarancje matematyczne (`requires`, `ensures`, typy uściślające) dla *wszystkich* danych wejściowych |

## Wykrywanie testów {#discovery}

Tylko dla pakietu o nazwie `core` w katalogu `core/` zawierającym plik `mod.vr` wyszukiwanie obejmuje też `../core-tests/`.

Polecenie `verum test` przeszukuje rekurencyjnie `tests/*.vr` i `core-tests/*.vr` i zbiera:

| Atrybut | Co tworzy |
|---------|-----------|
| `@test fn f() { … }` | jeden wpis testowy o nazwie `modulename::f` |
| `@property fn f(args…) { … }` | jeden wpis **testu opartego na własnościach** — środowisko uruchomieniowe dostarcza losowe dane wejściowe i upraszcza (shrink) je w razie porażki |
| `@test_case(args…)` na jednej funkcji | N wpisów: `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | wpis jest obecny, ale domyślnie pomijany |
| test całego pliku (plik ma `fn main()` i nie zawiera `@test`, `@test_case` ani `@property`) | jeden wpis nazwany od nazwy pliku |

Jeśli element testowy w `tests/` zawiera pakiet z własnym plikiem `Verum.toml`
lub `verum.toml`, mechanizm wykrywania pomija katalog budowania `target/` tego
pakietu. Nadal można używać `tests/target/` dla zwykłych źródeł testowych, gdy
katalog `tests/` nie ma manifestu pakietu.

Narzędzie uruchomieniowe analizuje składniowo każdy plik i oblicza `@cfg` przed
wypisaniem listy lub uruchomieniem testów. Tryb testowy włącza `@cfg(test)`.
Lista `[features].default` z manifestu dostarcza włączone funkcje (features).
Wyłączony test nie pozostawia żadnego wpisu, nawet gdy ten sam plik definiuje
pomocniczą funkcję `main`. Jeśli wszystkie testy są wyłączone, zestaw JSON
oraz podsumowanie zgłaszają zero testów.

Interpreter kompiluje każdy plik testowy osobno. Dwa pliki w `tests/` lub
`core-tests/` mogą definiować `main` oraz prywatne funkcje pomocnicze o tych
samych nazwach. Uruchomienie skryptu w katalogu głównym pakietu nie ładuje tych
katalogów testowych jako modułów aplikacji. Katalog taki jak `src/tests/` nadal
należy do aplikacji.

Dla deklaracji współdzielonych z testami należy używać `src/lib.vr`. W pakiecie
posiadającym jedynie `src/main.vr` jako punkt wejścia źródeł plik testowy
definiujący własne `main` działa niezależnie od punktu wejścia aplikacji. Plik
testowy bez funkcji `main` może korzystać z deklaracji pochodzących z punktu
wejścia aplikacji.

Błędy składni i niepoprawne warunki `@cfg` przerywają wykrywanie testów.
Komunikat wskazuje wiersz i kolumnę w pliku analizowanym przez narzędzie
uruchomieniowe. Brakujące lub niejednoznaczne ciało funkcji powoduje błąd
kompilacji w momencie uruchomienia testu. Interpreter sprawdza wybraną
deklarację w jej pliku źródłowym, również wtedy, gdy inny moduł definiuje
funkcję o tej samej nazwie.

Aby przejrzeć aktywną listę testów, uruchom jedno z poniższych poleceń.

```bash
verum test --list
verum test --list --format json     # format maszynowy
```

## Poziomy wykonania {#execution-tiers}

Podobnie jak `verum run`, narzędzie uruchamiające testy może korzystać z
interpretera VBC (kodu bajtowego Verum) albo z natywnego pliku binarnego
skompilowanego przez AOT. Dla testów zakończonych powodzeniem oba tryby
zachowują się identycznie; różnice dotyczą raportowania błędów i wydajności:

|  | Interpreter (`--interp`) | AOT (`--aot`, domyślny) |
|--|--------------------------|-------------------------|
| Sposób uruchomienia testu | kompilacja sprawdzonego kodu źródłowego → VBC | kompilacja pliku → natywny plik binarny → uruchomienie podprocesu |
| Raportowanie paniki | typ wyliczeniowy `Panic` języka Verum, pełna diagnostyka interpretera | kod wyjścia + przechwycone stdout/stderr |
| `@property` | obsługiwane (jedyny poziom wspierający PBT — wstrzykiwanie argumentów dla każdej iteracji wymaga konstruowania obiektów `Value` w tym samym procesie) | automatycznie przełącza na interpreter |
| Pokrycie kodu (`--coverage`) | nd. | instrumentacja liczników wejść dla każdej funkcji (tylko w pamięci; brak eksportu profilu na dysk) |
| Typowe użycie | szybkie iteracje lokalne, odtwarzanie niestabilnych testów | CI, walidacja wydań |

`--interp` — Po wybraniu wielu plików testowych Verum zwykle uruchamia osobny proces dla każdego pliku.

Zarówno `--interp`, jak i `--aot` działają bezpośrednio w oparciu o wbudowane w
plik binarny `verum` prekompilowane archiwum biblioteki standardowej
(`runtime.vbca` i `runtime.core_metadata`), dzięki czemu samodzielne pliki
binarne SDK wykonują testy bez konieczności posiadania sąsiedniego katalogu
źródłowego `core/`.

Uruchomienia z tym samym katalogiem stanu współdzielą dwa miejsca dla `--interp` i `--aot`. Opcja `--test-threads 1` uruchamia zestaw testów sekwencyjnie. Każde żądanie przydziału miejsca może czekać do 120 sekund. Pliki blokad domyślnie trafiają do `~/.verum/state/test-workers`. Aby zmienić katalog stanu, ustaw `VERUM_STATE_DIR` na ścieżkę bezwzględną.

Polecenie `verum test --interp` sprawdza typy i kompiluje wybrany plik testowy,
korzeń coga (`src/lib.vr` lub `src/main.vr`, jeśli istnieje) oraz importowane
przez niego sąsiednie moduły `src`. Funkcja główna może użyć sąsiedniego typu
w swojej sygnaturze, wywołać sąsiednią funkcję lub zwrócić wartość obliczoną za
pomocą `@const`. Niezgodność typów wskazuje na błędny wiersz, nawet w
sąsiedniej funkcji, której test nigdy nie wywołuje. Niepoprawny korzeń również
zatrzymuje test przed wykonaniem. Ignorowane testy wybrane za pomocą `--ignored`
lub `--include-ignored` przechodzą przez tę samą weryfikację.

Flagi wiersza poleceń są identyczne jak dla `verum run`:

```bash
verum test --interp                  # Poziom 0
verum test --aot                     # Poziom 1 (domyślny)
verum test --tier interpret          # forma długa, równoważna --interp
```

Domyślny poziom można również utrwalić w pliku `verum.toml`:

```toml
[codegen]
tier = "interpret"     # preferowany poziom w całym projekcie

[test]
parallel = true        # uruchamiaj aktywne testy w puli wątków rayon
timeout_secs = 30      # zakończ testy przekraczające ten limit
deny_warnings = true   # kompiluj z flagą -D warnings
coverage = false
```

## Filtrowanie {#filtering}

Wszystkie idiomy znane z `cargo test` / libtest:

```bash
verum test --filter my_module        # dopasowanie podciągu w nazwie
verum test --filter foo --exact      # wymagaj pełnego dopasowania
verum test --skip slow               # wyklucz po podciągu (powtarzalne)
verum test --include-ignored         # uruchom także wpisy z @ignore
verum test --ignored                 # uruchom TYLKO wpisy z @ignore
```

## Formaty wyjściowe — `verum test` {#output-formats}

Jedna flaga zmienia sposób prezentacji; narzędzie uruchomieniowe zbiera wyniki
i generuje wybraną serializację. Formaty podzielono na dwie grupy:

**Czytelne dla człowieka** (domyślny `pretty`, alternatywny `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Przeznaczone dla maszyn** — pomijają preambułę i generują pojedynczy dokument
możliwy do sparsowania:

| `--format …` | Odbiorca |
|--------------|----------|
| `json` | JSON rozdzielany nowymi liniami (NDJSON) ze zdarzeniem `suite`, nazwanym zdarzeniem `test` dla każdego wyniku oraz końcowym zdarzeniem `summary`. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 z blokami błędów YAML — klasyczne meta-runnery CI, łańcuchy narzędzi Perla, `prove` oraz większość pulpitów korporacyjnych. |
| `sarif` | SARIF 2.1.0 — przesyłanie do GitHub Code Scanning, pulpity bezpieczeństwa Azure DevOps, potoki agregacji analizy statycznej. |

Wykonany test raportuje swoje `outcome` oraz `duration_ms`. Odmowa kompilacji
ma wynik `compile-error`. Jej pole `error` zawiera powód podany przez
kompilator, w tym kody diagnostyczne źródła i komunikaty, jeśli są dostępne.
W przypadku kolidujących deklaracji wywoływalnych (na przykład gdy plik testowy
ponownie deklaruje funkcję pomocniczą zdefiniowaną już w `src/main.vr`),
zarówno `--interp`, jak i `--aot` raportują obie fizyczne lokalizacje źródłowe
`file:line:column` zarówno w wyjściu `pretty`, jak i `json`, bez ujawniania
wewnętrznych identyfikatorów funkcji.
Przechwycone `stdout` i `stderr` pojawiają się, gdy nie są puste. Izolowana
awaria AOT zawiera `exit_code` procesu testowego lub uniksowy `signal`, jeśli
są znane. Proces roboczy, który ulegnie awarii przed zwróceniem natywnego
statusu testu, raportuje własne zakończenie.

Przykład (skrócony):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Asercje {#assertions}

Z modułu `core.base.panic` — importowanego automatycznie, bez dodatkowych
formalności:

```verum
// Podstawowe
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Opcjonalne / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Dodane z myślą o testowaniu o jakości referencyjnej
assert_approx_eq(left, right, 1e-9);              // porównanie Float (tolerancja pozycyjna)
assert_between(value, lo, hi);                    // przedział domknięty
assert_is_sorted(&list);                          // porządek rosnący
assert_contains(&list, &needle);                  // przynależność
```

Każda asercja wywołuje panikę w razie niepowodzenia ze stabilnym prefiksem
komunikatu; narzędzie uruchomieniowe odczytuje wynikowe `InterpreterError.Panic`
lub kod wyjścia procesu 1 i klasyfikuje test jako zakończony niepowodzeniem.

:::caution{title="Użyj catch_unwind do asercji oczekiwanych panik"}
W testach oczekujących paniki wywołuj bezpośrednio `catch_unwind` zamiast
`assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Ciało domknięcia musi zwracać konkretny typ wyrażenia. Blok zakończony
średnikiem — `|| { something_bad(); }` — nie wiąże generycznego typu
zwracanego i zostaje odrzucony komunikatem `expected '_', found 'Unit'`; bloki
zwracające jednostkę należy kończyć jawnym `()`. Pułapki czasu wykonania, takie
jak dzielenie przez zero, przerywają wykonanie (abort) zamiast rozwijania stosu,
więc `catch_unwind` ich nie przechwytuje.
:::

## Testowanie oparte na własnościach (PBT) {#property-based-testing}

Testy własności przyjmują typowane parametry. Środowisko testowe syntetyzuje
generatory na podstawie typów parametrów (włącznie z **typami uściślającymi** —
zatem `Int{ it > 0 && it < 1024 }` jest automatycznie generowane w zadanych
granicach), domyślnie uruchamia funkcję 256 razy (`[test].proptest_cases = 256`) i redukuje (shrink) każdą
porażkę do minimalnego kontrprzykładu.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Szczegółowe omówienie znajduje się na osobnej stronie: **[Narzędzia → Testowanie
oparte na własnościach](/pl/docs/tooling/property-testing)**.

## Testy parametryzowane {#parametrised-tests}

Każdy atrybut `@test_case` dostarcza jeden wiersz argumentów. Atrybut `@test`
można pominąć. Narzędzie uruchomieniowe przypisuje każdemu wierszowi osobny
wynik, dzięki czemu nieudana asercja wskazuje dokładne dane wejściowe. Ten
przykład definiuje cztery wiersze.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Po zapisaniu pliku jako `tests/prop_cases.vr` polecenie `verum test --list`
obejmuje wpisy od `prop_cases::add_table[0]` do `prop_cases::add_table[3]`.

Należy podać jeden literał na każdy parametr pozycyjny. Dla testów `@property`
należy użyć osobnej funkcji.

- Literały całkowitoliczbowe muszą mieścić się zarówno w typie parametru, jak
  i w ewentualnym jawnym sufiksie. `Int` jest typem ze znakiem o szerokości
  64 bitów. Parametr `UInt64` może przyjąć `9223372036854775808u64`. Parametr
  `Byte` akceptuje wartości od 0 do 255.
- Literały zmiennoprzecinkowe muszą być skończone. Parametr `Float32` lub
  sufiks `f32` wymaga również skończonego wyniku w pojedynczej precyzji.
- Dla `Bool` należy używać `true` lub `false`. Parametr `Text` otrzymuje
  zawartość napisu bez otaczających cudzysłowów. Jeśli funkcja pomocnicza
  wymaga `&Text`, przyjmij `input: Text` i przekaż `&input` wewnątrz testu.

Mechanizm wykrywania odrzuca brakujące argumenty, literały spoza zakresu oraz
wyrażenia takie jak `1 + 2`. Ignorowany wiersz może pozostać poza normalnym
uruchomieniem. Narzędzie uruchomieniowe waliduje jego argumenty podczas
listowania testów, żądania wiersza po dokładnej nazwie lub wybrania go przez
`--ignored` bądź `--include-ignored`. Błędy składni nadal przerywają wykrywanie.

Oba poziomy wykonania sprawdzają typy wywołania dla każdego wybranego wiersza.
Aby uruchomić tylko trzeci wiersz z powyższego przykładu, użyj
`verum test --exact --filter 'prop_cases::add_table[2]'`. Filtrowanie ogranicza
to, które wywołania generuje narzędzie uruchomieniowe. Błędy typów w aktywnych
ciałach funkcji pliku testowego nadal mogą uniemożliwić kompilację.

## Pokrycie kodu {#coverage}

```bash
verum test --coverage
```

Instrumentuje każdy plik binarny testu AOT tablicą liczników wejść na funkcję
(`__verum_coverage_counters`) i wypisuje liczbę poinstrumentowanych funkcji.

:::caution{title="Wyłącznie liczniki w pamięci (brak eksportu profilu na dysk)"}
Flaga `--coverage` generuje wewnętrzną tablicę liczników
`__verum_coverage_counters`, która jest inkrementowana przy każdym wejściu do
funkcji w skompilowanym pliku binarnym testu AOT, jednak liczniki pozostają w
pamięci procesu i nie są zapisywane na dysk. Łańcuch narzędzi nie tworzy plików
`.profraw` ani `.profdata` dla `llvm-cov`.
:::

## Pomiary wydajności (benchmarking) {#benchmarking}

`verum bench` działa analogicznie do `verum test`: wykrywa funkcje `@bench` w
katalogach `src/`, `tests/`, `benches/`, kompiluje każdą z nich i mierzy je,
stosując konwencję próbkowania sterowanego budżetem czasowym z narzędzia Criterion.

```bash
verum bench                                            # ustawienia domyślne
verum bench --interp                                   # Poziom 0
verum bench --filter hot_path                          # filtrowanie
verum bench --warm-up-time 0.5 --measurement-time 3.0  # skróć budżety czasu
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # porównanie regresji
verum bench --format json | tee target/bench/latest.json
```

Każdy benchmark raportuje:

- **Medianę** (główny wynik), **średnią**, **odchylenie standardowe**,
  **minimum**, **MAD** (medianę odchyleń bezwzględnych).
- **95% przedział ufności metodą bootstrap** dla mediany (1 000 repróbkowań) —
  wypisywany jako `±X%`, dzięki czemu można ocenić, czy regresja jest
  rzeczywista, czy mieści się w szumie pomiarowym.
- **Progi wartości odstających Tukeya** (1,5 × IQR oraz 3 × IQR) — raportowane
  jako liczba (`N/M` stosunek wartości odstających do próbek); nie są po cichu
  odrzucane.

Punkty odniesienia (baselines) są plikami JSON w `target/bench/` i zawierają
pełny wektor próbek, dzięki czemu można przeprowadzać dowolną analizę offline.

Wykrywanie regresji wykorzystuje zarówno próg szumu, JAK I nakładanie się 95%
przedziałów ufności — główna różnica mniejsza niż próg LUB nakładające się
przedziały ufności są raportowane jako *noise*; tylko nienakładające się
zmiany przekraczające próg są oznaczane jako *slower* lub *faster*.

## Baza regresji (PBT) {#regression-database-pbt}

Gdy test `@property` zakończy się niepowodzeniem, ziarno (seed), które
wywołało błąd, jest zapisywane w `target/test/pbt-regressions.json`. Każde
kolejne uruchomienie **odtwarza najpierw te ziarna**, zanim wylosuje nowe.
Wynikają z tego dwie użyteczne własności:

1. **Niestabilne błędy przestają być niestabilne.** Błąd występujący raz na
   milion prób, który trafił na konkretne ziarno, staje się odtąd stałym
   elementem zestawu testów, dopóki nie zostanie naprawiony.
2. **Automatyczne usuwanie po naprawie.** Gdy odtworzone ziarno zaczyna
   przechodzić pomyślnie, wychwycony błąd już nie istnieje — wpis jest
   automatycznie usuwany z bazy danych.

Każda porażka wypisuje jednowierszowe polecenie odtwarzające błąd:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Wystarczy skopiować je do terminala, aby odtworzyć dokładnie ten sam błąd, bez
przeszukiwania historii Gita.

## Konfiguracja projektu (`verum.toml`) {#project-configuration-verum-toml}

Klucze związane z testowaniem:

```toml
[test]
parallel = true              # pula wątków rayon dla aktywnych testów
timeout_secs = 30            # 0 = brak limitu
deny_warnings = false        # -D warnings podczas budowania poszczególnych testów
coverage = false             # stale włączone pokrycie kodu w tym projekcie

[codegen]
tier = "aot"                 # domyślny poziom dla run/test/bench
```

Pełny schemat manifestu znajduje się w rozdziale **[Dokumentacja techniczna →
`verum.toml`](/pl/docs/reference/verum-toml)**.

## Przegląd możliwości {#capability-overview}

Podsumowanie możliwości narzędzia uruchamiającego testy i benchmarki:

| Możliwość | Co zapewnia |
|-----------|-------------|
| `@test`, `@test_case`, `@property` | Trzy formy testów — pojedyncze, parametryzowane, losowe — obsługiwane z jednego CLI |
| Rozszerzone asercje | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains` oraz `catch_unwind` dla oczekiwanych panik — każda wypisująca diagnostykę strukturalną, a nie tylko *„assertion failed”* |
| Środowisko testów własności | Zintegrowane upraszczanie (shrinking) w stylu Hedgehog, generatory sterowane typami uściślającymi, odtwarzanie na podstawie ziarna, automatycznie czyszczona baza regresji |
| Integracja z CI | Formaty wyjściowe JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — wszystkie o stabilnych schematach |
| Pokrycie kodu | `verum test --coverage` instrumentuje pliki binarne testów AOT licznikami wejść dla każdej funkcji (tylko w pamięci; brak eksportu profilu na dysk) |
| Środowisko benchmarków | Budżety czasowe w stylu Criterion, 95% przedział ufności metodą bootstrap, klasyfikacja wartości odstających Tukeya, zapisywanie / wczytywanie / porównywanie punktów odniesienia |
