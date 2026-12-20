---
sidebar_position: 3
title: sys
description: "Arranque del núcleo V-LLSI: llamadas al sistema directas, motor de E/S y abstracciones de plataforma."
status: partial
locale: "es"
canonicalId: "stdlib/sys"
canonicalSha256: "adade1e67479ac63"
slug: "/es/docs/stdlib/sys"
---

# `core.sys` — Arranque del núcleo V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` es la interfaz del sistema operativo de más bajo nivel utilizada por módulos
de nivel superior como `io`, `net`, `async` y `mem`.

**V-LLSI** = Verum Low-Level System Interface (Interfaz de Sistema de Bajo Nivel de Verum). Sus límites de tiempo de ejecución AOT generado son:

- **Linux**: instrucciones `syscall` directas mediante `syscall6`.
- **macOS**: ABI estable de Apple mediante `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: asignador de pila, sin llamadas al sistema, stubs para asincronía.

Estos son requisitos para el código generado, no una afirmación de que toda ruta
AOT actual cumpla con ellos. El intérprete anfitrión puede usar libc/bibliotecas del sistema,
sujeto a la portabilidad de la CLI y a una semántica de API coherente. Véase
[Estado sin libc en AOT y límite de compatibilidad del anfitrión](/es/docs/architecture/no-libc-architecture).

La mayoría del código de usuario nunca importa `sys` directamente. Esta página está
dirigida a autores de entornos de ejecución, escritores de controladores e ingenieros de núcleo.

| Área | Archivos |
|---|---|
| Tipos comunes | `common.vr` |
| Enlaces crudos de llamadas al sistema | `core/intrinsics/runtime/os.vr` (ubicación canónica posterior a la migración; `core/sys/raw.vr` ya no existe). |
| Operaciones envueltas | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (cada uno monta los intrínsecos crudos de `core.intrinsics.runtime.os.{...}`). |
| Abstracción de E/S | `io_engine.vr` |
| Inicialización | `init.vr` |
| Señales | `signal.vr` |
| Control de hardware | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bloqueo de archivos por rango de bytes | `locking/mod.vr` (`LockHandle` RAII afín) |
| Persistencia segura ante fallos | `durability.vr` (`full_fsync`, `sync_directory`) |
| Entornos de ejecución alternativos | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (cargador de mapas y programas eBPF en Verum puro directamente sobre `SYS_BPF`, `SYS_PERF_EVENT_OPEN` y `SYS_IOCTL`). Admite tanto x86_64 como aarch64 — los números de llamada al sistema específicos de la arquitectura viven en `arch.vr` y son reexportados por `syscall.vr`; las llamadas heredadas exclusivas de x86_64 (`open`, `stat`, `mkdir`, …) están protegidas tras `@cfg(target_arch="x86_64")`, con las variantes portables `*at` (`openat`, `newfstatat`, `mkdirat`, …) disponibles en ambas. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Cobertura de plataformas {#platform-coverage}

`core.sys` es la capa más baja de la biblioteca: envoltorios delgados sobre el
sistema operativo, filtrados por plataforma. Lo que tiene disponible depende de la
plataforma para la que compile, y la brecha entre plataformas es lo suficientemente
amplia como para tenerla en cuenta en su planificación.

:::caution{title="La cobertura es específica del módulo y del destino"}

La tabla siguiente resume auditorías de módulos registradas; no es una revalidación
reciente entre plataformas. Lea cada fila junto con la página de su módulo y la
auditoría enlazada. Que un conjunto de pruebas pase en el intérprete no demuestra
compatibilidad nativa ni en Windows. En particular:

* La capa de archivos de Windows está incompleta. Por ejemplo, `core.io.file`
  selecciona las constantes de posición de archivo de Windows, pero sigue dependiendo
  de operaciones de archivo que carecen de implementación en Windows. Windows dispone de
  un iterador de directorios y enlaces para rutas anchas. Su comportamiento en tiempo de
  ejecución en Windows sigue sin verificarse. Véase [E/S de archivos](./io.md) para más detalles.
* Varias superficies de `core.sys` solo son alcanzables a través del intérprete;
  la ruta de compilación anticipada (AOT) para programas que montan un submódulo de la
  biblioteca estándar es una cuestión aparte que esta página no responde.

:::

## Tipos comunes {#common-types}

`OSError` expone los datos crudos de fallo de la plataforma a través de sus campos
públicos `code` y `message`. `OSError.from_code(code)` construye un error a partir de
un código nativo; `OSError.new(code, message)` conserva un mensaje de diagnóstico
suministrado. `kind()` devuelve una categoría `OSErrorKind` para el destino de
compilación. El tipo de categoría está disponible desde `core.sys.error` y
`core.sys.common`.

La clasificación utiliza constantes errno de Linux, errno de macOS o WinError de
Windows, incluidos los errores de Winsock en el dominio de Windows. Los mismos enteros
en distintos sistemas no tienen por qué significar el mismo fallo. `would_block()` e
`interrupted()` utilizan esta clasificación específica del destino. Los códigos no
reconocidos, y los destinos sin una tabla de clasificación declarada, devuelven
`OSErrorKind.Unknown`; el código `Int` original y el mensaje siguen disponibles. El
texto de diagnóstico no determina la categoría.

| Tipo | Significado |
|------|-------------|
| `OSError` | `code: Int` y `message: Text` nativos, con clasificación portable mediante `kind()`. |
| `FileDesc` | Tipo distinto que envuelve un descriptor de archivo `Int`. |
| `IOVec` | Dirección y longitud de un búfer de bytes para E/S vectorizada. |
| `PageSize` | Alias de `USize`. |
| `MemProt` | Permisos de lectura, escritura y ejecución. Use `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` o `READ_WRITE_EXEC` en `MemProt`. |
| `MapFlags` | Banderas de compartición y ubicación. `MapFlags.PRIVATE_ANON` crea una asignación anónima privada. `MapFlags.SHARED` comparte una asignación respaldada por archivo. |

### Constantes {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // o 16384 en aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Ayudantes multiplataforma de archivos y aleatoriedad — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Envoltorios de llamadas al sistema agnósticos de la plataforma que despachan hacia
`sys.linux` / `sys.darwin` / `sys.windows` bajo una única signatura. Estas son
las formas a las que realmente llaman los módulos de la biblioteca estándar en Verum
puro (`core.database.sqlite`, `core.security.aead`, `core.io.file`).

```verum
// E/S de archivos — todas posicionales, no alteran el desplazamiento del fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadatos de archivo
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilidad
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC en macOS, fdatasync en Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Bloqueos de archivo recomendados por rango de bytes (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Aleatoriedad criptográfica — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Todos los envoltorios llevan `IntrinsicHint.RequiresPermission`; la comprobación de
capacidades es responsabilidad del llamador (normalmente a través de
`sys.permissions`). Los errores son **`OSError` tipados** con el errno crudo más el
mensaje localizado.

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

Estas operaciones respaldan el asignador de segmentos en `mem`.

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

El código de usuario interactúa con esto mediante `provide` / `using` — véase
[Lenguaje → sistema de contextos](/es/docs/language/context-system).

### `core.sys.context_ops` — superficie cruda V-LLSI de TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Los envoltorios delgados en `core.sys.context_ops` se sitúan una capa por debajo de la
API tipada `ctx_*` anterior. Toman una ranura o un `type_id` crudo indexado por `Int`
y lo pasan directamente al intrínseco subyacente del intérprete / AOT. Use esta
superficie únicamente desde código de implementación del entorno de ejecución; el
código de usuario debe optar por la familia tipada `ctx_*` en su lugar.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // límite de arena por hilo V-LLSI

public fn tls_get(slot: Int) -> Int                    // leer ranura TLS
public fn tls_set(slot: Int, value: Int)               // escribir ranura TLS

public fn context_provide(type_id: Int, value: Int)    // apilar valor DI
public fn context_get(type_id: Int) -> Int             // provide más reciente para type_id
public fn context_end(type_id: Int)                    // desapilar el provide más reciente

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // desapilar el tope (Nivel 1 invoca el callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // truncar pila hasta depth
```

#### Contrato de Nivel 0 frente a Nivel 1 {#tier-0-vs-tier-1-contract}

| Operación | Nivel 0 (intérprete) | Nivel 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | ida y vuelta mediante `state.context_stack` | ida y vuelta mediante TCB por hilo |
| `context_provide` / `context_get` / `context_end` | ida y vuelta mediante `state.context_stack` | ida y vuelta mediante TCB por hilo |
| `defer_register` / `defer_run_to` / `defer_depth` | mantiene la pila `(fn_id, arg)` — seguimiento de profundidad preciso | mantiene la pila + despacho de callbacks de limpieza |
| `defer_execute` (invocación de callback) | **no se invoca** — el intérprete no puede sintetizar el despacho indirecto de `fn(Int) -> Int` | se invoca mediante la maquinaria de marcos de llamada |

El cableado del intérprete se cerró en esta rama — antes de la corrección, cada
intrínseco crudo anterior devolvía 0/nil constante, dejando la arena de contextos V-LLSI
totalmente inerte bajo Nivel 0. Véase `core-tests/sys/context_ops/audit.md` para el
informe de conformidad.

---

## Tipos de valor — `sys.io_engine` {#value-types-sys-ioengine}

Tipos de valor con tipos de refinamiento utilizados por el protocolo del motor de E/S siguiente.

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
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (tope de 1 año) |

| Descriptor de acceso | Devuelve |
|---|---|
| `d.as_nanos()` | `d.0` (identidad) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | se topa en `EngineDuration.MAX` |
| `d.saturating_sub(other)` | tiene piso en `EngineDuration.ZERO` |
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
        -> Result<Int{>= 0}, EngineIoError>;   // implementación por defecto sobre `wait`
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
    user_data: UInt64,              // el propio testigo del llamador, devuelto tal cual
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

Use `submit_one(op, user_data)` para transferir una operación a un controlador.
Para un lote, `submit(ops)` toma prestada una porción mutable de operaciones y sus
etiquetas de finalización. `OpBatch.submit_to` necesita un lote mutable. Su método
`as_slice()` proporciona acceso de solo lectura para inspección.

El controlador procesa el lote en orden. Un recuento exitoso identifica el prefijo
aceptado. Si la primera operación falla, el controlador devuelve un error. Mantenga
vivo cada búfer aceptado hasta que su operación finalice o se confirme la cancelación.
Mantenga exclusivos los búferes escribibles durante todo ese intervalo. El préstamo
mutable en el momento del envío por sí solo no garantiza el tiempo de vida de una
operación pendiente.

`op_timeout(ts)` toma su `TimeSpec` de dos campos por valor.

En Darwin, dos no-ops pueden llevar la misma etiqueta de 64 bits. Cada una produce una
finalización separada de cero bytes, y `user_data()` devuelve la etiqueta original. La
misma espera puede recoger un resultado inmediato y un evento de temporizador del
núcleo. La finalización genérica de lectura y escritura en Darwin sigue utilizando
notificaciones de disponibilidad. Use las API de lectura y escritura de descriptor
cuando necesite bytes transferidos.

`create_io_engine` toma una profundidad de cola y devuelve `some E: IOEngine`.

Selección por plataforma:

- **Linux**: `IoUringDriver` (respaldo: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` y `op_write(fd, buffer, offset)` conservan el
desplazamiento de bytes con signo. Pase `-1` para avanzar desde la posición actual del
archivo, `0` para empezar al principio o un desplazamiento positivo para E/S posicional.
Ambos constructores rechazan desplazamientos inferiores a `-1`.

En macOS, `KqueueDriver.add_read_oneshot(fd, token)` registra una notificación de
disponibilidad. `add_timer(id, milliseconds, token, oneshot)` registra un temporizador.
`poll(0)` devuelve inmediatamente, un tiempo de espera positivo se mide en milisegundos
y un tiempo de espera negativo espera indefinidamente. Lea `get_event(i)` para índices
inferiores al recuento devuelto. La finalización lleva el testigo original de 64 bits.
`close()` libera el descriptor y soltar un controlador vivo también lo cierra. Un
descriptor legible sigue necesitando una lectura para transferir sus bytes.

`create_io_engine` convierte los fallos de inicialización del backend en `EngineIoError`.
Use `EngineIoError.from_os(error)` para un `OSError`, o `EngineIoError.from_os_code(code)`
para un código `Int` nativo del destino de compilación. Ninguna conversión estrecha el
código a `Int32`.

Las categorías conocidas permanecen estructuradas; los errores sin categoría portable
conservan su código del SO y mensaje de diagnóstico en `Other`. Linux intenta epoll
cuando falla la inicialización de io_uring y devuelve el error de epoll si ese respaldo
también falla. La fábrica no conserva ambos fallos.

Estos conversores interpretan códigos errno o WinError, no valores NTSTATUS. La ruta
de finalización IOCP de Windows aún necesita una traducción correcta de NTSTATUS y
recuentos de bytes de finalización de ancho completo; el soporte portable de
clasificación de errores no demuestra la corrección de ese backend de finalización.

---


## Vigilante del sistema de archivos — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Supervisión nativa del sistema de archivos impulsada por eventos sobre la facilidad
del núcleo de cada plataforma:

| Plataforma | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (llamadas al sistema directas `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (superpuesto + WaitForMultipleObjects) |

Latencia submilisegundo, impulsada por el núcleo; sin sobrecarga de sondeo.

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
    /// Abre un vigilante nuevo. `Err` cuando el backend nativo no está
    /// disponible o no se pudo inicializar.
    public fn new() -> Result<FsWatcher, Text>;

    /// Añade una ruta al conjunto vigilado. La misma ruta puede añadirse más
    /// de una vez; los eventos se disparan una vez por registro.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Elimina una vigilancia añadida previamente. Eliminar una ruta que nunca
    /// se añadió devuelve `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Espera los siguientes eventos. Una LISTA VACÍA significa que venció el
    /// tiempo de espera, no un error. Tiempo de espera en milisegundos; `-1`
    /// bloquea indefinidamente.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

No hay `.watch()`, ni `.recv()`, ni `.recv_with_timeout()` — el conjunto vigilado se
gestiona con `add`/`remove` y los eventos se drenan con `wait`, que devuelve una LISTA
porque un solo despertar del núcleo puede traer varios. Una espera acotada es
`wait(ms)`; una bloqueante es `wait(-1)`.

:::caution{title="Todavía no se ejecuta en Nivel 0"}
`FsWatcher.new()` entra en pánico bajo el intérprete antes de que intervenga
ninguna actividad del sistema de archivos:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Los tipos están bien — `FsEventKind` y `FsEvent` se construyen, emparejan y
hacen ida y vuelta — al igual que el resto de la capa `sys` alrededor, que es lo
que hace que el fallo sea fácil de pasar por alto: leer y escribir archivos mediante
`io.file` funciona en el mismo programa. La signatura anterior es lo que declara
`core/`, y es contra lo que compila una compilación AOT; trate el comportamiento en
tiempo de ejecución como no verificado hasta que desaparezca este aviso.
:::

---

## Bloqueos de archivo por rango de bytes — `sys.locking` {#byte-range-file-locks-sys-locking}

Envoltorio tipado de alto nivel alrededor de las primitivas por plataforma fcntl /
`LockFileEx` en `sys.common`. La superficie orientada al usuario expresa el ciclo
de vida mediante un `LockHandle` afín que consume su receptor en `.unlock()` — liberar
sin desbloqueo explícito también es seguro (gestionado por `Drop`).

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

El protocolo de bloqueo de SQLite de 5 estados (SHARED / RESERVED / PENDING /
EXCLUSIVE) se construye sobre estas primitivas en
`core.database.sqlite.native.l0_vfs.locking`. Solo recomendado en POSIX; obligatorio en
Windows; NFS no es compatible.

---

## Persistencia segura ante fallos — `sys.durability` {#crash-safe-persistence-sys-durability}

Superficie de reexportación con nombres orientados a la intención sobre las primitivas
de durabilidad en `sys.common`. Los llamadores prefieren
`mount core.sys.durability.{full_fsync, sync_directory}` en lugar de acudir al espacio
de nombres común general, de modo que la intención sea visible en el punto de importación.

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
| Windows | `FlushFileBuffers(handle)` | sin operación (NTFS registra actualizaciones de dir en diario) |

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

// `SysInitPanicInfo`, y transporta la ubicación como tres campos simples
// en lugar de un `SourceLocation`. No hay identificador de hilo.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Las variantes de error nombran el subsistema que falló al arrancar, cada una con un
`reason` — no existen `InvalidConfig` ni `PlatformError`. La función `panic_impl`
nunca retorna.

La función insegura `core.sys.init.set_panic_handler` recibe un callback. El callback
recibe `&SysInitPanicInfo`, devuelve `()` y nunca debe entrar en pánico. El compilador
verifica que el callback se ejecute de forma síncrona y que soltar cada valor capturado
pueda completarse sin suspenderse.

Un envoltorio que acepte un `fn(&SysInitPanicInfo)` arbitrario pierde la garantía
sobre los valores capturados. Reenviar ese parámetro a `set_panic_handler` falla
incluso dentro de un bloque `unsafe`. Pase directamente una función síncrona con
nombre o registre un cierre donde el compilador pueda comprobar sus capturas.

---

## Operaciones de tiempo — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` es la capa a nivel de llamadas al sistema sobre la que se asienta
[`core.time`](/es/docs/stdlib/time). Dos tipos registro y una pequeña superficie de
funciones libres enrutan hacia tres funciones crudas decoradas con `@intrinsic`
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`) cuyo
tiempo de ejecución se implementa en
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(intérprete / Nivel 0) y `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
(AOT / Nivel 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Método | Devuelve | Semántica |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Lectura de reloj monótono — no negativa y no decreciente entre llamadas secuenciales. POSIX `clock_gettime(CLOCK_MONOTONIC)` / equivalente. |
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

Véase [la tabla de estado de módulos más abajo](#module-status) para conocer el estado
actual de las pruebas y los defectos bloqueantes. La superficie de API aritmética
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) es estable tanto en el intérprete como
en AOT. Toda API que toca el reloj (`SysTimeOpsInstant.now`, `sleep_*`,
`wall_clock_ms`) está actualmente bloqueada por el defecto de propagación del montaje
de intrínsecos puesto de manifiesto por el conjunto de pruebas de este módulo, auditado
en `core-tests/sys/time_ops/audit.md`.

---

## Operaciones de archivos — `sys.file_ops` {#file-operations-sys-fileops}

Capa delgada en el lado de Verum sobre las llamadas al sistema canónicas de archivos
POSIX. El nuevo tipo `OpenMode` empaqueta los patrones de bits canónicos de las
banderas `O_*` para que los llamadores no tengan que importar directamente constantes
específicas de la plataforma.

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
public fn write_file(path: Text, content: Text) -> Bool  // true en caso de éxito
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false si falta
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // centinela -1
```

El contrato de errores es intencionadamente con pérdida en esta capa: el llamador
recibe un `Maybe` o un `Bool` y se espera que consulte `errno` por separado si se
requiere propagación estructurada de errores. `core.io.fs` es la forma de nivel
superior que canaliza a través de `Result<T, OSError>`.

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

`args()` y `arg_count()` exponen la misma invocación que `core.base.env`. Use
`core.base.env.arg(i)` para acceso indexado opcional. Use `arg_unchecked(i)` cuando
el llamador haya establecido `0 <= i < arg_count()`. Un índice fuera de rango detiene
la ejecución.

La entrada de bajo nivel `init_process_args(argc, argv)` en `core.sys.common` y su
API de reenvío `core.base.env` son inseguras (`unsafe`). Acepta la tabla de argumentos
`*const *const Byte` propiedad del SO, no una referencia gestionada. El llamador debe
inicializarla una sola vez antes de iniciar otros hilos y mantener vivos la tabla y sus
cadenas terminadas en NUL durante toda la vida del proceso. Los descriptores de
obtención crudos de argumentos y entorno preservan ese contrato de propiedad; no
extienden el tiempo de vida de un búfer local. En macOS,
`core.sys.darwin.libsystem.process_environment()` lee la tabla de entorno del proceso;
los llamadores deben sincronizar el acceso con los cambios a ese entorno.

---

## TCP / UDP crudo — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Tipos de socket de respaldo únicamente para FFI. La API rica orientada al usuario
reside en [`core.net.tcp` / `core.net.udp`](/es/docs/stdlib/net) — aquí `RawTcpStream`,
`RawTcpListener` y `RawUdpSocket` son las formas crudas a las que el código de usuario
NO debe recurrir salvo que esté rodeando explícitamente el límite asíncrono de IoEngine
(por ejemplo, en arneses de prueba de bajo nivel).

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

El prefijo de nombre `Raw*` es obligatorio: antes del renombrado, los nombres simples
`TcpStream` / `TcpListener` / `UdpSocket` ocultaban silenciosamente la API rica
`core.net.*` y rompían la búsqueda del método `addr.port()`.

---

## Estado de los módulos {#module-status}

Cada módulo `core.sys.*` lleva un estado de conformidad explícito para que sepa en qué
puede confiar hoy frente a lo que aún está en curso. El estado es la tabla de verdad
sobre la superficie de API del módulo tal como la ejercita `core-tests/sys/<module>/`
tanto bajo `verum test --interp` (intérprete VBC de Nivel 0) como bajo
`verum test --aot` (LLVM AOT de Nivel 2).

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el umbral de cobertura que el inventario de conformidad fija para su calificación máxima: leyes algebraicas fijadas por pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de la auditoría del módulo aterrizados o encaminados. Un módulo **stable** asciende a **complete** cuando eso se cumple — ambos términos no son sinónimos. |
| **stable** | Todos los métodos públicos probados en conformidad. Leyes algebraicas fijadas mediante pruebas de propiedades exhaustivas o de dominio amplio. Integración entre módulos de la biblioteca estándar verificada. El intérprete y AOT coinciden en cada prueba. Seguro para depender de él en producción. |
| **partial** | Un subconjunto de la API pública está probado en conformidad. El resto se ejercita en `regression_test.vr` mediante pruebas marcadas con `@ignore` (o de estilo alternativo) que fijan los defectos concretos que bloquean la cobertura. La superficie de API no ignorada es segura; todo lo demás se documenta por módulo bajo «Defectos abiertos». |
| **regression-only** | El módulo está bloqueado por defectos de nivel de lenguaje o de biblioteca estándar aguas arriba. Las pruebas de API pública aún no pasan — solo existen regresiones con `@ignore` para fijar las formas de los errores. Evítelo en producción hasta su promoción. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no ha pasado por el conjunto de conformidad `core-tests/`. La página actual es una instantánea de mejor esfuerzo del código fuente; puede divergir del comportamiento en tiempo de ejecución. |
| **unverified** | El conjunto de conformidad no se ha ejecutado contra este módulo, de modo que nada en su fila es una medición. Distinto de **undocumented**: el módulo SÍ está encaminado hacia `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que empezó a exigirlo. |

| Módulo | Estado | Conjunto de conformidad |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la superficie a nivel de tipos está cubierta: `PAGE_SIZE`, los ayudantes de alineación de página, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` y las familias de constantes `ACCESS_*` / `SEEK_*` / `F_*LCK`, más los límites de ranuras de contexto. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — conjuntos de pruebas unitarias, de propiedades y de regresión cubren cada alias de la ABI de C (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) haciendo ida y vuelta a través de la construcción de nuevos tipos tupla y los centinelas `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — conjuntos de pruebas unitarias, de propiedades, de integración y de regresión todos cubiertos. El conjunto de propiedades barre viajes de ida y vuelta de bit único, máscara, máscara de campo y extracción-inserción. Llamar a una función libre a través de un límite de módulo devuelve aquí un valor real, algo que antes no hacía. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — las cinco variantes de `BarrierKind` y su despacho, `compiler_barrier`/`dmb`, las leyes de campo de bits de `MemoryFlags` (potencia de dos de un solo bit, disjunción por pares, OR combina hacia la unión, auto-OR idempotente) y `MemoryRegion.end`/`.contains` sobre el inicio, el centro, el extremo excluido y por debajo del inicio, todo en verde bajo `--interp`. La mitad de `BarrierKind` estuvo silenciosamente mal hasta hace poco y conviene saber cómo fallaba: un `match` cuyos brazos nunca coincidían caía al ÚLTIMO brazo, así que una comprobación que solo construía una variante pasaba. La prueba fijada ahora afirma el par — el mismo valor contra su brazo primero y contra su brazo al final — porque solo ese par distingue una coincidencia real de etiqueta de una caída por defecto. Las constantes de `MemoryFlags` y los ayudantes de `MemoryRegion` que las consumen siguen bloqueados por la brecha del verificador de tipos `TypeName.CONST.0`, la misma que afecta a `FileDesc.STDIN`. `MmioRegister<T, MODE>` y el estado fantasma `VerifiedRegister` quedan aplazados: necesitan un dispositivo real mapeado en memoria. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` admite actualizaciones de estado no bloqueantes, préstamos exclusivos y detección de una actualización fallida. `CriticalSection` en entorno alojado deja la máscara de interrupciones de hardware bajo control del SO. [Conjunto de conformidad de interrupciones](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — la API aritmética (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) está en verde tanto bajo el intérprete como bajo compilación anticipada (AOT), y la API de reloj (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) está en verde tras una corrección que sustituyó una dependencia fija por propagación real. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — patrones de bits de OpenMode (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + rutas de centinela de error (ruta ausente → None / -1 / false) fijados de extremo a extremo. Se sustituyó el obsoleto `mount super.raw.*` (que apuntaba al eliminado `core/sys/raw.vr` tras la migración) por el canónico `mount core.intrinsics.runtime.os.{__file_*_raw}`. Antes de la corrección, cada llamada a `__file_*_raw` compilaba silenciosamente a un stub tolerante de pánico. El viaje de ida y vuelta del camino feliz (escritura→lectura del mismo contenido) queda aplazado al conjunto de integración con dispositivo de directorio temporal. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — los nombres canónicos `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, evitando el ocultamiento de `core.net.*`), ida y vuelta de fd, y `connect` devolviendo `None` en puertos no enrutables están cubiertos. Los viajes de ida y vuelta con sockets reales siguen aplazados a la espera de un par de prueba. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — ProcessExitStatus.success ↔ code==0 + cortocircuito de fd inválido de Child + coherencia de args/arg_count fijados. La misma corrección arquitectónica. El camino feliz de spawn / run queda aplazado (necesita dispositivo portable en CI). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Conjuntos unitario, de propiedades, de integración y de regresión. Construcción del registro SpawnResult + identidad de proyección de cada campo en 8 configuraciones de captura (2^3 ternas Bool); disjunción del centinela fd -1 frente a fds válidos; tricotomía de pid de fork(2) mediante un ADT ForkOutcome propio; iteración de flota SpawnResult × List<SpawnResult> + embudo de error Result<SpawnResult, Text> + despacho de CaptureMode de 4 variantes + elevación Maybe<SpawnResult>. La superficie de llamadas al sistema en vivo (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + la ruta de Windows quedan aplazadas. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, la ida y vuelta de `tls_set`/`tls_get`, la terna de inyección de dependencias `context_provide`/`context_get`/`context_end` y el seguimiento de `defer_depth` están fijados de extremo a extremo y en verde bajo `--interp`. La ida y vuelta se comprueba en ambas polaridades: una ranura escrita mediante el envoltorio devuelve su valor al leerla, y una ranura en la que nada escribió sigue leyéndose ausente. Esa segunda mitad importa porque toda la superficie solía ser una no-operación para sus llamadores: el valor se registraba contra el marco de pila del envoltorio de la biblioteca estándar que llamaba al intrínseco, no contra el ámbito en el que el usuario escribió la llamada, de modo que al retornar de `tls_set` se descartaba. Un contexto escrito mediante esta superficie ahora vive hasta que se termina explícitamente o se sobrescribe, que es lo que hace la tabla de ranuras TLS de la plataforma bajo AOT, donde retornar de una función no limpia una ranura. La invocación del callback `defer_execute` sigue aplazada al Nivel 1: el intérprete tendría que sintetizar despacho indirecto para un puntero arbitrario `fn(Int) -> Int`. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — el intérprete de macOS entrega señales reales a callbacks de proceso y registros con ámbito. El ejecutable nativo de macOS también admite disposiciones ignoradas y por defecto. [Manejo de señales](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind de 5 variantes (Created/Modified/Deleted/Renamed/AttribChanged) + impl de Clone + ida y vuelta del registro FsEvent fijados. El conjunto de integración añade despacho exhaustivo de 5 variantes + predicado `is_content_mutation` (Created/Modified/Deleted frente a Renamed/AttribChanged) + reducción `events.iter().filter(content_mutation).count()` sobre List<FsEvent> + identidad de ida y vuelta en patrón de variante. FsWatcher.new() / add / remove / wait NO están cubiertos, y la razón no es la falta de un dispositivo: `FsWatcher.new()` entra en pánico bajo el intérprete con un stub entre módulos sin resolver antes de alcanzar ninguna actividad del sistema de archivos. Medido; véase el recuadro de precaución anterior. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — álgebra de anillo de EngineDuration (escalado from/as, suma/resta saturada, leyes de identidad) + partición de Fd (válido ↔ raw >= 0) + Fd.INVALID = -1 + registro TimeSpec fijados de extremo a extremo. El conjunto de integración añade saturating_add en el límite MAX + ida y vuelta EngineDuration ↔ TimeSpec en valores sub-segundo compuestos + embudo Fd × Maybe open(2) + patrón EngineDuration max-via-fold sobre List + elevación de TimeSpec mediante pattern-match de Maybe. Ida y vuelta del protocolo IOEngine + CompletionOp de 18 variantes + validación de refinamiento Port/BoundPort + RawSocketAddr V4/V6 aplazados. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError de 6 variantes (TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized) + leyes de Eq (reflexividad / simetría / consciente de carga útil) + contenido de .message fijados. `verum_init` / `verum_shutdown` / `panic_impl` aplazados (tiempo de arranque + tiempo de terminación; fuera de alcance para pruebas en proceso). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — las reexportaciones con nombres de intención (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) se resuelven mediante la cadena `public mount core.sys.common.X`. Embudo de error (`Result<(), OSError>` en fd inválido) fijado en full_fsync + data_only_fsync con el barrido de fd inválido. Ida y vuelta de camino feliz + porción de bytes CBGR de pread/pwrite/sync_directory aplazados. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — los contratos de datos de `FileLockKind`, `LockRegion` y `LockError` están cubiertos. Las leyes de región incluyen reflexividad, simetría, disjunción, adyacencia, solapamiento de un solo byte y el centinela `-1` de EOF. Las idas y vueltas reales de `try_lock`/`unlock` requieren un dispositivo de fd. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — valores canónicos errno de BSD (`EAGAIN=35`, `EWOULDBLOCK` con alias, `ENOENT=2` universal), predicados clasificadores con disjunción y comprobaciones totales sobre `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — constantes POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), álgebra de potencias de dos de `PROT_*`, partición `SEEK` y banderas específicas de Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`). FFI en vivo aplazada. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` potencias de dos de 3 bits (`DEFAULT=READ\|WRITE=3`, `ALL=7`) y comprobaciones de ancho de `KernReturn(Int32)`. FFI de Mach en vivo aplazada. |
| **`darwin/thread`** | **partial** | En macOS nativo, `DarwinThread.spawn` ejecuta un callback síncrono en un pthread nuevo con su propio TLS. El llamador debe mantener válido el argumento opaco mientras el trabajador lo usa. `join()` devuelve el resultado del trabajador, y un segundo join devuelve `DarwinThreadError.AlreadyJoined`. Un callback con capturas devuelve `DarwinThreadError.CapturedCallback` antes de crear el hilo. El intérprete informa que la ejecución aislada en pthread no es compatible. [Conjunto de conformidad](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — constantes `CLOCK_*_ID` (`MONOTONIC=6`, distinto de `1` en Linux), distinción por pares y cotas de rango del núcleo. Lectores de reloj en vivo aplazados. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — cada pthread posee un bloque de control precedido por una página nativa protegida. `guard_page_size()` devuelve el tamaño de página informado por libSystem. La creación y la búsqueda exponen punteros crudos válidos en el hilo llamador hasta la limpieza o la salida del hilo. `get_tid_fast()` lee el identificador de hilo del núcleo en caché desde esa asignación. Devuelve `None` antes de la inicialización y después de la limpieza. Los ceros en ranuras de contexto representan enlaces vacíos. El conjunto de conformidad cubre el tamaño de página, los límites de ranura y profundidad y las ocho variantes de `SysTlsError`. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — variantes `DarwinIoDriverError` y `DarwinIoOpKind`, `from_errno`, `is_retryable` y `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. La disponibilidad se comprueba con una tubería real, temporizadores de un solo disparo y un registro rechazado. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — equivalencia de rutas del módulo paraguas entre `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` y `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (distinto de `35` en Darwin), `EWOULDBLOCK≡EAGAIN`, distinción de secuencia POSIX baja `1..=30` y disjunción de predicados. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` específicos de Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) y distinción por pares. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — IDs de reloj de Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) y distinción por pares. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — constantes de vector auxiliar `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) e IDs consecutivos UID/EUID/GID/EGID. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — banderas `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` y disjunción por pares de potencias de dos. `clone(2)` en vivo aplazado. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — operaciones `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` y `MAX_CONTEXT_SLOTS=256`. TCB en vivo aplazado. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — constantes y banderas de bits `SETUP` / `ENTER` / `REGISTER` de `io_uring`. Anillo `io_uring` en vivo aplazado. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — constantes de ABI invariantes a la arquitectura (`TIOCGWINSZ`, operaciones `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, banderas de espera, operaciones futex). Números `SYS_*` y `syscall6` crudo aplazados. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — números `SYS_*` de aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, bloque consecutivo read/write, `SYS_FSYNC+1=SYS_FDATASYNC`). Valores de x86_64 protegidos. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — disjunción de `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, clasificación de `errno`, distinción de `CLOCK_*` y comprobaciones de divergencia entre plataformas. La validación AOT requiere un destino Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT `BpfError` de 8 variantes (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, leyes de `Eq`, embudos de agregación y despacho de clase de error consciente de errno. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — cargador de mapas `SYS_BPF` en Verum puro; inyectividad de discriminantes de `MapType` y etiquetas de cable, límites de `MapConfig`, campos de descriptor y formas de resultado/búfer de valores están cubiertos. El CRUD en vivo de la llamada al sistema `bpf(2)` requiere un anfitrión Linux con permisos BPF. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — cargador y acoplador de programas en Verum puro sobre `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` (UAPI `<linux/bpf.h>` para x86_64 y aarch64, cero libc, cero capas intermedias en C); discriminantes `ProgramType` y `AttachType`, idas y vueltas de bytecode y descriptor, fds distintos de enlace/programa, campos de licencia y formas de resultado de verificador/error están cubiertos. La carga y el acoplamiento en vivo requieren un anfitrión Linux. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — contratos de datos de reexportación del módulo paraguas y ensamblado en Verum puro de programas, mapas y enlaces XDP/TC/socket-filter/tracepoint/kprobe/cgroup están cubiertos. `load_program`, el acoplamiento y las operaciones de mapa en vivo requieren un anfitrión Linux. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — constantes `NTSTATUS` que abarcan los cuatro dominios de severidad, despacho por bits de severidad (`is_success` / `is_information` / `is_warning` / `is_error`), descriptores de acceso a campos de bits (`code` / `facility` / `status_code`), `to_win32_error`, `name()` y clasificadores de reintento/no-encontrado/acceso-denegado. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — constantes Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, manejadores estándar, `TLS_OUT_OF_INDEXES`) y disjunción de máscaras de bits. Enlaces FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) aplazados al ejecutor de Windows. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — nuevo tipo `Handle`, banderas de atributos de objeto `OBJ_*`, constantes estándar y de máscara de acceso `FILE_*` y códigos de disposición de `NtCreateFile`. Enlaces FFI `Nt*` aplazados al ejecutor de Windows. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, constantes de pila/página de guarda y ADT `WindowsTlsError` de 8 variantes con `Display`. Asignación de TCB y `TlsAlloc` aplazados al ejecutor de Windows. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — constantes de escala de tiempo, `WINDOWS_EPOCH_OFFSET` y aritmética y conversiones de `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` y `system_time` aplazados al ejecutor de Windows. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, constantes de estado `Once` y ADT `WindowsThreadError` de 11 variantes con `message()`. Primitivas de hilos/sincronización en vivo aplazadas al ejecutor de Windows. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — constantes de socket de Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) y disposiciones de `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Enlaces FFI `ws2_32.dll` aplazados al ejecutor de Windows. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, constantes de tiempo de espera e idas y vueltas de `WindowsIoToken`. `IocpDriver` y operaciones de E/S asíncronas aplazadas al ejecutor de Windows. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Alcance del módulo paraguas + preservación de valores a través de los 8 submódulos de windows — cada reexportación documentada (NtStatus + STATUS_* / constantes Handle de kernel32 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / constantes TLS / escalera de escala de tiempo / catálogo de divergencia de compatibilidad POSIX de winsock) se resuelve en tiempo de compilación y produce el valor esperado en tiempo de ejecución. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Conjuntos unitario, de propiedades, de integración y de regresión. Aritmética de incremento de StackAllocator (redondeo de alineación, asignaciones secuenciales, centinela OOM devuelve 0, semántica de reinicio) + invariante `used() + remaining() == capacity()` + remaining monótono decreciente + contrato de alineación respecto a la base del búfer + fijación de clase de defecto de que OOM NO avanza el desplazamiento. Invariantes de vacío/lleno/longitud de RingBuffer sobre capacidades positivas + cero. Despacho exhaustivo de 3 variantes de PanicAction. Integración: embudo OOM Maybe<Int> + patrón de tabla de estructuras de gestor de arranque + coexistencia de dos asignadores independientes + recolección de punteros List<Int> en orden ascendente. Push/pop MMIO volátil + rutas protegidas por `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / manejador Custom) aplazados a `vcs/specs/L0-critical/embedded/`. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Conjuntos unitario, de propiedades, de integración y de regresión. Identidad de `block_on` sobre los límites `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; identidad de ejecución en línea de `spawn_sync` sobre 3 formas de función; ciclo de vida de dos estados de `SyncChannel<T>` (Empty → Full(T) → Empty) + send sobre Full preserva el existente (fijación de clase de defecto) + recv sobre Empty es None + alternancia de N ciclos vuelve a Empty; barrido de identidad de carga útil de `NoOpMutex<T>` sobre el dominio `Int` + lock/unlock preserva el valor. Integración: tubería productor/consumidor SyncChannel que drena List<Int> en un acumulador + recolecta lo recibido de vuelta en List + patrón de retransmisión de 8 ciclos; carga útil de registro personalizado NoOpMutex<IntPair>. Verificación de puerta de modo de compilación `@cfg(runtime="none")` + rechazo en tiempo de compilación de `select!`/canales aplazados a `vcs/specs/L0-critical/`. |
| `mod.vr` (paraguas)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Conjuntos unitario, de propiedades, de integración y de regresión. Leyes de equivalencia de rutas: PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS. Invariantes de constantes (PAGE_SIZE positivo + potencia de dos + ≥ 4096; MAX_CONTEXT_SLOTS positivo + potencia de dos; USIZE_BITS múltiplo de byte + ≥ 32). Preservación de identidad de tipos entre el módulo paraguas y las rutas directas de submódulo para OSError, Fd, MemoryRegion, BarrierKind, MemoryFlags, InitError, TimeSpec, SysContextError, MemProt, MemoryOrdering, MapFlags. Reexportaciones condicionales por plataforma (linux/darwin/windows) + montajes de paraguas `@cfg(runtime=*)` aplazados a especificaciones vcs por plataforma. |

