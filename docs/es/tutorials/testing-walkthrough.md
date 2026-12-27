---
sidebar_position: 12
title: Guía práctica de pruebas
description: "Documentación de Verum: Guía práctica de pruebas."
locale: "es"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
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

## Inicio rápido {#quick-start}

Ejecuta una comprobación autónoma de utilidad de texto que demuestra tanto aserciones concretas como una propiedad de idempotencia antes de generar la estructura de un proyecto completo de `verum test`:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Configuración inicial {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Construiremos una pequeña biblioteca de manipulación de texto: `reverse`, `is_palindrome`,
`title_case`. Reemplaza `src/lib.vr` con:

```verum
// src/lib.vr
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
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Fíjate en el error sutil escondido en `title_case`: intentamos omitir
la conversión a mayúscula de caracteres que ya están en mayúscula, lo que los envía
a la rama `else` y en su lugar los convierte a minúscula. El paso 4 dejará que
las pruebas basadas en propiedades lo encuentren y lo reduzcan automáticamente.

Elimina el archivo `tests/lib_test.vr` generado inicialmente antes de añadir nuestros archivos de prueba.

## Paso 1 — el primer `@test` {#step-1-the-first-test}

Crea `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Ejecútalo:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Dos cosas que conviene saber:

- El ejecutor encontró `reverse_hello` gracias al atributo `@test` y
  lo nombró `reverse::reverse_hello` (`archivo::fn`).
- El nivel AOT predeterminado compila un binario nativo por archivo de prueba. Para
  iterar rápidamente en el ciclo interno, usa `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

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
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Si la fila 3 falla, ves `reverse::reverse_table[3] ... FAILED`: no
tienes que leer el fallo para saber qué fila está rota. Compáralo con
el antipatrón de un gran bucle `for`: el primer fallo detiene el
bucle y oculta todas las filas siguientes.

Filtrar una fila funciona con igualdad exacta de cadenas:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Paso 3 — la primera prueba de propiedad {#step-3-the-first-property-test}

Notamos que `reverse(reverse(x)) == x` *para todo Text*. Eso es una
propiedad — dejemos que el arnés genere entradas aleatorias (256 por defecto,
configurables mediante `[test].proptest_cases` en `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

El arnés genera cadenas aleatorias a partir del generador de `Text` (caracteres ASCII
imprimibles así como puntos de código Unicode multibyte).

Si quieres una exploración más exhaustiva:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Paso 4 — encuentra un error con PBT {#step-4-find-a-bug-with-pbt}

Ahora prueba `is_palindrome` y `title_case`. Crea `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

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
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

El arnés:

1. Generó cadenas aleatorias hasta que una rompió la propiedad (iteración 4).
2. Redujo la entrada fallida de 16 caracteres hasta un único carácter `("c")`.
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
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Haz commit de este archivo. A partir de ahora, cada ejecución en CI **reproduce esta semilla primero**;
si el error vuelve alguna vez, tu suite lo detecta de inmediato.

## Paso 5 — corrige el error y observa la poda en la BD {#step-5-fix-the-bug-watch-the-db-prune}

La entrada reducida `("c")` expone el fallo de inmediato: la pasada 1 convierte
`"c"` en `"C"`, y en la pasada 2 `start_of_word && !c.is_uppercase()`
es `false`, por lo que la rama `else` vuelve a convertir `"C"` en `"c"`. Corrige
`title_case` en `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Vuelve a ejecutar:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

La semilla de la BD de regresiones se reprodujo primero (aún fijada a la semilla
fallida), la corrección la superó y la entrada se **poda automáticamente**:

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
    // Ajustado manualmente para n pequeño; comprobado en límites por tipo.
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
dejar la semilla histórica *exacta* incorporada en la suite para siempre:

```verum
// Prueba de regresión — caracteres iniciales de palabra en mayúscula en title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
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
verum test --aot --coverage               # instrumenta contadores de entrada por función
```

`--coverage` instrumenta los binarios de prueba AOT con contadores de entrada
por función e informa cuántas funciones se instrumentaron (la exportación a
formatos externos como `.profraw` / `llvm-cov` aún no está implementada). Las
pruebas de propiedades **siempre** se ejecutan a través del intérprete sin importar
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
y compara los resultados entre cambios. `verum bench` invoca cada
función `@bench` sin argumentos repetidamente a lo largo de las fases de
calentamiento y medición:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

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
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Da un paso más con el intérprete interactivo: imprime valores
intermedios, acota el problema:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // una sola iteración -> seguro imprimir
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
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
| Reproducir solo un fallo de propiedad | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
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
