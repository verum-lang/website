---
sidebar_position: 2
title: Przewodnik stylu
description: Nazewnictwo, formatowanie, importy, idiomy — konwencje stosowane w bibliotece standardowej.
locale: "pl"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/pl/docs/guides/style-guide"
---

# Przewodnik stylu {#style-guide}

Konwencje stosowane w `core/` i w samym kompilatorze. Nakładane przez
`verum fmt`; egzekwowane (z możliwością nadpisania) przez `verum lint`.

## Szybki start {#quick-start}

Przykładowy fragment kodu zgodny ze wszystkimi regułami nazewnictwa i formatowania
opisanymi w tym przewodniku (stałe w stylu `SCREAMING_SNAKE_CASE`, typy i warianty
w `UpperCamelCase`, funkcje w `snake_case` oraz kwalifikowane dopasowanie wariantów):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Ściągawka w skrócie {#style-cheat-sheet}

| Element | Konwencja | Przykład |
|---|---|---|
| Typy, rekordy, warianty sumaryczne, protokoły | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Funkcje, metody, zmienne lokalne, pola, moduły | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Stałe i zmienne statyczne | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Widoczność | `public`, `public(cog)`, `public(super)`, domyślnie prywatna | `public fn open(...)` |
| Formatowanie (`verum.toml` `[fmt]`) | 4 spacje, `max_width = 100`, końcowe przecinki, posortowane instrukcje `mount` | `verum fmt --check` |
| Testy | Najwyższego poziomu `@test` / `@property` w `tests/*.vr` | `verum test` |

## Nazewnictwo {#naming}

### Typy {#types}

`UpperCamelCase`. Konstruktory typów (warianty) stosują tę samą wielkość liter.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protokoły {#protocols}

`UpperCamelCase`, zwykle czasownik lub przymiotnik.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Funkcje, metody, zmienne {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Stałe i zmienne statyczne {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Moduły {#modules}

`lower_snake_case`, liczba pojedyncza dla pojęć, liczba mnoga, gdy moduł grupuje
instancje lub typy.

```
core.net.tcp           // pojęcie
core.collections       // zbiór typów
core.math.linalg       // podobszar
```

### Parametry generyczne {#generic-parameters}

Jedna wielka litera, możliwie znacząca. Używaj `T` dla pojedynczego parametru
typu, `K`/`V` dla kluczy/wartości, `E` dla błędów, `F` dla funkcji, `S` dla
stanu, `I` dla iteratorów.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Czasy życia {#lifetimes}

Verum nie wymaga adnotacji czasu życia w sygnaturach — CBGR (referencje
generacyjne oparte na uprawnieniach) oraz analiza ucieczki zarządzają
bezpieczeństwem referencji. Tokeny czasu życia (`'a`, `'b`) są akceptowane przez
parser dla czytelności lub przy migracji z innych języków, ale są odrzucane i
nie wymuszają ograniczeń pożyczania. Pomijaj je w idiomatycznym kodzie Verum.

## Formatowanie {#formatting}

Ostatecznym rozstrzygnięciem jest `verum fmt`. Kluczowe egzekwowane reguły:

- **Wcięcie 4 spacje.** Bez tabulatorów.
- **Szerokość wiersza 100 znaków.** Wyjątki dla adresów URL i długich literałów.
- **Przecinki końcowe** w wielowierszowych listach / krotkach / rekordach.
- **Jedna instrukcja w wierszu.** Wyjątek: jednowierszowe sterowanie przepływem
  (`if x { foo() } else { bar() }`) do 80 znaków.
- **Anotacje typu przy wiązaniu**: `let x: Int = 42;`, a nie `let x = 42 : Int;`.

### Nawiasy klamrowe {#braces}

Nawias otwierający w tym samym wierszu co deklaracja:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Nigdy tak:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Inicjalizatory pól {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

Składnia `..other` przy aktualizacji rekordu występuje jako ostatnia, bez
przecinka końcowego:

```verum
let v2 = User { name: "Bob", ..user };
```

## Importy {#imports}

### Kolejność {#ordering}

1. Biblioteka standardowa (`mount core.*`).
2. Zewnętrzne pakiety cog.
3. Bieżący pakiet cog (`mount self.*`, `mount super.*`, `mount cog.*`, lub względnie do modułu podrzędnego `mount .submod.*`).

Jeden pusty wiersz między grupami. Wewnątrz grupy porządek alfabetyczny.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Przykładowe zewnętrzne cogi
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Importy wieloznaczne (glob) {#glob-imports}

Dozwolone dla modułów w stylu preludium (`mount core.*`). Unikaj w innych
miejscach; wskazuj jawnie, co importujesz.

## Widoczność {#visibility}

- Domyślnie prywatna. Używaj `public` (`pub` jest akceptowanym synonimem) dla
  eksportowanego API.
- Używaj `public(cog)` (lub `pub(cog)`), aby wyrazić dostęp ograniczony do
  pakietu cog. `internal` jest osobnym modyfikatorem i w kontrolerze dostępu
  pozostaje ograniczony do definiującego modułu.
- Sprawdź [ograniczenia widoczności importów](/pl/docs/language/modules#visibility),
  zanim oprzesz się na ograniczonym dostępie: importy źródłowe mogą odrzucać te
  elementy, a niektóre ścieżki ładowania projektu nie zachowują ich ograniczeń.
- Udokumentowane elementy publiczne otrzymują komentarze dokumentujące `///`.

## Dokumentacja {#documentation}

- Komentarze dokumentujące `///` przypisują się do następującego po nich elementu.
- Wewnętrzne komentarze dokumentujące `//!` przypisują się do otaczającego modułu.
- Preferuj komentarze bogate w przykłady; biblioteka standardowa szeroko z nich
  korzysta.

```verum
/// Podwaja wartość z nasyceniem na `Int.MAX`.
///
/// # Przykłady
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Błędy {#errors}

- Dla nietrywialnych funkcji preferuj typowany typ sumaryczny błędów zamiast
  błędów tekstowych:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Zarezerwuj `core.base.Error` (uniwersalny błąd tekstowy) dla szybkich skryptów
  oraz najgłębszej warstwy opakowującej.
- Implementuj `Display` (oraz `Debug`, gdy jest to przydatne) jawnie dla własnych
  typów błędów, aby łańcuchy błędów renderowały się czytelnie, i używaj
  `@derive(Clone, Eq)` do równości strukturalnej i klonowania (unikaj
  `@derive(Debug, Display, Error)` na zwykłej ścieżce źródłowej, co emituje `W0507`).

## Konwencje typów uściślających {#refinement-conventions}

- Utrzymuj warunki uściślające krótkimi i rozstrzygalnymi. Dłuższe umieszczaj
  w czystych funkcjach pomocniczych o nazwanym predykacie.

  ```verum
  // Dobrze
  type Positive is Int { self > 0 };

  // Po refaktoryzacji
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Nie dodawaj uściśleń dla ozdoby. Jeśli żaden wywołujący ani funkcja wywoływana
  na tym nie korzysta, usuń warunek uściślający.

## Referencje {#references}

- Domyślnie używaj `&T`. Pozwól analizie ucieczki na automatyczny awans.
- Używaj `&checked T`, gdy chcesz uzyskać gwarancję w czasie kompilacji, że
  sprawdzenie zostało pominięte (krytyczne gorące ścieżki).
- Używaj `&unsafe T` wyłącznie z komentarzem `// SAFETY: ...` wyjaśniającym
  zobowiązanie bezpieczeństwa.

## Klauzule kontekstów {#context-clauses}

- Wymieniaj wstrzykiwane zależności w porządku logicznym: najpierw zasoby danych,
  następnie konteksty logowania lub powiadomień, na końcu instrumentację/metryki.
  (Konteksty deklarują wstrzykiwanie zależności w czasie wykonania za pomocą
  `using [...]`; wnioskowane przez kompilator właściwości obliczeniowe, takie jak
  `Pure`, `IO`, `Async` czy `Mutates`, są śledzone osobno i nigdy nie pojawiają
  się w `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Deklaruj dokładnie to, czego używasz — nie dodawaj kontekstu „na zapas”.
  Analizator statyczny sygnalizuje nieużywane konteksty.

## Kod asynchroniczny {#async}

- Nazywaj obiekty future według zadania, a nie stanu: `fetch_user`, a nie
  `user_future`.
- Preferuj krótkie łańcuchy `.await` zamiast głęboko zagnieżdżonych `match` na
  `Poll`.
- Preferuj `nursery { }` zamiast wolnostojącego `spawn` dla zadań współbieżnych,
  które muszą zakończyć się przed powrotem wywołującego.

## Testy {#tests}

- Trzymaj testy w katalogu `tests/`, oddzielnie od `src/` — `verum test`
  rekurencyjnie wyszukuje pliki `.vr` w `tests/`.
- Używaj `@test` dla testów jednostkowych i integracyjnych, `@test_case(...)`
  dla przypadków parametryzowanych oraz `@property` dla testów własnościowych.
- Nazywaj testy `fn test_<what>_<circumstance>()` lub
  `fn <what>_should_<outcome>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Komunikaty commitów (konwencja w całym pakiecie cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - nowa funkcja
fix(area): ...        - poprawka błędu
perf(area): ...       - poprawa wydajności
refactor(area): ...   - bez zmiany funkcjonalnej
docs(area): ...       - tylko dokumentacja
test(area): ...       - tylko testy
build(area): ...      - system budowania
```

## Konfiguracja formatera {#formatter-configuration}

Konfiguruj `verum fmt` w pliku `verum.toml` (lub `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

W CI używaj `verum fmt --check`, a do integracji formatowania przy zapisie w
edytorze — `verum fmt --stdin`. Znaczniki w komentarzach w treści kodu, takie jak
`fmt: off`, nie są rozpoznawane przez `verum fmt`; obsługę błędów parsowania dla
pojedynczego uruchomienia nadpisuj flagą `--on-parse-error fallback|skip|error`.

## Zobacz także {#see-also}

- **[Dobre praktyki](/pl/docs/guides/best-practices)** — wzorce na poziomie
  architektury.
- **[FAQ](/pl/docs/guides/faq)** — szybkie odpowiedzi na częste pytania.
