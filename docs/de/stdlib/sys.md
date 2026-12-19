---
sidebar_position: 3
title: sys
description: "V-LLSI-Kernel-Bootstrap – direkte Syscalls, I/O-Engine, Plattformabstraktionen."
status: partial
locale: "de"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/de/docs/stdlib/sys"
---

# `core.sys` — V-LLSI-Kernel-Bootstrap {#core-sys-v-llsi-kernel-bootstrap}

`sys` ist die unterste Betriebssystem-Schnittstelle, die von höherstufigen Modulen
wie `io`, `net`, `async` und `mem` verwendet wird.

**V-LLSI** = Verum Low-Level System Interface. Die Grenzen der generierten
AOT-Laufzeitumgebung sind:

- **Linux**: direkte `syscall`-Instruktionen über `syscall6`.
- **macOS**: Apples stabiles ABI über `libSystem.B.dylib` (Mach + Darwin).
- **Windows**: `kernel32.dll` + `ntdll.dll`.
- **Embedded** / **no_runtime**: Stack-Allokator, keine Syscalls, Stubs für Async.

Dies sind Anforderungen an generierten Code, keine Behauptung, dass jeder aktuelle
AOT-Pfad konform ist. Der Host-Interpreter darf libc/Systembibliotheken verwenden,
vorbehaltlich der CLI-Portabilität und einer konsistenten API-Semantik. Siehe den
[AOT-Status ohne libc und die Host-Kompatibilitätsgrenze](/de/docs/architecture/no-libc-architecture).

Der meiste Benutzercode importiert `sys` nie direkt. Diese Seite richtet sich an
Laufzeitautoren, Treiberentwickler und Kernel-Ingenieure.

| Bereich | Dateien |
|---|---|
| Gemeinsame Typen | `common.vr` |
| Rohe Syscall-Bindungen | `core/intrinsics/runtime/os.vr` (kanonischer Ort nach der Migration; `core/sys/raw.vr` existiert nicht mehr). |
| Gekapselte Operationen | `file_ops.vr`, `time_ops.vr`, `net_ops.vr`, `process_ops.vr`, `context_ops.vr` (jedes bindet die rohen Intrinsics aus `core.intrinsics.runtime.os.{...}` ein). |
| I/O-Abstraktion | `io_engine.vr` |
| Initialisierung | `init.vr` |
| Signale | `signal.vr` |
| Hardware-Steuerung | `bitfield.vr`, `mmio.vr`, `interrupt.vr` |
| Bytebereichs-Dateisperren | `locking/mod.vr` (`LockHandle` affines RAII) |
| Absturzsichere Persistenz | `durability.vr` (`full_fsync`, `sync_directory`) |
| Alternative Laufzeiten | `embedded.vr`, `no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`, `arch.vr`, `errno.vr`, `auxv.vr`, `io.vr`, `mem.vr`, `thread.vr`, `time.vr`, `tls.vr`, `bpf/` (eBPF-Map- + -Programm-Loader). Unterstützt sowohl x86_64 als auch aarch64 – architekturspezifische Syscall-Nummern befinden sich in `arch.vr` und werden von `syscall.vr` re-exportiert; reine x86_64-Legacy-Syscalls (`open`, `stat`, `mkdir`, …) sind hinter `@cfg(target_arch="x86_64")` geschützt, während die portablen `*at`-Varianten (`openat`, `newfstatat`, `mkdirat`, …) auf beiden verfügbar sind. |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`, `mach.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`, `ntdll.vr`, `io.vr`, `errno.vr`, `thread.vr`, `time.vr`, `tls.vr`, `ntstatus.vr`, `winsock2.vr` |

---

## Plattformabdeckung {#platform-coverage}

`core.sys` ist die unterste Schicht der Bibliothek: dünne Wrapper über dem
Betriebssystem, pro Plattform durch Bedingungen geschützt. Was verfügbar ist,
hängt davon ab, für welche Plattform gebaut wird, und die Lücke zwischen den
Plattformen ist groß genug, um sie bei der Planung zu berücksichtigen.

:::caution{title="Abdeckung ist modul- und zielspezifisch"}

Die folgende Tabelle fasst erfasste Modulaudits zusammen; es handelt sich nicht
um eine erneute plattformübergreifende Revalidierung. Lesen Sie jede Zeile zusammen
mit der zugehörigen Modulseite und dem verlinkten Audit. Eine bestandene
Interpreter-Testsuite belegt keine native Unterstützung und keine Windows-Unterstützung.
Insbesondere gilt:

* Die Windows-Dateischicht ist unvollständig. Beispielsweise wählt `core.io.file`
  die Windows-Dateipositionskonstanten aus, hängt aber weiterhin von
  Dateioperationen ab, denen Windows-Implementierungen fehlen. Windows verfügt
  über einen Verzeichnisiterator und Wide-Path-Bindungen. Deren Laufzeitverhalten
  unter Windows ist weiterhin unbestätigt. Siehe [Datei-I/O](./io.md) für Details.
* Mehrere `core.sys`-Oberflächen sind nur über den Interpreter erreichbar;
  der Ahead-of-Time-Pfad für Programme, die ein Standardbibliotheks-Untermodul
  einbinden, ist eine separate Frage, die diese Seite nicht beantwortet.

:::

## Gemeinsame Typen {#common-types}

`OSError` stellt rohe Plattform-Fehlerdaten über die öffentlichen Felder `code`
und `message` bereit. `OSError.from_code(code)` konstruiert einen Fehler aus
einem nativen Code; `OSError.new(code, message)` bewahrt eine übergebene
Diagnosemeldung. `kind()` liefert eine `OSErrorKind`-Kategorie für das
Kompilierungsziel. Der Kategorietyp ist über `core.sys.error` und `core.sys.common`
verfügbar.

Die Klassifizierung verwendet Linux-`errno`-, macOS-`errno`- oder
Windows-WinError-Konstanten einschließlich Winsock-Fehlern in der Windows-Domäne.
Gleiche Ganzzahlen verschiedener Systeme müssen nicht denselben Fehler bedeuten.
`would_block()` und `interrupted()` verwenden diese zielspezifische Klassifizierung.
Unerkannte Codes und Ziele ohne deklarierte Klassifizierungstabelle ergeben
`OSErrorKind.Unknown`; der ursprüngliche `Int`-Code und die Meldung bleiben
verfügbar. Der Diagnosetext bestimmt nicht die Kategorie.

| Typ | Bedeutung |
|------|---------|
| `OSError` | Natives `code: Int` und `message: Text`, mit portabler Klassifizierung über `kind()`. |
| `FileDesc` | Eigenständiger Typ, der einen `Int`-Dateideskriptor umschließt. |
| `IOVec` | Adresse eines Byte-Puffers und Länge für vektorisierte I/O. |
| `PageSize` | Alias von `USize`. |
| `MemProt` | Lese-, Schreib- und Ausführungsberechtigungen. Verwenden Sie `NONE`, `READ`, `READ_WRITE`, `READ_EXEC` oder `READ_WRITE_EXEC` auf `MemProt`. |
| `MapFlags` | Sharing- und Platzierungs-Flags. `MapFlags.PRIVATE_ANON` erstellt ein privates anonymes Mapping. `MapFlags.SHARED` teilt ein dateibasiertes Mapping. |

### Konstanten {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // oder 16384 auf aarch64
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## Plattformübergreifende Datei- & Zufallshilfen — `sys.common` {#cross-platform-file-random-helpers-sys-common}

Plattformunabhängige Syscall-Wrapper, die unter einer einheitlichen Signatur an
`sys.linux` / `sys.darwin` / `sys.windows` delegieren. Dies ist die Form, die
reine Verum-Standardbibliotheksmodule (`core.database.sqlite`,
`core.security.aead`, `core.io.file`) tatsächlich aufrufen.

```verum
// Datei-I/O — alle positional, verändern den fd-Offset nicht
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// Dateimetadaten
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// Persistenz
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // F_FULLFSYNC auf macOS, fdatasync auf Linux
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// Beratende Bytebereichs-Dateisperren (POSIX fcntl / Win LockFileEx)
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// Kryptographische Zufallszahlen — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

Alle Wrapper tragen `IntrinsicHint.RequiresPermission`; die Berechtigungsprüfung
liegt in der Verantwortung des Aufrufers (typischerweise über `sys.permissions`).
Fehler sind **typisierte `OSError`** mit rohem `errno` und lokalisierter Meldung.

## Seitenausrichtung {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## Betriebssystem-Speicher {#os-memory}

Direktes `mmap` / `VirtualAlloc` (unter Umgehung von CBGR):

