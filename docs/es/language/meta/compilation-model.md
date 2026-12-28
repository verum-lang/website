---
sidebar_position: 2
title: Modelo de compilación
description: "Cómo planifica el compilador de Verum la metaprogramación: arquitectura multipasada, entorno aislado meta, garantías de determinismo y límites de recursos."
locale: "es"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/es/docs/language/meta/compilation-model"
---

# El modelo de compilación de la metaprogramación {#the-metaprogramming-compilation-model}

La metaprogramación está integrada en la canalización de compilación de Verum en
lugar de añadirse como un preprocesador de texto. Esta página explica **cuándo**
se ejecuta el código en tiempo de compilación, **qué** permite y prohíbe el
entorno aislado y **qué** límites de recursos resguardan cada evaluación.

## Inicio rápido {#quick-start}

Calcula una constante de disposición alineada durante la evaluación en tiempo
de compilación y reutiliza la misma función `@const` en tiempo de ejecución:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## El problema del huevo y la gallina {#the-chicken-and-egg-problem}

En una canalización ingenua de una sola pasada, la resolución de nombres necesita
que cada elemento generado exista antes de ejecutarse, mientras que la expansión
de macros necesita que los tipos declarados y los elementos entre archivos sean
visibles antes de expandirse.

Verum evita este conflicto con un **modelo de compilación multipasada** que
registra declaraciones en todos los módulos antes de ejecutar la expansión o la
verificación semántica.

### Pasada 1 — Análisis sintáctico + Registro {#pass-1-parse-register}

Los archivos fuente del cog se analizan sintácticamente en AST y la fase de
meta-registro (`crates/verum_compiler/src/phases/meta_registry_phase.rs`)
explora las declaraciones de nivel superior antes de que se ejecute cualquier
expansión de macros:

- Registra declaraciones `meta fn`, manejadores `@derive_macro("Name")`,
  manejadores `@tagged_literal("tag")`, manejadores
  `@interpolation_handler("name")` y declaraciones `@differentiable` en
  `MetaRegistry` y `LiteralRegistry`.
- Registra declaraciones FFI `extern` para que el entorno aislado meta pueda
  bloquear llamadas en tiempo de compilación a funciones externas.
- Comprueba dependencias circulares entre funciones meta (`M005`).

Al finalizar la Pasada 1, el compilador dispone de una vista entre archivos de
todos los manejadores registrados, independientemente del orden de archivos o
declaraciones.

### Pasada 2 — Expansión de macros {#pass-2-expand-macros}

Usando los registros de la Pasada 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, conectada en
`verum_compiler::api::compile_with_config`) expande las construcciones en
tiempo de compilación:

