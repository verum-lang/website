---
sidebar_position: 3
title: sys
description: "Bootstrap del kernel V-LLSI — syscall dirette, motore di I/O e astrazioni di piattaforma."
status: partial
status_detail: "I binding alle syscall di piattaforma, i bridge OS per tempo/processi/memoria e le astrazioni V-LLSI dispongono di copertura partial su interprete e nativo su Linux, macOS e Windows; i moduli embedded e no-runtime sono filtrati a build-time e testati separatamente."
locale: "it"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/it/docs/stdlib/sys"
---

# `core.sys` — Bootstrap del kernel V-LLSI {#core-sys-v-llsi-kernel-bootstrap}

`sys` è l'interfaccia di sistema operativo di livello più basso utilizzata dai moduli di livello superiore
come `io`, `net`, `async` e `mem`.

**V-LLSI** = Verum Low-Level System Interface. I suoi confini del runtime AOT
generato sono:

- **Linux**: istruzioni dirette `syscall` / `svc #0` tramite `syscall_raw`.
- **macOS**: ABI stabile di Apple tramite `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: bump allocator, nessuna syscall, stub per async.

Questi sono requisiti per il codice generato, non l'affermazione che ogni percorso
AOT attuale vi si conformi. L'interprete host può utilizzare libc o librerie di sistema,
nel rispetto della portabilità della CLI e di una semantica API coerente. Si veda
[stato zero-libc AOT e confine di compatibilità host](/it/docs/architecture/no-libc-architecture).

La maggior parte del codice utente non importa mai `sys` direttamente. Questa pagina è destinata agli autori
di runtime, agli sviluppatori di driver e agli ingegneri di kernel.

### Scegliere una superficie `core.sys` {#choosing-a-sys-surface}

| Obiettivo | Preferisci | Note |
|---|---|---|
| I/O portabile su file, processi, tempo o socket nelle applicazioni | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | API di livello più alto costruite su `core.sys` con ergonomia portabile |
| Descrittori a basso livello portabili, errori e operazioni OS incapsulate | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` multipiattaforma e astrazioni per multiplexer |
| Syscall specifiche per piattaforma, API Mach/Win32 o eBPF Linux | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Protette da `@cfg(target_os = "...")`; verifica la copertura delle piattaforme sotto |
| Bare-metal, firmware, registri MMIO o target no-runtime | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Esclusi dal bake predefinito dell'host; abilitati sotto profili bare-metal/embedded |

## Avvio rapido {#quick-start}

Classifica i codici di errore grezzi del sistema operativo di destinazione in valori portabili `OSErrorKind` e incapsula i descrittori di file grezzi in `FileDesc`:

```verum
mount core.sys.common.{OSError, OSErrorKind, FileDesc};

fn main() {
    // Portable classification of a raw target error code
    let custom = OSError.new(99999, "unmapped platform code");
    assert_eq(custom.code, 99999);
    assert(custom.kind() is OSErrorKind.Unknown);
    assert(!custom.would_block());
    assert(!custom.interrupted());

    // Distinct FileDesc wrapper over raw OS descriptors
    let stdout = FileDesc.from_raw(1);
    assert_eq(stdout.as_raw(), 1);
}
```

### Stratificazione ad anelli {#ring-layering}

