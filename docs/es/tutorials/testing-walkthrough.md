---
sidebar_position: 12
title: Guía práctica de pruebas
description: "Documentación de Verum: Guía práctica de pruebas."
locale: "es"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "1f0f236a473554a3"
slug: "/es/docs/tutorials/testing-walkthrough"
---

# Guía práctica de pruebas — de cero a una suite madura {#testing-walkthrough-from-zero-to-a-mature-suite}

Un tutorial práctico: construiremos un pequeño cog de utilidades de texto y haremos crecer
su suite de pruebas desde una aserción trivial hasta pruebas basadas en propiedades,
casos parametrizados, bloqueo de regresiones, benchmarks y salida para
CI. Cada fragmento compila con el binario `verum` distribuido —
sin sintaxis hipotética.

Si prefieres la referencia en lugar del recorrido, salta a **[Herramientas
→ Pruebas](/es/docs/tooling/testing)**.

## Configuración inicial {#setup}

```bash
verum new tx --profile application
cd tx
```

Construiremos una pequeña biblioteca de manipulación de texto: `reverse`, `is_palindrome`,
`title_case`. Reemplaza `src/lib.vr` (o créalo) con:

```verum
// src/lib.vr
module tx;

public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push(cl); }
        }
    }
    out
}
```

Necesitamos un pequeño `main` para que `verum build` quede satisfecho:

```verum
// src/main.vr
fn main() {
    print("tx — text utilities\n");
}
```

## Paso 1 — el primer `@test` {#step-1-the-first-test}

Crea `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Ejecútalo:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, parallel=false)
test reverse.reverse_hello ... ok (210ms)

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total; finished in 220ms
```

Dos cosas que conviene saber:

- El ejecutor encontró `reverse_hello` gracias al atributo `@test` y
  lo nombró `reverse.reverse_hello` (archivo.fn).
- `(210ms)` es **tiempo de reloj incluyendo la compilación AOT**. Para iterar
  en el ciclo interno, usa `--interp`:

```bash
$ verum test --interp
test reverse.reverse_hello ... ok (0.21ms)
```

Dos órdenes de magnitud más rápido en una prueba pequeña — tenlo en cuenta
durante el desarrollo.

## Paso 2 — muchos casos con `@test_case` {#step-2-many-cases-with-testcase}

Podríamos escribir `reverse_world`, `reverse_empty`, … como funciones
separadas. Mejor: apila `@test_case` sobre una sola función y deja que el
ejecutor los expanda.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Cada caso se convierte en su propio nombre de prueba:

```text
test reverse.reverse_table[0] ... ok
test reverse.reverse_table[1] ... ok
test reverse.reverse_table[2] ... ok
test reverse.reverse_table[3] ... ok
test reverse.reverse_table[4] ... ok
```

Si la fila 3 falla, ves `reverse_table[3] ... FAILED`: no
tienes que leer el fallo para saber qué fila está rota. Compáralo con
el antipatrón de un gran bucle `for`: el primer fallo detiene el
bucle y oculta todas las filas siguientes.

Filtrar una fila funciona como cabría esperar:

```bash
verum test --filter "reverse_table\[3\]" --exact
```

## Paso 3 — la primera prueba de propiedad {#step-3-the-first-property-test}

Notamos que `reverse(reverse(x)) == x` *para todo Text*. Eso es una
propiedad — dejemos que el arnés genere 100 entradas aleatorias:

```verum
mount tx.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse.reverse_is_involutive ... ok (0.94ms)
```

Cien entradas en menos de un milisegundo. El arnés eligió cadenas
aleatorias del generador de `Text` (mezcla de ASCII imprimible + Unicode
exótico — emojis, marcas combinantes, BMP).

