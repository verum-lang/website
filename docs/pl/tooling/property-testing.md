---
sidebar_position: 9
title: Testowanie własnościowe
description: "Dokumentacja Verum: Testowanie własnościowe."
locale: "pl"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/pl/docs/tooling/property-testing"
---

# Testowanie oparte na własnościach {#property-based-testing}

Verum dostarcza wbudowane, pierwszoplanowe testowanie oparte na
własnościach. Oznacz funkcję atrybutem `@property`, nadaj jej typowane
parametry, a środowisko uruchomieniowe poda jej losowe dane wejściowe —
domyślnie 256 razy (`[test].proptest_cases = 256`) — wykonując zintegrowane kurczenie (shrinking) w razie
niepowodzenia. Bez zewnętrznych pakietów. Bez szablonowego kodu
`Arbitrary`. Typy uściślające służą jednocześnie jako specyfikacje
generatorów: `Int{ it > 0 && it <= 100 }` jest automatycznie generowany
w zadanych granicach.

:::tip{title="Wszystkie fragmenty na tej stronie przechodzą verum check"}
Przykłady na tej stronie używają atrybutów, generatorów i asercji
obsługiwanych przez `verum check` oraz `verum test` (`@property`,
`@property(runs = N, seed = 0x…)`, wbudowanych generatorów, ograniczeń
`Int{…}` sterowanych typami uściślającymi oraz asercji z
`core.base.panic`). Skopiuj dowolny z nich do `tests/*.vr`, aby uruchomić
go bezpośrednio.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Szybki start {#quick-start}

Zweryfikuj własność inwolucji (`reverse(reverse(xs)) == xs`) bezpośrednio w
`fn main()`, zanim przekształcisz ją w losowy test `@property` uruchamiany przez
`verum test`:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Działający przykład {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Uruchomienie tych testów:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

Czas `ok (N.NNms)` to łączny czas zegarowy wszystkich N iteracji (a nie
jednej iteracji), co odpowiada pomiarowi wyświetlanemu dla zwykłego
`@test`.

## Jak uruchamiana jest własność {#how-a-property-is-run}

Środowisko testowe bada typy AST parametrów funkcji, dobiera generator
dla każdego parametru i napędza interpreter VBC wewnątrz procesu:

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

Testy własnościowe zawsze wykonują się przez interpreter Poziomu 0,
nawet przy `--aot`. Wstrzykiwanie argumentów dla każdej iteracji wymaga
konstruowania obiektów `Value` w tym samym procesie, czego natywne
pliki binarne nie mogą zapewnić bez ponownego uruchamiania całego procesu
w każdej iteracji — narzut ten całkowicie zniweczyłby wydajność
wymaganą przez PBT.

## Obsługiwane typy (rejestr generatorów) {#supported-types-generator-registry}

| Typ | Generator | Faworyzowanie przypadków brzegowych |
|-----|-----------|-------------------------------------|
| `Bool` | uczciwy rzut monetą | — |
| `Int`, `Int64`, `ISize` | faworyzuje małe wartości bezwzględne, wykładniczo na zewnątrz | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` w 15 % przypadków |
| `Int8`, `Int16`, `Int32` (oraz `I8`, `I16`, `I32`) | jednostajny w pełnym zakresie danej szerokości ze znakiem | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (oraz `U8`, `U16`, `U32`) | jednostajny w pełnym zakresie danej szerokości bez znaku | — |
| `UInt64`, `U64`, `USize`, `Nat` | nieujemny zakres 64-bitowy ze znakiem `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (lub `> 0`, `< N` itd.) | jednostajny w przedziale | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` w 15 % przypadków |
| `Text` | długość ∈ `[0..32]`, 80 % drukowalne ASCII, 20 % egzotyczne (NUL, DEL, znaki łączące, CJK, emoji, płaszczyzna uzupełniająca) | pusty napis jest tanim celem kurczenia |
| `Ordering` | jednostajny po `Less`, `Equal`, `Greater` | kurczy się w stronę `Equal` |
| `Unit` / `()` | wartość jednostkowa `()` | — |
| `Maybe<T>` | `None` lub `Some(gen(T))` | kurczy `Some(v)` w stronę `None` i kurczy wartość wewnętrzną |
| `Result<T, E>` | `Ok(gen(T))` lub `Err(gen(E))` | kurczy zawarty ładunek |
| `List<T>` | długość ∈ `[0..8]` z elementami z `gen(T)` | usuwa elementy, skraca długość o połowę, kurczy elementy |
| `(T1, T2, …)` | krotka konstruowana po składowych z generatora każdej pozycji | kurczy każdą pozycję niezależnie |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | przezroczysta otoczka nad `gen(T)` | dziedziczy wewnętrzne zachowanie kurczenia |

Typy spoza tego rejestru (takie jak rekordy zdefiniowane przez
użytkownika lub własne typy sumaryczne) zapisują ostrzeżenie w logu i
przechodzą awaryjnie na wartość jednostkową `()`, zamiast syntetyzować
pola strukturalne.

## Generatory sterowane typami uściślającymi {#refinement-driven-generators}

Typy uściślające w Verum opisują poprawne dziedziny na poziomie typów.
Środowisko PBT odczytuje te predykaty i generuje wartości wyłącznie w
obrębie granic — bez żadnej dodatkowej strategii:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Każde wywołanie otrzymuje 1 ≤ x ≤ 100. Bez wyjątków.
    assert(x * x >= 1);
}
```

Pod spodem funkcja `extract_bounds` przechodzi AST predykatu i zbiera
wszelkie proste porównania całkowitoliczbowe względem niejawnego
wiązania `it`. Rozpoznawane kształty to:

| Postać | Interpretacja |
|--------|---------------|
| `it == N` | ścisła równość — generator za każdym razem emituje `N` |
| `it < N`, `it <= N` | ograniczenie górne |
| `it > N`, `it >= N` | ograniczenie dolne |
| `N < it`, `N <= it`, `N > it`, `N >= it` | to samo, w odwróconym zapisie |
| `P1 && P2 && …` | część wspólna powyższych |

Wszystko bardziej złożone (wiązania inne niż `it`, wywołania funkcji,
typy sigma) cofa się do nieograniczonego generatora dla tego typu
bazowego. Jest to rozwiązanie celowe: powierzchnia typów uściślających
Verum stanowi nadzbiór tego, co środowisko PBT potrafi użytecznie
zdyskretyzować, a tryb awaryjny utrzymuje przewidywalność zachowania.

## Zintegrowane kurczenie (w stylu Hedgehog) {#integrated-shrinking-hedgehog-style}

Gdy własność zawiedzie, środowisko wykonuje zachłanne kurczenie, aby
znaleźć minimalny kontrprzykład. Każda wygenerowana wartość niesie
ze sobą własny przepis kurczenia, **łącznie** z granicami, w których
została wygenerowana — dzięki czemu kurczenie nigdy nie wychodzi poza
dziedzinę typu uściślającego:

- `Int { value, lo, hi }` kurczy się w stronę 0 przez połowienie i
  sąsiednie wartości, lecz pomija każdego kandydata spoza `[lo, hi]`.
- `Text { value, max_len }` kurczy się przez usuwanie znaków i
  połowienie długości, z poszanowaniem `max_len`.
- `Float(x)` kurczy się w stronę 0, potem `trunc(x)`, następnie `x/2`.
- `Bool(true)` kurczy się do `false`; `false` jest minimalne.
- `Ordering` kurczy `Less` i `Greater` do `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` oraz krotki kurczą się
  strukturalnie (preferując `None` lub krótsze listy) i rekurencyjnie
  kurczą wartości wewnętrzne.

Mechanizm kurczenia przechodzi niezależnie każdą pozycję wejściową,
sprawdza kolejnego kandydata i akceptuje pierwszego, który nadal
powoduje błąd. Gdy pozycji nie da się już bardziej skurczyć, przechodzi
dalej, aż do wyczerpania stałego budżetu 500 prób kurczenia na jedną
zawodzącą własność.

Patologiczny przykład — celowo błędna tożsamość:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // zawsze fałszywe dla x != ∞
}
```

Pierwsze uruchomienie daje:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Środowisko zredukowało ogromną losową liczbę całkowitą do `0` —
minimalnej wartości wciąż łamiącej własność — w jednym kroku kurczenia.

## Deterministyczne odtwarzanie i baza regresji {#deterministic-replay-the-regression-db}

Każde ziarno powodujące porażkę trafia do pliku `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Przy każdym kolejnym uruchomieniu `verum test` te ziarna **odtwarzają
się jako pierwsze** z ustawieniami `pinned_seed = true, runs = 1`.
Wynikają z tego trzy konsekwencje:

1. **Błędy zdarzające się raz na milion stają się trwałe.** Gdy tylko
   mechanizm uruchomieniowy natknie się na złe ziarno, zostaje ono
   utrwalone na stałe — aż do naprawienia błędu.
2. **Poprawki automatycznie czyszczą bazę.** Gdy odtworzone ziarno
   teraz przechodzi test, uchwycony przez nie błąd zniknął. Wpis jest
   od razu usuwany z bazy.
3. **Bazę można bezpiecznie zatwierdzać w repozytorium.** Plik jest
   niewielki, czytelny dla człowieka i stabilny między wydaniami
   (`schema: verum-pbt-regressions/v1`).

Zatwierdź tę bazę w repozytorium. Na świeżym klonie CI ponownie uruchomi
wszystkie historyczne zawodzące ziarna przed rozpoczęciem losowania —
zestaw testów *pamięta* o dawnych błędach.

## Atrybut `@property` {#the-property-attribute}

Atrybut przyjmuje nazwane argumenty:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Klucz | Typ | Domyślnie | Znaczenie |
|-------|-----|-----------|-----------|
| `runs` | `Int` | `256` | Dodatnia liczba iteracji. Nadpisanie stosowane wyłącznie do tej jednej własności (domyślnie `[test].proptest_cases`). |
| `seed` | `Int` | losowy | Przypięcie wykonania do pojedynczego ziarna. Gdy jest ustawione, środowisko wykonuje dokładnie jedną iterację, czyniąc z własności w praktyce test `@test` ze sztywno zakodowanym wejściem. Używane do blokowania regresji w CI. |

Umieść `@ignore` na własności, aby pominąć ją tak jak zwykły test `@test`:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Receptury {#recipes}

### Przejście tam i z powrotem koder–dekoder {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Przemienność, łączność, elementy neutralne {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Wobec modelu referencyjnego {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — zaufana
    assert_eq(mine, ref_);
}
```

Styl *„testuj mój kod względem modelu”* wyłapuje błędy, które umykają
testom jednostkowym — model wyznacza specyfikację, generator pokrywa
przestrzeń danych wejściowych, a rozbieżność stanowi błąd.

### Dane ograniczone {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Generator sterowany ograniczeniami typu uściślającego gwarantuje, że
testujemy wyłącznie prawidłowy zakres rozmiarów — bez potrzeby pisania
dedykowanej funkcji pomocniczej `gen_len_in_range(0, 8192)`.

## Uzasadnienie projektu {#design-rationale}

Implementacja PBT w Verum czerpie z dekad wcześniejszych rozwiązań:

| Framework | Co zapożyczyliśmy |
|-----------|-------------------|
| **QuickCheck** (Haskell, 2000) | Główna idea: własności + losowe dane wejściowe + kurczenie. |
| **Hypothesis** (Python) | Baza regresji, semantyka odtwarzania jako pierwszego, faworyzowanie przypadków brzegowych, automatyczne czyszczenie po naprawie. |
| **Hedgehog** (Haskell/F#) | Zintegrowane kurczenie — warianty kurczenia są częścią generowanej wartości, a nie osobną klasą typów `Shrink`. Eliminuje klasę błędów „mechanizm kurczenia rozjechał się z generatorem”. |
| **PropTest** (Rust) | Konwencje plikowej bazy regresji, wykrywanie regresji z progiem szumu. |
| **FastCheck** (JS) | Odtwarzanie przez krótki ciąg — nasza flaga odtwarzania `-Z test.property_seed=0x…`. |

Każdy wiersz tej tabeli to coś, co użytkownik Verum dostaje *za darmo*:
podsystem generatorów, baza regresji oraz ergonomia odtwarzania błędów
nie są doczepionymi bibliotekami — są wbudowane bezpośrednio w `verum test`.

## Pułapki {#gotchas}

- **Limit 100 mln operacji interpretera jest wyłączony wewnątrz środowiska PBT.**
  Benchmark lub własność wykonująca ciasną pętlę wewnętrzną w przeciwnym
  razie uderzyłaby w limit bezpieczeństwa Poziomu 0. Środowisko CLI
  zdejmuje ten limit zarówno dla `verum bench`, jak i wykonywania
  `@property`.
- **`@property` zawsze używa interpretera.** Podanie `--aot` w CLI tego
  nie zmienia: natywne pliki binarne nie przyjmują wstrzykiwania
  argumentów w każdej iteracji bez ponownego uruchamiania procesu.
  Mieszanie `@property` i `@test` w jednym pliku jest w porządku —
  `@test` normalnie respektuje `--tier`.
- **Wyłącznie granice widoczne w AST.** `Int{ it > 0 && it <= N }` z
  nazwaną stałą `N` działa, jeśli stała zostanie rozwinięta w trakcie
  parsowania; w przeciwnym razie środowisko wraca do wariantu
  nieograniczonego. W typach uściślających używanych przez `@property`
  preferuj literały wpisane bezpośrednio.
- **Kurczenie jest zachłanne, nie optymalne.** Dla bardzo dużych drzew
  wejściowych zachłanne przejście może zatrzymać się w minimum lokalnym,
  które wciąż dzieli dwa kroki od przypadku prawdziwie minimalnego.
  Budżet kurczenia jest ustalony na sztywno na 500 prób na zawodzącą
  własność, a `verum test` nie przyjmuje flagi CLI pozwalającej go
  zmienić.

## Powiązane tematy {#related}

- **[Narzędzia → Testowanie](/pl/docs/tooling/testing)** — ogólny przewodnik po testowaniu.
- **[Język → Typy uściślające](/pl/docs/language/refinement-types)** — typy odczytywane przez generator.
- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry)** — pełna semantyka atrybutów, w tym `@property`.
- **[Dokumentacja → Polecenia CLI](/pl/docs/reference/cli-commands)** — każda flaga polecenia `verum test`.
