---
sidebar_position: 3
title: Dobre praktyki
description: Wzorce, do których zmierzają biblioteka standardowa oraz produkcyjny kod w języku Verum.
locale: "pl"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/pl/docs/guides/best-practices"
---

# Dobre praktyki {#best-practices}

Idiomy i zasady organizacji kodu, do których dochodzą doświadczeni użytkownicy.
Krótko, konkretnie i z uzasadnieniem.

## Szybki start {#quick-start}

Zamodeluj niezmienniki brzegowe niewielkim typem uściślającym (`PositiveLimit`),
zwróć typowany sumaryczny błąd domenowy (`ParseFailure`) i obsłuż błędy jawnie
bez wywoływania paniki:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Od problemu do idiomu Verum {#problem-to-idiom}

| Problem | Idiomatyczna konstrukcja Verum | Gdzie dowiedzieć się więcej |
|---|---|---|
| Wymuszanie niezmienników domenowych na granicach | Typy uściślające (`Int { self > 0 }`) + nowe typy (newtype) | [Receptury → Uściślenia](/pl/docs/cookbook/refinements) |
| Czysta propagacja typowanych błędów | `Result<T, E>` + `?` + `throws(...)` | [Język → Obsługa błędów](/pl/docs/language/error-handling) |
| Wstrzykiwanie zamienialnych DB / Logger / Clock | `context` + `using [...]` + `provide` | [Język → System kontekstów](/pl/docs/language/context-system) |
| Uruchamianie współbieżnych zadań z gwarantowanym sprzątaniem | `nursery { spawn ... }` + `join_all` | [Biblioteka standardowa → `core.async`](/pl/docs/stdlib/async) |
| Bezpieczny stan współdzielony bez czasów życia | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Receptury → Referencje](/pl/docs/cookbook/references) |
| Systematyczne testowanie praw i przypadków brzegowych | `@test`, `@test_case`, `@property` w `tests/` | [Narzędzia → Testowanie](/pl/docs/tooling/testing) |
| Wyczerpujące dowodzenie krytycznych niezmienników | `requires` / `ensures` / `invariant` + `verum verify` | [Weryfikacja → Kontrakty](/pl/docs/verification/contracts) |

## Najpierw zamodeluj domenę, potem dane {#model-your-domain-then-your-data}

Verum udostępnia typy uściślające, typy sumaryczne, typy rekordowe oraz nowe typy (newtype).
Podczas kształtowania nowej domeny używaj ich w podanej kolejności.

1. **Typy uściślające** wyrażają niezmienniki:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Typy sumaryczne** opisują alternatywy wymagające wyczerpującej obsługi:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Typy rekordowe** grupują nazwane pola:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Nowe typy (newtype)** rozróżniają identyczne strukturalnie typy prymitywne:
   `type UserId is (Int) { self > 0 };`.

Nie sięgaj po zwykłe `Int` / `Text`, gdy sprawdzi się osobny nowy typ.

## Uczyń niepoprawne stany niemożliwymi do wyrażenia {#make-invalid-states-unrepresentable}

Kompilator może zapobiec tylko takim błędom, które wyrazisz w typach. Zastąp
defensywne sprawdzenia w czasie wykonania kodowaniem na poziomie typów:

```verum
// Słabe — każdy wywołujący musi pamiętać o sprawdzeniu
fn process(user: User, is_authenticated: Bool) { ... }

// Silne — sam typ mówi, że sprawdzenie już się odbyło
fn process(user: AuthenticatedUser) { ... }
```

## Utrzymuj małe predykaty uściślające {#keep-refinements-small}

Krótki, rozstrzygalny predykat kosztuje solver SMT milisekundy; złożony,
zawierający kwantyfikatory, operacje na tekstach i odwołania między
parametrami, może kosztować sekundy. Jeśli predykat uściślający rośnie,
wydziel nazwany czysty predykat pomocniczy — umożliwia to ponowne użycie
fragmentów dowodu i przyspiesza pracę solvera.

