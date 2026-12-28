---
sidebar_position: 9
title: "Wzorce"
description: "Dokumentacja Verum: Wzorce."
locale: "pl"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/pl/docs/language/patterns"
---

# Wzorce {#patterns}

Wzorce występują w gałęziach `match`, wiązaniach `let`, parametrach funkcji,
`if let`, `while let` oraz `for`.

## Proste wzorce {#simple-patterns}

| Wzorzec | Dopasowuje |
|---------|------------|
| `42`, `"str"`, `true`, `'c'` | dokładny literał |
| `x`, `name` | wiąże wartość |
| `_` | cokolwiek, bez wiązania |
| `..` | resztę (w krotkach / tablicach / rekordach) |
| `mut x` | wiąże i oznacza jako modyfikowalne |
| `ref x` | pożycza dopasowaną wartość niemodyfikowalnie |
| `ref mut x` | pożycza dopasowaną wartość modyfikowalnie |

## Pożyczanie zawartości wariantów {#borrowing-variant-payloads}

Dobierz wartość wejściową dla `match` w zależności od tego, czy chcesz podejrzeć, czy zmienić
oryginalną wartość. Dopasowanie `&value` pożycza jego zawartość niemodyfikowalnie; dopasowanie
`&mut value` pożycza ją modyfikowalnie. Metoda wywołana na modyfikowalnym wiązaniu zawartości
aktualizuje oryginalną zawartość, w tym również wtedy, gdy wariant jest polem rekordu.

Referencja do zawartości może być również wynikiem wyrażenia `match`. Nadal pożycza
swoje źródło po zakończeniu zakresu wzorca: oryginalnego wariantu nie można
zastąpić, dopóki ta referencja pozostaje żywa. Każda gałąź docierająca do
kontynuacji wnosi swoje możliwe źródło; gałąź zwracająca z funkcji
nie wnosi tam żadnego wyniku. Zwrócenie referencji do lokalnego miejsca składowania
nie wydłuża czasu życia tego składowania.

Niektóre pożyczenia są zachowawczo utrzymywane do końca obejmującego je bloku.
Użyj bloku zwracającego wynik z prawem własności (owned), gdy późniejszy kod musi zmodyfikować
oryginalną wartość po jej inspekcji.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Jawny wzorzec `ref mut` pożycza pojedyncze pole zawartości. Działa to
zarówno z wariantami krotkowymi, jak i z wariantami o nazwanych polach. Przypisuj poprzez referencję
za pomocą `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` czyni lokalne wiązanie możliwym do ponownego przypisania; nie żąda modyfikowalnego
pożyczenia oryginalnego pola. Użyj `ref mut` lub modyfikowalnego wejścia `match`, gdy
zmiana musi dotrzeć do oryginalnej wartości. Niemodyfikowalne pożyczenie nie pozwala na
mutację. Powyższe przykłady wykonują się poprzez interpreter.

## Krotki i tablice {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Rekordy {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Dostępne również: skrócony zapis pól
let User { id, email, .. } = user;
```

## Warianty {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Zakresy {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` jest wyłączający; `..=` jest włączający.

## Wzorce alternatywne (or-patterns) {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Wzorce koniunkcyjne (and-patterns) {#and-patterns}

