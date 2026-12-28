---
sidebar_position: 15
title: "Entorno de ejecución (θ+)"
description: "Cómo se unifican la memoria, las capacidades, la recuperación ante errores y la concurrencia en una sola estructura en tiempo de ejecución — los detalles internos del entorno de ejecución de Verum, documentados frente a la implementación."
locale: "es"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/es/docs/architecture/execution-environment"
---

# Entorno de ejecución unificado (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` mantiene la configuración de memoria, los enlaces de capacidades,
el estado de recuperación y la identidad de tarea de un entorno de ejecución creado explícitamente.
`ExecutionEnv.new()` crea una raíz independiente. `core.runtime.run` proporciona una
raíz nueva a una retrollamada síncrona como `&mut ExecutionEnv`. Mantenga el préstamo
dentro de la retrollamada. `fork()` crea un hijo con su propia identidad y un vínculo
al ID del padre.

## Inicio rápido {#quick-start}

Aprovisione un valor de contexto explícito y léalo a través de una frontera de llamada para ver en acción el modelo de dependencias del entorno de ejecución de Verum:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Campos del entorno {#environment-fields}

| Sección | Contenido |
| --- | --- |
| Encabezado | ID del entorno, hora de creación, ID del padre, indicadores |
| `MemoryContext` | Nivel CBGR, asignador, rastreador de generación, estado de frontera de envío |
| `CapabilityContext` | Ranuras de contexto y enlaces dinámicos |
| `RecoveryContext` | Supervisor, disyuntores, políticas de reintento, manejadores diferidos |
| `ConcurrencyContext` | Planificador, controlador de E/S, aislamiento, paralelismo e identidad de tarea |

## Pilar 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Una raíz independiente no tiene un asignador adjunto. Un entorno configurado toma prestado el asignador de su perfil propietario.

### Niveles de seguridad en tiempo de ejecución (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` en `core/runtime/env.vr` elige la configuración del
entorno para la compilación actual: `Tier0_Full` bajo `@cfg(debug_assertions)`,
`Tier3_Unchecked` bajo `@cfg(runtime = "embedded")` y `Tier1_Epoch` en caso
contrario.

El nivel por referencia que el compilador asigna realmente es la
enumeración de tres variantes `CbgrTier` en `crates/verum_cbgr`; véase
[niveles de ejecución](/es/docs/architecture/runtime-tiers) para entender por qué ambas no
coinciden. Las cuatro variantes siguientes corresponden a la enumeración propia de este campo:

| Variante          | Presupuesto de diseño por desreferencia | Garantía                                     |
|-------------------|-----------------------------------------|----------------------------------------------|
| `Tier0_Full`      | objetivo < 15 ns                        | CBGR completo: generación + época + límites  |
| `Tier1_Epoch`     | presupuesto ~8 ns                       | Solo generación + época                      |
| `Tier2_Gen`       | presupuesto ~3 ns                       | Solo generación                              |
| `Tier3_Unchecked` | 0 ns                                    | Sin comprobaciones en ejecución (requiere `unsafe`) |

Para referencias individuales, el compilador selecciona el `CbgrTier` mínimo
que puede demostrar sólido. Véase [detalles internos de CBGR](/es/docs/architecture/cbgr-internals)
para conocer el análisis de escape que guía esa selección.

### Semántica de bifurcación (tareas hijas) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // generación nueva
        send_boundary:       true,                // marca cruce entre tareas
        send_boundary_count: 0,
    }
}
```

Un hijo hereda el asignador y comienza con su propio rastreador de generación.
La bifurcación activa su indicador `send_boundary`.

Cada asignación de `Shared<T>` lleva sus propios conteos fuerte y débil. Un propietario
nuevo comienza con un conteo fuerte de uno. Clonar el propietario eleva ese conteo
a dos. Cuando el propietario clonado sale de su bloque, el conteo vuelve a uno.

## Pilar 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Proveer y recuperar un valor {#providing-and-retrieving-a-value}

Cree un `CapabilityLoan<T>` a partir de un valor existente y pase una referencia a
ese contenedor a `provide`. Un enlace mantiene prestado al contenedor. Tanto el contenedor
como su valor deben permanecer vivos hasta el último uso del entorno. `get<T>()`
devuelve `Maybe<&T>` y comprueba el tipo solicitado frente al registrado
por el contenedor. Un tipo registro diferente con campos idénticos es un tipo distinto.
La compilación nativa de esta búsqueda verificada se detiene en la prueba de tipo
en tiempo de ejecución. El intérprete la soporta tanto en bytecode compilado desde el código fuente como en bytecode guardado.

### Ranuras numeradas {#numbered-slots}

`set_slot` instala un contenedor tipado en un índice explícito. `get_slot<T>` comprueba
los límites de la ranura y el tipo registrado. Las entradas numeradas y las entradas dinámicas
tienen mapas separados. Una búsqueda puede devolver `Maybe.None` sin acceder a ningún valor.

### Bifurcación de enlaces {#forking-bindings}

`fork()` copia ambas tablas de enlaces. Padre e hijo pueden leer el mismo
valor provisto. Reemplazar un enlace del hijo deja intacta la tabla del padre.
El contenedor original debe permanecer vivo mientras cualquiera de las tablas haga referencia a él.

## Pilar 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolerancia a fallos, integrada con el árbol de supervisión. El detalle
clave es que los casos comunes se almacenan **en línea**, no en el montículo (heap):
la ruta crítica no realiza asignaciones.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // hasta 24 bytes UTF-8 en línea
    state: UInt8,                          // 0=Cerrado, 1=Abierto, 2=Semiabierto
    failure_count:       UInt16,
    success_count:       UInt16,           // para prueba en estado semiabierto
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Cada entorno posee ocho ranuras compactas `EnvInlineCircuitBreaker` y una tabla
de desbordamiento (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Una ranura compacta almacena un nombre de servicio de hasta 24 bytes UTF-8,
contadores de 16 bits para fallos (`<= 65535`) y pruebas (`<= 65535`), y un
tiempo de espera de 32 bits en milisegundos (`<= 4294967295`). Las políticas más
amplias, los nombres más largos y las entradas adicionales pasan al mapa de
desbordamiento; volver a registrar un servicio en línea con parámetros fuera de
los límites compactos elimina su ranura en línea y lo migra a `overflow`. Los
servicios se registran mediante `register_circuit_breaker` y se consultan con
`get_circuit_breaker`, que devuelve `Maybe.None` para un nombre no registrado.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // usado para búsqueda por tipo de error
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fijo, 1=Lineal, 2=Exponencial
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Cuatro ranuras almacenan políticas de reintento en línea (`EnvInlineRetryPolicy`
dentro de `RecoveryContext` en `core/runtime/env.vr`, usando la disposición
anterior con `backoff_strategy`, `jitter_factor` y `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` define un tipo independiente `InlineRetryPolicy` de
32 bytes con `backoff_type`, `jitter_type`, `jitter_value` y
`_padding: [Byte; 11]`). El mapa opcional `retry_policies_overflow` pertenece
al entorno.

### Reglas de herencia {#inheritance-rules}

Un hijo hereda el supervisor y la configuración de reintentos. Comienza con una tabla de
disyuntores y una pila de diferidos vacías. El padre conserva sus propias tablas.

### Manejadores diferidos {#deferred-handlers}

`push_defer` registra un `fn()` en este entorno. `run_defers()` elimina los
manejadores en orden inverso al de registro y llama a cada uno una vez. Esta pila
explícita puede ejercitarse de forma independiente al `defer` léxico del lenguaje.

## Pilar 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Un entorno recién creado tiene su propio ID de tarea. Una bifurcación registra la identidad
del padre, hereda los servicios configurados y comienza con su propio almacenamiento local de
tarea. Una raíz independiente deja vacíos el ejecutor y el controlador de E/S.

## Modelos de aislamiento {#isolation-models}

`Shared`, `SendOnly` y `Full` son configuraciones del entorno. Establecer una anulación de
aislamiento o prioridad en un `SupervisorSpawnConfig` describe a un hijo con ámbito.
La API de envío desacoplado devuelve el futuro al llamador para aquellas
configuraciones que su planificador no puede aplicar.

## Perfiles de tiempo de ejecución {#runtime-profiles}

La biblioteca estándar está organizada en torno a **seis perfiles de tiempo de ejecución** etiquetados con
`@cfg(runtime = "...")` en `core/runtime/` y `core/sys/`. La taxonomía
coincide con **[Niveles y perfiles de ejecución](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Selección del perfil de tiempo de ejecución"}
Estos seis perfiles definen la taxonomía prevista para la biblioteca estándar, y
los módulos llevan atributos `@cfg(runtime = "...")` en consecuencia. No existe
una opción de CLI ni una clave `[build] runtime` en el manifiesto para seleccionar
un perfil, y el rechazo en tiempo de compilación de funcionalidades no soportadas
(como rechazar el enlace de `Heap<T>` bajo `no_heap`) no está implementado. El
precompilador de la stdlib excluye los perfiles `embedded` y `none` mediante
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` en
`verum_compiler::module_utils`, mientras que los otros cuatro permanecen compilados.
:::

