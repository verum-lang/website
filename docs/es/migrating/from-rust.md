---
sidebar_position: 1
title: Desde Rust
description: Mapeo concepto por concepto para desarrolladores de Rust que migran a Verum.
locale: "es"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/es/docs/migrating/from-rust"
---

# Migración desde Rust {#migrating-from-rust}

Verum resultará familiar a los desarrolladores de Rust. El mapeo general
de abajo te permitirá escribir código rápidamente; las sutilezas se señalan con
**Diferencias**.

:::tip{title="Los 5 primeros errores de compilación que encuentran los desarrolladores de Rust"}
1. **Literal de cadena a `&Text` (`E400`):** `"hello"` tiene tipo propietario `Text`; pasa `&"hello"` donde una función espere `&Text`.
2. **Macros de Rust con `!`:** no existe sintaxis de macros con `!` — escribe `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` y `@derive(...)`.
3. **Palabras cortas reservadas / no enlazables (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` no pueden usarse como nombres de variable.
4. **Las rutas usan `.` y no `::`:** escribe `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (nunca `::` en código fuente de Verum).
5. **Contratos que no fallan bajo `verum check`:** `verum check` solo comprueba tipos; ejecuta `verum verify` para invocar al solucionador SMT sobre `requires`/`ensures`/refinamientos.
:::

## Inicio rápido {#quick-start}

Ejecuta este ejemplo compacto para ver los equivalentes directos en Verum de `struct`, `impl`, `Vec`, `String` y `Option` de Rust:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Referencia rápida {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (igual) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (conteo atómico de referencias; sin `Rc` no atómico separado) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — función + literal de formato |
| `format!("x = {}", x)` | `f"x = {x}"` — literal, sin macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operador, sin macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (igual) |
| operador `?` | operador `?` (igual) |
| `async fn f() -> T` | `async fn f() -> T` (igual) |
| `.await` | `.await` (igual) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (submódulo; la forma con punto `module a.b;` declara la ruta de módulo del archivo actual) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` es un sinónimo aceptado), `public(cog)`, `public(super)` |
| (sin equivalente) | `public(in path)` — restringir a un subárbol con nombre |
| (sin equivalente) | `protected` — limitado al módulo definitorio por el comprobador de acceso |
| `unsafe { ... }` | `unsafe { ... }` (igual) |
| `&T` | `&T` (pero verificado por CBGR) |
| `&'a T` | `&T` — CBGR comprueba la desreferencia; `'a` se analiza sintácticamente pero se descarta |
| (sin equivalente) | `&checked T` — referencia de coste cero demostrada segura |
| (sin equivalente) | `&unsafe T` — referencia de coste cero sin comprobación |
| `*const T`, `*mut T` | `*const T`, `*mut T` (igual) |

Las grafías de visibilidad no implican reglas de acceso idénticas a las de Rust.
`public(super)` (`pub(super)`) concede acceso únicamente al módulo padre inmediato.
`internal` es distinto de `public(cog)` y permanece limitado al módulo definitorio;
`protected` no concede acceso a tipos implementadores ni a submódulos mediante
la comprobación de acceso. Las rutas de importación desde fuente y de carga de proyecto también difieren en
cómo preservan las declaraciones restringidas. Consulta
[Módulos → visibilidad](/es/docs/language/modules#visibility) antes de depender de
estos modificadores como frontera de importación.

---

## Propiedad y préstamo {#ownership-borrowing}

Mismo modelo central. Diferencias:

**Sin anotaciones de tiempo de vida en las firmas.** La comprobación generacional
en tiempo de ejecución de CBGR absorbe lo que el análisis de tiempos de vida de Rust rastreaba estáticamente.
La sintaxis sigue siendo aceptada — `fn f<'a>(x: &'a T)` se analiza sintácticamente — pero una
anotación de tiempo de vida se descarta y no restringe nada, por lo que no es
una vía de escape para un caso que CBGR no pueda expresar. Usa `&checked T` cuando
quieras que el compilador rechace código que requeriría una comprobación en tiempo de ejecución.

**Tres niveles de referencia.** `&T` está verificado por CBGR (< 15 ns de presupuesto
de diseño, típicamente pocos nanosegundos de un dígito por desreferencia — una
única comparación de generación+época local a la línea de caché). El análisis de
escape promueve la mayoría de `&T` a `&checked T` (coste cero) en tiempo de
compilación. Usa `&checked T` **explícitamente** cuando quieras que el compilador
rechace código que de otro modo forzaría una comprobación en tiempo de ejecución.
`&unsafe T` es para FFI y primitivas.

**Sin «pelear con el borrow checker».** La mayor parte de lo que un desarrollador de Rust
tenía que reestructurar por los tiempos de vida, Verum lo acepta directamente — a un pequeño
coste en tiempo de ejecución que el análisis de escape suele eliminar.

---

## Enumeraciones → tipos suma {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

La construcción es `Shape.Circle { radius: 1.0 }` (con el punto) —
los constructores de variantes tienen su espacio de nombres bajo el tipo.

---

## Traits → protocolos {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Los tipos asociados son `type Item;`
(igual). Los métodos por defecto se proporcionan en el cuerpo del protocolo.

**Extensión de protocolos**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Coherencia**: misma «regla de huérfanos» que en Rust — al menos uno entre el
protocolo o el tipo debe pertenecer al cog que proporciona la implementación.
Las implementaciones solapadas sin `@specialize` son errores estrictos
(`error<E405>`) bajo la coherencia `strict` predeterminada, mientras que las
implementaciones huérfanas no solapadas emiten actualmente una advertencia
`[coherence]` en lugar de fallar la compilación. Trata esa advertencia como un
error que debes resolver (usa un envoltorio *newtype* cuando conectes tipos y
protocolos externos).

---

## Manejo de errores {#error-handling}

- `Result<T, E>` — API idéntica (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API idéntica.
- Tipos suma de error estilo `thiserror`: implementa `Display` (y `Debug`)
  explícitamente en tu tipo suma (en la ruta ordinaria de compilación, las
  derivaciones integradas expanden `Clone`, `Hash`, `PartialEq`, `Eq`, además de
  `Ord`/`Default` en registros; `@derive(Debug, Display, Error)` emite
  actualmente `W0507`).
- `anyhow::Error`: usa `core.base.result.Error` (también exportado como
  `core.base.Error` — un comodín ligero que transporta `message: Text`)
  junto con tus propios errores tipados donde importe.

**`throws(E)`**: para funciones que pueden lanzar un tipo de error específico —
como en Swift 6. `throw E` dentro, `?` para propagar.

**`try { } recover { } finally { }`**: manejo estructurado de errores.
Como un bloque `match` pero a nivel de sentencia, con limpieza garantizada.

---

## Iteradores {#iterators}

Mismo modelo mental. Toda colección tiene `.iter()`, `.iter_mut()`,
`.into_iter()`. Todos los combinadores (`map`, `filter`, `fold`, etc.)
están presentes. Consulta [stdlib → base → Iterator](/es/docs/stdlib/base#iterator-and-adapters).

---

## Macros {#macros}

Sin `!`. Todo es `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // llamada a función + literal de formato
let s = f"hi {x}";             // Text mediante literal de formato
let xs = [1, 2, 3];            // literal de lista, sin macro alguna
@derive(Clone)
type Foo is { ... };            // atributo
```

**Escribir tu propia macro procedimental**: `meta fn` + `quote { ... }`.
Consulta [metaprogramación](/es/docs/language/meta/overview).

---

## Asincronía {#async}

- `async fn`, `.await`, `Future<Output = T>` — igual.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — sin macro, expresión de palabra clave.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (o `channel<T>()` para canal sin límite).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` integrado — concurrencia
  totalmente estructurada.
- Sin empaquetado `Pin<Box<Future>>` para async-trait — los protocolos admiten
  métodos asíncronos de forma nativa.

---

## No-std / embebido {#no-std-embedded}

`Verum.toml` (también acepta `verum.toml`):

```toml
[language]
profile = "systems"          # permite unsafe + punteros crudos

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # o usa @cfg(runtime = "embedded") en el código
```

En lugar de `#![no_std]`, declara el perfil `systems` y condiciona el
código que requiere asignador con `@cfg(runtime = "embedded")`. La biblioteca
estándar de Verum está unificada bajo `core`; cuando la configuración de tiempo
de ejecución embebido está activa, se omiten las capas de tiempo de ejecución
dependientes del sistema operativo y el código embebido apunta a almacenamiento
en pila o con asignadores personalizados.

---

## Unsafe {#unsafe}

Bloques `unsafe { ... }`, `unsafe fn`, bloques `extern "C"` — misma
forma. Adicional: `&unsafe T` como nivel explícito de referencia (no
necesitas envolverlo en un bloque `unsafe` para sostener una; necesitas `unsafe`
para desreferenciar).

---

## Verificación — la parte nueva {#verification-the-new-part}

Esta es la razón de ser de Verum. No existe equivalente en Rust.

**Tipos de refinamiento**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

El sistema de tipos rechaza a los invocadores que no puedan demostrar `b != 0`. El motor
de verificación formal lo demuestra donde puede; el análisis de flujo acota los tipos
a través del flujo de control; en cualquier lugar donde el compilador no pueda demostrarlo,
obtienes un diagnóstico detallado con un contraejemplo.

**Contratos**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // verificado estáticamente
{ ... }
```

Avanza por etapas:
1. Empieza con `@verify(runtime)` — refinamientos como aserciones.
2. Añade tipos de refinamiento donde el invariante importe.
3. Sube a `@verify(formal)` — el motor de verificación formal demuestra las obligaciones.
4. Escala a `@verify(thorough)` para comprobaciones obligatorias de invariantes, marcos y terminación, a `@verify(reliable)` para validación cruzada independiente de doble motor, o a `@verify(certified)` para certificados de prueba exportables verificados por el núcleo.

Consulta [verificación gradual](/es/docs/verification/gradual-verification).

---

## Herramientas {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (conjunto de banderas compatible con libtest; ver abajo) |
| `cargo bench` | `verum bench` (muestreo con presupuesto de tiempo, líneas base) |
| macro `proptest!` | atributo `@property fn(args)` — integrado, sin crate |
| `cargo-llvm-cov` | `verum test --coverage` (instrumenta contadores de funciones; la exportación a disco/`llvm-cov` aún no está implementada) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (también acepta `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (también acepta `verum.lock`) |
| `rustup` | innecesario — `verum` es un único binario autocontenido |

---

## Pruebas {#testing}

La superficie de pruebas de Verum está integrada en el binario `verum` — sin
crates separados como `proptest`, `criterion` o `insta` que instalar
(`verum test --coverage` también añade instrumentación básica de contadores de
funciones, aunque la exportación a disco/`llvm-cov` aún no está implementada).
El mapeo mental sigue aproximadamente la forma de libtest, con pruebas de
propiedades nativas:

```rust
// Rust — crates separados
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — integrado
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Diferencias destacables:

- **Sin `#[cfg(test)]`** — las pruebas viven bajo `tests/`, nunca en línea. La
  estructura por archivo reemplaza el código repetitivo de `mod tests`.
- **Sin bloque `proptest!`** — `@property` es un atributo normal sobre
  una `fn` normal. Los tipos de refinamiento alimentan al generador, eliminando
  la mayor parte del código repetitivo de `Strategy`.
- **Base de datos de regresiones integrada** — las semillas que fallan se persisten en
  `target/test/pbt-regressions.json` y se reproducen primero; haz commit de ella para
  cobertura permanente en CI. Sin archivo separado como `proptest-regressions/`.
- **Líneas base integradas** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` vienen con el binario. Los
  formatos de salida cubren `table`, `json`, `csv` y `markdown`.
- **Formatos de salida**: `--format pretty | terse | json | junit | tap | sarif`.
  Sin necesidad de adaptadores `cargo2junit` o `tap-junit`.

La referencia completa se encuentra en **[Herramientas → Pruebas](/es/docs/tooling/testing)**;
el recorrido en **[Tutoriales → Recorrido de pruebas](/es/docs/tutorials/testing-walkthrough)**
refleja el ciclo de desarrollo guiado por pruebas que esperaría un desarrollador de Rust.

---

## Primeros escollos habituales {#common-first-pain-points}

1. **«¿Por qué sin tiempos de vida?»** — CBGR gestiona la mayoría de los casos en tiempo de ejecución. Usa
   `&checked T` cuando quieras que el compilador prometa sobrecarga cero.
2. **«¿Por qué el constructor usa un punto?»** — Las variantes y funciones
   asociadas tienen su espacio de nombres bajo el tipo (`Shape.Circle { ... }`,
   `List.new()`). Consistente entre registros, tipos suma y protocolos.
3. **«¿Dónde está `cargo add`?»** — `verum deps add <dep>`. Los
   verbos de dependencias viven bajo `deps` (`add` / `remove` / `update` /
   `list`) y los verbos del registro bajo `package` (`publish` /
   `search` / `install`).
4. **«¿Cómo hago `Box<dyn Trait>`?»** — `Heap<dyn Protocol>`.
5. **«¿Dónde está `mem::replace` / `mem::take`?»** — `core.base.memory.replace`
   (también `core.intrinsics.memory.replace`) reemplaza un valor in situ y
   devuelve el anterior; `core.base.memory.take` reemplaza un valor `Default`
   por `T.default()` y devuelve el anterior. `Maybe<T>` también proporciona
   `take(&mut self) -> Maybe<T>`. (Ten en cuenta que `List.take(n)` no está
   relacionado — devuelve los primeros `n` elementos.)
6. **«¿Por qué `f"{x}"` y no `format!("{x}")`?»** — las cadenas de formato son
   literales, no macros. El compilador las valida.

---

## Véase también {#see-also}

- **[Recorrido del lenguaje](/es/docs/getting-started/tour)** — curso intensivo de 10 minutos.
- **[Principios de ingeniería](/es/docs/foundations/principles)** — por qué Verum tomó
  decisiones de diseño diferentes.
- **[Espectro de verificación](/es/docs/verification/gradual-verification)**
  — la funcionalidad que Rust no tiene.
