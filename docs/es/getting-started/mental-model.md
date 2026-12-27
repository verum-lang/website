---
sidebar_position: 3
title: Modelo mental y piedra de Rosetta
description: "Si vienes de Rust, TypeScript, Go o C++: mapa de sintaxis lado a lado y los cinco cambios de paradigma principales en Verum."
locale: "es"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/es/docs/getting-started/mental-model"
---

# Modelo mental y piedra de Rosetta {#mental-model-rosetta-stone}

Si ya escribes Rust, TypeScript, Go o C++, conoces casi todo el flujo
de control y el modelado de datos de Verum. La forma más rápida de ser
productivo es mapear una sola vez la sintaxis superficial y comprender
cinco puntos en los que Verum adopta deliberadamente un compromiso de
diseño distinto.

## Inicio rápido {#quick-start}

Descubre la sintaxis unificada `type ... is` de Verum (newtype, registro, tipo suma), las colecciones semánticas (`List`, `Text`), la comprobación de patrones `is` y la interpolación `f"..."` en un solo programa ejecutable:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Piedra de Rosetta de sintaxis lado a lado {#side-by-side-syntax-rosetta-stone}

Verum usa **una forma unificada `type ... is`** para registros, tipos
suma, newtypes, refinamientos y protocolos, **nombres semánticos** para
las colecciones principales (`List`, `Map`, `Text`), **sin macros con
sufijo `!`**, y **construcciones en tiempo de compilación con prefijo
`@`**.

| Concepto | Rust | TypeScript | Go | Verum |
|----------|------|------------|----|-------|
| Registro / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Tipo suma / unión etiquetada | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct con etiqueta / interfaz | `type Opt<T> is None \| Some(T);` |
| Protocolo / trait / interfaz | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Bloque de implementación | `impl Show for Point { ... }` | `class Point implements Show { ... }` | receptor implícito `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Genéricos y cotas | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listas, mapas y texto | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Asignación en heap | `Box::new(x)` | GC automático | GC automático / `&T{}` | `Heap.new(x)` |
| Interpolación de cadenas | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Valores opcionales y falibles | `Option<T>`, `Result<T, E>` | `T \| null`, excepciones | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Importaciones y raíz del paquete | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibilidad | `pub fn`, `pub(crate)` | `export function` | `Exported` con mayúscula inicial | `public fn`, `public(cog)` |
| Atributos de compilación | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | decoradores / plugins de compilación | struct tags / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Impresión y aserciones | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Si vienes de C++"}
Mapea `struct` y `std::variant` a `type ... is`, `std::vector` / `std::unordered_map` / `std::string` a `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` a `Heap<T>`, y los `concept` de C++20 a `protocol`. La limpieza al salir del ámbito usa sentencias explícitas `defer` y `errdefer`; las referencias seguras usan por defecto `&T` comprobadas por generación, mientras que los punteros crudos (`*const T`, `*mut T`) siguen disponibles dentro de bloques `unsafe` bajo el perfil `systems`.
:::

## Los cinco cambios de paradigma {#the-five-paradigm-shifts}

### 1. Copia por defecto, `affine` y `linear` opcionales {#1-copy-by-default-opt-in-affine-and-linear}

Los valores ordinarios en Verum son **sin restricciones** —pasar un
registro o un número de un lado a otro no provoca conflictos con el
comprobador de préstamos desde el primer día. Cuando un tipo modela un
recurso real de un solo uso como un descriptor de archivo, un guarda de
bloqueo, un socket o una transacción de base de datos, activa las
reglas subestructurales en la propia declaración `type`:

```verum
type Point is { x: Float, y: Float };          // sin restricciones: copia/uso libre
type affine FileHandle is { fd: Int };         // como máximo una vez: solo movimiento, puede descartarse
type linear Transaction is { tx_id: Int };     // exactamente una vez: debe consumirse
```

- **`affine`** impide la duplicación accidental (como los tipos de solo
  movimiento en Rust) mientras sigue permitiendo descartar un valor.
- **`linear`** va un paso más allá: el compilador rechaza cualquier ruta
  de control que descarte el valor sin pasarlo a una función consumidora
  como `commit(tx)` o `rollback(tx)`.
- La linealidad se propaga automáticamente a través de los registros y
  tipos suma contenedores, y el préstamo (`&handle`) nunca consume al
  propietario.

Consulta [Tipos lineales y afines](/es/docs/language/linearity) y
[Modelo de memoria](/es/docs/language/memory-model).

### 2. Referencias de tres niveles (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

La seguridad de memoria en Verum se basa en **CBGR (referencias
generacionales basadas en capacidades)** en lugar de anotaciones de
tiempo de vida obligatorias en cada firma. Tú eliges cuánta
comprobación lleva cada referencia:

| Nivel | Sintaxis | Sobrecarga objetivo | Cómo se establece la seguridad |
|-------|----------|---------------------|--------------------------------|
| Nivel 0 (predeterminado) | `&T`, `&mut T` | `< 15 ns` | Comprobación de generación al desreferenciar; no requiere anotaciones de tiempo de vida. |
| Nivel 1 | `&checked T` | `0 ns` | El análisis de escape demuestra estáticamente que el referente vive más que la referencia. |
| Nivel 2 | `&unsafe T` | `0 ns` | Requiere prueba manual de seguridad dentro de código `unsafe` (perfil `systems`). |

Escribe primero `&T` ordinario. Cuando el perfilado identifique un bucle
interno crítico, promueve las referencias demostradas a `&checked T` sin
reescribir tus estructuras de datos en torno a parámetros de tiempo de
vida, y reserva `&unsafe T` para fronteras FFI de bajo nivel o de
asignadores.

Consulta [Referencias y CBGR](/es/docs/language/references) y
[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals).

### 3. Contextos (`using [...]`) frente a propiedades computacionales {#3-contexts-using-vs-computational-properties}

Verum separa la **inyección de dependencias en tiempo de ejecución** del
**seguimiento de efectos secundarios en tiempo de compilación** en dos
mecanismos distintos:

| Mecanismo | Sintaxis | Qué rastrea | Fase |
|-----------|----------|-------------|------|
| **Sistema de contextos** | `context`, `provide`, `using [...]` | Dependencias intercambiables en tiempo de ejecución (`Database`, `Logger`, `Clock`, `FileSystem`, servicios personalizados) | Tiempo de ejecución (DI explícita) |
| **Propiedades computacionales** | Inferidas automáticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Efectos secundarios observados en el cuerpo de una función y en las funciones que invoca | Tiempo de compilación (coste en tiempo de ejecución `0 ns`) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Quien llama suministra la implementación concreta mediante `provide` (por
ejemplo, un registrador estructurado real en producción o un espía en
memoria en una prueba unitaria). Las primitivas integradas del compilador
como `print`, `assert` y `panic` no requieren una cláusula `using [...]`.

:::info{title="Por qué Verum no tiene efectos algebraicos"}
Verum intencionadamente **no** tiene efectos algebraicos ni
continuaciones delimitadas reanudables, y nunca se refiere a las
propiedades computacionales como «efectos». Separar la DI explícita en
tiempo de ejecución (`using [...]`) de las propiedades computacionales
inferidas mantiene predecibles las pilas de llamadas para la generación
de código AOT nativo, elimina transferencias de control no locales ocultas
y ofrece a los equipos un modelo mental directo: `using [...]` enumera
*qué servicios deben proporcionarse*, mientras que las propiedades
computacionales describen *qué hace la función*.
:::

Consulta [Sistema de contextos](/es/docs/language/context-system).

### 4. Verificación gradual (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

La verificación en Verum es opcional por tipo y por función. No necesitas
demostraciones formales para empezar a entregar código:

1. **Comprobación rápida de tipos (`verum check`)** — itera con registros,
   tipos suma y protocolos ordinarios.
2. **Añade refinamientos y contratos (`verum verify`)** — restringe
   invariantes del dominio con refinamientos `{ self > 0 }` o cláusulas
   `requires` / `ensures` y descárgalos mediante el pipeline SMT de Verum
   donde la corrección importe.
3. **Elige tu nivel de ejecución (`verum run --tier`)** — ejecuta de
   inmediato en el intérprete de VBC (Verum Bytecode) (Nivel 0) o compila
   a código máquina nativo mediante LLVM AOT (Nivel 1):

```bash
verum check app.vr                     # comprobación rápida de tipos
verum verify app.vr                    # descarga refinamientos y contratos mediante SMT
verum run --tier interpret app.vr      # Nivel 0: intérprete VBC (atajo: --interp)
verum run --tier aot app.vr            # Nivel 1: binario nativo LLVM (atajo: --aot)
```

Empieza con comprobaciones en tiempo de ejecución en el perfil
`application`, promueve los módulos críticos a `@verify(static)` o
`@verify(formal)`, y escala a `@verify(certified)` únicamente en las
fronteras que justifiquen certificados de prueba.

Consulta [Verificación gradual](/es/docs/verification/gradual-verification)
y [Niveles de ejecución](/es/docs/architecture/runtime-tiers).

### 5. La trampa de las 54 palabras clave no vinculables {#5-the-54-unbindable-keywords-gotcha}

La especificación del lenguaje Verum reserva solo **3 palabras clave
centrales** (`let`, `fn`, `is`), manteniendo contextual la mayor parte del
vocabulario de la gramática. Sin embargo, en la práctica, el analizador
sintáctico rechaza actualmente **54** tokens de palabras clave en
posiciones de enlace de variables.

Vincular palabras cotidianas en inglés como `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`,
`const`, `unsafe`, `public`, `private`, `mount`, `extern`, `unknown`,
`typeof`, `affine`, `linear`, `tensor`, `throws`, `finally`, o palabras de
flujo de control (`if`, `else`, `for`, `while`, `loop`, `break`,
`continue`, `return`) produce `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Además, `mut`, `ref`, `self`, `Self`, `true` y `false` no pueden usarse
como nombres de variables. Siempre que te encuentres con `E071`,
renombra el enlace a un sustantivo más específico o añade un guion bajo
final (`view_`).

Consulta [Referencia de palabras clave](/es/docs/reference/keywords)
para ver la clasificación completa de la gramática y
[Diagnósticos](/es/docs/reference/diagnostics) para obtener explicaciones
de los errores.

## A dónde ir después {#where-to-go-next}

- **[Tu primera hora](/es/docs/getting-started/first-hour)** — abre
  Studio, ejecuta un programa y un script, y verifica un contrato acotado
  de principio a fin.
- **[Hola, mundo](/es/docs/getting-started/hello-world)** — crea la
  estructura de un proyecto con `verum new`, demuestra un tipo de
  refinamiento y ejecuta pruebas.
- **[Recorrido por el lenguaje](/es/docs/getting-started/tour)** — explora
  tipos, protocolos, contextos, concurrencia, verificación y
  metaprogramación.
- **Guías de migración de lenguajes:**
  - [Migrar desde Rust](/es/docs/migrating/from-rust)
  - [Migrar desde TypeScript](/es/docs/migrating/from-typescript)
  - [Migrar desde Go](/es/docs/migrating/from-go)
- **[Resumen de la biblioteca estándar](/es/docs/stdlib/overview)** —
  explora las colecciones, E/S, redes, concurrencia y módulos de
  verificación.