---

## Campos de bits y MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitivas de manipulación de bits {#core-sys-bitfield-bit-manipulation-primitives}

> **Estado: regression-only**.
>
> Las 8 funciones libres más `field_mask` y `USIZE_BITS` ya están en
> `core/sys/bitfield.vr` y enrutan a través de la reexportación
> `bitfield.{...}` de `core/sys/mod.vr`. La implementación es `pure`,
> `@inline(always)`, sin ramificaciones salvo en los límites documentados
> `width == 0` / `width >= USIZE_BITS` — bajo monomorfización cada llamada se
> colapsa en una o dos instrucciones de CPU y es elegible para plegado de
> constantes cuando los argumentos son constantes en tiempo de compilación.
>
> El conjunto de conformidad está **complete** — el defecto de despacho de
> funciones libres entre módulos está cerrado (véase
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Los conjuntos unitario, de propiedades, de integración y de regresión están todos
> en verde bajo `--interp`.
>
> **AOT:** dos defectos de compilador específicos de AOT que bloqueaban el módulo
> bitfield bajo `verum test --aot` quedaron cerrados — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): las funciones libres de bitfield se reexportan a
> través del paraguas `core.sys`, y la compilación estricta (AOT) fallaba al
> resolver `mount core.sys.{extract_bits}` (`E100 unbound variable`); y
> **D7** (`AOT-NOT-USIZE-1`): el operador NOT bit a bit `!mask` sobre un `USize`
> era rechazado por el verificador de tipos. Ambos están corregidos en `verum_types`
> (véase el catálogo de clases de defectos §21/§22 — repositorio verum, `docs/architecture/defect-class-catalogue.md`).
> El histograma de fallos AOT colapsó de ~2000 errores `unbound` + 147 `NOT` a cero
> de esas clases; queda pendiente una ejecución AOT en verde sostenida en un
> entorno de compilación estable.