```verum
unsafe fn os_alloc(size: Int) -> Int                           // gibt virtuelle Adresse zurück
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

Diese bilden die Grundlage für den Segment-Allokator in `mem`.

---

## Threads {#threads}

```verum
fn get_thread_id() -> Int                          // OS-native TID
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS (Thread-lokaler Speicher) {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // TCB-Basis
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

## Kontextsystem (V-LLSI-Speicher) {#context-system-v-llsi-storage}

Das dynamische `using` / `provide`-System speichert seinen Stack in TLS-Slots.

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

Benutzercode interagiert hiermit über `provide` / `using` — siehe
[Sprache → Kontextsystem](/de/docs/language/context-system).

### `core.sys.context_ops` — rohe V-LLSI-TLS- + DI-Oberfläche {#core-sys-contextops-raw-v-llsi-tls-di-surface}

Die dünnen Wrapper in `core.sys.context_ops` liegen eine Schicht unterhalb der
typisierten `ctx_*`-API oben. Sie nehmen einen rohen `Int`-geschlüsselten Slot
oder eine `type_id` entgegen und reichen sie direkt an das zugrunde liegende
Interpreter- bzw. AOT-Intrinsic durch. Verwenden Sie diese Oberfläche nur in
Laufzeit-Implementierungscode; Benutzercode sollte stattdessen die typisierte
`ctx_*`-Familie nutzen.

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI-Obergrenze der Arena pro Thread

public fn tls_get(slot: Int) -> Int                    // TLS-Slot lesen
public fn tls_set(slot: Int, value: Int)               // TLS-Slot schreiben

public fn context_provide(type_id: Int, value: Int)    // DI-Wert auf den Stack legen
public fn context_get(type_id: Int) -> Int             // jüngstes provide für type_id
public fn context_end(type_id: Int)                    // jüngstes provide entfernen

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // oberstes Element entfernen (Stufe 1 ruft Callback auf)
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // Stack auf depth kürzen
```

#### Vertrag für Stufe 0 vs. Stufe 1 {#tier-0-vs-tier-1-contract}

| Operation | Stufe 0 (Interpreter) | Stufe 1 (AOT) |
|---|---|---|
| `tls_set` / `tls_get` | Round-Trip über `state.context_stack` | Round-Trip über TCB pro Thread |
| `context_provide` / `context_get` / `context_end` | Round-Trip über `state.context_stack` | Round-Trip über TCB pro Thread |
| `defer_register` / `defer_run_to` / `defer_depth` | verwaltet `(fn_id, arg)`-Stack — Tiefenverfolgung exakt | verwaltet Stack + Dispatch der Bereinigungs-Callbacks |
| `defer_execute` (Callback-Aufruf) | **nicht aufgerufen** — der Interpreter kann keinen indirekten `fn(Int) -> Int`-Dispatch synthetisieren | Aufruf über Call-Frame-Mechanik |

Die Interpreter-Anbindung wurde in diesem Branch geschlossen — vor der Behebung
lieferte jedes obige rohe Intrinsic konstant 0/nil zurück, sodass die
V-LLSI-Kontext-Arena unter Stufe 0 vollständig wirkungslos war. Siehe
`core-tests/sys/context_ops/audit.md` für den Konformitätsbericht.

---

## Werttypen — `sys.io_engine` {#value-types-sys-ioengine}

Verfeinerungstypisierte Werttypen, die vom nachfolgenden I/O-Engine-Protokoll
verwendet werden.

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // immer nicht-negativ
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration`-Konstruktoren und -Zugriffsmethoden {#engineduration-constructors-and-accessors}

| Konstruktor | Rückgabewert |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns (≈ 584 Jahre) |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000` (1-Jahres-Obergrenze) |

| Zugriffsmethode | Rückgabewert |
|---|---|
| `d.as_nanos()` | `d.0` (Identität) |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | begrenzt bei `EngineDuration.MAX` |
| `d.saturating_sub(other)` | begrenzt nach unten bei `EngineDuration.ZERO` |
| `d.to_timespec()` | POSIX-`timespec`-Projektion |

### `Fd`-Prädikate {#fd-predicates}

| Methode | Semantik |
|---|---|
| `Fd.INVALID` | Wächterwert `Fd(-1)` |
| `f.as_raw()` | `Int32`-Zugriffsmethode |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd` (löst bei Ungültigkeit einen Panic aus) |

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
        -> Result<Int{>= 0}, EngineIoError>;   // Standardimpl. über `wait`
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
    | Close { fd: Fd }              // Fd, nicht ValidFd — möglicherweise bereits geschlossen
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // das eigene Token des Aufrufers, zurückgespiegelt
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

Verwenden Sie `submit_one(op, user_data)`, um eine einzelne Operation an einen
Treiber zu übergeben. Für einen Batch leiht `submit(ops)` ein veränderliches
Slice von Operationen und ihren Completion-Tags aus. `OpBatch.submit_to` benötigt
einen veränderlichen Batch. Seine Methode `as_slice()` gewährt schreibgeschützten
Zugriff zur Inspektion.

Der Treiber verarbeitet den Batch der Reihe nach. Eine erfolgreiche Anzahl
bezeichnet das akzeptierte Präfix. Schlägt die erste Operation fehl, gibt der
Treiber einen Fehler zurück. Halten Sie jeden akzeptierten Puffer am Leben, bis
seine Operation abgeschlossen oder der Abbruch bestätigt ist. Halten Sie
beschreibbare Puffer während dieses gesamten Intervalls exklusiv. Die
veränderliche Ausleihe bei der Einreichung allein erzwingt nicht die Lebensdauer
einer ausstehenden Operation.

`op_timeout(ts)` übernimmt sein zweifeldriges `TimeSpec` als Wert.

Auf Darwin können zwei No-Ops dasselbe 64-Bit-Tag tragen. Jedes erzeugt ein
eigenes Null-Byte-Ergebnis, und `user_data()` gibt das ursprüngliche Tag zurück.
Dasselbe `wait` kann ein unmittelbares Ergebnis und ein Kernel-Timer-Ereignis
einsammeln. Generische Darwin-Lese- und -Schreib-Completions verwenden weiterhin
Bereitschaftsbenachrichtigungen. Verwenden Sie die Deskriptor-Lese- und
-Schreib-APIs, wenn Sie übertragene Bytes benötigen.

`create_io_engine` nimmt eine Warteschlangentiefe entgegen und gibt `some E: IOEngine`
zurück.

Plattformauswahl:

- **Linux**: `IoUringDriver` (Fallback: `EpollDriver`)
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` und `op_write(fd, buffer, offset)` bewahren den
vorzeichenbehafteten Byte-Offset. Übergeben Sie `-1`, um ab der aktuellen
Dateiposition fortzufahren, `0`, um am Anfang zu beginnen, oder einen positiven
Offset für positionale I/O. Beide Konstruktoren weisen Offsets unter `-1` zurück.

Auf macOS registriert `KqueueDriver.add_read_oneshot(fd, token)` eine einmalige
Bereitschaftsbenachrichtigung. `add_timer(id, milliseconds, token, oneshot)`
registriert einen Timer. `poll(0)` kehrt sofort zurück, ein positiver Timeout
wird in Millisekunden gemessen, und ein negativer Timeout wartet unbegrenzt.
Lesen Sie `get_event(i)` für Indizes unterhalb der zurückgegebenen Anzahl. Die
Completion trägt das ursprüngliche 64-Bit-Token. `close()` gibt den Deskriptor
frei, und das Verwerfen eines aktiven Treibers schließt ihn ebenfalls. Ein
lesbarer Deskriptor erfordert weiterhin einen Lesevorgang, um seine Bytes zu
übertragen.

`create_io_engine` konvertiert Initialisierungsfehler des Backends in
`EngineIoError`. Verwenden Sie `EngineIoError.from_os(error)` für einen `OSError`
oder `EngineIoError.from_os_code(code)` für einen nativen `Int`-Code des
Kompilierungsziels. Keine der beiden Konvertierungen schränkt den Code auf
`Int32` ein.

Bekannte Kategorien bleiben strukturiert; Fehler ohne portable Kategorie
behalten ihren Betriebssystemcode und ihre Diagnosemeldung in `Other`. Linux
versucht `epoll`, wenn die `io_uring`-Initialisierung fehlschlägt, und gibt den
`epoll`-Fehler zurück, falls auch dieser Fallback scheitert. Die Factory
speichert nicht beide Fehler.

Diese Konverter interpretieren `errno`- oder WinError-Codes, keine NTSTATUS-Werte.
Der Windows-IOCP-Completion-Pfad benötigt weiterhin eine korrekte
NTSTATUS-Übersetzung sowie Completion-Bytezählungen in voller Breite; die
portable Fehlerklassifizierung allein belegt nicht die Korrektheit dieses
Completion-Backends.

---

## Dateisystem-Überwachung — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

Native, ereignisgesteuerte Dateisystem-Überwachung auf Basis der jeweiligen
Plattform-Kernelfunktion:

| Plattform | Backend |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify (`inotify_init1` + `inotify_add_watch` direkte Syscalls) |
| Windows | `ReadDirectoryChangesW` (overlapped + WaitForMultipleObjects) |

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
    /// Öffnet einen neuen Watcher. `Err`, wenn das native Backend nicht
    /// verfügbar ist oder nicht initialisiert werden konnte.
    public fn new() -> Result<FsWatcher, Text>;

    /// Fügt einen Pfad zur Überwachungsmenge hinzu. Derselbe Pfad kann mehrfach
    /// hinzugefügt werden; Ereignisse werden einmal pro Registrierung ausgelöst.
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// Entfernt eine zuvor hinzugefügte Überwachung. Das Entfernen eines Pfads,
    /// der nie hinzugefügt wurde, liefert `Ok`.
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// Wartet auf das nächste Ereignis bzw. die nächsten Ereignisse. Eine LEERE LISTE
    /// bedeutet, dass der Timeout abgelaufen ist, keinen Fehler. Timeout in Millisekunden;
    /// `-1` blockiert unbegrenzt.
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

Es gibt kein `.watch()`, kein `.recv()` und kein `.recv_with_timeout()` — die
Überwachungsmenge wird mit `add`/`remove` verwaltet und Ereignisse werden über
`wait` abgeholt, das eine LISTE zurückgibt, weil ein einzelnes Kernel-Aufwecken
mehrere Ereignisse tragen kann. Ein begrenztes Warten ist `wait(ms)`; ein
blockierendes ist `wait(-1)`.

:::caution{title="Läuft unter Stufe 0 noch nicht"}
`FsWatcher.new()` löst unter dem Interpreter einen Panic aus, bevor irgendeine
Dateisystemaktivität stattfindet:

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

Die Typen sind in Ordnung — `FsEventKind` und `FsEvent` lassen sich konstruieren,
matchen und per Round-Trip verarbeiten — und das gilt auch für den restlichen
`sys`-Layer darum herum, wodurch der Fehler leicht zu übersehen ist: Lesen und
Schreiben von Dateien über `io.file` funktioniert im selben Programm. Die obige
Signatur ist das, was `core/` deklariert und wogegen ein AOT-Build kompiliert;
betrachten Sie das Laufzeitverhalten als unbestätigt, bis dieser Hinweis
entfernt wird.
:::

---

## Bytebereichs-Dateisperren — `sys.locking` {#byte-range-file-locks-sys-locking}

Hochstufiger, typisierter Wrapper um die plattformspezifischen `fcntl`- /
`LockFileEx`-Primitive in `sys.common`. Die benutzerseitige Oberfläche drückt
den Lebenszyklus durch ein affines `LockHandle` aus, das seinen Empfänger bei
`.unlock()` konsumiert — die Freigabe ohne explizites Entsperren ist ebenfalls
sicher (wird durch `Drop` behandelt).

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = "von start bis EOF"
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

Das 5-Zustands-SQLite-Sperrprotokoll (SHARED / RESERVED / PENDING / EXCLUSIVE)
baut in `core.database.sqlite.native.l0_vfs.locking` auf diesen Primitiven auf.
Nur beratend unter POSIX; obligatorisch unter Windows; NFS wird nicht
unterstützt.

---

## Absturzsichere Persistenz — `sys.durability` {#crash-safe-persistence-sys-durability}

Absichtsbenannte Re-Export-Oberfläche über die Persistenz-Primitive in
`sys.common`. Aufrufer bevorzugen `mount core.sys.durability.{full_fsync,
sync_directory}` gegenüber dem Zugriff auf den allgemeinen `common`-Namensraum,
damit die Absicht bereits an der Importstelle sichtbar ist.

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
| macOS | `fcntl(fd, F_FULLFSYNC)` (stärker als `fsync`) | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | No-Op (NTFS führt Verzeichnis-Updates im Journal) |

---

## Initialisierung {#initialization}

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

// `SysInitPanicInfo` trägt die Position als drei einfache Felder statt als
// `SourceLocation`. Es gibt keine Thread-ID.
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

Die Fehlerzweige benennen das Subsystem, das beim Hochfahren fehlgeschlagen ist,
jeweils mit einem `reason` — es gibt kein `InvalidConfig` oder `PlatformError`.
Die Funktion `panic_impl` kehrt niemals zurück.

Die `unsafe`-Funktion `core.sys.init.set_panic_handler` nimmt einen Callback
entgegen. Der Callback erhält `&SysInitPanicInfo`, gibt `()` zurück und darf
niemals einen Panic auslösen. Der Compiler prüft, dass der Callback synchron
ausgeführt wird und dass das Verwerfen jedes erfassten Werts ohne Aussetzen
abgeschlossen werden kann.

Ein Wrapper, der ein beliebiges `fn(&SysInitPanicInfo)` entgegennimmt, verliert
die Garantie über erfasste Werte. Das Weiterleiten dieses Parameters an
`set_panic_handler` schlägt selbst innerhalb eines `unsafe`-Blocks fehl.
Übergeben Sie direkt eine benannte synchrone Funktion oder registrieren Sie ein
Closure, bei dem der Compiler dessen Captures prüfen kann.

---

## Zeitoperationen — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` ist die Syscall-Schicht, auf der
[`core.time`](/de/docs/stdlib/time) aufbaut. Zwei Record-Typen und eine kleine
Oberfläche freier Funktionen leiten in drei mit `@intrinsic` dekorierte rohe
Funktionen weiter (`__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`,
`__time_now_ms_raw`), deren Laufzeit in
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`
(Interpreter / Stufe 0) und `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`
(AOT / Stufe 1) implementiert ist.

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| Methode | Rückgabewert | Semantik |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | Auslesen der monotonen Uhr — nicht-negativ, nicht-fallend über aufeinanderfolgende Aufrufe. POSIX `clock_gettime(CLOCK_MONOTONIC)` / Äquivalent. |
| `t.elapsed()` | `SysTimeOpsDuration` | `now() - t.nanos`, ausgedrückt als Duration. |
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
| `d.as_micros()` | `d.nanos / 1_000` (Ganzzahldivision mit Abschneiden gegen null) |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

Die Kette der Zugriffsmethoden bildet eine Verfeinerung:
`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`.

### Freie Funktionen {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // für d.nanos schlafen
public fn sleep_ms(ms: Int)              // für ms Millisekunden schlafen
public fn sleep_secs(s: Int)             // für s Sekunden schlafen
public fn wall_clock_ms() -> Int         // Millisekunden seit Unix-Epoche (Wanduhrzeit)
```

### Konformität & offene Defekte {#conformance-open-defects}

Siehe [die Modulstatus-Tabelle unten](#module-status) für die aktuelle Anzahl
grüner Tests und die blockierenden Defekte. Die arithmetische API-Oberfläche
(`SysTimeOpsDuration.from_*` / `as_*` / `zero`) ist sowohl im Interpreter als
auch in AOT stabil. Jede die Uhr berührende API (`SysTimeOpsInstant.now`,
`sleep_*`, `wall_clock_ms`) ist derzeit durch den Defekt bei der
Intrinsic-Mount-Propagierung blockiert, der von der Suite dieses Moduls
aufgedeckt und in `core-tests/sys/time_ops/audit.md` auditiert wurde.

---

## Dateioperationen — `sys.file_ops` {#file-operations-sys-fileops}

Dünner Verum-seitiger Shim über die kanonischen POSIX-Dateisyscalls. Der
Newtype `OpenMode` verpackt die kanonischen `O_*`-Flag-Bitmuster, sodass
Aufrufer plattformspezifische Konstanten nicht direkt importieren müssen.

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
public fn delete_file(path: Text) -> Bool                // false wenn fehlend
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 Wächterwert
```

Der Fehlervertrag ist auf dieser Schicht bewusst verlustbehaftet — der Aufrufer
erhält ein `Maybe` oder `Bool` und muss `errno` separat prüfen, falls eine
strukturierte Fehlerweitergabe erforderlich ist. `core.io.fs` ist die höherstufige
Form, die über `Result<T, OSError>` leitet.

---

## Prozessoperationen — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // "" wenn stdout_fd < 0
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` und `arg_count()` legen denselben Aufruf wie `core.base.env` offen.
Verwenden Sie `core.base.env.arg(i)` für optionalen indizierten Zugriff.
Verwenden Sie `arg_unchecked(i)`, wenn der Aufrufer `0 <= i < arg_count()`
sichergestellt hat. Ein Index außerhalb des gültigen Bereichs bricht die
Ausführung ab.

Der Low-Level-Einstiegspunkt `init_process_args(argc, argv)` in `core.sys.common`
und seine Weiterleitungs-API in `core.base.env` sind `unsafe`. Er akzeptiert die
vom Betriebssystem gehaltene `*const *const Byte`-Argumenttabelle, keine
verwaltete Referenz. Der Aufrufer muss sie einmal vor dem Starten weiterer
Threads initialisieren und die Tabelle sowie ihre NUL-terminierten Zeichenketten
für die Lebensdauer des Prozesses am Leben halten. Die rohen Argument- und
Umgebungs-Getter wahren diesen Eigentumsvertrag; sie verlängern nicht die
Lebensdauer eines lokalen Puffers. Unter macOS liest
`core.sys.darwin.libsystem.process_environment()` die Prozess-Umgebungstabelle;
Aufrufer müssen Zugriffe mit Änderungen an dieser Umgebung synchronisieren.

---

## Rohes TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

Reine FFI-Fallback-Socket-Typen. Die benutzerseitige reichhaltige API lebt in
[`core.net.tcp` / `core.net.udp`](/de/docs/stdlib/net) — `RawTcpStream`,
`RawTcpListener` und `RawUdpSocket` hier sind die rohen Formen, nach denen
Benutzercode NICHT greifen sollte, es sei denn, er umgeht ausdrücklich die
`IoEngine`-Async-Grenze (z. B. in Low-Level-Test-Harnesses).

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

Das Namenspräfix `Raw*` ist zwingend — vor der Umbenennung verdeckten die
bloßen Namen `TcpStream` / `TcpListener` / `UdpSocket` stillschweigend die
reichhaltige `core.net.*`-API und brachen die Methodensuche für `addr.port()`.

---

## Modulstatus {#module-status}

Jedes `core.sys.*`-Modul trägt einen expliziten Konformitätsstatus, damit Sie
wissen, worauf Sie sich heute verlassen können und was sich noch in Arbeit
befindet. Der Status ist die Wahrheitstabelle über die API-Oberfläche des
Moduls, wie sie von `core-tests/sys/<module>/` sowohl unter `verum test --interp`
(Stufe-0-VBC-Interpreter) als auch `verum test --aot` (Stufe-2-LLVM-AOT)
ausgeführt wird.

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** verlangt, plus die Abdeckungshürde, die das Konformitätsinventar für die Bestnote festlegt: algebraische Gesetze durch Property-Tests verankert, modulübergreifende Standardbibliotheks-Integration verifiziert und die Audit-Befunde des Moduls eingearbeitet oder zugeordnet. Ein Modul mit Status **stable** steigt zu **complete** auf, wenn dies abgeschlossen ist — die beiden sind keine Synonyme. |
| **stable** | Jede öffentliche Methode konformitätsgetestet. Algebraische Gesetze durch erschöpfende oder großflächige Property-Tests verankert. Modulübergreifende Standardbibliotheks-Integration verifiziert. Interpreter und AOT stimmen bei jedem Test überein. Sicher für den Produktiveinsatz. |
| **partial** | Eine Teilmenge der öffentlichen API ist konformitätsgetestet. Der Rest wird in `regression_test.vr` über `@ignore`-markierte (oder Workaround-)Tests geprüft, die genau die Defekte festnageln, welche die Abdeckung blockieren. Die nicht-ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Offene Defekte“ dokumentiert. |
| **regression-only** | Das Modul ist durch vorgelagerte Standardbibliotheks- / Sprachdefekte blockiert. Tests der öffentlichen API laufen noch nicht durch — es existieren nur `@ignore`-markierte Regressionstests, um die Fehlerformen festzuhalten. Bis zur Hochstufung im Produktiveinsatz vermeiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul wurde noch nicht durch die `core-tests/`-Konformitätssuite geleitet. Die aktuelle Seite ist ein Best-Effort-Schnappschuss des Quellcodes; sie kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul noch nicht ausgeführt, sodass nichts in seiner Zeile eine Messung darstellt. Zu unterscheiden von **undocumented**: das Modul IST in `core-tests/` eingebunden, aber seit der Liveness-Prüfung, die ein Ergebnis verlangt, wurde keines aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — die Typebene ist abgedeckt: `PAGE_SIZE`, die Seitenausrichtungs-Hilfsfunktionen, `OSError`, `FileDesc`, `IOVec`, `MemProt`, `MapFlags`, `SysContextError`, `FcntlLockKind` und die Konstantenfamilien `ACCESS_*` / `SEEK_*` / `F_*LCK` sowie die Kontextslot-Grenzwerte. |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 Unit- + 9 Property- + 5 Regressionstests alle grün. Jeder Alias (`CInt` / `CUInt` / `CLong` / `CULong` / `CSize` / `CSSize` / `COff` / `CMode` / `CPid` / `CUid` / `CGid` / `CClockId` / `CSockLen` / `CFd`) durchläuft den Round-Trip über Tupel-Newtype-Konstruktion; das Wächter-Tripel `CFD_STDIN` / `CFD_STDOUT` / `CFD_STDERR` ist verankert. Die Korrektur der Konstruktorregistrierung transparenter Wrapper-Newtypes in `archive_ctx_loader.rs` Pass 5 hat alle `CFD_*`- / direkten `CFd`-Konstruktionstests geschlossen. |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — Unit-, Property-, Integrations- und Regressionssuiten alle abgedeckt. Die Property-Suite prüft Einzelbit-, Masken-, Feldmasken- und Extraktions-Einfüge-Round-Trips. Der Aufruf einer freien Funktion über eine Modulgrenze hinweg liefert hier einen echten Wert zurück, was zuvor nicht der Fall war. |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — die fünf Varianten von `BarrierKind` und ihr Dispatch, `compiler_barrier`/`dmb`, die `MemoryFlags`-Bitfeldgesetze (Einzelbit-Zweierpotenz, paarweise Disjunktheit, ODER bildet die Vereinigung, Selbst-ODER idempotent) und `MemoryRegion.end`/`.contains` über Anfang, Mitte, das ausgeschlossene Ende und unterhalb des Anfangs, alles grün unter `--interp`. Die `BarrierKind`-Hälfte war bis vor Kurzem stillschweigend falsch, und die Art, wie sie falsch war, ist wissenswert: ein `match`, dessen Zweige nie passten, fiel bis zum LETZTEN Zweig durch, sodass eine Prüfung, die immer nur eine Variante konstruierte, bestand. Die Verankerung prüft nun das Paar — denselben Wert gegen seinen Zweig zuerst und gegen seinen Zweig zuletzt —, weil nur dieses Paar einen echten Tag-Match von einem Durchfallen unterscheidet. `MemoryFlags`-Konstanten und die `MemoryRegion`-Hilfsfunktionen, die sie konsumieren, bleiben durch die `TypeName.CONST.0`-Typechecker-Lücke blockiert, auf die auch `FileDesc.STDIN` stößt. `MmioRegister<T, MODE>` und der Ghost-Zustand `VerifiedRegister` sind zurückgestellt: Sie benötigen eine echte speicherabgebildete Testumgebung. |
| `interrupt.vr` | **partial** | `InterruptCell<T>` unterstützt nichtblockierende Zustandsaktualisierungen, exklusive Ausleihen und die Erkennung eines fehlgeschlagenen Updates. `CriticalSection` auf dem Host belässt die Hardware-Interrupt-Maske unter Betriebssystemkontrolle. [Interrupt-Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — die arithmetische API (`SysTimeOpsDuration.from_*`, `as_*`, `zero`) ist sowohl im Interpreter als auch in der Ahead-of-Time-Kompilierung grün, und die Uhr-API (`SysTimeOpsInstant.now`, `elapsed`, `duration_since`) ist nach einem Fix grün, der eine hartcodierte Abhängigkeit durch echte Propagierung ersetzt hat. |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — `OpenMode`-Bitmuster (read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2) + Fehler-Wächterpfade (fehlender Pfad → `None` / -1 / false) Ende-zu-Ende verankert. Veraltetes `mount super.raw.*` (zeigte nach der Migration auf das gelöschte `core/sys/raw.vr`) ersetzt durch das kanonische `mount core.intrinsics.runtime.os.{__file_*_raw}`. Vor der Korrektur kompilierte jeder `__file_*_raw`-Aufruf stillschweigend zu einem nachsichtigen Panic-Stub. Der Happy-Path-Round-Trip (Schreiben→Lesen desselben Inhalts) ist in die Integrationssuite mit tmpdir-Fixture zurückgestellt. |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — kanonische `Raw*`-Namen (`RawTcpStream` / `RawTcpListener` / `RawUdpSocket`; #75 Shadow-Break) + fd-Round-Trip + `connect→None` über nicht routbare Ports verankert. Derselbe Architekturfix wie bei `file_ops`. Live-Socket-Round-Trip zurückgestellt (benötigt Fixture-Paar). |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — `ProcessExitStatus.success ↔ code==0` + `Child`-Invalid-fd-Kurzschluss + `args`/`arg_count`-Kohärenz verankert. Derselbe Architekturfix. `spawn` / `run` Happy Path zurückgestellt (benötigt CI-portables Fixture). |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — Unit-, Property-, Integrations- und Regressionssuiten. `SpawnResult`-Record-Konstruktion + Projektionsidentität für jedes Feld über 8 Capture-Konfigurationen (2^3 Bool-Tripel); Disjunktheit des `-1`-fd-Wächterwerts von gültigen fds; `fork(2)`-pid-Trichotomie über benutzerdefinierten `ForkOutcome`-ADT; `SpawnResult × List<SpawnResult>`-Flotteniteration + `Result<SpawnResult, Text>`-Fehlerkanal + 4-Varianten-`CaptureMode`-Dispatch + `Maybe<SpawnResult>`-Lift. Live-Syscall-Oberfläche (`native_spawn` / `native_kill` / `native_fd_write_all` / `native_fd_read_chunk`) + Windows-Pfad zurückgestellt. |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`, der `tls_set`/`tls_get`-Round-Trip, das DI-Tripel `context_provide`/`context_get`/`context_end` und das `defer_depth`-Tracking sind Ende-zu-Ende verankert und unter `--interp` grün. Der Round-Trip wird in beiden Polaritäten geprüft: ein über den Wrapper geschriebener Slot liest seinen Wert wieder aus, und ein nicht beschriebener Slot liest weiterhin als abwesend. Diese zweite Hälfte ist wichtig, weil die gesamte Oberfläche für ihre Aufrufer früher ein No-Op war — der Wert wurde im Stack-Frame des Standardbibliotheks-Wrappers aufgezeichnet, der das Intrinsic aufrief, nicht in dem Scope, in dem der Benutzer den Aufruf schrieb, sodass die Rückkehr aus `tls_set` ihn verwarf. Ein über diese Oberfläche geschriebener Kontext lebt nun, bis er explizit beendet oder überschrieben wird, was dem Verhalten der Plattform-TLS-Slottabelle unter AOT entspricht, wo die Rückkehr aus einer Funktion keinen Slot löscht. Der Callback-Aufruf für `defer_execute` bleibt auf Stufe 1 zurückgestellt: der Interpreter müsste indirekten Dispatch für einen beliebigen `fn(Int) -> Int`-Zeiger synthetisieren. |
| `signal.vr`        | **partial** | Der macOS-Interpreter stellt echte Signale an Prozess-Callbacks und bereichsgebundene Registrierungen zu. Die native macOS-Programmdatei unterstützt außerdem ignorierte und Standard-Dispositionen. [Signalbehandlung](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — 5 Varianten von `FsEventKind` (`Created`/`Modified`/`Deleted`/`Renamed`/`AttribChanged`) + `Clone`-Impl + `FsEvent`-Record-Round-Trip verankert. Die Integrationssuite ergänzt erschöpfenden 5-Varianten-Dispatch + `is_content_mutation`-Prädikat (`Created`/`Modified`/`Deleted` vs. `Renamed`/`AttribChanged`) + `events.iter().filter(content_mutation).count()`-Reduktion über `List<FsEvent>` + Varianten-Muster-Round-Trip-Identität. `FsWatcher.new()` / `add` / `remove` / `wait` sind NICHT abgedeckt, und der Grund ist kein fehlendes Fixture: `FsWatcher.new()` löst unter dem Interpreter einen Panic mit einem unaufgelösten modulübergreifenden Stub aus, bevor irgendeine Dateisystemaktivität erreicht wird. Gemessen; siehe Warnhinweis oben. |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — `EngineDuration`-Ringalgebra (`from`/`as`-Skalierung, sättigende Addition/Subtraktion, Identitätsgesetze) + `Fd`-Partition (`valid ↔ raw >= 0`) + `Fd.INVALID = -1` + `TimeSpec`-Record Ende-zu-Ende verankert. Die Integrationssuite ergänzt `saturating_add` an der `MAX`-Grenze + `EngineDuration ↔ TimeSpec`-Round-Trip über zusammengesetzte Subsekunden-Werte + `Fd × Maybe`-`open(2)`-Kanal + `EngineDuration`-Max-über-Fold-Muster über `List` + `TimeSpec`-Lift durch `Maybe`-Pattern-Match. `IOEngine`-Protokoll-Round-Trip + 18-Varianten-`CompletionOp` + `Port`/`BoundPort`-Verfeinerungsvalidierung + `RawSocketAddr` V4/V6 zurückgestellt. |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — 6 Varianten von `InitError` (`TlsFailed`/`ContextFailed`/`AllocatorFailed`/`PanicHandlerFailed`/`AlreadyInitialized`/`NotInitialized`) + `Eq`-Gesetze (Reflexivität / Symmetrie / Payload-Sensitivität) + `.message`-Inhalte verankert. `verum_init` / `verum_shutdown` / `panic_impl` zurückgestellt (Bootstrap-Zeit + Terminierungszeit; außerhalb des Bereichs von In-Process-Tests). |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — absichtsbenannte Re-Exports (`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`) lösen über die Kette `public mount core.sys.common.X` auf. Fehlerkanal (`Result<(), OSError>` bei ungültigem fd) über `full_fsync` + `data_only_fsync` mit Invalid-fd-Sweep verankert. Happy-Path-Round-Trip + `pread`/`pwrite`/`sync_directory` CBGR-Byte-Slice zurückgestellt. |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — Datenverträge für `FileLockKind`, `LockRegion` und `LockError` sind abgedeckt. Bereichsgesetze umfassen Reflexivität, Symmetrie, Disjunktheit, Adjazenz, Einzelbyte-Überlappung und den `-1`-EOF-Wächterwert. Live-`try_lock`/`unlock`-Round-Trips erfordern ein fd-Fixture. |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 Unit- + 11 Property- + 6 Integrations- + 4 Regressionstests. Kanonische BSD-errno-Werte (`EAGAIN=35`, `EWOULDBLOCK` als Alias, `ENOENT=2` universell); 6 Klassifizierungsprädikate mit Prädikatsdisjunktheit; totaler Sweep über `Int`. |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27u + 9p + 8i + 4r. POSIX/BSD-Konstanten (`O_*`, `PROT_*`, `MAP_*`, `SEEK_*`, `MADV_*`, `CLOCK_*`); `PROT_*`-Zweierpotenz-Algebra; `SEEK`-Partition von `{0,1,2}`; Darwin-spezifisch `O_CREAT=0x200`, `MAP_ANON=0x1000`, `O_CLOEXEC=0x1000000`. Live-FFI zurückgestellt. |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17u + 7p + 3r. `KERN_*` `0..=14` + `KERN_ABORTED=14`; `VM_PROT_*` 3-Bit-Zweierpotenz (`DEFAULT=READ\|WRITE=3`, `ALL=7`); `KernReturn(Int32)` Breitenverankerung (Regressionsklasse aus T0.4.2 Phase 3). Live-Mach-FFI zurückgestellt. |
| **`darwin/thread`** | **partial** | Auf nativem macOS führt `DarwinThread.spawn` einen synchronen Callback auf einem neuen pthread mit eigenem TLS aus. Der Aufrufer muss das opake Argument gültig halten, solange der Worker es verwendet. `join()` liefert das Ergebnis des Workers zurück, und ein zweites `join` gibt `DarwinThreadError.AlreadyJoined` zurück. Ein Callback mit Captures gibt `DarwinThreadError.CapturedCallback` vor der Thread-Erstellung zurück. Der Interpreter meldet, dass isolierte pthread-Ausführung nicht unterstützt wird. [Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6u + 3p + 2r. `CLOCK_*_ID`-Konstanten (`MONOTONIC=6`, NICHT Linux’ `1`); paarweise Unterscheidbarkeit; Kernelbereichs-Schranke. Live-Uhrleser zurückgestellt. |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — Jeder pthread besitzt einen Kontrollblock, dem eine geschützte native Seite vorangestellt ist. `guard_page_size()` gibt die von libSystem gemeldete Seitengröße zurück. Erstellung und Lookup liefern rohe Zeiger zurück, die auf dem aufrufenden Thread bis zur Bereinigung oder zum Thread-Ende gültig sind. `get_tid_fast()` liest die zwischengespeicherte Kernel-Thread-ID aus diesem Mapping. Vor der Initialisierung und nach der Bereinigung gibt es `None` zurück. Kontextslot-Nullen repräsentieren leere Bindungen. Die Konformitätssuite deckt die Seitengröße, die Slot- und Tiefenbegrenzungen sowie die acht Varianten von `SysTlsError` ab. |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30u + 5p + 4r. 13-Varianten-ADT `DarwinIoDriverError` + 9-Varianten-`DarwinIoOpKind` + `from_errno`-Mapper + `is_retryable`-Klassifizierer + `MAX_EVENTS=256`/`DEFAULT_TIMEOUT_NS=1e9`. Die Bereitschaft wird mit einer echten Pipe, One-Shot-Timern und einer zurückgewiesenen Registrierung geprüft. |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23u + 11p + 7i + 5r. Umbrella-Pfadäquivalenz: jeder Wert bleibt zwischen Umbrella und direktem Untermodul über `libsystem`/`mach`/`errno`/`tls`/`io`/`thread`/`time` erhalten. |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25u + 8p + 4r. `EAGAIN=11`, NICHT Darwins `35`; `EWOULDBLOCK≡EAGAIN`; 30-elementiges Low-POSIX `1..=30` paarweise verschieden + lückenlose Folge; Prädikatsdisjunktheit. |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17u + 6p + 3r. `PROT_*` universell (`1`/`2`/`4`); `MAP_*` Linux-spezifisch (`MAP_ANON=0x20`, NICHT Darwins `0x1000`; `MAP_ANONYMOUS≡MAP_ANON`); Sweep über paarweise Disjunktheit der `MAP_*`. |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13u + 3p + 4r. 11 Linux-Uhr-IDs (`REALTIME=0`, `MONOTONIC=1`, NICHT Darwins `6`, `BOOTTIME=7`, `TAI=11`); paarweise Unterscheidbarkeit. |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15u + 3p + 4r. `AT_*`-auxv-Konstanten (`NULL=0` Terminator, `PAGESZ=6`, `RANDOM=25`, `SYSINFO_EHDR=33` vDSO); Quartett `UID`/`EUID`/`GID`/`EGID` aufeinanderfolgend. |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16u + 3p + 4r. `CLONE_*`-Flags (`VM=0x100` .. `NEWPID=0x20000000`); `SIGCHLD=17`, NICHT Darwins `20`; paarweise disjunkt + Zweierpotenz. Live-`clone(2)` zurückgestellt. |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10u + 7p + 2r. `arch_prctl`-Operationen (`SET_GS=0x1001..GET_GS=0x1004` aufeinanderfolgend); `TLS_ALIGN=64` Zweierpotenz; `STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE`; `MAX_CONTEXT_SLOTS=256` plattformübergreifende Invariante mit Darwin. Live-TCB zurückgestellt. |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18u + 4p + 4r. `io_uring`-`SETUP`/`ENTER`/`REGISTER`-Konstanten; `SETUP`-Bits `0..=7` aufeinanderfolgend; `ENTER`-Flags Zweierpotenzen; `REGISTER`-Opcode-Sequenz. Live-`io_uring`-Ring zurückgestellt. |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23u + 5p + 5r. Architekturinvariante ABI-Konstanten: `termios`-ioctls (`TIOCGWINSZ=0x5413`), `fcntl`-Operationen (`F_GETFD..F_SETFL=1..=4` aufeinanderfolgend), `FD_CLOEXEC=1`, `O_NONBLOCK=0o4000`, `wait`-Flags (Zweierpotenzen), `futex`-Operationen (`PRIVATE = base \| 128`). `SYS_*`-Nummern + rohes `syscall6` zurückgestellt. |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15u + 4p + 3r. `aarch64`-`SYS_*`-Nummern (`READ=63`, NICHT x86_64s `0`, `WRITE=64`, NICHT `1`, `CLOSE=57`, `OPENAT2=437` universell); zusammenhängender Lese-/Schreibblock `62..=67`; `SYS_FSYNC+1=SYS_FDATASYNC`. x86_64-Werte bedingt geschützt. |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **7u + Property-/Integrations-/Regressions-Triade**. `PROT_*`/`MAP_*`-Einzelbit-Disjunktheit + `MAP_ANON≡MAP_ANONYMOUS` + `errno` paarweise verschieden & positiv + `CLOCK_*` paarweise verschiedene Aufzählung; `mmap`-Flag-Komposition + `errno`-Klassifizierung; Verankerung plattformübergreifender Divergenzen (`EAGAIN=11`, NICHT Darwins `35`, `MAP_ANON=0x20`, `CLOCK_MONOTONIC=1`, `CLOCK_BOOTTIME=7` nur Linux). AOT-Validierung erfordert ein Linux-Ziel (`@cfg(target_os="linux")`) — auf einen Linux-Runner zurückgestellt. |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20u + 22p + 1r + 12i. 8-Varianten-ADT `BpfError` (`OsError` / `VerifierRejected` / `InvalidAttachType` / `FeatureNotSupported` / `MapTypeMismatch` / `SizeMismatch` / `NotFound` / `UnsupportedHelper`); textuelle `Display`-Stabilität; `Eq`-Reflexivität + Symmetrie + Payload-Sensitivität + Ungleichheit über Varianten hinweg; `Result<T, BpfError>`- + `List<BpfError>`-Aggregationskanäle; Fehlerklassen-Dispatchtabelle (`Permission`/`Resource`/`Verifier`/`Compat`/`NotFound`/`Helper`/`Other`) mit `errno`-bewusster Klassifizierung. |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — `MapType`-Diskriminanten-Injektivität und Wire-Tags, `MapConfig`-Grenzen, Deskriptorfelder sowie Ergebnis-/Wertpufferformen sind abgedeckt. `bpf()`-Syscall-CRUD erfordert den Linux-Runner. |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — `ProgramType`- und `AttachType`-Diskriminanten, Bytecode- und Deskriptor-Round-Trips, verschiedene Link-/Programm-fds, Lizenzfelder sowie Verifier-/Fehler-Ergebnisformen sind abgedeckt. Live-Laden und -Anhängen erfordern den Linux-Runner. |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — Umbrella-Re-Export-Datenverträge und XDP-Programm-/Map-/Link-Aufbau sind abgedeckt. Live-`load_program`, Anhängen und Map-Operationen erfordern den Linux-Runner. |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50u + 11p + 12r + 15i. 50+ `NTSTATUS`-Konstanten (`STATUS_SUCCESS` / `PENDING` / `TIMEOUT` / `INVALID_HANDLE` / `ACCESS_DENIED` / `NO_MEMORY` / `OBJECT_NAME_NOT_FOUND` / …) über alle vier Schweregrad-Domänen hinweg; Schweregradbit-Dispatch (`is_success` / `is_information` / `is_warning` / `is_error`); Bitfeld-Zugriffsmethoden (`code` / `facility` / `status_code`); `to_win32_error`-Round-Trip; `name()`-Nachschlagetabelle für jeden dokumentierten Zweig; Klassifizierungshilfen (`is_retryable` für `STATUS_PENDING` / `is_not_found` für die 4-Zweig-Not-Found-Menge / `is_access_denied`); paarweise Disjunktheit des Schweregrad-Dispatch über die dokumentierte Zweigmenge. **GRUNDLEGENDE KORREKTUR GELANDET**: Standardbibliotheks-`is_success` umgeschrieben auf die `NT_SUCCESS`-Bit-31-Form `((self.0 as UInt32) >> 31) == 0` statt vorzeichenbehaftetem `self.0 >= 0`, wodurch die Vorzeichen-Drift beim VBC-Cast `UInt32 → Int32` im Passthrough-Zweig von `compile_cast` vermieden wird. Der Defekt (und der zurückgestellte VBC-Codegen-Fix) ist in `regression_test.vr` §A mit der vollständigen Isolationskette verankert — Details siehe `audit.md`. |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75u + 17p + 9r + 27i. 150+ Win32-Konstanten (`MEM_*` / `PAGE_*` / `FILE_ATTRIBUTE_*` / `FILE_FLAG_*` / `CREATE_*` / `OPEN_*` / `TRUNCATE_*` / `ERROR_*` / `WAIT_*` / `INFINITE` / `FILE_NOTIFY_CHANGE_*` / `FILE_ACTION_*` / `FILE_BEGIN`/`CURRENT`/`END` / `LOCKFILE_*` / `STARTF_USESTDHANDLES` / `CREATE_NO_WINDOW` / `HANDLE_FLAG_INHERIT` / `STILL_ACTIVE` / `CREATE_SUSPENDED` / `TLS_OUT_OF_INDEXES`); Bitmasken-Sicherheitsvertrag verankert (`MEM_*` / `PAGE_*` / `FILE_FLAG_*` / `FILE_NOTIFY_CHANGE_*` sind Zweierpotenzen + paarweise verschieden); Standard-Handles als dokumentierte Zweierkomplement-Negative (`STD_INPUT=-10`/`STD_OUTPUT=-11`/`STD_ERROR=-12` als `UInt32` `0xFFFFFFF6`/`0xFFFFFFF5`/`0xFFFFFFF4`); `WAIT_FAILED ≡ INFINITE` beide `0xFFFFFFFF` (durch Aufrufkontext disambiguiert). FFI-Bindungen (`CreateFileW` / `ReadFile` / `WaitForSingleObject` / …) auf den Windows-Runner zurückgestellt. |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32u. `Handle`-Newtype (`NULL.raw()==0`, `INVALID.raw()==-1`, `is_valid` für `NULL`/`INVALID`/beliebige Werte, `raw`-Round-Trip); `OBJ_*`-Objektattribut-Flags (8 Konstanten einschließlich Bitvereinigung `OBJ_VALID_ATTRIBUTES=0x7F2`); Standardrechte (`GENERIC_READ`/`WRITE`/`EXECUTE`/`ALL` + `DELETE`/`READ_CONTROL`/`WRITE_DAC`/`WRITE_OWNER`/`SYNCHRONIZE`); 13 `FILE_*`-Zugriffsmaskenkonstanten (`FILE_READ_DATA`/`WRITE_DATA`/`APPEND_DATA`/`READ_EA`/`WRITE_EA`/`EXECUTE`/`DELETE_CHILD`/`READ_ATTRIBUTES`/`WRITE_ATTRIBUTES` + die Komposita `FILE_ALL_ACCESS`/`FILE_GENERIC_READ`/`WRITE`/`EXECUTE`); `NtCreateFile`-Dispositionscodes (`FILE_SUPERSEDE`/`OPEN`/`CREATE`/`OPEN_IF`). `Nt*`-FFI-Bindungen auf den Windows-Runner zurückgestellt. |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15u. `MAX_CONTEXT_SLOTS=256` + `CONTEXT_STACK_DEPTH=8` (plattformübergreifende Invarianten passend zu Linux/Darwin); `TCB_MAGIC=0x5645_5255_4D5F_5443` („VERUM_TC“, 16 Hex-Ziffern / 64 Bit); `DEFAULT_STACK_SIZE=1 MiB`; `GUARD_PAGE_SIZE=4 KiB`; 8-Varianten-ADT `WindowsTlsError` (`NotInitialized` / `AlreadyInitialized` / `AllocationFailed{code,size}` / `InvalidSlot{slot}` / `StackOverflow{slot}` / `StackUnderflow{slot}` / `InvalidTcb` / `TlsIndexExhausted`) mit Payload-Round-Trip + textueller `Display`-Stabilität. TCB-Allokation / `TlsAlloc` / `ctx_push` / `ctx_pop` / `ctx_get` / `ctx_set` auf den Windows-Runner zurückgestellt. |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27u. Skalenleiter-Konstanten (`NANOS_PER_SEC=10^9`, `NANOS_PER_MILLI=10^6`, `NANOS_PER_MICRO=10^3`, `MILLIS_PER_SEC=10^3`, `MICROS_PER_SEC=10^6`, `FILETIME_UNITS_PER_SEC=10^7`, `WINDOWS_EPOCH_OFFSET=116444736000000000`) + einheitenübergreifende Äquivalenzgesetze (`NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC`; `NANOS_PER_MILLI == NANOS_PER_MICRO × 1000`); `WindowsDuration`-Newtype — `from_nanos`/`micros`/`millis`/`secs` + `as_*`-Round-Trip + `zero`/`is_zero` + `add`/`sub` (bei null sättigend) / `mul` / `div` + `subsec_nanos` / `subsec_millis` auf ganzzahligen Sekunden- und Bruchteil-Eingaben + 1s/1ms/1µs skalenübergreifende Äquivalenz. `WindowsInstant` (`QueryPerformanceCounter`) + `sleep` + `system_time` auf den Windows-Runner zurückgestellt. |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19u. `DEFAULT_THREAD_STACK_SIZE=1 MiB`; `Once`-Zustandsmaschinen-Konstanten (`ONCE_INIT=0`, `ONCE_RUNNING=1`, `ONCE_COMPLETE=2` — paarweise verschiedene Wächterwerte für das 3-Zustands-CAS-Muster); 11-Varianten-ADT `WindowsThreadError` (`CreateFailed`/`JoinFailed`/`SuspendFailed`/`ResumeFailed`/`MutexInitFailed`/`MutexLockFailed`/`CondInitFailed`/`CondWaitFailed` jeweils mit `code:UInt32` + `TlsInitFailed`/`AlreadyJoined`/`AlreadyDetached`) mit Payload-Round-Trip + textueller `message()`-Stabilität für die Unit-Payload-Varianten. `spawn`/`join`/`Mutex`/`Condvar`/`SpinLock`/`Once`/`futex_wait`/`wake` auf den Windows-Runner zurückgestellt. |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22u. POSIX-kompatible Socket-Konstanten mit verankertem Katalog plattformübergreifender Divergenzen: `AF_INET=2` (POSIX) / `AF_INET6=`**`23`** (Windows-spezifisch, NICHT Linux’ `10`); `SOCK_STREAM=1` / `SOCK_DGRAM=2` (POSIX); `SOCK_NONBLOCK=`**`0`** / `SOCK_CLOEXEC=`**`0`** (Windows nutzt `ioctlsocket(FIONBIO)` + `SetHandleInformation`, keine `socket()`-Typflags); `IPPROTO_TCP=6` / `IPPROTO_UDP=17` (IANA); `SOL_SOCKET=`**`0xFFFF`** (Windows-spezifisch, NICHT Linux’ `1`); `SO_ERROR=`**`0x1007`** (Windows-spezifisch); `SHUT_RD`/`WR`/`RDWR=0/1/2` (POSIX); `MSG_PEEK=2` (POSIX); `MSG_DONTWAIT=`**`0`** (Windows fehlt `MSG_DONTWAIT`); `SOCKET_ERROR=-1` (POSIX-kompatibel); `INVALID_SOCKET=`**`0xFFFFFFFFFFFFFFFF_u64`** (Windows-spezifisch, `SOCKET` ist vorzeichenloses `UINT_PTR`); Record-Form-Round-Trip von `WindowsSockaddrIn` / `WindowsSockaddrIn6` mit 16-Byte-IPv6-Adresspuffer. `ws2_32.dll`-FFI-Bindungen auf den Windows-Runner zurückgestellt. |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7u. `MAX_EVENTS=256` (IOCP-Dequeue-Obergrenze); `DEFAULT_TIMEOUT_MS=1000` / `DEFAULT_TIMEOUT_NS=10^9` mit einheitenübergreifender Äquivalenz `NS / 10^6 == MS`; `WindowsIoToken`-Newtype-Round-Trip mit `0`- und `0xFF..FF`-Wächterwerten. `IocpDriver` / `async_read` / `async_write` / `IocpEventIter` auf den Windows-Runner zurückgestellt. |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u. Umbrella-Erreichbarkeit + Werterhalt über die 8 Windows-Untermodule — jeder dokumentierte Re-Export (`NtStatus` + `STATUS_*` / `kernel32` Handle-Konstanten + `GENERIC_`/`CREATE_`/`INFINITE`/`WAIT_`/`STD_*`/`INVALID_HANDLE_VALUE` / TLS-Konstanten / Zeitskalenleiter / Winsock-Katalog der POSIX-Kompatibilitätsdivergenzen) löst zur Kompilierzeit auf und liefert zur Laufzeit den erwarteten Wert. |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — Unit-, Property-, Integrations- und Regressionssuiten. `StackAllocator`-Bump-Arithmetik (Ausrichtungsrundung, sequenzielle Allokationen, OOM-Wächterwert gibt 0 zurück, Reset-Semantik) + `used() + remaining() == capacity()`-Invariante + `remaining` monoton fallend + Ausrichtungsvertrag relativ zur Pufferbasis + Verankerung der Defektklasse „OOM rückt Offset NICHT vor“. `RingBuffer`-Leer-/Voll-/Längen-Invarianten über positive + Null-Kapazitäten. Erschöpfender 3-Varianten-Dispatch von `PanicAction`. Integration: `Maybe<Int>`-OOM-Kanal + Bootloader-Struct-Tabellen-Muster + Koexistenz zweier unabhängiger Allokatoren + `List<Int>`-Zeigersammlung in aufsteigender Reihenfolge. Flüchtiges MMIO-Push/Pop + durch `@cfg(runtime="embedded")` geschützte Pfade (`set_panic_action` / `embedded_panic` / benutzerdefinierter Handler) nach `vcs/specs/L0-critical/embedded/` zurückgestellt. |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — Unit-, Property-, Integrations- und Regressionssuiten. `block_on`-Identität über `Int`/`Text`/`Bool`/`Int.max`/`Int.min`-Grenzen; `spawn_sync`-Inline-Ausführungsidentität über 3 Funktionsformen; Zweizustands-Lebenszyklus von `SyncChannel<T>` (`Empty → Full(T) → Empty`) + `send` auf `Full` bewahrt bestehenden Wert (Defektklassen-Verankerung) + `recv` auf `Empty` ist `None` + N-Zyklen-Alternation kehrt zu `Empty` zurück; `NoOpMutex<T>`-Payload-Identitätssweep über `Int`-Domäne + `lock`/`unlock` bewahrt Wert. Integration: `SyncChannel`-Producer/Consumer-Pipeline, die `List<Int>` in Akkumulator entleert + Empfangenes zurück in `List` sammelt + 8-Zyklen-Retransmit-Muster; benutzerdefinierter `NoOpMutex<IntPair>`-Record-Payload. `@cfg(runtime="none")`-Build-Modus-Gate-Verifikation + Ablehnung von `select!`/Channels zur Kompilierzeit nach `vcs/specs/L0-critical/` zurückgestellt. |
| `mod.vr` (Umbrella)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — Unit-, Property-, Integrations- und Regressionssuiten. Pfadäquivalenz-Gesetze: `PAGE_SIZE ↔ common.PAGE_SIZE` / `MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS` / `CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH` / `USIZE_BITS ↔ bitfield.USIZE_BITS`. Konstanten-Invarianten (`PAGE_SIZE` positiv + Zweierpotenz + ≥ 4096; `MAX_CONTEXT_SLOTS` positiv + Zweierpotenz; `USIZE_BITS` Byte-Vielfaches + ≥ 32). Typidentitätserhalt über Umbrella + direkte Untermodulpfade für `OSError`, `Fd`, `MemoryRegion`, `BarrierKind`, `MemoryFlags`, `InitError`, `TimeSpec`, `SysContextError`, `MemProt`, `MemoryOrdering`, `MapFlags`. Plattformbedingte Re-Exports (`linux`/`darwin`/`windows`) + `@cfg(runtime=*)`-Umbrella-Mounts auf plattformspezifische `vcs`-Specs zurückgestellt. |

---

## Bitfelder und MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — Bitmanipulations-Primitive {#core-sys-bitfield-bit-manipulation-primitives}

> **Status: regression-only**.
>
> Die 8 freien Funktionen sowie `field_mask` und `USIZE_BITS` sind in
> `core/sys/bitfield.vr` gelandet und leiten über den Re-Export
> `bitfield.{...}` von `core/sys/mod.vr`. Die Implementierung ist `pure`,
> `@inline(always)`, verzweigungsfrei außer an den dokumentierten Grenzen
> `width == 0` / `width >= USIZE_BITS` — unter Monomorphisierung kollabiert
> jeder Aufruf zu ein oder zwei CPU-Instruktionen und eignet sich für
> Constant Folding, wenn die Argumente Compile-Zeit-Konstanten sind.
>
> Die Konformitätssuite ist **complete** — der Defekt beim Dispatch freier
> Funktionen über Modulgrenzen hinweg ist geschlossen (siehe
> [core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md)).
> Unit-, Property-, Integrations- und Regressionssuiten sind unter `--interp`
> alle grün.
>
> **AOT:** zwei AOT-spezifische Compilerdefekte, die das `bitfield`-Modul
> unter `verum test --aot` blockierten, wurden geschlossen — **D1**
> (`AOT-UMBRELLA-REEXPORT-1`): die freien Bitfield-Funktionen werden über den
> `core.sys`-Umbrella re-exportiert, und eine strikte (AOT-)Kompilierung konnte
> `mount core.sys.{extract_bits}` nicht auflösen (`E100 unbound variable`); und
> **D7** (`AOT-NOT-USIZE-1`): bitweises NICHT `!mask` auf einem `USize` wurde
> vom Typechecker abgelehnt. Beide sind in `verum_types` behoben
> (siehe Defektklassen-Katalog §21/§22 — Verum-Repository, `docs/architecture/defect-class-catalogue.md`).
> Das AOT-Fehlerhistogramm fiel von ~2000 `unbound`- + 147 `NOT`-Fehlern auf
> null Fehler dieser Klassen; ein vollständiger dauerhafter grüner AOT-Lauf
> steht noch aus, bis eine stabile Build-Umgebung vorliegt.

#### Kanonische API-Oberfläche {#canonical-api-surface}

Alle Operationen arbeiten auf `USize` — dem plattformnativen Bitfeld-Wort,
das zur Lingua franca `to_bits / from_bits` des `BitfieldElement`-Protokolls
passt. Auf jedem 64-Bit-Ziel ist das LLVM-Lowering bitidentisch zu `UInt64`;
auf 32-Bit-Embedded-Zielen verengt sich `USize` auf 32 Bit und die Operationen
folgen entsprechend.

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

Sei `N = USIZE_BITS`. Jede Feldoperation hebt die Randfälle aus dem Hot Path
heraus, sodass der Aufruf unabhängig von Eigenheiten des Host-Befehlssatzes
über `0..=N` total ist.

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value` (kein Feld, keine Änderung) | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N` (voll) | `value` (vollständiges Durchlesen) | `bits` (vollständiges Überschreiben) | `!0` (nur Einsen) |

Das Herausheben von `width >= USIZE_BITS` existiert, weil LLVM `shl ?, N` als
Poison definiert, wenn `N >= bit_width`; auf x86_64 maskiert die Hardware
zudem den Shift-Zähler auf `N-1`, was `1 << 0 = 1` statt „nur Einsen“ erzeugt.
Ohne das Herausheben würde der Hot-Path-Ausdruck am Rand UB ergeben; mit ihm
ist jeder Aufruf wohldefiniert.

#### Algebraische Gesetze {#algebraic-laws}

Jede Operation trägt einen algebraischen Vertrag:

| Operation | Gesetz |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **Idempotent**: zweimaliges Anwenden mit derselben Maske / demselben Index ist identisch zu einmaligem Anwenden. |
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

Ein Verstoß gegen diese Verträge liefert stillschweigend den LLVM-Poison-Wert
des zugrunde liegenden Shifts; nachfolgende Berechnungen bleiben definiert,
ergeben aber Datenmüll. Aufrufstellen der Bitfield-Codegenerierung beweisen
diese Invarianten aus den umgebenden `@bits(N)`-Annotationen, sodass
Laufzeitprüfungen reiner Overhead wären.

#### Beispiel — gepacktes Sensorsample {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16-Bit gepacktes Sample: 4-Bit-Kanal | 12-Bit-Wert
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

#### Die Protokolle `BitfieldElement` und `Bitfield` {#bitfieldelement-and-bitfield-protocols}

Diese Protokolle liegen compiler-generierten `@bitfield`-Typen zugrunde
(siehe Attribut `@bitfield` unten):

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

Der Compiler leitet `Bitfield` automatisch für jeden mit `@bitfield`
annotierten Typ ab. Bitfeld-Felder haben eine absolute Einschränkung: ihre
Adresse darf nicht genommen werden (`&field` ist verboten). Die Gesamtbitzahl
muss auf Byte-Grenzen ausgerichtet sein (oder explizites `@padding` verwenden).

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

Compile-Zeit-Verifikationshelfer (verwendet beim Lowering von `@bitfield`):

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### Offene Defekte {#open-defects}

Die Konformitätssuite unter `core-tests/sys/bitfield/` nagelt drei
Sprachebenen-Defekte fest, die verhindern, dass die Suite zur Laufzeit grün
wird; jeder hat seinen eigenen Task im Sprachimplementierungs-Track.

| # | Defekt | Status |
|---|---|---|
| 1 | Der modulübergreifende Dispatch freier Funktionen gab zur Laufzeit unter dem Interpreter stillschweigend `Unit`/nil zurück — dies betraf jede `mount X.{free_fn}`- und `module.fn(args)`-Aufrufstelle. | **geschlossen** |
| 2 | `mount X.{public_const}` registriert den Namen nicht für die Codegenerierung, sodass ein modulübergreifender Import einer `public const` eine undefinierte Variable meldet. Workaround: `mount X; X.CONST`. | teilweise — die einfache Mount-Form funktioniert; die selektive Form nicht |
| 3 | Parallele `UInt64`-Implementierungen in `core.math.bits` führten zuvor dazu, dass die Codegenerierung unter Monomorphisierung an die falsche Implementierung delegierte. **Beseitigt** durch Zusammenführen auf den einzigen kanonischen Ort (`core.sys.bitfield`); in `regression_test.vr` verankert, um eine Wiedereinführung zu verhindern. | geschlossen |
| 4 | AOT-Kompilierung kann `undefined variable: <VariantName>` für eine unqualifizierte Variante in einem Standardbibliotheks-Rückgabeausdruck melden, wie etwa `resolution_for` in `core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr`. Die Qualifizierung der Variante (`Resolution.RsSeconds`) ist der dokumentierte Workaround. | Offen: Deklarations-Rückgabetypen müssen die Varianten-Suche in Ausdrucksposition erreichen. |

Diese Defekte sind NICHT spezifisch für `core.sys.bitfield` — es sind
grundlegende Lücken auf Sprachebene, die in jedes Modul hineinwirken, das
modulübergreifende Aufrufe freier Funktionen nutzt. Das Schließen eines dieser
Defekte schaltet Abdeckung in vielen nachgelagerten Modulen gleichzeitig frei.

### MMIO — speicherabgebildete I/O {#mmio-memory-mapped-i-o}

```verum
// Der Modus sagt, was die Hardware erlaubt, nicht wie der Zugriff geordnet
// wird — jeder MMIO-Zugriff ist konstruktionsbedingt flüchtig (volatile).
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// `MmioRegister`, parametrisiert durch den Modus statt ihn zu speichern,
// und zur Kompilierzeit aus einer Adresse konstruiert.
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

Verwenden Sie `volatile_load_acquire`, wenn spätere Speicheroperationen dem
Registerlesevorgang folgen müssen. Verwenden Sie `volatile_store_release`, wenn
frühere Operationen dem Registerschreibvorgang vorausgehen müssen. `core.sys.mmio`
exportiert außerdem `BarrierKind` für Aufrufe von `barrier`. Die aktuelle
Host-Implementierung von `barrier` besitzt einen leeren Rumpf.

### Interrupts {#interrupts}

`core.sys.interrupt.InterruptCell<T>` speichert genau einen Wert. Ein synchroner
Callback, der an `try_with` übergeben wird, übernimmt den Besitz an diesem Wert
und gibt `(replacement, result)` zurück. Die Zelle installiert `replacement` und
gibt `Result.Ok(result)` zurück. Das Ergebnis kann einen Wert ausleihen, der
unabhängig vom Aufrufer bereitgestellt wurde.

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

Ein rekursiver Aufruf oder ein anderer Aufrufer, der versucht, dieselbe Zelle zu
aktualisieren, erhält sofort `Result.Err(InterruptCellError.Busy)`. Wenn der
Callback abwickelt (unwinds), gibt der Guard die Zelle frei, und nachfolgende
Zugriffe liefern `InterruptCellError.Poisoned`. Ein Aufrufer mit exklusivem
Zugriff auf die Zelle kann `get_mut()` verwenden, um
`Result<&mut T, InterruptCellError>` zu erhalten.

`with_disabled` wendet dieselbe Aktualisierung innerhalb einer
`CriticalSection` an. Ihr Guard sichert die lokale Interrupt-Maske und stellt
sie auf Zielen, die Hardware-Interrupt-Maskierung implementieren, wieder her.
In einem gehosteten Prozess steuert das Betriebssystem diese Maske, und die
Sperre der Zelle serialisiert Aktualisierungen.

---

## Bytebereichs-Dateisperren — `sys.locking` {#byte-range-file-locking-sys-locking}

Beratende Bytebereichs-Sperren, typisiert und fähigkeitssicher. Kapselt
`fcntl(F_OFD_SETLK)` unter Linux und macOS sowie `LockFileEx` unter Windows.
Wird von [`core.database`](/de/docs/stdlib/database) verwendet, um das
5-Zustands-Sperrprotokoll von SQLite zu implementieren.

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // keine Unlock-Variante — unlock konsumiert
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ bis EOF
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; muss konsumiert werden
```

### Kernoberfläche {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// Hilfsfunktionen für Einzelbyte-Sperren (SQLite PENDING_BYTE / RESERVED_BYTE)
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

Die Annotation **affine** auf `LockHandle` bildet die Sicherheitsoberfläche: das
Handle darf verschoben, aber nicht kopiert werden, und das Verwerfen ohne
Aufruf von `unlock` ist ein Kompilierfehler. Die Sperre kann auf dem zugrunde
liegenden fd nicht leaken.

Beratend unter POSIX, obligatorisch unter Windows. NFS wird nicht unterstützt —
`try_lock` auf einem NFS-fd tritt als `IoError(OSError)` zutage, statt
stillschweigend „Erfolg“ zurückzugeben.

## Absturzsichere Persistenz — `sys.durability` {#crash-safe-persistence-sys-durability-1}

Benannte Re-Exports der Persistenz-Primitive innerhalb von `sys.common`. Das
dedizierte Modul ermöglicht es Aufrufern, ihre Absicht bereits an der
Importstelle zu deklarieren:

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| Funktion | Verhalten |
|----------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`. macOS: `fcntl(fd, F_FULLFSYNC)`. Windows: `FlushFileBuffers(handle)`. Kehrt erst zurück, nachdem die Daten auf stabilem Speicher liegen — nicht bloß im OS-Page-Cache. |
| `sync_directory(path)` | Verzeichnis schreibgeschützt öffnen, `fsync` ausführen, schließen. Unter POSIX nach `rename`/`unlink`/`creat` erforderlich, damit die Namensänderung einen Stromausfall überlebt. Unter Windows No-Op (NTFS führt Verzeichnis-Updates synchron im Journal). |

Verwendet von [`core.database`](/de/docs/stdlib/database) zwischen WAL-Frame-Flush
und Checkpoint; von [`core.io.atomic_write`](/de/docs/stdlib/io) für das
Rename-after-Write-Muster; von dateibasierten Caches überall sonst. Die
`F_FULLFSYNC`-Unterscheidung ist unter macOS wesentlich — gewöhnliches `fsync()`
leert auf Darwin **nicht** den Schreibcache der Festplatte.

---

## Berechtigungs-Gating (`#12` / P3.2) {#permission-gating-12-p3-2}

Jedes Roh-Syscall-Intrinsic (`syscall0..=syscall6`, `IntrinsicCategory.Syscall`)
ist mit dem Marker `IntrinsicHint.RequiresPermission` registriert. Die
Codegenerierung prüft den Marker, um vor dem Intrinsic-Rumpf ein Gate
`__permission_check(scope, target) -> Result<(), PermissionDenied>` einzufügen,
sodass Kontexte auf einer Sperrliste (Sandboxed-Skripte,
fähigkeitseingeschränkte Unterprogramme) eine typisierte Ablehnung statt
stillschweigendem Zugriff auf Betriebssystemressourcen erhalten.

Der Marker wird auf Ebene der Intrinsic-Registry durch zwei Pin-Prüfungen
durchgesetzt:

- Jedes Intrinsic der Kategorie `Syscall` trägt den Hinweis; neu hinzugefügte
  ohne ihn schlagen zur Registry-Bauzeit lautstark fehl.
- `Time`-, `Platform`- und `Logging`-Intrinsics, die zufällig `IoEffect` tragen,
  DÜRFEN `RequiresPermission` NICHT tragen. Diese zu gaten würde jedes `print()`
  und `monotonic_nanos()` ohne Sicherheitsnutzen (keine vom Aufrufer gesteuerten
  Ressourcenziele) durch den Berechtigungs-Router zwingen.

Das codegenerierungsseitige Einfügen der Prüfung (mit Caching pro
`(scope, target)` für ≤2 ns Warm-Overhead) ist die Folgephase.

## Plattformspezifische Module {#platform-specific-modules}

### Linux (`@cfg(target_os = "linux")`) {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// Direkte Syscalls (gegatet — alle 7 tragen IntrinsicHint.RequiresPermission)
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// Häufige Wrapper
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// Prozesse
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// Synchronisation
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// Zeit
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// I/O-Treiber
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// Synchronisations-Primitive (futex-basiert)
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS (`@cfg(target_os = "macos")`) {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// libSystem.B FFI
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

Die Windows-Standardströme lösen `FileDesc.STDIN`, `FileDesc.STDOUT` und
`FileDesc.STDERR` über `GetStdHandle` auf. Andere Dateideskriptoren tragen
ihre vorhandenen Win32-Handles. Synchrone Lese- und Schreibvorgänge übergeben
einen Byte-Puffer an `ReadFile` oder `WriteFile` und melden die von Windows
gelieferte Bytezahl. Ein Lesevorgang, der auf das Dateiende oder eine
unterbrochene Pipe trifft, liefert null Bytes zurück.

`core.sys.windows.kernel32` importiert `GetStdHandle`, `GetLastError`, `ReadFile`
und `WriteFile` aus `kernel32.dll` mit der System-Aufrufkonvention. Außerdem
deklariert es Datei- und Virtual-Memory-APIs wie `CreateFileW`, `VirtualAlloc`
und `VirtualFree`. Native Datei-APIs wie `NtCreateFile` sind in
`core.sys.windows.ntdll` deklariert. Der Windows-I/O-Completion-Port-Treiber
ist als `core.sys.windows.IocpDriver` verfügbar.

---

## Alternative Laufzeiten {#alternative-runtimes}

### Embedded (`@cfg(runtime = "embedded")`) {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// Stack-Allokator (kein Heap)
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // auf Markierung zurücksetzen

// Async-Stubs (synchroner Shim)
// async {...}.await   kompiliert zu blockierender Ausführung
```

### `no_runtime` (`@cfg(runtime = "no_runtime")`) {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// Alle Heap-Operationen liefern None / Fehler
// Async wird wegkompiliert
// Verwendet für Kernel-Start, Bootloader
```

---

## Querverweise {#cross-references}

- **[mem](/de/docs/stdlib/mem)** — `os_alloc` speist den Segment-Allokator.
- **[io](/de/docs/stdlib/io)** — Dateioperationen rufen über `sys.file_ops` auf.
- **[net](/de/docs/stdlib/net)** — TCP/UDP nutzt `sys.net_ops` und die I/O-Engine.
- **[async](/de/docs/stdlib/async)** — der Executor nutzt die I/O-Engine für Bereitschaft.
- **[Intrinsics → Laufzeit](/de/docs/stdlib/intrinsics)** — Low-Level-Zeit-, TLS- und Syscall-Intrinsics.