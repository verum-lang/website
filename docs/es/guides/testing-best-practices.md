---
sidebar_position: 7
title: Mejores prácticas de pruebas
description: "Documentación de Verum: Mejores prácticas de pruebas."
locale: "es"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/es/docs/guides/testing-best-practices"
---

# Mejores prácticas de pruebas {#testing-best-practices}

Una guía completa para escribir baterías de pruebas mantenibles, rápidas y *fiables*
en Verum. Cada recomendación aquí coincide con el ejecutor de pruebas: todos los
atributos, aserciones y opciones de CLI mostrados en los ejemplos son compatibles con
`verum test` y `verum bench`.

:::tip{title="Basado en el ejecutor de pruebas verum"}
Todas las llamadas de aserción, atributos y opciones de CLI mostrados a continuación
corresponden a la implementación del ejecutor en `test.rs`, `property.rs` y `bench.rs`,
junto con `core/base/panic.vr`. Los mocks basados en contextos utilizan enlaces estándar
`provide` con implementaciones falsas definidas por el usuario.
:::

Para la interfaz de usuario (comandos, formatos de salida, base de datos de regresiones),
consulta **[Herramientas → Pruebas](/es/docs/tooling/testing)** y **[Herramientas →
Pruebas basadas en propiedades](/es/docs/tooling/property-testing)**. Esta página trata sobre
*cómo usarlas bien*.

## Inicio rápido {#quick-start}

Mantén las comprobaciones unitarias deterministas y basadas en tablas con las funciones integradas `assert_eq` y `assert_ne` de Verum:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## En resumen {#tl-dr}

1. Usa `@property` por defecto frente a `@test` siempre que la función reciba
   entradas tipadas: los generadores guiados por refinamientos dan cobertura gratuita.
2. Una aserción por ruta de prueba; deja que el informe por prueba del arnés
   te indique qué ruta falló.
3. Marca las pruebas lentas con `@ignore("…")` en lugar de
   comentarlas: `--include-ignored` las mantiene ejecutables.
4. Usa `@test_case` para pruebas basadas en tablas; evita un bucle `for`
   dentro de una sola prueba: un sufijo `[N]` da direcciones de fallo precisas.
5. Protege las comparaciones de flotantes con `assert_approx_eq`. Siempre.
6. Haz commit de `target/test/pbt-regressions.json`: hace permanentes las fallas
   intermitentes y la CI vuelve a protegerte frente a cada una.
7. El nivel predeterminado es AOT por una razón: `--interp` para iteración rápida en bucle
   interno, `--aot` para la compilación que ejecutará el usuario.
8. Prefiere `--format junit` en CI; pretty/terse para humanos. JSON es para
   cuando quieres un panel personalizado.

## Nomenclatura, estructura y alcance {#naming-layout-scope}

