---
sidebar_position: 35
title: Receptury testowania
description: "Dokumentacja Verum: Receptury testowania."
locale: "pl"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/pl/docs/cookbook/testing-recipes"
---

# Receptury testowania {#testing-recipes}

Krótkie fragmenty gotowe do skopiowania i wklejenia dla najczęstszych
wzorców testowania. Obszerniejsze omówienie znajdziesz w
**[Przewodniki → Najlepsze praktyki testowania](/pl/docs/guides/testing-best-practices)**.

## Szybki start {#quick-start}

Zweryfikuj niezmiennik odwracalności kodowania i dekodowania za pomocą wbudowanych
funkcji `assert`, `assert_eq` oraz `assert_ne` języka Verum (bez przyrostka makra `!`):

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Ściągawka atrybutów i asercji {#testing-cheat-sheet}

| Konstrukcja | Zastosowanie |
|---|---|
| `@test` | Test jednostkowy lub integracyjny wykrywany w `tests/*.vr` |
| `@test_case(a, b, expected)` | Parametryzowany wiersz testu tabelarycznego |
| `@property` | Losowy test własnościowy (domyślnie `256` przypadków + kurczenie) |
| `@should_panic` / `@ignore("reason")` | Sprawdzenie oczekiwanego `panic` / tymczasowo wyłączony test |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Wbudowane asercje (bez przyrostka `!`) |
| `assert_approx_eq(left, right, eps)` | Pozycyjna asercja tolerancji zmiennoprzecinkowej |

## Własność odwracalności (kodowanie → dekodowanie = identyczność) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Stosuj dla każdego serializatora: JSON, BSON, Protobuf oraz własnych
formatów binarnych. Środowisko testowe samo podsunie Ci liczby ujemne,
wartości MAX, MIN i przypadki brzegowe.

## Prawa algebraiczne {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Tożsamości algebraiczne to najtańsze testy własnościowe na świecie —
i natychmiast wyłapują regresje po refaktoryzacji.

## Różnicowanie z modelem referencyjnym {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — zaufane (sortuje w miejscu)
    assert_eq(mine, expected);
}
```

Testuj swój kod względem wolnej, ale oczywistej implementacji referencyjnej.
Rozbieżność oznacza błąd; własność pokrywa całą przestrzeń danych wejściowych.

## Ograniczone dane wejściowe sterowane uściśleniami {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

Generator odczytuje typ uściślający i trzyma się przedziału `[0, 8192]`;
mechanizm redukcji (shrinker) również przestrzega tej granicy. Nie jest
potrzebna żadna funkcja pomocnicza `gen_len_in_range(...)`.

## Idempotentność {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Wszystko, co powinno zbiegać do postaci kanonicznej: ujednolicanie wielkości
liter, normalizacja adresów URL, kanonizacja JSON, upraszczanie AST.

## Pary odwrotne {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — pełny cykl przez AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Ilekroć masz `f` oraz `f_inv`, własność `f_inv(f(x)) == x`
(lub `f(f_inv(y)) == y`) daje pokrycie za darmo.

## Test asynchroniczny z limitem czasu {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Runner obsługuje `async fn` automatycznie; ustawienie `[test].timeout_secs`
w manifeście stanowi zewnętrzne zabezpieczenie.

## Zamockowany kontekst (DI) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

Bloki `provide Ctx = value { ... }` ograniczają zasięg mocków; konfiguracja
produkcyjna jest przywracana po wyjściu z bloku. Wszystko, co w produkcji
korzysta z `using [X]`, staje się w testach wstrzykiwalne.

## Testowanie ścieżki paniki {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // Druga biegunowość w tym samym teście: legalna wypłata NIE może zostać
    // przechwycona. Jednostronne sprawdzenie przeszłoby równie łatwo przy
    // `catch_unwind`, który zawsze zwraca `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` zwraca `Result<T, PanicInfo>` — nigdy `Result<T, Text>` —
dzięki czemu możesz zbadać przechwyconą wartość `PanicInfo` oraz zweryfikować
zarówno ścieżkę wywołującą panikę, jak i ścieżkę bez niej. Dla prostych asercji
zwracających `Unit`, które muszą jedynie potwierdzić wystąpienie paniki,
`core.base.panic.assert_panics(f)` deleguje bezpośrednio do `catch_unwind(f)` i
kończy się błędem, jeśli `f` powróci normalnie.

:::caution{title="Dwie pułapki przy przechwytywaniu paniki"}
**Pułapka czasu wykonania nie jest paniką.** `catch_unwind(|| { let _ = 10 / 0; })`
NIE zwraca `Err` — dzielenie przez zero przerywa program błędem
`Division by zero`, zanim rozpocznie się jakiekolwiek odwijanie stosu.
Przechwytywalne są wyłącznie jawne wywołania `panic(…)` (oraz zbudowane na
nich funkcje asercji, w tym `assert` i `unreachable`).

**Ciało domknięcia kończące się instrukcją.** W przypadku generycznego
`catch_unwind<T, F: fn() -> T>` domknięcie, którego ciało kończy się średnikiem
(`|| { something_bad(); }`), może nie wywnioskować `T = Unit`. Zakończ blok
jawnym `()`, albo zapisz ciało jako wyrażenie — `|| something_bad()`.
:::

## Parametryzowany test regresji {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // historyczny błąd Unicode
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Dodawaj nowy wiersz za każdym razem, gdy pojawi się błąd; pozycja `[6]`
staje się zapisem historycznym.

## Migawka przez stdout {#snapshot-via-stdout}

Przechwytuj wygenerowane wyjście i porównuj z plikiem wzorcowym (golden file)
zapisanym w repozytorium. Przydatne dla każdego kodu, którego kontraktem
jest *„wytwórz dokładnie ten tekst”* — formaterów błędów, generatorów kodu,
pretty-printerów, ekranów pomocy CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Zaktualizuj plik wzorcowy, gdy wyjście zmienia się celowo:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Izolowanie niestabilnego testu {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* wywołanie sieciowe */ }
```

```bash
verum test                          # pomija ten test
verum test --include-ignored        # uruchamia go ręcznie
verum test --ignored                # tylko pula testów niestabilnych / pominiętych
```

Nie usuwaj niestabilnych testów — są jedynym sygnałem, że coś jest nie tak.
Oznacz je i napraw później.

## Sprawdzanie regresji wydajności w CI {#bench-regression-check-in-ci}

```bash
# przed zmianą: zapisz aktualne wyniki (tworzy target/bench/main.json)
verum bench --aot --save-baseline main

# po zmianie: wypisz tabelę porównawczą z testem istotności
verum bench --aot --baseline main --noise-threshold 5.0

# maszynowo czytelny JSON (verum-bench/v1) dla bramki CI względem target/bench/main.json
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Regresja = mediana zwolniła o więcej niż próg ORAZ 95% przedziały ufności
nie nakładają się na siebie. Oba warunki muszą być spełnione.

## Zobacz także {#see-also}

- **[Przewodniki → Najlepsze praktyki testowania](/pl/docs/guides/testing-best-practices)** — reguły projektowe i antywzorce.
- **[Samouczki → Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough)** — pełna ścieżka dewelopera.
- **[Narzędzia → Testowanie własnościowe](/pl/docs/tooling/property-testing)** — dokumentacja generatorów i shrinkerów.
- **[Książka kucharska → Predykaty przyjazne refleksji](/pl/docs/cookbook/logic-functions)** — dowody nad niezmiennikami kontra PBT.
