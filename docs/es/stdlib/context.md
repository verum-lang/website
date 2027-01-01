---
sidebar_position: 1
title: context
description: "Ámbitos, proveedores, capas, 10 contextos estándar y propagación asíncrona — el lado en tiempo de ejecución de using / provide."
status: partial
status_detail: "La conformidad del intérprete cubre core.context.{scope,error,provider,random,standard,mod} (con casos seleccionados de provider y mod verificados en ambos niveles); la composición de capas es reducida por el compilador y probada en la suite de conformidad del lenguaje."
locale: "es"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/es/docs/stdlib/context"
---

# `core.context` — Primitivas de inyección de dependencias {#core-context-dependency-injection-primitives}

El lado en tiempo de ejecución del sistema de contextos a nivel de lenguaje. Los usuarios
interactúan mediante `using [...]` y `provide ... = ... in { ... }`; los tipos aquí presentes
son aquellos a los que el compilador reduce dichas construcciones, además de una API tipada
para construir proveedores, capas y ámbitos.

El módulo paraguas (`core.context`, Ring 3) reexporta ámbitos, proveedores, errores de contexto y los tipos de
contexto estándar. La composición de capas la gestiona el compilador.

### Capas de anillos: Ring 0.5 frente a Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

La biblioteca estándar separa el contrato `Random` sin dependencias de los restantes contextos estándar para que los módulos de anillos inferiores puedan requerir aleatoriedad sin crear una dependencia ascendente:

| Módulo | Anillo | Dependencias | Contenido |
|---|---|---|---|
| `core.context.random` | **Ring 0.5 (`contract`)** | Solo tipos fundamentales (`Int`, `Float`, `Bool`, `List<Byte>`) | Contrato de contexto `Random`. Permite que módulos de Ring 2 (como `core.math`) declaren `using [Random]`. |
| `core.context` / `core.context.standard` | **Ring 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, los 9 contextos estándar conscientes de la plataforma y una reexportación de `Random` desde `core.context.random`. |

Véase **[Lenguaje → sistema de contextos](/es/docs/language/context-system)** para
la guía orientada al usuario. Para contextos meta en tiempo de compilación, véase
**[stdlib → meta](/es/docs/stdlib/meta)**.

## Estado del módulo {#module-status}

La compatibilidad con contextos es parcial. Una retrollamada con ámbito se ejecuta de forma
síncrona. El compilador puede rechazar una retrollamada si no puede demostrar que cada
llamada y limpieza en su cuerpo finaliza sin suspenderse. Esto incluye algunas rutas de
notificación de errores.

También se puede rechazar un proveedor si el compilador no puede establecer el tiempo de
vida de las referencias almacenadas después de una escritura. Mantenga las lecturas mediante
`get_ref()` dentro del tiempo de vida del valor actual en caché.

## Inicio rápido {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Dos niveles de ID {#two-levels-of-di}

| Nivel | Resolución | Sobrecarga | Caso de uso |
|---|---|---|---|
| **Estático** (`@injectable` / `inject`) | tiempo de compilación | 0 ns | singletons, backends bien conocidos |
| **Dinámico** (`context Name` / `provide` / `using`) | ranuras locales de tarea | ~2–30 ns | ámbito por solicitud, enlace tardío, simulable en pruebas |

### Cómo elegir entre DI estática y dinámica {#choosing-di-mode}

- Elija **`context` dinámico + `using [...]` + `provide`** siempre que las pruebas sustituyan implementaciones reales por simulaciones o *mocks*, cuando el estado tenga ámbito por solicitud o tarea, o cuando el código de biblioteca deba permanecer desacoplado de implementaciones concretas.
- Elija **`@injectable` estático + `inject`** para *singletons* de alcance de proceso (grupos de conexiones, instantáneas de configuración, registros de métricas) donde la resolución en tiempo de compilación y la sobrecarga de 0 ns importan más que la sustitución por solicitud.
- Para conocer la mecánica de ranuras locales de hilo y tarea debajo de `using [...]`, véase [`core.runtime.ctx_bridge`](./runtime.md).

### Estático — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — resuelto en tiempo de compilación
}
```

### Dinámico — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Ámbitos (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // una instancia por programa
    | Request       // una instancia por árbol de tareas
    | Transient;    // nueva instancia por sitio de inyección
```