#### Superficie de API canónica {#canonical-api-surface}

Todas las operaciones operan sobre `USize` — la palabra de campo de bits nativa de
la plataforma que se empareja con la lengua franca `to_bits / from_bits` del protocolo
`BitfieldElement`. En cualquier destino de 64 bits la reducción a LLVM es idéntica bit
a bit a `UInt64`; en destinos embebidos de 32 bits `USize` se estrecha a 32 bits y las
operaciones la siguen.

```verum
mount core.sys.bitfield;

// --- Constante de ancho de bits --------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operaciones de un solo bit --------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operaciones de máscara ------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operaciones de campo --------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabla de límites {#boundary-table}

Sea `N = USIZE_BITS`. Cada operación de campo extrae los casos límite de la ruta
crítica para que la llamada sea total sobre `0..=N` independientemente de las
peculiaridades del conjunto de instrucciones anfitrión.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (sin campo, sin cambio) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (completo) | `value` (lectura directa completa) | `bits` (sobrescritura completa) | `!0` (todos unos) |

La elevación de `width >= USIZE_BITS` existe porque LLVM define `shl ?, N` como
veneno (`poison`) cuando `N >= bit_width`; en x86_64 el silicio además enmascara la
cuenta de desplazamiento a `N-1`, produciendo `1 << 0 = 1` en lugar de «todos unos».
Sin esta elevación la expresión en la ruta crítica produciría comportamiento
indefinido (UB) en el límite; con ella, toda llamada queda definida.

#### Leyes algebraicas {#algebraic-laws}

Cada operación conlleva un contrato algebraico:

| Operación | Ley |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente**: aplicar dos veces con la misma máscara/índice equivale a aplicar una vez. |
| `toggle_bit` | **Autoinversa**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Ida y vuelta**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` para cualquier `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Unión disjunta**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` cuando `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Independencia de campos adyacentes**: deja inalterado cada bit fuera de `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` para todo `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (la forma de bit único es la forma de máscara especializada a una máscara unitaria). Lo mismo para `clear_bit` ↔ `clear_bits`. |

