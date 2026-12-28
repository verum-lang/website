---
sidebar_position: 9
title: Metafunciones
description: Registro completo de las funciones de tiempo de compilación con prefijo @ y las primitivas del compilador en posición de expresión.
locale: "es"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/es/docs/reference/meta-functions"
---

# Metafunciones {#meta-functions}

Verum utiliza el prefijo `@` de manera coherente para construcciones de tiempo
de compilación e intrínsecas del compilador: atributos de declaración
(`@derive(Clone)`), macros definidas por el usuario (`@sql_query("...")`) y las
**metafunciones** en posición de expresión documentadas aquí. No existe ningún
sufijo `!` al estilo de Rust en ninguna parte del lenguaje.

El compilador valida cada llamada `@name(...)` en posición de expresión frente a
un único registro autorizado (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
compartido por el analizador sintáctico (`verum_fast_parser`), el comprobador de
tipos (`verum_types`) y el generador de código VBC (`verum_vbc`).

## Modelo mental y gramática {#mental-model-and-grammar}

La gramática enumera veintiún nombres centrales de metafunción directamente bajo
`meta_function_name`; el resto de las formas registradas en posición de expresión
llegan a posición de expresión a través de `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Un ejemplo mínimo que combina configuración en tiempo de compilación,
conversión de tokens a cadena y operaciones numéricas polimórficas:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Cumplimiento del registro y diagnósticos {#registry-enforcement-and-diagnostics}

Cada `@name(...)` en posición de expresión se comprueba frente a
`verum_ast::meta_fn::REGISTRY` (más el espacio de nombres abierto `@builtin_*`)
antes de que la inferencia de tipos asigne un tipo de resultado. Nada pasa
silenciosamente a ser `Unit` ni `nil`.

| Código | Condición | Ejemplo |
|--------|-----------|---------|
| `E0410` | Metafunción desconocida (error estricto de compilación): `@name` no está ni en `verum_ast::meta_fn::REGISTRY`, ni en `@builtin_*`, ni en una declaración `meta` en el ámbito. Incluye una sugerencia de «did you mean» cuando está a distancia de edición 3 o menor. | `@zzznotathing(1)` |
| `E0441` | `@name` coincide con una macro `meta` declarada en el módulo, pero la expansión de macros a nivel de expresión aún no tiene descenso implementado. | `@my_macro(1)` |
| `E0442` | `@name` está registrada con `Status::Unimplemented` (reservada por el lenguaje, no existe descenso). Se rechaza por nombre en lugar de devolver `nil`. | `@type_name(Int)` |
| `E0443` | El recuento de argumentos infringe el contrato de `Arity` registrado (`Exact`, `Range` o `AtLeast`). | `@abs(1, 2, 3)` o `@abs()` |
| `E0444` | El tipo de argumento infringe el contrato de `ArgKind` registrado (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), o se usa un marcador de tipo cúbico en posición de valor. | `@sqrt("text")` o `@intrinsic(foo)` |
| `E0445` | Diagnóstico en tiempo de compilación emitido por la propia llamada `@error("...")` del programa. | `@error("unsupported target")` |
| `E0446` | Metafunción de aridad distinta de cero nombrada sin paréntesis (no puede pasarse como valor de primera clase; envuélvela en una lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Forma sin paréntesis @name frente a @name()"}

Las metafunciones de aridad cero (`@file`, `@line`, `@column`, `@module`,
`@function`, `@builtin_i0`, `@builtin_i1`) pueden escribirse con o sin
paréntesis: `@file` y `@file()` son idénticas.

Las metafunciones con aridad exacta distinta de cero no pueden pasarse sin
paréntesis como valores de función. Envuélvelas en una lambda:

```verum
// Rechazada con E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Válida:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Evaluación en tiempo de compilación e intervalos cúbicos {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Aridad:** `AtLeast(1)` (`[Any]`) · **Lista gramatical:** sí · **Estado:** Implementada

Fuerza la evaluación en tiempo de compilación de una expresión en contextos
donde se exige evaluación constante (por ejemplo, tamaños de arreglo o
declaraciones de constantes). `@const` requiere descenso a valor en tiempo de
compilación; cualquier expresión que no pueda materializarse antes de la
generación de código VBC se rechaza.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Primitivas de intervalo cúbico {#cubical-interval-primitives}

Seis operaciones de intervalo registradas se ejecutan en el núcleo de tipos
cúbicos con operandos `Interval` comprobados:

| Función | Aridad | Argumentos | Devuelve | Estado |
|---------|--------|------------|----------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implementada |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implementada |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implementada |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementada |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementada |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implementada |

- `@builtin_i0` y `@builtin_i1` producen los extremos del intervalo `0` y `1`.
- `@builtin_interval_rev(i)` calcula la inversión de extremo (`1 - i`).
- `@builtin_interval_meet(i, j)` y `@builtin_interval_join(i, j)` calculan el
  ínfimo (`i ∧ j`) y el supremo (`i ∨ j`) del retículo de De Morgan.
- `@builtin_interval_eq(i, j)` compara dos términos de intervalo por igualdad.

### `Glue` en la cara vacía {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` construye un valor de tipo `Glue<A>(@builtin_i0, family, evidence)`. Pasa el extremo primitivo `@builtin_i0` directamente. El nombre de una variable `i0` no demuestra que la cara esté vacía. El compilador comprueba `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (donde `core.math.hott.I` es el alias de la biblioteca estándar para `Interval`) y `base: A`. Como la cara vacía no tiene paredes, no se aplica ninguna función de la equivalencia.

La base puede recuperarse varias veces mediante proyecciones. Por eso, `@builtin_glue_empty` rechaza con el error `E405` una base afín o un préstamo exclusivo.

`@builtin_unglue(g)` devuelve el valor base global de tipo `A` almacenado en el valor comprobado `g`. Si el argumento no es de tipo `Glue`, se produce el error `E0444`. Esta regla de ejecución no permite construir grafos sobre caras no vacías. El núcleo rechaza los términos `Glue` sin comprobar.

### El espacio de nombres abierto `@builtin_*` {#the-open-builtin-namespace}

El espacio de nombres `@builtin_*` incluye las operaciones de intervalo y de `Glue` registradas arriba. Para los nombres sin entrada en `REGISTRY`, el compilador usa la declaración de la biblioteca estándar y las reglas de tipado específicas. Las siguientes operaciones cúbicas tienen reglas propias.

- `@builtin_hcomp(phi, walls, base)` — composición homogénea sobre una extensión
  de intervalo `phi: Interval`, una familia de paredes `Interval -> A` y un
  testigo base `base: A` (3 argumentos).
- `@builtin_path_app(p, i)` — aplica una `Path` cúbica `p` en `i: Interval`
  (2 argumentos).
- `@builtin_transport(p, x)` — transporta `x` a lo largo de un camino de tipos
  `p` (2 argumentos).

Usar un marcador de **tipo** cúbico (como el destino de un alias `@builtin_*` a
nivel de tipos) en posición de valor se rechaza con `E0444`.

## Diagnósticos en tiempo de compilación {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Aridad:** `Exact(1)` (`[TextLiteral]`) · **Lista gramatical:** sí · **Estado:** Implementada

Emite un error en tiempo de compilación (`E0445`) con el mensaje literal y
aborta la compilación. El argumento debe ser un literal de texto (`E0444` en
caso contrario).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Aridad:** `Exact(1)` (`[TextLiteral]`) · **Lista gramatical:** sí · **Estado:** Implementada

Emite una advertencia en tiempo de compilación con el mensaje literal y
continúa la compilación, evaluándose a `()`. El argumento debe ser un literal de
texto.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipulación de tokens {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Aridad:** `Exact(1)` (`[Any]`) · **Lista gramatical:** sí · **Estado:** Implementada

Devuelve el texto fuente formateado de `expr` como una constante `Text` en
tiempo de compilación sin evaluar `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Aridad:** `AtLeast(0)` (`[Any]`) · **Lista gramatical:** sí · **Estado:** Implementada

Pliega cero o más argumentos literales en una única constante `Text` en tiempo
de compilación. `@concat()` con cero argumentos es válido y se evalúa a la
cadena vacía `""`. Los argumentos no literales se rechazan en tiempo de descenso.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Configuración de compilación {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Aridad:** `Exact(1)` (`[CfgPredicate]`) · **Lista gramatical:** sí · **Estado:** Implementada

Evalúa un predicado de configuración en tiempo de compilación mediante
`CfgEvaluator` y produce una constante `Bool`. Formas de predicado admitidas:

- Bandera de característica: `@cfg(feature = "async")`
- SO destino / arquitectura / ancho de puntero / endianness:
  `@cfg(target_os = "linux")`, `@cfg(target_arch = "aarch64")`,
  `@cfg(target_pointer_width = "64")`
- Familia de plataforma / modo: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Combinadores: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Como atributo de declaración o de bloque, `@cfg` excluye elementos, métodos,
casos de variante, campos de carga útil y bloques de sentencias inactivos antes
de la comprobación de tipos. Consulta
[Atributos](/es/docs/language/attributes#conditional-compilation-cfg) y
[Registro de atributos](/es/docs/reference/attribute-registry#conditional-compilation).

## Ubicación en el código fuente {#source-location}

Las cinco metafunciones de ubicación en el código fuente aceptan cero argumentos
(`Exact(0)`), figuran en `meta_function_name` y pueden escribirse sin paréntesis
(`@file`) o como llamada (`@file()`).

:::caution{title="Salida actual de generación de código para @file, @line y @column"}

`@module()` y `@function()` producen la ruta del módulo envolvente y el nombre
de la función. `@line()` y `@column()` se evalúan actualmente a `0`, y
`@file()` devuelve el prefijo del módulo envolvente mientras las posiciones
fuente por llamada aún no se propaguen a la generación de código VBC.

:::

### `@file()` {#file}

Devuelve el identificador de archivo de la ubicación fuente actual como `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Devuelve el número de línea fuente como `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Devuelve el número de columna fuente basado en 1 como `Int`.

### `@module()` {#module}

Devuelve la ruta separada por puntos del módulo actual como `Text` (por ejemplo,
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Devuelve el nombre simple de la función envolvente como `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numéricas {#numeric}

Catorce metafunciones numéricas descienden directamente a instrucciones VBC
únicas. Entran en posición de expresión a través de `meta_call`, y todas están
implementadas con aridad fija y comprobaciones de argumentos numéricos.

Cinco son **polimórficas sobre `Numeric`** (`Int` o `Float`): si todos los
argumentos son `Int`, el resultado es `Int`; si algún argumento es `Float`, el
resultado se amplía a `Float`:

| Función | Aridad | Argumentos | Devuelve | Estado |
|---------|--------|------------|----------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` o `Float` | Implementada |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementada |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementada |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` o `Float` | Implementada |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementada |

Nueve reciben **flotante y devuelven `Float`** (los argumentos enteros se
convierten implícitamente):

| Función | Aridad | Argumentos | Devuelve | Estado |
|---------|--------|------------|----------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Recurrencia polimórfica de Int:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Vías de escape de backend {#backend-escape-hatches}

Estas formas de bajo nivel apuntan directamente a VBC, ensamblador en línea,
LLVM o MLIR. El código de aplicación debería preferir las funciones normales de
la biblioteca estándar; estos nombres existen principalmente para `core/` y código
de sistemas de bajo nivel.

| Función | Aridad | Argumentos | Devuelve | Estado | Notas |
|---------|--------|------------|----------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido de la intrínseca | Implementada | Despacha una intrínseca VBC con nombre. El primer argumento debe ser un literal de texto (`E0444` para identificadores simples). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | inferido por el contexto | Implementada | Emite una intrínseca VBC mediante identificador de código de operación simple (usado en `core/math/`). El primer argumento debe ser un identificador. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implementada | Sentencia de ensamblador en línea / barrera (p. ej., `@asm("lfence")`). Se evalúa a `()` como no-op en el intérprete secuencial de Nivel 0; la emisión nativa apunta al Nivel 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido por el contexto / `()` | Implementada | Vía de escape del backend LLVM en posición de expresión; se evalúa a `()` en Nivel 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido por el contexto / `()` | Implementada | Suele escribirse como atributo de declaración (`@llvm_only(reason = "...")`); también se acepta en posición de expresión con el mismo descenso que `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **No implementada** (`E0442`) | Reservada; se rechaza en la llamada. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **No implementada** (`E0442`) | Reservada; se rechaza en la llamada. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **No implementada** (`E0442`) | Reservada; se rechaza en la llamada. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **No implementada** (`E0442`) | Reservada; se rechaza en la llamada. |

## Introspección en tiempo de ejecución {#runtime-introspection}

| Función | Aridad | Argumentos | Devuelve | Estado | Notas |
|---------|--------|------------|----------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Extrae el índice de etiqueta discriminante de un valor de tipo suma mediante `GetTag` de VBC. |
| `@has_gpu()` | `Exact(0)` | — | — | **No implementada** (`E0442`) | Reservada; se rechaza en la llamada. |

## Manejo de errores y asincronía {#error-handling-and-async}

| Función | Aridad | Argumentos | Devuelve | Estado | Notas |
|---------|--------|------------|----------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementada | Evalúa `expr` (invocando un cierre de cero argumentos si se proporciona) dentro de un límite `TryBegin`/`TryEnd` de VBC, devolviendo `Result.Ok(v)` o `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementada | Captura infracciones de seguridad de memoria CBGR de `expr` o de un cierre de cero argumentos como `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implementada | Ejecuta una expresión asíncrona de forma síncrona en Nivel 0 y produce su resultado. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implementada | Acepta 1 o 2 argumentos (usada tanto como modificador de `nursery` de 1 argumento como `nursery @timeout(100.ms) { ... }` y en forma de llamada de 2 argumentos); devuelve el primer argumento evaluado. |

## Memoria y CBGR {#memory-and-cbgr}

| Función | Aridad | Argumentos | Devuelve | Estado | Notas |
|---------|--------|------------|----------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implementada | Transfiere la propiedad de `val` y suprime su destructor. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implementada | Comprueba identidad de referencia/puntero (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Lee la generación CBGR portada por una referencia. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Lee la generación CBGR almacenada en la cabecera de asignación. |

## Colecciones y desenvoltura {#collections-and-unwrapping}

| Función | Aridad | Argumentos | Devuelve | Estado | Notas |
|---------|--------|------------|----------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implementada | Extrae el campo de carga útil 0 de un `Maybe<T>` o una variante portadora de datos; entra en pánico si está ausente. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implementada | Reserva una `List<T>` vacía con una sugerencia opcional de capacidad. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implementada | Reserva una `List<Byte>` empaquetada por bytes vacía (1 byte por elemento; capacidad predeterminada 16 si se omite). |

## Introspección de tipos {#type-introspection}

:::caution{title="Reservadas y rechazadas (E0442)"}

Las trece metafunciones de introspección de tipos en posición de expresión
siguientes están registradas en `verum_ast::meta_fn::REGISTRY` con
`Status::Unimplemented`. Llamar a cualquiera de ellas en posición de expresión
se rechaza con `E0442` nombrando la metafunción en lugar de devolver `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Para tamaño, alineación, paso (stride), nombre de tipo e ID de tipo, usa las
[Propiedades de tipo](/es/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). Dentro de declaraciones `meta fn`, usa el
metacontexto `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Todas las formas que reciben un tipo pasan el tipo como **argumento posicional**
entre paréntesis (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), no como
argumento de tipo genérico.

| Función | Aridad | Argumentos | Lista gramatical | Retorno previsto | Estado |
|---------|--------|------------|------------------|------------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | sí | `Text` (prefiere `T.name`) | **No implementada** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | sí | `List<(Text, Type)>` | **No implementada** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | sí | `Type` | **No implementada** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | sí | `List<(Text, Type)>` | **No implementada** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | sí | `List<(Text, Type)>` | **No implementada** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | sí | expresión de campo | **No implementada** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | sí | `Bool` | **No implementada** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | sí | `Bool` | **No implementada** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | sí | `Bool` | **No implementada** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | sí | `Bool` | **No implementada** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usa `T.size`) | **No implementada** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usa `T.alignment`) | **No implementada** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usa `T.id`) | **No implementada** (`E0442`) |

### Firmas superficiales previstas {#intended-surface-signatures}

- **`@type_name(T)`** — nombre canónico de `T` como `Text` (por ejemplo,
  `"cog.models.User"`). Equivalente a `T.name`.
- **`@type_of(expr)`** — valor de tipo en tiempo de compilación de `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — descriptores de campos de un tipo
  registro en orden de declaración.
- **`@variants_of(T)`** — descriptores de variantes de un tipo suma.
- **`@field_access(instance, "field")`** — acceso a campo en tiempo de
  compilación mediante nombre literal de campo.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — predicados de
  clasificación `Bool`.
- **`@implements(T, P)`** — prueba `Bool` de conformidad con protocolo.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — reemplazadas por las
  propiedades de tipo `T.size`, `T.alignment` y `T.id`.

```verum
// Forma de reflexión prevista dentro de una meta fn (usando métodos de TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Metafunciones integradas de recursos de compilación e información del proyecto {#build-asset-and-project-info-meta-builtins}

:::caution{title="No están en el registro de expresiones @ (E0410 si se invocan con @)"}

Los auxiliares de carga de recursos y estampado de versión siguientes están
registrados como funciones integradas del metaintérprete bajo `BuildAssets` y
`ProjectInfo` (`crates/verum_compiler/src/meta/builtins/build_assets.rs` y
`project_info.rs`), **no** en `verum_ast::meta_fn::REGISTRY`. Escribir
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()` o `@project_build_time_ms()` en posición de expresión
ordinaria falla con el error estricto de compilación `E0410`.

Dentro de una `meta fn`, accede a los recursos de compilación y metadatos del
proyecto a través de los contextos `BuildAssets` y `ProjectInfo`
(`core.meta.contexts`).

:::

### Funciones integradas en entorno aislado de recursos de compilación (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Todas las rutas se resuelven respecto a la raíz del proyecto y los directorios
de recursos configurados:

- Las rutas absolutas (como `/etc/passwd`) se rechazan antes de cualquier
  llamada al sistema de archivos.
- El recorrido ascendente de rutas (`..`) falla con un error de entorno aislado.
- Los enlaces simbólicos que escapan de la raíz del proyecto fallan en la
  comprobación de resolución de ruta.
- Las rutas son rutas literales relativas al proyecto sin expansión de variables
  de entorno.

| Función integrada | Firma | Descripción | Estado en `@`-expr |
|-------------------|-------|-------------|--------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Carga los bytes del archivo respecto a la raíz del proyecto | `E0410` como `@embed` (solo metafunción integrada) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Empareja recursivamente archivos del proyecto en orden lexicográfico (profundidad máxima de recorrido 64; admite `*`, `?` y `**` independiente) | `E0410` como `@embed_glob` (solo metafunción integrada) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Lee texto UTF-8 respecto a la raíz del proyecto | solo metafunción integrada |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Analiza un archivo TOML de tabla raíz en un `Map` en tiempo de compilación | solo metafunción integrada |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Analiza un archivo TOML (`1` argumento devuelve `Map<Text, Any>`); con `fn_name` (`2` argumentos), invoca la `meta fn` de usuario `fn_name` sobre ese mapa y devuelve `Any` (típicamente `List<Item>`) | `E0410` como `@codegen` (solo metafunción integrada) |
| `asset_exists(path)` | `(Text) -> Bool` | Comprueba si existe una ruta de recurso | solo metafunción integrada |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Lista las entradas de directorio bajo la raíz del proyecto | solo metafunción integrada |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Devuelve `(size, mtime_ns, is_dir, is_file, is_symlink)` | solo metafunción integrada |

### Funciones integradas de estampado de versión (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

La canalización rellena los metadatos del proyecto (versión de `Verum.toml`,
revisión de git y marca de tiempo de compilación) en el metacontexto. Cuando
la captura de la revisión de git o del reloj del sistema no está disponible
(o no se ha rellenado en el metacontexto), `project_git_revision()` recurre
a `""` y `project_build_time_ms()` recurre a `0`:

| Función integrada | Firma | Respaldo | Estado en `@`-expr |
|-------------------|-------|----------|--------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` como `@version_stamp` (solo metafunción integrada) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` como `@project_git_revision` (solo metafunción integrada) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` como `@project_build_time_ms` (solo metafunción integrada) |

## Resumen completo del registro {#complete-registry-summary-all-66-rows-builtin}

Las 68 entradas registradas siguientes coinciden literalmente con
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (más el espacio de nombres
abierto `@builtin_*`). Las filas marcadas como **No implementada** se
rechazan con `E0442` al invocarlas.

| Metafunción | Aridad | Tipos de argumento | Lista gramatical | Devuelve | Estado |
|-------------|--------|--------------------|------------------|----------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | sí | valor de expr | Implementada |
| `@builtin_i0` | `Exact(0)` | `[]` | no | `Interval` | Implementada |
| `@builtin_i1` | `Exact(0)` | `[]` | no | `Interval` | Implementada |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | no | `Interval` | Implementada |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implementada |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implementada |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | no | `Bool` | Implementada |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | no | `Glue<A>(@builtin_i0, family, evidence)` | Implementada |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | no | `A` | Implementada |
| `@builtin_*` (espacio de nombres abierto) | definido por declaración | definido por declaración | no | definido por declaración | definido por declaración |
| `@error` | `Exact(1)` | `[TextLiteral]` | sí | `!` (`E0445`) | Implementada |
| `@warning` | `Exact(1)` | `[TextLiteral]` | sí | `()` | Implementada |
| `@stringify` | `Exact(1)` | `[Any]` | sí | `Text` | Implementada |
| `@concat` | `AtLeast(0)` | `[Any]` | sí | `Text` | Implementada |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | sí | `Bool` | Implementada |
| `@file` | `Exact(0)` | `[]` | sí | `Text` | Implementada (prefijo de módulo) |
| `@line` | `Exact(0)` | `[]` | sí | `Int` | Implementada (devuelve `0`) |
| `@column` | `Exact(0)` | `[]` | sí | `Int` | Implementada (devuelve `0`) |
| `@module` | `Exact(0)` | `[]` | sí | `Text` | Implementada |
| `@function` | `Exact(0)` | `[]` | sí | `Text` | Implementada |
| `@type_name` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | sí | — | No implementada (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | sí | — | No implementada (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | sí | — | No implementada (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | sí | — | No implementada (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | no | — (usa `T.size`) | No implementada (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | no | — (usa `T.alignment`) | No implementada (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | no | — (usa `T.id`) | No implementada (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | no | definido por intrínseca | Implementada |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | no | inferido por el contexto | Implementada |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | no | — | No implementada (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | No implementada (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | No implementada (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | `()` | Implementada |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | inferido por el contexto | Implementada |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | no | inferido por el contexto | Implementada |
| `@with_params` | `AtLeast(1)` | `[Any]` | no | — | No implementada (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | no | `Int` | Implementada |
| `@has_gpu` | `Exact(0)` | `[]` | no | — | No implementada (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | no | `Int` o `Float` | Implementada |
| `@sqrt` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@sin` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@cos` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@tan` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@log` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@exp` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@floor` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@ceil` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@round` | `Exact(1)` | `[Float]` | no | `Float` | Implementada |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementada |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementada |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | no | `Int` o `Float` | Implementada |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementada |
| `@catch` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implementada |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implementada |
| `@block_on` | `Exact(1)` | `[Any]` | no | `T` | Implementada |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | no | `T` | Implementada |
| `@forget` | `Exact(1)` | `[Any]` | no | `()` | Implementada |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | no | `Bool` | Implementada |
| `@get_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implementada |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implementada |
| `@unwrap` | `Exact(1)` | `[Any]` | no | `T` | Implementada |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<T>` | Implementada |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<Byte>` | Implementada |

## Véase también {#see-also}

- **[Atributos](/es/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` y reglas de atributos de declaración.
- **[Registro de atributos](/es/docs/reference/attribute-registry)** — todos los
  atributos de declaración registrados con sus objetivos y semántica.
- **[Metaprogramación](/es/docs/language/meta/overview)** — `meta fn`,
  `quote` y macros por etapas.
- **[Funciones integradas](/es/docs/reference/builtins)** — contrapartes en
  tiempo de ejecución (`print`, `assert`, `panic`).
- **[Propiedades de tipo](/es/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` y `T.id`.