### Reglas de jerarquía de ámbitos {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>mayor duración · uno por programa</i>"]
    R["<b>Request</b><br/><i>uno por árbol de tareas</i>"]
    T["<b>Transient</b><br/><i>nuevo por sitio de inyección</i>"]
    S --> R --> T
```

Un ámbito solo puede depender de ámbitos de tiempo de vida igual o mayor:

| Ámbito dependiente | Puede depender de |
|-----------------|---------------|
| `Singleton` | solo `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | cualquiera |

Violar esto es un error en tiempo de compilación. `ScopeViolation` arriba es una
variante de `ContextError` en tiempo de ejecución, separada de los códigos de diagnóstico
del compilador.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Registro de seguimiento de profundidad en tiempo de ejecución para el anidamiento
// léxico de `provide ... in { ... }`. `root()` es profundidad 0; `enter()` devuelve
// un NUEVO ámbito en profundidad+1 (no muta el receptor).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // profundidad 0, padre 0
    fn enter(&self) -> Self;      // profundidad+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // profundidad del padre (para limpieza LIFO)
}
```

---

## Tipo de error (`error.vr`) {#error-type-error-vr}

Las cinco variantes tienen campos públicos. Llame a `message()` para obtener una descripción del error. `ContextError` implementa `Display`, `Debug`, `PartialEq` y `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` es el tipo de error **en tiempo de ejecución** (devuelto/propagado cuando un
contexto no puede resolverse ni proporcionarse):

| Variante | Cuándo ocurre |
|---|---|
| `NotFound` | el contexto no está presente en el entorno actual |
| `NotProvided` | se declaró `using [X]` pero ningún `provide X` alcanzó esta llamada |
| `TypeMismatch` | el tipo del valor proporcionado no coincide con el tipo de contexto declarado |
| `CircularDependency` | el grafo de dependencias entre proveedores tiene un ciclo |
| `ScopeViolation` | un ámbito de mayor duración depende de uno de menor duración |

Estos son distintos de los códigos de diagnóstico **en tiempo de compilación** que el
verificador de tipos emite para el análisis estático de `@injectable` / `using` (en
`crates/verum_types`): **E611** (directo) y **E609** (transitivo) para violaciones de
*contextos negativos* `!Ctx`, **E608** (se usa un contexto excluido) y **E808** (`provide`
duplicado para el mismo contexto en un ámbito). Los códigos son los definidos en
`crates/verum_error/src/registry.rs`, que es la fuente autoritativa. No existe una
correspondencia 1:1 entre las variantes de `ContextError` en tiempo de ejecución y estos
códigos de tiempo de compilación: viven en capas distintas.

---

## Proveedores (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — fábrica perezosa con almacenamiento en caché {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // crear a partir de una fábrica
    fn of(value: T) -> Self;              // crear a partir de un valor precalculado
    fn get(@noescape &mut self) -> T;     // resolver (perezoso; almacena resultado en caché)
    fn get_ref(&mut self) -> &T;          // resolver + tomar prestado sin clonar
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Composición functor / mónada (ansiosa: resuelve self, luego aplica f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — alias de compatibilidad {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` es un alias de tipo público para `Provider<T>` reexportado tanto desde `core.context.provider` como desde el paraguas `core.context`. Expone exactamente la misma API de fábrica, almacenamiento en caché y reinicio que `Provider<T>`.

`reset()` marca el proveedor como no resuelto. Para `Provider.new(factory)`, libera el
valor en caché y la siguiente lectura vuelve a llamar a la fábrica. Para `Provider.of(value)`,
conserva el valor suministrado y la siguiente lectura lo vuelve a marcar como resuelto.
`get()` devuelve un clon en propiedad. Un valor tomado en préstamo mediante `get_ref()`
debe terminar de usarse antes de poder restablecer el proveedor.

`map` / `flat_map` son **ansiosos**: resuelven `self` (ejecutando su fábrica) y aplican
`f` de inmediato, devolviendo un `Provider<U>` ya resuelto. Una variante perezosa que
difiera `f` hasta que se acceda por primera vez al proveedor derivado requiere clausuras que
capturen el entorno y no está disponible.

### `ScopedProvider<T>` — proporciona y limpia en un ámbito {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // instala el valor mientras dura body
    // Cuerpo falible: la ranura se desapila ANTES de devolver el Result,
    // de modo que la limpieza ocurre tanto en Ok como en Err (seguro para propagar con `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Use `ScopedProvider.new` para construir un enlace. Las ejecuciones anidadas ocultan
