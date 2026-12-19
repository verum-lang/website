---
sidebar_position: 2
title: sync
description: "Atómicos, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitivas de sincronización de hilos."
status: partial
status_detail: "Las API de sincronización tienen cobertura parcial de backends. El tiempo de vida de la guarda de Mutex sigue siendo incompleto en ambos backends de ejecución. OnceLock nativo admite publicar y leer un entero desde hilos en competencia en macOS. Las llamadas a inicializadores genéricos y algunos envoltorios que reenvían un registro prestado tienen soporte nativo limitado."
status_defects:
  - area: "MutexGuard"
    summary: "El intérprete puede informar que un cerrojo se liberó mientras su guarda sigue en ámbito. La limpieza nativa al salir de ámbito también es incompleta."
  - area: "Condvar"
    summary: "Un trabajador de ThreadBuilder que llame a lock o notify_one puede ser rechazado durante la comprobación de tipos. La limpieza nativa de guardas y el soporte de futex específico del destino limitan las esperas bloqueantes."
  - area: "OnceLock"
    summary: "La compilación nativa puede rechazar llamadas a través de un inicializador genérico. Un envoltorio que reenvía una referencia a un registro almacenado puede fallar cuando el invocador lee un campo."
locale: "es"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/es/docs/stdlib/sync"
---

# `core.sync` — Primitivas de sincronización {#core-sync-synchronisation-primitives}

Operaciones atómicas, tipos de bloqueo, variables de condición, barreras y
protocolos marcadores `Send`/`Sync`.

| Archivo | Contenido |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Reexportaciones de nivel superior + implementaciones de protocolos marcadores `Send`/`Sync` + `prelude` |

Todos los cerrojos de este módulo están **respaldados por futex**: la
contención aparca el hilo (o la tarea en entornos de ejecución asíncronos)
en lugar de realizar espera activa.

## Estado de los módulos {#module-status}

