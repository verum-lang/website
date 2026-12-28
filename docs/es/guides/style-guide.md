---
sidebar_position: 2
title: Guía de estilo
description: "Nomenclatura, formato, importaciones y modismos: las convenciones que sigue la biblioteca estándar."
locale: "es"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/es/docs/guides/style-guide"
---

# Guía de estilo {#style-guide}

Convenciones usadas por `core/` y por el propio compilador. Aplicadas por
`verum fmt`; exigidas (con anulaciones configurables) por `verum lint`.

## Inicio rápido {#quick-start}

Fragmento de referencia que sigue todas las reglas de nomenclatura y formato de esta guía (constantes en `SCREAMING_SNAKE_CASE`, tipos y variantes en `UpperCamelCase`, funciones en `snake_case` y coincidencia cualificada de variantes):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Hoja de referencia rápida {#style-cheat-sheet}

| Elemento | Convención | Ejemplo |
|---|---|---|
| Tipos, registros, variantes de suma, protocolos | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Funciones, métodos, locales, campos, módulos | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Constantes y estáticos | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibilidad | `public`, `public(cog)`, `public(super)`, privada por defecto | `public fn open(...)` |
| Formato (`verum.toml` `[fmt]`) | 4 espacios, `max_width = 100`, comas finales, `mount` ordenados | `verum fmt --check` |
| Pruebas | `@test` / `@property` de nivel superior en `tests/*.vr` | `verum test` |

## Nomenclatura {#naming}

### Tipos {#types}

`UpperCamelCase`. Los constructores de tipo (variantes) usan la misma capitalización.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protocolos {#protocols}

`UpperCamelCase`, normalmente un verbo o un adjetivo.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Funciones, métodos y variables {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Constantes y estáticos {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Módulos {#modules}

`lower_snake_case`, en singular para conceptos y en plural cuando el módulo
agrupa instancias.

```
core.net.tcp           // concepto
core.collections       // colección de tipos
core.math.linalg       // subárea
```

### Parámetros genéricos {#generic-parameters}

Una letra en mayúscula, significativa siempre que sea posible. Usa `T` para parámetros de
tipo único, `K`/`V` para claves/valores, `E` para errores, `F` para
funciones, `S` para estado e `I` para iteradores.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Tiempos de vida {#lifetimes}

Verum no requiere anotaciones de tiempo de vida en las firmas: CBGR y el
análisis de escape gestionan la seguridad de las referencias. El analizador sintáctico
acepta tokens de tiempo de vida (`'a`, `'b`) por legibilidad o migración desde
otros lenguajes, pero se descartan y no imponen restricciones de préstamo.
Omítelos en código Verum idiomático.

## Formato {#formatting}

`verum fmt` es el árbitro. Reglas principales que impone:

- **Sangría de 4 espacios.** Sin tabuladores.
- **Ancho de línea de 100 caracteres.** Excepciones para URLs y literales
  largos.
- **Comas finales** en listas / tuplas / registros multilínea.
- **Una sentencia por línea.** Excepción: flujo de control en una sola línea
  (`if x { foo() } else { bar() }`) de hasta 80 caracteres.
- **Las adscripciones de tipo acompañan al enlace**: `let x: Int = 42;`, no
  `let x = 42 : Int;`.

### Llaves {#braces}

Llave de apertura en la misma línea que la declaración:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Nunca así:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Inicializadores de campos {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` para actualización de registros va al final, sin coma final:

```verum
let v2 = User { name: "Bob", ..user };
```

## Importaciones {#imports}

### Orden {#ordering}

1. Biblioteca estándar (`mount core.*`).
2. Cogs externos.
3. Cog actual (`mount self.*`, `mount super.*`, `mount cog.*`, o relativo a hijo `mount .submod.*`).

Una línea en blanco entre grupos. Dentro de cada grupo, orden alfabético.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Cogs externos ilustrativos
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Importaciones globales (`*`) {#glob-imports}

Permitidas para módulos de estilo preludio (`mount core.*`). Evítalas en otros sitios;
sé explícito sobre lo que estás trayendo al ámbito.

## Visibilidad {#visibility}

- Privado por defecto. Usa `public` (`pub` es un sinónimo aceptado) para
  la API exportada.
- Usa `public(cog)` (o `pub(cog)`) para expresar acceso con ámbito de cog.
  `internal` es un modificador distinto y permanece limitado al módulo
  definitorio en el comprobador de acceso.
- Revisa las [limitaciones de visibilidad en importaciones](/es/docs/language/modules#visibility)
  antes de confiar en el acceso restringido: las importaciones desde fuente pueden rechazar estos elementos,
  y algunas rutas de carga de proyectos no preservan sus restricciones.
- Los elementos públicos documentados llevan comentarios de documentación `///`.

## Documentación {#documentation}

- Los comentarios de documentación `///` se adjuntan al elemento siguiente.
- Los comentarios de documentación internos `//!` se adjuntan al módulo que los contiene.
- Prefiere comentarios de documentación ricos en ejemplos; la biblioteca estándar hace amplio uso de esto.

```verum
/// Duplica el valor, saturando en `Int.MAX`.
///
/// # Ejemplos
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Errores {#errors}

- Prefiere un tipo suma de error tipado frente a errores de texto para funciones no triviales:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Reserva `core.base.Error` (el comodín basado en texto) para scripts
  rápidos y el envoltorio más interno.
- Implementa `Display` (y `Debug` cuando resulte útil) explícitamente para tus
  tipos de error para que las cadenas de errores se muestren con claridad, y
  usa `@derive(Clone, Eq)` para igualdad estructural y clonación (evita
  `@derive(Debug, Display, Error)` en la ruta fuente ordinaria, ya que emite
  `W0507`).

## Convenciones de refinamiento {#refinement-conventions}

- Mantén los refinamientos cortos y decidibles. Los largos pertenecen a auxiliares
  puros con un predicado con nombre.

  ```verum
  // Bien
  type Positive is Int { self > 0 };

  // Refactorizar
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- No refines por adorno. Si ni el llamador ni la función llamada se benefician, quita
  el refinamiento.

## Referencias {#references}

- Usa `&T` por defecto. Deja que el análisis de escape promueva.
- Usa `&checked T` cuando quieras una garantía en tiempo de compilación de que la
  comprobación se elidió (rutas críticas de rendimiento).
- Usa `&unsafe T` solo con un comentario `// SAFETY: ...` que explique
  la obligación.

## Cláusulas de contexto {#context-clauses}

- Enumera las dependencias inyectadas en orden lógico: primero los recursos
  de datos, segundo los contextos de registro o notificación y tercero la
  instrumentación y métricas. (Los contextos declaran inyección de
  dependencias en tiempo de ejecución mediante `using [...]`; las propiedades
  computacionales inferidas por el compilador como `Pure`, `IO`, `Async` o
  `Mutates` se rastrean por separado y nunca aparecen en `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Declara exactamente lo que usas — no añadas un contexto «por si acaso». El
  analizador estático marcará los que no se utilicen.

## Asíncrono {#async}

- Nombra los futuros asíncronos según la tarea, no según el estado: `fetch_user`, no
  `user_future`.
- Prefiere cadenas cortas de `.await` antes que `match` profundamente anidados sobre `Poll`.
- Prefiere `nursery { }` frente a `spawn` suelto para trabajo concurrente
  que deba completarse antes de que retorne el llamador.

## Pruebas {#tests}

- Mantén las pruebas bajo `tests/`, separadas de `src/` — `verum test`
  descubre archivos `.vr` de forma recursiva bajo `tests/`.
- Usa `@test` para casos unitarios y de integración, `@test_case(...)` para
  casos parametrizados y `@property` para pruebas basadas en propiedades.
- Nombra las pruebas `fn test_<what>_<circumstance>()` o `fn <what>_should_<outcome>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Mensajes de commit (convención del cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - nueva característica
fix(area): ...        - corrección de error
perf(area): ...       - mejora de rendimiento
refactor(area): ...   - sin cambio funcional
docs(area): ...       - solo documentación
test(area): ...       - solo pruebas
build(area): ...      - sistema de compilación
```

## Configuración del formateador {#formatter-configuration}

Configura `verum fmt` en `verum.toml` (o `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Usa `verum fmt --check` en CI y `verum fmt --stdin` para integraciones de
formato al guardar en editores. `verum fmt` no reconoce marcadores en comentarios
en línea como `fmt: off`; anula el manejo de errores de análisis sintáctico por
ejecución con `--on-parse-error fallback|skip|error`.

## Véase también {#see-also}

- **[Mejores prácticas](/es/docs/guides/best-practices)** — patrones de más alto
  nivel.
- **[Preguntas frecuentes](/es/docs/guides/faq)** — respuestas rápidas a dudas habituales.