temporalmente el valor externo en la misma ranura. El padre vuelve a ser visible cuando
la retrollamada retorna, produce un error o se desenrolla. El puente de ranuras transporta
una palabra de máquina. Use cargas útiles enteras y recupere cada valor con el tipo
utilizado para proporcionarlo. La transferencia general de propiedad de objetos a través
de esta interfaz no está soportada.

### Descriptores de acceso en tiempo de ejecución {#runtime-accessors}

Esto es lo que el compilador emite para llamadas como `Logger.info(...)`
dentro de `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // lectura de ranura O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

El puente de contextos del lenguaje utiliza ranuras en tiempo de ejecución. Las
aplicaciones que construyen explícitamente un `core.runtime.env.CapabilityContext`
tienen su propia tabla de enlaces.

---

## `Layer` — cableado declarativo (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Las capas agrupan múltiples enlaces `provide` para el ensamblaje modular de aplicaciones.
El compilador resuelve las dependencias entre capas y genera un orden óptimo de
inicialización.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Los nombres de las capas pertenecen a la aplicación, los contextos a la biblioteca"}
`core/context/standard.vr` declara nueve contextos — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — y
`layer` es sintaxis real (`grammar/verum.ebnf`, `layer_def`). Lo que el ejemplo
enlaza DENTRO de ellos es suyo: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` y `ConsoleLogger` no están en `core/`, y una capa es
exactamente el lugar para nombrar los suyos propios.

```verum
// Declarados por la aplicación, no por core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Componga con `+` (de izquierda a derecha; el compilador resuelve el orden de
dependencias y detecta ciclos en tiempo de compilación):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // expande cada `provide` en orden de dependencia
    run_server();
}
```

