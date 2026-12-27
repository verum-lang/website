---
sidebar_position: 9
title: Pruebas basadas en propiedades
description: "Documentación de Verum: Pruebas basadas en propiedades."
locale: "es"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/es/docs/tooling/property-testing"
---

# Pruebas basadas en propiedades {#property-based-testing}

Verum incluye pruebas basadas en propiedades de primera clase. Marca una función
con `@property`, asígnale parámetros tipados y el arnés le suministrará
entradas aleatorias —256 de forma predeterminada (`[test].proptest_cases = 256`)— aplicando reducción integrada
(*shrinking*) en caso de fallo. Sin crates externos. Sin código repetitivo de
`Arbitrary`. Los tipos de refinamiento actúan además como especificaciones de
generador: `Int{ it > 0 && it <= 100 }` se genera dentro de los límites sin
trabajo adicional.

:::tip{title="Todos los fragmentos de esta página superan verum check"}
Los ejemplos de esta página usan atributos, generadores y aserciones admitidos
por `verum check` y `verum test` (`@property`, `@property(runs = N, seed = 0x…)`,
generadores integrados, cotas `Int{…}` guiadas por refinamiento y aserciones de
`core.base.panic`). Copia cualquiera de ellos en `tests/*.vr` para ejecutarlos
directamente.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Inicio rápido {#quick-start}

Verifica una propiedad de involución (`reverse(reverse(xs)) == xs`) directamente en
`fn main()` antes de promoverla a una prueba aleatorizada `@property` bajo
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

## Un ejemplo funcional {#a-working-example}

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

Al ejecutar estas pruebas:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

El tiempo `ok (N.NNms)` corresponde al tiempo de reloj acumulado entre todas
las N iteraciones (no por iteración), igual que en una prueba `@test` normal.

## Cómo se ejecuta una propiedad {#how-a-property-is-run}

El arnés inspecciona los tipos AST de los parámetros de la función, elige un
generador para cada parámetro y ejecuta el intérprete VBC en el mismo proceso:

```
@property descubierta  →   leer tipos de parámetros del AST
                       →   elegir Generator por parámetro
                       →   bucle N veces (256 por defecto):
                             ├─  nueva semilla SplitMix64 por iteración
                             ├─  muestrear cada parámetro independientemente
                             ├─  codificar → VBC Value, llamar a la función
                             └─  capturar Panic / AssertionFailed
                       →   si falla:
                             ├─  reducir (codicioso, respetando cotas)
                             ├─  imprimir semilla de reproducción + args mínimos
                             └─  registrar semilla en target/test/pbt-regressions.json
```

Las pruebas de propiedades siempre pasan por el intérprete de Nivel 0, incluso
con `--aot`. La inyección de argumentos por iteración requiere construir
`Value` en el mismo proceso, algo que los binarios nativos no pueden ofrecer sin
relanzar todo el proceso en cada iteración, una sobrecarga que arruinaría el
rendimiento que necesita el PBT.

## Tipos admitidos (registro de generadores) {#supported-types-generator-registry}

| Tipo | Generador | Sesgo a casos límite |
|------|-----------|----------------------|
| `Bool` | moneda equilibrada | — |
| `Int`, `Int64`, `ISize` | sesgado hacia magnitudes pequeñas, exponencial hacia los extremos | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` el 15 % de las veces |
| `Int8`, `Int16`, `Int32` (y `I8`, `I16`, `I32`) | uniforme en el rango exacto del ancho con signo | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (y `U8`, `U16`, `U32`) | uniforme en el rango exacto del ancho sin signo | — |
| `UInt64`, `U64`, `USize`, `Nat` | rango no negativo de 64 bits con signo `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (o `> 0`, `< N`, etc.) | uniforme dentro de la cota | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` el 15 % de las veces |
| `Text` | longitud ∈ `[0..32]`, 80 % ASCII imprimible, 20 % exótico (NUL, DEL, marcas combinadas, CJK, emoji, plano suplementario) | la cadena vacía es un objetivo de reducción barato |
| `Ordering` | uniforme sobre `Less`, `Equal`, `Greater` | se reduce hacia `Equal` |
| `Unit` / `()` | valor unidad `()` | — |
| `Maybe<T>` | `None` o `Some(gen(T))` | reduce `Some(v)` hacia `None` y aplica reducciones internas |
| `Result<T, E>` | `Ok(gen(T))` o `Err(gen(E))` | reduce la carga interna |
| `List<T>` | longitud ∈ `[0..8]` con elementos de `gen(T)` | descarta elementos, divide la longitud a la mitad, reduce elementos |
| `(T1, T2, …)` | tupla elemento a elemento desde el generador de cada componente | reduce cada posición independientemente |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | envoltorio transparente sobre `gen(T)` | hereda el comportamiento interno de reducción |

Los tipos fuera de este registro (como registros definidos por el usuario o
tipos suma personalizados) registran una advertencia y recurren al valor unidad
`()` en lugar de sintetizar campos estructurales.

## Generadores guiados por tipos de refinamiento {#refinement-driven-generators}

Los tipos de refinamiento de Verum describen dominios válidos a nivel de tipo.
El arnés de PBT lee esos predicados y genera exclusivamente dentro de los
límites, sin necesidad de estrategias adicionales:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Cada llamada recibe 1 ≤ x ≤ 100. Sin excepciones.
    assert(x * x >= 1);
}
```

Internamente, `extract_bounds` recorre el AST del predicado y recopila cualquier
comparación entera simple contra el vinculador implícito `it`. Las formas
reconocidas son:

| Forma | Interpretación |
|-------|----------------|
| `it == N` | igualdad exacta — el generador emite `N` cada vez |
| `it < N`, `it <= N` | cota superior |
| `it > N`, `it >= N` | cota inferior |
| `N < it`, `N <= it`, `N > it`, `N >= it` | lo mismo, invertido |
| `P1 && P2 && …` | intersección de las anteriores |

Cualquier forma más exótica (vinculaciones distintas de `it`, llamadas, tipos
sigma) recurre al generador sin cotas para ese tipo base. Esto es intencional:
la superficie de refinamiento de Verum es un superconjunto de lo que el arnés de
PBT puede discretizar de forma útil, y el respaldo mantiene el comportamiento
predecible.

## Reducción integrada (estilo Hedgehog) {#integrated-shrinking-hedgehog-style}

Cuando una propiedad falla, el arnés realiza una reducción (*shrinking*)
codiciosa para encontrar un contraejemplo mínimo. Cada valor generado lleva
consigo su propia receta de reducción, **incluidas** las cotas bajo las que se
generó, de modo que las reducciones nunca escapan del dominio de refinamiento:

- `Int { value, lo, hi }` se reduce hacia 0 dividiendo a la mitad y probando
  valores cercanos, pero omite cualquier candidato fuera de `[lo, hi]`.
- `Text { value, max_len }` se reduce eliminando caracteres y dividiendo la
  longitud a la mitad, respetando `max_len`.
- `Float(x)` se reduce hacia 0, luego `trunc(x)` y después `x/2`.
- `Bool(true)` se reduce a `false`; `false` ya es mínimo.
- `Ordering` reduce `Less` y `Greater` a `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` y las tuplas se reducen estructuralmente
  (prefiriendo `None` o listas más cortas) y reducen recursivamente los valores
  internos.

El reductor recorre cada posición de entrada independientemente, prueba cada
candidato y acepta el primero que sigue fallando. Cuando una posición ya no se
puede reducir, avanza a la siguiente, hasta un presupuesto fijo de 500 intentos
de reducción por propiedad fallida.

Un ejemplo patológico —una identidad deliberadamente errónea:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // siempre falso para x != ∞
}
```

La primera ejecución produce:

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

El arnés redujo un entero arbitrario enorme a `0` —el valor mínimo que sigue
rompiendo la propiedad— en un solo paso de reducción.

## Reproducción determinista y base de datos de regresiones {#deterministic-replay-the-regression-db}

Cada semilla que falla se guarda en `target/test/pbt-regressions.json`:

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

En cada ejecución posterior de `verum test`, estas semillas **se reproducen
primero** con `pinned_seed = true, runs = 1`. Tres consecuencias:

1. **Los fallos de uno entre un millón se vuelven permanentes.** La primera vez
   que el ejecutor tropieza con una mala semilla, queda fijada para siempre —o
   hasta que corrijas el error.
2. **Las correcciones se podan automáticamente.** Cuando una semilla reproducida
   pasa ahora, el error que capturaba desapareció. La entrada se elimina de la
   BD en el acto.
3. **La BD es segura para confirmar en Git.** El archivo es pequeño, legible
   por humanos y estable entre versiones (`schema: verum-pbt-regressions/v1`).

Confirma la BD en el repositorio. En un clon nuevo, tu CI vuelve a ejecutar cada
semilla histórica fallida antes de generar valores aleatorios: la suite de
pruebas *recuerda* los errores del pasado.

## El atributo `@property` {#the-property-attribute}

El atributo acepta argumentos con nombre:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Clave | Tipo | Predeterminado | Significado |
|-------|------|----------------|-------------|
| `runs` | `Int` | `256` | Número positivo de iteraciones. Anulación por propiedad aplicada a esa única propiedad (toma por defecto `[test].proptest_cases`). |
| `seed` | `Int` | aleatorio | Fija la ejecución a una sola semilla. Con esto configurado, el arnés realiza exactamente una iteración, convirtiendo la propiedad en la práctica en una `@test` con entrada fija. Se usa para bloquear regresiones en CI. |

Coloca `@ignore` sobre una propiedad para omitirla igual que una `@test` normal:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Recetas {#recipes}

### Ida y vuelta entre codificador y decodificador {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Conmutatividad, asociatividad e identidades {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Frente a un modelo de referencia {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — confiable
    assert_eq(mine, ref_);
}
```