| Sottomodulo | Anello | Ruolo |
|---|---|---|
| `core.sys` (ombrello, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Anello 1 (`platform`, coesivo)** | Confine delle syscall del SO, ABI, TLS e hardware (coesivo con `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Anello 2 (`data`)** | Wrapper `InterruptCell<T>` e `CriticalSection` costruiti su `core.sync`. |
| `core.sys.signal` | **Anello 3 (`runtime`)** | ADT `Signal`, disposizioni, `SignalFlag`, `SignalRegistration` e dispatch dei segnali per worker asincroni (`core.signal` si appoggia direttamente a questo modulo). |

| Area | File |
|---|---|
| Tipi comuni e tassonomia degli errori | `common.vr`, `error.vr` (`OSErrorKind`) |
| Alias interi C-ABI FFI | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Binding raw per syscall | `core/intrinsics/runtime/os.vr` (sede canonica; `core/sys/raw.vr` non esiste più). |
| Operazioni incapsulate | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (ciascuno monta gli intrinsic raw da `core.intrinsics.runtime.os.{...}`). |
| Avvio nativo di processi fork-safe | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| Astrazione di I/O e monitoraggio del FS | `io_engine.vr`, `fs_watch.vr` |
| Inizializzazione | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Segnali | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Controllo hardware | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Locking su intervalli di byte su file | `locking/mod.vr` (`LockHandle` affine RAII) |
| Persistenza resistente ai crash | `durability.vr` (`full_fsync`, `sync_directory`) |
| Runtime alternativi | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — caricatore di mappe e programmi eBPF in puro Verum direttamente su `SYS_BPF`, `SYS_PERF_EVENT_OPEN` e `SYS_IOCTL`). Supporta sia x86_64 sia aarch64 — i numeri di syscall specifici dell'architettura risiedono in `arch.vr` e sono riesportati da `syscall.vr`; le syscall legacy solo x86_64 (`open`, `stat`, `mkdir`, …) sono protette da `@cfg(target_arch="x86_64")`, con le varianti portabili `*at` (`openat`, `newfstatat`, `mkdirat`, …) disponibili su entrambe. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Copertura delle piattaforme {#platform-coverage}

`core.sys` è lo strato più basso della libreria: wrapper sottili sul
sistema operativo, selezionati per piattaforma. Ciò che è disponibile dipende dalla
piattaforma per cui si compila e il divario tra le piattaforme è abbastanza ampio
da doverlo pianificare in anticipo.

L'ombrello `core.sys` insieme a tutti i moduli di piattaforma Linux (`core.sys.linux.*`) e
Windows (`core.sys.windows.*`) superano l'ammissione dei sorgenti sui
rispettivi target triple (`@cfg(target_os = "linux")` e
`@cfg(target_os = "windows")`); il comportamento a runtime sugli host di destinazione è tracciato
separatamente per ciascun modulo qui sotto.

:::caution{title="La copertura è specifica per il modulo e il target"}

La tabella seguente riassume gli audit registrati per i moduli; non costituisce una nuova
rivalidazione multipiattaforma. Leggi ogni riga insieme alla pagina del rispettivo modulo e
all'audit collegato. Il superamento di una suite sotto interprete non dimostra il supporto nativo o
Windows. In particolare:

* I binding delle syscall per Windows (`core.sys.windows.*`) e i wrapper per
  directory e percorsi wide di `core.io.file` / `core.io.fs` superano l'ammissione
  dei sorgenti `@cfg(target_os = "windows")`, ma il comportamento a runtime su host
  Windows rimane non verificato in CI. Vedi [I/O su file](./io.md) per i dettagli.
* Diverse superfici di `core.sys` sono raggiungibili solo tramite
  l'interprete; il percorso ahead-of-time per i programmi che montano un
  sottomodulo della libreria standard è una questione separata cui questa pagina non
  risponde.

:::

## Tipi comuni {#common-types}

`OSError` espone i dati raw di errore della piattaforma tramite i suoi campi pubblici `code` e
`message`. `OSError.from_code(code)` costruisce un errore a partire da un codice
nativo; `OSError.new(code, message)` conserva un messaggio diagnostico fornito.
`kind()` restituisce una categoria `OSErrorKind` per il target di compilazione. Il
tipo della categoria è disponibile da `core.sys.error` e `core.sys.common`.

La classificazione utilizza le costanti errno di Linux, errno di macOS o WinError di Windows,
inclusi gli errori Winsock nel dominio Windows. Interi uguali su sistemi
diversi non indicano necessariamente lo stesso errore. `would_block()` e `interrupted()`
utilizzano questa classificazione specifica per target. I codici non riconosciuti, e i target
privi di una tabella di classificazione dichiarata, producono `OSErrorKind.Unknown`; il
codice `Int` originale e il messaggio rimangono disponibili. Il testo diagnostico non
determina la categoria.

| Tipo | Significato |
|------|---------|
| `OSError` | `code: Int` e `message: Text` nativi, con classificazione portabile tramite `kind()`. |
| `FileDesc` | Tipo distinto che incapsula un descrittore di file `Int`. |
| `IOVec` | Indirizzo e lunghezza di un buffer di byte per I/O vettoriale. |
| `PageSize` | Alias di `USize`. |
| `MemProt` | Permessi di lettura, scrittura ed esecuzione. Usa `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` o `READ_WRITE_EXEC` su `MemProt`. |
| `MapFlags` | Flag di condivisione e posizionamento. `MapFlags.PRIVATE_ANON` crea una mappatura anonima privata. `MapFlags.SHARED` condivide una mappatura basata su file. |
| `SysMemoryOrdering` | Enum di ordinamento della memoria a basso livello in `core.sys.common`, riesportato come `core.sys.SysMemoryOrdering` (prefissato intenzionalmente per non oscurare `core.sync.atomic.MemoryOrdering`). |

### Tassonomia portabile degli errori del SO — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` classifica i codici di errore raw del sistema operativo target (`errno` su Linux/macOS, `WinError` Win32/Winsock su Windows) nell'enum a 15 varianti `OSErrorKind` senza confondere le tabelle numeriche tra piattaforme:

| Variante | `errno` Linux / macOS | `WinError` / Winsock Windows |
|---|---|---|
| `WouldBlock` | `EAGAIN` | `ERROR_IO_PENDING`, `WSAEWOULDBLOCK` |
| `Interrupted` | `EINTR` | `WSAEINTR` |
| `NotFound` | `ENOENT` | `ERROR_FILE_NOT_FOUND`, `ERROR_PATH_NOT_FOUND` |
| `AlreadyExists` | `EEXIST` | `ERROR_FILE_EXISTS`, `ERROR_ALREADY_EXISTS` |
| `InvalidInput` | `EINVAL` | `ERROR_INVALID_PARAMETER`, `WSAEINVAL` |
| `PermissionDenied` | `EACCES`, `EPERM` | `ERROR_ACCESS_DENIED`, `WSAEACCES` |
| `ConnectionRefused` | `ECONNREFUSED` | `ERROR_CONNECTION_REFUSED`, `WSAECONNREFUSED` |
| `ConnectionReset` | `ECONNRESET` | `WSAECONNRESET` |
| `BrokenPipe` | `EPIPE` | `ERROR_BROKEN_PIPE` |
| `TimedOut` | `ETIMEDOUT`, `ETIME` | `ERROR_SEM_TIMEOUT`, `WAIT_TIMEOUT`, `ERROR_TIMEOUT`, `WSAETIMEDOUT` |
| `NotSupported` | `ENOSYS`, `ENOTSUP`, `EOPNOTSUPP` | `ERROR_NOT_SUPPORTED`, `WSAEOPNOTSUPP` |
| `Cancelled` | `ECANCELED` | `ERROR_OPERATION_ABORTED` |
| `NotConnected` | `ENOTCONN` | `WSAENOTCONN` |
| `EndOfFile` | — | `ERROR_HANDLE_EOF` |
| `Unknown` | Qualsiasi altro codice o target non dichiarato | Qualsiasi altro codice |

### Alias interi C-ABI — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Ogni blocco `extern` in `core/sys/{linux,darwin,windows}` utilizza i tuple newtype C-ABI a larghezza vincolata da `core.sys.cabi` anziché l'`Int` naturale a 64 bit di Verum, prevenendo mancate corrispondenze ABI ai confini FFI:

| Tipo Verum | Tipo sottostante | Tipo C / POSIX | Usi comuni |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Descrittori di file, numeri di segnale, `errno`, flag |
| `CUInt` | `(UInt32)` | `unsigned int` | Conteggi e flag senza segno |
| `CLong` | `(Int)` | `long` (POSIX a 64 bit) | `time_t`, interi long a larghezza nativa di registro |
| `CULong` | `(UInt)` | `unsigned long` (POSIX a 64 bit) | `ino_t`, `nlink_t`, dimensioni |
| `CSize` | `(USize)` | `size_t` | Lunghezze di buffer, dimensioni di allocazione |
| `CSSize` | `(Int)` | `ssize_t` | Conteggi di ritorno di `read`/`write`/`recv`/`send` (`-1` su errore) |
| `COff` | `(Int)` | `off_t` | Offset di `lseek` e `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Bit di modalità di `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | ID di processo e thread (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | ID utente e gruppo |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Lunghezze di indirizzi in `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | fd POSIX (`int`) | Alias raw universale per fd; sentinelle `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Costanti {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // usa core.sys.page_size() per la dimensione di pagina OS a runtime
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Helper multipiattaforma per file e casualità — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Wrapper di syscall indipendenti dalla piattaforma che smistano verso `sys.linux` /
`sys.darwin` / `sys.windows` sotto un'unica firma. Questa è
la forma effettivamente chiamata dai moduli della stdlib in puro Verum (`core.database.sqlite`,
`core.security.aead`, `core.io.file`).

```verum
// I/O su file — tutto posizionale, non altera l'offset del fd
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Metadati dei file
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Durabilità
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC su macOS, fsync su Linux (data_only_fsync chiama fdatasync)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Lock consultivi su intervalli di byte su file (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Casualità crittografica — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Tutti i wrapper recano `IntrinsicHint.RequiresPermission`; il controllo delle
capability è imposto dal contesto del chiamante e dalle verifiche delle capability
del compilatore. Gli errori sono **`OSError` tipizzati** con codice raw della
piattaforma più messaggio localizzato.

`random_bytes(buf)` riempie `buf` dal CSPRNG della piattaforma: syscall dirette
`getrandom(2)` con retry su `EINTR` su Linux, `core.sys.darwin.libsystem.safe_getentropy`
in blocchi da 256 byte su macOS e `BCryptGenRandom` su Windows.
`safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` smista
tramite `@intrinsic("sys_getentropy", buf, len)` sia in Livello 0 sia in Livello 1 AOT,
validando `0 <= len <= 256` e un `buf` non nullo per `len > 0`. In Livello 1 AOT,
`verum_sys_getentropy` attinge dall'entropia OS specifica del target triple — `getentropy` su Darwin
con `__error`, ciclo syscall inline diretto `SYS_GETRANDOM` su Linux con retry su
`-EINTR`, `ProcessPrng` su Windows e `-ENOSYS` sui target non supportati — senza
alcun fallback a riempimento con zeri e senza libc al di fuori delle ABI OS documentate.

## Allineamento di pagina {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Memoria del sistema operativo {#os-memory}

Allocazione diretta multipiattaforma sul sistema operativo in `core.sys.common` (supportata da `mmap` /
`VirtualAlloc`, aggirando CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Queste funzioni alimentano l'allocatore a segmenti in `mem`. Le chiamate di protezione e
consultive specifiche della piattaforma (`mmap`, `munmap`, `mprotect`, `madvise` su Linux/Darwin;
`VirtualAlloc`, `VirtualFree`, `VirtualProtect` su Windows) risiedono in
`core.sys.linux.mem`, `core.sys.darwin.libsystem` e
`core.sys.windows.kernel32`.

---

## Thread e TLS {#threads-and-tls}

Helper multipiattaforma per thread e CPU esportati da `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // TID nativo del sistema operativo (core.sys.common)
public fn num_cpus() -> Int                  // numero di CPU online (core.sys)
```

La creazione dei thread del sistema operativo e la sincronizzazione a basso livello risiedono nei moduli specifici del target:

| Modulo di piattaforma | Tipi di thread ed helper | Tipi di sincronizzazione |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (alias per `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (riesportato da `core.sys` come `spawn_thread`), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (alias per `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (gli alias senza prefisso `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` sono riesportati da `core.sys.windows`) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (thread-local storage) {#tls-thread-local-storage}

I moduli di bootstrap TLS per singola piattaforma (`core.sys.linux.tls`, `core.sys.darwin.tls`,
`core.sys.windows.tls`) gestiscono il blocco di controllo per thread (`ThreadControlBlock`
/ `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) tramite `init_main_thread_tls`, `create_thread_tls`,
`cleanup_thread_tls`, `get_current_tcb`, `get_tid_fast` e
`check_stack_guard`, oltre alle operazioni sugli slot di contesto per thread (`ctx_get`,
`ctx_set`, `ctx_clear`, `ctx_push`, `ctx_pop`). Su Linux, `core.sys.linux.tls`
legge e scrive i campi del TCB tramite gli intrinsic TLS di basso livello del runtime
(`tls_read_ptr`, `tls_write_ptr`, `tls_read_i32`, `tls_write_i32`,
`tls_read_usize`, `tls_write_usize`).

---

## Sistema di contesti (archiviazione V-LLSI) {#context-system-v-llsi-storage}

Il sistema dinamico `using` / `provide` memorizza i propri binding negli slot di contesto
TLS per thread (`MAX_CONTEXT_SLOTS = 256`, `CONTEXT_STACK_DEPTH = 8`), supportati dagli
intrinsic di slot e frame VBC/AOT (`ctx_slot_get_pointer`,
`ctx_slot_set_pointer`, `ctx_slot_clear`, `context_frame_push`,
`context_frame_pop`).

```verum
public type SysContextError is
    | SlotNotFound { slot: UInt8 }
    | SlotOverflow { slot: UInt8 }
    | StackOverflow { depth: Int }
    | TlsNotInitialized
    | InvalidSlot { slot: Int }
    ;

public fn ctx_get(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_get_mut(slot: UInt8) -> Maybe<&unsafe Byte>;
public fn ctx_set(slot: UInt8, value: &unsafe Byte);
public fn ctx_has(slot: UInt8) -> Bool;
public fn ctx_clear(slot: UInt8);
public fn ctx_push_frame() -> Result<&unsafe Byte, SysContextError>;
public fn ctx_pop_frame();
```

Il codice utente interagisce con questo meccanismo tramite `provide` / `using` — vedi
[Linguaggio → sistema di contesti](/it/docs/language/context-system).

### `core.sys.context_ops` — superficie raw V-LLSI TLS + DI {#core-sys-contextops-raw-v-llsi-tls-di-surface}

I wrapper sottili in `core.sys.context_ops` si trovano un livello sotto
l'API tipizzata `ctx_*` descritta sopra. Accettano uno slot o `type_id` raw indicizzato da `Int`
e lo passano direttamente all'intrinsic sottostante dell'interprete / AOT.
Usa questa superficie solo dal codice di implementazione del runtime;
il codice utente dovrebbe preferire la famiglia tipizzata `ctx_*`.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // limite dell'arena per thread V-LLSI

public fn tls_get(slot: Int) -> Int                    // legge lo slot TLS
public fn tls_set(slot: Int, value: Int)               // scrive lo slot TLS

public fn context_provide(type_id: Int, value: Int)    // inserisce il valore DI nello stack
public fn context_get(type_id: Int) -> Int             // provide più recente per type_id
public fn context_end(type_id: Int)                    // rimuove il provide più recente

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // estrae la cima (Livello 1 invoca il callback)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // tronca lo stack a depth
```

#### Contratto Livello 0 vs Livello 1 {#tier-0-vs-tier-1-contract}

| Operazione | Livello 0 (interprete) | Livello 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | round-trip tramite `state.context_stack` | round-trip tramite TCB per thread |
| `context_provide` / `context_get` / `context_end` | round-trip tramite `state.context_stack` | round-trip tramite TCB per thread |
| `defer_register` / `defer_run_to` / `defer_depth` | mantiene lo stack `(fn_id, arg)` — tracciamento della profondità accurato | mantiene lo stack + smistamento del callback di pulizia |
| `defer_execute` (invocazione del callback) | **non invocato** — l'interprete non può sintetizzare un dispatch indiretto `fn(Int) -> Int` | invocato tramite il meccanismo dei call-frame |

Sotto Livello 0, gli intrinsic V-LLSI per il tracciamento di TLS, contesti e defer-stack
instradano attraverso lo stack di contesto dell'interprete; lo smistamento del callback `defer_execute`
viene eseguito nativamente in Livello 1 AOT. Vedi `core-tests/sys/context_ops/` per la
suite di conformità.

---

## Tipi valore — `sys.io_engine` {#value-types-sys-ioengine}

Tipi valore con tipi di raffinamento utilizzati dal protocollo del motore di I/O seguente.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // sempre non negativo
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Costruttori e metodi di accesso di `EngineDuration` {#engineduration-constructors-and-accessors}

| Costruttore | Restituisce |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 anni) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (limite di 1 anno) |

| Metodo di accesso | Restituisce |
|---|---|
| `d.as_nanos()` | `d.0` (identità) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | satura a `EngineDuration.MAX` |
| `d.saturating_sub(other)` | limita inferiormente a `EngineDuration.ZERO` |
| `d.to_timespec()` | proiezione POSIX `timespec` |

### Predicati di `Fd` {#fd-predicates}

| Metodo | Semantica |
|---|---|
| `Fd.INVALID` | sentinella `Fd(-1)` |
| `f.as_raw()` | accesso a `Int32` |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (genera panic se non valido) |

### Descrittori standard {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## Motore di I/O {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // impl predefinita su `wait`
    fn wait(&mut self, results: &mut [CompletionResult],
            min_complete: UInt32, timeout: Maybe<EngineDuration>)
        -> Result<Int{>= 0}, EngineIoError>;
    fn wake(&self) -> Result<(), EngineIoError>;
    fn flush(&mut self) -> Result<(), EngineIoError>;
    pure fn pending(&self) -> UInt32;
    pure fn has_pending(&self) -> Bool;
    pure fn is_open(&self) -> Bool;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

// I campi payload delle varianti di CompletionOp hanno ambito `public(in core.sys)`.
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
    | Close { fd: Fd }              // Fd, non ValidFd — potrebbe essere già chiuso
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // token proprio del chiamante, restituito identico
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
type ErrnoCode is Int32 { > 0 };    // raffinato: un errno non è mai <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Usa `submit_one(op, user_data)` per trasferire una singola operazione a un driver.
Per un batch, `submit(ops)` prende in prestito una slice mutabile di operazioni e dei relativi
tag di completamento. `OpBatch.submit_to` richiede un batch mutabile. Il suo metodo `as_slice()`
fornisce accesso in sola lettura per l'ispezione.

Il driver elabora il batch in ordine. Un conteggio di successo identifica
il prefisso accettato. Se la prima operazione fallisce, il driver restituisce un
errore. Mantieni vivo ogni buffer accettato finché la sua operazione non viene completata o
la cancellazione non è confermata. Mantieni i buffer scrivibili esclusivi per tutto quell'intervallo.
Il solo prestito mutabile al momento dell'invio non impone la
durata di vita di un'operazione pendente.

`op_timeout(ts)` accetta il suo `TimeSpec` a due campi per valore.

Su Darwin, due no-op possono portare lo stesso tag a 64 bit. Ciascuna produce un completamento separato da zero byte e `user_data()` restituisce il tag originale. La stessa attesa può raccogliere un risultato immediato e un evento timer del kernel. Il completamento generico di lettura e scrittura su Darwin utilizza ancora notifiche di disponibilità. Usa le API di lettura e scrittura su descrittore quando hai bisogno dei byte trasferiti.

`create_io_engine` accetta una profondità di coda e restituisce `some E: IOEngine`.

Scelte per piattaforma:

- **Linux**: `IoUringDriver` (fallback: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` e `op_write(fd, buffer, offset)` preservano
l'offset in byte con segno. Passa `-1` per avanzare dalla posizione corrente del file, `0`
per iniziare dall'inizio oppure un offset positivo per I/O posizionale. Entrambi
i costruttori rifiutano offset inferiori a `-1`.

Su macOS, `KqueueDriver.add_read_oneshot(fd, token)` registra una notifica di
disponibilità. `add_timer(id, milliseconds, token, oneshot)` registra un timer.
`poll(0)` restituisce immediatamente, un timeout positivo è misurato in millisecondi
e un timeout negativo attende indefinitamente. Leggi `get_event(i)` per indici
inferiori al conteggio restituito. Il completamento trasporta il token originale a 64 bit.
`close()` rilascia il descrittore e anche il drop di un driver attivo lo chiude.
Un descrittore leggibile richiede comunque una lettura per trasferire i propri byte.

`create_io_engine` converte i fallimenti di inizializzazione del backend in `EngineIoError`.
Usa `EngineIoError.from_os(error)` per un `OSError`, oppure
`EngineIoError.from_os_code(code)` per un codice `Int` nativo del target di
compilazione. Nessuna delle due conversioni restringe il codice a `Int32`.

Le categorie note rimangono strutturate; gli errori privi di una categoria portabile conservano
il proprio codice OS e messaggio diagnostico in `Other`. Linux prova epoll quando
l'inizializzazione di io_uring fallisce e restituisce l'errore di epoll se anche quel fallback
fallisce. La factory non conserva entrambi i fallimenti.
Queste conversioni interpretano codici errno o WinError, non valori NTSTATUS.
Il percorso di completamento IOCP di Windows necessita ancora della traduzione corretta di NTSTATUS
e di conteggi di byte di completamento a larghezza piena; il supporto alla classificazione portabile degli errori
non dimostra la correttezza di quel backend di completamento.

---

## Watcher del filesystem — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Monitoraggio del filesystem nativo e guidato dagli eventi sopra la rispettiva
funzionalità del kernel della piattaforma:

| Piattaforma | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (syscall dirette `inotify_init1` + `inotify_add_watch`) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

Latenza inferiore al millisecondo, guidata dal kernel; nessun sovraccarico di polling.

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
    /// Apre un nuovo watcher. `Err` quando il backend nativo non è
    /// disponibile o non può essere inizializzato.
    public fn new() -> Result<FsWatcher, Text>;

    /// Aggiunge un percorso all'insieme monitorato. Lo stesso percorso può essere
    /// aggiunto più volte; gli eventi vengono emessi una volta per registrazione.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Rimuove un watch aggiunto in precedenza. Rimuovere un percorso mai
    /// aggiunto restituisce `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Attende i prossimi eventi. Una LISTA VUOTA indica la scadenza del
    /// timeout, non un errore. Timeout in millisecondi; `-1` blocca
    /// indefinitamente.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Non esistono `.watch()`, `.recv()` né `.recv_with_timeout()` — l'insieme
di monitoraggio si gestisce con `add`/`remove` e gli eventi vengono estratti tramite
`wait`, che restituisce una LIST perché un singolo risveglio del kernel può portare
più eventi. Un'attesa limitata è `wait(ms)`; un'attesa bloccante è `wait(-1)`.

:::caution{title="Limitazione dell'interprete di Livello 0"}
`FsWatcher.new()` va in panic sotto l'interprete prima ancora che venga coinvolta
qualsiasi attività sul filesystem:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

I tipi funzionano correttamente — `FsEventKind` e `FsEvent` vengono costruiti, confrontati tramite match e
fanno round-trip — così come il resto dello strato `sys` intorno ad esso, ed è
proprio questo che rende il problema facile da non notare: leggere e scrivere file tramite
`io.file` funziona nello stesso programma. La firma sopra è ciò che
`core/` dichiara ed è ciò contro cui compila una build AOT; l'esecuzione dal vivo
sotto interprete di `FsWatcher.new()` non è supportata.
:::

---

## Lock su intervalli di byte su file — `sys.locking` {#byte-range-file-locks-sys-locking}

Wrapper tipizzato di alto livello attorno alle primitive specifiche di piattaforma
`fcntl` (`F_OFD_SETLK` su Linux, `F_SETLK` su Darwin) e `LockFileEx` (Windows) in
`sys.common`. La superficie rivolta all'utente esprime il ciclo di vita tramite un
`LockHandle` affine che consuma il proprio ricevitore su `unlock`, prevenendo leak di lock
sul descrittore di file sottostante.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "dall'inizio fino a EOF"
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);

public type affine LockHandle is { /* ... */ };

public fn try_lock(fd: FileDesc, region: LockRegion, kind: FileLockKind)
    -> Result<LockHandle, LockError>;
public fn unlock(mut handle: LockHandle) -> Result<(), LockError>;
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Il protocollo di locking a 5 stati di SQLite (SHARED / RESERVED / PENDING /
EXCLUSIVE) è costruito sopra queste primitive in
`core.database.sqlite.native.l0_vfs.locking`. Solo consultivo su
POSIX; obbligatorio su Windows; NFS non è supportato (`try_lock` restituisce
`LockError.IoFailure` sui filesystem non supportati).

---

## Persistenza resistente ai crash — `sys.durability` {#crash-safe-persistence-sys-durability}

Superficie di riesportazione con nomi orientati all'intento sulle primitive di durabilità in
`sys.common`. I chiamanti preferiscono `mount core.sys.durability.{full_fsync,
sync_directory}` anziché accedere al namespace generico `common`,
così che l'intento sia visibile nel punto di importazione.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Backend per singola piattaforma:

| Piattaforma | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | syscall diretta `fsync(fd)` | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (svuota la cache di scrittura del disco, più forte del normale `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op (NTFS registra gli aggiornamenti di directory in modo sincrono sul journal) |

Usato da [`core.database`](/it/docs/stdlib/database) tra il flush dei frame WAL e il
checkpoint, e da [`core.io`](/it/docs/stdlib/io) per la persistenza atomica
scrittura-e-rinomina.

---

## Inizializzazione {#initialization}

```verum
fn verum_init() -> Result<(), InitError>;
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

// `SysInitPanicInfo` trasporta la posizione come tre campi semplici
// anziché un `SourceLocation`. Non è presente alcun thread id.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` non accetta parametri e inizializza in sequenza TLS, il sistema di contesti,
l'allocatore CBGR e il gestore di panic (`verum_shutdown()` li disattiva in ordine inverso).
Le varianti di errore nominano il sottosistema che non è riuscito ad avviarsi, ciascuno con un
`reason`. La funzione `panic_impl` non ritorna mai.

La funzione unsafe `core.sys.init.set_panic_handler` accetta un callback.
Il callback riceve `&SysInitPanicInfo`, restituisce `()` e non deve mai andare in panic.
Il compilatore verifica che il callback venga eseguito in modo sincrono e che il drop di
ogni valore catturato possa completarsi senza sospendere.

Un wrapper che accetta un `fn(&SysInitPanicInfo)` arbitrario perde la
garanzia sui valori catturati. L'inoltro di quel parametro a
`set_panic_handler` fallisce anche all'interno di un blocco `unsafe`. Passa direttamente una funzione
sincrona con nome oppure registra una closure di cui il compilatore
possa verificare le catture.

---

## Operazioni temporali — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` è lo strato a livello di syscall su cui poggia
[`core.time`](/it/docs/stdlib/time). Due tipi record e una
piccola superficie di funzioni libere instradano verso tre funzioni raw decorate con `@intrinsic`
(`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`) il cui runtime è implementato in
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs`
(interprete / Livello 0) e `crates/verum_codegen/src/llvm/platform_ir.rs`
(AOT / Livello 1).

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Metodo | Restituisce | Semantica |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Lettura del clock monotonico — non negativa, non decrescente tra chiamate sequenziali. POSIX `clock_gettime(CLOCK_MONOTONIC)` / equivalente. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, espressa come durata. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Costruttore | Restituisce |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Metodo di accesso | Restituisce |
|---|---|
| `d.as_nanos()` | `d.nanos` (identità) |
| `d.as_micros()` | `d.nanos / 1_000` (troncamento intero verso zero) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

La catena dei metodi di accesso forma un raffinamento: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Funzioni libere {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // sospende per d.nanos
public fn sleep_ms(ms: Int)              // sospende per ms millisecondi
public fn sleep_secs(s: Int)             // sospende per s secondi
public fn wall_clock_ms() -> Int         // millisecondi dall'epoca Unix (wall clock)
```

### Conformità e limitazioni note {#conformance-open-defects}

Vedi [la tabella dello stato dei moduli qui sotto](#module-status) per la copertura per singolo modulo.
Sia l'API aritmetica (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) sia
l'API del clock (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) superano i test
sotto interprete e AOT.

---

## Operazioni su file — `sys.file_ops` {#file-operations-sys-fileops}

Shim sottile lato Verum sulle syscall POSIX canoniche per file. Il
newtype `OpenMode` impacchetta i bit-pattern canonici dei flag `O_*` così che
i chiamanti non debbano importare direttamente costanti specifiche della piattaforma.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None su ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true in caso di successo
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false se mancante
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // sentinella -1
```

Il contratto degli errori è intenzionalmente con perdita di dettaglio a questo livello — il chiamante
ottiene un `Maybe` o `Bool` e ci si aspetta che consulti `errno` separatamente
se è richiesta una propagazione strutturata degli errori. `core.io.fs` è la
forma di livello superiore che convoglia attraverso `Result<T, OSError>`.

---

## Operazioni sui processi — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" quando stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` e `arg_count()` espongono la stessa invocazione di `core.base.env`.
Usa `core.base.env.arg(i)` per l'accesso opzionale indicizzato. Usa
`arg_unchecked(i)` quando il chiamante ha stabilito `0 <= i < arg_count()`.
Un indice fuori intervallo arresta l'esecuzione.

L'entry point di basso livello `init_process_args(argc, argv)` in
`core.sys.common` e la sua API di inoltro `core.base.env` sono unsafe.
Accetta la tabella degli argomenti `*const *const Byte` di proprietà del sistema operativo, non un
riferimento gestito. Il chiamante deve inizializzarla una sola volta prima di avviare altri thread
e mantenere viva la tabella e le sue stringhe terminate da NUL per l'intera durata del
processo. I getter raw per argomenti e ambiente preservano tale contratto di
proprietà; non estendono la durata di vita di un buffer locale. Su macOS,
`core.sys.darwin.libsystem.process_environment()` legge la tabella dell'ambiente di
processo; i chiamanti devono sincronizzare l'accesso con eventuali modifiche a quell'ambiente.

---

## Avvio nativo di processi fork-safe — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Implementazione mediante syscall dirette `pipe` + `fork` + `dup2`/`dup3` + `execve`
per Linux e macOS (zero libc, zero shim C), a supporto di `core.io.process`
e `core.shell`. Per rimanere rigorosamente async-signal-safe dopo `fork()`, il
padre pre-materializza prima del fork un blob di byte `argv` contiguo terminato
da NUL e la relativa tabella di puntatori; il figlio non alloca mai, non acquisisce
lock né tocca il TLS del runtime, uscendo direttamente con `_exit(127)` / `exit_group(127)`
se `dup` o `execve` falliscono.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1 se non collegato via pipe
    public stdout_fd: Int,   // -1 se non collegato via pipe
    public stderr_fd: Int,   // -1 se non collegato via pipe
};

public fn native_spawn(
    program: &Text,
    args: &List<Text>,
    capture_stdin: Bool,
    capture_stdout: Bool,
    capture_stderr: Bool,
) -> Result<SpawnResult, Text>;

public fn native_kill(pid: Int, sig: Int) -> Result<(), Text>;
public fn native_fd_write_all(fd: Int, data: &[Byte]) -> Result<Int, Text>;
public fn native_fd_read_chunk(fd: Int, max: Int) -> Result<List<Byte>, Text>;
```

`native_fd_write_all` e `native_fd_read_chunk` operano su buffer sullo stack
da 4096 byte e riprovano internamente su `EINTR`. Su Windows, tutte e quattro
le funzioni restituiscono `Result.Err(...)` indirizzando i chiamanti verso `core.io.process`.

---

## Primitive dei segnali — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Anello 3) gestisce l'ADT multipiattaforma `Signal` (18 varianti
POSIX con i metodi puri `to_raw`, `from_raw`, `name` e `is_catchable`), il controllo raw delle
disposizioni (`ignore_signal`, `reset_signal`, `raise_signal`), il flag atomico
`SignalFlag`, i callback di processo automatici senza cattura (`on_signal`), le
registrazioni scoped con cattura (`affine SignalRegistration`) e la tassonomia a 6
varianti `SignalError`. I monitoraggi del kernel specifici della piattaforma risiedono
in `core.sys.linux.signal_watch.SignalWatch` e
`core.sys.darwin.signal_watch.SignalWatch`.

Vedi **[`core.signal`](/it/docs/stdlib/signal)** per la tabella completa dei
numeri di segnale, l'architettura a tre livelli (`core.sys.signal` → `core.signal` →
`core.shell.signal`) e gli esempi d'uso asincroni.

---

## TCP / UDP raw — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Tipi socket di fallback solo FFI. La ricca API rivolta all'utente risiede in
[`core.net.tcp` / `core.net.udp`](/it/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener` e `RawUdpSocket` qui sono le forme raw a cui il codice utente
NON dovrebbe ricorrere a meno di dover aggirare esplicitamente il confine asincrono di IoEngine
(ad es. in harness di test di basso livello).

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

Il prefisso di nome `Raw*` è obbligatorio — prima della ridenominazione, i nomi nudi
`TcpStream` / `TcpListener` / `UdpSocket` oscuravano silenziosamente
la ricca API `core.net.*` e compromettevano la risoluzione del metodo `addr.port()`.

---

## Stato dei moduli {#module-status}

Ogni modulo `core.sys.*` porta uno stato di conformità esplicito così da poter
vedere quali parti della superficie sono testate per conformità e quali rimangono parziali. Lo
stato è la tabella di verità sulla superficie API del modulo così come esercitata
da `core-tests/sys/<module>/` sia sotto `verum test --interp` (Livello 0,
interprete VBC) sia sotto `verum test --aot` (Livello 1, LLVM AOT).

| Stato | Significato |
|---|---|
| **completo** | Tutto ciò che **stabile** richiede, più la soglia di copertura fissata dall'inventario di conformità per il massimo punteggio: leggi algebriche fissate da test di proprietà, integrazione cross-stdlib verificata e rilievi di audit del modulo integrati o instradati. Un modulo **stabile** passa a **completo** quando questi vengono completati — i due termini non sono sinonimi. |
| **stabile** | Ogni metodo pubblico è testato per conformità. Leggi algebriche fissate da test di proprietà esaustivi o su ampi domini. Integrazione cross-stdlib verificata. Interprete e AOT concordano su ogni test. Sicuro da usare come dipendenza in produzione. |
| **parziale** | Sottoinsieme dell'API pubblica testato per conformità. Il resto è esercitato in `regression_test.vr` tramite test marcati `@ignore` (o in stile workaround) che fissano i difetti specifici che bloccano la copertura. La superficie API non ignorata è sicura; tutto il resto è documentato per singolo modulo sotto «Difetti aperti». |
| **solo regressione** | Il modulo è bloccato da difetti a monte nella stdlib o nel linguaggio. I test dell'API pubblica restano disabilitati; solo le regressioni `@ignore` fissano la forma dei difetti. Non usare in produzione. |
| **non documentato** | La documentazione in questo riferimento è autorevole e il modulo non è instradato attraverso la suite di conformità `core-tests/`. La pagina attuale è un'istantanea best-effort dei sorgenti; può discostarsi dal comportamento a runtime. |
| **non verificato** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla sulla sua riga costituisce una misurazione. Distinto da **non documentato**: il modulo È instradato in `core-tests/`, ma non è stato registrato alcun risultato dopo il controllo di liveness che ha iniziato a richiederne uno. |

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `common.vr`        | **parziale** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — la superficie a livello di tipo è coperta: `PAGE_SIZE`, gli helper di allineamento di pagina, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` e le famiglie di costanti `ACCESS_*` / `SEEK_*` / `F_*LCK`, oltre ai limiti degli slot di contesto. |
| `error.vr`         | **parziale** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — tassonomia portabile a 15 varianti `OSErrorKind` coperta direttamente sotto l'interprete; classificazione dei codici per target (`native_error_kind`, `native_error_message`) esercitata transitivamente tramite `core-tests/sys/common`. |
| `cabi.vr`          | **completo** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — suite unitarie, di proprietà e di regressione coprono ogni alias C ABI (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) in round-trip tramite costruzione di tuple-newtype e le sentinelle `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR`. |
| `bitfield.vr`      | **parziale** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — suite unitarie, di proprietà, di integrazione e di regressione coprono singolo bit, maschera, maschera di campo e round-trip estrazione-inserimento, incluse chiamate a funzioni libere tra moduli. |
| `mmio.vr`          | **parziale** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — varianti e dispatch di `BarrierKind`, `compiler_barrier`/`dmb`, leggi bitfield di `MemoryFlags` e `MemoryRegion.end`/`.contains` superano i test sotto `--interp`. Le costanti di `MemoryFlags` e i percorsi mappati su hardware di `MmioRegister<T, MODE>` / `VerifiedRegister` restano parziali. |
| `interrupt.vr` | **parziale** | `InterruptCell<T>` supporta aggiornamenti di stato non bloccanti, prestiti esclusivi e rilevamento di un aggiornamento fallito. `CriticalSection` in ambiente hosted lascia la maschera degli interrupt hardware sotto il controllo del sistema operativo. [Suite di conformità interrupt](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **parziale** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — sia l'API aritmetica (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) sia l'API del clock (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) superano i test sotto `--interp` e `--aot`. |
| `file_ops.vr`      | **parziale** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — sono coperti i bit-pattern di `OpenMode` (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), i binding canonici `core.intrinsics.runtime.os.{__file_*_raw}` e le sentinelle di errore per percorsi mancanti; l'integrazione dal vivo di lettura/scrittura su directory temporanee resta parziale. |
| `net_ops.vr`       | **parziale** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — sono coperti i nomi canonici `Raw*` (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, evitando l'oscuramento di `core.net.*`), il round-trip su fd e `connect` che restituisce `None` su porte non instradabili. I round-trip su socket dal vivo restano differiti in attesa di una coppia di fixture. |
| `process_ops.vr`   | **non verificato** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — sono coperti `ProcessExitStatus.success ↔ code==0`, il cortocircuito su fd non valido di `SysChild` e la coerenza `args`/`arg_count`; l'integrazione dal vivo di `spawn`/`run` resta parziale. |
| `process_native.vr`| **parziale** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — suite unitarie, di proprietà, di integrazione e di regressione. Costruzione del record `SpawnResult` + identità di proiezione di ogni campo su 8 configurazioni di cattura (2^3 terne `Bool`); disgiunzione della sentinella fd `-1` rispetto ai fd validi; tricotomia del pid di `fork(2)` tramite ADT personalizzato `ForkOutcome`; iterazione di flotta `SpawnResult × List<SpawnResult>` + imbuto di errore `Result<SpawnResult, Text>` + dispatch su 4 varianti di `CaptureMode` + sollevamento `Maybe<SpawnResult>`. La superficie syscall dal vivo (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + il percorso Windows sono differiti. |
| `context_ops.vr`   | **parziale** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, la persistenza di `tls_set`/`tls_get` attraverso i ritorni dei wrapper, la tripla DI `context_provide`/`context_get`/`context_end` e il tracciamento di `defer_depth` superano i test sotto `--interp`; l'invocazione del callback `defer_execute` resta solo Livello 1 AOT. |
| `signal.vr`        | **parziale** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — l'interprete macOS consegna segnali reali ai callback di processo e alle registrazioni scoped. L'eseguibile nativo macOS supporta anche le disposizioni ignorata e predefinita. [Gestione dei segnali](./signal.md) |
| `fs_watch.vr`      | **parziale** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — fissate le 5 varianti di `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + impl `Clone` + round-trip del record `FsEvent`. La suite di integrazione aggiunge il dispatch esaustivo sulle 5 varianti + il predicato `is_content_mutation` (`Created`/`Modified`/`Deleted` vs `Renamed`/`AttribChanged`) + riduzione `events.iter().filter(content_mutation).count()` su `List<FsEvent>` + identità di round-trip dei pattern di variante. `FsWatcher.new()` / `add` / `remove` / `wait` NON sono coperti, e il motivo non è una fixture mancante: `FsWatcher.new()` va in panic sotto l'interprete con uno stub cross-modulo non risolto prima che qualsiasi attività sul filesystem venga raggiunta. Vedi il riquadro di attenzione sopra. |
| `io_engine.vr`     | **parziale** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — fissati end-to-end l'algebra ad anello di `EngineDuration` (scalatura `from`/`as`, addizione/sottrazione saturante, leggi di identità) + partizione di `Fd` (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + record `TimeSpec`. La suite di integrazione aggiunge `saturating_add` al limite `MAX` + round-trip `EngineDuration ↔ TimeSpec` su valori composti sub-secondo + imbuto `Fd × Maybe` `open(2)` + pattern massimo-via-fold di `EngineDuration` su `List` + sollevamento di `TimeSpec` tramite pattern-match `Maybe`. Il round-trip del protocollo `IOEngine` + le 16 varianti di `CompletionOp` + la validazione del raffinamento `Port`/`BoundPort` + `RawSocketAddr` V4/V6 sono differiti. |
| `init.vr`          | **parziale** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — fissate le 6 varianti di `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + leggi di `Eq` (riflessività / simmetria / sensibilità al payload) + contenuti di `.message`. `verum_init` / `verum_shutdown` / `panic_impl` sono differiti (tempo di bootstrap + tempo di terminazione; fuori ambito per i test in-process). |
| `durability.vr`    | **parziale** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — le riesportazioni con nomi orientati all'intento (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) si risolvono tramite la catena `public mount core.sys.common.X`. Imbuto di errore (`Result<(), OSError>` su fd non valido) fissato su `full_fsync` + `data_only_fsync` con lo sweep su fd non validi. Il round-trip sul percorso felice + `pread`/`pwrite`/`sync_directory` con slice di byte CBGR sono differiti. |
| `locking/mod.vr` | **parziale** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — sono coperti i contratti dati di `FileLockKind`, `LockRegion` e `LockError`. Le leggi sulle regioni includono riflessività, simmetria, disgiunzione, adiacenza, sovrapposizione su singolo byte e la sentinella EOF `-1`. I round-trip dal vivo `try_lock`/`unlock` richiedono una fixture fd. |
| **`darwin/errno`** | **completo** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — valori canonici BSD errno (`EAGAIN=35`, `EWOULDBLOCK` come alias, `ENOENT=2` universale), predicati classificatori con disgiunzione e verifiche totali su `Int`. |
| **`darwin/libsystem`** | **parziale** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — costanti POSIX/BSD (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), algebra a potenze di due di `PROT_*`, partizione `SEEK`, flag specifici di Darwin (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) e `safe_getentropy` tramite `@intrinsic("sys_getentropy", buf, len)`. I rimanenti wrapper FFI dal vivo sono parziali. |
| **`darwin/mach`** | **parziale** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), `VM_PROT_*` a 3 bit potenza di due (`DEFAULT=READ\|WRITE=3`, `ALL=7`) e verifiche di larghezza di `KernReturn(Int32)`. FFI Mach dal vivo differita. |
| **`darwin/thread`** | **parziale** | Su macOS nativo, `DarwinThread.spawn` esegue un callback sincrono su un nuovo pthread con il proprio TLS. Il chiamante deve mantenere valido l'argomento opaco mentre il worker lo utilizza. `join()` restituisce il risultato del worker e un secondo join restituisce `DarwinThreadError.AlreadyJoined`. Un callback con catture restituisce `DarwinThreadError.CapturedCallback` prima della creazione del thread. L'interprete segnala che l'esecuzione isolata su pthread non è supportata. [Suite di conformità](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **parziale** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — costanti `CLOCK_*_ID` (`MONOTONIC=6`, distinto da `1` su Linux), distinzione a coppie e limiti dell'intervallo del kernel. Lettori di clock dal vivo differiti. |
| **`darwin/tls`** | **parziale** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Ogni pthread possiede un blocco di controllo preceduto da una pagina nativa protetta. `guard_page_size()` restituisce la dimensione di pagina riportata da libSystem. Creazione e lookup espongono puntatori raw validi sul thread chiamante fino alla pulizia o all'uscita dal thread. `get_tid_fast()` legge l'ID del thread del kernel memorizzato nella cache da quella mappatura. Restituisce `None` prima dell'inizializzazione e dopo la pulizia. Gli slot di contesto a zero rappresentano binding vuoti. La suite di conformità copre la dimensione di pagina, i limiti di slot e profondità e le otto varianti di `SysTlsError`. |
| **`darwin/io`** | **parziale** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — varianti di `DarwinIoDriverError` e `DarwinIoOpKind`, `from_errno`, `is_retryable` e `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. La disponibilità è verificata con una pipe reale, timer one-shot e una registrazione rifiutata. |
| **`darwin/mod`** | **parziale** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — equivalenza dei percorsi ombrello tra `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` e `time`. |
| **`linux/errno`** | **completo** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (distinto dal `35` di Darwin), `EWOULDBLOCK≡EAGAIN`, distinzione della sequenza low-POSIX `1..=30` e disgiunzione dei predicati. |
| **`linux/mem`** | **completo** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), `MAP_*` specifici di Linux (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) e distinzione a coppie. |
| **`linux/time`** | **parziale** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — ID dei clock Linux (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) e distinzione a coppie. |
| **`linux/auxv`** | **completo** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — costanti del vettore ausiliario `AT_*` (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) e ID consecutivi UID/EUID/GID/EGID. |
| **`linux/thread`** | **parziale** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — flag `CLONE_*` (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` e disgiunzione a coppie per potenze di due. `clone(2)` dal vivo differito. |
| **`linux/tls`** | **parziale** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — operazioni `arch_prctl` (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` e `MAX_CONTEXT_SLOTS=256`. TCB dal vivo differito. |
| **`linux/io`** | **parziale** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — costanti e flag a bit `io_uring` `SETUP` / `ENTER` / `REGISTER`. Ring `io_uring` dal vivo differito. |
| **`linux/syscall`** | **parziale** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — costanti ABI invarianti rispetto all'architettura (`TIOCGWINSZ`, operazioni `fcntl`, `FD_CLOEXEC`, `O_NONBLOCK`, flag di attesa, operazioni futex). Numeri `SYS_*` e `syscall6` raw differiti. |
| **`linux/arch`** | **parziale** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — numeri `SYS_*` aarch64 (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, blocco consecutivo lettura/scrittura, `SYS_FSYNC+1=SYS_FDATASYNC`). Valori x86_64 protetti da gate. |
| **`linux/mod`** | **parziale** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — disgiunzione `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, classificazione `errno`, distinzione `CLOCK_*` e verifiche di divergenza multipiattaforma. La validazione AOT richiede un target Linux (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **parziale** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — ADT a 8 varianti `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), leggi di `Display` ed `Eq`, imbuti di aggregazione e dispatch delle classi di errore sensibile a errno. |
| **`linux/bpf/map`** | **parziale** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — Caricatore di mappe `SYS_BPF` in puro Verum; sono coperti l'iniettività dei discriminanti `MapType` e i tag wire, i confini di `MapConfig`, i campi descrittore e le forme dei buffer di risultato/valore. Il CRUD sulla syscall `bpf(2)` dal vivo richiede un host Linux con permessi BPF. |
| **`linux/bpf/program`** | **parziale** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Caricatore e attacher di programmi `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` in puro Verum (UAPI `<linux/bpf.h>` x86_64 e aarch64, zero libc, zero shim C); sono coperti i discriminanti `ProgramType` e `AttachType`, i round-trip di bytecode e descrittori, fd distinti per link/programma, campi di licenza e forme dei risultati di verificatore/errore. Il caricamento e il collegamento dal vivo richiedono un host Linux. |
| **`linux/bpf/mod`** | **parziale** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — sono coperti i contratti dati di riesportazione dell'ombrello e l'assemblaggio in puro Verum di programmi XDP/TC/socket-filter/tracepoint/kprobe/cgroup, mappe e link. `load_program`, collegamento e operazioni sulle mappe dal vivo richiedono un host Linux. |
| **`windows/ntstatus`** | **non verificato** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — costanti `NTSTATUS` su tutti e quattro i domini di severità, dispatch sui bit di severità (`is_success` / `is_information` / `is_warning` / `is_error`), metodi di accesso ai campi di bit (`code` / `facility` / `status_code`), `to_win32_error`, `name()` e classificatori retry/not-found/access-denied. |
| **`windows/kernel32`** | **non verificato** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — costanti Win32 (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, handle standard, `TLS_OUT_OF_INDEXES`) e disgiunzione delle bitmask. Binding FFI (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) differiti al runner Windows. |
| **`windows/ntdll`** | **non verificato** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — newtype `Handle`, flag degli attributi oggetto `OBJ_*`, costanti standard e `FILE_*` delle maschere di accesso e codici di disposizione di `NtCreateFile`. Binding FFI `Nt*` differiti al runner Windows. |
| **`windows/tls`** | **non verificato** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, costanti di stack/pagina di guardia e ADT a 8 varianti `WindowsTlsError` con `Display`. Allocazione TCB e `TlsAlloc` differite al runner Windows. |
| **`windows/time`** | **non verificato** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — costanti di scala temporale, `WINDOWS_EPOCH_OFFSET` e aritmetica e conversioni di `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` e `system_time` differiti al runner Windows. |
| **`windows/thread`** | **non verificato** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, costanti di stato `Once` e ADT a 11 varianti `WindowsThreadError` con `message()`. Primitive di thread/sincronizzazione dal vivo differite al runner Windows. |
| **`windows/winsock2`** | **non verificato** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — costanti socket Windows (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) e layout di `WindowsSockaddrIn` / `WindowsSockaddrIn6`. Binding FFI `ws2_32.dll` differiti al runner Windows. |
| **`windows/io`** | **non verificato** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, costanti di timeout e round-trip di `WindowsIoToken`. `IocpDriver` e operazioni di I/O asincrono differiti al runner Windows. |
| **`windows/mod`** | **non verificato** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Raggiungibilità dall'ombrello e preservazione dei valori attraverso i sottomoduli Windows — ogni riesportazione documentata (`NtStatus` + `STATUS_*` / costanti `Handle` `kernel32` + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / costanti TLS / scala temporale / catalogo delle divergenze POSIX-compat di winsock) si risolve a tempo di compilazione e produce il valore atteso a runtime. |
| `embedded.vr`      | **parziale** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — suite unitarie, di proprietà, di integrazione e di regressione. Aritmetica bump di `BumpAllocator` (arrotondamento di allineamento, allocazioni sequenziali, sentinella OOM che restituisce `0`, semantica di reset) + invariante `used() + remaining() == capacity()` + `remaining` monotonicamente decrescente + contratto di allineamento relativo alla base del buffer + pin della classe di difetto che OOM NON fa avanzare l'offset. Invarianti vuoto/pieno/len di `RingBuffer` su capacità positive + zero. Dispatch esaustivo sulle 3 varianti di `PanicAction`. Integrazione: imbuto OOM `Maybe<Int>` + pattern tabella di struct per bootloader + coesistenza di due allocatori indipendenti + raccolta di puntatori `List<Int>` in ordine crescente. Push/pop MMIO volatile e percorsi protetti da `@cfg(runtime="embedded")` (`set_panic_action` / `embedded_panic` / handler `Custom`) sono coperti dalla suite di conformità embedded a livello di linguaggio. |
| `no_runtime.vr`    | **parziale** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — suite unitarie, di proprietà, di integrazione e di regressione. Identità di `block_on` sui confini `Int`/`Text`/`Bool`/`Int.max`/`Int.min`; identità di esecuzione inline di `spawn_sync` su 3 forme di funzione; ciclo di vita a due stati di `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` su `Full` che preserva il valore esistente (pin della classe di difetto) + `recv` su `Empty` è `None` + alternanza su N cicli ritorna a `Empty`; sweep sull'identità del payload di `NoOpMutex<T>` sul dominio `Int` + `lock`/`unlock` preserva il valore. Integrazione: pipeline produttore/consumatore su `SyncChannel` che svuota `List<Int>` in un accumulatore + raccoglie gli elementi ricevuti nuovamente in `List` + pattern di ritrasmissione a 8 cicli; payload record personalizzato `NoOpMutex<IntPair>`. La verifica del gate della modalità di build `@cfg(runtime="none")` e il rifiuto a tempo di compilazione di `select`/canali restano tracciati separatamente. |
| `mod.vr` (ombrello)| **parziale** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Equivalenza dei percorsi di riesportazione dell'ombrello e invarianti delle costanti su `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` e tipi riesportati (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Le riesportazioni condizionali di piattaforma (`linux`/`darwin`/`windows`) e i mount `@cfg(runtime=*)` richiedono una validazione specifica per il target. |

---

## Bitfield e MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — primitive di manipolazione dei bit {#core-sys-bitfield-bit-manipulation-primitives}

> **Stato: parziale**.
>
> Le 8 funzioni libere più `field_mask` e `USIZE_BITS` sono definite in
> `core/sys/bitfield.vr` e riesportate tramite `core/sys/mod.vr` (`bitfield.{...}`).
> L'implementazione è `pure`, `@inline(always)` e priva di diramazioni tranne che ai
> confini documentati `width == 0` e `width >= USIZE_BITS` — sotto
> monomorfizzazione ogni chiamata viene abbassata in una o due istruzioni CPU ed è ripiegata
> quando gli argomenti sono costanti note a tempo di compilazione.
>
> Sotto `--interp`, suite unitarie, di proprietà, di integrazione e di regressione coprono
> le chiamate a funzioni libere tra moduli e i round-trip sui bitfield. Sotto AOT rigoroso,
> le riesportazioni ombrello dei bitfield (come `mount core.sys.{extract_bits}`) e
> il NOT bit a bit (`!mask`) su valori `USize` compilano senza errori; la parità più ampia
> della suite AOT resta tracciata separatamente.

#### Superficie API canonica {#canonical-api-surface}

Tutte le operazioni agiscono su `USize` — la parola bitfield nativa della piattaforma
che si abbina alla lingua franca `to_bits / from_bits` del protocollo
`BitfieldElement`. Su qualsiasi target a 64 bit l'abbassamento LLVM
è identico bit per bit a `UInt64`; su target embedded a 32 bit
`USize` si restringe a 32 bit e le operazioni si adeguano.

```verum
mount core.sys.bitfield;

// --- Costante di larghezza in bit -------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Operazioni su singolo bit ---------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Operazioni con maschera -----------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Operazioni su campi ---------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Tabella dei casi limite {#boundary-table}

Sia `N = USIZE_BITS`. Ogni operazione su campi estrae i casi limite
dal percorso critico in modo che la chiamata sia totale su `0..=N` indipendentemente dalle
peculiarità del set di istruzioni host.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (nessun campo, nessuna modifica) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (pieno) | `value` (lettura passante completa) | `bits` (sovrascrittura completa) | `!0` (tutti uno) |

Il sollevamento `width >= USIZE_BITS` esiste perché LLVM definisce `shl ?, N`
come poison quando `N >= bit_width`; su x86_64 il silicio maschera ulteriormente
il conteggio dello shift a `N-1`, producendo `1 << 0 = 1` invece di «tutti
uno». Senza questo sollevamento l'espressione del percorso critico produrrebbe UB al
confine; con esso, ogni chiamata è definita.

#### Leggi algebriche {#algebraic-laws}

Ogni operazione porta un contratto algebrico:

| Operazione | Legge |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotente**: applicarla due volte con la stessa maschera/indice equivale ad applicarla una volta sola. |
| `toggle_bit` | **Auto-inversa**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Round-trip**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` per ogni `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Unione disgiunta**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)` quando `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Indipendenza dei campi adiacenti**: lascia invariato ogni bit al di fuori di `[o, o + w)`. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` per ogni `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (la forma a singolo bit è la forma a maschera specializzata a una maschera unitaria). Lo stesso vale per `clear_bit` ↔ `clear_bits`. |

#### Contratti del chiamante (NON verificati a runtime) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  per le operazioni *_bit
offset + width <= USIZE_BITS    per *_bits / extract / insert
width <= USIZE_BITS             per field_mask / extract / insert
```

Violare questi vincoli produce silenziosamente il valore LLVM-poison dello
shift sottostante; i calcoli a valle restano definiti ma privi di significato.
I siti di chiamata della generazione di codice bitfield dimostrano questi invarianti a partire dalle
annotazioni `@bits(N)` circostanti, quindi i controlli a runtime sarebbero
puro sovraccarico.

#### Esempio — campione di sensore impacchettato {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// Campione impacchettato a 16 bit: 4 bit canale | 12 bit valore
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

#### Protocolli `BitfieldElement` e `Bitfield` {#bitfieldelement-and-bitfield-protocols}

I protocolli stanno alla base dei tipi `@bitfield` generati dal compilatore (vedi
l'attributo `@bitfield` più avanti):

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

Il compilatore deriva automaticamente `Bitfield` per qualsiasi tipo annotato con
`@bitfield`. I campi bitfield hanno una restrizione assoluta: non è possibile
acquisirne l'indirizzo (`&field` è vietato). I bit totali devono
allinearsi ai confini di byte (oppure usare `@padding` esplicito).

#### Attributo `@bitfield` e tipi derivati {#bitfield-attribute-and-derived-types}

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

Helper di verifica a tempo di compilazione (usati dall'abbassamento di `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Limitazioni note {#open-defects}

Due limitazioni a livello di linguaggio interessano i chiamanti che importano costanti o
varianti nude tra moduli:

| Area | Limitazione | Soluzione alternativa |
|---|---|---|
| Mount selettivi di `public const` | `mount X.{public_const}` non registra il nome della costante per la generazione di codice, segnalando una variabile non definita. | Usa l'accesso qualificato al modulo (`mount X; X.CONST`). |
| Espressioni di ritorno con variante nuda in AOT | La compilazione AOT può segnalare `undefined variable: <VariantName>` per una variante non qualificata in un'espressione di ritorno. | Qualifica la variante con il nome del suo tipo (ad esempio, `Resolution.RsSeconds`). |

### MMIO — I/O mappato in memoria {#mmio-memory-mapped-i-o}

```verum
// La modalità indica ciò che l'hardware consente, non come l'accesso viene
// ordinato — ogni accesso MMIO è volatile per costruzione.
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, parametrizzato dalla modalità anziché memorizzarla,
// e costruito da un indirizzo a tempo di compilazione.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Da core.intrinsics.lowlevel.mmio, riesportati qui.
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

Usa `volatile_load_acquire` quando le operazioni di memoria successive devono seguire la
lettura del registro. Usa `volatile_store_release` quando le operazioni precedenti devono
precedere la scrittura del registro. `core.sys.mmio` esporta anche `BarrierKind`
per le chiamate a `barrier`. L'attuale implementazione host di `barrier`
ha un corpo vuoto.

### Interrupt {#interrupts}

`core.sys.interrupt.InterruptCell<T>` memorizza un singolo valore. Un callback sincrono passato a `try_with` assume la proprietà di quel valore e restituisce `(replacement, result)`. La cella installa la sostituzione e restituisce `Result.Ok(result)`. Il risultato può prendere in prestito un valore fornito indipendentemente dal chiamante.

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

Una chiamata ricorsiva o un altro chiamante che tenta di aggiornare la stessa cella riceve immediatamente `Result.Err(InterruptCellError.Busy)`. Se il callback esegue unwind, la guardia rilascia la cella e gli accessi successivi restituiscono `InterruptCellError.Poisoned`. Un chiamante con accesso esclusivo alla cella può usare `get_mut()` per ottenere `Result<&mut T, InterruptCellError>`. `InterruptCellError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`.

`with_disabled` applica lo stesso aggiornamento all'interno di una `CriticalSection`. La sua guardia salva e ripristina la maschera locale degli interrupt sui target che implementano il mascheramento hardware degli interrupt. In un processo hosted, il sistema operativo controlla tale maschera e il lock della cella serializza gli aggiornamenti.

---

## Controllo dei permessi {#permission-gating-12-p3-2}

Ogni intrinsic raw-syscall (`syscall0..=syscall6`,
`IntrinsicCategory.Syscall`) è registrato con il marcatore
`IntrinsicHint.RequiresPermission`. La generazione di codice consulta
il marcatore per inserire un gate
`__permission_check(scope, target) -> Result<(), PermissionDenied>`
prima del corpo dell'intrinsic così che i contesti in lista di blocco
(script in sandbox, subroutine con capability attenuate) ricevano un
rifiuto tipizzato anziché accedere silenziosamente alle risorse OS.

Il marcatore è imposto a livello del registro degli intrinsic da due
verifiche vincolanti:

- Ogni intrinsic della categoria `Syscall` porta l'hint; eventuali nuovi intrinsic
  aggiunti senza di esso falliscono esplicitamente al momento della costruzione del registro.
- Gli intrinsic `Time`, `Platform` e `Logging` che risultano avere
  `IoEffect` NON DEVONO portare `RequiresPermission`. Proteggere quelli
  costringerebbe ogni `print()` e `monotonic_nanos()` a passare attraverso
  il router dei permessi senza alcun beneficio di sicurezza (nessuna risorsa
  target controllata dal chiamante).

L'inserimento del controllo dei permessi lato generazione di codice (con caching per coppia `(scope, target)`)
è inattivo nell'abbassamento.

## Moduli specifici della piattaforma {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Syscall diretta a sei argomenti (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Wrapper comuni per syscall
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Processi
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Sincronizzazione e tempo (API futex canonica in core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// Driver di I/O (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Primitive di sincronizzazione (core.sys.linux.thread — basate su futex)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Caricatore eBPF per Linux in puro Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implementa
il caricamento di programmi eBPF su Linux, il CRUD sulle mappe e l'aggancio
direttamente in puro Verum su syscall raw `SYS_BPF`, `SYS_PERF_EVENT_OPEN` e
`SYS_IOCTL` conformi all'UAPI `<linux/bpf.h>` di x86_64 e aarch64 — con zero
libc e zero shim C/C++.

| Sottomodulo | Tipi | Funzioni |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// FFI libSystem.B.dylib e wrapper di entropia OS
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Primitive Mach VM
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Gli stream standard di Windows risolvono `FileDesc.STDIN`, `FileDesc.STDOUT` e `FileDesc.STDERR` con `GetStdHandle`. Gli altri descrittori di file trasportano i propri handle Win32 esistenti. Letture e scritture sincrone passano un buffer di byte a `ReadFile` o `WriteFile` e riportano il conteggio di byte fornito da Windows. Una lettura che incontra la fine del file o una pipe interrotta restituisce zero byte.

`core.sys.windows.kernel32` importa `GetStdHandle`, `GetLastError`, `ReadFile` e `WriteFile` da `kernel32.dll` con la convenzione di chiamata di sistema. Dichiara inoltre API per file e memoria virtuale come `CreateFileW`, `VirtualAlloc` e `VirtualFree`. API native per file come `NtCreateFile` sono dichiarate in `core.sys.windows.ntdll`. Il driver I/O completion port di Windows è disponibile come `core.sys.windows.IocpDriver`.

Il networking Winsock2 (`core.sys.windows.winsock2`, supportato da `ws2_32.dll`) è riesportato da `core.sys.windows`. Mentre gli helper per connessione, indirizzamento e datagram utilizzano alias compatibili con POSIX (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), l'I/O su socket e la chiusura sono esposti esclusivamente con i nomi espliciti `winsock_read`, `winsock_write` e `winsock_close` — `core.sys.windows` omette intenzionalmente gli alias nudi `read`, `write` e `close` per evitare di oscurare le operazioni su file e handle tra i moduli.

---

## Runtime alternativi {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Bump allocator su un buffer statico fornito dal chiamante (nessuno heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 in caso di OOM
alloc.reset();                   // reset O(1) all'offset 0

// Buffer circolare a capacità fissa e azioni di panic senza heap (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` o `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Stub sincroni async-to-sync per build bare-metal / bootloader:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — buffer sincrono a singolo elemento
// NoOpMutex<T> — lock no-op a singolo thread
```

---

## Riferimenti incrociati {#cross-references}

- **[mem](/it/docs/stdlib/mem)** — `os_alloc` alimenta l'allocatore a segmenti.
- **[io](/it/docs/stdlib/io)** — le operazioni su file passano attraverso `sys.file_ops`.
- **[net](/it/docs/stdlib/net)** — TCP/UDP utilizza `sys.net_ops` e il motore di I/O.
- **[async](/it/docs/stdlib/async)** — l'executor utilizza il motore di I/O per la disponibilità.
- **[intrinsics → runtime](/it/docs/stdlib/intrinsics)** — intrinsic di basso livello per tempo, TLS e syscall.
