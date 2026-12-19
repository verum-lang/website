---
sidebar_position: 3
title: sys
description: "Arranque del núcleo V-LLSI: llamadas al sistema directas, motor de E/S y abstracciones de plataforma."
status: partial
locale: "es"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/es/docs/stdlib/sys"
---

# `core.sys` — Arranque del núcleo V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` es la interfaz de sistema operativo de más bajo nivel utilizada por módulos de nivel superior como `io`, `net`, `async` y `mem`.

**V-LLSI** = *Verum Low-Level System Interface* (interfaz de sistema de bajo nivel de Verum). Sus fronteras de tiempo de ejecución AOT generado son:

- **Linux**: instrucciones `syscall` directas mediante `syscall6`.
- **macOS**: ABI estable de Apple mediante `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: asignador en pila, sin llamadas al sistema, resguardos (*stubs*) para async.

Estos son requisitos para el código generado, no una afirmación de que todas las rutas AOT actuales ya cumplan con ellos. El intérprete anfitrión puede usar libc o bibliotecas del sistema, sujeto a la portabilidad de la CLI y a una semántica de API coherente. Consulta [el estado sin libc de AOT y la frontera de compatibilidad del anfitrión](/es/docs/architecture/no-libc-architecture).

La mayor parte del código de usuario nunca importa `sys` directamente. Esta página está dirigida a autores de entornos de ejecución, desarrolladores de controladores e ingenieros de núcleo.

| Área | Archivos |
|---|---|
| Tipos comunes | `common.vr` |
| Enlaces de llamadas al sistema sin procesar | `core/intrinsics/runtime/os.vr` (ubicación canónica posterior a la migración; `core/sys/raw.vr` ya no existe). |
| Operaciones envueltas | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (cada uno monta los intrínsecos sin procesar desde `core.intrinsics.runtime.os.{...}`). |
| Abstracción de E/S | `io_engine.vr` |
| Inicialización | `init.vr` |
| Señales | `signal.vr` |
| Control de hardware | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bloqueo de archivos por rango de bytes | `locking/mod.vr` (`LockHandle` afín RAII) |
| Persistencia resistente a fallos | `durability.vr` (`full_fsync`, `sync_directory`) |
| Entornos de ejecución alternativos | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (cargador de mapas y programas eBPF). Admite tanto x86_64 como aarch64: los números de llamadas al sistema específicos de la arquitectura residen en `arch.vr` y son reexportados por `syscall.vr`; las llamadas heredadas exclusivas de x86_64 (`open`, `stat`, `mkdir`, …) están protegidas tras `@cfg(target_arch="x86_64")`, con las variantes portables `*at` (`openat`, `newfstatat`, `mkdirat`, …) disponibles en ambas. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Cobertura por plataforma {#platform-coverage}

`core.sys` es la capa más baja de la biblioteca: envoltorios delgados sobre el sistema operativo, condicionados por plataforma. Lo que está disponible depende de la plataforma para la que compiles, y la brecha entre plataformas es lo suficientemente amplia como para tenerla en cuenta al planificar.

:::caution{title="La cobertura es específica del módulo y del destino"}

La siguiente tabla resume auditorías de módulos registradas; no es una revalidación multiplataforma reciente. Lee cada fila junto con la página de su módulo y la auditoría enlazada. Un conjunto de pruebas que pasa en el intérprete no demuestra compatibilidad nativa ni en Windows. En particular:

* La capa de archivos de Windows está incompleta. Por ejemplo, `core.io.file` selecciona las constantes de posición de archivo de Windows, pero sigue dependiendo de operaciones de archivo que carecen de implementación en Windows. Windows dispone de un iterador de directorios y enlaces de rutas anchas (*wide paths*). Su comportamiento en tiempo de ejecución en Windows sigue sin verificarse. Consulta [E/S de archivos](./io.md) para más detalles.
* Varias superficies de `core.sys` solo son accesibles a través del intérprete; la ruta de compilación anticipada (AOT) para programas que montan un submódulo de la biblioteca estándar es una cuestión aparte que esta página no responde.

:::

## Tipos comunes {#common-types}

`OSError` expone datos sin procesar de fallos de la plataforma a través de sus campos públicos `code` y `message`. `OSError.from_code(code)` construye un error a partir de un código nativo; `OSError.new(code, message)` conserva un mensaje de diagnóstico proporcionado. `kind()` devuelve una categoría `OSErrorKind` para el destino de compilación. El tipo de categoría está disponible desde `core.sys.error` y `core.sys.common`.

La clasificación utiliza constantes `errno` de Linux, `errno` de macOS o `WinError` de Windows, incluidos los errores de Winsock en el dominio de Windows. Enteros iguales de distintos sistemas no tienen por qué significar el mismo fallo. `would_block()` e `interrupted()` utilizan esta clasificación específica del destino. Los códigos no reconocidos, y los destinos sin una tabla de clasificación declarada, producen `OSErrorKind.Unknown`; el código `Int` original y el mensaje siguen disponibles. El texto de diagnóstico no determina la categoría.

| Tipo | Significado |
|------|---------|
| `OSError` | `code: Int` nativo y `message: Text`, con clasificación portable mediante `kind()`. |
| `FileDesc` | Tipo distinto que envuelve un descriptor de archivo `Int`. |
| `IOVec` | Una dirección de búfer de bytes y longitud para E/S vectorizada. |
| `PageSize` | Alias de `USize`. |
| `MemProt` | Permisos de lectura, escritura y ejecución. Usa `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` o `READ_WRITE_EXEC` sobre `MemProt`. |
| `MapFlags` | Banderas de compartición y ubicación. `MapFlags.PRIVATE_ANON` crea un mapeo anónimo privado. `MapFlags.SHARED` comparte un mapeo respaldado por archivo. |

### Constantes {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // o 16384 en aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Auxiliares multiplataforma de archivos y aleatoriedad — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Envoltorios de llamadas al sistema agnósticos de la plataforma que despachan a `sys.linux` / `sys.darwin` / `sys.windows` bajo una única firma. Esta es la interfaz que realmente llaman los módulos de la biblioteca estándar en Verum puro (`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// E/S de archivos — todas posicionales, no alteran el desplazamiento del fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadatos de archivos
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilidad
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC en macOS, fdatasync en Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Bloqueos consultivos por rango de bytes (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aleatoriedad criptográfica — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Todos los envoltorios llevan `IntrinsicHint.RequiresPermission`; la comprobación de capacidades es responsabilidad del llamador (normalmente mediante `sys.permissions`). Los errores son **`OSError` tipados** con el `errno` sin procesar más un mensaje localizado.

## Alineación de página {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Memoria del SO {#os-memory}

`mmap` / `VirtualAlloc` directos (omitiendo CBGR):

```verum
unsafe fn os_alloc(size: Int) -> Int                           // devuelve dirección virtual
unsafe fn os_free(addr: Int, size: Int)
unsafe fn os_alloc_aligned(size: Int, align: Int) -> Int
unsafe fn os_alloc_huge(size: Int, huge_page_size: Int) -> Int
unsafe fn os_protect(addr: Int, size: Int, prot: MemProt)
unsafe fn os_advise(addr: Int, size: Int, advice: MemAdvice)   // madvise
```

```verum
type MemAdvice is
    | Normal | Random | Sequential
    | WillNeed | DontNeed
    | Free | Remove | DontFork
    | HugePage | NoHugePage;
```

Estas funciones respaldan al asignador de segmentos en `mem`.

---

## Hilos {#threads}

```verum
fn get_thread_id() -> Int                          // TID nativo del SO
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS (almacenamiento local de hilo) {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // base del TCB
unsafe fn tls_slot_get(slot: Int) -> Maybe<Int>
unsafe fn tls_slot_set(slot: Int, value: Int)
unsafe fn tls_slot_clear(slot: Int)
unsafe fn tls_slot_has(slot: Int) -> Bool

unsafe fn tls_frame_push() -> Result<(), ContextError>
unsafe fn tls_frame_pop() -> Result<(), ContextError>

unsafe fn tls_read_ptr<T>(slot: Int) -> *const T
unsafe fn tls_write_ptr<T>(slot: Int, value: *const T)
unsafe fn tls_read_i32(slot: Int) -> Int32
unsafe fn tls_write_i32(slot: Int, value: Int32)
unsafe fn tls_read_usize(slot: Int) -> USize
unsafe fn tls_write_usize(slot: Int, value: USize)
```

---

## Sistema de contextos (almacenamiento V-LLSI) {#context-system-v-llsi-storage}

El sistema dinámico `using` / `provide` almacena su pila en ranuras TLS.

```verum
type ContextError is
    | StackOverflow
    | StackUnderflow
    | SlotOccupied
    | SlotEmpty
    | InvalidSlot;

fn ctx_get(slot: Int) -> Maybe<Int>;
fn ctx_get_mut(slot: Int) -> Maybe<&mut Int>;
fn ctx_set(slot: Int, value: Int);
fn ctx_has(slot: Int) -> Bool;
fn ctx_clear(slot: Int);
fn ctx_push_frame() -> Result<(), ContextError>;
fn ctx_pop_frame() -> Result<(), ContextError>;
```

El código de usuario interactúa con esto mediante `provide` / `using`; consulta [Lenguaje → sistema de contextos](/es/docs/language/context-system).

### `core.sys.context_ops` — superficie sin procesar de TLS + DI de V-LLSI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Los envoltorios delgados de `core.sys.context_ops` se sitúan una capa por debajo de la API tipada `ctx_*` anterior. Toman una ranura o `type_id` indexados por un `Int` sin procesar y los pasan directamente al intrínseco subyacente del intérprete o AOT. Usa esta superficie únicamente desde código de implementación del entorno de ejecución; el código de usuario debe recurrir en su lugar a la familia tipada `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // límite de arena por hilo de V-LLSI

public fn tls_get(slot: Int) -> Int                    // leer ranura TLS
public fn tls_set(slot: Int, value: Int)               // escribir ranura TLS

public fn context_provide(type_id: Int, value: Int)    // apilar valor DI
public fn context_get(type_id: Int) -> Int             // provide más reciente para type_id
public fn context_end(type_id: Int)                    // desapilar el provide más reciente

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // desapilar cima (Nivel 1 invoca callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // truncar pila hasta depth
```

#### Contrato de Nivel 0 frente a Nivel 1 {#tier-0-vs-tier-1-contract}

| Operación | Nivel 0 (intérprete) | Nivel 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | ida y vuelta mediante `state.context_stack` | ida y vuelta mediante TCB por hilo |
| `context_provide` / `context_get` / `context_end` | ida y vuelta mediante `state.context_stack` | ida y vuelta mediante TCB por hilo |
| `defer_register` / `defer_run_to` / `defer_depth` | mantiene la pila `(fn_id, arg)` — seguimiento preciso de profundidad | mantiene la pila + despacho de callback de limpieza |
| `defer_execute` (invocación de callback) | **no se invoca** — el intérprete no puede sintetizar despacho indirecto `fn(Int) -> Int` | se invoca mediante la maquinaria de marcos de llamada |

El cableado del intérprete se cerró en esta rama; antes de la corrección, cada intrínseco sin procesar anterior devolvía constantemente 0/nil, dejando la arena de contextos V-LLSI completamente inerte bajo Nivel 0. Consulta `core-tests/sys/context_ops/audit.md` para el informe de conformidad.

---

## Tipos de valor — `sys.io_engine` {#value-types-sys-ioengine}

Tipos de valor con tipos de refinamiento utilizados por el protocolo del motor de E/S que sigue.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // siempre no negativo
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Constructores y descriptores de acceso de `EngineDuration` {#engineduration-constructors-and-accessors}

| Constructor | Devuelve |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 años) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (límite de 1 año) |

| Descriptor de acceso | Devuelve |
|---|---|
| `d.as_nanos()` | `d.0` (identidad) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | limita en `EngineDuration.MAX` |
| `d.saturating_sub(other)` | fija mínimo en `EngineDuration.ZERO` |
| `d.to_timespec()` | proyección POSIX `timespec` |

### Predicados de `Fd` {#fd-predicates}

| Método | Semántica |
|---|---|
| `Fd.INVALID` | centinela `Fd(-1)` |
| `f.as_raw()` | descriptor de acceso `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (entra en pánico si no es válido) |

### Descriptores estándar {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Motor de E/S {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // impl por defecto sobre `wait`
    fn wait(&mut self, results: &mut [CompletionResult],
            min_complete: UInt32, timeout: Maybe<EngineDuration>)
        -> Result<Int{>= 0}, EngineIoError>;
    fn wake(&self) -> Result<(), EngineIoError>;
    fn flush(&mut self) -> Result<(), EngineIoError>;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

type CompletionOp is
    | Read  { fd: ValidFd, buf: &mut [Byte], offset: Int64{>= -1} }
    | Write { fd: ValidFd, buf: &[Byte], offset: Int64{>= -1} }
    | ReadV { fd: ValidFd, iovecs: &[IOVec] }
    | WriteV { fd: ValidFd, iovecs: &[IOVec] }
    | Accept { fd: ValidFd, addr: &mut RawSocketAddr }
    | Connect { fd: ValidFd, addr: &RawSocketAddr }
    | Recv { fd: ValidFd, buf: &mut [Byte], flags: Int32 }
    | Send { fd: ValidFd, buf: &[Byte], flags: Int32 }
    | RecvMsg { fd: ValidFd, msg: &mut MsgHdr, flags: Int32 }
    | SendMsg { fd: ValidFd, msg: &MsgHdr, flags: Int32 }
    | Close { fd: Fd }              // Fd, no ValidFd — puede estar ya cerrado
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // el propio token del llamador, devuelto en eco
    result: Int32,                  // negativo = errno
    flags: UInt32,
};

