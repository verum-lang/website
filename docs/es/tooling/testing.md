---
sidebar_position: 8
title: Pruebas
description: "Documentación de Verum: Pruebas."
locale: "es"
canonicalId: "tooling/testing"
canonicalSha256: "431e980aecb0ddd7"
slug: "/es/docs/tooling/testing"
---

# Pruebas en Verum {#testing-in-verum}

La superficie de pruebas de Verum está integrada en el binario `verum`. No hay
que instalar un ejecutor de pruebas separado, no hay ningún archivo de
configuración que inicializar ni nada equivalente a `cargo test` frente a
`nextest` frente a `proptest` frente a `insta` frente a `criterion` frente a
`tap-junit`: todos los estilos de prueba que necesita un código base en
producción están disponibles desde un único comando.

:::tip{title="Todos los ejemplos de esta página superan `verum check`"}
Cada fragmento de código usa atributos reales, funciones reales de la
biblioteca estándar y flags reales de CLI de la compilación actual de `verum`.
Los ejemplos que muestran características de Fase 2 (`@before_each`,
`@after_each`, `@snapshot`, simulacros del sistema de contextos mediante
`provide [...]`) se indican explícitamente: si los copias y pegas hoy, *no*
compilarán.
:::

Esta página es el punto de entrada a esa superficie. Cada sección enlaza con
un documento más profundo cuando corresponde.

```bash
verum test                    # ejecuta cada @test, @property, @test_case
verum test --interp           # lo mismo, pero mediante el intérprete de Nivel 0
verum test --list             # no ejecuta, solo imprime lo descubierto
verum test --format junit     # emite JUnit XML para CI
verum bench                   # ejecuta cada @bench con muestreo por presupuesto de tiempo
```

## Descubrimiento {#discovery}

`verum test` recorre `tests/*.vr` (recursivamente) y recopila:

| Atributo | En qué se convierte |
|----------|---------------------|
| `@test fn f() { … }` | una entrada de prueba llamada `modulename::f` |
| `@property fn f(args…) { … }` | una entrada **basada en propiedades** — el arnés suministra entradas aleatorias y reduce si falla |
| `@test_case(args…)` en una función | N entradas, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | la entrada está presente pero se omite por defecto |
| prueba de archivo completo (el archivo tiene `fn main()` y ningún `@test`, `@test_case` ni `@property`) | una entrada con el nombre del archivo |

Si un fixture bajo `tests/` contiene un paquete con su propio `Verum.toml` o
`verum.toml`, el descubrimiento omite el directorio de compilación `target/` de
ese paquete. Puedes seguir usando `tests/target/` para fuentes de prueba
ordinarias cuando `tests/` no tenga manifiesto de paquete.

El ejecutor analiza sintácticamente cada archivo y evalúa `@cfg` antes de
listar o ejecutar pruebas. El modo de prueba activa `@cfg(test)`. La lista
`[features].default` del manifiesto aporta las características habilitadas.
Una prueba deshabilitada no deja entrada alguna, incluso cuando el mismo
archivo define un `main` auxiliar. Si todas las pruebas están deshabilitadas,
la suite JSON y el resumen informan cero pruebas.

El intérprete compila cada archivo de prueba por separado. Dos archivos bajo
`tests/` o `core-tests/` pueden definir cada uno `main` y auxiliares privados
con los mismos nombres. Ejecutar un guion en la raíz del paquete no carga
estos directorios de pruebas como módulos de la aplicación. Un directorio como
`src/tests/` sí sigue perteneciendo a la aplicación.

Usa `src/lib.vr` para declaraciones compartidas con las pruebas. En un paquete
que solo tiene `src/main.vr` como punto de entrada de código fuente, un archivo
de prueba que define su propio `main` se ejecuta independientemente del punto de
entrada de la aplicación. Un archivo de prueba sin `main` puede usar
declaraciones del punto de entrada de la aplicación.