#### Contratos del llamador (NO exigidos en tiempo de ejecución) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  para operaciones *_bit
offset + width <= USIZE_BITS    para *_bits / extract / insert
width <= USIZE_BITS             para field_mask / extract / insert
```

Incumplir estos contratos produce silenciosamente el valor veneno de LLVM del
desplazamiento subyacente; los cálculos posteriores permanecen definidos pero con
basura. Los puntos de llamada de generación de código de bitfields demuestran estos
invariantes a partir de las anotaciones `@bits(N)` circundantes, de modo que las
comprobaciones en tiempo de ejecución serían pura sobrecarga.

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

Los protocolos sustentan los tipos `@bitfield` generados por el compilador (véase el
atributo `@bitfield` más abajo):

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

El compilador deriva automáticamente `Bitfield` para cualquier tipo anotado con
`@bitfield`. Los campos de un bitfield tienen una restricción absoluta: no se puede
tomar su dirección (`&field` está prohibido). Los bits totales deben alinearse a
límites de byte (o usar `@padding` explícito).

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

Ayudantes de verificación en tiempo de compilación (usados por la reducción de `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Defectos abiertos {#open-defects}

El conjunto de conformidad bajo `core-tests/sys/bitfield/` fija defectos a nivel de
lenguaje que impiden que el conjunto pase a verde en tiempo de ejecución; cada uno
tiene su propia tarea en la pista de implementación del lenguaje.

| # | Defecto | Estado |
|---|---|---|
| 1 | El despacho de funciones libres entre módulos devolvía silenciosamente `Unit`/nil en tiempo de ejecución bajo el intérprete — afectaba a cada punto de llamada `mount X.{free_fn}` y `module.fn(args)`. | **cerrado** |
| 2 | `mount X.{public_const}` no registra el nombre para la generación de código, por lo que una importación entre módulos de un `public const` informa de una variable no definida. Solución alternativa: `mount X; X.CONST`. | parcial — la forma de montaje simple funciona; la forma selectiva no |
| 3 | Implementaciones paralelas de UInt64 en `core.math.bits` provocaban anteriormente que la generación de código despachara a la implementación incorrecta bajo monomorfización. **Eliminado** al colapsar hacia la única ubicación canónica (`core.sys.bitfield`); fijado en `regression_test.vr` para evitar su reintroducción. | cerrado |
| 4 | La compilación AOT puede informar `undefined variable: <VariantName>` para una variante simple en una expresión de retorno de la biblioteca estándar, como `resolution_for` en `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Calificar la variante (`Resolution.RsSeconds`) es la solución alternativa documentada. | Abierto: los tipos de retorno de declaración deben alcanzar la búsqueda de variantes en posición de expresión. |

Estos defectos NO son específicos de `core.sys.bitfield` — son brechas
fundamentales a nivel de lenguaje que se propagan en cascada a cada módulo que
ejercita llamadas a funciones libres entre módulos. Cerrar cualquiera de ellos
desbloquea cobertura en muchos módulos descendentes a la vez.

### MMIO — E/S mapeada en memoria {#mmio-memory-mapped-i-o}

```verum
// El modo indica lo que permite el hardware, no cómo se ordena el acceso —
// todo acceso MMIO es volátil por construcción.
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

// De core.intrinsics.lowlevel.mmio, reexportado aquí.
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

Use `volatile_load_acquire` cuando las operaciones de memoria posteriores deban seguir
a la lectura del registro. Use `volatile_store_release` cuando las operaciones
anteriores deban preceder a la escritura del registro. `core.sys.mmio` también exporta
`BarrierKind` para las llamadas a `barrier`. La implementación anfitriona actual de
`barrier` tiene un cuerpo vacío.

### Interrupciones {#interrupts}

`core.sys.interrupt.InterruptCell<T>` almacena un valor. Un callback síncrono pasado a
`try_with` toma propiedad de ese valor y devuelve `(replacement, result)`. La celda
instala el reemplazo y devuelve `Result.Ok(result)`. El resultado puede tomar prestado
un valor suministrado independientemente por el llamador.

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

Una llamada recursiva u otro llamador que intente actualizar la misma celda recibe
`Result.Err(InterruptCellError.Busy)` inmediatamente. Si el callback desenrolla la
pila, el guarda libera la celda y el acceso posterior devuelve
`InterruptCellError.Poisoned`. Un llamador con acceso exclusivo a la celda puede usar
`get_mut()` para obtener `Result<&mut T, InterruptCellError>`.

`with_disabled` aplica la misma actualización dentro de una `CriticalSection`. Su
guarda salva y restaura la máscara local de interrupciones en destinos que implementan
enmascaramiento de interrupciones por hardware. En un proceso alojado, el sistema
operativo controla esa máscara y el cerrojo de la celda serializa las actualizaciones.

---

## Bloqueo de archivos por rango de bytes — `sys.locking` {#byte-range-file-locking-sys-locking}

Bloqueo recomendado por rango de bytes, tipado y seguro respecto a capacidades.
Envuelve `fcntl(F_OFD_SETLK)` en Linux y macOS, y `LockFileEx` en Windows. Utilizado por
[`core.database`](/es/docs/stdlib/database) para implementar el protocolo de bloqueo de
5 estados de SQLite.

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

// Comodidad para bloqueos de un solo byte (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

La anotación **affine** en `LockHandle` es la superficie de seguridad: el manejador
puede moverse pero no copiarse, y soltarlo sin llamar a `unlock` es un error de
compilación. El bloqueo no puede filtrarse sobre el fd subyacente.

Recomendado en POSIX, obligatorio en Windows. NFS no es compatible — `try_lock` sobre
un fd en NFS emerge como `IoError(OSError)` en lugar de devolver silenciosamente «éxito».

## Persistencia segura ante fallos — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Reexportaciones con nombre de las primitivas de durabilidad dentro de `sys.common`. El
módulo dedicado permite a los llamadores declarar su intención en el punto de
importación:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Función | Comportamiento |
|---------|----------------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Devuelve solo después de que los datos estén en almacenamiento estable — no solo en la caché de páginas del SO. |
| `sync_directory(path)` | Abre el directorio en solo lectura, hace `fsync` sobre él y cierra. Obligatorio en POSIX tras `rename`/`unlink`/`creat` para que el cambio de nombre sobreviva a un corte de corriente. Sin operación en Windows (NTFS registra actualizaciones de directorio en diario de forma síncrona). |

Utilizado por [`core.database`](/es/docs/stdlib/database) entre el vaciado de tramas
WAL y el punto de control; por [`core.io.atomic_write`](/es/docs/stdlib/io) para el
patrón renombrar-tras-escribir; y por cachés respaldadas por archivos en cualquier lugar.
La distinción `F_FULLFSYNC` importa en macOS — el `fsync()` ordinario en Darwin **no**
vacía la caché de escritura del disco.

---

## Control de permisos {#permission-gating-12-p3-2}

Todo intrínseco de llamada al sistema cruda (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) se registra con el marcador
`IntrinsicHint.RequiresPermission`. La generación de código consulta el marcador para
insertar una puerta `__permission_check(scope, target) -> Result<(), PermissionDenied>`
antes del cuerpo del intrínseco, de modo que los contextos restringidos (scripts en
entorno aislado, subrutinas con capacidades atenuadas) reciban un rechazo tipado en
lugar de un acceso silencioso a recursos del SO.

El marcador se exige a nivel de registro de intrínsecos mediante dos comprobaciones
fijadas:

- Todo intrínseco de categoría `Syscall` lleva la indicación; los nuevos añadidos sin
  ella fallan de forma explícita al construir el registro.
- Los intrínsecos `Time`, `Platform` y `Logging` que casualmente llevan `IoEffect` NO
  DEBEN llevar `RequiresPermission`. Protegerlos forzaría cada `print()` y
  `monotonic_nanos()` a pasar por el enrutador de permisos sin ningún beneficio de
  seguridad (sin destinos de recursos controlados por el llamador).

La inserción de comprobaciones en el lado de la generación de código (con caché por
`(scope, target)` para una sobrecarga en caliente de ≤2 ns) es la fase siguiente.

## Módulos específicos de plataforma {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Llamadas al sistema directas (protegidas — las 7 llevan IntrinsicHint.RequiresPermission)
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

#### Cargador eBPF de Linux en Verum puro (`sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `program.vr`, `map.vr`, `error.vr`) implementa
la carga de programas eBPF de Linux, las operaciones CRUD de mapas (`lookup` /
`update` / `delete`) y el acoplamiento (XDP, TC, *socket filter*, *tracepoint*,
*kprobe* y *cgroup*) directamente en Verum puro sobre llamadas al sistema en
bruto `SYS_BPF`, `SYS_PERF_EVENT_OPEN` y `SYS_IOCTL` conforme a la UAPI
`<linux/bpf.h>` de x86_64 y aarch64, sin libc ni capas intermedias en C/C++.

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

Los flujos estándar de Windows resuelven `FileDesc.STDIN`, `FileDesc.STDOUT` y
`FileDesc.STDERR` con `GetStdHandle`. Otros descriptores de archivo portan sus
manejadores Win32 existentes. Las lecturas y escrituras síncronas pasan un búfer de
bytes a `ReadFile` o `WriteFile` e informan del recuento de bytes que suministra
Windows. Una lectura que encuentra fin de archivo o una tubería rota devuelve cero bytes.

`core.sys.windows.kernel32` importa `GetStdHandle`, `GetLastError`, `ReadFile` y
`WriteFile` desde `kernel32.dll` con la convención de llamada del sistema. También
declara API de archivos y memoria virtual como `CreateFileW`, `VirtualAlloc` y
`VirtualFree`. Las API nativas de archivos como `NtCreateFile` se declaran en
`core.sys.windows.ntdll`. El controlador de puerto de finalización de E/S de Windows
está disponible como `core.sys.windows.IocpDriver`.

---

## Entornos de ejecución alternativos {#alternative-runtimes}

### Entorno integrado (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Asignador de pila (sin montículo)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // restablecer a marca

// Stubs asíncronos (capa síncrona)
// async {...}.await   compila a ejecución bloqueante
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Todas las operaciones de montículo devuelven None / error
// La asincronía se elimina al compilar
// Usado para arranque del núcleo y gestores de arranque
```

---

## Referencias cruzadas {#cross-references}

- **[mem](/es/docs/stdlib/mem)** — `os_alloc` alimenta el asignador de segmentos.
- **[io](/es/docs/stdlib/io)** — las operaciones de archivos llaman a través de `sys.file_ops`.
- **[net](/es/docs/stdlib/net)** — TCP/UDP utiliza `sys.net_ops` y el motor de E/S.
- **[async](/es/docs/stdlib/async)** — el ejecutor utiliza el motor de E/S para disponibilidad.
- **[intrinsics → runtime](/es/docs/stdlib/intrinsics)** — intrínsecos de tiempo, TLS y llamadas al sistema de bajo nivel.