implement CompletionResult {
    pure fn success(user_data: UInt64, bytes: BytesTransferred) -> CompletionResult;
    pure fn error(user_data: UInt64, errno: ErrnoCode) -> CompletionResult;
    pure fn is_success(&self) -> Bool;
    pure fn is_error(&self) -> Bool;
    pure fn user_data(&self) -> UInt64;
}

type BytesTransferred is UInt32;
type ErrnoCode is Int32 { > 0 };    // refinado: un errno nunca es <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Usa `submit_one(op, user_data)` para transferir una operación a un controlador. Para un lote, `submit(ops)` toma prestado un corte (*slice*) mutable de operaciones y sus etiquetas de finalización. `OpBatch.submit_to` necesita un lote mutable. Su método `as_slice()` proporciona acceso de solo lectura para inspección.

El controlador procesa el lote en orden. Un recuento exitoso identifica el prefijo aceptado. Si la primera operación falla, el controlador devuelve un error. Mantén vivo cada búfer aceptado hasta que su operación finalice o se confirme la cancelación. Mantén exclusivos los búferes escribibles durante todo ese intervalo. El préstamo mutable en el momento del envío por sí solo no garantiza el tiempo de vida de una operación pendiente.

`op_timeout(ts)` toma su `TimeSpec` de dos campos por valor.

En Darwin, dos operaciones nulas (*no-op*) pueden llevar la misma etiqueta de 64 bits. Cada una produce una finalización separada de cero bytes, y `user_data()` devuelve la etiqueta original. La misma espera puede recoger un resultado inmediato y un evento de temporizador del núcleo. La finalización genérica de lectura y escritura en Darwin sigue utilizando notificaciones de disponibilidad (*readiness*). Usa las APIs de lectura y escritura de descriptor cuando necesites los bytes transferidos.

`create_io_engine` toma una profundidad de cola y devuelve `some E: IOEngine`.

Selección por plataforma:

- **Linux**: `IoUringDriver` (alternativa: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` y `op_write(fd, buffer, offset)` preservan el desplazamiento de bytes con signo. Pasa `-1` para avanzar desde la posición actual del archivo, `0` para empezar al principio o un desplazamiento positivo para E/S posicional. Ambos constructores rechazan desplazamientos menores que `-1`.

En macOS, `KqueueDriver.add_read_oneshot(fd, token)` registra una notificación de disponibilidad. `add_timer(id, milliseconds, token, oneshot)` registra un temporizador. `poll(0)` regresa de inmediato, un tiempo de espera positivo se mide en milisegundos y un tiempo de espera negativo espera indefinidamente. Lee `get_event(i)` para índices por debajo del recuento devuelto. La finalización lleva el token original de 64 bits. `close()` libera el descriptor y eliminar (*drop*) un controlador activo también lo cierra. Un descriptor legible sigue requiriendo una lectura para transferir sus bytes.

`create_io_engine` convierte los fallos de inicialización del backend en `EngineIoError`. Usa `EngineIoError.from_os(error)` para un `OSError`, o `EngineIoError.from_os_code(code)` para un código `Int` nativo del destino de compilación. Ninguna de las dos conversiones estrecha el código a `Int32`.

Las categorías conocidas siguen estando estructuradas; los errores sin una categoría portable conservan su código de SO y mensaje de diagnóstico en `Other`. Linux intenta epoll cuando falla la inicialización de io_uring y devuelve el error de epoll si esa alternativa también falla. La factoría no conserva ambos fallos.

Estos conversores interpretan códigos `errno` o `WinError`, no valores `NTSTATUS`. La ruta de finalización IOCP de Windows aún necesita una traducción correcta de `NTSTATUS` y recuentos de bytes de finalización de ancho completo; el soporte de clasificación portable de errores no demuestra la corrección de ese backend de finalización.

---

## Monitor del sistema de archivos — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Supervisión nativa del sistema de archivos basada en eventos sobre la facilidad del núcleo de cada plataforma:

| Plataforma | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` llamadas al sistema directas) |
| Windows | `ReadDirectoryChangesW` (solapado + WaitForMultipleObjects) |

Latencia inferior al milisegundo, impulsada por el núcleo; sin sobrecarga de sondeo (*polling*).

```verum
public type FsEventKind is
    | Created
    | Modified
    | Deleted
    | Renamed
    | AttribChanged;

public type FsEvent is {
    path: Text,
    kind: FsEventKind,
}

@must_consume
public type FsWatcher is { inner: FsWatcherImpl };

implement FsWatcher {
    /// Abre un nuevo monitor. `Err` cuando el backend nativo no está
    /// disponible o no pudo inicializarse.
    public fn new() -> Result<FsWatcher, Text>;

    /// Añade una ruta al conjunto vigilado. La misma ruta puede añadirse
    /// más de una vez; los eventos se disparan una vez por registro.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Elimina una vigilancia añadida previamente. Eliminar una ruta que
    /// nunca fue añadida devuelve `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Espera al siguiente evento o eventos. Una LISTA VACÍA significa que
    /// expiró el tiempo de espera, no un error. Tiempo en milisegundos; `-1`
    /// bloquea indefinidamente.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

No hay `.watch()`, ni `.recv()`, ni `.recv_with_timeout()`: el conjunto vigilado se gestiona con `add`/`remove` y los eventos se vacían mediante `wait`, que devuelve una LISTA porque una sola activación del núcleo puede traer varios. Una espera acotada es `wait(ms)`; una bloqueante es `wait(-1)`.