## Zacznij od `@verify(static)`, podnoś poziom tam, gdzie to się opłaca {#start-with-verify-static-upgrade-where-it-pays}

Profile `application` oraz `systems` przyjmują domyślnie `@verify(runtime)`
(a `[verify].default_strategy` ma domyślnie wartość `"formal"` po wywołaniu
`verum verify`), więc wybieraj jawnie `@verify(static)` tam, gdzie chcesz
szybkich sprawdzeń przepływu danych / CBGR w czasie kompilacji bez SMT.
Po `@verify(formal)` sięgaj w funkcjach, których kontrakty faktycznie
rozumują o wartościach, a poziom `@verify(thorough)` stosuj w kodzie
krytycznym dla bezpieczeństwa: kryptografii, niezmiennikach protokołów
i jądrach systemowych.

## Preferuj współbieżność strukturalną {#prefer-structured-concurrency}

Każde wywołanie `spawn`, które powinno zakończyć się przed powrotem funkcji
wywołującej, należy umieścić wewnątrz bloku `nursery`. Zadania działające
w tle bez oczekiwania na wynik (publikowanie metryk, długotrwałe pętle)
powinny działać pod nadzorem `Supervisor`. Samodzielne `spawn` służy
wyłącznie do bardzo krótkich zadań typu „uruchom teraz i nie czekaj na wynik”.

## Włączaj konteksty do sygnatury typu {#make-contexts-part-of-the-type-signature}

Jeśli funkcja korzysta z `Database`, zadeklaruj to jawnie: `using [Database]`.
Nie ukrywaj tego za „globalną konfiguracją”. Kompilator propaguje deklarację
przez `spawn` i `.await`, a testy mogą dostarczyć atrapę za pomocą `provide`
bez żadnego frameworka do mockowania.

Często używane zestawy grupuj za pomocą `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Wybieraj `&T` przed `&checked T`, a `&checked T` przed `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Domyślnie używaj `&T`.** Analiza ucieczki (escape analysis) awansuje większość z nich automatycznie.
- **Żądaj `&checked T` jawnie** wtedy, gdy liczy się nawet sprawdzenie CBGR
  poniżej `15 ns` i chcesz, aby kompilator udowodnił, że sprawdzenie można pominąć.
- **Po `&unsafe T` sięgaj wyłącznie** przy FFI lub prymitywach niskopoziomowych;
  zawsze dodawaj komentarz `// SAFETY: ...`.

## Zwracaj `Result<T, E>`, propaguj operatorem `?` {#return-result-propagate-with}

Nie przerywaj wykonania paniką przy błędach, z których można wyjść. Biblioteka
panikująca przy niepoprawnych danych wejściowych znacznie gorzej poddaje się
kompozycji niż taka, która zwraca `Result`.

## Stosuj typowane typy sumaryczne błędów na granicach bibliotek {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Wywołujący mogą używać precyzyjnego dopasowania `match`, a zmiany wewnętrzne
nie psują obsługi po stronie wywołujących.

## Stosuj `Maybe` zamiast wartości wartowniczych {#embrace-maybe-over-sentinel-values}

`Maybe.None` jest znacznie czytelniejsze niż `-1`, `""` lub `List.new()` jako
wartość zastępcza. Kompilator wymusza obsługę tego przypadku, podczas gdy
wartości wartownicze z czasem stają się źródłem błędów.

## Pisz krótkie funkcje; bezwzględnie wydzielaj podzadania {#keep-functions-short-extract-ruthlessly}

Rozbudowane sygnatury typów w Verum sprawiają, że długie funkcje stają się
niewygodne. To zamierzona cecha — skłania do tworzenia małych, komponowalnych
jednostek. Dąż do funkcji o oczywistych kontraktach i pozwól systemowi typów
pełnić rolę dokumentacji.

## Wybieraj iteratory zamiast pętli opartych na indeksach {#prefer-iterators-to-index-based-loops}

```verum
// Nie rób tak
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Rób tak
for x in xs.iter() {
    process(x);
}
```