| Perfil | Ejecutor | Heap | Hilos | Controlador de E/S | Caso de uso |
|---|---|---|---|---|---|
| `full` | Robo de trabajo (work-stealing) | Asignador del sistema | Hilos del SO | `io_uring` / `kqueue` / IOCP | Servidores, CLIs, aplicaciones de escritorio |
| `single_thread` | Cooperativo | Asignador del sistema | Solo el actual | Reactor de un solo hilo | WASM, navegador, embebido de un núcleo |
| `no_async` | — | Asignador del sistema | Hilos del SO | POSIX / Windows bloqueante | Herramientas por lotes, CLIs sin futuros |
| `no_heap` | Cooperativo | Solo pila (stack) | Solo el actual | Solo sondeo (polling) | Tiempo real, crítico para la seguridad |
| `embedded` | — | Solo pila (stack) | Solo el actual | Solo MMIO / registros | Microcontroladores, entorno autónomo |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Solo pila (stack) | Solo el actual | Ninguno | Sin entorno de ejecución en absoluto — `core/sys/no_runtime.vr` |

En `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime` y
`SyncRuntime` implementan `RuntimeIoDriver` mediante `PlatformIOEngine`
(transferencias bloqueantes acotadas durante `submit` con finalizaciones en
cola propias y de entrega única), mientras que
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` asigna tanto `no_heap`
como `embedded` a `EmbeddedRuntime` (`StackAllocator<4096>`, `NoopExecutor`,
`NoopDriver`).

## Ámbito y ciclo de vida de tareas {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` comprueba `ctx_has(RUNTIME_SCOPE_SLOT)` (ranura
`12_u8`) para informar si el hilo llamante se encuentra dentro de un ámbito de
tiempo de ejecución activo. `run`, `run_operation` (sobre `RuntimeOperation`) y
`with_runtime<R, F>` entran en un `RuntimeFrame` afín que apila un marco de
contexto local al hilo e instala su token en `RUNTIME_SCOPE_SLOT`, devolviendo
`Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` también envuelve el perfil inicializado en un `RuntimeOwner<R>`
afín cuyo `Drop` ejecuta `profile.shutdown()` al terminar la retrollamada y el
entorno. Los ámbitos anidados apilan marcos independientes y reciben entornos
distintos; al retornar o desenrollar la pila, el intérprete restaura las ranuras
de contexto locales al hilo precedentes. Un desenrollado nativo puede fallar
antes de alcanzar la retrollamada.