:::caution{title="Aún no se ejecuta en el Nivel 0"}
`FsWatcher.new()` entra en pánico bajo el intérprete antes de que intervenga ninguna actividad del sistema de archivos:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Los tipos funcionan bien (`FsEventKind` y `FsEvent` se construyen, se emparejan y realizan ida y vuelta) y también el resto de la capa `sys` a su alrededor, lo que hace que el fallo sea fácil de pasar por alto: leer y escribir archivos mediante `io.file` funciona en el mismo programa. La firma anterior es la que declara `core/` y es contra la que compila una compilación AOT; trata el comportamiento en tiempo de ejecución como no verificado hasta que desaparezca este aviso.
:::

---

## Bloqueos de archivos por rango de bytes — `sys.locking` {#byte-range-file-locks-sys-locking}

Envoltorio tipado de alto nivel alrededor de las primitivas por plataforma `fcntl` / `LockFileEx` en `sys.common`. La superficie orientada al usuario expresa el ciclo de vida mediante un `LockHandle` afín que consume su receptor en `.unlock()` — liberar sin desbloqueo explícito también es seguro (gestionado por `Drop`).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "desde start hasta EOF"
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

El protocolo de bloqueo de 5 estados de SQLite (`SHARED` / `RESERVED` / `PENDING` / `EXCLUSIVE`) está construido sobre estas primitivas en `core.database.sqlite.native.l0_vfs.locking`. Solo consultivo en POSIX; obligatorio en Windows; NFS no está soportado.

---

## Persistencia resistente a fallos — `sys.durability` {#crash-safe-persistence-sys-durability}

Superficie de reexportación con nombres orientados a la intención sobre las primitivas de durabilidad en `sys.common`. Los llamadores prefieren `mount core.sys.durability.{full_fsync, sync_directory}` en lugar de acudir al espacio de nombres común genérico, de modo que la intención sea visible en el punto de importación.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Backends por plataforma:

| Plataforma | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | llamada al sistema directa `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (más fuerte que `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | operación nula (NTFS registra actualizaciones de dir en diario) |

---

## Inicialización {#initialization}