### Dónde van los archivos {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # código de producción
├── tests/
│   ├── arith.vr         # un archivo .vr por área cohesiva
│   ├── parser.vr
│   └── fixtures/        # archivos golden, snapshots, fixtures JSON
└── verum.toml
```

`verum test` recorre `tests/*.vr` recursivamente. Cada archivo se analiza y
compila de forma independiente. El nombre base del archivo se convierte en la etiqueta de módulo
en la salida de pruebas: `tests/arith.vr` → `arith::test_name`.

### Cómo nombrar las pruebas {#naming-tests}

Elige nombres que se lean como afirmaciones *sobre el sistema*, no como órdenes
*al ejecutor de pruebas*:

```verum
// bien — se lee como una afirmación
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// evitar — repite lo obvio
@test fn test_list() { … }
@test fn check_thing() { … }
```

Agrupa afirmaciones relacionadas en un solo archivo. Un nombre de prueba aislado entre un mar
de pruebas sin relación resulta difícil de encontrar más adelante.

### Un ámbito por archivo {#one-concern-per-file}

Si `tests/parser.vr` crece por encima de ~20 pruebas cubriendo ámbitos disjuntos
(p. ej. lexer + parser + diffing de AST), divídelo. El ejecutor compila a
granularidad de archivo; archivos más pequeños iteran más rápido al editar.

## Aserciones — elige la adecuada {#assertions-pick-the-right-one}

| Situación | Aserción |
|-----------|-----------|
| Predicado booleano | `assert(cond, "msg")` |
| Igualdad en tipos `Eq` | `assert_eq(left, right)` |
| Desigualdad | `assert_ne(a, b)` |
| Comparación de flotantes | `assert_approx_eq(a, b, tol)` |
| Comprobación de rango | `assert_between(v, lo, hi)` |
| Lista en orden ascendente | `assert_is_sorted(&xs)` |
| Pertenencia | `assert_contains(&xs, &needle)` |
| Pánico esperado | `catch_unwind(\|\| risky())` (de `core.base.panic`) |
| Éxito en Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Fallo en Optional/Result | `assert_none`, `assert_err` |

Un tercer literal de cadena en `assert_eq` o `assert_ne` dota al fallo de un mensaje específico para la prueba.

### Comparación de flotantes — el error que nunca debes escribir {#float-comparison-the-one-bug-to-never-write}

```verum
// Incorrecto. 0.1 + 0.2 != 0.3 en IEEE 754. Esta prueba falla en CPUs reales.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Correcto.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

La tolerancia predeterminada es `1e-9`; ajústala al alza o a la baja por prueba según el
error esperado de la operación.

### Mensajes personalizados — di qué anda mal, no qué falló {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// ruido — la macro de aserción ya me dice que X != Y
assert_eq(a, b, "values not equal");

// señal — ahora sé por qué pudo haber ocurrido
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` frente a `@property` — un árbol de decisión {#test-vs-property-a-decision-tree}

```
¿La función recibe parámetros tipados que corresponden a generadores PBT
(Bool, Int, Int refinado, Float, Text, Maybe, Result, List, Ordering, tuplas)?
├── Sí
│   ├── ¿La propiedad es "para TODAS las entradas en el dominio X, P se cumple"? →  @property
│   ├── ¿Solo unos pocos casos concretos?                                      →  @test_case (parametrizar)
│   └── ¿Un único caso elegido manualmente?                                    →  @test
└── No (muta estado, dependiente de E/S, asíncrona, tipo personalizado no soportado por PBT)
    └── @test
```

**Ejemplos:**

```verum
// afirmación sobre todos los enteros — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// casos límite elegidos manualmente — @test_case acepta literales escalares (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 da la vuelta a Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// muta estado, sin parámetros — @test simple
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Pruebas basadas en propiedades — diseño para reducción (*shrinking*) {#property-tests-designing-for-shrinking}

El arnés reduce cada contraejemplo hasta un mínimo. Para obtener reducciones
útiles, escribe propiedades de forma que **las entradas fallidas más pequeñas sigan siendo
válidas**:

```verum
// Bien — cada Int es una entrada válida, se reduce libremente.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Mal — la propiedad solo se activa en listas no vacías; el reductor no puede
// reducir xs a [] por el retorno temprano, así que los fallos terminan en
// la longitud aleatoria que tocó al RNG, no en la mínima fallida.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Bien — construye una lista no vacía a partir de un elemento cabeza y una cola
// separados para que toda entrada generada sea válida y `tail` se reduzca libremente a [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

En caso de duda, ejecuta `verum test --filter your_prop` dos veces y revisa
las semillas en la base de datos de regresiones. Si fallos repetidos se reducen al
mismo valor mínimo, tu propiedad está bien formulada.

### Elección de `runs` y `seed` {#picking-runs-and-seed}

```verum
// Predeterminado — ejecuta `[test].proptest_cases` (256 por defecto).
@property fn fast(x: Int) { … }
```

Configura la cantidad de casos y la semilla de reproducción determinista en `verum.toml`
(`[test].proptest_cases` y `[test].property_seed = "0x..."`) o mediante
anulaciones por CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Los argumentos con nombre por prueba como `@property(runs = ...)` o
`@property(seed = ...)` no son analizados actualmente por el manejador de
argumentos de atributos y se ignoran en tiempo de ejecución.)

## `@test_case` — pruebas basadas en tablas bien hechas {#testcase-table-driven-tests-done-right}

Cada invocación `@test_case` genera una prueba `name[N]`. El ejecutor
informa cada una por separado: los fallos señalan la fila exacta.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — cuenta caracteres, no bytes
@test_case("a\u{0301}", 2)      // compuesto: a + acento combinante
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Salida:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← fila del carácter compuesto
```

**Antipatrón: un bucle `for` dentro de una sola prueba:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

El primer fallo detiene el bucle; no te enteras de las filas
siguientes hasta que corriges la primera. Con `@test_case` cada fila se ejecuta
de forma independiente y ves toda la superficie de fallos de una sola vez.

## Ignorar pruebas — deja un rastro documentado {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Ejecuta todas las pruebas incluyendo las ignoradas:
```bash
verum test --include-ignored
```

Ejecuta *solo* las ignoradas (p. ej., cuando estés clasificando la lista de pruebas inestables):
```bash
verum test --ignored
```

El argumento `reason` es prosa opcional; inclúyelo siempre para que las pruebas
omitidas sigan siendo autodocumentadas.

## Filtrado, coincidencia exacta y la vía de escape `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# coincidencia de subcadena — rápida y aproximada
verum test --filter parser

# coincidencia exacta — cuando el filtro es demasiado amplio
verum test --filter "parser::handles_empty_input" --exact

# filtro negativo — excluye algo que coincide por subcadena con demasiado
# entusiasmo. Repetible.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Lógica de filtrado:
1. `--filter` conserva cualquier nombre que contenga la cadena (o que coincida exactamente con `--exact`).
2. `--skip <PAT>` elimina cualquier nombre restante que contenga `PAT`.
3. `--ignored` / `--include-ignored` refinan aún más el conjunto activo.

## Elección de nivel — cuándo usar cada uno {#tier-choice-when-to-use-which}

`verum test --interp` (Nivel 0):

| Úsalo para | No lo uses para |
|------------|------------------|
| Iteración en bucle interno durante el desarrollo | Pruebas de integración que ejecutan subprocesos |
| Reproducir un fallo de `@property` con diagnósticos completos | Instrumentación de cobertura (`--coverage` se dirige a compilaciones AOT) |
| Pruebas que ejercitan intensivamente primitivas FFI | Comprobación final previa al merge |

`verum test --aot` (Nivel 1, predeterminado):

| Úsalo para | No lo uses para |
|------------|------------------|
| Puertas de CI y validación de SDK independiente | Retroalimentación local rápida (el calentamiento de LLVM es real) |
| Validación nativa equivalente a lanzamiento | Reproducciones de una sola prueba durante la depuración |
| Aserciones de rendimiento en condiciones reales | Ediciones interactivas en bucle interno |

Cuando AOT y el intérprete discrepan, la discrepancia *es el error*. Abre
un informe.

## Paralelismo de pruebas {#test-parallelism}

En `verum.toml`:

```toml
[test]
parallel     = true        # predeterminado: true (pon false para ejecución en serie)
timeout_secs = 60          # predeterminado: 60; 0 = sin límite de tiempo por prueba
```

Anulación por CLI para el número de hilos cuando `parallel = true` (por defecto,
`--aot` utiliza 2 trabajadores para acotar la memoria concurrente de LLVM,
mientras que `--interp` usa el número de CPU del host):

```bash
verum test --test-threads 4    # limita a 4 trabajadores
verum test --test-threads 1    # serializa a pesar de [test].parallel
```

La ejecución en paralelo está habilitada por defecto (`parallel = true`), por lo
que las pruebas no deben compartir estado global mutable. Si una batería depende
de estado externo compartido, fija `parallel = false` en `verum.toml` (o pasa
`--test-threads 1`) y documenta el motivo para poder descartar la concurrencia
de inmediato durante el triaje.

### Pruebas asíncronas {#async-tests}

Ten en cuenta que la envoltura del arnés generada por `verum test` invoca cada
función `@test` de forma síncrona (`public fn {runner}() -> Int { {name}(); 0 }`),
por lo que debes ejecutar la lógica asíncrona explícitamente mediante una envoltura de prueba síncrona o un
ejecutor de entorno de ejecución local en lugar de esperar que `@test` sondee una `async fn`
simple automáticamente, y comprobar los valores `Result` explícitamente (un `@test` que devuelve `()`
no puede propagar errores con `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

¿Necesitas un reloj simulado o un contexto exclusivo de pruebas? Consulta **[Recetario → Patrones de
resiliencia](/es/docs/cookbook/resilience)** para ver patrones de prueba con reloj simulado.

## Integración con CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Para Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### CI clásico / compatible con TAP (Jenkins, BuildKite, etc.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Paneles personalizados (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

El esquema JSON es estable y sigue `verum-pbt-regressions/v1` para
la base de datos de regresiones y un esquema análogo de resultados de benchmark. Compara entre
ejecuciones en CI para detectar regresiones antes de que se integren.

## Cobertura {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` instrumenta los binarios de prueba AOT con una matriz de contadores
de entrada por función e informa cuántas funciones se instrumentaron. Exportar
esos contadores a formatos de perfil externos (como `.profraw` / `llvm-cov`) aún
no está implementado; consulta **[Herramientas → Pruebas (Cobertura)](/es/docs/tooling/testing#coverage)**
para ver el alcance exacto.

### Qué medir {#what-to-track}

Al evaluar la exhaustividad de las pruebas, prioriza la **cobertura de ramas**
sobre la cobertura de líneas sin más: una rama de `match` con una sola sentencia
puede quedar cubierta por una entrada y aun así ocultar una rama no probada.
Para proyectos orientados a verificación, combina pruebas de ramas con contratos
de refinamiento y generadores `@property`.

## Benchmarking — cuándo, qué y cómo {#benchmarking-when-what-how}

### Cuándo escribir un `@bench` {#when-to-write-a-bench}

- La función es crítica — aparece en un gráfico de llama de `--profile` o supone un
  porcentaje medible de un benchmark que te importa.
- La función tiene una alternativa conocida como lenta a la que quieres demostrar que
  supera (p. ej., «concatenación de cadenas es 5× más lenta que un Builder»).
- Proteges contra regresiones una ruta crítica concreta mediante una comprobación de
  línea base en CI.

### Cuándo NO escribir un `@bench` {#when-not-to-write-a-bench}

- La función no es un punto caliente. El esfuerzo de benchmark = ruido.
- La varianza es lo bastante alta como para que el ±IC95 principal sea más ancho que
  la regresión que quieres detectar. Reduce primero la varianza.
- La función realiza E/S o llamadas al sistema: estas eclipsan cualquier cosa que midamos
  en el cuerpo de la función. Usa microbenchmarks para cómputo puro.

### Convenciones {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // amortiza la sobrecarga por iteración

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Elige `ITERS` de modo que una sola invocación `@bench` tarde ~1–10 ms. Si es
demasiado corta, domina el ruido del temporizador; si es demasiado larga, no podrás iterar rápido
en el ciclo edición-benchmark.

Para benchmarks en modo intérprete (`--interp`), el arnés desactiva el
límite de 100 M de instrucciones VBC — consulta **[Herramientas → Pruebas basadas en
propiedades](/es/docs/tooling/property-testing#gotchas)**.

### Líneas base {#baselines}

```bash
# Guarda una línea base que todos puedan comparar
verum bench --aot --save-baseline main

# Después de tu cambio, compara con la línea base guardada (diferencias legibles por humanos;
# ten en cuenta que `--format json` suprime la salida de comparación de línea base y `BenchResult`
# no incluye un campo `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Prueba de significancia: una regresión solo se marca cuando (a) la mediana
se desplazó más que el umbral de ruido Y (b) los IC del 95 % actual
y de la línea base no se solapan. Deben cumplirse ambas condiciones.

## Flujo de trabajo con la base de datos de regresiones {#regression-db-workflow}

Haz commit de `target/test/pbt-regressions.json` (es JSON pequeño y estable).
Una ejecución de CI en un clon limpio vuelve a ejecutar cada semilla que falló históricamente
**primero** antes de extraer semillas nuevas: tu batería de pruebas *recuerda* los
errores pasados.

Cuando una semilla de la BD de regresiones pasa (porque el error fue corregido), la
entrada se poda automáticamente. Error corregido = una fila menos en la BD, sin mantenimiento manual.

Si la BD se ha vuelto inmanejable tras una refactorización:
```bash
rm target/test/pbt-regressions.json   # bórrala; se regenera en el próximo fallo
```

## Mocks y fakes {#mocks-and-fakes}

El sistema de contextos de Verum gestiona la inyección de dependencias directamente.
Define una implementación falsa de un contexto y enlázala durante la prueba mediante
`provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// producción
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// prueba
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Un bloque con ámbito `provide Database = fake { ... }` enlaza el contexto falso
para su cuerpo y restaura el proveedor exterior al salir. Usa este patrón para
pruebas deterministas que ejerciten `using [Logger]`, `using [Clock]`,
`using [Random]` y contextos similares.

## Antipatrones frecuentes {#common-anti-patterns}

### Prueba = código de producción salpicado con `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// MAL — acoplamiento: esta reescritura paso a paso de producción no atrapará
// la misma clase de errores que tiene producción.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Una prueba debe ser *independiente* del código de producción. Prueba contra un
**modelo**: una referencia lenta pero obvia, un resultado esperado calculado a mano
o un invariante matemático. Si te ves implementando la lógica de
producción dentro de la prueba, no estás probando.

### Usar esperas (`sleep`) en pruebas {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Un `sleep` es una condición de carrera oculta atada a lo que esté haciendo tu máquina.
Lleva al sistema a un estado conocido (una primitiva de
sincronización, un bucle de sondeo con tiempo límite, un reloj simulado) y comprueba el
estado.

### Desactivar una prueba inestable borrándola {#disabling-a-flaky-test-by-deletion}

La prueba es el canario en la mina. No la mates. `@ignore("requires external
platform fixture")` mantiene el fallo visible en `--list` y en las ejecuciones con
`--include-ignored` sin romper la CI. Luego *corrige el error.*

### Ocultar lógica en un auxiliar de prueba {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 líneas de configuración */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Los auxiliares están bien; los auxiliares que ocultan lógica de ramificación del cuerpo de
la prueba no. Si `make_request` tiene su propio árbol de decisión, las pruebas
anteriores prueban el auxiliar, no tu sistema.