El estilo *«probar mi código contra un modelo»* detecta errores que las pruebas
unitarias pasan por alto: el modelo cubre la especificación, el generador cubre
el espacio de entradas y cualquier divergencia es el error.

### Datos acotados {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

El generador acotado por refinamiento garantiza que solo ejercitamos el rango
de tamaños válido — sin necesidad de escribir un auxiliar
`gen_len_in_range(0, 8192)` a medida.

## Justificación de diseño {#design-rationale}

La implementación de PBT en Verum se apoya en décadas de trabajo previo:

| Marco | Qué adoptamos |
|-------|---------------|
| **QuickCheck** (Haskell, 2000) | La idea central: propiedades + entradas aleatorias + reducción (*shrinking*). |
| **Hypothesis** (Python) | Base de datos de regresiones, semántica de reproducción prioritaria, sesgo a casos límite y poda automática tras corrección. |
| **Hedgehog** (Haskell/F#) | Reducción integrada: las reducciones forman parte del valor generado, no una clase de tipos `Shrink` separada. Elimina la clase de errores donde «el reductor divergió del generador». |
| **PropTest** (Rust) | Convenciones de BD de regresiones respaldada por archivo, detección de regresiones con umbral de ruido. |
| **FastCheck** (JS) | Reproducción mediante cadena corta — nuestra opción de reproducción `-Z test.property_seed=0x…`. |

Cada fila representa algo que un usuario de Verum hereda *gratis*: el subsistema
de generadores, la BD de regresiones y la ergonomía de reproducción de fallos
no son bibliotecas añadidas a posteriori — están integradas en `verum test`.

## Consideraciones prácticas {#gotchas}

- **El límite de 100 millones de operaciones del intérprete está desactivado dentro del ejecutor PBT.**
  Un benchmark o propiedad que ejecute un bucle interno ajustado alcanzaría de
  otro modo el límite de seguridad del Nivel 0. El ejecutor CLI lo levanta tanto
  para `verum bench` como para la ejecución de `@property`.
- **`@property` siempre utiliza el intérprete.** `--aot` en la CLI no cambia
  esto: los binarios nativos no admiten inyección de argumentos por iteración
  sin relanzar el proceso. Mezclar `@property` y `@test` en el mismo archivo
  funciona sin problema: `@test` respeta `--tier` con normalidad.
- **Solo cotas visibles en el AST.** `Int{ it > 0 && it <= N }` con una
  constante nombrada `N` funciona si la constante se sustituye en línea
  durante el análisis sintáctico; de lo contrario, el arnés recurre al
  generador sin cotas. Prefiere literales en línea para los refinamientos
  usados por `@property`.
- **Las reducciones son codiciosas, no óptimas.** Para árboles de entrada muy
  grandes, el recorrido codicioso puede detenerse en un mínimo local que aún
  esté a dos reducciones del caso verdaderamente mínimo. El presupuesto de
  reducción está fijado en 500 intentos por propiedad fallida, y `verum test`
  no acepta ninguna opción CLI para modificarlo.

## Relacionado {#related}

- **[Herramientas → Pruebas](/es/docs/tooling/testing)** — guía general de pruebas.
- **[Lenguaje → Tipos de refinamiento](/es/docs/language/refinement-types)** — los tipos que lee el generador.
- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry)** — semántica completa de atributos, incluido `@property`.
- **[Referencia → Comandos CLI](/es/docs/reference/cli-commands)** — todos los flags de `verum test`.