Cada módulo `core.sync.*` lleva un estado de conformidad explícito — el
mismo contrato que [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) y
[`core.time`](./time.md#module-status). La fila de estado es la tabla de
verdad sobre la API pública del módulo ejercitada por
`core-tests/sync/<module>/` para el intérprete (Nivel 0) y la compilación
nativa AOT (Nivel 1). Lee la cobertura de cada fila junto con las
limitaciones de backend que aparecen más abajo; un resultado en el
intérprete no garantiza paridad nativa. Los nombres de estado siguen la
[convención compartida](./status-convention.md#status-keywords).

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 unitarias + 14 de propiedades + 10 de regresión. Disjunción por pares de las 5 variantes de MemoryOrdering + inyectividad de token canónico de `name()` + leyes de Eq. Ida y vuelta monohilo load/store/fetch_add de AtomicInt/AtomicBool en la suite de regresión. Contención atómica en vivo diferida a vcs/specs/L2-standard/sync/atomic/. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — la construcción y las comprobaciones de estado envenenado no establecen el tiempo de vida de la guarda. Véanse las limitaciones de backend más abajo. |
| `rwlock.vr` | **partial** | La fuente define preferencia de escritores, recuperación de envenenamiento y colas de espera separadas. La transferencia concurrente de guardas aún necesita validación de extremo a extremo en tiempo de ejecución. [Auditoría de RwLock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 unitarias + 8 de propiedades + 4 de regresión. Ciclo secuencial completo de try_acquire / release / try_acquire_many / release_many. Incremento dual de add_permits (capacidad Y disponibilidad) + reducción asimétrica de forget_permit + binary() ≡ new(1) fijado en regresión. Contención en vivo en L2. |
| `condvar.vr` | **partial** | La API pública admite esperas con predicado, tiempos de espera límite y recuperación de guardas. La entrega bloqueante tiene limitaciones en el intérprete y en nativo descritas más abajo. [Variable de condición](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 unitarias + 8 de propiedades + 8 de regresión, de las cuales 15 están marcadas con @ignore (auditoría § 3.1 secundaria — la misma brecha de símbolos FFI futex en Nivel 0; Phaser.register/terminate y CountDownLatch.count_down hasta cero tocan futex_wait/wake). Ruta activa (Barrier.new + accesores + forma de BarrierWaitResult + Default + Phaser.new + accesores atómicos + CountDownLatch.new + ruta rápida inmediata con contador en cero) todas en VERDE. Punto de encuentro multihilo en vivo + rutas futex en L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 unitarias + 7 de propiedades + 4 de regresión. **§A cerrado en esta ronda**: la tabla de manejadores del intérprete Nivel 0 en `crates/verum_vbc/src/interpreter/waitgroup.rs` sustituye a los stubs inertes sin operación. **§B cerrado en esta ronda**: eliminado el interceptor `"add"` con sesgo hacia Duration sobre receptores Int en `method_dispatch.rs:4059` — se disparaba para cualquier receptor de registro de un solo campo desencajonado. wait()+done() concurrente en vivo en L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 unitarias + 11 de propiedades + 6 de regresión. Matriz de disjunción por pares de las 4 variantes de OnceState + tokens canónicos de `name()` ("New" / "InProgress" / "Done" / "Poisoned") + reflexividad / desigualdad de Eq. Once.call_once / call_once_force multihilo en vivo en L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 unitarias + 8 de regresión. Resolución de reexportaciones de nivel superior + equivalencia directa de submódulos (Mutex / RwLock / MemoryOrdering / OnceState se resuelven todos de forma idéntica mediante las rutas `core.sync.X` y `core.sync.<sub>.X`) + resolución del preludio curado (Mutex / MutexGuard / RwLock / AtomicInt / AtomicBool / Send / Sync). |

La tabla de estado es la verdad en tiempo de ejecución, no la anotación
`lifecycle` del archivo: `lifecycle: Lifecycle.Theorem("v0.1")` es el
ciclo de vida de *especificación* (lo que promete el contrato); la tabla
anterior es el ciclo de vida de *implementación* (lo que entrega
actualmente el entorno de ejecución). Cuando ambos divergen, la tabla es la
fuente de verdad para quienes invocan el módulo.

---

## Atómicos {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias para contextos atómicos
```

`MemoryOrdering` implementa `name() -> Text` + `Display` + `Debug` + `Eq`
— útil para aserciones en máquinas de estados:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Tipos enteros atómicos {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` y
`AtomicBool` exponen operaciones sobre valores escalares. Las operaciones
disponibles dependen del tipo de valor.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit a bit
a.fetch_max(value, order) / fetch_min                   // monótono
a.get_mut() -> &mut V                                   // acceso único
a.into_inner() -> V                                     // consume
```

En un `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` y
`fetch_or` devuelven el valor de 16 bits anterior. La suma y la resta hacen
desbordamiento modular módulo 65 536. Un `compare_exchange` exitoso devuelve
el valor anterior en `Ok`. Una comparación fallida devuelve el valor observado
en `Err` y deja el contador sin cambios. Cada operación accede al contador
direccionado.

### Barrera de memoria {#memory-fence}

```verum
fence(order)              // barrera independiente (mfence/lfence/sfence en x86_64;
                          // variantes dmb en aarch64)
compiler_fence(order)     // impide únicamente el reordenamiento del compilador
```

### Guía de ordenación {#ordering-guide}

| Ordenación | Cuándo usarla |
|---|---|
| `Relaxed` | contadores, estadísticas — no se necesita ordenación entre hilos |
| `Acquire` | carga que debe ver escrituras `Release` previas (lado de lectura del cerrojo) |
| `Release` | escritura que publica escrituras previas (lado de escritura del cerrojo) |
| `AcqRel`  | lectura-modificación-escritura que adquiere y libera a la vez |
| `SeqCst`  | orden total entre todas las operaciones `SeqCst` (la más fuerte; úsala en caso de duda) |

### Propiedad del montículo y punteros atómicos {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` crea una ranura de dirección vacía. `Heap.new(value)`
crea un propietario para el valor asignado.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` toma una dirección esperada y una dirección de
reemplazo, ambas de tipo `&unsafe T`. Un intercambio exitoso publica la
dirección. Quien invoca debe mantener viva la asignación hasta que terminen
todos los lectores. Reclamar una asignación mediante `Heap.from_raw(raw)`
puede fallar en el intérprete con una desreferencia nula en
`AllocationHeader.load_generation`, incluso cuando `raw` proviene
directamente de `Heap.new(42).into_raw()`.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // informativo — explícito (no impulsado por pánico; véase auditoría §3.2)
m.clear_poison()
m.is_locked() -> Bool                    // mejor esfuerzo

m.get_mut() -> LockResult<&mut T>        // préstamo único, sin cerrojo
m.into_inner() -> LockResult<T>          // consume
```

`MutexGuard<T>` implementa `Deref<Target=T>` + `DerefMut`. Su contrato
consiste en mantener el cerrojo hasta que la guarda se destruya y liberarlo
al destruirse.

**Limitación conocida:** este contrato de tiempo de vida todavía no es fiable
en ninguno de los dos backends. El intérprete puede informar de un mutex
desbloqueado mientras su guarda sigue en ámbito; la limpieza nativa de
guardas puede fallar al liberar el cerrojo al salir de ámbito. No dependas
del siguiente patrón previsto de salida de ámbito como garantía verificada de
sincronización.

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // punto de liberación previsto; véase la limitación de tiempo de vida arriba
```

### El envenenamiento es informativo en Verum {#poisoning-is-advisory-in-verum}

A diferencia de Rust, Verum NO envenena automáticamente ante un pánico
durante la destrucción de una guarda — el lenguaje aún no expone un predicado
de «desenrollado en curso». Quienes detecten un estado inconsistente mientras
mantienen la guarda DEBEN invocar `mutex.poison()` explícitamente antes de
lanzar el error. Documentado en `core/sync/mutex.vr:91-104`; fijado en
[la suite de regresión](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Múltiples lectores pueden mantener el cerrojo conjuntamente. Un escritor
necesita acceso exclusivo. Una vez que un lector observa un escritor en
cola, espera hasta poder adquirir una guarda sin retrasar a ese escritor. El
último lector despierta a un escritor en espera. Un escritor libera el cerrojo
y señala ambas colas para que los lectores elegibles puedan avanzar juntos.
La planificación determina cuánto espera un escritor individual.

Una adquisición exitosa devuelve una guarda. Una adquisición envenenada
devuelve un error que contiene la guarda. Usa `into_inner()` sobre el error
de envenenamiento para inspeccionar o reparar el valor protegido.
`try_read()` y `try_write()` devuelven `WouldBlock` cuando hay contención.
[Implementación de RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — inicialización única {#once-one-time-initialisation}

`Once.call_once(f)` ejecuta un inicializador síncrono. Un invocador que
llega durante la inicialización espera a que termine. Un invocador que ve un
`Once` completado retorna inmediatamente. `state()` informa `OnceState.New`,
`InProgress`, `Done` o `Poisoned`.

Si el inicializador entra en pánico, el invocador recibe el pánico y un
`call_once` posterior informa que la celda está envenenada.
`call_once_force` puede reclamar una celda envenenada y ejecutar un
inicializador de recuperación. `try_call_once` también acepta un
inicializador que devuelva `Result`. Devolver `Err(e)` propaga el error al
invocador y deja la celda disponible para otro intento.

`OnceLock<T>` almacena el valor producido por el inicializador ganador.
`get()` devuelve `Maybe<&T>`. Usa `get_or_init(f)` para tomar prestado el
valor almacenado o inicializarlo primero. El préstamo debe terminar antes de
que `take(&mut self)` extraiga el valor y vuelva a dejar disponible la
ranura.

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

`set(value)` devuelve `Ok(())` cuando instala el valor.
`try_get_or_set(value)` devuelve `Ok(&T)` al invocador ganador. Ambos
devuelven el valor suministrado por el invocador dentro de `Err(value)` si
la ranura ya está inicializada. `get_or_try_init(f)` deja la ranura
disponible cuando el inicializador devuelve un error. Tras un pánico del
inicializador, un `take()` exclusivo limpia el envenenamiento.

En macOS, llamadas en competencia a `set` y `try_get_or_set` pueden publicar
un entero que cada hilo lee luego mediante `get()`. La compilación nativa
aún puede rechazar una llamada a través de un inicializador genérico.
Reenviar un registro prestado mediante un envoltorio también puede fallar
cuando el invocador lee un campo. [Cobertura del entorno de
ejecución](./runtime.md#submodule-status-overview)

---

## `Semaphore` — permisos contables {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias para new(1)

sem.acquire()                            // bloquea mediante futex hasta estar disponible
sem.try_acquire() -> Bool                // no bloqueante
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // acotado a no negativo
sem.max_permits() -> Int
sem.add_permits(n)                       // aumenta capacidad Y disponibilidad
sem.forget_permit()                      // reduce la capacidad permanentemente
```

`SemaphoreGuard` libera los permisos retenidos al destruirse.

### Justificación de ordenación para evitar despertares perdidos {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` usan ordenación `Release` en
`waiters.fetch_add` para que el registro del hilo en espera se sincronice-con
la carga `Acquire` en `release()` / `release_many()` / `add_permits()`. Con
`Relaxed`, un liberador concurrente podría leer `waiters == 0` antes de que
el incremento del hilo en espera sea visible y omitir `futex_wake`. Véase
`core/sync/semaphore.vr:78-87`.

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

Un hilo en espera toma una instantánea de una secuencia de 32 bits mientras
mantiene el mutex, libera la guarda y se aparca si la secuencia sigue
coincidiendo. Cada notificación incrementa la secuencia antes de despertar a
los hilos en espera. Esto cubre también a un productor que libera el mutex
del predicado antes de notificar. `wait_while` comprueba el predicado bajo
el mutex readquirido después de cada despertar.

`wait_timeout` devuelve la guarda readquirida y un indicador de tiempo
agotado. Una duración no positiva solicita la readquisición inmediata. Un
mutex envenenado devuelve un `PoisonError` que transporta la guarda y el
indicador de tiempo agotado.

El intérprete compara la secuencia y registra el hilo en espera bajo un único
cerrojo de cola. Despertar una dirección vacía devuelve cero. Una difusión
llega solo a los hilos registrados en esa dirección. Una retrollamada de
`ThreadBuilder.spawn` que llame a `Mutex.lock` o `Condvar.notify_one` puede
ser rechazada porque el compilador carece de evidencia de propiedad síncrona
para el método importado. El bloqueo nativo también depende de la limpieza
de guardas y de la implementación de futex del destino. El emisor nativo de
futex genera operaciones de Darwin sin seleccionar el SO de destino.
[Implementación de aparcamiento del
intérprete](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
· [Implementación nativa de
futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` toma
// cualquier valor que quieras proteger. No hay un `Queue` simple en la biblioteca —
// `Deque` es la cola de doble extremo.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Productor
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Consumidor
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: frente, no fondo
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

`Barrier` es reutilizable — `generation` se incrementa cada vez que llegan
los N hilos y la barrera se reinicia para aceptar el siguiente lote.

### `Phaser` — barrera reutilizable, ampliable y terminable {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // devuelve la fase actual
phaser.arrive_and_await() -> Int          // devuelve la fase que acaba de completarse
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Codificación de estado empaquetado** (véase `core/sync/barrier.vr:262-298`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bits = ~1.07 mil millones de fases)
Bit  62:    terminated
Bit  63:    SIN USO (bit de signo — históricamente albergó terminated, lo que
            corrompía silenciosamente la decodificación de fase mediante
            desplazamiento aritmético a la derecha; la bandera ahora reside en el bit 62)
```

El avance de fase bajo `register` / `arrive_and_await` concurrentes utiliza
un bucle CAS que DEBE preservar `TERMINATED_BIT` — perderlo desterminaría
silenciosamente el `Phaser` en la siguiente llegada. Misma clase de pérdida
de datos que la corrección de `arrive_and_deregister`; ambos fijados en
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barrera de cuenta regresiva de un solo uso {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` itera sobre el predicado bajo el mutex, recalculando
`remaining_ns` frente a una fecha límite monotónica absoluta en cada
iteración. Los despertares espurios deben volver a comprobar el predicado en
lugar de informar de un tiempo agotado. Véase
`core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — barrera de finalización de tareas al estilo Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // bloquea hasta que el contador == 0
wg.try_wait() -> Bool                     // no bloqueante
```

### Tabla de manejadores del intérprete de Nivel 0 {#tier-0-interpreter-handle-table}

El intérprete en `crates/verum_vbc/src/interpreter/waitgroup.rs` proporciona
una tabla de manejadores real y segura para hilos para `WaitGroup`. Antes de
la corrección, los intrínsecos (`__waitgroup_new_raw`, `__waitgroup_add_raw`,
`__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`) eran stubs inertes
sin operación que siempre devolvían 0/1 — toda prueba de conformidad pasaba
silenciosamente frente al estado de contador erróneo (`try_wait` devolvía
true incluso en un grupo no vaciado). La tabla de manejadores asigna
manejadores nuevos y monótonamente crecientes en cada `new()`, realiza el
seguimiento de un contador por `WaitGroup` bajo un `Mutex` y acota `done()`
cuando el contador está agotado (en lugar de provocar subdesbordamiento).

### Eliminado el interceptor `"add"` de registros de un solo campo {#single-field-record-add-intercept-removed}

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
contenía un interceptor `"add"` con sesgo hacia `Duration` que se disparaba
para cualquier receptor `is_int()` y calculaba `v + other`. Combinado con
la optimización de desencajonado de registros de un solo campo de Verum,
esto hacía que `WaitGroup { handle: Int }.add(delta)` descartara
silenciosamente la llamada al intrínseco subyacente `__waitgroup_add_raw` y
devolviera un simple `handle + delta` en su lugar — corrompiendo toda prueba
de conformidad que esperaba un incremento del contador. El interceptor ha
sido eliminado; `Add.add` de `Duration` sigue despachándose mediante su
cuerpo en el lado de Verum + el intrínseco `time_duration_add`. Misma
superficie de defecto que la
[auditoría de desencajonado de registros de Duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` y `Sync` {#send-and-sync}

Protocolos marcadores importados de `core.base.protocols`. Derivados
automáticamente para primitivas, `Heap<T>`, `Shared<T>`, `List<T>`,
`Map<K,V>`, `Set<T>`, `Channel<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T,E>`,
`AtomicInt`, `AtomicBool` bajo las restricciones `T: Send` / `T: Send + Sync`
apropiadas.

```verum
type Send is protocol {};      // los valores pueden transferirse entre hilos
type Sync is protocol {};      // &T puede compartirse entre hilos
```

### Tabla de derivación automática {#auto-derivation-table}

| Tipo | `Send` cuando | `Sync` cuando |
|---|---|---|
| primitivas (Int / Float / Bool / Byte / Char / Text) | siempre | siempre |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (el cerrojo garantiza exclusión) |
| `Maybe<T>` / `Result<T, E>` | todos los miembros Send | todos los miembros Send + Sync |
| `AtomicInt` / `AtomicBool` | siempre | siempre |

### Exclusión explícita {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // en una restricción genérica
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Preludio {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

Añádelo a tu archivo con:

```verum
mount core.sync.*;              // sin submódulo `prelude` — `mod.vr`
                                // reexporta 35 nombres directamente
```

---

## Referencias cruzadas {#cross-references}

- **[base → Cell/RefCell](/es/docs/stdlib/base)** — equivalentes no seguros para hilos (mutación sin cerrojo).
- **[async](/es/docs/stdlib/async)** — el ejecutor que respalda los cerrojos conscientes de asincronía.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/es/docs/stdlib/runtime)** — arranque del contexto global del entorno de ejecución (usa `Once`).