:::note{title="Módulo solo de documentación"}
`core/context/layer.vr` no incluye **ningún tipo Verum**: `layer { … }` y
`layer A = B + C;` son construcciones del *compilador* (gramática `layer_def` /
`layer_expr`), reducidas en `crates/verum_compiler`. No existe ningún tipo constructor
en tiempo de ejecución `Layer.new().with_singleton(...).run(...)` en la biblioteca estándar;
actualmente no se proporciona un constructor `Layer` a nivel de valores (véase
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## Los 10 contextos estándar {#the-10-standard-contexts}

Los diez están declarados como contextos inyectables puros (`public context Name { ... }`, sin parámetro `self` — distintos de las declaraciones de tipo dual `context protocol`). Cada uno sigue el mismo patrón: declare con `using [Name]`, proporcione con `provide Name = impl`.

Nueve están declarados en `core/context/standard.vr`; `Random` reside en
`core/context/random.vr`.

### `Logger` — registro estructurado (9 métodos) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` es la gravedad de registro del sistema de contextos (`Trace | Debug |
Info | Warn | Error | Fatal`, implementando `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` y `Display`) — distinta de `core.base.log.LogLevel`
(que no tiene `Fatal`). La duplicación es intencional: distintas
audiencias, distintos conjuntos de variantes.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // inversa de severity()
}
```

`from_severity` realiza un viaje de ida y vuelta con `severity()` en `0..=5`
(`from_severity(l.severity()) == Some(l)`), y devuelve `Maybe.None` para
cualquier ordinal fuera de rango — útil para serializar un nivel como su ordinal
(por ejemplo, una etiqueta de Prometheus).

`ContextLogRecord` transporta metadatos estructurados para `Logger.log_record` e implementa `Debug` y `Display`:

| Campo | Tipo | Descripción |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Nivel de gravedad (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Mensaje de registro legible por humanos. |
| `target` | `public target: Text` | Etiqueta de subsistema o módulo de destino. |
| `timestamp` | `public timestamp: SystemTime` | Marca de tiempo de reloj de pared del registro. |
| `fields` | `public fields: List<(Text, Text)>` | Pares clave-valor ordenados adjuntos a la entrada de registro. |

### `Database` — acceso relacional (6 métodos) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` y `QueryResult` transportan resultados tabulares de consulta (ambos implementan `Debug` y `Display`):

| Tipo | Miembro | Signatura / Tipo | Descripción |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Nombres de columna en el orden del resultado. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Valores de celda (`Maybe.None` representa `NULL` de SQL). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Toma prestado el valor de la primera columna que coincide con `column`, o `Maybe.None` si falta o es `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Toma prestado el valor en `index`, o `Maybe.None` si está fuera de límites o es `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Filas materializadas devueltas por `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Número de filas modificadas por la sentencia. |

### `Auth` — autenticación y autorización (4 métodos) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` describe al principal autenticado (implementa `Debug` y `Display`):

| Miembro | Signatura / Tipo | Descripción |
|---|---|---|
| `id` | `public id: Text` | Identificador estable del principal. |
| `name` | `public name: Text` | Nombre para mostrar del usuario autenticado. |
| `roles` | `public roles: List<Text>` | Roles de autorización asignados. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Devuelve `true` si `roles` contiene `role`. |

### `Config` — configuración de la aplicación (5 métodos) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — caché clave-valor (5 métodos) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — contadores, medidores e histogramas (5 métodos) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — trazado distribuido (5 métodos) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — tiempo comprobable (3 métodos) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Simulable: en pruebas, `provide Clock = FakeClock.at(epoch())`.

### `Random` — aleatoriedad comprobable (5 métodos, Ring 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Definido en `core.context.random` (Ring 0.5) para que las bibliotecas numéricas de anillos inferiores puedan depender de `Random` sin arrastrar `core.time` ni `core.io`; reexportado por `core.context.standard` y `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — operaciones de archivo comprobables (8 métodos) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Reglas de propagación asíncrona {#async-propagation-rules}

Cuando una tarea se lanza o se suspende, ¿qué ocurre con su pila de contextos?

| Evento | Comportamiento |
|---|---|
| `spawn task` | el hijo clona la pila de contextos del padre |
| `.await` | la pila de contextos se preserva durante la suspensión |
| `yield` / reanudación de generador | la pila se captura en `yield` y se restaura al reanudar |
| `send` / `recv` de canal | **sin** propagación — los canales son tuberías de datos |
| `nursery { spawn ... }` | cada hijo hereda la pila del `nursery` |
| `provide X = v in { ... }` | `v` instalado durante el bloque, desvinculado al salir |

Implementado en `runtime.ctx_bridge` mediante `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Contextos negativos y transformados {#negative-and-transformed-contexts}

Formas avanzadas de `using [...]`:

```verum
// Negativo — prohíbe explícitamente IO en este ámbito
fn pure_compute() using [!IO] { ... }

// Transformado — atenúa capacidades
fn audit() using [Database.readonly()] { ... }

// Condicional — solo se solicita si una bandera cfg está activa
fn optionally_log() using [Logger if cfg.debug] { ... }

// Con alias — múltiples contextos del mismo tipo
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Los contextos negativos se aplican en tiempo de compilación: una función que
declara `using [!IO]` no puede llamar transitivamente a ninguna función cuya
cláusula `using` incluya `IO`. Las violaciones producen **E611** (directa) o
**E609** (transitiva).

---

## Aspectos internos de `CapabilityContext` {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` posee una tabla para ranuras numeradas y una
segunda tabla indexada por `TypeId`. Cada entrada toma en préstamo un `CapabilityLoan`
tipado. El titular y su valor original deben permanecer vivos durante todas las lecturas.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Semántica de bifurcación (`fork`) {#fork-semantics}

`parent.fork()` copia ambas tablas. Llamar a `provide(&loan)` sobre el hijo
devuelve un hijo con el nuevo enlace. `get<T>()` lee una entrada dinámica tipada,
y `get_slot<T>(slot)` lee una entrada instalada con `set_slot`.
Un tipo solicitado incompatible produce `Maybe.None`. El padre conserva sus propios
enlaces. Un [ejemplo práctico](/es/docs/stdlib/runtime#execution-environment-runtime-env)
lee dos cuotas diferentes a través del padre y del hijo.

---

## Referencias cruzadas {#cross-references}

- **[Lenguaje → sistema de contextos](/es/docs/language/context-system)** — superficie a nivel de usuario.
- **[Lenguaje → sistema de contextos → contextos meta](/es/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — reflejo en tiempo de compilación.
- **[Stdlib → meta](/es/docs/stdlib/meta)** — los 14 contextos meta de capacidad.
- **[Stdlib → runtime](/es/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Arquitectura → entorno de ejecución](/es/docs/architecture/execution-environment)** — cómo se componen los cuatro pilares.
