---
sidebar_position: 3
title: Dobre praktyki
description: Wzorce, do których zmierzają biblioteka standardowa oraz produkcyjny kod w języku Verum.
locale: "pl"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/pl/docs/guides/best-practices"
---

# Dobre praktyki {#best-practices}

Idiomy i zasady organizacji kodu, do których dochodzą doświadczeni użytkownicy.
Krótko, konkretnie i z uzasadnieniem.

## Najpierw zamodeluj domenę, potem dane {#model-your-domain-then-your-data}

Verum udostępnia typy uściślające, typy sumaryczne, typy rekordowe oraz nowe typy (newtype).
Podczas kształtowania nowej domeny używaj ich w podanej kolejności.

1. **Typy uściślające** wyrażają niezmienniki: `Port is Int { 1..=65535 }`,
   `NonEmpty<T> is List<T> { self.len() > 0 }`.
2. **Typy sumaryczne** opisują alternatywy wymagające wyczerpującej obsługi:
   `type Outcome is Success(Data) | Failure(Reason)`.
3. **Typy rekordowe** grupują nazwane pola: `type User is { id, name, email }`.
4. **Nowe typy (newtype)** rozróżniają identyczne strukturalnie typy prymitywne:
   `type UserId is (Int) { self > 0 }`.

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

Każda funkcja otrzymuje weryfikację statyczną automatycznie. Po `@verify(formal)`
sięgaj w funkcjach, których kontrakty faktycznie rozumują o wartościach.
Poziom `@verify(thorough)` stosuj w kodzie krytycznym dla bezpieczeństwa:
kryptografii, niezmiennikach protokołów i jądrach systemowych.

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
- **Żądaj `&checked T` jawnie** wtedy, gdy liczy się nawet 1,2–1,7 ns i chcesz,
  aby kompilator udowodnił, że sprawdzenie można pominąć.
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

## Pisz testy `@test` blisko testowanego kodu {#write-test-near-the-code-under-test}

Testy jednostkowe z atrybutem `@test` umieszcza się w tym samym pliku co
testowany kod (lub w sąsiednim pliku `_test.vr`). Testy integracyjne trafiają
do katalogu `tests/`. Nie gromadź kodu wyłącznie testowego w głównym kodzie
źródłowym bez bramki `@cfg(test)`.

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## Testy własnościowe dla wszystkiego, co algebraiczne {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

Zestaw zgodności Verum (VCS) ma wbudowany framework do testów własnościowych.
Stosuj go do niezmienników struktur danych, testów cyklu parsowania i serializacji
oraz wszystkiego, czego specyfikacja ma postać tożsamości matematycznej.

## Benchmarki należą obok kodu, który mierzą {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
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
