---
sidebar_position: 9
title: "Entorno de ejecución (θ+)"
description: "Cómo se unifican la memoria, las capacidades, la recuperación de errores y la concurrencia en una sola estructura de tiempo de ejecución: las interioridades del runtime de Verum, documentadas frente a la implementación."
locale: "es"
canonicalId: "architecture/execution-environment"
canonicalSha256: "ea6c06aade91374f"
slug: "/es/docs/architecture/execution-environment"
---

# Entorno de ejecución unificado (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` contiene los ajustes de memoria, los enlaces de
capacidades, el estado de recuperación y la identidad de tarea de un entorno de
ejecución creado explícitamente. `ExecutionEnv.new()` crea una raíz
independiente. `core.runtime.run` suministra una raíz nueva a una función de
retorno síncrona como `&mut ExecutionEnv`. Mantenga el préstamo dentro de la
función de retorno. `fork()` crea un hijo con su propia identidad y un enlace
al identificador del padre.

## Campos del entorno {#environment-fields}

| Sección | Contenido |
| --- | --- |
| Cabecera | ID del entorno, hora de creación, ID del padre, indicadores |
| `MemoryContext` | Nivel CBGR, asignador, rastreador de generaciones, estado de frontera de envío |
| `CapabilityContext` | Ranuras de contexto y enlaces dinámicos |
| `RecoveryContext` | Supervisor, cortacircuitos, políticas de reintento, manejadores diferidos |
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

Una raíz independiente no tiene un asignador adjunto. Un entorno configurado
toma prestado el asignador de su perfil propietario.

### Niveles de seguridad en tiempo de ejecución (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` elige la configuración del entorno para la compilación actual.

El nivel por referencia que el compilador asigna en realidad es la enumeración
de tres variantes `CbgrTier` en `crates/verum_cbgr`; véase
[niveles de tiempo de ejecución](/es/docs/architecture/runtime-tiers) para
entender por qué ambos no coinciden exactamente. Las cuatro variantes siguientes
corresponden a la propia enumeración de este campo:

| Variante          | Sobrecarga por desreferencia                  | Garantía                                           |
|-------------------|-----------------------------------------------|----------------------------------------------------|
| `Tier0_Full`      | objetivo ≤ 15 ns (1,2–1,7 ns para gen+época)  | CBGR completo: generación + época + límites        |
| `Tier1_Epoch`     | 1,2–1,7 ns                                    | Solo generación + época                            |
| `Tier2_Gen`       | < Tier1_Epoch                                 | Solo generación                                    |
| `Tier3_Unchecked` | 0 ns                                          | Sin comprobaciones en ejecución (requiere `unsafe`)|

El compilador elige el nivel mínimo que puede demostrar correcto para cada
referencia. Véase [interioridades de CBGR](/es/docs/architecture/cbgr-internals)
para consultar el análisis de escape que guía la selección.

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

Un hijo hereda el asignador y comienza con su propio rastreador de
generaciones. La bifurcación activa su indicador `send_boundary`.

Cada asignación `Shared<T>` lleva sus propios recuentos fuerte y débil. Un nuevo
propietario comienza con un recuento fuerte de uno. Clonar el propietario eleva
ese recuento a dos. Cuando el propietario clonado sale de su bloque, el recuento
vuelve a uno.

## Pilar 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Provisión y recuperación de un valor {#providing-and-retrieving-a-value}

Cree un `CapabilityLoan<T>` a partir de un valor existente y pase una
referencia a ese contenedor a `provide`. Un enlace mantiene prestado el
contenedor. Tanto el contenedor como su valor deben vivir hasta el último uso
del entorno. `get<T>()` devuelve `Maybe<&T>` y comprueba el tipo solicitado
frente al registrado por el contenedor. Otro registro con campos idénticos es
un tipo distinto. La compilación nativa de esta búsqueda comprobada se detiene
actualmente en la prueba de tipo en tiempo de ejecución. El intérprete la
admite tanto en código compilado desde fuente como en bytecode guardado.

### Ranuras numeradas {#numbered-slots}

`set_slot` instala un contenedor tipado en un índice explícito. `get_slot<T>`
comprueba los límites de la ranura y el tipo registrado. Las entradas
numeradas y las entradas dinámicas tienen mapas separados. Una búsqueda puede
devolver `Maybe.None` sin acceder a ningún valor.

### Bifurcación de enlaces {#forking-bindings}

`fork()` copia ambas tablas de enlaces. Padre e hijo pueden leer el mismo
valor provisto. Reemplazar un enlace del hijo deja intacta la tabla del padre.
El contenedor original debe permanecer vivo mientras cualquiera de las dos
tablas haga referencia a él.

## Pilar 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolerancia a fallos, integrada con el árbol de supervisión. El detalle clave es
que los casos comunes se almacenan **en línea** (inline), no en el montículo: la
ruta crítica no realiza ninguna asignación.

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

### `InlineCircuitBreaker` — 64 bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // nombre en línea de hasta 24 bytes
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // para ensayo en estado semiabierto
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Cada entorno posee ocho ranuras compactas para cortacircuitos y una tabla de
desbordamiento. Una ranura compacta puede albergar un nombre de hasta 24 bytes
UTF-8, recuentos de fallos y ensayos de 16 bits y un tiempo de espera de 32
bits en milisegundos. Las políticas más amplias, los nombres más largos y las
entradas adicionales utilizan la tabla. Buscar un nombre no registrado devuelve
`Maybe.None`.

### `InlineRetryPolicy` — 32 bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
    type_id_hash:       UInt64,   // usado para búsqueda por tipo de error
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Cuatro ranuras alojan políticas de reintento en línea. El mapa opcional de
desbordamiento pertenece al entorno.

### Reglas de herencia {#inheritance-rules}

