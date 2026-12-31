---
sidebar_position: 3
title: sys
description: V-LLSI-Kernel-Bootstrap – direkte Systemaufrufe, I/O-Engine, Plattformabstraktionen.
status: partial
status_detail: "Plattform-Syscall-Bindungen, OS-Zeit-/Prozess-/Speicherbrücken und V-LLSI-Abstraktionen verfügen über partielle Interpreter- und native Abdeckung unter Linux, macOS und Windows; Embedded- und No-Runtime-Module sind Build-gesteuert und werden separat getestet."
locale: "de"
canonicalId: "stdlib/sys"
canonicalSha256: "3bb706e504881bd1"
slug: "/de/docs/stdlib/sys"
---

# `core.sys` — V-LLSI-Kernel-Bootstrap {#core-sys-v-llsi-kernel-bootstrap}

`sys` ist die unterste Betriebssystem-Schnittstelle, die von höherstufigen Modulen wie `io`, `net`, `async` und `mem` verwendet wird.

**V-LLSI** = Verum Low-Level System Interface. Seine Grenzen für generierte AOT-Laufzeitumgebungen sind:

- **Linux**: direkte `syscall`- / `svc #0`-Instruktionen über `syscall_raw`.
- **macOS**: Apples stabiles ABI über `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: Bump-Allokator, keine Systemaufrufe, Stubs für `async`.

Dies sind Anforderungen an generierten Code und keine Aussage darüber, dass jeder aktuelle AOT-Pfad bereits vollständig konform ist. Der Host-Interpreter darf libc/Systembibliotheken verwenden, vorbehaltlich der CLI-Portabilität und einer konsistenten API-Semantik. Siehe die [AOT-Zero-libc-Status- und Host-Kompatibilitätsgrenze](/de/docs/architecture/no-libc-architecture).

Der Großteil des Benutzercodes importiert `sys` niemals direkt. Diese Seite richtet sich an Laufzeitautoren, Treiberentwickler und Kernel-Ingenieure.

### Eine `core.sys`-Oberfläche wählen {#choosing-a-sys-surface}

| Ziel | Bevorzugen | Hinweise |
|---|---|---|
| Portable Datei-, Prozess-, Zeit- oder Socket-E/A in Anwendungen | [`core.io`](./io.md), [`core.net`](./net.md), [`core.time`](./time.md) | Höherstufige APIs auf Basis von `core.sys` mit portabler Ergonomie |
| Portable Low-Level-Deskriptoren, Fehler und gekapselte OS-Operationen | `core.sys.common`, `core.sys.error`, `core.sys.{file,time,net,process}_ops`, `core.sys.io_engine` | Plattformübergreifende Abstraktionen für `FileDesc`, `OSError` / `OSErrorKind`, `IOVec` und Multiplexer |
| Plattformspezifische Syscalls, Mach-/Win32-APIs oder Linux-eBPF | `core.sys.linux.*`, `core.sys.darwin.*`, `core.sys.windows.*` | Geschützt durch `@cfg(target_os = "...")`; Plattformabdeckung unten prüfen |
| Bare-Metal, Firmware, MMIO-Register oder Targets ohne Laufzeit | `core.sys.embedded`, `core.sys.no_runtime`, `core.sys.mmio`, `core.sys.bitfield`, `core.sys.interrupt` | Vom Standard-Host-Bake ausgeschlossen; unter Bare-Metal-/Embedded-Profilen aktiviert |

## Schnellstart {#quick-start}

Klassifizieren Sie rohe Fehlercodes des Ziel-Betriebssystems in portable `OSErrorKind`-Werte und kapseln Sie rohe Dateideskriptoren in `FileDesc`:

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

### Ring-Schichtung {#ring-layering}

| Submodul | Ring | Rolle |
|---|---|---|
| `core.sys` (Dachmodul, `common`, `error`, `cabi`, `init`, `io_engine`, `bitfield`, `mmio`, `*_ops`, `process_native`, `fs_watch`, `locking`, `durability`, `linux/*`, `darwin/*`, `windows/*`, `embedded`, `no_runtime`) | **Ring 1 (`platform`, kohäsiv)** | OS-Syscall-, ABI-, TLS- und Hardware-Grenze (kohäsiv mit `core.mem`, `core.sync.atomic`, `core.intrinsics.lowlevel`, `core.simd`). |
| `core.sys.interrupt` | **Ring 2 (`data`)** | Wrapper `InterruptCell<T>` und `CriticalSection` auf Basis von `core.sync`. |
| `core.sys.signal` | **Ring 3 (`runtime`)** | `Signal`-ADT, Dispositionen, `SignalFlag`, `SignalRegistration` sowie Signal-Dispatch für asynchrone Worker (`core.signal` baut direkt darauf auf). |

| Bereich | Dateien |
|---|---|
| Gemeinsame Typen & Fehlertaxonomie | `common.vr`, `error.vr` (`OSErrorKind`) |
| C-ABI-FFI-Ganzzahl-Aliase | `cabi.vr` (`CInt`, `CUInt`, `CLong`, `CULong`, `CSize`, `CSSize`, `COff`, `CMode`, `CPid`, `CUid`, `CGid`, `CClockId`, `CSockLen`, `CFd`) |
| Rohe Syscall-Bindungen | `core/intrinsics/runtime/os.vr` (kanonischer Ort; `core/sys/raw.vr` existiert nicht mehr). |
| Gekapselte Operationen | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (jedes bindet rohe Intrinsics aus `core.intrinsics.runtime.os.{...}` ein). |
| Nativer Fork-sicherer Prozessstart | `process_native.vr` (`SpawnResult`, `native_spawn`, `native_kill`, `native_fd_write_all`, `native_fd_read_chunk`) |
| I/O-Abstraktion & Dateisystem-Überwachung | `io_engine.vr`, `fs_watch.vr` |
| Initialisierung | `init.vr` (`verum_init()`, `verum_shutdown()`, `InitError`) |
| Signale | `signal.vr` (`Signal`, `SignalFlag`, `SignalRegistration`, `on_signal`, `ignore_signal`, `reset_signal`, `raise_signal`) |
| Hardware-Steuerung | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bytebereichs-Dateisperrung | `locking/mod.vr` (`LockHandle`, affines RAII) |
| Absturzsichere Persistenz | `durability.vr` (`full_fsync`, `sync_directory`) |
| Alternative Laufzeitumgebungen | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (`mod.vr`, `error.vr`, `map.vr`, `program.vr` — eBPF-Map- und Programm-Loader in reinem Verum direkt über `SYS_BPF`, `SYS_PERF_EVENT_OPEN` und `SYS_IOCTL`). Unterstützt sowohl `x86_64` als auch `aarch64` – architekturspezifische Syscall-Nummern liegen in `arch.vr` und werden von `syscall.vr` re-exportiert; reine `x86_64`-Alt-Syscalls (`open`, `stat`, `mkdir`, …) stehen hinter `@cfg(target_arch="x86_64")`, während die portablen `*at`-Varianten (`openat`, `newfstatat`, `mkdirat`, …) auf beiden Architekturen verfügbar sind. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `signal_watch.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `winerror.vr`, `bcrypt.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Plattformabdeckung {#platform-coverage}

`core.sys` bildet die unterste Schicht der Bibliothek: dünne Wrapper über das Betriebssystem, je Plattform bedingt eingebunden. Was verfügbar ist, hängt von der Zielplattform ab, für die gebaut wird, und die Unterschiede zwischen den Plattformen sind groß genug, um sie bei der Planung zu berücksichtigen.

Das Dachmodul `core.sys` sowie alle Plattformmodule für Linux
(`core.sys.linux.*`) und Windows (`core.sys.windows.*`) bestehen die
Quellcode-Zulassung auf ihren jeweiligen Ziel-Triples
(`@cfg(target_os = "linux")` und `@cfg(target_os = "windows")`); das
Laufzeitverhalten auf Zielhosts wird unten je Modul separat verfolgt.

:::caution{title="Abdeckung ist modul- und zielspezifisch"}

Die folgende Tabelle fasst dokumentierte Modulaudits zusammen; sie ist keine erneute plattformübergreifende Revalidierung. Lesen Sie jede Zeile zusammen mit der jeweiligen Modulseite und dem verlinkten Audit. Eine bestandene Interpreter-Suite belegt weder native Unterstützung noch Windows-Unterstützung. Insbesondere gilt:

* Windows-Syscall-Bindungen (`core.sys.windows.*`) sowie die Verzeichnis- und
  Wide-Path-Wrapper in `core.io.file` / `core.io.fs` bestehen die
  `@cfg(target_os = "windows")`-Quellcode-Zulassung, aber das Laufzeitverhalten
  auf Windows-Hosts bleibt in der CI weiterhin nicht verifiziert. Details finden
  Sie unter [Datei-I/O](./io.md).
* Mehrere Schnittstellen von `core.sys` sind nur über den Interpreter erreichbar; der Ahead-of-Time-Pfad für Programme, die ein Untermodul der Standardbibliothek einbinden, ist eine eigene Fragestellung, die auf dieser Seite nicht beantwortet wird.

:::

## Gemeinsame Typen {#common-types}

`OSError` stellt rohe Plattform-Fehlerdaten über seine öffentlichen Felder `code` und `message` bereit. `OSError.from_code(code)` konstruiert einen Fehler aus einem nativen Fehlercode; `OSError.new(code, message)` bewahrt eine übergebene Diagnosenachricht. `kind()` gibt eine `OSErrorKind`-Kategorie für das Kompilierungsziel zurück. Der Kategorietyp ist über `core.sys.error` und `core.sys.common` verfügbar.

Die Klassifikation verwendet Linux-`errno`-, macOS-`errno`- oder Windows-WinError-Konstanten, einschließlich Winsock-Fehlern in der Windows-Domäne. Gleiche Ganzzahlen auf verschiedenen Systemen müssen nicht denselben Fehler bedeuten. `would_block()` und `interrupted()` nutzen diese zielspezifische Klassifikation. Unbekannte Codes sowie Ziele ohne deklarierte Klassifikationstabelle liefern `OSErrorKind.Unknown`; der ursprüngliche `Int`-Code und die Nachricht bleiben erhalten. Der Diagnosetext bestimmt die Kategorie nicht.

| Typ | Bedeutung |
|------|---------|
| `OSError` | Nativer `code: Int` und `message: Text`, mit portabler Klassifikation über `kind()`. |
| `FileDesc` | Eigenständiger Typ, der einen `Int`-Dateideskriptor kapselt. |
| `IOVec` | Adresse und Länge eines Byte-Puffers für vektorisierte I/O. |
| `PageSize` | Alias von `USize`. |
| `MemProt` | Lese-, Schreib- und Ausführungsberechtigungen. Verwenden Sie `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` oder `READ_WRITE_EXEC` auf `MemProt`. |
| `MapFlags` | Sharing- und Platzierungs-Flags. `MapFlags.PRIVATE_ANON` erzeugt ein privates anonymes Mapping. `MapFlags.SHARED` teilt ein dateigebundenes Mapping. |
| `SysMemoryOrdering` | Low-Level-Speicherordnungs-Enum in `core.sys.common`, re-exportiert als `core.sys.SysMemoryOrdering` (bewusst präfigiert, um `core.sync.atomic.MemoryOrdering` nicht zu verdecken). |

### Portable OS-Fehlertaxonomie — `core.sys.error` {#portable-os-error-taxonomy-core-sys-error}

`core.sys.error` ordnet rohe Fehlercodes des Zielbetriebssystems (`errno` unter Linux/macOS, Win32-/Winsock-`WinError` unter Windows) in das 15-variantige Enum `OSErrorKind` ein, ohne Zahlentabellen plattformübergreifend zu vermengen:

| Variante | Linux / macOS `errno` | Windows `WinError` / Winsock |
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
| `Unknown` | Jeder andere Code oder nicht deklariertes Ziel | Jeder andere Code |

### C-ABI-Ganzzahl-Aliase — `core.sys.cabi` {#c-abi-integer-aliases-core-sys-cabi}

Jeder `extern`-Block in `core/sys/{linux,darwin,windows}` verwendet die breitengebundenen C-ABI-Tupel-Newtypes aus `core.sys.cabi` statt Verums natürlichem 64-Bit-`Int` und verhindert so ABI-Unverträglichkeiten an FFI-Grenzen:

| Verum-Typ | Zugrundeliegender Typ | C- / POSIX-Typ | Typische Verwendung |
|---|---|---|---|
| `CInt` | `(Int32)` | `int` | Dateideskriptoren, Signalnummern, `errno`, Flags |
| `CUInt` | `(UInt32)` | `unsigned int` | Vorzeichenlose Zähler und Flags |
| `CLong` | `(Int)` | `long` (POSIX 64-Bit) | `time_t`, registerbreite `long`-Werte |
| `CULong` | `(UInt)` | `unsigned long` (POSIX 64-Bit) | `ino_t`, `nlink_t`, Größen |
| `CSize` | `(USize)` | `size_t` | Pufferlängen, Allokationsgrößen |
| `CSSize` | `(Int)` | `ssize_t` | Rückgabewerte von `read`/`write`/`recv`/`send` (`-1` bei Fehler) |
| `COff` | `(Int)` | `off_t` | Offsets bei `lseek` und `mmap` |
| `CMode` | `(UInt32)` | `mode_t` | Modusbits für `open`/`chmod`/`mkdir` |
| `CPid` | `(Int32)` | `pid_t` | Prozess- und Thread-IDs (`getpid`, `fork`, `waitpid`) |
| `CUid` / `CGid` | `(UInt32)` | `uid_t` / `gid_t` | Benutzer- und Gruppen-IDs |
| `CClockId` | `(Int32)` | `clockid_t` | `clock_gettime` / `clock_settime` |
| `CSockLen` | `(UInt32)` | `socklen_t` | Adresslängen für `bind`/`connect`/`accept`/`getsockopt` |
| `CFd` | `(Int32)` | POSIX-fd (`int`) | Universeller Roh-fd-Alias; Sentinels `CFD_STDIN` (`0`), `CFD_STDOUT` (`1`), `CFD_STDERR` (`2`) |

### Konstanten {#constants}

```verum
public const PAGE_SIZE: USize = 4096;        // core.sys.page_size() für die OS-Seitengröße zur Laufzeit verwenden
public const MAX_CONTEXT_SLOTS: Int = 256;
public const CONTEXT_SLOT_COUNT: Int = 256;
public const CONTEXT_DYNAMIC_SLOT_BASE: Int = 32;
public const CONTEXT_STACK_DEPTH: Int = 8;
```

---

## Plattformübergreifende Datei- und Zufallshelfer — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Plattformunabhängige Syscall-Wrapper, die unter einer einheitlichen Signatur an `sys.linux` / `sys.darwin` / `sys.windows` delegieren. Dies ist die Schnittstellenform, die reine Verum-Standardbibliotheksmodule (`core.database.sqlite`, `core.security.aead`, `core.io.file`) tatsächlich aufrufen.

```verum
// Datei-I/O — alle positionell, verändern den fd-Offset nicht
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Datei-Metadaten
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Persistenz
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC unter macOS, fsync unter Linux (data_only_fsync ruft fdatasync auf)
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Bytebereichs-Advisory-Dateisperren (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Kryptographische Zufallszahlen — getrandom (Linux) / safe_getentropy (macOS) / BCryptGenRandom (Windows)
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Alle Wrapper tragen `IntrinsicHint.RequiresPermission`; die
Berechtigungsprüfung wird durch den Kontext des Aufrufers und die
Capability-Prüfungen des Compilers durchgesetzt. Fehler sind **typisierte
`OSError`** mit rohem Plattformcode und lokalisierter Meldung.

`random_bytes(buf)` füllt `buf` aus dem Plattform-CSPRNG: direkte `getrandom(2)`-Syscalls mit Wiederholung bei `EINTR` unter Linux, `core.sys.darwin.libsystem.safe_getentropy` in 256-Byte-Blöcken unter macOS und `BCryptGenRandom` unter Windows. `safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError>` wird sowohl in Stufe 0 als auch in Stufe-1-AOT über `@intrinsic("sys_getentropy", buf, len)` verteilt und prüft `0 <= len <= 256` sowie einen Nicht-Null-Zeiger `buf` für `len > 0`. In Stufe-1-AOT bezieht `verum_sys_getentropy` Betriebssystem-Entropie anhand des Ziel-Triples — Darwin-`getentropy` mit `__error`, direkte Linux-Inline-Syscall-Schleife `SYS_GETRANDOM` mit Wiederholung bei `-EINTR`, Windows-`ProcessPrng` und `-ENOSYS` auf nicht unterstützten Zielen — ohne Null-Fallback und ohne libc außerhalb dokumentierter Betriebssystem-ABIs.

## Seitenausrichtung {#page-alignment}

```verum
public pure fn page_align_up(size: USize) -> USize
public pure fn page_align_down(size: USize) -> USize
public pure fn is_page_aligned(size: USize) -> Bool
```

---

## Betriebssystemspeicher {#os-memory}

Plattformübergreifende direkte Betriebssystem-Allokation in `core.sys.common`
(gestützt auf `mmap` / `VirtualAlloc`, unter Umgehung von CBGR):

```verum
public fn os_alloc(size: Int, alignment: Int) -> Maybe<&unsafe Byte>
public unsafe fn os_free(ptr: &unsafe Byte, size: Int)
```

Diese Operationen bilden die Grundlage für den Segment-Allokator in `mem`.
Plattformspezifische Schutz- und Hinweisaufrufe (`mmap`, `munmap`, `mprotect`,
`madvise` unter Linux/Darwin; `VirtualAlloc`, `VirtualFree`, `VirtualProtect`
unter Windows) befinden sich in `core.sys.linux.mem`,
`core.sys.darwin.libsystem` und `core.sys.windows.kernel32`.

---

## Threads und TLS {#threads-and-tls}

Plattformübergreifende Thread- und CPU-Helfer, exportiert aus `core.sys`:

```verum
public fn get_thread_id() -> UInt64          // OS-native TID (core.sys.common)
public fn num_cpus() -> Int                  // Anzahl aktiver CPUs (core.sys)
```

Betriebssystem-Thread-Erzeugung und Low-Level-Synchronisation befinden sich in den zielspezifischen Modulen:

| Plattformmodul | Thread-Typen & Helfer | Synchronisationstypen |
|---|---|---|
| `core.sys.linux.thread` | `Thread` (Alias für `LinuxThread`), `ThreadFn`, `ThreadError`, `spawn` (von `core.sys` als `spawn_thread` re-exportiert), `yield_now`, `futex_wait`, `futex_wake`, `futex_requeue` | `LinuxMutex`, `LinuxCondvar`, `LinuxSpinLock` |
| `core.sys.darwin.thread` | `Thread` (Alias für `DarwinThread`), `ThreadFn`, `ThreadError`, `spawn`, `yield_now`, `current_thread`, `current_tid`, `futex_wait`, `futex_wake` | `DarwinMutex`, `DarwinCondvar`, `DarwinSpinLock`, `DarwinOnce`, `FutexMutex`, `FutexCondvar` |
| `core.sys.windows.thread` | `WindowsThread`, `ThreadFunc`, `WindowsThreadError`, `spawn`, `yield_now`, `current_thread_id`, `futex_wait`, `futex_wake` (präfixlose Aliase `Thread` / `ThreadError` / `Mutex` / `Condvar` / `SpinLock` / `Once` / `Semaphore` werden von `core.sys.windows` re-exportiert) | `WindowsMutex`, `WindowsCondvar`, `WindowsSpinLock`, `WindowsOnce`, `Win32Semaphore` |

### TLS (Thread-lokaler Speicher) {#tls-thread-local-storage}

Plattformspezifische TLS-Bootstrap-Module (`core.sys.linux.tls`,
`core.sys.darwin.tls`, `core.sys.windows.tls`) verwalten den Kontrollblock je
Thread (`ThreadControlBlock` / `DarwinThreadControlBlock` / `WindowsThreadControlBlock`) über
`init_main_thread_tls`, `create_thread_tls`, `cleanup_thread_tls`,
`get_current_tcb`, `get_tid_fast` und `check_stack_guard` sowie
Kontext-Slot-Operationen je Thread (`ctx_get`, `ctx_set`, `ctx_clear`,
`ctx_push`, `ctx_pop`). Unter Linux liest und schreibt `core.sys.linux.tls`
TCB-Felder über die Low-Level-Laufzeit-TLS-Intrinsics (`tls_read_ptr`,
`tls_write_ptr`, `tls_read_i32`, `tls_write_i32`, `tls_read_usize`,
`tls_write_usize`).

---

## Kontextsystem (V-LLSI-Speicher) {#context-system-v-llsi-storage}

Das dynamische `using` / `provide`-System speichert seine Bindungen in
Thread-lokalen TLS-Kontext-Slots (`MAX_CONTEXT_SLOTS = 256`,
`CONTEXT_STACK_DEPTH = 8`), gestützt auf die VBC-/AOT-Slot- und Frame-Intrinsics
(`ctx_slot_get_pointer`, `ctx_slot_set_pointer`, `ctx_slot_clear`,
`context_frame_push`, `context_frame_pop`).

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

Benutzercode interagiert damit über `provide` / `using` — siehe [Sprache → Kontextsystem](/de/docs/language/context-system).

### `core.sys.context_ops` — rohe V-LLSI-TLS- und DI-Schnittstelle {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Die dünnen Wrapper in `core.sys.context_ops` liegen eine Schicht unterhalb der oben gezeigten typisierten `ctx_*`-API. Sie nehmen einen rohen `Int`-basierten Slot oder eine `type_id` entgegen und leiten diese direkt an das zugrundeliegende Interpreter- bzw. AOT-Intrinsic weiter. Verwenden Sie diese Schnittstelle ausschließlich in Code zur Laufzeitimplementierung; Benutzercode sollte stattdessen zur typisierten `ctx_*`-Familie greifen.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI-Arena-Obergrenze pro Thread

public fn tls_get(slot: Int) -> Int                    // TLS-Slot lesen
public fn tls_set(slot: Int, value: Int)               // TLS-Slot schreiben

public fn context_provide(type_id: Int, value: Int)    // DI-Wert auf den Stack legen
public fn context_get(type_id: Int) -> Int             // jüngstes provide für type_id
public fn context_end(type_id: Int)                    // jüngstes provide entfernen

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // oberstes Element entnehmen (Stufe 1 ruft Callback auf)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // Stack auf depth kürzen
```

#### Vertrag für Stufe 0 vs. Stufe 1 {#tier-0-vs-tier-1-contract}

| Operation | Stufe 0 (Interpreter) | Stufe 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | Round-Trip über `state.context_stack` | Round-Trip über Thread-eigenen TCB |
| `context_provide` / `context_get` / `context_end` | Round-Trip über `state.context_stack` | Round-Trip über Thread-eigenen TCB |
| `defer_register` / `defer_run_to` / `defer_depth` | verwaltet `(fn_id, arg)`-Stack – Tiefenverfolgung exakt | verwaltet Stack + Cleanup-Callback-Dispatch |
| `defer_execute` (Callback-Aufruf) | **nicht aufgerufen** – der Interpreter kann keinen indirekten `fn(Int) -> Int`-Dispatch synthetisieren | Aufruf über Call-Frame-Mechanismus |

Unter Stufe 0 laufen die V-LLSI-Intrinsics für TLS, Kontext und `defer`-Stack-Verfolgung über den Kontext-Stack des Interpreters; die Callback-Ausführung von `defer_execute` läuft nativ im Tier-1-AOT. Die Konformitätssuite befindet sich unter `core-tests/sys/context_ops/`.

---

## Werttypen — `sys.io_engine` {#value-types-sys-ioengine}

Mit Verfeinerungstypen versehene Werttypen, die vom nachfolgenden `IOEngine`-Protokoll verwendet werden.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // immer nicht-negativ
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### Konstruktoren und Zugriffsmethoden von `EngineDuration` {#engineduration-constructors-and-accessors}

| Konstruktor | Rückgabewert |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 Jahre) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (Obergrenze 1 Jahr) |

| Zugriffsmethode | Rückgabewert |
|---|---|
| `d.as_nanos()` | `d.0` (Identität) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | begrenzt bei `EngineDuration.MAX` |
| `d.saturating_sub(other)` | begrenzt unten bei `EngineDuration.ZERO` |
| `d.to_timespec()` | POSIX-`timespec`-Projektion |

### Prädikate von `Fd` {#fd-predicates}

| Methode | Semantik |
|---|---|
| `Fd.INVALID` | Sentinel `Fd(-1)` |
| `f.as_raw()` | `Int32`-Zugriff |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (löst bei ungültigem Deskriptor Panic aus) |

### Standarddeskriptoren {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O-Engine {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // Standardimplementierung über `wait`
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

// Nutzlastfelder der CompletionOp-Varianten sind auf `public(in core.sys)` beschränkt.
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
    | Close { fd: Fd }              // Fd, nicht ValidFd — kann bereits geschlossen sein
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 }
    | Nop;

type CompletionResult is {
    user_data: UInt64,              // eigenes Token des Aufrufers, unverändert zurückgegeben
    result: Int32,                  // negativ = errno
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
type ErrnoCode is Int32 { > 0 };    // verfeinert: ein errno ist niemals <= 0

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

Verwenden Sie `submit_one(op, user_data)`, um eine einzelne Operation an einen Treiber zu übergeben. Für einen Batch leiht `submit(ops)` ein veränderliches Slice aus Operationen und ihren Abschluss-Tags aus. `OpBatch.submit_to` benötigt einen veränderlichen Batch. Seine Methode `as_slice()` gewährt schreibgeschützten Zugriff zur Inspektion.

Der Treiber verarbeitet den Batch der Reihe nach. Eine erfolgreiche Anzahl bezeichnet das akzeptierte Präfix. Schlägt bereits die erste Operation fehl, gibt der Treiber einen Fehler zurück. Halten Sie jeden akzeptierten Puffer am Leben, bis seine Operation abgeschlossen oder der Abbruch bestätigt ist. Halten Sie beschreibbare Puffer während dieses gesamten Zeitraums exklusiv. Das veränderliche Ausleihen bei der Übergabe allein erzwingt nicht die Lebensdauer einer ausstehenden Operation.

`op_timeout(ts)` übernimmt sein zweifeldriges `TimeSpec` als Wert.

Unter Darwin können zwei No-Ops dasselbe 64-Bit-Tag tragen. Jedes erzeugt einen eigenen Abschluss mit null Bytes, und `user_data()` gibt das ursprüngliche Tag zurück. Derselbe `wait`-Aufruf kann ein unmittelbares Ergebnis und ein Kernel-Timer-Ereignis einsammeln. Der generische Lese- und Schreibabschluss unter Darwin nutzt weiterhin Bereitschaftsbenachrichtigungen. Verwenden Sie die Deskriptor-Lese- und -Schreib-APIs, wenn Sie die übertragenen Bytes benötigen.

`create_io_engine` nimmt eine Warteschlangentiefe entgegen und gibt `some E: IOEngine` zurück.

Plattformauswahl:

- **Linux**: `IoUringDriver` (Fallback: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` und `op_write(fd, buffer, offset)` bewahren den vorzeichenbehafteten Byte-Offset. Übergeben Sie `-1`, um ab der aktuellen Dateiposition fortzufahren, `0`, um am Anfang zu beginnen, oder einen positiven Offset für positionelle I/O. Beide Konstruktoren weisen Offsets unter `-1` zurück.

Unter macOS registriert `KqueueDriver.add_read_oneshot(fd, token)` eine einmalige Bereitschaftsbenachrichtigung. `add_timer(id, milliseconds, token, oneshot)` registriert einen Timer. `poll(0)` kehrt sofort zurück, ein positiver Timeout wird in Millisekunden gemessen und ein negativer Timeout wartet unbegrenzt. Lesen Sie `get_event(i)` für Indizes unterhalb der zurückgegebenen Anzahl. Der Abschluss trägt das ursprüngliche 64-Bit-Token. `close()` gibt den Deskriptor frei, und das Verwerfen eines aktiven Treibers schließt ihn ebenfalls. Ein lesbarer Deskriptor erfordert weiterhin einen Leseaufruf, um seine Bytes zu übertragen.

`create_io_engine` konvertiert Fehler bei der Backend-Initialisierung in `EngineIoError`. Verwenden Sie `EngineIoError.from_os(error)` für einen `OSError` oder `EngineIoError.from_os_code(code)` für einen nativen `Int`-Code des Kompilierungsziels. Keine der beiden Konvertierungen engt den Code auf `Int32` ein.

Bekannte Kategorien bleiben strukturiert; Fehler ohne portable Kategorie behalten ihren Betriebssystemcode und ihre Diagnosenachricht in `Other`. Linux versucht `epoll`, wenn die Initialisierung von `io_uring` fehlschlägt, und gibt den `epoll`-Fehler zurück, falls auch dieser Fallback scheitert. Die Factory bewahrt nicht beide Fehler.

Diese Konverter interpretieren `errno`- oder WinError-Codes, keine `NTSTATUS`-Werte. Der Windows-IOCP-Abschlusspfad benötigt noch eine korrekte `NTSTATUS`-Übersetzung sowie volle Bitbreite bei Abschluss-Bytezählern; die Unterstützung portabler Fehlerklassifikation belegt noch nicht die Korrektheit dieses Abschluss-Backends.

---

## Dateisystem-Watcher — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Native, ereignisgesteuerte Dateisystemüberwachung auf Basis der jeweiligen Kernel-Einrichtung der Plattform:

| Plattform | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch`, direkte Syscalls) |
| Windows | `ReadDirectoryChangesW` (Overlapped + `WaitForMultipleObjects`) |

Latenz im Sub-Millisekundenbereich, kernelgesteuert; kein Polling-Overhead.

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
    /// Öffnet einen neuen Watcher. `Err`, wenn das native Backend
    /// nicht verfügbar ist oder nicht initialisiert werden konnte.
    public fn new() -> Result<FsWatcher, Text>;

    /// Fügt einen Pfad zur Überwachungsmenge hinzu. Derselbe Pfad kann
    /// mehrfach hinzugefügt werden; Ereignisse feuern einmal pro Registrierung.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Entfernt eine zuvor hinzugefügte Überwachung. Das Entfernen eines
    /// nie hinzugefügten Pfads liefert `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Wartet auf die nächsten Ereignisse. Eine LEERE LISTE bedeutet, dass
    /// der Timeout abgelaufen ist, keinen Fehler. Timeout in Millisekunden;
    /// `-1` blockiert unbegrenzt.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Es gibt kein `.watch()`, kein `.recv()` und kein `.recv_with_timeout()` — die Überwachungsmenge wird über `add`/`remove` verwaltet, und Ereignisse werden über `wait` abgerufen, das eine LISTE zurückgibt, weil ein einziges Kernel-Aufwecken mehrere Ereignisse mitführen kann. Ein begrenztes Warten erfolgt mit `wait(ms)`, ein blockierendes mit `wait(-1)`.

:::caution{title="Einschränkung im Stufe-0-Interpreter"}
`FsWatcher.new()` löst unter dem Interpreter einen Panic aus, bevor irgendeine Dateisystemaktivität stattfindet:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Die Typen selbst funktionieren einwandfrei — `FsEventKind` und `FsEvent` lassen sich konstruieren, matchen und durchlaufen Round-Trips — ebenso wie der übrige Teil der `sys`-Schicht darum herum, weshalb der Fehler leicht übersehen werden kann: das Lesen und Schreiben von Dateien über `io.file` funktioniert in demselben Programm. Die obige Signatur entspricht dem, was `core/` deklariert und wogegen ein AOT-Build kompiliert; die Live-Ausführung von `FsWatcher.new()` im Interpreter wird nicht unterstützt.
:::

---

## Bytebereichs-Dateisperren — `sys.locking` {#byte-range-file-locks-sys-locking}

Hochstufiger, typisierter Wrapper um die plattformspezifischen `fcntl`-
(`F_OFD_SETLK` unter Linux, `F_SETLK` unter Darwin) und `LockFileEx`-Primitive
(Windows) in `sys.common`. Die benutzerseitige Oberfläche drückt den
Lebenszyklus über ein affines `LockHandle` aus, das seinen Empfänger bei
`unlock` konsumiert und so Sperrenlecks auf dem zugrundeliegenden
Dateideskriptor verhindert.

```verum
mount core.sys.locking.{
    FileLockKind, LockRegion, LockError, LockHandle,
    try_lock, unlock, try_lock_byte_exclusive, try_lock_byte_shared,
};

public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = „ab start bis EOF“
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

Das 5-stufige SQLite-Sperrprotokoll (SHARED / RESERVED / PENDING / EXCLUSIVE)
baut in `core.database.sqlite.native.l0_vfs.locking` auf diesen Primitiven auf.
Unter POSIX nur beratend (*advisory*); unter Windows verbindlich (*mandatory*);
NFS wird nicht unterstützt (`try_lock` liefert auf nicht unterstützten
Dateisystemen `LockError.IoFailure`).

---

## Absturzsichere Persistenz — `sys.durability` {#crash-safe-persistence-sys-durability}

Absichtsorientierte Re-Export-Oberfläche über den Persistenzprimitiven in `sys.common`. Aufrufer bevorzugen `mount core.sys.durability.{full_fsync, sync_directory}` gegenüber dem Griff in den allgemeinen `common`-Namensraum, sodass die Absicht direkt an der Importstelle sichtbar wird.

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

Plattformspezifische Backends:

| Plattform | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` direkter Syscall | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)` (leert den Schreibcache des Datenträgers, stärker als gewöhnliches `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | No-Op (NTFS führt Verzeichnisaktualisierungen synchron im Journal) |

Wird von [`core.database`](/de/docs/stdlib/database) zwischen WAL-Frame-Flush
und Checkpoint sowie von [`core.io`](/de/docs/stdlib/io) für atomare
Write-and-Rename-Persistenz verwendet.

---

## Initialisierung {#initialization}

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

// `SysInitPanicInfo`, und trägt die Position als drei einfache
// Felder statt als `SourceLocation`. Eine Thread-ID gibt es nicht.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

`verum_init()` nimmt keine Parameter entgegen und initialisiert nacheinander
TLS, das Kontextsystem, den CBGR-Allokator und den Panic-Handler
(`verum_shutdown()` baut sie in umgekehrter Reihenfolge ab). Die Fehlerzweige
benennen jeweils das Subsystem, dessen Start fehlgeschlagen ist, zusammen mit
einem `reason`. Die Funktion `panic_impl` kehrt niemals zurück.

Die als `unsafe` markierte Funktion `core.sys.init.set_panic_handler` nimmt einen Callback entgegen. Der Callback erhält `&SysInitPanicInfo`, gibt `()` zurück und darf niemals selbst ein Panic auslösen. Der Compiler prüft, dass der Callback synchron läuft und dass das Verwerfen jedes erfassten (*captured*) Wertes ohne Unterbrechung (*suspend*) abgeschlossen werden kann.

Ein Wrapper, der ein beliebiges `fn(&SysInitPanicInfo)` entgegennimmt, verliert die Garantie über erfasste Werte. Das Weiterleiten eines solchen Parameters an `set_panic_handler` schlägt selbst innerhalb eines `unsafe`-Blocks fehl. Übergeben Sie direkt eine benannte synchrone Funktion oder registrieren Sie ein Closure, bei dem der Compiler dessen Erfassungen prüfen kann.

---

## Zeitoperationen — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` ist die Syscall-nahe Schicht, auf der [`core.time`](/de/docs/stdlib/time) aufbaut. Zwei Record-Typen und eine kompakte Oberfläche freier Funktionen routen in drei mit `@intrinsic` dekorierte Rohfunktionen (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`), deren Laufzeit in `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs` (Interpreter / Stufe 0) und `crates/verum_codegen/src/llvm/platform_ir.rs` (AOT / Stufe 1) implementiert ist.

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Methode | Rückgabewert | Semantik |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Abfrage der monotonen Uhr — nicht-negativ, über aufeinanderfolgende Aufrufe hinweg monoton steigend. POSIX `clock_gettime(CLOCK_MONOTONIC)` / Äquivalent. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, ausgedrückt als Dauer. |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`. |

### `SysTimeOpsDuration` {#systimeopsduration}

| Konstruktor | Rückgabewert |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| Zugriffsmethode | Rückgabewert |
|---|---|
| `d.as_nanos()` | `d.nanos` (Identität) |
| `d.as_micros()` | `d.nanos / 1_000` (Ganzzahldivision, Rundung gegen Null) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Die Kette der Zugriffsmethoden bildet eine Verfeinerung: `d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Freie Funktionen {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // schläft für d.nanos Nanosekunden
public fn sleep_ms(ms: Int)              // schläft für ms Millisekunden
public fn sleep_secs(s: Int)             // schläft für s Sekunden
public fn wall_clock_ms() -> Int         // Millisekunden seit Unix-Epoche (Systemuhr)
```

### Konformität und bekannte Einschränkungen {#conformance-open-defects}

Siehe [die Modulstatustabelle weiter unten](#module-status) für die Abdeckung pro Modul. Sowohl die arithmetische API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) als auch die Uhr-API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) bestehen sowohl im Interpreter als auch unter AOT.

---

## Dateioperationen — `sys.file_ops` {#file-operations-sys-fileops}

Dünne Verum-seitige Schicht über den kanonischen POSIX-Datei-Syscalls. Der Newtype `OpenMode` kapselt die kanonischen Bitmuster der `O_*`-Flags, sodass Aufrufer plattformspezifische Konstanten nicht direkt importieren müssen.

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // None bei ENOENT
public fn write_file(path: Text, content: Text) -> Bool  // true bei Erfolg
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // false wenn nicht vorhanden
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 Sentinel
```

Der Fehlervertrag ist auf dieser Ebene bewusst verlustbehaftet — der Aufrufer erhält ein `Maybe` oder `Bool` und muss `errno` gesondert prüfen, falls eine strukturierte Fehlerweitergabe benötigt wird. `core.io.fs` stellt die höherstufige Schnittstelle bereit, die Fehler über `Result<T, OSError>` abbildet.

---

## Prozessoperationen — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type SysChild is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement SysChild {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" wenn stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<SysChild>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` und `arg_count()` legen denselben Aufruf offen wie `core.base.env`. Verwenden Sie `core.base.env.arg(i)` für optionalen indizierten Zugriff. Verwenden Sie `arg_unchecked(i)`, wenn der Aufrufer `0 <= i < arg_count()` sichergestellt hat. Ein Index außerhalb des gültigen Bereichs bricht die Ausführung ab.

Der Low-Level-Einstiegspunkt `init_process_args(argc, argv)` in `core.sys.common` und seine Weiterleitungs-API in `core.base.env` sind `unsafe`. Er akzeptiert die vom Betriebssystem gehaltene Argumenttabelle `*const *const Byte`, keine verwaltete Referenz. Der Aufrufer muss sie einmalig vor dem Start weiterer Threads initialisieren und die Tabelle sowie deren NUL-terminierte Zeichenketten über die gesamte Prozesslebensdauer hinweg am Leben halten. Die rohen Argument- und Umgebungs-Getter bewahren diesen Eigentumsvertrag; sie verlängern nicht die Lebensdauer eines lokalen Puffers. Unter macOS liest `core.sys.darwin.libsystem.process_environment()` die Prozess-Umgebungstabelle; Aufrufer müssen den Zugriff gegen Änderungen an dieser Umgebung synchronisieren.

---

## Nativer Fork-sicherer Prozessstart — `core.sys.process_native` {#native-fork-safe-process-spawn-core-sys-processnative}

Direkte Syscall-Implementierung von `pipe` + `fork` + `dup2`/`dup3` + `execve`
für Linux und macOS (ohne libc, ohne C-Shims) als Unterbau für `core.io.process`
und `core.shell`. Um nach `fork()` strikt Async-Signal-sicher zu bleiben,
materialisiert der Elternprozess vor dem Fork einen zusammenhängenden
NUL-terminierten `argv`-Byte-Blob samt Zeigertabelle vorab; der Kindprozess
allokiert niemals, erwirbt keine Sperren, greift nicht auf Laufzeit-TLS zu und
beendet sich direkt mit `_exit(127)` / `exit_group(127)`, falls `dup` oder
`execve` fehlschlägt.

```verum
public type SpawnResult is {
    public pid:       Int,
    public stdin_fd:  Int,   // -1, falls nicht gepiped
    public stdout_fd: Int,   // -1, falls nicht gepiped
    public stderr_fd: Int,   // -1, falls nicht gepiped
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

`native_fd_write_all` und `native_fd_read_chunk` arbeiten mit 4096-Byte-Stack-Puffern
und wiederholen `EINTR` intern. Unter Windows geben alle vier Funktionen
`Result.Err(...)` zurück und verweisen Aufrufer auf `core.io.process`.

---

## Signal-Primitive — `core.sys.signal` {#signal-primitives-core-sys-signal}

`core.sys.signal` (Ring 3) beherbergt das plattformübergreifende `Signal`-ADT
(18 POSIX-Varianten mit den `pure`-Methoden `to_raw`, `from_raw`, `name` und `is_catchable`), die
rohe Dispositionssteuerung (`ignore_signal`, `reset_signal`, `raise_signal`),
das atomare `SignalFlag`, nicht-erfassende automatische Prozess-Callbacks
(`on_signal`), bereichsgebundene erfassende Registrierungen
(`affine SignalRegistration`) sowie die 6-variantige `SignalError`-Taxonomie.
Plattform-Kernel-Watches befinden sich in `core.sys.linux.signal_watch.SignalWatch`
und `core.sys.darwin.signal_watch.SignalWatch`.

Siehe **[`core.signal`](/de/docs/stdlib/signal)** für die vollständige
Signalnummerntabelle, die dreischichtige Architektur
(`core.sys.signal` → `core.signal` → `core.shell.signal`) und asynchrone
Anwendungsbeispiele.

---

## Rohes TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Reine FFI-Fallback-Sockettypen. Die benutzerseitige, reichhaltige API befindet sich in [`core.net.tcp` / `core.net.udp`](/de/docs/stdlib/net) — `RawTcpStream`, `RawTcpListener` und `RawUdpSocket` sind hier die rohen Typen, zu denen Benutzercode NICHT greifen sollte, es sei denn, er umgeht gezielt die asynchrone `IOEngine`-Grenze (z. B. in Low-Level-Test-Harnesses).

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

Das Präfix `Raw*` ist verpflichtend — vor der Umbenennung verdeckten die bloßen Namen `TcpStream` / `TcpListener` / `UdpSocket` stillschweigend die reichhaltige `core.net.*`-API und störten die Methodenauflösung von `addr.port()`.

---

## Modulstatus {#module-status}

Jedes `core.sys.*`-Modul trägt einen expliziten Konformitätsstatus, damit Sie sehen können, welche Teile der Oberfläche konformitätsgetestet sind und welche partiell bleiben. Der Status bildet die Wahrheitstabelle über die API-Oberfläche des Moduls ab, wie sie von `core-tests/sys/<module>/` sowohl unter `verum test --interp` (Stufe 0 VBC-Interpreter) als auch unter `verum test --aot` (Stufe 1 LLVM AOT) geprüft wird.

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, zuzüglich der Abdeckungshürde, die das Konformitätsinventar für seine Bestnote festlegt: algebraische Gesetze durch Property-Tests abgesichert, modulübergreifende Standardbibliotheks-Integration verifiziert und die Audit-Befunde des Moduls umgesetzt oder weitergeleitet. Ein **stable**-Modul steigt zu **complete** auf, sobald dies erreicht ist — die beiden Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode konformitätsgetestet. Algebraische Gesetze durch erschöpfende oder großflächige Property-Tests abgesichert. Modulübergreifende Integration verifiziert. Interpreter und AOT stimmen bei jedem Test überein. Für den Produktionseinsatz geeignet. |
| **partial** | Teilmenge der öffentlichen API ist konformitätsgetestet. Der Rest wird in `regression_test.vr` über mit `@ignore` versehene (oder Workaround-)Tests erfasst, welche die konkreten Defekte festpinnen, die eine vollständige Abdeckung blockieren. Die nicht-ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Offene Defekte“ dokumentiert. |
| **regression-only** | Modul wird durch vorgelagerte Standardbibliotheks- oder Sprachdefekte blockiert. Tests der öffentlichen API bleiben deaktiviert; es existieren lediglich mit `@ignore` markierte Regressionstests, um die Fehlerbilder festzuhalten. Nicht in der Produktion verwenden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, und das Modul ist nicht durch die Konformitätssuite in `core-tests/` geleitet. Die aktuelle Seite ist eine bestmögliche Momentaufnahme des Quellcodes und kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul noch nicht ausgeführt, sodass keine Angabe in seiner Zeile eine Messung darstellt. Unterschied zu **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit der Liveness-Prüfung, die ein Ergebnis verlangt, wurde keines aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — die Typ-Ebene ist abgedeckt: `PAGE_SIZE`, die Seitenausrichtungs-Helfer, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysMemoryOrdering`, `SysContextError`, `FcntlLockKind` sowie die Konstantenfamilien `ACCESS_*` / `SEEK_*` / `F_*LCK` zuzüglich der Kontext-Slot-Grenzen. |
| `error.vr`         | **partial** | [core-tests/sys/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/error) — 15-variantige portable `OSErrorKind`-Taxonomie direkt im Interpreter abgedeckt; zielspezifische Code-Klassifikation (`native_error_kind`, `native_error_message`) transitiv über `core-tests/sys/common` getestet. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — Unit-, Property- und Regressionssuiten decken jeden C-ABI-Alias (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) im Round-Trip über Tupel-Newtype-Konstruktion sowie die Sentinels `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` ab. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — Unit-, Property-, Integrations- und Regressionssuiten decken Einzelbit-, Masken-, Feldmasken- und Extract-Insert-Round-Trips ab, einschließlich modulübergreifender Aufrufe freier Funktionen. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind`-Varianten und ihr Dispatch, `compiler_barrier`/`dmb`, `MemoryFlags`-Bitfeldgesetze sowie `MemoryRegion.end`/`.contains` bestehen unter `--interp`. `MemoryFlags`-Konstanten sowie hardware-abgebildete Pfade von `MmioRegister<T, MODE>` / `VerifiedRegister` bleiben partiell. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` unterstützt nicht-blockierende Zustandsaktualisierungen, exklusive Ausleihen und die Erkennung einer fehlgeschlagenen Aktualisierung. Gehostete `CriticalSection` belässt die Hardware-Interrupt-Maske unter Kontrolle des Betriebssystems. [Interrupt-Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — sowohl die arithmetische API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) als auch die Uhr-API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) bestehen unter `--interp` und `--aot`. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode`-Bitmuster (`read=0` / `write=0x301` / `append=0x409` / `create=0x241` / `read_write=2`), kanonische `core.intrinsics.runtime.os.{__file_*_raw}`-Bindungen und Fehler-Sentinels bei fehlendem Pfad sind abgedeckt; Live-Lese-/Schreibintegration mit temporärem Verzeichnis bleibt partiell. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — kanonische `Raw*`-Namen (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`, um Verdeckung von `core.net.*` zu vermeiden), `fd`-Round-Trip und `connect`, das auf nicht routbaren Ports `None` zurückgibt, sind abgedeckt. Live-Socket-Round-Trips stehen noch bis zur Bereitstellung eines Fixture-Paars aus. |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0`, Kurzschluss bei ungültigem `fd` in `SysChild` und Kohärenz von `args`/`arg_count` sind abgedeckt; Live-Integration für `spawn`/`run` bleibt partiell. |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Unit-, Property-, Integrations- und Regressionssuiten. `SpawnResult`-Record-Konstruktion + Identität jeder Feldprojektion über 8 Erfassungskonfigurationen (2^3 Bool-Tripel); Disjunktheit des Sentinels `-1` von gültigen `fd`s; `fork(2)`-PID-Trichotomie über benutzerdefinierten `ForkOutcome`-ADT; Iteration über `SpawnResult × List<SpawnResult>` + Fehlertrichter `Result<SpawnResult, Text>` + 4-variantiger `CaptureMode`-Dispatch + Lift in `Maybe<SpawnResult>`. Live-Syscall-Oberfläche (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + Windows-Pfad zurückgestellt. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, Persistenz von `tls_set`/`tls_get` über Wrapper-Rückgaben hinweg, das DI-Tripel `context_provide`/`context_get`/`context_end` und die Verfolgung von `defer_depth` bestehen unter `--interp`; der Callback-Aufruf `defer_execute` bleibt auf Stufe-1-AOT beschränkt. |
| `signal.vr`        | **partial** | [core-tests/sys/signal](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) — der macOS-Interpreter stellt echte Signale an Prozess-Callbacks und bereichsgebundene Registrierungen zu. Die native macOS-Ausführungsdatei unterstützt außerdem ignorierte und Standard-Dispositionen. [Signalbehandlung](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 5 Varianten von `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + `Clone`-Implementierung + `FsEvent`-Record-Round-Trip abgesichert. Die Integrationssuite ergänzt erschöpfenden 5-Varianten-Dispatch + `is_content_mutation`-Prädikat (`Created`/`Modified`/`Deleted` vs. `Renamed`/`AttribChanged`) + `events.iter().filter(content_mutation).count()`-Reduktion über `List<FsEvent>` + Identität beim Varianten-Pattern-Round-Trip. `FsWatcher.new()` / `add` / `remove` / `wait` sind NICHT abgedeckt, und der Grund ist kein fehlendes Fixture: `FsWatcher.new()` löst unter dem Interpreter mit einem unaufgelösten modulübergreifenden Stub ein Panic aus, bevor irgendeine Dateisystemaktivität erreicht wird. Siehe den Warnhinweis oben. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — Ring-Algebra von `EngineDuration` (Skalierung `from`/`as`, sättigende Addition/Subtraktion, Identitätsgesetze) + `Fd`-Partition (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + `TimeSpec`-Record durchgängig abgesichert. Die Integrationssuite ergänzt `saturating_add` an der `MAX`-Begrenzung + `EngineDuration ↔ TimeSpec`-Round-Trip über zusammengesetzte Subsekundenwerte + `Fd × Maybe`-`open(2)`-Trichter + `EngineDuration`-Maximum über Fold-Muster auf `List` + `TimeSpec`-Lift durch `Maybe`-Pattern-Match. `IOEngine`-Protokoll-Round-Trip + 16 Varianten von `CompletionOp` + Verfeinerungsvalidierung von `Port`/`BoundPort` + `RawSocketAddr` V4/V6 zurückgestellt. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6 Varianten von `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + `Eq`-Gesetze (Reflexivität / Symmetrie / Nutzlast-bewusst) + `.message`-Inhalte abgesichert. `verum_init` / `verum_shutdown` / `panic_impl` zurückgestellt (Bootstrap- und Terminierungszeitpunkt; außerhalb des Rahmens von In-Process-Tests). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — absichtsbenannte Re-Exports (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) lösen über die Kette `public mount core.sys.common.X` auf. Fehlertrichter (`Result<(), OSError>` bei ungültigem `fd`) über `full_fsync` + `data_only_fsync` mit Durchlauf ungültiger Deskriptoren abgesichert. Gutfall-Round-Trip + CBGR-Byte-Slice für `pread`/`pwrite`/`sync_directory` zurückgestellt. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — Datenverträge von `FileLockKind`, `LockRegion` und `LockError` sind abgedeckt. Bereichsgesetze umfassen Reflexivität, Symmetrie, Disjunktheit, Adjazenz, Ein-Byte-Überlappung und den `-1`-EOF-Sentinel. Live-Round-Trips von `try_lock`/`unlock` erfordern ein `fd`-Fixture. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — kanonische BSD-`errno`-Werte (`EAGAIN=35`, `EWOULDBLOCK` als Alias, `ENOENT=2` universell), Klassifikatorprädikate mit Disjunktheit und Totalitätsprüfungen über `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — POSIX/BSD-Konstanten (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`), Zweierpotenz-Algebra von `PROT_*`, `SEEK`-Partition, Darwin-spezifische Flags (`O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`) sowie `safe_getentropy` über `@intrinsic("sys_getentropy", buf, len)`. Übrige Live-FFI-Wrapper sind partiell. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — `KERN_*` (`0..=14`, `KERN_ABORTED=14`), 3-Bit-Zweierpotenzen `VM_PROT_*` (`DEFAULT=READ\|WRITE=3`, `ALL=7`) und Breitenprüfungen von `KernReturn(Int32)`. Live-Mach-FFI zurückgestellt. |
| **`darwin/thread`** | **partial** | Unter nativem macOS führt `DarwinThread.spawn` einen synchronen Callback auf einem neuen `pthread` mit eigenem TLS aus. Der Aufrufer muss das opake Argument gültig halten, solange der Worker es verwendet. `join()` liefert das Ergebnis des Workers, und ein zweiter `join`-Aufruf gibt `DarwinThreadError.AlreadyJoined` zurück. Ein Callback mit Erfassungen (*captures*) liefert `DarwinThreadError.CapturedCallback` noch vor der Thread-Erzeugung. Der Interpreter meldet, dass isolierte `pthread`-Ausführung nicht unterstützt wird. [Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — `CLOCK_*_ID`-Konstanten (`MONOTONIC=6`, verschieden von Linux `1`), paarweise Verschiedenheit und Kernel-Bereichsgrenzen. Live-Uhrleser zurückgestellt. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Jeder `pthread` besitzt einen Kontrollblock, dem eine geschützte native Speicherseite vorangeht. `guard_page_size()` gibt die von `libSystem` gemeldete Seitengröße zurück. Erstellung und Abruf legen Rohzeiger offen, die auf dem aufrufenden Thread bis zur Bereinigung oder Thread-Beendigung gültig bleiben. `get_tid_fast()` liest die zwischengespeicherte Kernel-Thread-ID aus diesem Mapping. Vor der Initialisierung und nach der Bereinigung liefert es `None`. Nullen in Kontext-Slots repräsentieren leere Bindungen. Die Konformitätssuite deckt die Seitengröße, Slot- und Tiefengrenzen sowie die acht Varianten von `SysTlsError` ab. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — Varianten von `DarwinIoDriverError` und `DarwinIoOpKind`, `from_errno`, `is_retryable` sowie `MAX_EVENTS=256` / `DEFAULT_TIMEOUT_NS=1e9`. Die Bereitschaftsmeldung wird mit einer echten Pipe, One-Shot-Timern und einer abgewiesenen Registrierung geprüft. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — Dachmodul-Pfadäquivalenz über `libsystem`, `mach`, `errno`, `tls`, `io`, `thread` und `time`. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — `EAGAIN=11` (verschieden von Darwin `35`), `EWOULDBLOCK≡EAGAIN`, Verschiedenheit der unteren POSIX-Folge `1..=30` und Disjunktheit der Prädikate. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — `PROT_*` (`1`/`2`/`4`), Linux-spezifisches `MAP_*` (`MAP_ANON=0x20`, `MAP_ANONYMOUS≡MAP_ANON`) und paarweise Verschiedenheit. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — Linux-Clock-IDs (`REALTIME=0`, `MONOTONIC=1`, `BOOTTIME=7`, `TAI=11`) und paarweise Verschiedenheit. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — `AT_*`-Konstanten des Hilfsvektors (`NULL=0`, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33`) sowie aufeinanderfolgende UID/EUID/GID/EGID-IDs. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — `CLONE_*`-Flags (`VM=0x100`..`NEWPID=0x20000000`), `SIGCHLD=17` und paarweise Zweierpotenz-Disjunktheit. Live-`clone(2)` zurückgestellt. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — `arch_prctl`-Operationen (`SET_GS=0x1001`..`GET_GS=0x1004`), `TLS_ALIGN=64`, `STACK_GUARD_MAGIC` und `MAX_CONTEXT_SLOTS=256`. Live-TCB zurückgestellt. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — `io_uring`-Konstanten und Bit-Flags für `SETUP` / `ENTER` / `REGISTER`. Live-`io_uring`-Ring zurückgestellt. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — architekturinvariante ABI-Konstanten (`TIOCGWINSZ`, `fcntl`-Operationen, `FD_CLOEXEC`, `O_NONBLOCK`, Wait-Flags, Futex-Operationen). `SYS_*`-Nummern und rohes `syscall6` zurückgestellt. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — `aarch64`-`SYS_*`-Nummern (`READ=63`, `WRITE=64`, `CLOSE=57`, `OPENAT2=437`, zusammenhängender Read/Write-Block, `SYS_FSYNC+1=SYS_FDATASYNC`). `x86_64`-Werte bedingt ausgeblendet. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — Disjunktheit von `PROT_*`/`MAP_*`, `MAP_ANON≡MAP_ANONYMOUS`, `errno`-Klassifikation, `CLOCK_*`-Verschiedenheit und plattformübergreifende Divergenzprüfungen. AOT-Validierung erfordert ein Linux-Ziel (`@cfg(target_os="linux")`). |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 8-variantiger `BpfError`-ADT (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`), `Display`, `Eq`-Gesetze, Aggregationstrichter und `errno`-bewusster Fehlerklassen-Dispatch. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — `SYS_BPF`-Map-Loader in reinem Verum; Injektivität der `MapType`-Diskriminanten und Wire-Tags, `MapConfig`-Grenzen, Deskriptorfelder und Ergebnis-/Wertpuffer-Formen sind abgedeckt. Live-`bpf(2)`-Syscall-CRUD erfordert einen Linux-Host mit BPF-Berechtigungen. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — Programm-Loader und -Attacher in reinem Verum über `SYS_BPF` / `SYS_PERF_EVENT_OPEN` / `SYS_IOCTL` (x86_64- & aarch64-UAPI `<linux/bpf.h>`, ohne libc, ohne C-Shims); Diskriminanten von `ProgramType` und `AttachType`, Bytecode- und Deskriptor-Round-Trips, getrennte Link-/Programm-FDs, Lizenzfelder und Verifizierer-/Fehlerergebnisformen sind abgedeckt. Live-Laden und -Anhängen erfordern einen Linux-Host. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — Datenverträge der Dachmodul-Re-Exports sowie Zusammenbau von XDP-/TC-/Socket-Filter-/Tracepoint-/Kprobe-/Cgroup-Programmen, -Maps und -Links in reinem Verum sind abgedeckt. Live-`load_program`, Anhängen und Map-Operationen erfordern einen Linux-Host. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — `NTSTATUS`-Konstanten über alle vier Schweregrad-Domänen, Schweregrad-Bit-Dispatch (`is_success` / `is_information` / `is_warning` / `is_error`), Bitfeld-Zugriffsmethoden (`code` / `facility` / `status_code`), `to_win32_error`, `name()` sowie Klassifikatoren für Wiederholung, Nicht-gefunden und Zugriff-verweigert. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — Win32-Konstanten (`MEM_*`, `PAGE_*`, `FILE_*`, `CREATE_*`, `OPEN_*`, `ERROR_*`, `WAIT_*`, Standard-Handles, `TLS_OUT_OF_INDEXES`) und Bitmasken-Disjunktheit. FFI-Bindungen (`CreateFileW`, `ReadFile`, `WaitForSingleObject`, …) bis zum Windows-Runner zurückgestellt. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — `Handle`-Newtype, `OBJ_*`-Objektattribut-Flags, Standard- und `FILE_*`-Zugriffsmasken-Konstanten sowie `NtCreateFile`-Dispositionscodes. `Nt*`-FFI-Bindungen bis zum Windows-Runner zurückgestellt. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — `MAX_CONTEXT_SLOTS=256`, `CONTEXT_STACK_DEPTH=8`, `TCB_MAGIC`, Stack-/Guard-Page-Konstanten und der 8-variantige `WindowsTlsError`-ADT mit `Display`. TCB-Allokation und `TlsAlloc` bis zum Windows-Runner zurückgestellt. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — Zeitskalierungs-Konstanten, `WINDOWS_EPOCH_OFFSET` sowie Arithmetik und Konvertierungen von `WindowsDuration`. `WindowsInstant` (`QueryPerformanceCounter`), `sleep` und `system_time` bis zum Windows-Runner zurückgestellt. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — `DEFAULT_THREAD_STACK_SIZE`, `Once`-Zustandskonstanten und der 11-variantige `WindowsThreadError`-ADT mit `message()`. Live-Thread- und Synchronisationsprimitive bis zum Windows-Runner zurückgestellt. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — Windows-Socket-Konstanten (`AF_INET6=23`, `SOL_SOCKET=0xFFFF`, `SO_ERROR=0x1007`, `INVALID_SOCKET`) und Layouts von `WindowsSockaddrIn` / `WindowsSockaddrIn6`. `ws2_32.dll`-FFI-Bindungen bis zum Windows-Runner zurückgestellt. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — `MAX_EVENTS=256`, Timeout-Konstanten und `WindowsIoToken`-Round-Trips. `IocpDriver` und asynchrone I/O-Operationen bis zum Windows-Runner zurückgestellt. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — Erreichbarkeit über das Dachmodul und Werterhalt über die Windows-Untermodule hinweg — jeder dokumentierte Re-Export (`NtStatus` + `STATUS_*` / `kernel32` `Handle`-Konstanten + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / TLS-Konstanten / Zeitskalenleiter / Katalog der Winsock-POSIX-Kompatibilitätsabweichungen) löst zur Compile-Zeit auf und liefert zur Laufzeit den erwarteten Wert. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Unit-, Property-, Integrations- und Regressionssuiten. `BumpAllocator`-Bump-Arithmetik (Ausrichtungsrundung, sequenzielle Allokationen, OOM-Sentinel liefert 0, Reset-Semantik) + Invariante `used() + remaining() == capacity()` + monoton fallendes `remaining` + Vertrag zur Ausrichtung relativ zur Pufferbasis + Regressionstest für die Defektklasse „OOM-erhöht-Offset-NICHT“. Leer-/Voll-/Längen-Invarianten von `RingBuffer` über positive und Null-Kapazitäten. Erschöpfender 3-Varianten-Dispatch von `PanicAction`. Integration: `Maybe<Int>`-OOM-Trichter + Bootloader-Struct-Tabellenmuster + Koexistenz zweier unabhängiger Allokatoren + `List<Int>`-Zeigersammlung in aufsteigender Reihenfolge. Flüchtiges MMIO-`push`/`pop` und über `@cfg(runtime="embedded")` bedingte Pfade (`set_panic_action` / `embedded_panic` / `Custom`-Handler) werden von der sprachweiten Embedded-Konformitätssuite abgedeckt. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Unit-, Property-, Integrations- und Regressionssuiten. `block_on`-Identität über `Int`/`Text`/`Bool`/`Int.max`/`Int.min`-Grenzen; Inline-Ausführungsidentität von `spawn_sync` über 3 Funktionsformen; Zweizustands-Lebenszyklus von `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` auf `Full` bewahrt bestehenden Wert (Defektklassen-Pin) + `recv` auf `Empty` ergibt `None` + N-Zyklen-Wechsel kehrt zu `Empty` zurück; Nutzlastidentitäts-Durchlauf von `NoOpMutex<T>` über die `Int`-Domäne + `lock`/`unlock` bewahrt den Wert. Integration: `SyncChannel`-Erzeuger-/Verbraucher-Pipeline, die `List<Int>` in einen Akkumulator entleert + empfangene Werte wieder in eine `List` sammelt + 8-Zyklen-Wiederholungsmuster; benutzerdefinierte Record-Nutzlast `NoOpMutex<IntPair>`. Verifikation des `@cfg(runtime="none")`-Build-Modus-Gates und Ablehnung von `select`/Kanälen zur Compile-Zeit werden separat verfolgt. |
| `mod.vr` (Dachmodul)| **partial** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Pfadäquivalenz von Dachmodul-Reexporten und Konstanten-Invarianten über `PAGE_SIZE`, `MAX_CONTEXT_SLOTS`, `CONTEXT_STACK_DEPTH`, `USIZE_BITS` sowie re-exportierte Typen (`OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `SysMemoryOrdering`, `MapFlags`). Plattformbedingte Re-Exports (`linux`/`darwin`/`windows`) und `@cfg(runtime=*)`-Mounts erfordern eine zielspezifische Validierung. |

---

## Bitfelder und MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — Bitmanipulations-Primitive {#core-sys-bitfield-bit-manipulation-primitives}

> **Status: partial**.
>
> Die 8 freien Funktionen zuzüglich `field_mask` und `USIZE_BITS` sind in `core/sys/bitfield.vr` definiert und werden über `core/sys/mod.vr` (`bitfield.{...}`) re-exportiert. Die Implementierung ist `pure`, `@inline(always)` und verzweigungsfrei, außer an den dokumentierten Grenzen `width == 0` und `width >= USIZE_BITS` — unter Monomorphisierung wird jeder Aufruf auf ein oder zwei CPU-Instruktionen abgesenkt und gefaltet, wenn die Argumente Compile-Zeit-Konstanten sind.
>
> Unter `--interp` decken Unit-, Property-, Integrations- und Regressionssuiten modulübergreifende Aufrufe freier Funktionen und Bitfield-Round-Trips ab. Unter strikter AOT-Kompilierung kompilieren Dachmodul-Re-Exports für Bitfields (z. B. `mount core.sys.{extract_bits}`) sowie bitweises NICHT (`!mask`) auf `USize`-Werten sauber; breitere AOT-Suite-Parität wird separat verfolgt.

#### Kanonische API-Oberfläche {#canonical-api-surface}

Alle Operationen arbeiten auf `USize` — dem plattformnativen Bitfeld-Wort, das mit der `to_bits / from_bits`-Lingua-Franca des `BitfieldElement`-Protokolls zusammenpasst. Auf jedem 64-Bit-Ziel ist das LLVM-Lowering bitidentisch mit `UInt64`; auf 32-Bit-Embedded-Zielen verengt sich `USize` auf 32 Bit und die Operationen folgen entsprechend.

```verum
mount core.sys.bitfield;

// --- Bitbreiten-Konstante --------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- Einzelbit-Operationen -------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- Masken-Operationen ----------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- Feld-Operationen ------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### Grenzwerttabelle {#boundary-table}

Sei `N = USIZE_BITS`. Jede Feldoperation hebt die Grenzfälle aus dem Hot Path heraus, sodass der Aufruf unabhängig von Eigenheiten des Ziel-Befehlssatzes über `0..=N` total definiert ist.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (kein Feld, keine Änderung) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (voll) | `value` (vollständiges Durchlesen) | `bits` (vollständiges Überschreiben) | `!0` (alle Einsen) |

Das Herausheben von `width >= USIZE_BITS` existiert, weil LLVM `shl ?, N` als `poison` definiert, sobald `N >= bit_width`; auf `x86_64` maskiert das Silizium die Shift-Anzahl zusätzlich auf `N-1`, was `1 << 0 = 1` statt „alle Einsen“ ergibt. Ohne diese Sonderbehandlung würde der Hot-Path-Ausdruck am Rand UB liefern; mit ihr ist jeder Aufruf wohldefiniert.

#### Algebraische Gesetze {#algebraic-laws}

Jede Operation trägt einen algebraischen Vertrag:

| Operation | Gesetz |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotent**: zweimaliges Anwenden mit derselben Maske bzw. demselben Index entspricht einmaligem Anwenden. |
| `toggle_bit` | **Selbstinvers**: `toggle_bit(toggle_bit(v, n), n) == v`. |
| `extract_bits ∘ insert_bits` | **Round-Trip**: `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)` für jedes `o + w ≤ USIZE_BITS`. |
| `field_mask` | **Disjunkte Vereinigung**: `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`, wenn `o + w + k ≤ USIZE_BITS`. |
| `insert_bits` | **Unabhängigkeit benachbarter Felder**: lässt jedes Bit außerhalb von `[o, o + w)` unverändert. |
| `test_bit` ↔ `extract_bits` | `test_bit(v, n) == (extract_bits(v, n, 1) == 1)` für jedes `n < USIZE_BITS`. |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)` (die Einzelbit-Form ist die auf eine Einheitsmaske spezialisierte Maskenform). Dasselbe gilt für `clear_bit` ↔ `clear_bits`. |

#### Aufruferverträge (NICHT zur Laufzeit erzwungen) {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  für *_bit-Operationen
offset + width <= USIZE_BITS    für *_bits / extract / insert
width <= USIZE_BITS             für field_mask / extract / insert
```

Ein Verstoß gegen diese Vorbedingungen liefert stillschweigend den LLVM-`poison`-Wert der zugrundeliegenden Shift-Operation; nachfolgende Berechnungen bleiben definiert, aber fehlerhaft (*garbage*). Aufrufstellen der Bitfeld-Codegenerierung beweisen diese Invarianten aus den umgebenden `@bits(N)`-Annotationen, sodass Laufzeitprüfungen reiner Overhead wären.

#### Beispiel — gepackter Sensor-Messwert {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-Bit gepackter Messwert: 4-Bit Kanal | 12-Bit Wert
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

#### Protokolle `BitfieldElement` und `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Diese Protokolle liegen vom Compiler generierten `@bitfield`-Typen zugrunde (siehe `@bitfield`-Attribut unten):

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

Der Compiler leitet `Bitfield` automatisch für jeden mit `@bitfield` annotierten Typ ab. Bitfeld-Felder unterliegen einer absoluten Einschränkung: ihre Adresse darf nicht genommen werden (`&field` ist verboten). Die Gesamtbitzahl muss an Bytegrenzen ausgerichtet sein (oder explizites `@padding` verwenden).

#### Attribut `@bitfield` und abgeleitete Typen {#bitfield-attribute-and-derived-types}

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

Hilfsfunktionen zur Compile-Zeit-Verifikation (vom `@bitfield`-Lowering verwendet):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Bekannte Einschränkungen {#open-defects}

Zwei Einschränkungen auf Sprachebene betreffen Aufrufer, die Konstanten oder unqualifizierte Varianten über Modulgrenzen hinweg importieren:

| Bereich | Einschränkung | Workaround |
|---|---|---|
| Selektive `public const`-Mounts | `mount X.{public_const}` registriert den Konstantennamen nicht für die Codegenerierung und meldet eine undefinierte Variable. | Modulqualifizierten Zugriff verwenden (`mount X; X.CONST`). |
| Unqualifizierte Varianten in Rückgabeausdrücken unter AOT | Die AOT-Kompilierung kann `undefined variable: <VariantName>` für eine unqualifizierte Variante in einem Rückgabeausdruck melden. | Die Variante mit ihrem Typnamen qualifizieren (zum Beispiel `Resolution.RsSeconds`). |

### MMIO — Memory-Mapped I/O {#mmio-memory-mapped-i-o}

```verum
// Der Modus beschreibt, was die Hardware zulässt, nicht wie der Zugriff
// geordnet wird — jeder MMIO-Zugriff ist konstruktionsbedingt flüchtig (volatile).
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, über den Modus parametrisiert statt ihn zu speichern,
// und zur Compile-Zeit aus einer Adresse konstruiert.
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// Aus core.intrinsics.lowlevel.mmio, hier re-exportiert.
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

Verwenden Sie `volatile_load_acquire`, wenn spätere Speicheroperationen auf das Lesen des Registers folgen müssen. Verwenden Sie `volatile_store_release`, wenn frühere Operationen dem Schreiben des Registers vorausgehen müssen. `core.sys.mmio` exportiert außerdem `BarrierKind` für Aufrufe von `barrier`. Die aktuelle Host-Implementierung von `barrier` besitzt einen leeren Rumpf.

### Interrupts {#interrupts}

`core.sys.interrupt.InterruptCell<T>` speichert einen einzelnen Wert. Ein an `try_with` übergebener synchroner Callback übernimmt die Eigentümerschaft dieses Wertes und gibt `(replacement, result)` zurück. Die Zelle setzt `replacement` ein und gibt `Result.Ok(result)` zurück. Das Ergebnis kann einen Wert ausleihen, der unabhängig vom Aufrufer bereitgestellt wird.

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

Ein rekursiver Aufruf oder ein weiterer Aufrufer, der dieselbe Zelle aktualisieren möchte, erhält sofort `Result.Err(InterruptCellError.Busy)`. Wickelt der Callback per Unwind ab, gibt der Guard die Zelle frei, und nachfolgende Zugriffe liefern `InterruptCellError.Poisoned`. Ein Aufrufer mit exklusivem Zugriff auf die Zelle kann `get_mut()` verwenden, um `Result<&mut T, InterruptCellError>` zu erhalten. `InterruptCellError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`.

`with_disabled` führt dieselbe Aktualisierung innerhalb einer `CriticalSection` aus. Ihr Guard sichert die lokale Interrupt-Maske auf Zielen, die Hardware-Interrupt-Maskierung implementieren, und stellt sie wieder her. In einem gehosteten Prozess kontrolliert das Betriebssystem diese Maske, und die Sperre der Zelle serialisiert die Aktualisierungen.

## Berechtigungsprüfung {#permission-gating-12-p3-2}

Jedes Raw-Syscall-Intrinsic (`syscall0..=syscall6`, `IntrinsicCategory.Syscall`) ist mit dem Marker `IntrinsicHint.RequiresPermission` registriert. Die Codegenerierung wertet den Marker aus, um vor dem Intrinsic-Rumpf ein Gate `__permission_check(scope, target) -> Result<(), PermissionDenied>` einzufügen, sodass verweigernde Kontexte (Sandbox-Skripte, fähigkeitsreduzierte Unterprogramme) eine typisierte Zurückweisung statt eines stillschweigenden Zugriffs auf OS-Ressourcen erhalten.

Der Marker wird auf Ebene der Intrinsic-Registry durch zwei Pin-Prüfungen durchgesetzt:

- Jedes Intrinsic der Kategorie `Syscall` trägt den Hinweis; neu hinzugefügte ohne ihn schlagen beim Bau der Registry lautstark fehl.
- `Time`-, `Platform`- und `Logging`-Intrinsics, die zufällig `IoEffect` tragen, DÜRFEN `RequiresPermission` NICHT tragen. Diese zu prüfen würde jedes `print()` und `monotonic_nanos()` ohne Sicherheitsgewinn (keine durch den Aufrufer gesteuerten Ressourcenzielpfade) durch den Berechtigungs-Router zwingen.

Das codegen-seitige Einfügen der Berechtigungsprüfung (mit Caching pro `(scope, target)`) ist beim Lowering inaktiv.

## Plattformspezifische Module {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount core.sys.linux;
mount core.sys.linux.syscall.{syscall_raw, read, write, close, mmap, munmap, getpid, gettid, exit, exit_group, Timespec};
mount core.sys.linux.thread.{futex_wait, futex_wake};

// Direkter Sechs-Argumente-Syscall (x86_64 `syscall` / aarch64 `svc #0`)
public unsafe fn syscall_raw(num: Int, a0: Int, a1: Int, a2: Int, a3: Int, a4: Int, a5: Int) -> Int

// Häufige Syscall-Wrapper
public fn read(fd: FileDesc, buf: &mut [Byte]) -> Result<Int, OSError>
public fn write(fd: FileDesc, buf: &[Byte]) -> Result<Int, OSError>
public fn close(fd: FileDesc) -> Result<(), OSError>
public fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
public fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>

// Prozesse
public fn getpid() -> Int           public fn gettid() -> Int
public fn exit(code: Int) -> !      public fn exit_group(code: Int) -> !

// Synchronisation & Zeit (kanonische Futex-API in core.sys.linux.thread)
public fn futex_wait(addr: &Int, expected: Int, timeout_ns: Maybe<UInt64>) -> Result<(), OSError>
public fn futex_wake(addr: &Int, count: Int) -> Result<Int, OSError>

// I/O-Treiber (core.sys.linux.io)
// IoUringDriver, EpollDriver

// Synchronisationsprimitive (core.sys.linux.thread — futex-basiert)
// Thread (LinuxThread), LinuxMutex, LinuxCondvar, LinuxSpinLock
```

#### Linux-eBPF-Loader in reinem Verum (`core.sys.linux.bpf`) {#linux-ebpf-loader}

`core.sys.linux.bpf` (`mod.vr`, `error.vr`, `map.vr`, `program.vr`) implementiert
das Laden von Linux-eBPF-Programmen, Map-CRUD und das Anhängen direkt in reinem
Verum über rohe `SYS_BPF`-, `SYS_PERF_EVENT_OPEN`- und `SYS_IOCTL`-Syscalls gemäß
dem x86_64- und aarch64-`<linux/bpf.h>`-UAPI — ohne libc und ohne C/C++-Shims.

| Submodul | Typen | Funktionen |
|---|---|---|
| `bpf.error` | `BpfError` (`OsError { errno }`, `VerifierRejected { log }`, `InvalidAttachType { program, attach }`, `FeatureNotSupported(Text)`, `MapTypeMismatch { expected, actual }`, `SizeMismatch { expected, actual }`, `NotFound`, `UnsupportedHelper(UInt32)`) | `Display`, `Debug`, `PartialEq`, `Eq` |
| `bpf.map` | `MapType` (`Hash`, `Array`, `ProgArray`, `PerfEventArray`, `PercpuHash`, `PercpuArray`, `StackTrace`, `CgroupArray`, `LruHash`, `LpmTrie`, `Sockmap`, `RingBuf`, `BloomFilter`, …), `MapConfig`, `MapDescriptor` | `create_map(config: &MapConfig)`, `map_lookup(map, key, value_out)`, `map_update(map, key, value, flags)`, `map_delete(map, key)`, `map_iterate(map)` |
| `bpf.program` | `ProgramType` (`SocketFilter`, `Kprobe`, `SchedCls`, `SchedAct`, `Tracepoint`, `Xdp`, `PerfEvent`, `CgroupSkb`, `Tracing`, `Lsm`, `Syscall`, …), `AttachType` (`CgroupInetIngress`, `XdpDrv`, `PerfEvent`, `TraceFentry`, …), `ProgramBytecode`, `ProgramDescriptor`, `Link` | `load_program(bytecode: &ProgramBytecode)`, `attach_xdp`, `attach_tc`, `attach_cgroup`, `attach_tracepoint`, `attach_kprobe` |

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount core.sys.darwin;
mount core.sys.darwin.libsystem.{read, safe_mmap, safe_munmap, safe_getentropy};
mount core.sys.darwin.mach.{MachPort, KernReturn, current_task, safe_vm_allocate, safe_vm_deallocate};

// libSystem.B.dylib FFI und Betriebssystem-Entropie-Wrapper
// read(fd: Int32, buf: &unsafe Byte, nbyte: Int) -> Int
public fn safe_getentropy(buf: &unsafe Byte, len: Int) -> Result<(), OSError> // @intrinsic("sys_getentropy", buf, len)

// Mach-VM-Primitive
// current_task() -> MachPort
// safe_vm_allocate / safe_vm_deallocate -> Result<..., KernReturn>
```

### Windows (`@cfg(target_os = "windows")`) {#windows-cfg-targetos-windows}

Die Windows-Standardströme lösen `FileDesc.STDIN`, `FileDesc.STDOUT` und `FileDesc.STDERR` über `GetStdHandle` auf. Andere Dateideskriptoren tragen ihre bestehenden Win32-Handles. Synchrone Lese- und Schreibvorgänge übergeben einen Byte-Puffer an `ReadFile` oder `WriteFile` und melden die von Windows gelieferte Byteanzahl. Ein Lesevorgang, der auf das Dateiende oder eine unterbrochene Pipe stößt, liefert null Bytes zurück.

`core.sys.windows.kernel32` importiert `GetStdHandle`, `GetLastError`, `ReadFile` und `WriteFile` aus `kernel32.dll` mit der System-Aufrufkonvention. Es deklariert außerdem Datei- und Virtuellspeicher-APIs wie `CreateFileW`, `VirtualAlloc` und `VirtualFree`. Native Datei-APIs wie `NtCreateFile` sind in `core.sys.windows.ntdll` deklariert. Der Windows-I/O-Completion-Port-Treiber ist als `core.sys.windows.IocpDriver` verfügbar.

Winsock2-Netzwerkunterstützung (`core.sys.windows.winsock2`, gestützt durch `ws2_32.dll`) wird aus `core.sys.windows` re-exportiert. Während Verbindungs-, Adressierungs- und Datagramm-Helfer POSIX-kompatible Aliase verwenden (`socket`, `connect`, `bind`, `listen`, `accept`, `accept4`, `send`, `recv`, `sendto`, `recvfrom`, `shutdown`, `getsockname`, `getpeername`), werden Socket-I/O und -Abbau ausschließlich unter ihren expliziten Namen `winsock_read`, `winsock_write` und `winsock_close` bereitgestellt — `core.sys.windows` lässt bloße Aliase wie `read`, `write` und `close` bewusst weg, um ein Überschatten von Datei-/Handle-Operationen über Module hinweg zu vermeiden.

---

## Alternative Laufzeitumgebungen {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount core.sys.embedded.{BumpAllocator, RingBuffer, PanicAction, set_panic_action, embedded_panic};

// Bump-Allokator über einem vom Aufrufer bereitgestellten statischen Puffer (kein Heap)
let mut alloc = BumpAllocator.new(buffer_ptr, capacity);
let ptr = alloc.alloc(64, 8);    // 0 bei OOM
alloc.reset();                   // O(1)-Reset auf Offset 0

// Ringpuffer fester Kapazität und Heap-freie Panic-Aktionen (Halt | Reset | Custom)
```

### `no_runtime` (`@cfg(runtime = "none")` oder `@cfg(runtime = "embedded")`) {#no_runtime-cfgruntime-no_runtime}

```verum
mount core.sys.no_runtime.{block_on, spawn_sync, SyncChannel, NoOpMutex};

// Synchrone Async-zu-Sync-Stubs für Bare-Metal- / Bootloader-Builds:
// block_on<T>(future: T) -> T
// spawn_sync<T>(task: fn() -> T) -> T
// SyncChannel<T> (Empty | Full(T)) — synchroner Einzelelement-Puffer
// NoOpMutex<T> — Einzelthread-No-Op-Sperre
```

---

## Querverweise {#cross-references}

- **[mem](/de/docs/stdlib/mem)** — `os_alloc` speist den Segment-Allokator.
- **[io](/de/docs/stdlib/io)** — Dateioperationen laufen über `sys.file_ops`.
- **[net](/de/docs/stdlib/net)** — TCP/UDP verwendet `sys.net_ops` und die I/O-Engine.
- **[async](/de/docs/stdlib/async)** — der Executor nutzt die I/O-Engine für Bereitschaftsmeldungen.
- **[intrinsics → runtime](/de/docs/stdlib/intrinsics)** — Low-Level-Intrinsics für Zeit, TLS und Syscalls.