`&` wymaga, aby dopasował się każdy wzorzec składowy. Wiązanie nie znosi
ograniczenia innego składnika:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Strażnicy (guards) {#guards}

Strażnik jest warunkiem logicznym ewaluowanym po dopasowaniu wzorca:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Gałąź warunkowa nie zapewnia bezwarunkowego pokrycia. Zwykły kontroler źródeł
nie dowodzi automatycznie arbitralnych wyrażeń strażników: nawet
matematycznie dopełniające się warunki wymagają bezwarunkowej gałęzi pokrywającej,
chyba że ich pokrycie zostanie niezależnie ustalone przez obsługiwaną ścieżkę dowodową.

## Sprawdzanie pokrycia {#coverage-checking}

Kompilator sprawdza pokrycie dla wartości logicznych, typów sumarycznych, `Int` oraz `Float` zarówno w
wyrażeniach z adnotacjami, jak i wnioskowanych. Zakresy `Int` są sprawdzane w całej
64-bitowej dziedzinie ze znakiem, z dokładnymi punktami końcowymi włączającymi i wyłączającymi. Na przykład
ten podział nie potrzebuje symbolu wieloznacznego:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Całkowitoliczbowe typy uściślające mogą zawężać dziedzinę, która musi zostać pokryta. Kontroler źródeł
rozpoznaje porównania między zadeklarowanym podmiotem a literałami
całkowitoliczbowymi, łączone przez `&&`, `||` oraz `!`, w tym zagnieżdżone uściślenia:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Nieobsługiwane predykaty nie ustalają węższej dziedziny ani nie uzasadniają
kontrprzykładu. Na przykład ograniczenie modulo wymaga bezwarunkowego pokrycia,
gdy moduł sprawdzania pokrycia nie potrafi ustalić jego dopuszczalnych wartości. Sprawdzenie kilku
wartości z zakresu nigdy nie ustala pokrycia całego zakresu.

Wzorce literałowe `Float` używają równości IEEE. Dołącz gałąź awaryjną: `NaN` nie
równa się żadnemu literałowi zmiennoprzecinkowemu. Wzorce alternatywne łączą pokrycie (suma); wzorce koniunkcyjne
wyznaczają jego część wspólną.

Ustalony brakujący przypadek wywołuje `E0601`. Gdy gałęzie warunkowe uniemożliwiają
ustalenie pokrycia, diagnostyka mówi, że **pokrycie nie jest ustalone** (**coverage is not established**);
nie przedstawia nieudowodnionego kandydata jako kontrprzykładu. Studio i LSP
zachowują to rozróżnienie.

Analiza pokrycia nie jest kompletna dla wszystkich wzorców złożonych. Niektóre zagnieżdżone
wzorce rekordowe, tablicowe, testów typów oraz widokowe (view) wywołują `W0601`, gdy pokrycia nie można
ustalić. To ostrzeżenie nie poświadcza całkowitości. Jeśli żadna gałąź nie dopasuje się w
czasie wykonania, interpreter zgłasza niewyczerpujące dopasowanie; nie wykonuje
ostatniej gałęzi bezwarunkowo.

## Testy typów {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` jest wzorcem dopasowującym wartości, których typ w czasie wykonania to `T`,
i zawężającym wiązanie. Występuje również jako wyrażenie dla predykatów
logicznych:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Wzorce referencyjne {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // wyłuskaj, a następnie zdestrukturyzuj
    &(ref a, _)  => ...,     // zachowaj `a` jako referencję
}
```

## Wzorce aktywne {#active-patterns}

Wzorce aktywne to nazwane, definiowane przez użytkownika mechanizmy dopasowania. Występują w dwóch odmianach:

### Całkowite (zwracające wartość logiczną) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Częściowe (zwracające `Maybe` — wydobywają wartość) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Reszta {#rest}

`..` pomija pola lub elementy:

```verum
let Point { x, .. } = p;              // ignoruje pozostałe pola
let [first, .., last] = xs;           // pierwszy i ostatni, ignoruje środek
match tuple { (a, _, _, d) => ..., }  // pozycyjnie (dla krotek)
```

## Wyczerpywalność {#exhaustiveness}

Wyrażenia `match` są sprawdzane pod kątem pokrycia dla typów `Bool`, typów sumarycznych
(`Variant`), `Int` oraz `Float` (włączając referencje i rozpoznawane uściślenia
całkowitoliczbowe). Brakujące przypadki wywołują `E0601`; złożone zagnieżdżone wzorce, w których pełnego
pokrycia macierzowego nie można ustalić, emitują `W0601` (zobacz
[Sprawdzanie pokrycia](#coverage-checking)).

### Jak rozstrzygana jest wyczerpywalność {#how-exhaustiveness-is-decided}

Każda gałąź staje się wierszem w macierzy pokrycia; każda kolumna odpowiada
jednemu składnikowi badanej wartości (scrutinee). Algorytm zadaje dwa pytania:

1. **Czy każda wartość jest osiągalna?** — dla każdego konstruktora typu
   badanej wartości sprawdza, czy jakiś wiersz go pokrywa. Brakujące konstruktory
   wywołują `E0601`.
2. **Czy każda gałąź jest użyteczna?** — późniejszy wiersz jest *użyteczny* tylko wtedy, gdy
   dopasowuje coś, czego nie dopasował żaden z wcześniejszych wierszy. Nadmiarowe wiersze
   wywołują `W0602 unreachable pattern`.

Pokrycie dla każdego rodzaju wzorca:

| Rodzaj wzorca | Traktowanie |
|---------------|-------------|
| Symbol wieloznaczny / identyfikator | Pokrywa wszystko (kończy analizę) |
| Literał | Pokrywa dokładnie jedną wartość |
| Wariant / rekord / krotka | Rekurencyjnie: dekompozycja iloczynu lub sumy |
| Zakres | Arytmetyka przedziałów — wykrywane są luki i nakładania |
| Or | Suma mnogościowa alternatyw |
| And | Zachowawczy przekrój (bardziej restrykcyjny niż każdy z osobna) |
| Strażnik (Guard) | **Zachowawczo** — traktowany jako *mogący zawieść* |
| Aktywny (`Bool`) | Zachowawczo, jak strażnik |
| Aktywny (`Maybe<T>`) | Dopasowanie konstruktora, jak `Some/None` |
| Aktywny (zwracający wariant) | Pełna wyczerpywalność na zwracanych wariantach |
| TypeTest (`x is T`) | Pokrycie po wariantach testowanego typu |
| Strumień | Przypadki pusty / pojedynczy / dwa lub więcej |

### Strażnicy nigdy nie dowodzą wyczerpywalności (domyślnie) {#guards-never-prove-exhaustiveness-by-default}

Ponieważ strażnik może zewaluować się do fałszu, `match`, którego wszystkie gałęzie mają
strażników, **nie** jest wyczerpujący:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` nie jest pokryte — oba strażniki są fałszywe dla x == 0
}
```

Dodaj gałąź bez strażnika (`0 => zero()` lub `_ => other()`), aby zamknąć
`match`.

### Weryfikacja strażników za pomocą SMT {#guard-verification-with-smt}

Włącz formalną weryfikację SMT logicznych i arytmetycznych strażników poprzez
`@verify(formal)`, gdy weryfikacja strażników SMT jest włączona:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT dowodzi, że trzy strażniki dzielą Int
    }
}
```