## Consejos de rendimiento para la propia batería de pruebas {#performance-tips-for-the-test-suite-itself}

- **Compila cada archivo de pruebas una sola vez.** El ejecutor lo hace automáticamente;
  no hagas `mount` de árboles transitivos enormes solo para llamar a un auxiliar.
- **Las aserciones exclusivas de `--release`** pertenecen a `@cfg(debug_assertions)`,
  no a las pruebas. Mantén las pruebas rápidas en desarrollo.
- **Los datos grandes de fixtures** van en `tests/fixtures/`, cargados con
  `fs.read_to_string`. No pegues un literal JSON de 10 000 líneas en un
  archivo de prueba: el analizador sintáctico paga por ello en cada recompilación.
- **Agrupa pruebas relacionadas** para que el archivo tenga un número reducido de importaciones.
  20 pruebas compartiendo un módulo montado compilan más rápido que 20 archivos
  montando cada uno su propia copia.
- **Ajusta el tamaño adecuado de `[test].proptest_cases`.** El valor predeterminado de 256 casos es
  rápido para los ciclos de desarrollo; súbelo para la CI nocturna mediante
  `-Z test.proptest_cases=10000`.

## Véase también {#see-also}

- **[Herramientas → Pruebas](/es/docs/tooling/testing)** — referencia a nivel de opciones.
- **[Herramientas → Pruebas basadas en propiedades](/es/docs/tooling/property-testing)** — análisis en profundidad de PBT.
- **[Referencia → Comandos CLI](/es/docs/reference/cli-commands#verum-test)** — todas las opciones.
- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry#testing)** — todos los atributos.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** — esquema de `[test]`.
- **[Migración desde Rust → pruebas](/es/docs/migrating/from-rust#testing)** — hoja de referencia rápida `cargo test` ↔ `verum test`.