```verum
fn verum_init(cfg: InitConfig) -> Result<(), InitError>;
fn verum_shutdown();
fn is_initialized() -> Bool;

fn init_thread() -> Result<(), InitError>;
fn cleanup_thread();

type InitError is
    | TlsFailed { reason: Text }
    | ContextFailed { reason: Text }
    | AllocatorFailed { reason: Text }
    | PanicHandlerFailed { reason: Text }
    | AlreadyInitialized
    | NotInitialized
    ;

implement InitError { fn message(&self) -> Text; }

// `SysInitPanicInfo`, que transporta la ubicación como tres campos
// simples en lugar de un `SourceLocation`. No hay identificador de hilo.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Las ramas de error nombran el subsistema que falló al arrancar, cada una con un `reason` — no existe `InvalidConfig` ni `PlatformError`. La función `panic_impl` nunca retorna.

La función insegura `core.sys.init.set_panic_handler` recibe un callback. El callback recibe `&SysInitPanicInfo`, devuelve `()` y nunca debe entrar en pánico. El compilador comprueba que el callback se ejecute de forma síncrona y que la eliminación (*drop*) de cada valor capturado pueda completarse sin suspenderse.

Un envoltorio que acepte un `fn(&SysInitPanicInfo)` arbitrario pierde la garantía sobre los valores capturados. Reenviar ese parámetro a `set_panic_handler` falla incluso dentro de un bloque `unsafe`. Pasa directamente una función síncrona con nombre o registra un cierre (*closure*) donde el compilador pueda comprobar sus capturas.

---

## Operaciones de tiempo — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` es la capa a nivel de llamada al sistema sobre la que se apoya [`core.time`](/es/docs/stdlib/time). Dos tipos registro y una pequeña superficie de funciones libres se encaminan hacia tres funciones sin procesar decoradas con `@intrinsic` (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`) cuyo tiempo de ejecución está implementado en `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514` (intérprete / Nivel 0) y `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732` (AOT / Nivel 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Método | Devuelve | Semántica |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Lectura de reloj monótono — no negativa, no decreciente entre llamadas secuenciales. POSIX `clock_gettime(CLOCK_MONOTONIC)` / equivalente. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, expresado como duración. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Constructor | Devuelve |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Descriptor de acceso | Devuelve |
|---|---|
| `d.as_nanos()` | `d.nanos` (identidad) |
| `d.as_micros()` | `d.nanos / 1_000` (truncamiento entero hacia cero) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

La cadena de descriptores de acceso forma un refinamiento: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Funciones libres {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // dormir durante d.nanos
public fn sleep_ms(ms: Int)              // dormir durante ms milisegundos
public fn sleep_secs(s: Int)             // dormir durante s segundos
public fn wall_clock_ms() -> Int         // milisegundos desde la época Unix (reloj de pared)
```

### Conformidad y defectos abiertos {#conformance-open-defects}

Consulta [la tabla de estado de módulos más abajo](#module-status) para ver el recuento actual de pruebas en verde y los defectos bloqueantes. La superficie de API aritmética (`SysTimeOpsDuration.from_*` / `as_*` / `zero`) es estable tanto en el intérprete como en AOT. Toda API que toca el reloj (`SysTimeOpsInstant.now`, `sleep_*`, `wall_clock_ms`) está actualmente condicionada por el defecto de propagación de montajes intrínsecos detectado por el conjunto de pruebas de este módulo, auditado en `core-tests/sys/time_ops/audit.md`.

---

## Operaciones de archivos — `sys.file_ops` {#file-operations-sys-fileops}

Capa delgada del lado de Verum sobre las llamadas al sistema canónicas de archivos POSIX. El nuevo tipo `OpenMode` empaqueta los patrones de bits canónicos de las banderas `O_*` para que los llamadores no tengan que importar directamente constantes específicas de la plataforma.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None en ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true si tiene éxito
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false si falta
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // centinela -1
```

El contrato de errores pierde detalle de forma intencionada en esta capa: el llamador obtiene un `Maybe` o `Bool` y se espera que consulte `errno` por separado si requiere propagación estructurada de errores. `core.io.fs` es la interfaz de nivel superior que canaliza a través de `Result<T, OSError>`.

---

## Operaciones de procesos — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" cuando stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` y `arg_count()` exponen la misma invocación que `core.base.env`. Usa `core.base.env.arg(i)` para acceso indexado opcional. Usa `arg_unchecked(i)` cuando el llamador haya demostrado `0 <= i < arg_count()`. Un índice fuera de rango detiene la ejecución.

La entrada de bajo nivel `init_process_args(argc, argv)` en `core.sys.common` y su API de reenvío en `core.base.env` es insegura (`unsafe`). Acepta la tabla de argumentos `*const *const Byte` propiedad del SO, no una referencia gestionada. El llamador debe inicializarla una vez antes de iniciar otros hilos y mantener viva la tabla y sus cadenas terminadas en NUL durante todo el tiempo de vida del proceso. Los lectores sin procesar de argumentos y entorno preservan ese contrato de propiedad; no extienden el tiempo de vida de un búfer local. En macOS, `core.sys.darwin.libsystem.process_environment()` lee la tabla de entorno del proceso; los llamadores deben sincronizar el acceso con los cambios en ese entorno.

---

## TCP / UDP sin procesar — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Tipos de socket de respaldo exclusivamente FFI. La API rica orientada al usuario vive en [`core.net.tcp` / `core.net.udp`](/es/docs/stdlib/net): `RawTcpStream`, `RawTcpListener` y `RawUdpSocket` aquí son las formas sin procesar a las que el código de usuario NO debe recurrir salvo que esté sorteando explícitamente la frontera asíncrona de `IoEngine` (p. ej., en bancos de pruebas de bajo nivel).

```verum
public type RawTcpStream is { fd: Int };
implement RawTcpStream {
    public fn connect(host: Text, port: Int) -> Maybe<RawTcpStream>;
    public fn send(&self, data: Text) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawTcpListener is { fd: Int };
implement RawTcpListener {
    public fn bind(port: Int) -> Maybe<RawTcpListener>;
    public fn accept(&self) -> Maybe<RawTcpStream>;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawUdpSocket is { fd: Int };
implement RawUdpSocket {
    public fn bind(port: Int) -> Maybe<RawUdpSocket>;
    public fn send_to(&self, data: Text, host: Text, port: Int) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
}
```

El prefijo de nombre `Raw*` es obligatorio: antes del renombrado, los nombres simples `TcpStream` / `TcpListener` / `UdpSocket` ocultaban silenciosamente la API rica `core.net.*` y rompían la búsqueda del método `addr.port()`.

---

## Estado de los módulos {#module-status}

Cada módulo `core.sys.*` lleva un estado de conformidad explícito para que sepas en qué puedes confiar hoy frente a lo que sigue en curso. El estado es la tabla de verdad sobre la superficie de API del módulo tal como la ejercita `core-tests/sys/<module>/` tanto bajo `verum test --interp` (intérprete VBC de Nivel 0) como bajo `verum test --aot` (LLVM AOT de Nivel 2).

| Estado | Significado |
|---|---|
| **completo** | Todo lo que requiere **estable**, más el listón de cobertura que el inventario de conformidad fija para su calificación máxima: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y hallazgos de auditoría del módulo aterrizados o encaminados. Un módulo **estable** asciende a **completo** cuando estos aterrizan; ambos no son sinónimos. |
| **estable** | Cada método público probado por conformidad. Leyes algebraicas fijadas mediante pruebas de propiedades exhaustivas o de dominio amplio. Integración entre módulos de la biblioteca estándar verificada. El intérprete y AOT coinciden en cada prueba. Seguro para depender de él en producción. |
| **parcial** | Un subconjunto de la API pública está probado por conformidad. El resto se ejercita en `regression_test.vr` mediante pruebas marcadas con `@ignore` (o de estilo alternativo) que fijan los defectos específicos que bloquean la cobertura. La superficie de API no ignorada es segura; todo lo demás se documenta por módulo bajo «Defectos abiertos». |
| **solo regresión** | El módulo está bloqueado por defectos previos de la biblioteca estándar o del lenguaje. Las pruebas de API pública aún no pasan; solo existen regresiones marcadas con `@ignore` para fijar las formas de los fallos. Evitar en producción hasta su promoción. |
| **sin documentar** | La documentación en esta referencia es autorizada, pero el módulo aún no ha pasado por el conjunto de conformidad `core-tests/`. La página actual es una instantánea al mejor esfuerzo del código fuente; puede divergir del comportamiento en tiempo de ejecución. |
| **sin verificar** | El conjunto de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila es una medición. Distinto de **sin documentar**: el módulo SÍ está enlazado en `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de vitalidad que empezó a exigir uno. |

| Módulo | Estado | Conjunto de conformidad |
|---|---|---|
| `common.vr`        | **parcial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la superficie a nivel de tipos está cubierta: `PAGE_SIZE`, los auxiliares de alineación de página, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` y las familias de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, además de los límites de ranuras de contexto. |
| `cabi.vr`          | **completo** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 unitarias + 9 de propiedades + 5 de regresión, todas en verde. Cada alias (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) realiza ida y vuelta mediante construcción de nuevo tipo tupla; tripleta de centinelas `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` fijada. La corrección de registro de constructores de nuevo tipo envoltorio transparente en el Paso 5 de `archive_ctx_loader.rs` cerró todas las pruebas de `CFD_*` y construcción directa de `CFd`. |
| `bitfield.vr`      | **parcial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — cubiertos los conjuntos unitario, de propiedades, de integración y de regresión. El conjunto de propiedades recorre ida y vuelta de bit único, máscara, máscara de campo y extracción-inserción. Llamar a una función libre a través de una frontera de módulo devuelve aquí un valor real, lo que antes no ocurría. |
| `mmio.vr`          | **parcial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — las cinco variantes de `BarrierKind` y su despacho, `compiler_barrier`/`dmb`, las leyes de campo de bits de `MemoryFlags` (bit único potencia de dos, disyunción por pares, OR combina hacia la unión, auto-OR idempotente) y `MemoryRegion.end`/`.contains` sobre inicio, medio, el final excluido y por debajo del inicio, todo en verde bajo `--interp`. La mitad de `BarrierKind` era silenciosamente errónea hasta hace poco y conviene saber cómo fallaba: un `match` cuyas ramas nunca coincidían acababa cayendo en la ÚLTIMA rama, así que una comprobación que solo construía una variante pasaba. La prueba ahora afirma el par — el mismo valor frente a su rama primero y frente a su rama al final — porque solo ese par distingue una coincidencia real de etiqueta de una caída al caso final. Las constantes de `MemoryFlags` y los auxiliares de `MemoryRegion` que las consumen siguen bloqueados por la brecha del verificador de tipos `TypeName.CONST.0`, la misma con la que tropieza `FileDesc.STDIN`. `MmioRegister<T, MODE>` y el estado fantasma `VerifiedRegister` quedan diferidos: necesitan un entorno (*fixture*) real mapeado en memoria. |
| `interrupt.vr` | **parcial** | `InterruptCell<T>` admite actualizaciones de estado no bloqueantes, préstamos exclusivos y detección de una actualización fallida. `CriticalSection` en entorno alojado deja la máscara de interrupciones de hardware bajo control del SO. [Conjunto de conformidad de interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **parcial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — la API aritmética (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) está en verde tanto bajo el intérprete como bajo compilación anticipada (AOT), y la API de reloj (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) está en verde tras una corrección que sustituyó una dependencia codificada de forma fija por propagación real. |
| `file_ops.vr`      | **parcial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — patrones de bits de `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`) + rutas de centinelas de error (ruta inexistente → `None` / `-1` / `false`) fijados de extremo a extremo. Se sustituyó el obsoleto `mount super.raw.*` (apuntaba al eliminado `core/sys/raw.vr` tras la migración) por el canónico `mount core.intrinsics.runtime.os.{__file_*_raw}`. Antes de la corrección, cada llamada `__file_*_raw` compilaba silenciosamente a un resguardo (*stub*) de pánico permisivo. La ida y vuelta en el camino feliz (escritura→lectura del mismo contenido) queda diferida al conjunto de integración con entorno temporal (`tmpdir`). |
| `net_ops.vr`       | **parcial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — nombres canónicos `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`; desambiguación de sombreado #75) + ida y vuelta de `fd` + barrido de `connect→None` en puerto no enrutable fijados. Misma corrección arquitectónica que `file_ops`. La ida y vuelta con socket real queda diferida (necesita par de entorno). |
| `process_ops.vr`   | **sin verificar** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0` + cortocircuito de `fd` inválido en `Child` + coherencia de `args`/`arg_count` fijados. Misma corrección arquitectónica. Camino feliz de `spawn` / `run` diferido (necesita entorno portable en CI). |
| `process_native.vr`| **parcial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Conjuntos unitario, de propiedades, de integración y de regresión. Construcción del registro `SpawnResult` + identidad de proyección de cada campo a través de 8 configuraciones de captura (tripletas `Bool` $2^3$); disyunción del centinela `-1` de `fd` respecto a fds válidos; tricotomía de pid de `fork(2)` mediante ADT personalizado `ForkOutcome`; iteración de flota `SpawnResult × List<SpawnResult>` + embudo de errores `Result<SpawnResult, Text>` + despacho de 4 variantes `CaptureMode` + elevación a `Maybe<SpawnResult>`. La superficie de llamadas al sistema reales (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + ruta Windows quedan diferidas. |
| `context_ops.vr`   | **parcial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, la ida y vuelta `tls_set`/`tls_get`, la tripleta DI `context_provide`/`context_get`/`context_end` y el seguimiento de `defer_depth` están fijados de extremo a extremo y en verde bajo `--interp`. La ida y vuelta se comprueba en ambas polaridades: una ranura escrita a través del envoltorio lee de vuelta su valor, y una ranura donde nada se escribió sigue leyéndose como ausente. Esa segunda mitad importa porque toda la superficie solía ser una operación nula para sus llamadores: el valor se registraba contra el marco de pila del envoltorio de la biblioteca estándar que llamaba al intrínseco, no contra el ámbito en el que el usuario escribió la llamada, de modo que al retornar de `tls_set` se descartaba. Un contexto escrito a través de esta superficie ahora vive hasta que se finaliza explícitamente o se sobrescribe, que es lo que hace la tabla de ranuras TLS de la plataforma bajo AOT, donde retornar de una función no limpia una ranura. La invocación del callback `defer_execute` sigue diferida al Nivel 1: el intérprete tendría que sintetizar despacho indirecto para un puntero arbitrario `fn(Int) -> Int`. |
| `signal.vr`        | **parcial** | El intérprete en macOS entrega señales reales a callbacks de proceso y registros con ámbito. El ejecutable nativo en macOS también admite disposiciones ignoradas y por defecto. [Manejo de señales](./signal.md) |
| `fs_watch.vr`      | **parcial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 5 variantes de `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + impl `Clone` + ida y vuelta del registro `FsEvent` fijados. El conjunto de integración añade despacho exhaustivo de 5 variantes + predicado `is_content_mutation` (`Created`/`Modified`/`Deleted` frente a `Renamed`/`AttribChanged`) + reducción `events.iter().filter(content_mutation).count()` sobre `List<FsEvent>` + identidad de ida y vuelta en emparejamiento de variantes. `FsWatcher.new()` / `add` / `remove` / `wait` NO están cubiertos, y el motivo no es la falta de un entorno: `FsWatcher.new()` entra en pánico bajo el intérprete con un resguardo (*stub*) entre módulos sin resolver antes de alcanzar actividad alguna del sistema de archivos. Medido; consulta el cuadro de precaución anterior. |
| `io_engine.vr`     | **parcial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — Álgebra de anillo de `EngineDuration` (escalado from/as, suma/resta saturantes, leyes de identidad) + partición de `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + registro `TimeSpec` fijados de extremo a extremo. El conjunto de integración añade saturación en `MAX` en `saturating_add` + ida y vuelta `EngineDuration ↔ TimeSpec` en valores subsegundo compuestos + embudo `Fd × Maybe` `open(2)` + patrón de máximo de `EngineDuration` mediante `fold` sobre `List` + elevación de `TimeSpec` mediante emparejamiento de patrones `Maybe`. Ida y vuelta del protocolo `IOEngine` + 18 variantes de `CompletionOp` + validación de refinamiento de `Port`/`BoundPort` + `RawSocketAddr` V4/V6 quedan diferidos. |
| `init.vr`          | **parcial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6 variantes de `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + leyes de `Eq` (reflexividad / simetría / sensible a carga útil) + contenido de `.message` fijados. `verum_init` / `verum_shutdown` / `panic_impl` diferidos (en tiempo de arranque y terminación; fuera del alcance de pruebas en el mismo proceso). |
| `durability.vr`    | **parcial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — Reexportaciones con nombres de intención (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) se resuelven mediante la cadena `public mount core.sys.common.X`. Embudo de errores (`Result<(), OSError>` en fd inválido) fijado en `full_fsync` + `data_only_fsync` con el barrido de fd inválido. Ida y vuelta en el camino feliz + corte de bytes CBGR de `pread`/`pwrite`/`sync_directory` diferidos. |
| `locking/mod.vr` | **parcial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — Los contratos de datos `FileLockKind`, `LockRegion` y `LockError` están cubiertos. Las leyes de región incluyen reflexividad, simetría, disyunción, adyacencia, solapamiento de un solo byte y el centinela `-1` de EOF. Las idas y vueltas reales de `try_lock`/`unlock` requieren un entorno con fd. |
| **`darwin/errno`** | **completo** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 unitarias + 11 de propiedades + 6 de integración + 4 de regresión. Valores canónicos `errno` de BSD (`EAGAIN=35`, `EWOULDBLOCK` con alias, `ENOENT=2` universal); 6 predicados clasificadores con disyunción de predicados; barrido total sobre `Int`. |
| **`darwin/libsystem`** | **parcial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27u + 9p + 8i + 4r. Constantes POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`); álgebra de potencias de dos `PROT_*`; partición `SEEK` de `{0,1,2}`; específicos de Darwin `O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`. FFI real diferida. |
| **`darwin/mach`** | **parcial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17u + 7p + 3r. `KERN_*` `0..=14` + `KERN_ABORTED=14`; `VM_PROT_*` potencia de dos de 3 bits (`DEFAULT=READ\|WRITE=3`, `ALL=7`); fijación de anchura `KernReturn(Int32)` (clase de regresión de Fase 3 de T0.4.2). FFI Mach real diferida. |
| **`darwin/thread`** | **parcial** | En macOS nativo, `DarwinThread.spawn` ejecuta un callback síncrono en un nuevo pthread con su propio TLS. El llamador debe mantener válido el argumento opaco mientras el trabajador lo use. `join()` devuelve el resultado del trabajador y un segundo `join` devuelve `DarwinThreadError.AlreadyJoined`. Un callback con capturas devuelve `DarwinThreadError.CapturedCallback` antes de crear el hilo. El intérprete informa de que la ejecución aislada con pthread no está soportada. [Conjunto de conformidad](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **parcial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6u + 3p + 2r. Constantes `CLOCK_*_ID` (`MONOTONIC=6`, NO `1` como en Linux); distinción por pares; cota de rango del núcleo. Lectores de reloj reales diferidos. |
| **`darwin/tls`** | **parcial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Cada pthread posee un bloque de control precedido por una página nativa protegida. `guard_page_size()` devuelve el tamaño de página reportado por libSystem. La creación y búsqueda exponen punteros sin procesar válidos en el hilo llamador hasta la limpieza o la salida del hilo. `get_tid_fast()` lee el identificador de hilo del núcleo almacenado en caché desde ese mapeo. Devuelve `None` antes de la inicialización y después de la limpieza. Los ceros en ranuras de contexto representan enlaces vacíos. El conjunto de conformidad cubre el tamaño de página, los límites de ranura y profundidad, y las ocho variantes de `SysTlsError`. |
| **`darwin/io`** | **parcial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30u + 5p + 4r. ADT de 13 variantes `DarwinIoDriverError` + 9 variantes `DarwinIoOpKind` + mapeador `from_errno` + clasificador `is_retryable` + `MAX_EVENTS=256`/`DEFAULT_TIMEOUT_NS=1e9`. La disponibilidad se comprueba con una tubería real, temporizadores de un solo disparo y un registro rechazado. |
| **`darwin/mod`** | **parcial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23u + 11p + 7i + 5r. Equivalencia de rutas del módulo paraguas: cada valor paraguas ↔ submódulo directo preservado en `libsystem`/`mach`/`errno`/`tls`/`io`/`thread`/`time`. |
| **`linux/errno`** | **completo** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25u + 8p + 4r. `EAGAIN=11`, NO `35` como en Darwin; `EWOULDBLOCK≡EAGAIN`; bajos POSIX de 30 elementos `1..=30` distintos por pares + secuencia consecutiva; disyunción de predicados. |
| **`linux/mem`** | **completo** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17u + 6p + 3r. `PROT_*` universales (1/2/4); `MAP_*` específicos de Linux (`MAP_ANON=0x20`, NO `0x1000` como en Darwin; `MAP_ANONYMOUS≡MAP_ANON`); barrido de distinción por pares `MAP_*`. |
| **`linux/time`** | **parcial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13u + 3p + 4r. 11 IDs de reloj de Linux (`REALTIME=0`, `MONOTONIC=1` NO `6` como en Darwin, `BOOTTIME=7`, `TAI=11`); distinción por pares. |
| **`linux/auxv`** | **completo** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15u + 3p + 4r. Constantes auxv `AT_*` (`NULL=0` terminador, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33` vDSO); cuarteto `UID`/`EUID`/`GID`/`EGID` consecutivo. |
| **`linux/thread`** | **parcial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16u + 3p + 4r. Banderas `CLONE_*` (`VM=0x100` .. `NEWPID=0x20000000`); `SIGCHLD=17`, NO `20` como en Darwin; disjuntas por pares + potencia de dos. `clone(2)` real diferido. |
| **`linux/tls`** | **parcial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10u + 7p + 2r. Operaciones `arch_prctl` (`SET_GS=0x1001..GET_GS=0x1004` consecutivas); `TLS_ALIGN=64` potencia de dos; `STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE`; invariante multiplataforma `MAX_CONTEXT_SLOTS=256` compartido con Darwin. TCB real diferido. |
| **`linux/io`** | **parcial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18u + 4p + 4r. Constantes `io_uring` `SETUP`/`ENTER`/`REGISTER`; bits `SETUP` `0..=7` consecutivos; banderas `ENTER` potencia de dos; secuencia de códigos de operación `REGISTER`. Anillo `io_uring` real diferido. |
| **`linux/syscall`** | **parcial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23u + 5p + 5r. Constantes ABI invariantes de arquitectura: ioctls de termios (`TIOCGWINSZ=0x5413`), operaciones fcntl (`F_GETFD..F_SETFL=1..=4` consecutivas), `FD_CLOEXEC=1`, `O_NONBLOCK=0o4000`, banderas de wait (potencia de dos), operaciones futex (`PRIVATE = base \| 128`). Números `SYS_*` + `syscall6` sin procesar diferidos. |
| **`linux/arch`** | **parcial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15u + 4p + 3r. Números `SYS_*` de aarch64 (`READ=63` NO `0` de x86_64, `WRITE=64` NO `1`, `CLOSE=57`, `OPENAT2=437` universal); bloque consecutivo lectura/escritura `62..=67`; `SYS_FSYNC+1=SYS_FDATASYNC`. Valores de x86_64 condicionados. |
| **`linux/mod`** | **parcial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **7u + tríada propiedades/integración/regresión**. Disyunción de bit único `PROT_*/MAP_*` + `MAP_ANON≡MAP_ANONYMOUS` + positivos distintos de `errno` + enumeración distinta `CLOCK_*`; composición de banderas `mmap` + clasificación de `errno`; fijación de divergencias multiplataforma (`EAGAIN=11` NO `35` de Darwin, `MAP_ANON=0x20`, `CLOCK_MONOTONIC=1`, `CLOCK_BOOTTIME=7` exclusivo de Linux). La validación AOT necesita un destino Linux (`@cfg(target_os="linux")`) — diferida a un ejecutor Linux. |
| **`linux/bpf/error`** | **parcial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20u + 22p + 1r + 12i. ADT de 8 variantes `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`); estabilidad textual de `Display`; reflexividad + simetría + sensibilidad a carga útil + desigualdad entre variantes en `Eq`; embudos de agregación `Result<T, BpfError>` + `List<BpfError>`; tabla de despacho de clase de error (`Permission`/`Resource`/`Verifier`/`Compat`/`NotFound`/`Helper`/`Other`) con clasificación consciente de `errno`. |
| **`linux/bpf/map`** | **parcial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Se cubren la inyectividad de discriminantes de `MapType` y etiquetas de cableado, los límites de `MapConfig`, los campos de descriptor y las formas de búfer de resultado/valor. El CRUD de la llamada al sistema `bpf()` requiere el ejecutor Linux. |
| **`linux/bpf/program`** | **parcial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Se cubren los discriminantes de `ProgramType` y `AttachType`, idas y vueltas de código de bytes y descriptores, fds distintos de enlace/programa, campos de licencia y formas de resultado del verificador/error. La carga y el acoplamiento reales requieren el ejecutor Linux. |
| **`linux/bpf/mod`** | **parcial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — Se cubren los contratos de datos de reexportación del paraguas y el ensamblado de programa/mapa/enlace XDP. `load_program`, el acoplamiento y las operaciones de mapa reales requieren el ejecutor Linux. |
| **`windows/ntstatus`** | **sin verificar** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50u + 11p + 12r + 15i. Más de 50 constantes `NTSTATUS` (`STATUS_SUCCESS` / `PENDING` / `TIMEOUT` / `INVALID_HANDLE` / `ACCESS_DENIED` / `NO_MEMORY` / `OBJECT_NAME_NOT_FOUND` / …) abarcando los cuatro dominios de gravedad; despacho por bit de gravedad (`is_success` / `is_information` / `is_warning` / `is_error`); descriptores de acceso a campos de bits (`code` / `facility` / `status_code`); ida y vuelta `to_win32_error`; tabla de búsqueda `name()` en cada rama documentada; auxiliares clasificadores (`is_retryable` para `STATUS_PENDING` / `is_not_found` para el conjunto de 4 ramas de no encontrado / `is_access_denied`); disyunción por pares del despacho de gravedad sobre el conjunto de ramas documentado. **CORRECCIÓN FUNDAMENTAL ATERRIZADA**: `is_success` de la biblioteca estándar reescrito para usar la forma del bit 31 de `NT_SUCCESS` `((self.0 as UInt32) >> 31) == 0` en lugar de `self.0 >= 0` con signo, evitando la deriva de signo en la conversión VBC `UInt32 → Int32` en la rama de paso directo de `compile_cast`. El defecto (y la corrección diferida de generación de código VBC) está fijado en `regression_test.vr` §A con la cadena completa de aislamiento — consulta `audit.md` para los detalles. |
| **`windows/kernel32`** | **sin verificar** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75u + 17p + 9r + 27i. Más de 150 constantes Win32 (`MEM_*` / `PAGE_*` / `FILE_ATTRIBUTE_*` / `FILE_FLAG_*` / `CREATE_*` / `OPEN_*` / `TRUNCATE_*` / `ERROR_*` / `WAIT_*` / `INFINITE` / `FILE_NOTIFY_CHANGE_*` / `FILE_ACTION_*` / `FILE_BEGIN/CURRENT/END` / `LOCKFILE_*` / `STARTF_USESTDHANDLES` / `CREATE_NO_WINDOW` / `HANDLE_FLAG_INHERIT` / `STILL_ACTIVE` / `CREATE_SUSPENDED` / `TLS_OUT_OF_INDEXES`); contrato de seguridad de máscara de bits fijado (`MEM_*` / `PAGE_*` / `FILE_FLAG_*` / `FILE_NOTIFY_CHANGE_*` son potencias de dos + distintas por pares); identificadores estándar como negativos en complemento a dos documentados (`STD_INPUT=-10`/`STD_OUTPUT=-11`/`STD_ERROR=-12` como `UInt32` `0xFFFFFFF6`/`0xFFFFFFF5`/`0xFFFFFFF4`); `WAIT_FAILED ≡ INFINITE` ambos `0xFFFFFFFF` (desambiguados por contexto de llamada). Enlaces FFI (`CreateFileW` / `ReadFile` / `WaitForSingleObject` / …) diferidos al ejecutor Windows. |
| **`windows/ntdll`** | **sin verificar** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32u. Nuevo tipo `Handle` (`NULL.raw()==0`, `INVALID.raw()==-1`, `is_valid` para `NULL`/`INVALID`/arbitrario, ida y vuelta sin procesar); banderas de atributos de objeto `OBJ_*` (8 constantes incluida la unión de bits `OBJ_VALID_ATTRIBUTES=0x7F2`); derechos estándar (`GENERIC_READ`/`WRITE`/`EXECUTE`/`ALL` + `DELETE`/`READ_CONTROL`/`WRITE_DAC`/`WRITE_OWNER`/`SYNCHRONIZE`); 13 constantes de máscara de acceso `FILE_*` (`FILE_READ_DATA`/`WRITE_DATA`/`APPEND_DATA`/`READ_EA`/`WRITE_EA`/`EXECUTE`/`DELETE_CHILD`/`READ_ATTRIBUTES`/`WRITE_ATTRIBUTES` + compuestas `FILE_ALL_ACCESS`/`FILE_GENERIC_READ`/`WRITE`/`EXECUTE`); códigos de disposición de `NtCreateFile` (`FILE_SUPERSEDE`/`OPEN`/`CREATE`/`OPEN_IF`). Enlaces FFI `Nt*` diferidos al ejecutor Windows. |
| **`windows/tls`** | **sin verificar** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15u. `MAX_CONTEXT_SLOTS=256` + `CONTEXT_STACK_DEPTH=8` (invariantes multiplataforma coincidentes con Linux/Darwin); `TCB_MAGIC=0x5645_5255_4D5F_5443` ("VERUM_TC", 16 dígitos hexadecimales / 64 bits); `DEFAULT_STACK_SIZE=1 MiB`; `GUARD_PAGE_SIZE=4 KiB`; ADT de 8 variantes `WindowsTlsError` (`NotInitialized` / `AlreadyInitialized` / `AllocationFailed{code,size}` / `InvalidSlot{slot}` / `StackOverflow{slot}` / `StackUnderflow{slot}` / `InvalidTcb` / `TlsIndexExhausted`) con ida y vuelta de carga útil + estabilidad textual de `Display`. Asignación de TCB / `TlsAlloc` / `ctx_push` / `ctx_pop` / `ctx_get` / `ctx_set` diferidos al ejecutor Windows. |
| **`windows/time`** | **sin verificar** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27u. Constantes de escala (`NANOS_PER_SEC=10^9`, `NANOS_PER_MILLI=10^6`, `NANOS_PER_MICRO=10^3`, `MILLIS_PER_SEC=10^3`, `MICROS_PER_SEC=10^6`, `FILETIME_UNITS_PER_SEC=10^7`, `WINDOWS_EPOCH_OFFSET=116444736000000000`) + leyes de equivalencia entre unidades (`NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC`; `NANOS_PER_MILLI == NANOS_PER_MICRO × 1000`); nuevo tipo `WindowsDuration` — `from_nanos`/`micros`/`millis`/`secs` + ida y vuelta `as_*` + `zero`/`is_zero` + `add`/`sub` (saturando en cero) / `mul` / `div` + `subsec_nanos` / `subsec_millis` en entradas de segundos enteros y fraccionarios + equivalencia entre escalas de 1s/1ms/1µs. `WindowsInstant` (`QueryPerformanceCounter`) + `sleep` + `system_time` diferidos al ejecutor Windows. |
| **`windows/thread`** | **sin verificar** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19u. `DEFAULT_THREAD_STACK_SIZE=1 MiB`; constantes de máquina de estados `Once` (`ONCE_INIT=0`, `ONCE_RUNNING=1`, `ONCE_COMPLETE=2` — centinelas distintos por pares para el patrón CAS de 3 estados); ADT de 11 variantes `WindowsThreadError` (`CreateFailed`/`JoinFailed`/`SuspendFailed`/`ResumeFailed`/`MutexInitFailed`/`MutexLockFailed`/`CondInitFailed`/`CondWaitFailed` cada uno con `code:UInt32` + `TlsInitFailed`/`AlreadyJoined`/`AlreadyDetached`) con ida y vuelta de carga útil + estabilidad textual de `message()` para las variantes con carga útil unitaria. `spawn`/`join`/`Mutex`/`Condvar`/`SpinLock`/`Once`/`futex_wait`/`wake` diferidos al ejecutor Windows. |
| **`windows/winsock2`** | **sin verificar** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22u. Constantes de socket compatibles con POSIX con catálogo de divergencias multiplataforma fijado: `AF_INET=2` (POSIX) / `AF_INET6=**23**` (específico de Windows, NO `10` de Linux); `SOCK_STREAM=1` / `SOCK_DGRAM=2` (POSIX); `SOCK_NONBLOCK=**0**` / `SOCK_CLOEXEC=**0**` (Windows usa `ioctlsocket(FIONBIO)` + `SetHandleInformation`, NO banderas de tipo en `socket()`); `IPPROTO_TCP=6` / `IPPROTO_UDP=17` (IANA); `SOL_SOCKET=**0xFFFF**` (específico de Windows, NO `1` de Linux); `SO_ERROR=**0x1007**` (específico de Windows); `SHUT_RD`/`WR`/`RDWR=0/1/2` (POSIX); `MSG_PEEK=2` (POSIX); `MSG_DONTWAIT=**0**` (Windows carece de `MSG_DONTWAIT`); `SOCKET_ERROR=-1` (compatible con POSIX); `INVALID_SOCKET=**0xFFFFFFFFFFFFFFFF_u64**` (específico de Windows, `SOCKET` es `UINT_PTR` sin signo); ida y vuelta de forma de registro `WindowsSockaddrIn` / `WindowsSockaddrIn6` con búfer de dirección IPv6 de 16 bytes. Enlaces FFI `ws2_32.dll` diferidos al ejecutor Windows. |
| **`windows/io`** | **sin verificar** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7u. `MAX_EVENTS=256` (límite de extracción IOCP); `DEFAULT_TIMEOUT_MS=1000` / `DEFAULT_TIMEOUT_NS=10^9` con equivalencia entre unidades `NS / 10^6 == MS`; ida y vuelta del nuevo tipo `WindowsIoToken` con centinelas `0` y `0xFF..FF`. `IocpDriver` / `async_read` / `async_write` / `IocpEventIter` diferidos al ejecutor Windows. |
| **`windows/mod`** | **sin verificar** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Accesibilidad del paraguas + preservación de valores en los 8 submódulos de Windows: cada reexportación documentada (`NtStatus` + `STATUS_*` / constantes `Handle` de `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / constantes TLS / escalera de tiempos / catálogo de divergencias POSIX-compat de winsock) se resuelve en tiempo de compilación y produce el valor esperado en tiempo de ejecución. |
| `embedded.vr`      | **parcial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Conjuntos unitario, de propiedades, de integración y de regresión. Aritmética de desplazamiento (*bump*) de `StackAllocator` (redondeo de alineación, asignaciones secuenciales, centinela OOM devuelve 0, semántica de reinicio) + invariante `used() + remaining() == capacity()` + `remaining` monótonamente decreciente + contrato de alineación relativa a la base del búfer + fijación de clase de defecto «OOM NO avanza el desplazamiento». Invariantes de vacío/lleno/longitud de `RingBuffer` sobre capacidades positivas y cero. Despacho exhaustivo de 3 variantes de `PanicAction`. Integración: embudo OOM `Maybe<Int>` + patrón de tabla de estructuras de gestor de arranque + coexistencia de dos asignadores independientes + orden ascendente de recopilación de punteros `List<Int>`. `push`/`pop` MMIO volátil + rutas condicionadas por `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / manejador `Custom`) diferidos a `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **parcial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Conjuntos unitario, de propiedades, de integración y de regresión. Identidad de `block_on` sobre límites `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; identidad de ejecución en línea `spawn_sync` sobre 3 formas de función; ciclo de vida biestado de `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` sobre `Full` conserva el existente (fijación de clase de defecto) + `recv` sobre `Empty` es `None` + alternancia de N ciclos regresa a `Empty`; barrido de identidad de carga útil de `NoOpMutex<T>` sobre dominio `Int` + `lock`/`unlock` conserva el valor. Integración: tubería productor/consumidor `SyncChannel` vaciando `List<Int>` en acumulador + recogiendo lo recibido de vuelta en `List` + patrón de retransmisión de 8 ciclos; carga útil de registro personalizado `NoOpMutex<IntPair>`. Verificación de puerta de modo de compilación `@cfg(runtime="none")` + rechazo en tiempo de compilación de `select!`/canales diferidos a `vcs/specs/L0-critical/`. |
| `mod.vr` (paraguas)| **completo** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Conjuntos unitario, de propiedades, de integración y de regresión. Leyes de equivalencia de rutas: `PAGE_SIZE ↔ common.PAGE_SIZE` / `MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS` / `CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH` / `USIZE_BITS ↔ bitfield.USIZE_BITS`. Invariantes de constantes (`PAGE_SIZE` positivo + potencia de dos + `≥ 4096`; `MAX_CONTEXT_SLOTS` positivo + potencia de dos; `USIZE_BITS` múltiplo de byte + `≥ 32`). Preservación de identidad de tipos entre paraguas y rutas directas de submódulo para `OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `MemoryOrdering`, `MapFlags`. Reexportaciones condicionales por plataforma (`linux`/`darwin`/`windows`) + montajes paraguas `@cfg(runtime=*)` diferidos a especificaciones `vcs` por plataforma. |

---

## Campos de bits y MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitivas de manipulación de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Estado: solo regresión**.
>
> Las 8 funciones libres más `field_mask` y `USIZE_BITS` están implementadas en `core/sys/bitfield.vr` y se enrutan mediante la reexportación `bitfield.{...}` de `core/sys/mod.vr`. La implementación es `pure`, `@inline(always)` y sin bifurcaciones salvo en los límites documentados `width == 0` / `width >= USIZE_BITS`: bajo monomorfización, cada llamada se reduce a una o dos instrucciones de CPU y es apta para plegado de constantes cuando los argumentos son constantes en tiempo de compilación.
>
> El conjunto de conformidad está **completo**: el defecto de despacho de funciones libres entre módulos está cerrado (consulta [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)). Los conjuntos unitario, de propiedades, de integración y de regresión están todos en verde bajo `--interp`.
>
> **AOT:** se cerraron dos defectos específicos de AOT que bloqueaban el módulo `bitfield` bajo `verum test --aot`: **D1** (`AOT-UMBRELLA-REEXPORT-1`): las funciones libres de `bitfield` se reexportan mediante el paraguas `core.sys`, y la compilación estricta (AOT) fallaba al resolver `mount core.sys.{extract_bits}` (`E100 unbound variable`); y **D7** (`AOT-NOT-USIZE-1`): el operador NOT bit a bit `!mask` sobre un `USize` era rechazado por el verificador de tipos. Ambos están corregidos en `verum_types` (consulta `defect-class-catalogue` §21/§22 — repositorio `verum`, `docs/architecture/defect-class-catalogue.md`). El histograma de fallos AOT pasó de ~2000 errores `unbound` + 147 `NOT` a cero de esas clases; queda pendiente una ejecución completa sostenida en verde de AOT en un entorno de compilación estable.

#### Superficie de API canónica {#canonical-api-surface}

Todas las operaciones trabajan sobre `USize`: la palabra de campo de bits nativa de la plataforma que se empareja con la lengua franca `to_bits / from_bits` del protocolo `BitfieldElement`. En cualquier destino de 64 bits, el descenso (*lowering*) a LLVM es idéntico bit a bit a `UInt64`; en destinos embebidos de 32 bits, `USize` se estrecha a 32 bits y las operaciones lo siguen.

```verum
mount core.sys.bitfield;

