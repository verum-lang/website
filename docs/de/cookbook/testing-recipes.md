---
sidebar_position: 35
title: Test-Rezepte
description: "Verum-Dokumentation: Test-Rezepte."
locale: "de"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/de/docs/cookbook/testing-recipes"
---

# Test-Rezepte {#testing-recipes}

Kurze, direkt kopierbare Snippets für die am häufigsten vorkommenden
Testmuster. Eine ausführlichere Darstellung finden Sie unter
**[Leitfäden → Best Practices für Tests](/de/docs/guides/testing-best-practices)**.

## Schnellstart {#quick-start}

Überprüfen Sie eine Encode/Decode-Round-Trip-Invariante mit den in Verum eingebauten
Funktionen `assert`, `assert_eq` und `assert_ne` (ohne `!`-Makrosuffix):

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

## Spickzettel für Attribute und Assertions {#testing-cheat-sheet}

| Konstrukt | Zweck |
|---|---|
| `@test` | Unit- oder Integrationstest, gefunden unter `tests/*.vr` |
| `@test_case(a, b, expected)` | Parametrisierte Zeile eines tabellengesteuerten Tests |
| `@property` | Randomisierter Property-Test (standardmäßig `256` Fälle + Shrinking) |
| `@should_panic` / `@ignore("reason")` | Erwarteter Panic-Check / vorübergehend gepinnter Test |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Eingebaute Assertions (ohne `!`-Suffix) |
| `assert_approx_eq(left, right, eps)` | Positionale Gleitkomma-Toleranz-Assertion |

## Round-Trip-Eigenschaft (encode → decode = Identität) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Nutzen Sie das für jeden Serialisierer: JSON, BSON, Protobuf, eigene
Binärformate. Der Test-Harness wirft Ihnen automatisch negative Zahlen, MAX,
MIN und Randfälle zu.

## Algebraische Gesetze {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Algebraische Identitäten sind die günstigsten Property-Tests der Welt —
und sie fangen Refactoring-Regressionen sofort ab.

## Referenzmodell-Differentialtest {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — vertrauenswürdig (sortiert in-place)
    assert_eq(mine, expected);
}
```

Testen Sie Ihren Code gegen eine langsame, aber offensichtliche Referenz.
Jede Abweichung ist der Bug; die Eigenschaft deckt den gesamten Eingaberaum
ab.

## Begrenzte verfeinerungsgesteuerte Eingaben {#bounded-refinement-driven-inputs}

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

Der Generator liest die Verfeinerung und bleibt in `[0, 8192]`; auch der
Shrinker respektiert die Schranke. Kein `gen_len_in_range(...)`-Helfer
nötig.

## Idempotenz {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Alles, was zu einer kanonischen Form konvergieren soll: Case-Folding,
URL-Normalisierung, JSON-Kanonisierung, AST-Vereinfachung.

## Inverse Paare {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — Round-Trip über den AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Immer wenn Sie `f` und `f_inv` haben, bietet die Eigenschaft
`f_inv(f(x)) == x` (oder `f(f_inv(y)) == y`) kostenlose Abdeckung.

## Async-Test mit Timeout {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Der Runner behandelt `async fn` automatisch; die Manifest-Einstellung
`[test].timeout_secs` bildet die äußere Leitplanke.

## Gemockter Kontext (DI) {#mocked-context-di}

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

`provide Ctx = value { ... }`-Blöcke grenzen den Gültigkeitsbereich der Mocks ab; beim
Verlassen wird die Produktionsverdrahtung wiederhergestellt. Alles, was in
der Produktion `using [X]` nutzt, wird in Tests injizierbar.

## Einen Panic-Pfad testen {#testing-a-panic-path}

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

    // Die andere Polarität im selben Test: eine zulässige Abhebung darf
    // NICHT abgefangen werden. Eine einseitige Prüfung besteht genauso gut
    // gegen ein `catch_unwind`, das immer `Err` zurückgibt.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` gibt `Result<T, PanicInfo>` zurück — niemals `Result<T, Text>` —