Un hijo hereda el supervisor y los ajustes de reintento. Comienza con una
tabla de cortacircuitos y una pila de diferidos vacías. El padre conserva sus
propias tablas.

### Manejadores diferidos {#deferred-handlers}

`push_defer` registra un `fn()` en este entorno. `run_defers()` elimina los
manejadores en orden inverso al de registro y llama a cada uno una vez. Esta
pila explícita puede ejercitarse con independencia del `defer` léxico del
lenguaje.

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

Un entorno recién creado tiene su propio ID de tarea. Una bifurcación registra
la identidad del padre, hereda los servicios configurados y comienza con su
propio almacenamiento local de tarea. Una raíz independiente deja vacíos el
ejecutor y el controlador de E/S.

## Modelos de aislamiento {#isolation-models}

`Shared`, `SendOnly` y `Full` son ajustes del entorno. Configurar una
anulación de aislamiento o prioridad en un `SupervisorSpawnConfig` describe un
hijo con ámbito acotado. La API de envío desacoplado devuelve actualmente el
futuro al invocador para ajustes que su planificador no puede aplicar.

## Perfiles de tiempo de ejecución {#runtime-profiles}

`core/runtime/mod.vr` expone **cinco perfiles de tiempo de ejecución**
seleccionados mediante `@cfg(runtime = "…")`. Cada perfil intercambia una
implementación de ejecutor distinta, pero todo perfil es un θ+ por debajo.

| Perfil           | Cuándo usarlo                            | Restricciones                              |
|------------------|------------------------------------------|--------------------------------------------|
| `full`           | Servidores, aplicaciones multinúcleo     | Ejecutor con robo de trabajo, hilos, montículo |
| `single_thread`  | WASM, navegador, despliegues monohilo    | Ejecutor monohilo, montículo               |
| `no_async`       | Herramientas por lotes, CLIs             | Solo E/S bloqueante, sin futuros           |
| `no_heap`        | Tiempo real, crítico para la seguridad   | Solo asignación en pila, sin montículo     |
| `embedded`       | Microcontroladores, autónomo             | Intrínsecos mínimos, sin stdlib salvo core |

Un programa que requiera más de lo que admite el perfil seleccionado produce
un **error de compilación**, no un fallo en tiempo de ejecución. `verum build`
rechaza enlazar contra `runtime = "no_heap"` si una dependencia transitiva
utiliza `Heap<T>`.

## Alcance y ciclo de vida de tareas {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` informa si el hilo invocador ha entrado en un
ámbito de entorno explícito. `run` y `run_operation` mantienen un token de
marco hasta que finaliza la función de retorno síncrona. Los ámbitos anidados
entran en sus propios marcos. Al retornar o desenrollar la pila, el intérprete
restaura las ranuras de contexto locales del hilo anteriores. Un desenrollado
nativo aún puede fallar antes de alcanzar la función de retorno.

`SupervisorSpawnConfig.apply_to_env(parent.fork())` aplica enlaces tipados y
ajustes de entorno admitidos a un hijo con ámbito acotado. El entorno devuelto
conserva los préstamos de su proveedor y permanece dentro de su ámbito. El
envío desacoplado utiliza el `AsyncRuntime` activo y un `JoinHandle` tipado.
Un envío rechazado devuelve su futuro original mediante `ConfiguredSpawnError`.
Véase la
[referencia de tiempo de ejecución de la biblioteca estándar](/es/docs/stdlib/runtime#execution-environment-runtime-env).

La inyección de dependencias a nivel de lenguaje y el sondeo asíncrono tienen
sus propias API. Una aplicación puede utilizar enlaces de capacidades
explícitos con independencia de `provide` y `using`.

## Bytecode y la frontera del sistema operativo {#zero-ffi-execution-path}

El entorno de ejecución modela las operaciones del sistema operativo mediante
**intrínsecos/opcodes de VBC**. La tabla describe la frontera del bytecode; no
establece cómo un manejador del intérprete o una reducción nativa alcanza el
sistema operativo:

| Subsistema | Intrínseco                 | Opcode VBC |
|------------|----------------------------|-----------:|
| Memoria    | `sys.mmap`, `sys.munmap`   | `0xF1`     |
| Sincroniz. | `sys.futex`, `sys.atomic_*`| `0xF2`     |
| E/S        | `sys.io_uring_enter`, `sys.kqueue`, IOCP | `0xF4` |
| Tiempo     | `sys.clock_gettime`        | `0xF5`     |

El bytecode de un cog y sus capacidades declaradas pueden validarse fuera de
línea. Esa validación no demuestra las dependencias del intérprete ni del
ejecutable generado. Los manejadores del intérprete anfitrión pueden usar libc;
el código AOT generado debe satisfacer la frontera estricta del destino. Ambos
deben implementar la misma semántica de operación declarada. Véanse las
[comprobaciones separadas de artefactos de anfitrión y AOT](/es/docs/architecture/no-libc-architecture).

## Véase también {#see-also}

- **[Niveles de tiempo de ejecución](/es/docs/architecture/runtime-tiers)** — la
  elección entre intérprete/AOT y cómo θ+ interactúa con cada uno.
- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** — la
  planificación y unión a nivel de lenguaje.
- **[Interioridades de CBGR](/es/docs/architecture/cbgr-internals)** —
  semántica de `MemoryContext`.
- **[Sistema de contextos](/es/docs/language/context-system)** —
  semántica de `CapabilityContext`.
- **[Manejo de errores](/es/docs/language/error-handling)** —
  semántica de `RecoveryContext` y el árbol de supervisión.
- **[stdlib → runtime](/es/docs/stdlib/runtime)** — las API orientadas al
  usuario (`Runtime`, `Supervisor`, `block_on`).
