---
sidebar_position: 35
title: "Recetas de pruebas"
description: "Documentación de Verum: Recetas de pruebas."
locale: "es"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/es/docs/cookbook/testing-recipes"
---

# Recetas de pruebas {#testing-recipes}

Fragmentos cortos, listos para copiar y pegar, con los patrones de pruebas más
habituales. Para una exposición más extensa, consulta
**[Guías → Buenas prácticas de pruebas](/es/docs/guides/testing-best-practices)**.

## Inicio rápido {#quick-start}

Verifica un invariante de ida y vuelta de codificación y decodificación usando las funciones
integradas `assert`, `assert_eq` y `assert_ne` de Verum (sin sufijo de macro `!`):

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

## Hoja de referencia de atributos y aserciones {#testing-cheat-sheet}

| Construcción | Propósito |
|---|---|
| `@test` | Prueba unitaria o de integración detectada en `tests/*.vr` |
| `@test_case(a, b, expected)` | Fila parametrizada de prueba basada en tabla |
| `@property` | Prueba de propiedades aleatoria (por defecto `256` casos + reducción) |
| `@should_panic` / `@ignore("reason")` | Verificación de pánico esperado / prueba fijada temporalmente |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Aserciones integradas (sin sufijo `!`) |
| `assert_approx_eq(left, right, eps)` | Aserción posicional de tolerancia en punto flotante |

## Propiedad de ida y vuelta (codificar → decodificar = identidad) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Úsalo para todo serializador: JSON, BSON, Protobuf o tus propios formatos
binarios. El arnés de pruebas te lanzará negativos, MAX, MIN y casos límite
gratis.

## Leyes algebraicas {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Las identidades algebraicas son las pruebas de propiedades más baratas del
mundo — y detectan regresiones tras refactorizaciones al instante.

## Diferencial respecto a un modelo de referencia {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — confiable (ordena in situ)
    assert_eq(mine, expected);
}
```

Prueba tu código frente a una referencia lenta pero obvia. La divergencia es
el error; la propiedad cubre todo el espacio de entradas.

## Entradas acotadas guiadas por refinamientos {#bounded-refinement-driven-inputs}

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

El generador lee el refinamiento y se mantiene en `[0, 8192]`; el reductor
(*shrinker*) también respeta la cota. No hace falta ningún auxiliar
`gen_len_in_range(...)`.

## Idempotencia {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Cualquier operación que deba converger a una forma canónica: plegado de
mayúsculas/minúsculas, normalización de URL, canonicalización JSON,
simplificación de AST.

## Pares inversos {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — ida y vuelta vía AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Siempre que tengas `f` y `f_inv`, la propiedad `f_inv(f(x)) == x` (o
`f(f_inv(y)) == y`) es cobertura gratuita.

## Prueba asíncrona con tiempo de espera {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

El ejecutor maneja `async fn` automáticamente; la configuración
`[test].timeout_secs` del manifiesto actúa como límite de seguridad externo.

## Contexto simulado (inyección de dependencias) {#mocked-context-di}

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

Los bloques `provide Ctx = value { ... }` acotan los mocks; el cableado de producción se
restaura al salir. Todo lo que use `using [X]` en producción se vuelve
inyectable en pruebas.

## Probar una ruta de pánico {#testing-a-panic-path}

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

    // La otra polaridad, en la misma prueba: un retiro válido NO debe
    // ser capturado. Una comprobación unilateral pasaría igual frente a un
    // `catch_unwind` que siempre responda `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` devuelve `Result<T, PanicInfo>` —nunca `Result<T, Text>`— para
que puedas inspeccionar el `PanicInfo` capturado y verificar tanto la ruta con
pánico como la ruta sin pánico. Para aserciones simples que devuelven `Unit` y
solo necesitan confirmar que ocurrió un pánico, `core.base.panic.assert_panics(f)`
delega directamente en `catch_unwind(f)` y falla si `f` retorna con normalidad.

:::caution{title="Dos trampas al capturar pánicos"}
**Una trampa en tiempo de ejecución no es un pánico.**
`catch_unwind(|| { let _ = 10 / 0; })` NO devuelve `Err`: la división por cero
aborta con `Division by zero` antes de que empiece cualquier desenrollado
(*unwind*). Solo un `panic(…)` explícito (y los auxiliares de aserción
construidos sobre él, incluidos `assert` y `unreachable`) es capturable.

**Un cuerpo de clausura que termina en una sentencia.** Con el genérico
`catch_unwind<T, F: fn() -> T>`, una clausura cuyo cuerpo termine en punto y
coma (`|| { something_bad(); }`) puede no inferir `T = Unit`. Termina el bloque
con un `()` explícito o escribe el cuerpo como una expresión:
`|| something_bad()`.
:::

## Regresión parametrizada {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // error histórico de Unicode
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Añade una fila cada vez que aparezca un error; `[6]` se convierte en el
registro histórico.

## Instantánea vía stdout {#snapshot-via-stdout}

Captura la salida renderizada y compárala contra un archivo dorado (*golden*)
guardado en el repositorio. Útil para cualquier código cuyo contrato sea
*«producir este texto exacto»*: formateadores de errores, generación de
código, impresores bonitos o pantallas de ayuda de CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Actualiza el archivo dorado cuando la salida cambie intencionadamente:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Aislar una prueba inestable {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* llamada de red */ }
```

```bash
verum test                          # la omite
verum test --include-ignored        # la ejecuta manualmente
verum test --ignored                # solo la pila de omitidas/inestables
```

No borres las pruebas inestables: son la única señal de que algo anda mal.
Márkalas y corrígelas más adelante.

## Comprobación de regresiones de rendimiento en CI {#bench-regression-check-in-ci}

```bash
# antes del cambio: fija los números actuales (escribe target/bench/main.json)
verum bench --aot --save-baseline main

# después del cambio: muestra tabla comparativa con comprobación de significancia
verum bench --aot --baseline main --noise-threshold 5.0

# JSON legible por máquina (verum-bench/v1) para una puerta CI contra target/bench/main.json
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

Regresión = la mediana se volvió más lenta por encima del umbral Y los
intervalos de confianza del 95 % no se solapan. Ambas condiciones deben
cumplirse.

## Véase también {#see-also}

- **[Guías → Buenas prácticas de pruebas](/es/docs/guides/testing-best-practices)** — reglas de diseño y antipatrones.
- **[Tutoriales → Recorrido de pruebas](/es/docs/tutorials/testing-walkthrough)** — experiencia completa de desarrollo.
- **[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing)** — referencia del generador y del reductor.
- **[Recetario → Predicados aptos para reflexión](/es/docs/cookbook/logic-functions)** — demostraciones sobre invariantes frente a PBT.