Solver dowodzi (lub obala), że dysjunkcja strażników pokrywa typ
badanej wartości. Przypadki niedowodliwe ulegają degradacji do `W0603 match with all
guarded patterns (may fail)` zamiast przechodzić po cichu.

### Wzorce aktywne zwracające wariant {#variant-returning-active-patterns}

Niestandardowy wzorzec aktywny zwracający *typ sumaryczny* pozwala kompilatorowi
udowodnić wyczerpywalność, mimo że dopasowanie wygląda na zdefiniowane przez użytkownika:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // udowodniona wyczerpywalność — symbol wieloznaczny nie jest potrzebny
}
```

### Wykrywanie nakładających się zakresów {#range-overlap-detection}

Nakładające się zakresy wywołują `W0606`, a kompilator sugeruje
podział:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Kody błędów i ostrzeżeń {#error-and-warning-codes}

| Kod   | Poziom      | Znaczenie |
|-------|-------------|-----------|
| E0601 | błąd        | niewyczerpujące dopasowanie wzorca |
| W0602 | ostrzeżenie | nieosiągalny wzorzec |
| W0603 | ostrzeżenie | wszystkie gałęzie ze strażnikami — dopasowanie może zawieść |
| E0604 | błąd        | nieprawidłowy wzorzec dla typu badanej wartości |
| W0605 | ostrzeżenie | `is T` na typie konkretnym (nadmiarowe) |
| W0606 | ostrzeżenie | nakładające się wzorce zakresowe |
| W0607 | ostrzeżenie | zakres w pełni pokryty przez wcześniejsze gałęzie |

### Parametry konfiguracji {#configuration-knobs}

Moduł sprawdzania wyczerpywalności udostępnia cztery powierzchnie konfiguracji,
z których każde pole bezpośrednio steruje zachowaniem analizy. Główna konfiguracja
`ExhaustivenessConfig` oraz wariant dla wzorców zależnych współdzielą tę samą
semantykę emisji — przełączenie `warn_all_guarded` lub `max_witnesses` daje
takie samo obserwowalne zachowanie w obu mechanizmach sprawdzających.

#### `ExhaustivenessConfig` (główna ścieżka) {#exhaustivenessconfig-main-path}

| Pole              | Wartość domyślna | Czym steruje                                     |
|-------------------|------------------|--------------------------------------------------|
| `max_witnesses`   | `3`              | Obcina wyliczanie niepokrytych przypadków po wypełnieniu listy przez standardowe / świadome uściśleń sprawdzenie. `0` oznacza „bez limitu”; każda wartość dodatnia ogranicza wyliczanie, aby utrzymać rozmiar diagnostyki w ryzach dla badanych wartości o eksplozji kardynalności. |
| `check_redundancy`| `true`           | Przełącza przebieg sprawdzania nadmiarowości w macierzy. |
| `warn_all_guarded`| `true`           | Gdy każdy wzorzec w niepustym `match` ma strażnika, emituje ostrzeżenie W0603 `AllGuarded` do listy `warnings` wyniku. |
| `use_refinement`  | `true`           | Kieruje typy uściślające (`Int{x: x > 0}` itd.) przez analizę świadomą uściśleń, która eliminuje przypadki niemożliwe. |
| `use_smt_guards`  | `false`          | Główny przełącznik ścieżki weryfikacji strażników wspieranej przez SMT. Ścieżka wymaga również ustawienia `guard_verifier` na `Some` (wywołujący wstrzykują z `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| Limit czasu zapytania strażnika | `100` ms | Przekazywane do `SmtGuardConfig.timeout_ms`, gdy uruchamiana jest formalna weryfikacja strażników. |
| `guard_verifier`  | `None`           | Opcjonalny wstrzykiwany `&dyn GuardVerifier` (wewnętrzna cecha (trait) kompilatora w języku Rust w `verum_types`; konkretne implementacje adapterów znajdują się w `verum_smt`). |