1. Las derivaciones integradas generan bloques `implement` ordinarios
   (`verum_compiler::api::compile_with_config` ejecuta `expand_source_derives`
   para `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` y `MysqlTypedRow` antes
   de la Pasada 1; `MacroExpansionPhase` usa `DeriveRegistry::new()`, que cubre
   `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
   `ShellRender` y `Command` junto con esas seis, mientras que `Ord` se inyecta
   en la ruta de análisis sintáctico del proyecto en `pipeline/derive_inject.rs`).
2. Los literales etiquetados (`LiteralKind::Tagged`) se analizan y validan
   mediante `LiteralRegistry`.
3. `MetaLinter` analiza las funciones meta en busca de patrones inseguros
   (`@safe`/`@unsafe`).
4. Los empalmes de citado se expanden bajo el sistema de higiene, seguidos de
   una comprobación de higiene posterior al empalme para detectar capturas
   accidentales.

:::note{title="Canalización CLI predeterminada frente a MacroExpansionPhase"}

La canalización predeterminada de la CLI `CompilationPipeline` (`verum check`,
`verum run`, `verum build`) no invoca `LiteralRegistry::parse_literal` sobre los
literales etiquetados: `verum_fast_parser` comprueba la estructura básica de
`json#` y `sh#`, `verum_types` asigna tipos nominales de etiqueta y `verum_vbc`
reduce `sh#` directamente a `ShellCommand.new(...)`. Consulta
**[Literales etiquetados](/es/docs/language/tagged-literals)** y
**[Manejadores de literales](./literal-handlers)** para conocer la frontera
exacta de la canalización.

:::

### Pasada 3 — Análisis semántico {#pass-3-semantic-analysis}

Después de la expansión, la inferencia de tipos, la verificación de
refinamientos, el análisis CBGR, la comprobación de contextos y la verificación
se ejecutan sobre el AST expandido. Los mensajes de error y los diagnósticos del
LSP operan sobre el código expandido con tramos de origen que apuntan de vuelta a
las ubicaciones originales.

### Resolución entre archivos en la práctica {#cross-file-resolution-in-practice}

```verum
// archivo: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// archivo: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Dado que la Pasada 1 registra las declaraciones en todos los módulos antes de
que la Pasada 2 expanda los atributos, las derivaciones de `UserRecord` ven a
`User` sin ordenación manual de archivos ni declaraciones adelantadas.

## El entorno aislado meta {#the-meta-sandbox}

Dado que una `meta fn` se ejecuta dentro del compilador, la E/S sin restricciones,
los relojes, la aleatoriedad o los subprocesos romperían las compilaciones
reproducibles y el almacenamiento en caché incremental. Verum impone un
**entorno aislado** sobre la ejecución en tiempo de compilación a lo largo del
análisis sintáctico, el análisis estático de lint y la evaluación.

### Lo que permite el entorno aislado {#what-the-sandbox-allows}

| Categoría | Operaciones permitidas |
|----------|--------------------|
| Cómputo puro | Toda la aritmética, lógica, flujo de control y coincidencia de patrones |
| Colecciones | `List`, `Map`, `Set`, `Text` |
| Citado | `quote { ... }`, `QuoteBuilder`, manipulación de `TokenStream` |
| Reflexión | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnósticos | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Higiene | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Recursos de compilación | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (solo lectura acotada al proyecto) |
| Caché | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Trabajo meta paralelo | `meta async fn` para trabajo en tiempo de compilación limitado por CPU |

### Lo que prohíbe el entorno aislado {#what-the-sandbox-forbids}

| Categoría | Operaciones prohibidas | Código de error |
|----------|----------------------|------------|
| E/S de red | Sockets, clientes HTTP, cualquier llamada de red | `M306` |
| E/S de archivos sin ámbito | Cualquier escritura en el sistema de archivos o cualquier lectura fuera de `BuildAssets` / raíz del proyecto (`..` o rutas absolutas) | `M306`, `M308` |
| Reloj y aleatoriedad | Relojes del sistema, temporizadores monotónicos, generadores RNG | `M301` |
| Lanzamiento de procesos y FFI | Ejecución de subprocesos y llamadas FFI `extern` | `M301` |
| Bloques `unsafe` | Punteros sin procesar / construcciones `unsafe` dentro de código meta | `M307` |
| Globales mutables | Estado global mutable compartido entre invocaciones | `M301` |

Las operaciones prohibidas se rechazan estáticamente o al entrar en la
evaluación con un diagnóstico del entorno aislado (`M301`–`M308`).

### Garantías de determinismo {#determinism-guarantees}

1. **Salida determinada por las entradas.** Dados los mismos tokens de origen y
   las mismas entradas de `BuildAssets`, una función meta produce una salida
   idéntica en cada compilación.
2. **Almacenable en caché.** `MacroState.cache_get` / `cache_set` y la caché
   incremental del compilador indexan los resultados por huellas digitales de
   las entradas.
3. **Compilaciones reproducibles.** Compilar el mismo cog en máquinas distintas
   produce una salida VBC y metadatos de prueba idénticos.
4. **Distribución segura de cogs.** Los consumidores pueden verificar cogs
   portadores de pruebas sin confiar en el host de compilación del autor.

### `BuildAssets` — archivos de solo lectura acotados al proyecto {#buildassets-project-scoped-read-only-files}

La carga de archivos de versión, esquemas o plantillas estáticas utiliza el
contexto `BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Reglas aplicadas por `BuildAssets`:

- Las rutas se resuelven de forma relativa a la raíz del proyecto o a los
  directorios de recursos configurados; las rutas absolutas y el recorrido con
  `..` se bloquean (`M308`).
- Los enlaces simbólicos que resuelven fuera de la raíz del proyecto se rechazan
  antes de leer.
- No existe API de escritura; las funciones meta no pueden mutar el sistema de
  archivos.
- Las lecturas de recursos se integran con el seguimiento de dependencias
  (`MacroState.depend_on_file`).

## Funciones meta asíncronas {#meta-async-functions}

`meta async fn` admite trabajo paralelo en tiempo de compilación limitado por
CPU (por ejemplo, procesar tipos o esquemas independientes de forma concurrente):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Las reglas del entorno aislado siguen aplicándose estrictamente dentro de
`meta async fn`: los contextos de E/S en tiempo de ejecución (`Http`,
`FileSystem`, `Database`) nunca están en ámbito en tiempo de compilación.

## El linter meta {#the-meta-linter}

Más allá de las comprobaciones estrictas del entorno aislado, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) analiza estáticamente los cuerpos de
`meta fn` en busca de riesgos de seguridad y protección:

- **Patrones de seguridad (errores):** inyección SQL, inyección de comandos,
  recorrido de rutas, ejecución dinámica de código, acceso inseguro a memoria,
  E/S oculta, mutación global y exposición de datos sensibles.
- **Advertencias de seguridad y rendimiento:** concatenación o formateo de
  cadenas sin escapar con entradas externas, conversiones sin comprobar,
  posibles pánicos en tiempo de compilación (`panic` / `unwrap`), recursión o
  bucles no acotados, acceso a APIs de tiempo de ejecución, operaciones no
  deterministas y alta complejidad ciclomática.
- **Anotaciones de seguridad:** una `meta fn` anotada con `@safe` falla el lint
  si se detecta cualquier patrón inseguro; una función sin anotar con patrones
  inseguros detectados recibe una advertencia y se marca automáticamente como
  `@unsafe`.

Consulta [Diagnósticos](./error-codes) para el catálogo completo de
diagnósticos.

## Límites de recursos en tiempo de compilación {#compilation-time-resource-limits}

Cada invocación meta se ejecuta bajo límites de recursos explícitos aplicados
por `ResourceLimiter`
(`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Recurso | Predeterminado del entorno aislado | Perfil restrictivo | Perfil permisivo | Código de error |
|----------|-----------------|---------------------|--------------------|------------|
| Iteraciones de bucle | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Profundidad de recursión | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` en `core.meta`) | `100` | `10_000` | `M303` |
| Asignación de memoria | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` en `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Tiempo límite de ejecución | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Una `meta fn` puede inspeccionar sus límites activos en tiempo de compilación
mediante `MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`,
`memory_limit()`, `timeout_ms()`) o por etapa mediante `StageInfo`
(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`,
`stage_timeout_ms()`).

Cuando una macro se acerca a un presupuesto de recursos, almacena en caché los
subcómputos repetidos con `MacroState.memo` / `MacroState.cache_set` en lugar
de depender de límites más altos.

## Observabilidad {#observability}

Los diagnósticos en tiempo de compilación emitidos a través de `CompileDiag`
aparecen directamente en `verum build`, `verum check` y el LSP, y `MetaBench`
expone temporizadores en tiempo de compilación y contadores de memoria dentro
del código meta. Actualmente no está implementado un indicador de CLI dedicado
para volcar el código fuente expandido (como `--show-expansions`) en
`verum build` o `verum check`.

## Véase también {#see-also}

- **[Tipos de macros](./macro-kinds)** — formas de derivación, atributo, tipo
  función y declarativas.
- **[Citado e higiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  e higiene basada en conjuntos de ámbitos.
- **[Etapas](./staging)** — citado en N etapas, `lift` y referencias entre
  etapas.
- **[API de flujo de tokens](./token-api)** — `TokenStream`, `Token`,
  `Literal` y `MetaSpan`.
- **[Diagnósticos](./error-codes)** — todos los códigos `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446` y `W04xx` emitidos por el subsistema meta.