Si quieres una exploración más exhaustiva:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) { … }
```

## Paso 4 — encuentra un error con PBT {#step-4-find-a-bug-with-pbt}

Ahora `is_palindrome` y `title_case`. Añade:

```verum
mount tx.{is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Ejecuta:

```bash
$ verum test --interp
running 7 tests (tier=interpret, parallel=false)
test reverse.reverse_hello                    ... ok
test reverse.reverse_table[0]                 ... ok
test reverse.reverse_table[1]                 ... ok
test reverse.reverse_table[2]                 ... ok
test reverse.reverse_table[3]                 ... ok
test reverse.reverse_table[4]                 ... ok
test reverse.reverse_is_involutive            ... ok
test props.palindrome_after_reverse           ... ok
test props.title_case_idempotent              ... FAILED (3ms)

failures:

  --- props.title_case_idempotent ---
  property failed after 7 iterations
    seed: 0xa1b2c3d4e5f6a7b8
    original: ("É̀😀a")           ← el Unicode aleatorio sacó el error a la luz
    shrunk: ("É̀")                ← reducido a dos puntos de código con marca combinante
    error: AssertionFailed { message: "assertion failed", pc: 73 }
    replay: verum test --filter 'props.title_case_idempotent' \
            -Z test.property_seed=0xa1b2c3d4e5f6a7b8

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

El arnés:

1. Generó cadenas aleatorias hasta que una rompió la propiedad (iteración 7).
2. Redujo la entrada hasta un caso límite de conversión de mayúsculas/minúsculas de 2 puntos de código.
3. Guardó la semilla en `target/test/pbt-regressions.json`.
4. Imprimió un comando de reproducción de una sola línea.

Inspecciona la semilla guardada:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0xa1b2c3d4e5f6a7b8",
      "first_seen": "2026-04-25T08:11:33Z",
      "shrunk_input": "(\"É̀\")"
    }
  ]
}
```

Haz commit de este archivo. A partir de ahora, cada ejecución en CI **reproduce esta semilla primero**;
si el error vuelve alguna vez, tu suite lo detecta de inmediato.

## Paso 5 — corrige el error y observa la poda en la BD {#step-5-fix-the-bug-watch-the-db-prune}

La entrada reducida nos señaló la llamada a `to_lowercase().next()`:
`É̀` (E con acento grave + acento grave combinante encima) son dos puntos de código, pero
`to_lowercase()` devuelve un iterador que puede producir más de un
carácter. Corrección:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push_char(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push_char(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push_char(cl); }
        }
    }
    out
}
```

Vuelve a ejecutar:

```bash
$ verum test --interp --filter title_case
test props.title_case_idempotent ... ok (1ms)
```

La semilla de la BD de regresiones se reprodujo primero (aún fijada a la entrada
defectuosa), la corrección la superó y la entrada se **poda automáticamente**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

La BD solo conserva semillas que *fallan actualmente*. Las correcciones de errores no
requieren mantenimiento manual alguno.

## Paso 6 — generadores acotados guiados por refinamientos {#step-6-bounded-refinement-driven-generators}

Añade una prueba con acotación de longitud:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Eso ya es conciso. Pero supón que quieres probar una función que
*requiere* entradas pequeñas. Los tipos de refinamiento alimentan al generador:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // … ajustado manualmente para n pequeño; comprobado en límites por tipo
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

El generador lee `Int{ it >= 1 && it <= 64 }` y emite valores dentro de
ese límite; el reductor también permanece dentro del límite. Cero código repetitivo.

## Paso 7 — fija una regresión con `seed` {#step-7-locking-down-a-regression-with-seed}

Supón que el error de `title_case` regresó durante una refactorización. Tras corregirlo, quieres
dejar la entrada histórica *exacta* incorporada en la suite para siempre:

```verum
// prueba de regresión para el issue #1234 — marcas combinantes en title_case
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_for_combining_marks(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Con `seed` establecido, el arnés ejecuta *exactamente una iteración* con esa
semilla. En la práctica es un `@test` con una entrada histórica documentada.

## Paso 8 — elige un nivel deliberadamente {#step-8-pick-a-tier-on-purpose}

El nivel por defecto es AOT. Usa `--interp` para retroalimentación rápida durante el desarrollo,
`--aot` para la compilación que ejecuta CI:

```bash
verum test --interp                       # ciclo de desarrollo
verum test --interp --filter title_case   # enfócate en un área
verum test --aot                          # verificación previa al merge
verum test --aot --coverage               # genera archivos profraw
```

Las pruebas de propiedades **siempre** se ejecutan a través del intérprete sin importar
`--tier` — consulta **[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing#how-a-property-is-run)**.

## Paso 9 — intégralo en CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Para Code Scanning (los fallos aparecen en línea en los diffs de PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Para infraestructura compatible con TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

No olvides hacer commit de `target/test/pbt-regressions.json`:
es un pequeño archivo JSON que fija cada fallo histórico de PBT en
la suite para siempre.

## Paso 10 — escribe un benchmark {#step-10-write-a-benchmark}

Para medir el costo de `reverse`, ejecútalo repetidamente sobre la misma entrada
y compara los resultados entre cambios.

```verum
// benches/reverse_bench.vr
mount tx.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Guarda una línea base antes de la optimización:

```bash
verum bench --aot --save-baseline pre-opt
```

Después del cambio, compárala contra ella:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

El arnés solo marca una regresión cuando el cambio supera el 5 % Y
los intervalos de confianza del 95 % del valor actual y la línea base no se solapan: ambas condiciones
deben cumplirse, de modo que ejecuciones ruidosas aisladas no disparen falsas alarmas.

## Paso 11 — depuración de un fallo específico {#step-11-debugging-a-specific-failure}

La semilla impresa en cada fallo convierte la depuración en un comando de una línea:

```bash
verum test --filter 'props.title_case_idempotent' \
  -Z test.property_seed=0xa1b2c3d4e5f6a7b8
```

Da un paso más con el intérprete interactivo: imprime valores
intermedios, acota el problema:

```verum
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}\n");          // una sola iteración → seguro imprimir
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}\n");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` permite que las impresiones lleguen a tu terminal.

## Paso 12 — resumen de memoria muscular {#step-12-summary-of-muscle-memory}

| Tarea | Comando |
|-------|---------|
| Retroalimentación local rápida | `verum test --interp` |
| Solo una prueba | `verum test --interp --filter foo` |
| Reproducir solo un fallo de propiedad | `verum test --filter foo -Z test.property_seed=0x…` |
| Previo al merge | `verum test --aot` |
| Listar pruebas descubiertas | `verum test --list` |
| Ejecutar solo ignoradas | `verum test --ignored` |
| Todas incluyendo ignoradas | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Cobertura | `verum test --aot --coverage` |
| Guardar línea base de benchmark | `verum bench --aot --save-baseline main` |
| Comparar frente a línea base | `verum bench --aot --baseline main` |

## Qué sigue {#what-next}

- **[Herramientas → Pruebas](/es/docs/tooling/testing)** — referencia completa.
- **[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing)** — análisis en profundidad del generador y el reductor.
- **[Guías → Buenas prácticas de pruebas](/es/docs/guides/testing-best-practices)** — convenciones de diseño y antipatrones.
- **[Referencia → Comandos CLI](/es/docs/reference/cli-commands#verum-test)** — cada opción.
- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry#testing)** — cada atributo.