#### `CacheConfig` {#cacheconfig}

| Pole                      | Wartość domyślna | Czym steruje                               |
|---------------------------|------------------|--------------------------------------------|
| `max_entries`             | `10_000`         | Próg wywłaszczania w stylu LRU.            |
| `max_age`                 | `5 min`          | Czas wygaśnięcia pojedynczego wpisu przed ponownym przeliczeniem. |
| `enable_structural_cache` | `true`           | Przełącznik główny. Gdy ma wartość `false`, `get` zawsze chybia, a `put` nie wykonuje żadnej operacji — przydatne do przypinania poprawności lub debugowania niezmienników pamięci podręcznej. |
| `track_type_definitions`  | `true`           | Wlicza skrót definicji typów do klucza pamięci podręcznej, tak aby przedefiniowanie typu unieważniało zależne wpisy. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Pole                      | Wartość domyślna | Czym steruje                                     |
|---------------------------|------------------|--------------------------------------------------|
| `max_witnesses`           | `3`              | Ogranicza liczbę wyliczanych niepokrytych przypadków. |
| `check_redundancy`        | `true`           | Przełącza przebieg sprawdzania nadmiarowości w macierzy. |
| `warn_all_guarded`        | `true`           | Emituje diagnostykę W0603 `AllGuarded`, gdy każdy wzorzec ma strażnika. Udostępniane przez `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false`          | Udostępniane przez `use_smt_for_guards_enabled()`. Podrzędne orkiestratory opakowujące kontroler za pomocą `SmtGuardVerifier` (z `verum_smt`) sprawdzają tę flagę, aby zdecydować, czy przepuścić wzorce ze strażnikami przez SMT przed ogłoszeniem dopasowania za wyczerpujące. |
| `track_index_refinements` | `true`           | Śledzi uściślenia indeksów dla każdego wzorca w przypadku wartości zależnych i indeksowanych. |