// --- Constante de anchura de bits ------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operaciones de bit único ----------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operaciones con máscara -----------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operaciones de campo --------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabla de límites {#boundary-table}

Sea `N = USIZE_BITS`. Cada operación de campo eleva los casos límite fuera de la ruta crítica para que la llamada sea total sobre `0..=N` independientemente de las peculiaridades del conjunto de instrucciones del anfitrión.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (sin campo, sin cambios) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (completo) | `value` (lectura completa directa) | `bits` (sobrescritura completa) | `!0` (todos unos) |

La elevación de `width >= USIZE_BITS` existe porque LLVM define `shl ?, N` como veneno (*poison*) cuando `N >= bit_width`; en x86_64 el silicio enmascara además el contador de desplazamiento a `N-1`, produciendo `1 << 0 = 1` en lugar de «todos unos». Sin esta elevación, la expresión de la ruta crítica produciría comportamiento indefinido (UB) en el límite; con ella, toda llamada queda definida.

#### Leyes algebraicas {#algebraic-laws}

Cada operación lleva un contrato algebraico:

| Operación | Ley |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente**: aplicar dos veces con la misma máscara o índice equivale a aplicar una vez. |
| `toggle_bit` | **Autoinversa**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Ida y vuelta**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` para todo `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Unión disjunta**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` cuando `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Independencia de campos adyacentes**: deja sin cambios cada bit fuera de `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` para todo `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (la forma de bit único es la forma de máscara especializada a una máscara unitaria). Igual para `clear_bit` ↔ `clear_bits`. |

#### Contratos del llamador (NO aplicados en tiempo de ejecución) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  para operaciones *_bit
offset + width <= USIZE_BITS    para *_bits / extract / insert
width <= USIZE_BITS             para field_mask / extract / insert
```