Iteratory dobrze się komponują, gwarantują bezpieczeństwo zakresów i pozwalają
przejść na warianty równoległe lub leniwe bez refaktoryzacji.

## Utrzymuj zestawy testów `@test` zorganizowane w katalogu `tests/` {#write-test-near-the-code-under-test}

`verum test` odkrywa rekurencyjnie funkcje najwyższego poziomu `@test`,
`@test_case` oraz `@property` w plikach `.vr` w katalogu `tests/` (wbudowane
moduły `@cfg(test)` wewnątrz `src/` nie są wykrywane przez `verum test`).
Odzwierciedlaj strukturę modułów `src/` w katalogu `tests/` — na przykład
`src/date.vr` w parze z `tests/date_test.vr` — aby testy jednostkowe były
łatwe do zlokalizowania bez mieszania pomocników wyłącznie testowych z kodem
produkcyjnym.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Testy własnościowe dla wszystkiego, co algebraiczne {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Program uruchomieniowy testów w Verum ma wbudowane testowanie własnościowe.
Stosuj je do niezmienników struktur danych, testów cyklu parsowania i
serializacji oraz wszystkiego, czego specyfikacja ma postać tożsamości
matematycznej.

## Utrzymuj skupione benchmarki `@bench` {#keep-bench-harnesses-focused}

`verum bench` odkrywa bezargumentowe funkcje `@bench` w katalogach `benches/`,
`tests/` oraz `src/` (umieszczanie ich w `benches/` oddziela konfigurację
benchmarków od kodu biblioteki):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Uruchamiaj je poleceniem `verum bench`. Dbaj o sensowność benchmarków: nie
porównuj kodu zdominowanego przez alokacje konstruktorów, chyba że właśnie
to jest przedmiotem pomiaru.

## Dokumentacja jest pełnoprawnym elementem produktu {#documentation-is-a-first-class-deliverable}

Dodawaj komentarze `///` przy każdym elemencie `public`. Dołączaj krótki
przykład, jeśli sygnatura nie tłumaczy się sama. Generator dokumentacji
(`verum doc`) buduje na ich podstawie stronę z wygodną nawigacją.

## Organizacja pakietu cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # publiczne reeksporty API
│   ├── types.vr           # główne typy
│   ├── parser.vr          # jedna koncepcja na plik
│   ├── serde.vr
│   └── internal/          # niepubliczne elementy pomocnicze
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Konwencja nazewnictwa — według kolejności {#naming-surface-in-order}

1. **Rzeczowniki** — `User`, `Request`, `Connection`.
2. **Przymiotniki** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Czasowniki** — `process`, `validate`, `connect`.
4. **Przysłówki** (rzadko) — `eagerly_collect`, `lazily_map`. Tylko wtedy,
   gdy warto utrzymywać zarówno wariant tani, jak i kosztowny.

## Nie nadużywaj parametryzacji {#don-t-over-parameterise}

Funkcja przyjmująca `Collection<Display + Hash + Ord>` prawdopodobnie robi za
dużo. Skłaniaj się ku typom konkretnym, dopóki polimorfizm sam się nie
uzasadni. Typy generyczne wprowadzaj wtedy, gdy masz co najmniej dwa
konkretne miejsca wywołania.

## Optymalizuj po profilowaniu {#optimise-after-profiling}

`verum profile` oraz `verum bench` to Twoje źródła prawdy. Nie optymalizuj
ręcznie przed pomiarem — analiza ucieczki CBGR jest zaskakująco skuteczna,
a LLVM radzi sobie jeszcze lepiej. Takie połączenie często przewyższa ręcznie
pisany „szybki” kod.

## Zobacz także {#see-also}

- **[Przewodnik stylu](/pl/docs/guides/style-guide)** — bardziej szczegółowe
  reguły.
- **[Wzorce typów uściślających](/pl/docs/cookbook/refinements)**.
- **[Nursery](/pl/docs/cookbook/nursery)**.
