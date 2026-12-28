---
sidebar_position: 9
title: "Funkcje meta"
description: "Kompletny rejestr funkcji czasu kompilacji z prefiksem @ oraz prymitywów kompilatora w pozycji wyrażenia."
locale: "pl"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/pl/docs/reference/meta-functions"
---

# Funkcje meta {#meta-functions}

Verum konsekwentnie używa prefiksu `@` dla konstrukcji czasu kompilacji oraz
konstrukcji wbudowanych w kompilator: atrybutów deklaracji (`@derive(Clone)`),
makr definiowanych przez użytkownika (`@sql_query("...")`) oraz dokumentowanych
tutaj **funkcji meta** w pozycji wyrażenia. W języku nie istnieje żaden
przyrostek `!` w stylu Rusta.

Kompilator waliduje każde wywołanie `@name(...)` w pozycji wyrażenia względem
jednego autorytatywnego rejestru (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
współdzielonego przez parser (`verum_fast_parser`), analizator typów
(`verum_types`) oraz generator kodu VBC (`verum_vbc`).

## Model pojęciowy i gramatyka {#mental-model-and-grammar}

Gramatyka wylicza bezpośrednio dwadzieścia jeden podstawowych nazw funkcji
meta w regule `meta_function_name`; pozostałe zarejestrowane formy pozycji
wyrażenia trafiają w tę pozycję poprzez `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Minimalny przykład łączący konfigurację czasu kompilacji, zamianę tokenów na
tekst oraz polimorficzne operacje numeryczne:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Egzekwowanie rejestru i diagnostyka {#registry-enforcement-and-diagnostics}

Każde `@name(...)` w pozycji wyrażenia jest sprawdzane względem
`verum_ast::meta_fn::REGISTRY` (oraz otwartej przestrzeni nazw `@builtin_*`),
zanim inferencja typów przypisze typ wynikowy. Nic nie przechodzi po cichu do
`Unit` ani `nil`.

| Kod | Warunek | Przykład |
|-----|---------|----------|
| `E0410` | Nieznana funkcja meta (twardy błąd kompilacji): `@name` nie znajduje się ani w `verum_ast::meta_fn::REGISTRY`, ani w `@builtin_*`, ani nie jest deklaracją `meta` w zasięgu. Zawiera podpowiedź „czy chodziło o...” przy odległości edycyjnej nie większej niż 3. | `@zzznotathing(1)` |
| `E0441` | `@name` pasuje do makra `meta` zadeklarowanego w module, ale rozwijanie makr na poziomie wyrażeń nie jest jeszcze obniżane (lowered). | `@my_macro(1)` |
| `E0442` | `@name` jest zarejestrowane ze statusem `Status::Unimplemented` (zarezerwowane przez język, brak obniżenia). Odrzucane z nazwy zamiast zwracania `nil`. | `@type_name(Int)` |
| `E0443` | Liczba argumentów narusza zarejestrowany kontrakt `Arity` (`Exact`, `Range` lub `AtLeast`). | `@abs(1, 2, 3)` lub `@abs()` |
| `E0444` | Rodzaj argumentu narusza zarejestrowany kontrakt `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`) lub znacznik typu kubicznego jest użyty w pozycji wartości. | `@sqrt("text")` lub `@intrinsic(foo)` |
| `E0445` | Diagnostyka czasu kompilacji zgłoszona przez własne wywołanie `@error("...")` programu. | `@error("unsupported target")` |
| `E0446` | Funkcja meta o niezerowej arności podana bezpośrednio bez nawiasów (nie może być przekazana jako wartość pierwszej klasy; należy opakować ją w lambdę). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Gołe @name a @name()"}

Funkcje meta o zerowej arności (`@file`, `@line`, `@column`, `@module`,
`@function`, `@builtin_i0`, `@builtin_i1`) mogą być zapisywane z nawiasami lub
bez nich: `@file` oraz `@file()` są identyczne.

Funkcje meta o dokładnej arności różnej od zera nie mogą być przekazywane
bezpośrednio jako wartości funkcyjne. Należy opakować je w lambdę:

```verum
// Odrzucone z E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Poprawnie:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Ewaluacja w czasie kompilacji i przedziały kubiczne {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Arność:** `AtLeast(1)` (`[Any]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Wymusza ewaluację wyrażenia w czasie kompilacji w kontekstach wymagających
obliczeń stałych (na przykład rozmiary tablic lub deklaracje stałych).
`@const` wymaga obniżenia wartości w czasie kompilacji; wyrażenie, którego nie
można zmaterializować przed generowaniem kodu VBC, jest odrzucane.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Prymitywy przedziałów kubicznych {#cubical-interval-primitives}

Sześć zarejestrowanych operacji na przedziałach wykonuje się w kubicznym jądrze
typów ze sprawdzanymi operandami typu `Interval`:

| Funkcja | Arność | Argumenty | Zwraca | Status |
|---------|--------|-----------|--------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Zaimplementowano |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Zaimplementowano |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Zaimplementowano |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Zaimplementowano |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Zaimplementowano |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Zaimplementowano |

- `@builtin_i0` i `@builtin_i1` tworzą punkty końcowe przedziału `0` i `1`.
- `@builtin_interval_rev(i)` oblicza odwrócenie końca przedziału (`1 - i`).
- `@builtin_interval_meet(i, j)` i `@builtin_interval_join(i, j)` obliczają
  kres dolny (`i ∧ j`) i górny (`i ∨ j`) w kracie De Morgana.
- `@builtin_interval_eq(i, j)` porównuje dwa termy przedziałowe pod kątem równości.

### `Glue` na pustej ścianie {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` konstruuje wartość typu `Glue<A>(@builtin_i0, family, evidence)`. Prymitywny punkt końcowy należy przekazać bezpośrednio. Zmienna o nazwie `i0` nie wystarcza do stwierdzenia, że ściana jest pusta. Kompilator sprawdza `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (gdzie `core.math.hott.I` jest aliasem biblioteki standardowej dla `Interval`) oraz `base: A`. Na tej ścianie nie ma ścianek bocznych, więc nie uruchamia się żadne odwzorowanie równoważności.

Wielokrotne projekcje mogą zwracać tę samą bazę. Aby zachować własność, `@builtin_glue_empty` odrzuca bazę afiniczną lub wyłączne pożyczenie z błędem `E405`.

`@builtin_unglue(g)` zwraca globalną bazę typu `A` przechowywaną w sprawdzonej wartości `g`. Przekazanie wartości spoza `Glue` zgłasza błąd `E0444`. Ta reguła czasu wykonania nie konstruuje grafów na niepustych ścianach ani nie dopuszcza niesprawdzonych termów `Glue` w jądrze.

### Otwarta przestrzeń nazw `@builtin_*` {#the-open-builtin-namespace}

Przestrzeń nazw `@builtin_*` obejmuje wymienione wyżej zarejestrowane operacje na przedziałach oraz `Glue`. Dla nazw niemających wpisu w `REGISTRY` kompilator korzysta z deklaracji w bibliotece standardowej oraz ewentualnej dedykowanej reguły typowania. Następujące operacje kubiczne mają własne reguły.

- `@builtin_hcomp(phi, walls, base)` — złożenie jednorodne nad zakresem
  przedziału `phi: Interval`, rodziną ścianek `Interval -> A` oraz świadkiem
  bazy `base: A` (3 argumenty).
- `@builtin_path_app(p, i)` — aplikuje kubiczną ścieżkę `Path` `p` w punkcie
  `i: Interval` (2 argumenty).
- `@builtin_transport(p, x)` — transportuje `x` wzdłuż ścieżki typów `p`
  (2 argumenty).

Użycie kubicznego znacznika **typu** (takiego jak cel aliasu `@builtin_*` na
poziomie typów) w pozycji wartości jest odrzucane z błędem `E0444`.

## Diagnostyka w czasie kompilacji {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Arność:** `Exact(1)` (`[TextLiteral]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Emituje błąd czasu kompilacji (`E0445`) niosący podany literał komunikatu i
przerywa kompilację. Argument musi być literałem tekstowym (w przeciwnym razie
`E0444`).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Arność:** `Exact(1)` (`[TextLiteral]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Emituje ostrzeżenie czasu kompilacji niosące podany literał komunikatu i
kontynuuje kompilację, obliczając się do `()`. Argument musi być literałem
tekstowym.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipulacja tokenami {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Arność:** `Exact(1)` (`[Any]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Zwraca sformatowany tekst źródłowy wyrażenia `expr` jako stałą `Text` czasu
kompilacji bez ewaluacji `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Arność:** `AtLeast(0)` (`[Any]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Zwija zero lub więcej argumentów literalnych do pojedynczej stałej `Text` w
czasie kompilacji. `@concat()` bez argumentów jest poprawne i oblicza się do
pustego napisu `""`. Argumenty niebędące literałami są odrzucane na etapie
obniżania.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Konfiguracja budowania {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Arność:** `Exact(1)` (`[CfgPredicate]`) · **Lista gramatyki:** tak · **Status:** Zaimplementowano

Oblicza predykat konfiguracji czasu kompilacji za pomocą `CfgEvaluator` i
tworzy stałą typu `Bool`. Obsługiwane formy predykatów:

- Flaga funkcji: `@cfg(feature = "async")`
- Docelowy system operacyjny / architektura / szerokość wskaźnika / kolejność bajtów:
  `@cfg(target_os = "linux")`, `@cfg(target_arch = "aarch64")`,
  `@cfg(target_pointer_width = "64")`
- Rodzina platform / tryb: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Kombinatory: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Jako atrybut deklaracji lub bloku, `@cfg` wyklucza nieaktywne elementy,
metody, warianty, pola ładunku oraz bloki instrukcji przed sprawdzaniem typów.
Zobacz [Atrybuty](/pl/docs/language/attributes#conditional-compilation-cfg) oraz
[Rejestr atrybutów](/pl/docs/reference/attribute-registry#conditional-compilation).

## Lokalizacja źródłowa {#source-location}

Wszystkie pięć funkcji meta lokalizacji źródłowej przyjmuje zero argumentów
(`Exact(0)`), znajduje się na liście `meta_function_name` i może być
zapisywanych bez nawiasów (`@file`) lub z wywołaniem (`@file()`).

:::caution{title="Bieżący wynik generowania kodu dla @file, @line i @column"}

`@module()` i `@function()` zwracają ścieżkę otaczającego modułu i nazwę
funkcji. `@line()` i `@column()` obliczają się obecnie do `0`, a `@file()`
zwraca prefiks otaczającego modułu, dopóki pozycje źródłowe poszczególnych
wywołań nie zostaną jeszcze poprowadzone do generowania kodu VBC.

:::

### `@file()` {#file}

Zwraca identyfikator pliku bieżącej lokalizacji źródłowej jako `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Zwraca numer wiersza w źródle jako `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Zwraca numer kolumny w źródle liczony od 1 jako `Int`.

### `@module()` {#module}

Zwraca ścieżkę kropkową bieżącego modułu jako `Text` (na przykład
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Zwraca prostą nazwę otaczającej funkcji jako `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Operacje numeryczne {#numeric}

Czternaście numerycznych funkcji meta obniża się bezpośrednio do pojedynczych
instrukcji VBC. Trafiają one w pozycję wyrażenia przez `meta_call`, a każda
z nich jest zaimplementowana ze stałą arnością oraz sprawdzaniem argumentów
numerycznych.

Pięć jest **polimorficznych względem `Numeric`** (`Int` lub `Float`): jeśli
wszystkie argumenty są typu `Int`, wynik ma typ `Int`; jeśli dowolny argument
jest typu `Float`, wynik rozszerza się do `Float`:

| Funkcja | Arność | Argumenty | Zwraca | Status |
|---------|--------|-----------|--------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` lub `Float` | Zaimplementowano |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` lub `Float` | Zaimplementowano |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` lub `Float` | Zaimplementowano |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` lub `Float` | Zaimplementowano |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` lub `Float` | Zaimplementowano |

Dziewięć przyjmuje **wartości zmiennoprzecinkowe i zwraca `Float`** (argumenty całkowite ulegają koercji):

| Funkcja | Arność | Argumenty | Zwraca | Status |
|---------|--------|-----------|--------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Zaimplementowano |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Polimorficzna rekurencja Int:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Furtki backendowe {#backend-escape-hatches}

Te niskopoziomowe formy kierują się bezpośrednio do VBC, wstawek asemblerowych,
LLVM lub MLIR. Kod aplikacyjny powinien preferować zwykłe funkcje biblioteki
standardowej; nazwy te istnieją głównie na potrzeby `core/` oraz
niskopoziomowego kodu systemowego.

| Funkcja | Arność | Argumenty | Zwraca | Status | Uwagi |
|---------|--------|-----------|--------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | wyinferowany z prymitywu | Zaimplementowano | Wywołuje nazwany prymityw VBC. Pierwszy argument musi być literałem tekstowym (`E0444` dla gołych identyfikatorów). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | wyinferowany z kontekstu | Zaimplementowano | Emituje prymityw VBC po gołym identyfikatorze opkodu (używane w `core/math/`). Pierwszy argument musi być identyfikatorem. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Zaimplementowano | Wstawka asemblerowa / instrukcja bariery (np. `@asm("lfence")`). Oblicza się do `()` jako no-op w sekwencyjnym interpreterze Poziomu 0; emisja natywna trafia na Poziom 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | wyinferowany z kontekstu / `()` | Zaimplementowano | Furtka backendu LLVM w pozycji wyrażenia; oblicza się do `()` w Poziomie 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | wyinferowany z kontekstu / `()` | Zaimplementowano | Zwykle zapisywane jako atrybut deklaracji (`@llvm_only(reason = "...")`); akceptowane również w pozycji wyrażenia z takim samym obniżaniem jak `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Niezaimplementowano** (`E0442`) | Zarezerwowane; odrzucane w miejscu wywołania. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Niezaimplementowano** (`E0442`) | Zarezerwowane; odrzucane w miejscu wywołania. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Niezaimplementowano** (`E0442`) | Zarezerwowane; odrzucane w miejscu wywołania. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Niezaimplementowano** (`E0442`) | Zarezerwowane; odrzucane w miejscu wywołania. |

## Introspekcja w czasie wykonania {#runtime-introspection}

| Funkcja | Arność | Argumenty | Zwraca | Status | Uwagi |
|---------|--------|-----------|--------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Zaimplementowano | Wydobywa indeks znacznika dyskryminanty wartości typu sumarycznego poprzez instrukcję VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Niezaimplementowano** (`E0442`) | Zarezerwowane; odrzucane w miejscu wywołania. |

## Obsługa błędów i asynchroniczność {#error-handling-and-async}

| Funkcja | Arność | Argumenty | Zwraca | Status | Uwagi |
|---------|--------|-----------|--------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Zaimplementowano | Ewaluuje `expr` (wywołując domknięcie bezargumentowe, jeśli zostało przekazane) wewnątrz granicy VBC `TryBegin`/`TryEnd`, zwracając `Result.Ok(v)` lub `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Zaimplementowano | Przechwytuje naruszenia bezpieczeństwa pamięci CBGR z `expr` lub domknięcia bezargumentowego jako `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Zaimplementowano | Uruchamia wyrażenie asynchroniczne synchronicznie w Poziomie 0 i zwraca jego wynik. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Zaimplementowano | Przyjmuje 1 lub 2 argumenty (używane zarówno jako jednoargumentowy modyfikator nursery, np. `nursery @timeout(100.ms) { ... }`, jak i w dwuargumentowej formie wywołania); zwraca obliczony pierwszy argument. |

## Pamięć i CBGR {#memory-and-cbgr}

| Funkcja | Arność | Argumenty | Zwraca | Status | Uwagi |
|---------|--------|-----------|--------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Zaimplementowano | Przenosi własność `val` i pomija wywołanie destruktora. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Zaimplementowano | Sprawdza tożsamość referencji/wskaźników (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Zaimplementowano | Odczytuje generację CBGR przenoszoną przez referencję. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Zaimplementowano | Odczytuje generację CBGR zapisaną w nagłówku alokacji. |

## Kolekcje i rozpakowywanie {#collections-and-unwrapping}

| Funkcja | Arność | Argumenty | Zwraca | Status | Uwagi |
|---------|--------|-----------|--------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Zaimplementowano | Wydobywa pole ładunku 0 z wartości `Maybe<T>` lub wariantu z danymi; panikuje w przypadku braku wartości. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Zaimplementowano | Alokuje pustą listę `List<T>` z opcjonalną wskazówką pojemności. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Zaimplementowano | Alokuje pustą upakowaną listę bajtów `List<Byte>` (1 bajt na element; domyślna pojemność 16 w przypadku pominięcia). |

## Introspekcja typów {#type-introspection}

:::caution{title="Zarezerwowane i odrzucane (E0442)"}

Wszystkie trzynaście poniższych funkcji meta introspekcji typów w pozycji
wyrażenia jest zarejestrowanych w `verum_ast::meta_fn::REGISTRY` ze statusem
`Status::Unimplemented`. Wywołanie którejkolwiek z nich w pozycji wyrażenia
jest odrzucane z błędem `E0442` podającym nazwę funkcji meta zamiast zwrócenia
`nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Aby uzyskać rozmiar, wyrównanie, krok (stride), nazwę typu i identyfikator
typu, użyj [właściwości typów](/pl/docs/language/type-properties) (`T.size`,
`T.alignment`, `T.stride`, `T.name`, `T.id`). Wewnątrz deklaracji `meta fn`
korzystaj z metakontekstu `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Wszystkie formy przyjmujące typ przekazują go jako **argument pozycyjny** w
nawiasach (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), a nie jako
generyczny argument typu.

| Funkcja | Arność | Argumenty | Lista gramatyki | Planowany typ zwrotu | Status |
|---------|--------|-----------|-----------------|----------------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | tak | `Text` (preferuj `T.name`) | **Niezaimplementowano** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | tak | `List<(Text, Type)>` | **Niezaimplementowano** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | tak | `Type` | **Niezaimplementowano** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | tak | `List<(Text, Type)>` | **Niezaimplementowano** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | tak | `List<(Text, Type)>` | **Niezaimplementowano** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | tak | wyrażenie pola | **Niezaimplementowano** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | tak | `Bool` | **Niezaimplementowano** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | tak | `Bool` | **Niezaimplementowano** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | tak | `Bool` | **Niezaimplementowano** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | tak | `Bool` | **Niezaimplementowano** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | nie | `Int` (użyj `T.size`) | **Niezaimplementowano** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | nie | `Int` (użyj `T.alignment`) | **Niezaimplementowano** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | nie | `Int` (użyj `T.id`) | **Niezaimplementowano** (`E0442`) |

### Planowane sygnatury powierzchniowe {#intended-surface-signatures}

- **`@type_name(T)`** — kanoniczna nazwa typu `T` jako `Text` (na przykład
  `"cog.models.User"`). Równoważne `T.name`.
- **`@type_of(expr)`** — wartość typu wyrażenia `expr` w czasie kompilacji.
- **`@type_fields(T)` / `@fields_of(T)`** — deskryptory pól typu rekordowego w
  kolejności deklaracji.
- **`@variants_of(T)`** — deskryptory wariantów typu sumarycznego.
- **`@field_access(instance, "field")`** — dostęp do pola w czasie kompilacji
  po literalnej nazwie pola.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — predykaty
  klasyfikacyjne typu `Bool`.
- **`@implements(T, P)`** — test zgodności z protokołem typu `Bool`.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — zastąpione przez
  właściwości typów `T.size`, `T.alignment` i `T.id`.

```verum
// Planowana postać refleksji wewnątrz meta fn (z użyciem metod TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Wbudowane funkcje meta zasobów budowania i informacji o projekcie {#build-asset-and-project-info-meta-builtins}

:::caution{title="Poza rejestrem wyrażeń @ (E0410 przy wywołaniu z @)"}

Poniższe funkcje pomocnicze wczytujące zasoby i znakujące wersję są
zarejestrowane jako wbudowane funkcje metainterpretera w przestrzeniach
`BuildAssets` i `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` oraz
`project_info.rs`), a **nie** w `verum_ast::meta_fn::REGISTRY`. Zapisanie
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()` lub `@project_build_time_ms()` w zwykłej pozycji
wyrażenia kończy się twardym błędem kompilacji `E0410`.

Wewnątrz funkcji `meta fn` dostęp do zasobów budowania i metadanych projektu
uzyskuje się poprzez konteksty `BuildAssets` oraz `ProjectInfo`
(`core.meta.contexts`).

:::

### Wbudowane funkcje piaskownicy zasobów budowania (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Wszystkie ścieżki są rozwiązywane względem katalogu głównego projektu i
skonfigurowanych katalogów zasobów:

- Ścieżki bezwzględne (takie jak `/etc/passwd`) są odrzucane przed jakimkolwiek
  wywołaniem systemu plików.
- Przechodzenie w górę drzewa (`..`) kończy się błędem piaskownicy.
- Dowiązania symboliczne wychodzące poza katalog główny projektu nie przechodzą
  sprawdzenia rozwiązywania ścieżki.
- Ścieżki są literałami ścieżek względnych wobec projektu bez rozwijania
  zmiennych środowiskowych.

| Funkcja wbudowana | Sygnatura | Opis | Status wyrażenia `@` |
|-------------------|-----------|------|----------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Wczytuje bajty pliku względem katalogu głównego projektu | `E0410` jako `@embed` (tylko funkcja meta) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Rekurencyjnie dopasowuje pliki projektu w porządku leksykograficznym (maks. głębokość przeszukiwania 64; obsługuje `*`, `?` i samodzielne `**`) | `E0410` jako `@embed_glob` (tylko funkcja meta) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Odczytuje tekst UTF-8 względem katalogu głównego projektu | tylko funkcja meta |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Parsuje główną tabelę pliku TOML do mapy `Map` czasu kompilacji | tylko funkcja meta |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Parsuje plik TOML (`1` argument zwraca `Map<Text, Any>`); z `fn_name` (`2` argumenty) wywołuje funkcję użytkownika `meta fn` `fn_name` na tej mapie i zwraca `Any` (zazwyczaj `List<Item>`) | `E0410` jako `@codegen` (tylko funkcja meta) |
| `asset_exists(path)` | `(Text) -> Bool` | Sprawdza, czy ścieżka zasobu istnieje | tylko funkcja meta |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Zwraca listę wpisów katalogu w obrębie katalogu głównego projektu | tylko funkcja meta |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Zwraca `(size, mtime_ns, is_dir, is_file, is_symlink)` | tylko funkcja meta |

### Wbudowane funkcje znakowania wersji (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Potok kompilacji wypełnia w kontekście meta metadane projektu (wersję z
`Verum.toml`, rewizję git oraz znacznik czasu budowania). Gdy odczyt rewizji
git lub zegara systemowego jest niedostępny (albo nie jest wypełniony w
kontekście meta), `project_git_revision()` przyjmuje wartość zastępczą `""`,
a `project_build_time_ms()` wartość `0`:

| Funkcja wbudowana | Sygnatura | Wartość zastępcza | Status wyrażenia `@` |
|-------------------|-----------|-------------------|----------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` jako `@version_stamp` (tylko funkcja meta) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` jako `@project_git_revision` (tylko funkcja meta) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` jako `@project_build_time_ms` (tylko funkcja meta) |

## Pełne podsumowanie rejestru {#complete-registry-summary-all-66-rows-builtin}

Wszystkie 68 poniższych zarejestrowanych wpisów odpowiada dokładnie
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (plus otwarta przestrzeń nazw
`@builtin_*`). Wiersze oznaczone jako **Niezaimplementowano** są odrzucane z
błędem `E0442` w miejscu wywołania.

| Funkcja meta | Arność | Rodzaje argumentów | Lista gramatyki | Zwraca | Status |
|--------------|--------|--------------------|-----------------|--------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | tak | wartość wyrażenia | Zaimplementowano |
| `@builtin_i0` | `Exact(0)` | `[]` | nie | `Interval` | Zaimplementowano |
| `@builtin_i1` | `Exact(0)` | `[]` | nie | `Interval` | Zaimplementowano |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | nie | `Interval` | Zaimplementowano |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | nie | `Interval` | Zaimplementowano |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | nie | `Interval` | Zaimplementowano |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | nie | `Bool` | Zaimplementowano |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | nie | `Glue<A>(@builtin_i0, family, evidence)` | Zaimplementowano |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | nie | `A` | Zaimplementowano |
| `@builtin_*` (otwarta przestrzeń nazw) | zdefiniowana w deklaracji | zdefiniowane w deklaracji | nie | zdefiniowane w deklaracji | zdefiniowane w deklaracji |
| `@error` | `Exact(1)` | `[TextLiteral]` | tak | `!` (`E0445`) | Zaimplementowano |
| `@warning` | `Exact(1)` | `[TextLiteral]` | tak | `()` | Zaimplementowano |
| `@stringify` | `Exact(1)` | `[Any]` | tak | `Text` | Zaimplementowano |
| `@concat` | `AtLeast(0)` | `[Any]` | tak | `Text` | Zaimplementowano |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | tak | `Bool` | Zaimplementowano |
| `@file` | `Exact(0)` | `[]` | tak | `Text` | Zaimplementowano (prefiks modułu) |
| `@line` | `Exact(0)` | `[]` | tak | `Int` | Zaimplementowano (zwraca `0`) |
| `@column` | `Exact(0)` | `[]` | tak | `Int` | Zaimplementowano (zwraca `0`) |
| `@module` | `Exact(0)` | `[]` | tak | `Text` | Zaimplementowano |
| `@function` | `Exact(0)` | `[]` | tak | `Text` | Zaimplementowano |
| `@type_name` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | tak | — | Niezaimplementowano (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | tak | — | Niezaimplementowano (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | tak | — | Niezaimplementowano (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | nie | — (użyj `T.size`) | Niezaimplementowano (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | nie | — (użyj `T.alignment`) | Niezaimplementowano (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | nie | — (użyj `T.id`) | Niezaimplementowano (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | zdefiniowany przez prymityw | Zaimplementowano |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | nie | wyinferowany z kontekstu | Zaimplementowano |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | nie | — | Niezaimplementowano (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | — | Niezaimplementowano (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | — | Niezaimplementowano (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | `()` | Zaimplementowano |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | wyinferowany z kontekstu | Zaimplementowano |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | nie | wyinferowany z kontekstu | Zaimplementowano |
| `@with_params` | `AtLeast(1)` | `[Any]` | nie | — | Niezaimplementowano (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | nie | `Int` | Zaimplementowano |
| `@has_gpu` | `Exact(0)` | `[]` | nie | — | Niezaimplementowano (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | nie | `Int` lub `Float` | Zaimplementowano |
| `@sqrt` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@sin` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@cos` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@tan` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@log` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@exp` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@floor` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@ceil` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@round` | `Exact(1)` | `[Float]` | nie | `Float` | Zaimplementowano |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | nie | `Int` lub `Float` | Zaimplementowano |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | nie | `Int` lub `Float` | Zaimplementowano |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | nie | `Int` lub `Float` | Zaimplementowano |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | nie | `Int` lub `Float` | Zaimplementowano |
| `@catch` | `Exact(1)` | `[Any]` | nie | `Result<T, E>` | Zaimplementowano |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | nie | `Result<T, E>` | Zaimplementowano |
| `@block_on` | `Exact(1)` | `[Any]` | nie | `T` | Zaimplementowano |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | nie | `T` | Zaimplementowano |
| `@forget` | `Exact(1)` | `[Any]` | nie | `()` | Zaimplementowano |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | nie | `Bool` | Zaimplementowano |
| `@get_generation` | `Exact(1)` | `[Any]` | nie | `Int` | Zaimplementowano |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | nie | `Int` | Zaimplementowano |
| `@unwrap` | `Exact(1)` | `[Any]` | nie | `T` | Zaimplementowano |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | nie | `List<T>` | Zaimplementowano |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | nie | `List<Byte>` | Zaimplementowano |

## Zobacz także {#see-also}

- **[Atrybuty](/pl/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` oraz reguły atrybutów deklaracji.
- **[Rejestr atrybutów](/pl/docs/reference/attribute-registry)** — wszystkie
  zarejestrowane atrybuty deklaracji wraz z celami i semantyką.
- **[Metaprogramowanie](/pl/docs/language/meta/overview)** — `meta fn`,
  `quote` oraz makra etapowe.
- **[Funkcje wbudowane](/pl/docs/reference/builtins)** — odpowiedniki czasu
  wykonania (`print`, `assert`, `panic`).
- **[Właściwości typów](/pl/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` oraz `T.id`.