Incumplir estos contratos produce silenciosamente el valor veneno de LLVM del desplazamiento subyacente; los cálculos posteriores quedan definidos pero con basura. Los puntos de llamada de generación de código de campos de bits demuestran estos invariantes a partir de las anotaciones `@bits(N)` circundantes, por lo que las comprobaciones en tiempo de ejecución serían pura sobrecarga.

#### Ejemplo — muestra de sensor empaquetada {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Muestra empaquetada de 16 bits: canal de 4 bits | valor de 12 bits
fn pack_sample(channel: USize, value: USize) -> USize {
    let raw = bitfield.insert_bits(0 as USize, channel, 0 as USize, 4 as USize);
    bitfield.insert_bits(raw, value, 4 as USize, 12 as USize)
}

fn unpack_sample(raw: USize) -> (USize, USize) {
    let channel = bitfield.extract_bits(raw, 0 as USize, 4 as USize);
    let value   = bitfield.extract_bits(raw, 4 as USize, 12 as USize);
    (channel, value)
}
```

#### Protocolos `BitfieldElement` y `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Los protocolos sustentan los tipos `@bitfield` generados por el compilador (consulta el atributo `@bitfield` más abajo):

```verum
public type BitfieldElement is protocol {
    const BIT_WIDTH: USize;
    fn from_bits(bits: USize) -> Self;
    fn to_bits(self) -> USize;
};

implement BitfieldElement for Bool   { const BIT_WIDTH: USize = 1;  ... }
implement BitfieldElement for UInt8  { const BIT_WIDTH: USize = 8;  ... }
implement BitfieldElement for UInt16 { const BIT_WIDTH: USize = 16; ... }
implement BitfieldElement for UInt32 { const BIT_WIDTH: USize = 32; ... }
implement BitfieldElement for UInt64 { const BIT_WIDTH: USize = 64; ... }

public type Bitfield is protocol {
    const SIZE_BYTES: USize;
    const SIZE_BITS:  USize;
    fn zero() -> Self;
    fn as_bytes(&self)        -> &[UInt8];
    fn as_bytes_mut(&mut self) -> &mut [UInt8];
};
```

