---
sidebar_position: 2
title: sync
description: Atómicos, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitivas de sincronización de hilos.
status: partial
status_detail: "Las APIs de sincronización tienen cobertura parcial en los backends. El tiempo de vida del guardia de Mutex sigue incompleto en ambos backends de ejecución. OnceLock nativo admite publicar y leer un entero desde hilos en competencia en macOS. Las llamadas a inicializadores genéricos y algunos envoltorios que reenvían un registro prestado tienen soporte nativo limitado."
status_defects:
  - area: "MutexGuard"
    summary: "El intérprete puede reportar un cerrojo liberado mientras su guardia sigue en ámbito. La limpieza nativa al salir del ámbito también está incompleta."
  - area: "Condvar"
    summary: "Un trabajador de ThreadBuilder que llama a lock o notify_one puede ser rechazado durante la comprobación de tipos. La limpieza nativa de guardias y el soporte de futex específico del destino limitan las esperas bloqueantes."
  - area: "OnceLock"
    summary: "La compilación nativa puede rechazar llamadas a través de un inicializador genérico. Un envoltorio que reenvía una referencia a un registro almacenado puede fallar cuando su llamador lee un campo."
locale: "es"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/es/docs/stdlib/sync"
---

# `core.sync` — Primitivas de sincronización {#core-sync-synchronisation-primitives}

Operaciones atómicas, tipos de bloqueo, variables de condición, barreras
y protocolos marcadores `Send`/`Sync`.

### Estratificación de anillos y rutas de montaje {#ring-layering-and-mount-paths}

`core.sync` abarca dos anillos de la biblioteca estándar porque las primitivas atómicas residen en la frontera entre hardware y llamadas al sistema, mientras que los contenedores con bloqueo residen en la capa de datos:

| Capa | Módulo | Anillo | ¿Reexportado por `core.sync`? |
|---|---|---|---|
| **Atómicos y cerrojos de bajo nivel** | `core.sync.atomic` | **Anillo 1 (`platform`, cohesivo)** | Se reexportan `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering` y `fence`; importe `SpinLock` y `FutexLock` explícitamente desde `core.sync.atomic`. |
| **Primitivas de alto nivel** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Anillo 2 (`data`)** | Los tipos principales son reexportados por `core.sync`; importe `OnceLock` explícitamente desde `core.sync.once`, y `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` desde `core.sync.mutex`. |

| Archivo | Anillo | Contenido |
|---|---|---|
| `atomic.vr` | Anillo 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Anillo 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Anillo 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Anillo 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Anillo 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Anillo 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Anillo 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Anillo 2 | `WaitGroup` |
| `mod.vr` | Anillo 2 | Reexportaciones de nivel superior + implementaciones de protocolos marcadores `Send`/`Sync` + `prelude` |

Todos los cerrojos en este módulo están **respaldados por futex**: la contención estaciona el hilo
(o la tarea en entornos de ejecución asíncronos) en lugar de realizar espera activa.

## Inicio rápido {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Elegir una primitiva de sincronización {#choosing-a-primitive}

| Necesidad | Primitiva | Notas |
|---|---|---|
| Un único contador, bandera o puntero sin bloqueos | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Menor sobrecarga; elija un `MemoryOrdering` explícito. |
| Exclusión mutua sobre estado mutable compartido | `Mutex<T>` | Acceso exclusivo; envenenamiento informativo (`mutex.poison()`). |
| Estado compartido con predominio de lectura y escrituras ocasionales | `RwLock<T>` | Lectores concurrentes, escrituras exclusivas con preferencia de escritores. |
| Inicialización perezosa única | `Once` / `OnceLock<T>` | Ejecuta un inicializador una sola vez; `OnceLock<T>` almacena el resultado. |
| Permisos de concurrencia acotada | `Semaphore` / `SemaphoreGuard` | Conteo de permisos; `Semaphore.binary()` equivale a `new(1)`. |
| Esperar hasta que un predicado sea verdadero | `Condvar` + `Mutex<T>` | Vuelva a comprobar el predicado en un bucle mediante `wait_while`. |
| Punto de encuentro / fases de N hilos de tamaño fijo | `Barrier` / `Phaser` / `CountDownLatch` | Un `is_leader()` por generación de `Barrier`. |
| Esperar a que termine un grupo dinámico de tareas | `WaitGroup` | `add(n)` antes de lanzar, `done()` por trabajador, `wait()` para unir. |
| Tareas asíncronas no bloqueantes en un ejecutor | [`core.async`](/es/docs/stdlib/async) | Prefiera canales asíncronos, `AsyncSemaphore` y `Nursery` en lugar de bloquear hilos del sistema operativo. |

