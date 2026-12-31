---
sidebar_position: 3
title: runtime
description: core.runtime — el tiempo de ejecución de Verum (ExecutionEnv, ejecutor, supervisión, grupo de hilos, recuperación, temporizadores, TLS) documentado frente a la implementación en core/runtime.
status: partial
status_detail: "El acceso al supervisor en el intérprete funciona; el uso nativo de resultados prestados a través de accesores de inicialización diferida puede fallar. El tiempo de vida de los guardas de mutex y la limpieza general de recursos nativos siguen incompletos. Consulte las limitaciones de la API y los submódulos a continuación."
status_defects:
  - area: "hilos nativos en el intérprete"
    summary: "La creación, unión (join) y desvinculación (detach) con pthread se rechazan explícitamente. El intérprete no proporciona ejecución concurrente aislada de callbacks de hilos nativos."
  - area: "grupo de hilos"
    summary: "El envío de trabajo y la unión de resultados enteros mediante PoolTaskHandle.join se ejecutan bajo el intérprete; los valores de retorno con tipos genéricos siguen pasando sus resultados a través de un canal."
  - area: "puente de contextos"
    summary: "Las ranuras de contexto leen y escriben correctamente desde una sola tarea. Dos tareas escribiendo en la misma ranura en paralelo no es coherente; confine un contexto a la tarea que lo proporcionó."
  - area: "asignación en pila"
    summary: "Los asignadores son autocontenidos y están disponibles, pero un método en un bloque implement parametrizado por un genérico constante no se resuelve, lo cual abarca la mayor parte de la interfaz ergonómica. Llame directamente a las funciones libres."
  - area: "texto"
    summary: "Un par de categoría de mayúsculas/minúsculas Unicode se clasifica incorrectamente. Todo lo demás en la superficie de texto del tiempo de ejecución es correcto."
  - area: "operaciones asíncronas"
    summary: "Medir el tiempo transcurrido durante una suspensión (sleep) no es fiable bajo el intérprete. Lea el reloj directamente en ambos extremos en su lugar."