El compilador deriva automáticamente `Bitfield` para cualquier tipo anotado con `@bitfield`. Los campos de un campo de bits tienen una restricción absoluta: no se puede tomar su dirección (`&field` está prohibido). El total de bits debe alinearse a límites de byte (o usar `@padding` explícito).

#### Atributo `@bitfield` y tipos derivados {#bitfield-attribute-and-derived-types}

```verum
@repr(C)
@bitfield
@endian(little)
public type TcpFlags is {
    @bits(1) fin: Bool,
    @bits(1) syn: Bool,
    @bits(1) rst: Bool,
    @bits(1) psh: Bool,
    @bits(1) ack: Bool,
    @bits(1) urg: Bool,
    @bits(2) reserved: UInt8,
};

let flags = TcpFlags { fin: true, syn: true, ..TcpFlags.zero() };
assert(flags.fin);
assert(flags.syn);
```

Auxiliares de verificación en tiempo de compilación (usados por el descenso de `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Defectos abiertos {#open-defects}

El conjunto de conformidad bajo `core-tests/sys/bitfield/` fija tres defectos a nivel de lenguaje que impiden que el conjunto pase en verde en tiempo de ejecución; cada uno tiene su propia tarea en la pista de implementación del lenguaje.

| # | Defecto | Estado |
|---|---|---|
| 1 | El despacho de funciones libres entre módulos devolvía silenciosamente `Unit`/nil en tiempo de ejecución bajo el intérprete; afectaba a cada punto de llamada `mount X.{free_fn}` y `module.fn(args)`. | **cerrado** |
| 2 | `mount X.{public_const}` no registra el nombre para la generación de código, de modo que una importación entre módulos de un `public const` reporta una variable no definida. Solución alternativa: `mount X; X.CONST`. | parcial — la forma de montaje simple funciona; la forma selectiva no |
| 3 | Implementaciones paralelas de `UInt64` en `core.math.bits` provocaban anteriormente que la generación de código despachara a la implementación incorrecta bajo monomorfización. **Eliminado** al colapsar hacia el único hogar canónico (`core.sys.bitfield`); fijado en `regression_test.vr` para evitar su reintroducción. | cerrado |
| 4 | La compilación AOT puede reportar `undefined variable: <VariantName>` para una variante sin cualificar en una expresión `return` de la biblioteca estándar, como `resolution_for` en `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Cualificar la variante (`Resolution.RsSeconds`) es la solución alternativa documentada. | Abierto: los tipos de retorno de declaración deben alcanzar la búsqueda de variantes en posición de expresión. |

Estos defectos NO son específicos de `core.sys.bitfield`: son brechas fundacionales a nivel de lenguaje que se propagan en cascada a todo módulo que ejercita llamadas a funciones libres entre módulos. Cerrar cualquiera de ellos desbloquea cobertura en muchos módulos dependientes a la vez.

### MMIO — E/S mapeada en memoria {#mmio-memory-mapped-i-o}

```verum
// El modo indica lo que permite el hardware, no cómo se ordena el
// acceso — todo acceso MMIO es volátil por construcción.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, parametrizado por el modo en lugar de almacenarlo,
// y construido a partir de una dirección en tiempo de compilación.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Desde core.intrinsics.lowlevel.mmio, reexportado aquí.
fn volatile_load<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);
fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

fn barrier(kind: BarrierKind);
fn dmb();
fn compiler_barrier();
fn dsb();
fn isb();
```

Usa `volatile_load_acquire` cuando las operaciones de memoria posteriores deban seguir a la lectura del registro. Usa `volatile_store_release` cuando las operaciones anteriores deban preceder a la escritura del registro. `core.sys.mmio` también exporta `BarrierKind` para las llamadas a `barrier`. La implementación anfitriona actual de `barrier` tiene un cuerpo vacío.

### Interrupciones {#interrupts}

`core.sys.interrupt.InterruptCell<T>` almacena un valor. Un callback síncrono pasado a `try_with` toma la propiedad de ese valor y devuelve `(replacement, result)`. La celda instala el reemplazo y devuelve `Result.Ok(result)`. El resultado puede tomar prestado un valor proporcionado independientemente por el llamador.

```verum
mount core.sys.interrupt.InterruptCell;

fn increment(value: Int) -> (Int, Int) {
    let next = value + 1;
    (next, next)
}

fn main() {
    let cell: InterruptCell<Int> = InterruptCell.new(40);
    assert(cell.try_with(increment) is Result.Ok(41));
    assert(cell.try_with(increment) is Result.Ok(42));
}
```

Una llamada recursiva u otro llamador que intente actualizar la misma celda recibe `Result.Err(InterruptCellError.Busy)` de inmediato. Si el callback desenrolla (*unwinds*), el guarda libera la celda y el acceso posterior devuelve `InterruptCellError.Poisoned`. Un llamador con acceso exclusivo a la celda puede usar `get_mut()` para obtener `Result<&mut T, InterruptCellError>`.

`with_disabled` aplica la misma actualización dentro de una `CriticalSection`. Su guarda guarda y restaura la máscara local de interrupciones en destinos que implementan enmascaramiento de interrupciones de hardware. En un proceso alojado, el sistema operativo controla esa máscara y el cerrojo de la celda serializa las actualizaciones.

---

## Bloqueo de archivos por rango de bytes — `sys.locking` {#byte-range-file-locking-sys-locking}

Bloqueo consultivo por rango de bytes, tipado y seguro respecto a capacidades. Envuelve `fcntl(F_OFD_SETLK)` en Linux y macOS, y `LockFileEx` en Windows. Utilizado por [`core.database`](/es/docs/stdlib/database) para implementar el protocolo de bloqueo de 5 estados de SQLite.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // sin variante Unlock — unlock consume
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ hasta EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; debe consumirse
```

### Superficie principal {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Comodidad para bloqueos de un solo byte (PENDING_BYTE / RESERVED_BYTE de SQLite)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

La anotación **affine** en `LockHandle` es la superficie de seguridad: el identificador puede moverse pero no copiarse, y descartarlo sin llamar a `unlock` es un error de compilación. El bloqueo no puede filtrarse sobre el `fd` subyacente.

Consultivo en POSIX, obligatorio en Windows. NFS no está soportado: `try_lock` sobre un fd en NFS aflora como `IoError(OSError)` en lugar de devolver silenciosamente «éxito».

## Persistencia resistente a fallos — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Reexportaciones con nombre de las primitivas de durabilidad dentro de `sys.common`. El módulo dedicado permite a los llamadores declarar su intención en el punto de importación:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Función | Comportamiento |
|----------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Retorna solo después de que los datos estén en almacenamiento estable, no solo en la caché de páginas del SO. |
| `sync_directory(path)` | Abre el directorio en solo lectura, hace `fsync` y cierra. Requerido en POSIX tras `rename`/`unlink`/`creat` para que el cambio de nombre sobreviva a una pérdida de energía. Operación nula en Windows (NTFS registra las actualizaciones de directorio en diario de forma síncrona). |

Utilizado por [`core.database`](/es/docs/stdlib/database) entre el volcado de tramas WAL y el punto de control; por [`core.io.atomic_write`](/es/docs/stdlib/io) para el patrón de renombrado tras escritura; por cachés respaldadas en archivo en cualquier lugar. La distinción de `F_FULLFSYNC` importa en macOS: un `fsync()` ordinario en Darwin **no** vacía la caché de escritura del disco.

---

## Control de permisos (`#12` / P3.2) {#permission-gating-12-p3-2}

Todo intrínseco de llamada al sistema sin procesar (`syscall0..=syscall6`, `IntrinsicCategory.Syscall`) está registrado con el marcador `IntrinsicHint.RequiresPermission`. La generación de código consulta el marcador para insertar una compuerta `__permission_check(scope, target) -> Result<(), PermissionDenied>` antes del cuerpo del intrínseco, de modo que los contextos en lista de denegación (scripts aislados en sandbox, subrutinas con capacidades atenuadas) reciban un rechazo tipado en lugar de un acceso silencioso a recursos del SO.

El marcador se aplica a nivel del registro de intrínsecos mediante dos comprobaciones fijas:

- Todo intrínseco de categoría `Syscall` lleva la indicación; los nuevos añadidos sin ella fallan ruidosamente en tiempo de construcción del registro.
- Los intrínsecos de `Time`, `Platform` y `Logging` que casualmente lleven `IoEffect` NO DEBEN llevar `RequiresPermission`. Controlar esos obligaría a pasar cada `print()` y `monotonic_nanos()` por el enrutador de permisos sin ningún beneficio de seguridad (no hay objetivos de recursos controlados por el llamador).

La inserción de la comprobación del lado de la generación de código (con almacenamiento en caché por `(scope, target)` para una sobrecarga en caliente de ≤2 ns) es la fase siguiente.

## Módulos específicos de plataforma {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Llamadas al sistema directas (controladas — las 7 llevan IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Envoltorios comunes
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// Procesos
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// Sincronización
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// Tiempo
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// Controladores de E/S
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// Primitivas de sincronización (basadas en futex)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// FFI de libSystem.B
@extern("C") fn malloc(size: Int) -> *mut Byte
@extern("C") fn free(ptr: *mut Byte)
@extern("C") fn read(fd: Int, buf: *mut Byte, n: Int) -> Int

// Mach
type mach_port_t = UInt32;
fn mach_task_self() -> mach_port_t
fn mach_vm_allocate(task, addr, size, flags) -> KernReturn
fn mach_vm_deallocate(task, addr, size) -> KernReturn
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Los flujos estándar de Windows resuelven `FileDesc.STDIN`, `FileDesc.STDOUT` y `FileDesc.STDERR` mediante `GetStdHandle`. Otros descriptores de archivo portan sus identificadores Win32 existentes. Las lecturas y escrituras síncronas pasan un búfer de bytes a `ReadFile` o `WriteFile` e informan del recuento de bytes que suministra Windows. Una lectura que encuentra el fin de archivo o una tubería rota devuelve cero bytes.

`core.sys.windows.kernel32` importa `GetStdHandle`, `GetLastError`, `ReadFile` y `WriteFile` desde `kernel32.dll` con la convención de llamada del sistema. También declara APIs de archivos y memoria virtual como `CreateFileW`, `VirtualAlloc` y `VirtualFree`. Las APIs nativas de archivos como `NtCreateFile` se declaran en `core.sys.windows.ntdll`. El controlador de puerto de finalización de E/S de Windows está disponible como `core.sys.windows.IocpDriver`.

---

## Entornos de ejecución alternativos {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Asignador de pila (sin montículo / heap)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // reiniciar a la marca

// Resguardos asíncronos (capa síncrona)
// async {...}.await   compila a ejecución bloqueante
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Todas las operaciones de montículo devuelven None / error
// Async se elimina en compilación
// Utilizado para arranque de núcleo y gestores de arranque (bootloaders)
```

---

## Referencias cruzadas {#cross-references}

- **[mem](/es/docs/stdlib/mem)** — `os_alloc` alimenta el asignador de segmentos.
- **[io](/es/docs/stdlib/io)** — las operaciones de archivo llaman a través de `sys.file_ops`.
- **[net](/es/docs/stdlib/net)** — TCP/UDP usa `sys.net_ops` y el motor de E/S.
- **[async](/es/docs/stdlib/async)** — el ejecutor usa el motor de E/S para disponibilidad.
- **[intrinsics → runtime](/es/docs/stdlib/intrinsics)** — intrínsecos de bajo nivel de tiempo, TLS y llamadas al sistema.