El entorno se pasa directamente a la retrollamada acotada como `&mut ExecutionEnv`
en lugar de exponerse mediante una búsqueda global ambiental o funciones
separadas de entrada y salida. `ExecutionEnv` expone `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` y `cleanup()` (también invocado
automáticamente por `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` aplica enlaces tipados
y configuraciones de entorno soportadas a un hijo con ámbito. El entorno devuelto
conserva los préstamos de sus proveedores y permanece dentro de su ámbito. El envío desacoplado
utiliza el `AsyncRuntime` activo y un `JoinHandle` tipado. Un envío rechazado
devuelve su futuro original mediante `ConfiguredSpawnError`. Véase la
[referencia de tiempo de ejecución de la biblioteca estándar](/es/docs/stdlib/runtime#execution-environment-runtime-env).

La inyección de dependencias a nivel de lenguaje y el sondeo asíncrono tienen sus propias
APIs. Una aplicación puede usar enlaces de capacidades explícitos con independencia de
`provide` y `using`.

## Bytecode y el límite con el sistema operativo {#zero-ffi-execution-path}

El entorno de ejecución modela las operaciones del SO mediante **intrínsecos de VBC y códigos de operación del sistema**
definidos en `crates/verum_vbc/src/instruction.rs`. Las tablas siguientes describen
el límite del bytecode; por sí solas no determinan cómo un manejador del intérprete
o una reducción nativa alcanza al SO.

### Códigos de operación directos del sistema (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Código | Nombre | Función |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Llamada al sistema Linux directa: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Mapear región de memoria (`sys.mmap`) |
| `0xE2` | `Munmap` | Desmapear región de memoria (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Carga atómica (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Almacenamiento atómico (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Comparación e intercambio atómico (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Barrera de memoria (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Enviar operaciones de E/S al motor de E/S activo (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Sondear finalizaciones en el motor de E/S activo |
| `0xE9` | `TlsGet` | Leer ranura de almacenamiento local del hilo |
| `0xEA` | `TlsSet` | Escribir ranura de almacenamiento local del hilo |

### Pasarelas extendidas de familias del sistema (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Las familias extendidas del sistema usan codificación encapsulada
`[opcode][sub_op:u8][len:varint][operands...]`:

| Código | Pasarela | Enumeración de subcódigos | Operaciones cubiertas |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Relojes monotónico/tiempo real/CPU (`clock_gettime`), `nanosleep`, espera en milisegundos, `rdtscp` en x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, entorno/argv, operaciones de ranuras de contexto, esperas de disponibilidad de E/S, introspección de niveles, trazas de pila |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Operaciones Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semáforos Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` multiplataforma, bloqueos giratorios (spinlocks), suspensión/reactivación de hilos, grupos de espera, RMW atómico, barreras de hilo/compilador, operaciones de ranura TLS |

El bytecode de un cog y sus capacidades declaradas pueden validarse sin conexión.
Esa validación no demuestra las dependencias del intérprete ni del
ejecutable generado. Los manejadores del intérprete anfitrión pueden usar bibliotecas base del SO;
el código AOT generado debe cumplir el límite estricto sin libc del destino,
y ningún nivel puede usar capas intermedias de C/C++ escritas en el proyecto para
operaciones de Verum. Ambos niveles deben implementar la misma semántica de operación
declarada. Véanse las
[comprobaciones separadas de artefactos anfitrión y AOT](/es/docs/architecture/no-libc-architecture).

## Véase también {#see-also}

- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — la
  elección entre intérprete/AOT y cómo θ+ interactúa con cada uno.
- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** — la
  planificación y unión a nivel de lenguaje.
- **[Detalles internos de CBGR](/es/docs/architecture/cbgr-internals)** —
  semántica de `MemoryContext`.
- **[Sistema de contextos](/es/docs/language/context-system)** —
  semántica de `CapabilityContext`.
- **[Manejo de errores](/es/docs/language/error-handling)** —
  semántica de `RecoveryContext` y el árbol de supervisión.
- **[stdlib → runtime](/es/docs/stdlib/runtime)** — las APIs orientadas al usuario
  (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