## Estado de los módulos {#module-status}

Cada módulo `core.sync.*` lleva un estado de conformidad explícito — el mismo
contrato que [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) y
[`core.time`](./time.md#module-status). La fila de estado es la tabla de verdad
sobre la API pública del módulo ejercitada por `core-tests/sync/<module>/`
para el intérprete (Nivel 0) y AOT nativo (Nivel 1). Lea la cobertura de cada fila
junto con las limitaciones de los backends que figuran más abajo; un resultado del intérprete
no garantiza paridad nativa. Los nombres de estado siguen la
[convención compartida](./status-convention.md#status-keywords).

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — disyunción de variantes de `MemoryOrdering`, inyectividad de tokens canónicos de `name()` y leyes de `Eq`; ciclos de ida y vuelta de carga/almacenamiento/fetch_add de `AtomicInt`/`AtomicBool` en un solo hilo. La contención atómica real se cubre en la suite de conformidad a nivel de lenguaje. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — las comprobaciones de construcción y estado de envenenamiento no establecen el tiempo de vida del guardia. Véanse las limitaciones de los backends más abajo. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — el código fuente define preferencia de escritores, recuperación ante envenenamiento y colas de espera separadas; la transferencia concurrente de guardias aún necesita validación de extremo a extremo en tiempo de ejecución. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — ciclos secuenciales de `try_acquire`/`release`/`try_acquire_many`/`release_many`, actualizaciones de capacidad y disponibilidad de `add_permits`, `forget_permit` y equivalencia de `binary()` con `new(1)`. La contención real se encuentra en las especificaciones L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — la API pública admite esperas con predicado, tiempos de espera límite y recuperación de guardias. La entrega bloqueante tiene limitaciones en el intérprete y en nativo descritas más abajo. [Variable de condición](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, descriptores de acceso, `BarrierWaitResult`, `Default`, `Phaser.new`, descriptores de acceso atómicos y la ruta rápida de contador en cero de `CountDownLatch.new` pasan; las rutas de espera dependientes de futex se cubren en L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — respaldado por la tabla de manejadores del intérprete de Nivel 0 en `crates/verum_vbc/src/interpreter/waitgroup.rs`; la cobertura concurrente real de `wait()`/`done()` está en L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — disyunción de variantes de `OnceState`, tokens canónicos de `name()` (`New` / `InProgress` / `Done` / `Poisoned`) y leyes de `Eq`. La cobertura multihilo de `Once.call_once` / `call_once_force` está en L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — resolución de reexportaciones de nivel superior, equivalencia directa de submódulos y resolución del preludio curado (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

La tabla de estado anterior registra la conformidad actual en tiempo de ejecución de forma
independiente de la declaración fuente `@arch_module(..., lifecycle: Lifecycle.Definition)` de
cada archivo. Al evaluar lo que ofrece un backend hoy, confíe en la tabla anterior y en los
conjuntos de conformidad enlazados.

---

## Atómicos {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias para contextos atómicos
```

`MemoryOrdering` implementa `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— útil para aserciones en máquinas de estados:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Tipos enteros atómicos {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` y
`AtomicBool` exponen operaciones sobre valores escalares (todos implementan `Default`
y `Debug`; `AtomicPtr`, `SpinLock` y `FutexLock` también implementan
`Default`). `AtomicBool` expone `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` y `get_mut` (sin métodos
`fetch_*`); `AtomicInt` proporciona además `increment(order)` y
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit a bit (fetch_xor solo en AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monótonas (AtomicInt)
a.get_mut() -> &mut V                                   // acceso único
```

En un `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` y
`fetch_or` devuelven el valor anterior de 16 bits. La suma y la resta hacen desbordamiento cíclico
módulo 65 536. Un `compare_exchange` exitoso devuelve el valor anterior
en `Ok`. Una comparación fallida devuelve el valor observado en `Err` y deja
el contador sin cambios. Cada operación accede al contador direccionado.

Las operaciones atómicas de carga, escritura, comparación e intercambio y
lectura-modificación-escritura funcionan de manera uniforme a través de límites
de llamada tanto en registros escalares locales expuestos como en campos de
registros en el Nivel 0 y el Nivel 1, a la vez que rechazan limpiamente antes
del acceso a memoria los soportes incompatibles (encabezados de objetos
gestionados del montón, anchos escalares discordantes, direcciones retiradas de
registros expuestos, operandos no enteros y escrituras mediante préstamos de
solo lectura).

### Barrera de memoria {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // barrera de hardware independiente (mfence/lfence/sfence en x86_64;
                                       // variantes dmb en aarch64)
compiler_fence(MemoryOrder.SeqCst);    // evita únicamente el reordenamiento del compilador (importada desde core.intrinsics)
```

`core.sync` reexporta `fence(order: MemoryOrdering)` desde `core.sync.atomic`, mientras que `compiler_fence(order: MemoryOrder)` no se reexporta en `core.sync` y debe importarse explícitamente desde `core.intrinsics` (o `core.intrinsics.atomic`).

### Guía de ordenamiento {#ordering-guide}

| Ordenamiento | Cuándo usarlo |
|---|---|
| `Relaxed` | contadores, estadísticas — no se necesita ordenamiento entre hilos |
| `Acquire` | carga que debe ver escrituras `Release` previas (lado de lectura del cerrojo) |
| `Release` | almacenamiento que publica escrituras previas (lado de escritura del cerrojo) |
| `AcqRel`  | lectura-modificación-escritura que adquiere y libera a la vez |
| `SeqCst`  | orden total entre todas las operaciones `SeqCst` (el más estricto; úselo ante la duda) |

### Propiedad en heap y punteros atómicos {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` crea una ranura de dirección vacía. `Heap.new(value)` crea
un propietario para el valor asignado.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` toma una dirección esperada y una dirección
de reemplazo, ambas de tipo `&unsafe T`. Un intercambio exitoso publica la
dirección. Quien realiza la llamada debe mantener viva la asignación hasta que todos los
lectores terminen, y reclamar cada asignación entregada mediante `Heap.into_raw()`
exactamente una vez con `unsafe { Heap.from_raw(raw) }` usando su tipo de elemento original.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // informativo — explícito, no provocado por pánico
m.clear_poison()
m.is_locked() -> Bool                    // mejor esfuerzo

m.get_mut() -> LockResult<&mut T>        // préstamo único, sin cerrojo
m.into_inner() -> LockResult<T>          // consume
```

`MutexGuard<T>` implementa `Deref<Target=T>` + `DerefMut`. Su contrato
consiste en mantener el cerrojo hasta que el guardia sea destruido y liberarlo en la destrucción.

**Limitación conocida:** este contrato de tiempo de vida aún no es
confiable en ninguno de los backends. El intérprete puede reportar un mutex
desbloqueado mientras su guardia sigue en ámbito; la limpieza nativa de guardias puede fallar
al liberar el cerrojo al salir del ámbito. No dependa del siguiente patrón previsto
de salida de ámbito como garantía verificada de sincronización.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // punto de liberación previsto; véase la limitación de tiempo de vida anterior
```

### El envenenamiento es informativo en Verum {#poisoning-is-advisory-in-verum}

A diferencia de Rust, Verum NO envenena automáticamente al producirse un pánico durante la destrucción del guardia —
el lenguaje aún no expone un predicado de «desenrollado en curso». Los llamadores
que detecten un estado inconsistente mientras sostienen el guardia DEBEN invocar
`mutex.poison()` explícitamente antes de lanzar el error. Véase `core/sync/mutex.vr` y [la suite de regresión](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Múltiples lectores pueden sostener el cerrojo simultáneamente. Un escritor necesita acceso exclusivo. Una vez que un lector observa un escritor en cola, espera hasta poder adquirir un guardia sin retrasar a ese escritor. El último lector despierta a un escritor en espera. Un escritor libera el cerrojo y señala a ambas colas para que los lectores elegibles puedan avanzar juntos. La planificación determina cuánto tiempo espera un escritor individual.

Una adquisición exitosa devuelve un guardia. Una adquisición envenenada devuelve un error que contiene al guardia. Use `into_inner()` sobre el error de envenenamiento para inspeccionar o reparar el valor protegido. `try_read()` y `try_write()` devuelven `WouldBlock` cuando hay contención. [Implementación de RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — inicialización única {#once-one-time-initialisation}

`Once.call_once(f)` ejecuta un inicializador síncrono. Un llamador que llega durante la inicialización espera a que termine. Un llamador que observa un `Once` completado retorna de inmediato. `state()` informa `OnceState.New`, `InProgress`, `Done` o `Poisoned`, e `is_completed()` informa si la inicialización ha finalizado.

Si el inicializador entra en pánico, el llamador recibe el pánico y un `call_once` posterior informa que la celda está envenenada. `call_once_force` puede reclamar una celda envenenada y ejecutar un inicializador de recuperación. `try_call_once` también acepta un inicializador que devuelve `Result`. Devolver `Err(e)` pasa el error de vuelta al llamador y deja la celda disponible para otro intento.

`OnceLock<T>` almacena el valor producido por el inicializador ganador (`is_initialized()` comprueba su presencia sin tomarlo prestado). `get()` devuelve `Maybe<&T>`. Use `get_or_init(f)` para tomar prestado el valor almacenado o inicializarlo primero. El préstamo debe terminar antes de que `take(&mut self)` mueva el valor hacia afuera y deje la ranura disponible de nuevo.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` devuelve `Ok(())` cuando instala el valor. `try_get_or_set(value)` devuelve `Ok(&T)` al llamador ganador. Ambos devuelven el valor proporcionado por el llamador en `Err(value)` si la ranura ya está inicializada. `get_or_try_init(f)` deja la ranura disponible cuando el inicializador devuelve un error. Después de que un inicializador entra en pánico, `take()` exclusivo limpia el envenenamiento.

En macOS, llamadas en competencia a `set` y `try_get_or_set` pueden publicar un entero que luego cada hilo lee mediante `get()`. La compilación nativa aún puede rechazar una llamada a través de un inicializador genérico. Reenviar un registro prestado a través de un envoltorio también puede fallar cuando el llamador lee un campo. [Cobertura de tiempo de ejecución](./runtime.md#submodule-status-overview)

---

## `Semaphore` — permisos contables {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias de new(1)

sem.acquire()                            // bloquea mediante futex hasta estar disponible
sem.try_acquire() -> Bool                // no bloqueante
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // acotado a valores no negativos
sem.max_permits() -> Int
sem.add_permits(n)                       // aumenta tanto la capacidad como la disponibilidad
sem.forget_permit()                      // reduce la capacidad de forma permanente
```

`SemaphoreGuard` libera los permisos retenidos al destruirse (llame a `guard.forget()` para consumir el guardia sin devolver permisos).

### Justificación del ordenamiento para evitar despertamientos perdidos {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` usan el ordenamiento `Release` en
`waiters.fetch_add` para que el registro de quien espera se sincronice con (`synchronises-with`) la
carga `Acquire` en `release()` / `release_many()` / `add_permits()`. Con
`Relaxed`, un liberador concurrente podría leer `waiters == 0` antes de que
el incremento del hilo en espera sea visible y omitir `futex_wake`. Véase
`core/sync/semaphore.vr`.

---

## `Condvar` — variable de condición {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // incondicional — sin guarda `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Un hilo en espera toma una instantánea de una secuencia de 32 bits mientras sostiene el mutex, libera el guardia y se estaciona si la secuencia aún coincide. Cada notificación incrementa la secuencia antes de despertar a los hilos en espera. Esto también cubre a un productor que libera el mutex del predicado antes de notificar. `wait_while` comprueba el predicado bajo el mutex readquirido después de cada despertamiento.

`wait_timeout` devuelve `LockResult<(MutexGuard<T>, Bool)>`: el guardia readquirido emparejado directamente con una bandera booleana de tiempo agotado (`true` si expiró el plazo, `false` por notificación o despertamiento espurio). Una duración no positiva solicita la readquisición inmediata. Un mutex envenenado devuelve un `PoisonError<(MutexGuard<T>, Bool)>` que transporta tanto el guardia como el indicador de tiempo agotado. `core.sync.condvar` también exporta `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) y `CondvarNotifyGuard` (guardia RAII que llama a `notify_one()` o `notify_all()` al destruirse).

El intérprete compara la secuencia y registra al hilo en espera bajo un único cerrojo de cola. Despertar una dirección vacía devuelve cero. Una difusión (`notify_all`) alcanza únicamente a los hilos registrados en esa dirección. Un callback de `ThreadBuilder.spawn` que llame a `Mutex.lock` o `Condvar.notify_one` puede ser rechazado porque el compilador carece de evidencia de propiedad síncrona para el método importado. El bloqueo nativo también depende de la limpieza de guardias y de la implementación de futex del destino (seleccionando `__ulock_wait`/`__ulock_wake` de Darwin en macOS y `SYS_futex` directo en Linux mediante comprobaciones de la terna de destino). [Implementación de estacionamiento en el intérprete](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implementación nativa de futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` recibe
// lo que desee proteger. No hay un `Queue` simple en la biblioteca —
// `Deque` es la cola de doble extremo.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Productor
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Consumidor
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: frente, no parte posterior
}
```

---

## `Barrier` — punto de encuentro de N hilos {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: exactamente uno por sincronización
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // aproximado
barrier.generation() -> Int               // se incrementa en cada pasada
```

`Barrier` es reutilizable — `generation` se incrementa cada vez que han llegado los N hilos,
y la barrera se restablece para aceptar el siguiente lote.

### `Phaser` — barrera reutilizable, extensible y terminable {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // devuelve la fase actual
phaser.arrive_and_await() -> Int          // devuelve la fase que acaba de completarse
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Codificación de estado empaquetado** (véase `core/sync/barrier.vr`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bits ≈ 1070 millones de fases)
Bit  62:    terminated
Bit  63:    SIN USO (bit de signo — históricamente albergaba terminated, lo que
            corrompía silenciosamente la decodificación de fase mediante desplazamiento
            aritmético a la derecha; el indicador ahora reside en el bit 62)
```

El avance de fase bajo `register` / `arrive_and_await` concurrentes usa un bucle CAS
que DEBE preservar `TERMINATED_BIT` — perderlo cancela silenciosamente la
terminación del phaser en la siguiente llegada. Es la misma clase de pérdida de datos que la
corrección de `arrive_and_deregister`; ambas fijadas en
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barrera de cuenta regresiva de un solo uso {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implementa Debug
```

`wait_for_zero_timeout` itera sobre el predicado bajo el mutex,
recalculando `remaining_ns` frente a una fecha límite monotónica absoluta en cada
iteración. Los despertamientos espurios deben volver a comprobar el predicado en lugar de reportar
un tiempo agotado. Véase `CountDownLatch.wait_for_zero_timeout` en `core/sync/barrier.vr`.

---

## `WaitGroup` — barrera de finalización de tareas al estilo Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // bloquea hasta que counter == 0
wg.try_wait() -> Bool                     // no bloqueante
wg.destroy();                             // libera explícitamente la ranura de la tabla de manejadores
```

### Tabla de manejadores del intérprete de Nivel 0 {#tier-0-interpreter-handle-table}

El intérprete (`crates/verum_vbc/src/interpreter/waitgroup.rs`) proporciona una
tabla de manejadores segura para hilos que respalda a `WaitGroup`
(`__waitgroup_new_raw`, `__waitgroup_add_raw`, `__waitgroup_done_raw`,
`__waitgroup_wait_raw`, `__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`).
La tabla asigna manejadores frescos y monotónicamente crecientes en cada
`new()`, rastrea el contador de cada grupo bajo un `Mutex` y acota `done()` en
un contador ya vaciado en lugar de provocar un desbordamiento negativo.

### Despacho de métodos en `WaitGroup` de un solo campo {#single-field-record-add-intercept-removed}

Incluso bajo el desempaquetado de registros de un solo campo,
`WaitGroup.add(delta)` despacha a través del cuerpo de método propio de
`WaitGroup` y `__waitgroup_add_raw`, mientras que `Add.add` de `Duration`
despacha por separado mediante su cuerpo de biblioteca estándar y
`time_duration_add`.

---

## `Send` y `Sync` {#send-and-sync}

Protocolos marcadores importados de `core.base.protocols` y reexportados por
`core.sync`. `core/sync/mod.vr` proporciona implementaciones para primitivos,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` y `AtomicBool`
bajo las restricciones `T: Send` / `T: Send + Sync` apropiadas.
Los canales de paso de mensajes asíncronos residen en
[`core.async.channel`](/es/docs/stdlib/async#channels) (`Sender<T>` y
`Receiver<T>`), no en `core.sync`.

```verum
type Send is protocol {};      // los valores pueden transferirse entre hilos
type Sync is protocol {};      // &T puede compartirse entre hilos
```

### Tabla de autoderivación {#auto-derivation-table}

| Tipo | `Send` cuando | `Sync` cuando |
|---|---|---|
| primitivos (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | siempre | siempre |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (el cerrojo garantiza la exclusión) |
| `Maybe<T>` / `Result<T, E>` | todos los miembros son `Send` | todos los miembros son `Send + Sync` |
| `AtomicInt` / `AtomicBool` | siempre | siempre |

### Exclusión explícita {#opting-out}

```verum
// Excluir Sync en restricciones genéricas o implementaciones condicionales de protocolos:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Preludio {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Importa el preludio seleccionado, el paraguas completo de `core.sync` o tipos específicos exclusivos de submódulo:

```verum
mount core.sync.prelude.*;                              // tipos principales de sincronización y marcadores Send/Sync
mount core.sync.*;                                      // reexportaciones del módulo paraguas
mount core.sync.once.OnceLock;                          // exclusivo de submódulo (no está en el paraguas core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // cerrojos de bajo nivel exclusivos de submódulo
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Referencias cruzadas {#cross-references}

- **[base → Cell/RefCell](/es/docs/stdlib/base)** — equivalentes no seguros para hilos (mutación sin bloqueo).
- **[async](/es/docs/stdlib/async)** — el ejecutor que respalda a los cerrojos conscientes de asincronía.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/es/docs/stdlib/runtime)** — arranque del contexto global de ejecución (usa `Once`).
