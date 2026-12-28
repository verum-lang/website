---
sidebar_position: 35
title: Ricette di test
description: "Documentazione di Verum: Ricette di test."
locale: "it"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/it/docs/cookbook/testing-recipes"
---

# Ricette di test {#testing-recipes}

Frammenti brevi, pronti per il copia-e-incolla, per i pattern di test più
frequenti. Per la trattazione estesa consulta **[Guide → Buone pratiche per i
test](/it/docs/guides/testing-best-practices)**.

## Avvio rapido {#quick-start}

Verifica un invariante di round-trip encode/decode usando le funzioni integrate
`assert`, `assert_eq` e `assert_ne` di Verum (senza suffisso `!` da macro):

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

## Tabella rapida di attributi e asserzioni {#testing-cheat-sheet}

| Costrutto | Scopo |
|---|---|
| `@test` | Test unitario o di integrazione individuato in `tests/*.vr` |
| `@test_case(a, b, expected)` | Riga di test parametrizzato guidato da tabella |
| `@property` | Property test randomizzato (predefinito `256` casi + shrinking) |
| `@should_panic` / `@ignore("reason")` | Verifica di panic atteso / test temporaneamente escluso |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Asserzioni integrate (senza suffisso `!`) |
| `assert_approx_eq(left, right, eps)` | Asserzione posizionale con tolleranza in virgola mobile |

## Proprietà di round-trip (encode → decode = identità) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Usala per ogni serializzatore: JSON, BSON, Protobuf, i tuoi formati binari.
L'infrastruttura di test ti fornirà gratuitamente numeri negativi, MAX, MIN e
casi limite.

## Leggi algebriche {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Le identità algebriche sono i property test più economici al mondo — e
intercettano all'istante le regressioni da refactoring.

## Test differenziale rispetto a un modello di riferimento {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — fidata (ordina in place)
    assert_eq(mine, expected);
}
```

Metti alla prova il tuo codice confrontandolo con un riferimento lento ma ovvio.
La divergenza è il bug; la proprietà copre l'intero spazio degli input.

## Input limitati guidati dai tipi di raffinamento {#bounded-refinement-driven-inputs}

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

Il generatore legge il raffinamento e rimane in `[0, 8192]`; anche lo
shrinker rispetta il limite. Non serve alcun helper `gen_len_in_range(...)`.

## Idempotenza {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Qualsiasi cosa debba convergere verso una forma canonica: case folding,
normalizzazione di URL, canonicalizzazione JSON, semplificazione di AST.

## Coppie inverse {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — round-trip tramite AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Ogni volta che hai `f` e `f_inv`, la proprietà `f_inv(f(x)) == x`
(oppure `f(f_inv(y)) == y`) offre copertura gratuita.

## Test asincrono con timeout {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Il runner gestisce automaticamente `async fn`; l'impostazione del manifest
`[test].timeout_secs` funge da barriera di sicurezza esterna.

## Contesto simulato (DI) {#mocked-context-di}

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

I blocchi `provide Ctx = value { ... }` delimitano l'ambito dei mock; il
cablaggio di produzione viene ripristinato all'uscita. Tutto ciò che usa
`using [X]` in produzione diventa iniettabile nei test.

## Testare un percorso di panic {#testing-a-panic-path}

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

    // La polarità opposta, nello stesso test: un prelievo valido NON deve
    // essere catturato. Un controllo unilaterale passerebbe anche con una
    // `catch_unwind` che risponde sempre `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` restituisce `Result<T, PanicInfo>` — mai `Result<T, Text>` —
così puoi ispezionare il `PanicInfo` catturato e verificare sia il percorso
in panic sia quello senza panic. Per semplici asserzioni che restituiscono
`Unit` e devono soltanto confermare che si è verificato un panic,
`core.base.panic.assert_panics(f)` delega direttamente a `catch_unwind(f)` e
fallisce se `f` ritorna normalmente.

:::caution{title="Due insidie quando si catturano i panic"}
**Una trap a runtime non è un panic.** `catch_unwind(|| { let _ = 10 / 0; })`
NON restituisce `Err` — la divisione per zero interrompe l'esecuzione con
`Division by zero` prima che inizi qualsiasi unwind. Solo un `panic(…)`
esplicito (e gli helper di asserzione costruiti su di esso, inclusi `assert`
e `unreachable`) è catturabile.

**Un corpo di closure che termina con un'istruzione.** Con il generico
`catch_unwind<T, F: fn() -> T>`, una closure il cui corpo termina con un
punto e virgola (`|| { something_bad(); }`) potrebbe non riuscire a inferire
`T = Unit`. Termina il blocco con un `()` esplicito oppure scrivi il corpo
come espressione — `|| something_bad()`.
:::

## Regressione parametrizzata {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // bug storico su Unicode
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Aggiungi una riga ogni volta che emerge un bug; `[6]` diventa la traccia
storica.

## Snapshot tramite stdout {#snapshot-via-stdout}

Cattura l'output renderizzato e confrontalo con un file golden salvato nel
repository. Utile per qualsiasi codice il cui contratto sia *«produci questo
esatto testo»* — formattatori di errori, generazione di codice, pretty-printer,
schermate di aiuto da CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Aggiorna il file golden quando l'output cambia intenzionalmente:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Isolare un test instabile {#locking-down-a-flake}

```verum
@test
@ignore("dipende dalla rete — solo esecuzione manuale")
fn fetches_real_data() { /* chiamata di rete */ }
```

```bash
verum test                          # lo salta
verum test --include-ignored        # lo esegue manualmente
verum test --ignored                # solo l'insieme dei test instabili/saltati
```

Non eliminare i test instabili — sono l'unico segnale che qualcosa non va.
Contrassegnali, correggili in seguito.

## Verifica di regressione dei benchmark in CI {#bench-regression-check-in-ci}

```bash
# pre-modifica: fissa i numeri attuali (scrive target/bench/main.json)
verum bench --aot --save-baseline main

# post-modifica: stampa una tabella affiancata con verifica di significatività
verum bench --aot --baseline main --noise-threshold 5.0

# JSON leggibile da macchina (verum-bench/v1) per un gate CI rispetto a target/bench/main.json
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

Regressione = la mediana è rallentata oltre la soglia E gli intervalli di
confidenza al 95 % non si sovrappongono. Entrambe le condizioni devono valere.

## Vedi anche {#see-also}

- **[Guide → Buone pratiche per i test](/it/docs/guides/testing-best-practices)** — regole di progettazione e anti-pattern.
- **[Tutorial → Percorso guidato sui test](/it/docs/tutorials/testing-walkthrough)** — percorso completo per lo sviluppatore.
- **[Strumenti → Property testing](/it/docs/tooling/property-testing)** — riferimento per generatori e shrinker.
- **[Ricettario → Predicati compatibili con la riflessione](/it/docs/cookbook/logic-functions)** — dimostrazioni sugli invarianti rispetto al PBT.