sodass Sie das abgefangene `PanicInfo` inspizieren und sowohl den Panic-Pfad
als auch den regulären Pfad verifizieren können. Für einfache Zusicherungen mit
Rückgabetyp `Unit`, die lediglich bestätigen sollen, dass ein Panic aufgetreten
ist, delegiert `core.base.panic.assert_panics(f)` direkt an
`catch_unwind(f)` und schlägt fehl, falls `f` normal zurückkehrt.

:::caution{title="Zwei Fallstricke beim Abfangen von Panics"}
**Ein Laufzeit-Trap ist kein Panic.** `catch_unwind(|| { let _ = 10 / 0; })`
liefert NICHT `Err` — Division durch null bricht mit `Division by zero` ab,
bevor irgendein Unwind beginnt. Nur ein explizites `panic(…)` (und die darauf
aufbauenden Assertion-Helfer, einschließlich `assert` und `unreachable`) ist
abfangbar.

**Ein Closure-Rumpf, der mit einer Anweisung endet.** Bei generischem
`catch_unwind<T, F: fn() -> T>` kann bei einer Closure, deren Rumpf mit einem
Semikolon endet (`|| { something_bad(); }`), die Inferenz für `T = Unit`
fehlschlagen. Beenden Sie den Block mit einem expliziten `()`, oder schreiben
Sie den Rumpf als Ausdruck — `|| something_bad()`.
:::

## Parametrisierte Regression {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // historischer Unicode-Bug
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Fügen Sie immer dann eine Zeile hinzu, wenn ein Fehler auftaucht; `[6]`
wird zur historischen Aufzeichnung.

## Snapshot über stdout {#snapshot-via-stdout}

Erfassen Sie gerenderte Ausgabe und vergleichen Sie sie mit einer im
Repository eingecheckten Golden-Datei. Nützlich für jeden Code, dessen
Vertrag lautet *„erzeuge exakt diesen Text“* — Fehlerformatierer, Codegen,
Pretty-Printer, CLI-Hilfebildschirme:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Aktualisieren Sie die Golden-Datei, wenn sich die Ausgabe absichtlich ändert:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Einen instabilen Test (Flake) eingrenzen {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* Netzwerkaufruf */ }
```

```bash
verum test                          # überspringt ihn
verum test --include-ignored        # führt ihn manuell aus
verum test --ignored                # nur die instabilen/übersprungenen Tests
```

Löschen Sie instabile Tests nicht — sie sind das einzige Signal dafür, dass
etwas nicht stimmt. Markieren Sie sie und beheben Sie sie später.

## Benchmark-Regressionsprüfung in CI {#bench-regression-check-in-ci}

```bash
# vor der Änderung: aktuelle Zahlen festhalten (schreibt target/bench/main.json)
verum bench --aot --save-baseline main

# nach der Änderung: Vergleichstabelle mit Signifikanzprüfung ausgeben
verum bench --aot --baseline main --noise-threshold 5.0

# maschinenlesbares JSON (verum-bench/v1) für ein CI-Gate gegen target/bench/main.json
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

Regression = Der Median ist um mehr als den Schwellenwert langsamer geworden
UND die 95-%-Konfidenzintervalle überlappen sich nicht. Beide Bedingungen
müssen erfüllt sein.

## Siehe auch {#see-also}

- **[Leitfäden → Best Practices für Tests](/de/docs/guides/testing-best-practices)** — Entwurfsregeln und Anti-Patterns.
- **[Tutorials → Testing-Walkthrough](/de/docs/tutorials/testing-walkthrough)** — vollständiger Entwickler-Durchlauf.
- **[Tooling → Property-Testing](/de/docs/tooling/property-testing)** — Generator- und Shrinker-Referenz.
- **[Kochbuch → Reflexionsfreundliche Prädikate](/de/docs/cookbook/logic-functions)** — Beweise über Invarianten vs. PBT.