locale: "es"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/es/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Leyenda de estado.** Consulte [sistema de insignias de estado de stdlib](/es/docs/stdlib/overview#stdlib-status-badge-system).

El módulo `runtime` es el único punto donde el lenguaje se encuentra con el
sistema operativo. Todo lo que tiene debajo una llamada a `sys.*` —
planificación, futuros, hilos, temporizadores, arenas de memoria, TLS, bucles de
reintento — reside aquí. `core/runtime/` define cinco perfiles de tiempo de
ejecución (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), junto
con el perfil mínimo `none` (`core/sys/no_runtime.vr`) en la taxonomía de seis
perfiles; cada perfil intercambia una implementación compatible de las interfaces
siguientes. Consulte [niveles del tiempo de ejecución → perfiles](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
para saber cuándo elegir cada perfil.

Todo lo documentado aquí coincide con los fuentes `.vr` en
`core/runtime/`. Los elementos marcados como *(protocolo)* son interfaces tipadas que
múltiples perfiles implementan; los elementos marcados como *(registro)* son tipos
concretos.

## Elegir una superficie del tiempo de ejecución {#choosing-a-runtime-surface}

| Objetivo | Submódulo | Tipos clave y puntos de entrada |
|---|---|---|
| Transportar los pilares de memoria, capacidad, recuperación y concurrencia por tarea | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Elegir un perfil de tiempo de ejecución de destino (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Supervisar tareas hijas y árboles reiniciables | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Reintentar fallos transitorios o cortar errores en cascada | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Descargar trabajo bloqueante a hilos trabajadores acotados | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Crear o inspeccionar hilos del SO directamente | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Arenas de asignación de búfer fijo / sin montículo | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Inicio rápido {#quick-start}

Inspeccione los contratos de nivel de ejecución de CBGR y la identidad de la tarea raíz a través de `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Resumen del estado de los submódulos {#submodule-status-overview}

La tabla siguiente resume el estado de conformidad por submódulo en
`core-tests/runtime/` (Ring 3, con `runtime.thread` y `runtime.pool`
proporcionando las primitivas subyacentes de hilos del SO y grupos de trabajadores para `core.async`):

| Módulo | Estado | Suite de conformidad y notas |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — reexportación canónica de la superficie de tiempo de ejecución de CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — reexportación ligera de `spin_loop_hint` (desde `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — reexportación canónica ligera de intrínsecos de llamadas al sistema sin procesar |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — reexportación ligera de `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — reexportaciones de ranuras locales por hilo |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrínsecos de análisis y formateo de texto, codificación UTF-8 y clasificación de caracteres |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — el tiempo transcurrido medido durante una suspensión no es fiable bajo el intérprete |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — las pruebas activas en intérprete y nativo pasan; las escrituras paralelas en una misma ranura de contexto siguen bajo seguimiento |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — envío y unión funcionan; `ThreadPool` acepta retrollamadas `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — acotado a `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; los hilos nativos en macOS admiten creación/unión/desvinculación mientras que el intérprete rechaza la creación de hilos nativos |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — configuración de perfil (`RuntimeConfig`, `IoOp`); dos rutas de visualización incompletas |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — los asignadores de pila, arena y pool se ejecutan en VBC compilado desde fuente y guardado; la búsqueda en archivo para métodos con genéricos constantes tiene una limitación aparte |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — políticas de reintento y disyuntores; no se ejecuta una implementación externa de `Drop` sobre un guarda de ámbito |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — las tareas desvinculadas configuradas requieren soporte del planificador para sus opciones |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — las colas genéricas usan un mutex por anillo; la concurrencia nativa requiere validación aparte |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — el acceso al supervisor raíz en el intérprete pasa; el acceso nativo prestado al supervisor raíz puede fallar |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — los ámbitos síncronos restauran el estado local por hilo en el intérprete; la entrada de callbacks nativos tiene una limitación de propiedad |

La cobertura de backends debe validarse por separado. Las comprobaciones exitosas en el intérprete
no demuestran la corrección nativa de referencias devueltas ni del tiempo de vida de los recursos.

**Limitaciones conocidas:** el acceso repetido al supervisor raíz
funciona bajo el intérprete. En ejecución nativa, la inicialización
diferida produce el valor esperado una vez, pero usar el resultado
prestado a través de la cadena de acceso empleada por `root_supervisor()` puede fallar. Una inicialización exitosa por sí sola no garantiza
un acceso seguro a la referencia devuelta.

El tiempo de vida del guarda de mutex también sigue incompleto: una comprobación del intérprete puede
informar que el mutex está desbloqueado mientras el guarda sigue en ámbito. La destrucción general
nativa de recursos propios y la limpieza de guardas de bloqueo siguen
incompletas. Consulte [limitaciones de mutex](./sync.md#mutex) y
[tiempo de vida de recursos](/es/docs/language/references#resource-lifetime).

## Mapa de módulos {#module-map}

| Submódulo         | Contenido                                                          |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — memoria / capacidades / recuperación / concurrencia. |
| `runtime.config`  | Protocolo `RuntimeConfig` e implementaciones específicas de cada perfil. |
| `runtime.executor` | Protocolo `RuntimeExecutor` y `NoopExecutor`. |
| `runtime.supervisor` | Árbol de supervisión — `Supervisor`, `SupervisorHandle`, `ChildSpec`, estrategias de reinicio. |
| `runtime.recovery` | Políticas de reintento, disyuntores (circuit breakers), retroceso (backoff) y fluctuación (jitter). |
| `runtime.pool`    | Trabajos bloqueantes, colas de trabajadores acotadas e identificadores de resultado (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Hilos del SO (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Reexporta `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Primitiva de almacenamiento local por hilo (TLS). |
| `runtime.stack_alloc` | Asignadores sobre búfer fijo `StackAllocator`, `ArenaAllocator` y `PoolAllocator`. |
| `runtime.task_queue` | Colas de robo de trabajo y acotadas (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Importaciones intrínsecas `sys.*` de la plataforma. |
| `runtime.sync`    | Reexportación ligera únicamente de `spin_loop_hint` (desde `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Enlace entre CBGR y tiempo de ejecución: rastreadores de generación / época. |
| `runtime.ctx_bridge` | Puente entre el acceso al contexto basado en ranuras y la cláusula `using [...]` del lenguaje. |
| `runtime.text`    | Reexporta los intrínsecos de texto del tiempo de ejecución. |
| `runtime.async_ops` | Implementación de `await` / `select` a nivel de código de operación. |
| `runtime.spawn`   | Opciones de entorno con ámbito y envío tipado al ejecutor asíncrono activo. |

## Entorno de ejecución — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` crea una raíz independiente sin asignador, ejecutor ni
controlador de E/S adjuntos; `root.fork()` crea un hijo con un nuevo ID,
rastreador de generaciones, tabla de disyuntores y pila de diferidos, heredando
las tablas de vinculaciones de capacidades, políticas de reintento y servicios
configurados del tiempo de ejecución. Sus cuatro pilares son `MemoryContext`
(que porta `ExecutionTier`), `CapabilityContext`, `RecoveryContext` y
`ConcurrencyContext` (que porta `EnvIsolationLevel` y `RuntimeRestartPolicy`).
`ExecutionEnv` expone `id()`,
`parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` y `cleanup()` (invocado automáticamente
por `Drop`).

Para acotar un entorno a una operación síncrona, llame a
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
o implemente el protocolo `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
y pase el valor a `run_operation`. La entrada con ámbito apila un marco de
contexto local al hilo y registra su token en `RUNTIME_SCOPE_SLOT` (ranura
`12_u8`), por lo que `core.runtime.is_initialized()` informa si el hilo llamante
se encuentra dentro de un ámbito activo; el propio entorno se pasa de forma
explícita como `&mut ExecutionEnv` a la retrollamada en lugar de obtenerse
mediante un accesor global ambiental. Las llamadas anidadas apilan marcos
independientes y reciben entornos distintos; al descartarse el guarda afín
interno `RuntimeFrame`, el marco se desapila tanto en retorno normal como en
desenrollado en el intérprete. Los errores de inicialización y de marco de
contexto devuelven `RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
La entrada de callbacks nativos puede fallar durante una copia de valor propio.

Un `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) contiene un préstamo
tipado que `CapabilityBinding.from(&loan)` almacena en las tablas `slots`
numeradas o `dynamic_ctx` dinámicas de `CapabilityContext`. Mantenga vivos tanto
el valor como el titular del préstamo para cada entorno que los tome prestados.
Este ejemplo sobrescribe una cuota en un hijo y lee ambas cuotas de vuelta. La
búsqueda comprobada se ejecuta en el intérprete; la compilación nativa se
detiene en la prueba dinámica de tipos.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` integra en línea el estado local de tolerancia a fallos de la
tarea para evitar asignaciones en el montículo en la ruta crítica:

- **Disyuntores (`EnvCircuitBreakers`):** ocho ranuras en línea de 64 bytes
  `EnvInlineCircuitBreaker` almacenan servicios con nombres de hasta 24 bytes
  UTF-8 y límites de política `failures_to_open <= 65535`,
  `trial_limit <= 65535` y `cooldown_ms <= 4294967295`. Las políticas más
  amplias, los nombres más largos y las entradas adicionales pasan a un mapa
  en el montículo (`overflow: Maybe<Map<Text, CircuitBreaker>>`); volver a
  registrar un servicio en línea con parámetros fuera de los límites compactos
  elimina su ranura en línea y lo migra a `overflow`. Registre y consulte
  servicios con `register_circuit_breaker(name, config)` y
  `get_circuit_breaker(&name)`.
- **Políticas de reintento y diferidos:** cuatro ranuras en línea de 32 bytes
  `EnvInlineRetryPolicy` con `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`
  opcional, más una pila LIFO `defer_stack` gestionada por `push_defer` /
  `run_defers` (ejecutada automáticamente por `ExecutionEnv.cleanup` en `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (también construible mediante
`SpawnConfigBuilder` con un `PriorityLevel` de tarea) suministra el mismo tipo de
vinculación a `apply_to_env(parent.fork())`. `spawn_with` desvinculado acepta un
futuro `Send` con una salida `Send` y devuelve un `Result`. Su valor de éxito
es el identificador de unión tipado del ejecutor activo. Cada error posee el futuro de entrada.
`NoActiveExecutor` informa un ejecutor ausente, `ScopedEnvironment` un entorno prestado
explícitamente activo y `UnsupportedConfiguration` una anulación que el
ejecutor no puede conservar entre sondeos (`poll`). Consulte [campos del entorno y semántica de bifurcación](/es/docs/architecture/execution-environment).

## Configuración del tiempo de ejecución {#runtime-configuration}

`with_runtime<R, F>(operation)` inicializa el perfil `R: RuntimeConfig`, entra en
un marco de `RUNTIME_SCOPE_SLOT`, construye un `ExecutionEnv` configurado con
referencias prestadas al asignador del perfil (más el ejecutor y el controlador
de E/S cuando las características `async` / `io` están activas) y presta
`(&R, &mut ExecutionEnv)` al callback síncrono. Un guarda afín interno
`RuntimeOwner<R>` garantiza que `profile.shutdown()` se ejecute una sola vez tras
finalizar el callback y su entorno, tanto en retorno normal como en desenrollado
en el intérprete. `run` y `run_operation` crean un ámbito sin inicializar un
perfil personalizado.

Los perfiles de anfitrión (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`)
respaldan su `RuntimeAllocator` con `TieredAllocator` o `SimpleAllocator` (junto
con el seguimiento de préstamos `ProfileTls` por hilo en macOS); `EmbeddedRuntime`
utiliza un `StackAllocator<4096>` en línea con `NoopExecutor` y `NoopDriver`.

`core.runtime.config.RuntimeConfig` asocia cada perfil a un asignador,
un ejecutor y un controlador de E/S. Todo ejecutor tiene un ciclo de vida. El código genérico sobre
`RuntimeExecutor` puede inspeccionar su recuento de tareas y apagarlo. Por ejemplo, el
perfil síncrono no tiene trabajo asíncrono planificado.

Un perfil presta sus propios servicios mediante `allocator_ref()`, `executor_handle()`
e `io_driver_ref()`. Monte `RuntimeConfig` para llamarlos. Estos métodos forman
parte del protocolo en todos los perfiles, incluso cuando la aplicación no habilita
ninguna característica del paquete. Los perfiles personalizados implementan los tres accesores.
Los perfiles síncronos pueden devolver `NoopExecutor` y los perfiles embebidos pueden
devolver `NoopDriver`. El servicio concreto determina qué operaciones funcionan.

Para preparar una solicitud, monte `IoOp` desde `core.runtime.config` (los
controladores implementan `RuntimeIoDriver`, producen `IoCompletion` e informan
los fallos mediante `RuntimeIoError`).
Cada variante expone los campos necesarios para construirla. `Read` y `Write`
toman un descriptor, un búfer prestado y un desplazamiento. `Connect` toma un
descriptor y una dirección de socket prestada. `Accept` y `Close` toman un
descriptor. Construir una solicitud no realiza E/S.

El controlador del perfil completo realiza la operación durante `submit` y puede
bloquear al llamador. Un envío exitoso devuelve un `IoHandle` opaco.
Páselo a `wait` en el mismo controlador para consumir el resultado una vez. Una
operación puede fallar incluso cuando el envío tuvo éxito.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Cómo elegir un perfil de tiempo de ejecución {#choosing-a-runtime-profile}

La configuración predeterminada para macOS y Linux en x86-64 o ARM64, y
Windows en x86-64, habilita `runtime = "full"`. Un ajuste explícito de tiempo de ejecución
reemplaza ese valor predeterminado. El perfil utilizado para preparar una biblioteca determina
qué declaraciones contiene su archivo. Un archivo reducido no puede suministrar
`FullRuntime` a una aplicación que lo solicite.

Los perfiles `full` y `single_thread` exponen `core.runtime.task_queue`.
El propietario de una `WorkDeque` extrae la tarea más reciente. Un ladrón de trabajo toma la más antigua.
Un anillo ocupado devuelve `StealResult.Retry` a `steal()`. Las operaciones que esperan
el mutex del anillo incluyen `push`, `pop`, `try_pop` y `steal_retry`.
El ejecutor utiliza una cola aparte para las tareas planificadas.

El controlador de E/S de plataforma en `full`, `single_thread` y `no_async` realiza
la operación durante `submit`. El envío puede bloquearse. El controlador encola
el resultado y libera el búfer prestado del llamador antes de retornar.
Las lecturas y escrituras pueden completarse parcialmente, con un máximo de 4096 bytes por
envío. Consuma cada resultado una vez con `wait(handle)` o `poll`.
Un identificador ausente devuelve `WouldBlock` mientras el controlador esté abierto.

`FullRuntime` y `SingleThreadRuntime` utilizan `ProfileExecutor`. Su
contrato `AsyncExecutor` añade dos operaciones. `block_on(future)` devuelve el
`Output` asociado del futuro concreto. `spawn(future)` devuelve un
`JoinHandle<F.Output>` y requiere que tanto el futuro como su salida satisfagan
`Send`. El código que necesite cualquiera de las dos operaciones puede declarar una restricción `AsyncExecutor`.

## Configuración de trabajadores asíncronos {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` sobrescribe el recuento de trabajadores
del perfil. Cero mantiene el sondeo en el hilo llamador. Un valor positivo solicita
esa cantidad de trabajadores. Un valor negativo devuelve un error.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Pase la configuración validada a `AsyncRuntime.with_config`. El perfil
`full` solicita el recuento de CPU lógicas del anfitrión. El perfil de un solo hilo
establece el recuento en cero y desactiva el robo de trabajo.

## Métricas del tiempo de ejecución y benchmarking — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` también define la fachada ligera de métricas `Runtime` y el
banco de pruebas de rendimiento integrado usado por funciones `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Los métodos de la fachada `Runtime` son accesores provisionales que informan
`0` (`current_epoch`, `memory_usage`, `allocation_count`) o ejecutan llamadas
sin efecto (`advance_epoch`, `validate_all`).

Para mediciones basadas en iteraciones, `core.runtime` proporciona `Bencher`
(`new`, `iter`, `ns_per_iter`, `elapsed`, `with_iterations`), el auxiliar
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) y el contexto `Benchmark` (`new`,
`run`, `report`).

`core.runtime` también reexporta intrínsecos de bajo nivel del tiempo de ejecución
desde `core.intrinsics` para el cableado de ejecutores y supervisores:
`global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` y `supervisor_set_parent`.

## Supervisión — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervisión al estilo Erlang/OTP sobre tareas asíncronas. Un supervisor posee un
conjunto de hijos; cada hijo tiene un `ChildSpec` que declara cómo
reacciona el supervisor cuando el hijo falla.

### Tipos clave {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // reiniciar solo el hijo que falla
    | OneForAll          // reiniciar todos los hijos ante cualquier fallo
    | RestForOne;        // reiniciar el hijo que falla y sus sucesores

// NO es `RestartStrategy` — ese nombre pertenece a otro tipo en
// `runtime.env`. El del supervisor lleva prefijo.
public type SupervisorRestartStrategy is
    | Permanent          // reiniciar siempre
    | Transient          // reiniciar solo en salida anómala
    | Temporary;         // no reiniciar nunca

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // reinicio iniciado por el operador
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Un rastreador, no un par de ajustes: los contadores son atómicos y viven
// en el tipo, de modo que un supervisor lee la ventana sin bloqueo.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Sin factoría `start`, sin lista `modules`, sin `ty`, sin `significant` —
// un hijo recibe un nombre y se planifica, y el trabajo se entrega a
// `SupervisorHandle.supervise` en lugar de almacenarse en la especificación.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // mayor valor arranca antes y se detiene después
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // cancelar, esperar y luego forzar
    | Brutal   { public timeout_ms: UInt32 }   // forzar tras un tiempo de espera mínimo
    | Infinite;                                // esperar indefinidamente
```

`ChildSpec.new(name)` produce Transient / 5000 ms / 10 reinicios cada 60 s /
prioridad 100; `ChildSpec.permanent(name)` solo difiere en la estrategia de
reinicio. `ShutdownStrategy.graceful()` es de 5000 ms y
`ShutdownStrategy.brutal()` es de 100 ms.

`ChildSpec` y `SupervisorRestartStrategy` implementan `Clone`. Clonar una especificación de hijo preserva su nombre, política de reinicio, límites, tiempo de espera y prioridad. Una configuración también puede almacenar y clonar una especificación de hijo opcional.

### Creación de un supervisor {#creating-a-supervisor}

```verum
// La ventana reside aquí como dos números simples; `RestartIntensity` es el
// rastreador en tiempo de ejecución que el supervisor construye a partir de ellos. No hay
// `AutoShutdownStrategy`, y el nombre es un `Text`, no un `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // y las otras dos
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Pase una factoría a `supervise` para que cada reinicio cree un futuro nuevo. Use
`status()` para inspeccionar los recuentos de hijos registrados y en ejecución. Durante
`shutdown()`, el supervisor cierra el registro y detiene a sus hijos por
orden de prioridad.

`set_parent(&parent)` mantiene un enlace débil. Conserve un identificador al padre
mientras deba recibir escalaciones. Intentar enlazar un supervisor
consigo mismo o con uno de sus descendientes devuelve `SupervisorError.InvalidSpec`
y conserva su padre existente.

### Atajos integrados {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Escalación {#escalation}

Cuando un supervisor supera `RestartIntensity`, escala a su
supervisor padre según `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // reiniciar cada hijo de este supervisor
    | EscalateToParent       // la rama @default
    | Terminate              // detener todo el árbol
    | LogAndIgnore;          // para hijos no críticos

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` sigue los enlaces padre activos hasta alcanzar un supervisor
con otra política. Si el último supervisor de la cadena también utiliza
`EscalateToParent`, registra el fallo y apaga a sus hijos.
El mensaje de escalación incluye el fallo original y los ID de
los supervisores que lo reenviaron.

## Recuperación — `runtime.recovery` {#recovery-runtime-recovery}

Bucles de reintento, disyuntores, retroceso y fluctuación. Disponible en
todos los perfiles (incluido `no_async` — la forma síncrona usa los
mismos tipos).

### Reintento {#retry}

Cada nombre en este módulo lleva el prefijo `Recovery` — `BackoffStrategy`
y `RetryPolicy` sin prefijo no están declarados. Los retardos están en milisegundos,
no en `Duration`, y no existe una variante Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // reintento inmediato

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // multiplicador 2
}

// Un tipo suma, no un tipo de función.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // tiempos de espera agotados, reinicio de conexión
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // porcentaje 0-100 del retardo
    | Fixed(UInt64)                    // más o menos esta cantidad de ms
    | Full;                            // 0 .. retardo

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// La configuración y la política son dos tipos: la política transporta el
// estado en ejecución.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // reintentos registrados; comienza en cero
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

La política de reintento toma posesión del mensaje pasado a `record_retry(message)`.
El mensaje más reciente está disponible en `last_error`. Llamar a `reset()` lo borra y
reinicia `current_attempt`. El contador acumulado `total_retries` se conserva.

### Disyuntor {#circuit-breaker}

```verum
// Tres variantes simples — la fecha límite y el recuento de pruebas son estado del
// disyuntor, no carga útil del estado.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // rechazando
    | HalfOpen;              // probando recuperación

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen tras este tiempo
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* estado atómico */ };
public type CircuitBreakerStats is { /* contadores */ };
public type CircuitBreakerError<E> is
    | Open                     // el disyuntor rechazó la llamada; sin error interno
    | Failed(E);               // la llamada se ejecutó y falló, portando E
```

`execute_with_retry` toma una política mutable y una función sin argumentos. Cada
intento llama a esa función para crear un futuro nuevo con `Output = Result<T, E>`.
`execute_with_circuit_breaker` toma un disyuntor compartido y el mismo tipo de
función. Un disyuntor abierto devuelve `CircuitBreakerError.Open` antes de invocar
la función. Una llamada fallida devuelve `CircuitBreakerError.Failed(error)`, incluso
cuando el predicado configurado excluye ese error del contador de fallos.

Ambos ayudantes pueden devolver una referencia que la factoría ya posee. El
referente debe sobrevivir al resultado devuelto. Un futuro puede suspenderse y luego
devolver esa referencia. Devolver una referencia a un campo propiedad del
futuro temporal dejaría al llamador con una referencia colgante, por lo que el
compilador rechaza esa implementación.

### Las variantes en línea {#the-inline-variants}

`InlineCircuitBreaker` e `InlineRetryPolicy` se almacenan por valor para
evitar una asignación en montículo en la ruta crítica; `RecoveryCircuitBreaker` y
`RecoveryRetryPolicy` anteriores son para estado de larga duración compartido entre
tareas. `RuntimeRecoveryStrategy` selecciona entre ellas.

## Hilos — `runtime.thread` {#threads-runtime-thread}

Hilos a nivel del sistema operativo. Disponibles únicamente en los perfiles que cuentan con
hilos (`full`, `no_async`). Suspendidos en `single_thread`, `no_heap`,
`embedded`. El módulo declara
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
como su límite de plataformas admitidas; FreeBSD queda excluido en el límite
del módulo en lugar de recurrir a una implementación del host.

En macOS, `ThreadId.current()` y `Thread.current_id()` devuelven el identificador del
kernel Darwin para el hilo llamador. Ceder la ejecución conserva esa identidad.
`Thread.available_parallelism()` informa el número de procesadores disponibles
para el proceso. `Thread.sleep_ms(n)` y `Thread.sleep(duration)` suspenden el
hilo llamador. Una duración cero o negativa retorna inmediatamente. La planificación
puede hacer que una suspensión positiva dure más de lo solicitado.

En macOS nativo, `Thread.builder().name("sum").spawn(calculate)` inicia un
hilo unible (joinable). Si `calculate` devuelve `19 * 4 - 3`, unir el identificador
devuelve `Result.Ok(73)`. El callback debe ser síncrono y no capturar
valores. Un cierre con una variable local capturada o un tamaño de pila rechazado produce
`ThreadError.SpawnFailed` antes de que se ejecute el callback. Utilice `ThreadBuilder.spawn`
para manejar fallos de arranque. La función de conveniencia `Thread.spawn` entra en pánico si falla.
El constructor de alto nivel devuelve `SpawnFailed` en Linux y Windows nativos.

Un identificador puede unirse una sola vez. Su identificador queda disponible cuando el trabajador
arranca. Unir espera al trabajador y traslada su resultado al llamador.
Un pánico en el callback produce `ThreadError.Panicked`. Una unión nativa fallida
produce `ThreadError.JoinFailed`. Descartar un identificador no unido desvincula al
trabajador. Su resultado se libera una vez que el trabajador finaliza.

El intérprete informa una operación no soportada para `pthread_create`,
`pthread_join` y `pthread_detach`, incluidas las declaraciones con un nombre
de enlace externo explícito. También rechaza las llamadas al sistema sin procesar `clone` y `clone3` de Linux.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* campos privados */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` registra hasta 64 marcos activos en el hilo llamador,
empezando por la llamada más interna. El intérprete suministra nombres de función y
ubicaciones de código fuente disponibles. Sus marcos tienen un puntero de instrucción cero.
Los marcos nativos de macOS contienen direcciones de retorno. Sus campos de símbolo y origen
están vacíos. Otros objetivos nativos pueden devolver una traza vacía.

Utilice `trace.len()` o `trace.is_empty()` antes de indexar `trace.frames()`.
Por ejemplo, `trace.frames()[0].ip` lee la dirección de retorno más interna en
macOS nativo. `StackTrace.empty()` construye una traza vacía en todos los niveles.

## Grupos de trabajadores bloqueantes {#blocking-worker-pools}

Utilice `ThreadPool` para trabajo bloqueante con un argumento entero.
Use una función libre o un cierre sin valores capturados. El envío comprueba
el invocable incluso cuando llega a través de otra función. Un callback que
capture un valor o una referencia se rechaza antes de que el trabajo entre en la cola.

Un grupo local reutiliza sus trabajadores. El grupo global del proceso arranca en su primer
envío. `pool.submit(func, arg)` es un método de instancia mientras que
`ThreadPool.global_submit(func, arg)` es un método **estático** en `ThreadPool`;
ambos aceptan `fn(Int) -> Int` y devuelven un `PoolTaskHandle`, de modo que los trabajos pueden
recogerse en cualquier orden.

| Método | Clase | Signatura |
|---|---|---|
| `ThreadPool.new` | Estático | `fn new(num_workers: Int) -> ThreadPool` (toma por defecto `4` cuando `<= 0`) |
| `ThreadPool.submit` | Instancia | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Estático | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instancia | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Estático | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instancia | `fn join(&mut self) -> Int` (idempotente; las llamadas posteriores devuelven `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

El intérprete ejecuta los trabajos enviados con `submit` y `global_submit` en el hilo llamador. En Darwin, los trabajadores nativos
ejecutan el callback en hilos del sistema operativo. Otros objetivos nativos no
proporcionan este grupo. Un recuento positivo de trabajadores selecciona el tamaño de un grupo
local. Pasar cero o un recuento negativo selecciona cuatro trabajadores.

Para un trabajo que publica su propia finalización, use `pool.dispatch(callback, arg)`
o `ThreadPool.global_dispatch(callback, arg)`. Ambos toman un `fn(Int)` y
devuelven `Unit`. Los callbacks del grupo público deben completarse sin suspenderse.
En Darwin, `dispatch` retorna cuando la cola acepta el trabajo. Una cola llena
espera por capacidad. El intérprete ejecuta un callback local durante el envío
y encola los callbacks globales anidados para el siguiente turno del planificador. Cerrar un
grupo local drena sus trabajos aceptados.

Los trabajadores asíncronos de bases de datos y los observadores del sistema de archivos entran a través de una
operación independiente del planificador. El intérprete encola al trabajador antes de
ejecutar su primera instrucción y preserva sus valores locales a través de una cesión (`yield`).

Descartar el grupo local une a sus trabajadores. Un identificador de finalización puede sobrevivir a ese
grupo. Su primer `join()` devuelve el resultado del callback, y las llamadas posteriores
devuelven cero. Descartar un identificador no recogido espera la finalización y descarta
el resultado.

## Tiempo — `runtime.time` {#time-runtime-time}

`runtime.time` es una reexportación ligera de las declaraciones canónicas y enlazadas
en `core.intrinsics.runtime.time` — una única fuente de verdad
para ambos niveles, manteniendo una única definición canónica en lugar de duplicar árboles de ejecución. `Instant`,
`Duration` y los tipos de calendario residen en [`core.time`](/es/docs/stdlib/time), no aquí.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nanosegundos monótonos
    realtime_secs,     // fn() -> Int64  — segundos Unix
    realtime_nanos,    // fn() -> UInt64 — nanosegundos Unix
    num_cpus,          // fn() -> Int    — recuento de CPU lógicas
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Los `mount` de los consumidores preservan el destino calificado de cada reexportación.
`core-tests/runtime/time/` comprueba `monotonic_nanos` y `num_cpus` a través de
este shim para que alcancen sus implementaciones de tiempo de ejecución previstas.

## Almacenamiento local por hilo — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` es una reexportación ligera de `core.intrinsics.runtime.tls` —
la API de ranuras sin procesar sobre un almacén dedicado `user_tls_slots`
(códigos de operación VBC `TlsGet` `0xE9` / `TlsSet` `0xEA`, subcódigos
`TlsSlot*` `0x50–0x54` de `SyncExtended` `0xF3` y `PushContext` / `PopContext`
`0xB3` / `0xB4`; el sistema de contextos puebla ranuras altas independientes y
no puede colisionar).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — par equilibrado:
    tls_frame_pop,     // fn()                  — extrae el marco SUPERIOR
    tls_read_ptr, tls_write_ptr,      // <T> acceso sin procesar por desplazamiento
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Tenga en cuenta la disciplina de marcos: `tls_frame_pop()` NO toma ningún argumento — es
una extracción equilibrada de pila, no una restauración dirigida por token.

## Asignadores de pila / arena / pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Asignadores de latencia determinista sobre búferes fijos `[Byte; SIZE]`.
Su uso PRINCIPAL son los perfiles `no_heap` / `embedded` (el asignador de
`EmbeddedRuntime`). El módulo no está restringido por `cfg`; sus implementaciones
autocontenidas también están disponibles en el tiempo de ejecución completo
(arenas de solicitud, pools de conexiones). La superficie real de la API:

```verum
public type StackAllocator<const SIZE: Int> is { /* búfer + tope bump + marca máxima */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* por bloques */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* lista libre */ };
// Preajustes: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // solo LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // conserva la marca máxima acumulada
    public fn reset_all(&mut self);   // también borra la marca máxima
}
```

Los tres asignadores implementan `core.mem.allocator.Alloc`. Las asignaciones de pila alinean la dirección devuelta dentro del búfer de respaldo. Una arena pasa a un bloque posterior cuando el tamaño y la alineación solicitados no caben en el actual. Un pool rastrea sus bloques libres por separado de su contenido, incluidos bloques más pequeños que una palabra máquina. Una solicitud sobredimensionada o agotada preserva las asignaciones activas. La reasignación preserva el prefijo inicializado que cabe en el nuevo tamaño.

Este pool tiene espacio para un bloque. La segunda asignación informa agotamiento y el byte en el primer bloque permanece legible hasta que se libera.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Los tipos concretos y las llamadas a través de `Alloc` funcionan en VBC compilado desde fuente y guardado. Cargar un método genérico constante a través del archivo de la biblioteca estándar presenta una limitación de búsqueda de métodos aparte.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` y `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` envuelven un
préstamo mutable de un `StackAllocator` o `ArenaAllocator` y restauran
automáticamente su punto de guardado en `Drop`. Los alias de conveniencia
incluyen `SmallArena` (4 KiB × 16), `MediumArena` (16 KiB × 32) y
`ConnectionPool` (`PoolAllocator<1024, 128>`).

La aplicación de perfiles en tiempo de compilación — como rechazar
`Heap.new(v)` bajo `no_heap` — no está implementada; consulte
[niveles del tiempo de ejecución → perfiles](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Puente de contextos — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` enlaza las instrucciones emitidas por AOT `CtxGet`, `CtxProvide`,
`CtxEnd` y los trampolines de creación de tareas con el almacén canónico de ranuras en
`core.sys.common` (ranuras TLS de plataforma bajo AOT; el `ContextStack` del
intérprete bajo el Nivel 0).

| Función | Signatura | Comportamiento |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Lee la palabra de ranura sin procesar para `slot_id`, o `0` si no está definida o está fuera de rango. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Instala `value` en la ranura `slot_id`; entra en pánico si `slot_id` está fuera de `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Limpia la ranura `slot_id` al salir del ámbito; entra en pánico si `slot_id` está fuera de `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Cuenta las ranuras de contexto actualmente pobladas en `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Copia `count` entradas empaquetadas de 16 bytes `(slot_id: Int64, value: Int64)` desde un búfer de creación del padre hacia las ranuras TLS del hilo hijo con guardas contra nulo, conteo negativo y desbordamiento. |

## Colas de robo de trabajo y acotadas — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` proporciona colas dobles genéricas de robo de trabajo
protegidas por mutex y una cola FIFO MPMC acotada (distinta del
`ChaseLevDeque` interno de tamaño fijo del ejecutor). Los propietarios extraen
su tarea más reciente (`pop_back`) mientras que los ladrones reclaman la tarea más antigua (`pop_front`).

| Tipo | Métodos clave | Semántica |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Resultado de un intento de robo no bloqueante (`Retry` cuando el bloqueo de la cola víctima está contendido). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Cola doble del lado del propietario (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implementa `Send` + `Sync` cuando `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Manejador de robo clonable. `steal()` omite anillos ocupados devolviendo `Retry`; `steal_retry()` y `steal_batch()` esperan el bloqueo. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Colección de colas dobles por trabajador con robo entre pares en round-robin que avanza `start_index` en caso de éxito. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | FIFO MPMC acotada (capacidad redondeada hacia arriba a una potencia de dos, mínimo 2). Una cola llena devuelve `Result.Err(value)` sin descartar el elemento. |

## Concurrencia tipada — `core.concurrency` {#typed-concurrency-core-concurrency}

Para modelos de concurrencia tipada de más alto nivel más allá de `core.async` y
`core.sync`, consulte **[`core.concurrency`](/es/docs/stdlib/concurrency)**:

- `core.concurrency.process` — álgebra de procesos Hoare-CSP y π-cálculo
  donde procesos concurrentes se componen sobre canales tipados.
- `core.concurrency.session` — protocolos de canales tipados por sesión de
  Honda-Vasconcelos-Kubo (`Send`, `Recv`, `End`) comprobados en tiempo de compilación
  para evitar incompatibilidades de protocolo y interbloqueos.

Para ejecución de procesos hijos del SO (`Command`, `Child`, `ExitStatus`,
`Stdio`), consulte **[`core.io`](/es/docs/stdlib/io)** (`core.io.process`).
Para control de terminal y TTY, consulte **[`core.term`](/es/docs/stdlib/term)**.

## Véase también {#see-also}

- **[architecture → execution environment](/es/docs/architecture/execution-environment)**
  — la disposición completa θ+ y su ciclo de vida.
- **[architecture → runtime tiers](/es/docs/architecture/runtime-tiers)**
  — modo de ejecución, niveles de seguridad CBGR y los seis perfiles del tiempo de ejecución.
- **[stdlib → async](/es/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, canales y flujos.
- **[stdlib → concurrency](/es/docs/stdlib/concurrency)** — álgebra de
  procesos de π-cálculo y protocolos tipados por sesión.
- **[stdlib → io](/es/docs/stdlib/io)** — archivos, flujos y procesos hijos (`core.io.process`).
- **[stdlib → sync](/es/docs/stdlib/sync)** — mutexes, rwlocks,
  atómicos y barreras.
- **[stdlib → term](/es/docs/stdlib/term)** — estilizado de terminal, disposición y primitivas TTY.
- **[language → async & concurrency](/es/docs/language/async-concurrency)**
  — las construcciones del lenguaje orientadas al usuario.
- **[language → error handling](/es/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