#### `SmtGuardConfig` (interfejs verum_types, implementacja verum_smt) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Pole                 | Wartość domyślna | Czym steruje                                     |
|----------------------|------------------|--------------------------------------------------|
| `timeout_ms`         | `100`            | Limit czasu pojedynczego zapytania przekazywany do aktywnego adaptera solvera. |
| `max_guards`         | `10`             | Pomija analizę SMT, gdy liczba strażników przekracza tę wartość — wraca do werdyktu czysto składniowego z `skipped: true`. |
| `extract_witnesses`  | `true`           | Określa, czy kontrprzykłady SAT są prezentowane jako wpisy `SmtWitness`. |
| `max_witnesses`      | `1`              | Ogranicza liczbę świadków kontrprzykładów strażników SMT wyodrębnianych na jedno dopasowanie. |
| `detect_redundancy`  | `true`           | Określa, czy przebieg sprawdzania nadmiarowości działa równolegle z analizą pokrycia. |

## Generowanie świadków {#witness-generation}

Gdy sprawdzanie pokrycia ustali brakujące przypadki, `E0601` zgłasza bezpośrednio konkretne
niepokryte wzorce świadków (`non-exhaustive patterns: \`...\` not
covered`, ograniczone przez `max_witnesses`). Gdy warunkowi strażnicy lub nieobsługiwane
złożone wzorce uniemożliwiają ustalenie konkretnego kontrprzykładu, diagnostyka
jawnie zgłasza, że pokrycie dopasowania nie jest ustalone, zamiast fabrykować
świadka.

IDE prezentuje tę diagnostykę w czasie rzeczywistym za pośrednictwem LSP.

## Wydajność {#performance}

Algorytm użyteczności ma typową złożoność O(n²) i jest zapamiętywany pomiędzy wyrażeniami
`match` za pomocą pamięci podręcznej LRU. Docelowe budżety: poniżej 10 ms dla typowych
dopasowań, poniżej 100 ms dla głęboko zagnieżdżonych z dziesiątkami
wzorców alternatywnych.

## Wzorce nieodrzucalne (irrefutable) {#irrefutable-patterns}

W `let` oraz parametrach funkcji wzorzec musi dopasowywać każdą wartość
typu (być nieodrzucalny). `Point { x, y }` jest nieodrzucalny (rekordy
mają tylko jeden kształt); `Shape.Circle { .. }` nie jest (to jeden wariant
spośród kilku).

## Zobacz także {#see-also}

- **[Funkcje](/pl/docs/language/functions)** — jak wyczerpywalność
  współdziała z `ensures` i całkowitością.
- **[Typy uściślające](/pl/docs/language/refinement-types)** — zawężanie
  wiązania poprzez wzorzec strażnika.
- **[Typy zależne](/pl/docs/language/dependent-types)** — dopasowanie wzorców
  indeksowanych długością i kształtem.
- **[Poradnik → wzorce uściślające](/pl/docs/cookbook/refinements)**.