Los errores de sintaxis y las condiciones `@cfg` mal formadas detienen el
descubrimiento. El mensaje señala la línea y columna del archivo analizado por
el ejecutor. Un cuerpo ausente o ambiguo provoca un error de compilación cuando
se ejecuta la prueba. El intérprete comprueba la declaración seleccionada en su
archivo fuente, incluso cuando otro módulo define una función con el mismo
nombre.

Para inspeccionar la lista activa de pruebas, ejecuta cualquiera de estos dos
comandos.

```bash
verum test --list
verum test --list --format json     # legible por máquina
```

## Niveles de ejecución {#execution-tiers}

Al igual que `verum run`, el ejecutor de pruebas puede impulsar tanto el
intérprete VBC como el binario nativo compilado con AOT. Se comportan de forma
idéntica en pruebas que pasan; las diferencias están en el informe de modos de
fallo y en el rendimiento:

|  | Intérprete (`--interp`) | AOT (`--aot`, predeterminado) |
|--|-------------------------|-------------------------------|
| Cómo se ejecuta una prueba | compila código verificado → VBC → ejecuta en proceso | compila archivo → binario nativo → lanza proceso |
| Arranque | ~0 ms | ruta LLVM + lanzamiento de proceso (~200 ms la primera vez) |
| Informe de pánico | enumeración `Panic` de Verum, diagnósticos completos del intérprete | código de salida + `stdout`/`stderr` capturados |
| `@property` | Compatible (el único nivel que admite PBT — la inyección de argumentos por iteración requiere construir `Value` en proceso) | degrada automáticamente al intérprete |
| Cobertura (`--coverage`) | n/d | instrumentación con contadores de entrada por función (exportación aún no conectada) |
| Uso habitual | iteración local rápida, reproducción de pruebas inestables | CI, validación de entregas |

Tanto `--interp` como `--aot` se ejecutan directamente sobre el archivo
precompilado embebido de la biblioteca estándar del binario `verum`
(`runtime.vbca` y `runtime.core_metadata`), de modo que los binarios
independientes del SDK ejecutan pruebas sin requerir un directorio fuente `core/`
adyacente. Cuando `[test].parallel = true`, `--test-threads` toma por defecto
`2` bajo `--aot` (acotando la memoria concurrente de LLVM) y el número de CPU
del host bajo `--interp`.

`verum test --interp` verifica tipos y compila el archivo de prueba
seleccionado, la raíz del cog (`src/lib.vr` o `src/main.vr`, cuando existe) y
los módulos hermanos de `src` que importa. Una función raíz puede usar un
tipo hermano en su firma, llamar a una función hermana o devolver un valor
calculado con `@const`. Una discordancia de tipos señala la línea infractora,
incluso en una función hermana que la prueba nunca llama. Una raíz mal
formada también detiene la prueba antes de ejecutarse. Las pruebas ignoradas
seleccionadas con `--ignored` o `--include-ignored` pasan por la misma
comprobación.

Los flags de CLI son idénticos a los de `verum run`:

```bash
verum test --interp                  # Nivel 0
verum test --aot                     # Nivel 1 (predeterminado)
verum test --tier interpret          # forma larga, igual que --interp
```

También puedes fijar el valor predeterminado en `verum.toml`:

```toml
[codegen]
tier = "interpret"     # nivel preferido para todo el proyecto

[test]
parallel = true        # ejecutar pruebas activas en un pool de rayon
timeout_secs = 30      # terminar pruebas que excedan este tiempo
deny_warnings = true   # compilar con -D warnings
coverage = false
```

## Filtrado {#filtering}

Todos los modismos de `cargo test` / libtest:

```bash
verum test --filter my_module        # coincidencia de subcadena en el nombre
verum test --filter foo --exact      # exige coincidencia exacta
verum test --skip slow               # excluir por subcadena (repetible)
verum test --include-ignored         # ejecutar también entradas @ignore
verum test --ignored                 # ejecutar ÚNICAMENTE entradas @ignore
```

## Formatos de salida — `verum test` {#output-formats}

Un flag cambia la presentación; el ejecutor recopila los resultados y emite la
serialización elegida. Los formatos se distribuyen en dos grupos:

**Orientados a humanos** (`pretty` por defecto, alternativa `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Orientados a máquinas** — suprimen el preámbulo y emiten un único documento
analizable:

| `--format …` | Consumidor |
|--------------|------------|
| `json` | JSON delimitado por saltos de línea con un evento `suite`, un evento `test` con nombre por cada resultado y un evento final `summary`. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 con bloques de error YAML — metaejecutores de CI clásicos, cadenas Perl, `prove` y la mayoría de paneles empresariales. |
| `sarif` | SARIF 2.1.0 — cargas en GitHub Code Scanning, paneles de seguridad de Azure DevOps y tuberías de agregación de análisis estático. |

Una prueba ejecutada informa su `outcome` y `duration_ms`. Un rechazo de
compilación tiene outcome `compile-error`. Su campo `error` contiene el motivo
del compilador, incluidos códigos de diagnóstico y mensajes de origen cuando
están disponibles. Para declaraciones invocables en conflicto (por ejemplo,
cuando un archivo de prueba vuelve a declarar una función auxiliar ya definida
en `src/main.vr`), tanto `--interp` como `--aot` informan ambas ubicaciones
físicas `file:line:column` tanto en la salida `pretty` como en `json`, sin
exponer identificadores internos de función. Se incluyen `stdout` y `stderr`
capturados cuando no están vacíos. Un fallo aislado en AOT incluye `exit_code`
o la `signal` Unix del proceso de prueba cuando se conoce. Un trabajador que
falla antes de producir un estado de prueba nativo informa su propia
terminación.

Ejemplo (abreviado):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Aserciones {#assertions}

De `core.base.panic` — importadas automáticamente, sin ceremonia:

```verum
// Básicas
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Añadidas para pruebas de calidad de referencia
assert_approx_eq(left, right, tolerance = 1e-9);  // comparación Float
assert_between(value, lo, hi);                    // rango inclusivo
assert_is_sorted(&list);                          // orden ascendente
assert_contains(&list, &needle);                  // pertenencia
assert_panics(|| { something_bad(); });           // espera pánico — LEE LA NOTA DE ABAJO
```

Cada aserción entra en pánico al fallar con un prefijo de mensaje estable; el
ejecutor lee el `InterpreterError.Panic` resultante o el código de salida 1
del proceso y clasifica la prueba como fallida.

:::caution{title="`assert_panics` no funciona actualmente"}
el pánico que debería capturar lo atraviesa directamente, de modo que un cuerpo
que entra en pánico hace fallar la prueba y un cuerpo que no lo hace hace
fallar la aserción: no existe ningún cuerpo para el cual pase. Escribe en su
lugar la ley de pánico mediante `catch_unwind`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Ten en cuenta que el cuerpo de la clausura es una EXPRESIÓN. Un bloque que
termina en una sentencia — `|| { something_bad(); }` — no vincula el tipo de
retorno del genérico y se rechaza con `expected '_', found 'Unit'`; termina un
bloque así con un `()` explícito. Y una trampa en tiempo de ejecución no es un
pánico: la división por cero aborta en lugar de desenrollar la pila, por lo que
`catch_unwind` no la ve.
:::

## Pruebas basadas en propiedades {#property-based-testing}

Las pruebas de propiedades aceptan parámetros tipados. El arnés sintetiza
generadores a partir de los tipos de los parámetros (incluidos **tipos de
refinamiento**, de modo que `Int{ it > 0 && it < 1024 }` se genera dentro de los
límites automáticamente), ejecuta la función 100 veces por defecto y reduce
cualquier fallo hasta un contraejemplo mínimo.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

El tratamiento en profundidad está en su propia página: **[Herramientas →
Pruebas basadas en propiedades](/es/docs/tooling/property-testing)**.

## Pruebas parametrizadas {#parametrised-tests}

Cada `@test_case` suministra una fila de argumentos. Puedes omitir `@test`. El
ejecutor asigna a cada fila un resultado separado, de modo que una aserción
fallida identifica las entradas exactas. Este ejemplo define cuatro filas.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Con el archivo guardado como `tests/prop_cases.vr`, `verum test --list`
incluye desde `prop_cases::add_table[0]` hasta `prop_cases::add_table[3]`.

Suministra un literal por cada parámetro posicional. Usa una función separada
para pruebas `@property`.

- Los literales enteros deben caber tanto en el tipo del parámetro como en
  cualquier sufijo explícito. `Int` tiene signo y 64 bits de ancho. Un
  parámetro `UInt64` puede aceptar `9223372036854775808u64`. Un parámetro `Byte`
  acepta valores de 0 a 255.
- Los literales de punto flotante deben ser finitos. Un parámetro `Float32` o
  un sufijo `f32` también requiere un resultado finito en precisión simple.
- Usa `true` o `false` para `Bool`. Un parámetro `Text` recibe el contenido de
  la cadena sin las comillas que la rodean. Si un auxiliar necesita `&Text`,
  acepta `input: Text` y pasa `&input` al auxiliar dentro de la prueba.

El descubrimiento rechaza argumentos faltantes, literales fuera de rango y
expresiones como `1 + 2`. Una fila ignorada puede quedar fuera de una ejecución
normal. El ejecutor valida sus argumentos cuando listas pruebas, solicitas la
fila por nombre exacto o la seleccionas con `--ignored` o `--include-ignored`.
Los errores de sintaxis siguen deteniendo el descubrimiento.

Ambos niveles de ejecución verifican los tipos de la llamada para cada fila
seleccionada. Para ejecutar únicamente la tercera fila anterior, usa
`verum test --exact --filter 'prop_cases::add_table[2]'`. El filtrado limita
qué llamadas genera el ejecutor. Los errores de tipo en los cuerpos de
funciones activas del archivo de prueba aún pueden impedir la compilación.

## Cobertura {#coverage}

```bash
verum test --coverage
```

Instrumenta cada binario de prueba con un contador de entrada por función e
informa cuántas funciones fueron instrumentadas.

:::caution{title="La exportación aún no está implementada"}
`--coverage` sí modifica realmente el código generado —el binario incluye un
arreglo de contadores que se incrementa en cada entrada de función—, pero nada
lo vuelca a disco. Ambas mitades están a un `grep` de distancia. La
instrumentación es real:

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# cuatro coincidencias, y los números de línea deliberadamente no se escriben aquí:
#   verum_codegen/src/llvm/vbc_lowering.rs   dos veces — se crea el arreglo,
#                                            y se incrementa
#   verum_codegen/tests/llvm_codegen_tests.rs  una prueba lo fija en el IR
#   verum_cli/src/commands/test.rs             lo nombra en un comentario
```

(Este bloque solía citar líneas. Al comprobarlo, el punto de incremento se
había desplazado treinta y siete líneas y había aparecido una cuarta
coincidencia — que es el destino normal de un número de línea en prosa, y la
razón por la cual el `grep` es la cita.)

La exportación no lo es:

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# dos coincidencias, ambas dentro de UN comentario en verum_cli que indica que
# no existen — no hay maquinaria, solo la nota que registra su ausencia
```

Esa segunda salida merece leerse con atención: las palabras aparecen *porque*
un comentario declara que faltan. Una huella de AUSENCIA es prueba; una huella
de PRESENCIA no lo es. Los contadores viven en el proceso en ejecución y
desaparecen con él, así que no hay nada que `llvm-cov` pueda leer.

Esta página describía anteriormente una cobertura LLVM basada en código fuente
y un `default.profdata` que «funciona con todas las herramientas de LLVM». Eso
nunca fue lo que emitía el compilador: la instrumentación es un arreglo de
contadores a medida, no `-instrument-coverage`.
:::

## Evaluación comparativa (benchmarking) {#benchmarking}

`verum bench` funciona en paralelo a `verum test`: descubre funciones `@bench`
en `src/`, `tests/`, `benches/`, compila cada una y las mide siguiendo la
convención de muestreo por presupuesto de tiempo de Criterion.

```bash
verum bench                                            # valores predeterminados
verum bench --interp                                   # Nivel 0
verum bench --filter hot_path                          # filtrar
verum bench --warm-up-time 0.5 --measurement-time 3.0  # ajustar presupuestos
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # comparación de regresiones
verum bench --format json | tee target/bench/latest.json
```

Cada benchmark informa:

- **Mediana** (titular), **media**, **desviación estándar (`stddev`)**,
  **mínimo (`min`)** y **MAD** (desviación absoluta mediana).
- **IC bootstrap del 95 %** para la mediana (1 000 remuestreos) — impreso
  como `±X%` para distinguir si una regresión es real o ruido.
- **Vallas de valores atípicos de Tukey** (1,5 × IQR y 3 × IQR) — informadas
  como recuento (proporción `N/M` de atípicos respecto a muestras); nunca se
  descartan en silencio.

Las líneas base son archivos JSON en `target/bench/` e incluyen el vector de
muestras completo, por lo que puedes ejecutar cualquier análisis fuera de
línea.

La detección de regresiones emplea tanto un umbral de ruido COMO el
solapamiento de los IC del 95 %: una diferencia titular menor que el umbral O
unos IC solapados se informan como *ruido*; solo los cambios no solapados por
encima del umbral se marcan como *más lento* o *más rápido*.

## Base de datos de regresiones (PBT) {#regression-database-pbt}

Cuando una `@property` falla, la semilla que produjo el fallo se guarda en
`target/test/pbt-regressions.json`. Cada ejecución posterior **reproduce esas
semillas primero** antes de extraer otras nuevas. De esto se derivan dos
propiedades útiles:

1. **Los fallos intermitentes dejan de serlo.** Un fallo de uno entre un millón
   que alcanzó una semilla concreta pasa a ser un elemento permanente de la
   suite de pruebas hasta que lo corrijas.
2. **Poda automática al corregir.** Cuando una semilla reproducida pasa ahora,
   el error que capturaba desapareció — la entrada se elimina automáticamente de
   la BD.

Cada fallo imprime un comando de reproducción de una línea:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Cópialo y pégalo en una terminal y reproducirás exactamente el fallo, sin
necesidad de hacer arqueología en git.

## Configuración del proyecto (`verum.toml`) {#project-configuration-verum-toml}

Claves relacionadas con las pruebas:

```toml
[test]
parallel = true              # pool de hilos de rayon para pruebas activas
timeout_secs = 30            # 0 = sin límite
deny_warnings = false        # -D warnings durante la compilación por prueba
coverage = false             # cobertura siempre activa para este proyecto

[codegen]
tier = "aot"                 # nivel predeterminado para run/test/bench
```

Consulta **[Referencia → `verum.toml`](/es/docs/reference/verum-toml)** para
el esquema completo del manifiesto.

## Qué cubre `verum test` hoy {#what-verum-test-covers-today}

Un resumen por capacidades de lo que hace el ejecutor, para que puedas
planificar tu estrategia de pruebas de un vistazo:

| Capacidad | Qué te ofrece |
|-----------|---------------|
| `@test`, `@test_case`, `@property` | Tres formas de prueba —individual, parametrizada y aleatorizada— manejadas desde una sola CLI |
| Aserciones extendidas | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, además de `catch_unwind` para pánicos esperados — todas imprimen diagnósticos estructurales, no solo *«assertion failed»* |
| Ejecutor de propiedades | Reducción integrada estilo Hedgehog, generadores guiados por tipos de refinamiento, reproducción basada en semillas y base de datos de regresiones con poda automática |
| Integración CI | Formatos de salida JUnit XML, TAP v13, SARIF 2.1.0 y NDJSON — todos con esquemas estables |
| Cobertura | `verum test --coverage` instrumenta los binarios de prueba AOT con contadores de entrada por función (la exportación de perfiles a herramientas externas aún no está implementada) |
| Arnés de benchmarks | Presupuestos de tiempo estilo Criterion, IC bootstrap del 95 %, clasificación de atípicos de Tukey y guardado / carga / comparación de líneas base |

El resto de esta página desarrolla cada uno de estos puntos en detalle.
