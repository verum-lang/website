---
sidebar_position: 1
title: io
description: "Dateien, Pfade, Stdio, Prozesse, Read-/Write-Protokolle, gepufferte Ein-/Ausgabe."
status: partial
status_detail: "Die Interpreter-Konformität deckt reine Daten- und Konstruktionspfade über die I/O-Submodule hinweg ab. Read, Write und Seek auf Reader, Writer, Cursor und File bleiben durch die Mount-Scope-abhängige Methodendispatsch-Auflösung eingeschränkt. Live-I/O und Prozessausführung erfordern eine eigene Fixture-Abdeckung."
status_defects:
  - area: "io.protocols"
    summary: "Standardmäßiges Read/Write-Adapter-Dispatching und Cursor-Alias-Regressionen bestehen unter dem Interpreter; die native Tier-1-Parität steht noch unter vollständiger Verifikation aus"
  - area: "io.file"
    summary: "Windows-File-Syscalls binden kernel32/common-Wrapper auf Quellebene; die native Laufzeitausführung auf Windows-Runnern bleibt unverifiziert"
  - area: "io.fs"
    summary: "FileType stellt 4 Varianten (File, Dir, Symlink, Unknown) statt aller speziellen POSIX-Dateitypen bereit"
  - area: "io.process"
    summary: "Command.{spawn,output,status} geben Result<_, Text> statt IoResult<T> zurück; Output.stdout liefert Text statt Rohbytes"
  - area: "io.engine"
    summary: "Asynchrones I/O-Polling über IoEngine.poll bleibt plattformübergreifend teilweise"
locale: "de"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/de/docs/stdlib/io"
---

# `core.io` — Dateien, Pfade, Streams, Prozesse {#core-io-files-paths-streams-processes}

Datei-I/O, Pfadmanipulation, Standard-Streams, Kindprozesse, gepufferte Streams
sowie die Protokollfamilie `Read`/`Write`/`Seek`/`BufRead`. `core.io` liegt in
**Ring 2 (`data`)**; asynchrone I/O-Protokolle (`AsyncRead`, `AsyncWrite`,
`AsyncBufRead`) befinden sich in
[`core.async.io_protocols`](/de/docs/stdlib/async) (Ring 3).

### Prelude (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` re-exportiert:

- **Fehler:** `IoError`, `IoResult`
- **Synchrone Protokolle:** `Read`, `Write`, `BufRead` (`AsyncRead` und `AsyncWrite` liegen in `core.async.io_protocols`, nicht in `core.io.prelude`)
- **Typen:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Funktionen:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` sowie (unter Linux, macOS und Windows) `read_dir`

Auf der Ebene des Umbrella-Moduls `core.io` ist `core.io.copy` der
Stream-Kopierhelfer aus `core.io.buffer` (für Datei-zu-Datei-Kopien verwenden
Sie `core.io.fs.copy`), und `Cursor<T>` wird aus `core.io.buffer` eingebunden.

## Eine I/O-Abstraktion wählen {#choosing-an-io-abstraction}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Generische Byte- oder Zeilen-Streams sowie strukturierte I/O-Fehlerklassifikation | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Betriebssystemdateien mit expliziten Flags öffnen, erstellen, lesen oder schreiben | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Syscall-Overhead reduzieren oder in In-Memory-Bytepuffern positionieren (`seek`) | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Pfade manipulieren, Verzeichnisse durchlaufen und Berechtigungen/Metadaten prüfen | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Standard-Konsolen-Streams oder externe OS-Kindprozesse starten | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Nicht-blockierende asynchrone Streams oder Plattform-Ereignis-Multiplexing (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/de/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Schnellstart {#quick-start}

```verum
mount core.io.path.{Path, PathBuf};
mount core.io.buffer.{BufferCursor, DEFAULT_BUF_CAPACITY};
mount core.io.protocols.{IoErrorKind, StreamError, SeekFrom};

fn main() {
    let mut dir = PathBuf.from(&"/var/log");
    dir.push(&Path.from_str(&"verum"));
    dir.push(&Path.from_str(&"app.log"));
    let path = dir.as_path();
    assert_eq(path.file_name().unwrap(), "app.log");
    assert_eq(path.extension().unwrap(), "log");

    let mut cursor = BufferCursor.new([0x48_u8, 0x69_u8]);
    assert_eq(cursor.position(), 0);
    cursor.set_position(2);
    assert_eq(cursor.position(), 2);

    let err = StreamError.new(IoErrorKind.NotFound);
    assert(err.kind() is IoErrorKind.NotFound);
    let _seek = SeekFrom.Start(0);
    assert_eq(DEFAULT_BUF_CAPACITY, 8192);
}
```

## Häufige I/O-Rezepte {#common-io-recipes}

| Aufgabe | API | Modul |
|---|---|---|
| Ganze Datei lesen oder schreiben | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Wiederholte kleine Lese-/Schreibvorgänge puffern | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Speicherinterner Bytepuffer mit Seek | `BufferCursor<T>` (Alias `Cursor<T>`) | `core.io.buffer` |
| Dateisystempfade aufbauen und untersuchen | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Verzeichnisse durchlaufen und Metadaten prüfen | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Kindprozess starten | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| Nicht-blockierende asynchrone Stream-I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Submodul-Status {#submodule-status}

| Modul | Status | Konformitätssuite |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 Varianten), `StreamError`, `SeekFrom`, POSIX-`errno`-Abbildung und `IoResult` sind abgedeckt; einige Protokoll-Methodendispatches bleiben durch Überdeckung unqualifizierter Namen eingeschränkt. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — Pufferkapazitätskonstanten (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) sowie Konstruktion von `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader` und `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — unveränderliche `Path`-Oberfläche (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), `Component`-Varianten sowie `PathBuf`-Konstruktion und `push`-Mutation. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — Factory-Funktionen (`stdin`/`stdout`/`stderr`), Lock-Wrapper und `print`/`println`/`eprint`/`eprintln`; die Lock-Wrapper fungieren als Marker-Handles ohne wechselseitige Ausschließung. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*`-Konstanten, Fluent-Builder `OpenOptions`, Factory `File.options` sowie plattformübergreifende Linux-/macOS-/Windows-Syscall-Bindings (Laufzeittests werden derzeit auf POSIX-Hosts ausgeführt). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 Varianten), `Permissions`-Modus-Roundtrip sowie POSIX- und Windows-Operationen für Verzeichnisse, Metadaten und `ReadDir`. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 Varianten), `ExitStatus` über POSIX-`waitpid`-Kodierung und Fluent-Builder `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Konstruktion von Read-, Write- und Flush-Futures sowie Polling besitzender `WriteFuture<W>.await` für Pending, Teilfortschritt, leere Puffer, `WriteZero` und I/O-Fehler. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — Kapazitätskonstanten und `IoEvent`-Flag-Gesetze für `Read`/`Write`/`ReadWrite`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `IoError`-Alias für `StreamError` sowie Erreichbarkeit von `IoErrorKind` / `SeekFrom` / `IoResult` / `print` über `core.io.*`. |

| Quelldatei | Inhalt |
|---|---|
| `protocols.vr` | Protokolle `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 Varianten), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (und Locks); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 Varianten: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 Varianten: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; Dateisystemoperationen (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (Alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 Varianten: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; plattformspezifischer Multiplexer (kqueue / epoll / IOCP) |

---

## Fehlertypen {#error-types}

```verum
type StreamError is {
    kind: IoErrorKind,
    message: Maybe<Text>,
};

type IoErrorKind is
    | NotFound           // ENOENT
    | PermissionDenied   // EACCES
    | ConnectionRefused  // ECONNREFUSED
    | ConnectionReset    // ECONNRESET
    | ConnectionAborted  // ECONNABORTED
    | NotConnected       // ENOTCONN
    | AddrInUse          // EADDRINUSE
    | AddrNotAvailable   // EADDRNOTAVAIL
    | BrokenPipe         // EPIPE
    | AlreadyExists      // EEXIST
    | WouldBlock         // EAGAIN
    | InvalidInput       // EINVAL
    | InvalidData
    | TimedOut           // ETIMEDOUT
    | WriteZero
    | Interrupted        // EINTR
    | UnexpectedEof
    | OutOfMemory        // ENOMEM
    | Unsupported
    | Other;             // Auffangvariante (trägt optionales message-Feld)

type IoResult<T> is Result<T, StreamError>;

// Öffentlicher Alias: IoError == StreamError. Beide Namen akzeptieren denselben Wert.
type IoError is StreamError;
```

### Konstruktoren {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX-stabile Codes fixiert
StreamError.from_errno(errno: Int) -> StreamError            // Alias für from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // aus einem Plattform-OS-Fehler
```

### Akzessoren {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX-stabile errno-Tabelle {#posix-stable-errno-table}

Diese Codes erzeugen auf jeder Plattform dasselbe `IoErrorKind`:

| errno | Code | Art (`kind`) |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Codes außerhalb dieser Tabelle werden über `io_error_kind_from_os_code` geleitet,
das pro Plattform mit `@cfg` gesteuert wird — Linux und macOS überschneiden sich auf
numerisch widersprüchliche Weise (z. B. kollidiert Linux EAGAIN=11 mit macOS
EDEADLK=11), sodass eine einzige gemeinsame Tabelle stillschweigend fehlklassifizieren würde. Siehe
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) für den vollständigen plattformspezifischen Dispatcher.

---

## Protokolle Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // Standard
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // Standard; wiederholt bei EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // Standard
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Ein verketteter Reader besitzt beide Eingabe-Reader. Ein Lesevorgang in ein leeres Ziel
gibt null zurück, ohne einen der beiden Reader aufzurufen. Wenn der erste Reader einen
Fehler zurückgibt, versucht es der nächste nicht-leere Lesevorgang erneut bei ihm. Sobald dieser Reader bei einem nicht-leeren
Ziel null zurückgibt, stammen alle nachfolgenden Daten vom zweiten Reader.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // Standard; wiederholt bei EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // Standard
}
```

Ein Writer kann während `write` oder `flush` seinen eigenen Zustand aktualisieren. Die Ausleihe des
Writers endet, wenn die Methode zurückkehrt. Eine puffernde Implementierung besitzt die
benötigten Bytes nach dem Aufruf.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // Standard
    fn rewind(&mut self) -> IoResult<()>;                             // Standard
    fn stream_len(&mut self) -> IoResult<Int>;                        // Standard
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // Standard
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` hängt Bytes an die übergebene Liste an und schließt das erste
passende Trennzeichen mit ein. Es gibt die Anzahl der angehängten Bytes zurück. Alle Bytes
nach dem Trennzeichen bleiben für den nächsten Lesevorgang verfügbar. Am Eingabeende
gibt es null zurück, wenn es keine Bytes angehängt hat.

### Asynchrone Varianten {#async-variants}

```verum
// core/async/io_protocols.vr — die Protokolle sind POLL-basiert. Sie sind das,
// was Sie IMPLEMENTIEREN, und keine ihrer Methoden ist eine `async fn`.
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>)
        -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>)
        -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context)    -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

Verwenden Sie `read_async(reader, input)`, `write_async(writer, bytes)` und
`flush_async(writer)`, um Futures zu erzeugen. Das Awaiten von `write_async(writer, bytes)`
gibt die Gesamtanzahl der Bytes oder den I/O-Fehler des Writers zurück.

Jeder Aufruf von `poll_write` übergibt dem Writer eine eigene Liste mit den
ungeschriebenen Bytes. Der Writer kann diese Liste behalten. Wenn er
`Poll.Pending` zurückgibt, meldet er keinen Fortschritt. Der nächste Poll versucht dasselbe Fenster erneut.
Wenn der Writer eine positive Teilanzahl meldet, weckt das Future den Task
und sendet beim nächsten Poll das verbleibende Suffix. Eine leere Eingabe schließt
mit null ab. Bei nicht-leerer Eingabe führt eine Anzahl von null zu `WriteZero`. Eine negative
Anzahl oder eine Anzahl größer als das angebotene Fenster führt zu `InvalidData`.

Das Warten auf ein besitzendes `WriteFuture<W>` — etwa `WriteFuture<TcpStream>.await` —
löst seine Ausgabe `IoResult<Int>` beim Kompilieren gegen das eingebettete
Standardbibliotheks-Archiv direkt über generische und umbenannte Typaliase auf.
Futures, die einen lokalen Stream oder Puffer nur entleihen, statt Writer und Puffer
zu besitzen, werden durch die Ausleihprüfung (`E312`) abgewiesen.

:::caution{title="Die Komfort-Namen liegen auf den konkreten Typen, nicht auf den Protokollen"}

`AsyncRead`, `AsyncWrite` und `AsyncBufRead` sind Poll-basierte Protokolle;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` und `AsyncLines` existieren auf diesen
Protokollen nicht. Die asynchronen Komfortmethoden liegen auf konkreten Typen:

| Operation | Methode | Typ |
|---|---|---|
| Nächste Zeile asynchron lesen | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Verbleibende Bytes asynchron lesen | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Alle Bytes asynchron schreiben | `write_all(&[Byte])` | `AsyncFile` |
| Verbleibenden UTF-8-Text asynchron lesen | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` gibt `Maybe<Text>` zurück, wobei `Maybe.None` EOF
signalisiert, statt einer Byte-Anzahl, bei der `0` EOF signalisiert. Schreiben
Sie eine explizite Schleife, um Zeilen asynchron zu iterieren.

`AsyncFile` und `BufReader<FdReader>.next_line_async` führen synchrones
Datei-I/O auf dem pollenden Thread aus („Sync-under-Async“).

:::

`AsyncFile` kapselt synchrone `File`-Operationen auf dem pollenden Thread;
direktes `io_uring`- / `kqueue`- / IOCP-Bereitschafts-Routing über
`core.io.engine.IoEngine.poll` bleibt teilweise.

---

## Dateioperationen {#file-operations}

### Öffnen {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // nur lesen
File.create(path: &Text) -> IoResult<File>          // abschneiden/neu anlegen zum Schreiben
File.create_new(path: &Text) -> IoResult<File>      // Fehler, falls vorhanden

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // Fehler, falls vorhanden
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### File-Methoden {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implementiert Read, Write, Seek, Drop, Clone
```

### Komfort-Hilfsfunktionen (auf Dateiebene) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Das oberste Umbrella-Modul `core.io` re-exportiert `file.read` als `read_file`
und `file.write` als `write_file`, sodass unqualifizierte Funktionsnamen die
Protokollmethoden `Read.read` und `Write.write` nicht überdecken.

`core.io.file.read_async(&path).await` gibt die vollständige Bytefolge zurück,
einschließlich einer leeren Liste für eine leere Datei. Das Öffnen einer fehlenden Datei liefert einen
I/O-Fehler mit der Art `IoErrorKind.NotFound`.

`AsyncFile` besitzt seinen Deskriptor. Das Verlassen des Gültigkeitsbereichs schließt ihn. `get_ref()` und
`get_mut()` leihen das zugrunde liegende `File` aus. `into_inner()` konsumiert den Wrapper
und überträgt den offenen Deskriptor an das zurückgegebene `File`.

### Open-Flag-Konstanten (POSIX-stabil) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Modifikator-Bits (CREAT/EXCL/TRUNC/APPEND) sind jeweils einzelne gesetzte Bits und
paarweise disjunkt — verifiziert durch `law_modifier_flags_pairwise_disjoint` in `core-tests/io/file/property_test.vr`.

---

## Gepufferte Ein-/Ausgabe {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // Standardkapazität 8192
BufReader.with_capacity(capacity: Int, R)           // auf MIN=64 geklemmt
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // Standardkapazität 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // gepufferte Byte-Anzahl
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // leert bei '\n'

// Hilfsfunktionen
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` liest bis EOF und schließt jeden Schreibvorgang ab, bevor der nächste Block gelesen wird.
Es gibt die Anzahl der kopierten Bytes zurück. `read_all` gibt die Bytes in Quellreihenfolge
zurück. Beide Hilfsfunktionen wiederholen unterbrochene Lesevorgänge, und das Standard-`write_all`
wiederholt unterbrochene Schreibvorgänge. Ein Reader oder Writer, der eine negative Anzahl
oder mehr Bytes als das übergebene Slice meldet, verursacht `InvalidData`. Ein Schreibvorgang von null Bytes,
während noch Bytes verbleiben, verursacht `WriteZero`.

Nach einem kurzen Schreibvorgang gefolgt von einem Fehler behält `BufWriter` das ungeschriebene
Suffix. Ein erneutes `flush()` setzt bei dessen erstem Byte fort. Wenn `into_inner()`
einen `IntoInnerError` zurückgibt, stellt dessen Methode `into_inner()` den gepufferten Writer wieder her.

`LineWriter.write()` gibt die Anzahl der akzeptierten Eingabe-Bytes zurück. Wenn ein
`flush` fehlschlägt, nachdem es einen Teil einer Zeile akzeptiert hat, melden der nächste Schreibvorgang, ein explizites `flush`
oder `into_inner()` den Fehler. Wiederholen Sie ab der gemeldeten Byte-Anzahl.

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` ist der kanonische Alias für `BufferCursor<T>` in `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Für Cursor<List<Byte>>: implementiert Read + Write + Seek + BufRead.
```

Bei einer eigenen Byte-Liste oder einem ausgeliehenen Byte-Slice gibt das Lesen an oder hinter dem Ende null zurück und behält die Cursor-Position sowie die Ziel-Bytes bei. Eine negative Leseposition liefert `InvalidInput`. Bei einer eigenen Liste gibt `fill_buf()` am EOF ein leeres Slice zurück, und `consume(n)` rückt um höchstens die Anzahl der verfügbaren Bytes vor.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // Aufrufer schließt
FdReader.from_owned_fd(fd: Int) -> FdReader         // Drop schließt
r.raw_fd() -> Int

// Implementiert Read. Übergibt an verum_fd_read_chunk der Laufzeit,
// das EINTR-Wiederholungen intern berücksichtigt.
```

### Idiomatische Zeilenverarbeitung {#idiomatic-line-processing-post-io-1}

> **Bekannte Einschränkung — nur Interpreter:** Unter AOT-Kompilierung
> stürzt `BufReader.read_until` bei der ersten Zeile ab, weil seine interne
> Schleife über `available.iter().enumerate()` die Referenzkonvention des
> inneren Iterators durch den generischen Adapter verliert. Zeilenweises
> Lesen über `BufReader.lines()` ist daher auf den Interpreter beschränkt;
> `read_to_string` und `write` funktionieren auf beiden Stufen.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Result.Ok(count)
}
```

---

## Standard-Streams {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Sperren (Marker-Wrapper — bieten keine wechselseitige Ausschließung):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Ausgabe-Funktionen (frei, ohne IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Lese-Hilfsfunktionen {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // Zeilenumbruch entfernt
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path und PathBuf {#path-and-pathbuf}

`Path` ist ein unveränderlicher Verum-Wert, der einen `Text` hält; `PathBuf` ist sein
veränderliches Gegenstück. Beide sind gültiges UTF-8.

### Konstruktion {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspektion {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: beginnt mit /  ; Windows: Laufwerksbuchstabe oder UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // Alias für is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name ohne Erweiterung
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // komponentenweise
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // greift auf Dateisystem zu
p.is_file() -> Bool / p.is_dir() -> Bool           // verwenden Sie fs.is_symlink(&p) für Symlinks
```

### Veränderung (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // hängt mit Trennzeichen an
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // gibt false zurück, wenn an der Wurzel
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows-Laufwerksbuchstabe (z. B. "C:") oder UNC
    | RootDir                   // führendes "/" oder "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some für Prefix/Normal, None für den Rest
c.to_text() -> Text             // RootDir → "/", CurDir → ".", usw.
```

`PathBuf.as_path()` gibt einen eigenen `Path` zurück. Der Aufrufer kann ihn behalten, nachdem
der Puffer den Gültigkeitsbereich verlässt. Eine Änderung des Puffers lässt den zurückgegebenen
Pfadtext unberührt.

### Kanonisierung {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // lexikalische "." / ".."-Auflösung, kein Dateisystemzugriff
fs.canonicalize(&path) -> IoResult<PathBuf>   // löst Symlinks auf (greift auf Datenträger zu)
```

Lexikalische Normalisierung bewahrt die UTF-8-Bytes jeder gewöhnlichen Pfadkomponente. Sie entfernt `.` und hebt für jedes `..` eine vorangehende Komponente auf. Ein absoluter Pfad stoppt an seiner Wurzel. Ein relativer Pfad behält führende `..`-Komponenten bei, und ein leeres Ergebnis wird zu `.`. Unter Unix ist ein Backslash ein gewöhnliches Dateinamenzeichen. Windows-Pfade verwenden Laufwerks- oder UNC-Präfixe und akzeptieren beide Trennzeichen zwischen Komponenten.

### Konstanten {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Dateisystemoperationen {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // folgt symbolischen Links
fs.symlink_metadata(&path) -> IoResult<Metadata>     // folgt keinen Symlinks
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // wie mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // muss leer sein
fs.remove_dir_all(&path) -> IoResult<()>            // rekursiv
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // gibt kopierte Bytes zurück
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // Iterator über DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // rekursiv

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Importieren Sie `read_dir` aus `core.io.fs`, `core.io` oder `core.io.prelude` unter Linux,
macOS und Windows. Unter FreeBSD ist der Iterator nicht verfügbar. Die Windows-Implementierung
verwendet Wide-Paths und lehnt fehlerhafte UTF-16-Namen ab.
Verzeichnisdurchlauf und Link-Auflösung unter Windows verfügen über keine
End-to-End-Validierung.

Ein toter Link besitzt eigene Metadaten. Der Aufruf von `symlink_metadata` darauf
gibt einen Wert mit gesetztem `is_symlink()` zurück. Der Aufruf von `metadata` liefert den
Fehler aus dem Nachschlagen seines fehlenden Ziels.


### `Metadata` {#metadata}

```verum
m.len() -> Int
m.is_file() / m.is_dir() / m.is_symlink() -> Bool
m.file_type() -> FileType
m.permissions() -> Permissions
m.modified_secs() -> Int
m.accessed_secs() -> Int
m.created_secs() -> Int
m.is_readonly() -> Bool
```

### `FileType` {#filetype}

```verum
type FileType is
    | File
    | Dir
    | Symlink
    | Unknown;
```

| Methode | Rückgabewert |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Hinweis:** Das 4-variantige `FileType` fasst die 8 POSIX-Typen zusammen
> (Block-/Zeichengerät/FIFO/Socket fallen unter Unknown). Konsumenten,
> die den vollständigen Satz benötigen, müssen die Dateimodus-Bits der Plattform über
> ihre Low-Level-Stat-Schnittstelle prüfen. Die POSIX-Tests `S_IS*` beschreiben Bit-Klassifikationen;
> sie erfordern selbst kein Linken von libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // bitweise mit PERM_MASK (0o7777) maskiert
p.readonly() -> Bool                     // Eigentümer-Schreibbit (S_IWUSR) nicht gesetzt
p.set_readonly(readonly: Bool)
```

> **Hinweis:** Unter `@cfg(unix)` definiert; es wird kein Windows-Gegenstück bereitgestellt.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Rekursiver Verzeichnisdurchlauf liefert `IoResult<DirEntry>`.

---

## Prozesse {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // normal mit Code 0 beendet
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0, falls nicht durch Signal beendet
es.code() -> Int                 // WEXITSTATUS, nur sinnvoll bei is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // Fluent-Builder
type Child is { ... };
```

### Command {#command}

```verum
Command.new(program: Text) -> Command

c.arg(arg: Text) -> &mut Command
c.args(args: &[Text]) -> &mut Command
c.env(key: Text, val: Text) -> &mut Command
c.current_dir(dir: Text) -> &mut Command
c.stdout(cfg: Stdio) -> &mut Command
c.stderr(cfg: Stdio) -> &mut Command
c.stdin(cfg: Stdio) -> &mut Command

c.output() -> Result<Output, Text>
c.status() -> Result<ExitStatus, Text>
c.spawn() -> Result<Child, Text>
```

> **Bekannte Einschränkung:** `Command`-Methoden und `run` geben `Result<_, Text>` statt
> `IoResult<_>` zurück, wodurch die strukturierten `IoErrorKind`-Werte verloren
> gehen, die der Rest von `core.io` trägt.

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.try_wait() -> Result<Maybe<ExitStatus>, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin()
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL / TerminateProcess
child.terminate() -> Result<(), Text>      // SIGTERM / TerminateProcess
child.wait_with_output() -> Result<Output, Text>
```

### Komfortfunktion run {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## I/O-Engine (`core.io.engine`) {#i-o-engine-core-io-engine}

Plattformnatives asynchrones I/O-Multiplexing über `kqueue` (macOS/BSD), `epoll`
(Linux) oder IOCP (Windows), gepaart mit Low-Level-Socket-Konfiguration
(`Socket`) und Engine-gestützten asynchronen Socket-Operationen (`AsyncSocket`).
Wird intern von `core.net.*` und dem nicht-blockierenden I/O-Routing-Pfad
verwendet.

### `IoEngine` und `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // auf [default, MAX_CAPACITY] begrenzt

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 blockierend, 0 nicht-blockierend
e.is_ready(fd: Int, event: IoEvent) -> Bool         // nicht-verbrauchende Bereitschaftsprüfung
e.take_ready(fd: Int, event: IoEvent) -> Bool       // verbrauchende Bereitschaftsprüfung
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — Hilfsmethoden für Socket-Optionen {#socket-socket-option-helpers}

Statische Methoden auf einem Unit-Namensraum, die rohe Socket-Option-Intrinsics
auf einem Dateideskriptor kapseln:

| Methode | Signatur | Verhalten |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Aktiviert den nicht-blockierenden Modus auf `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Stellt den blockierenden Modus auf `fd` wieder her. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Aktiviert `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Aktiviert `TCP_NODELAY` (deaktiviert den Nagle-Algorithmus). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Aktiviert `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Liest einen anstehenden Socket-Fehler (`SO_ERROR`). |

### `AsyncSocket` — Engine-gestützte Socket-Operationen {#asyncsocket-engine-backed-socket-operations}

Kapselt ein geteiltes `IoEngine`-Handle, um bereitschaftsgesteuerte Accept-,
Read- und Write-Operationen mit Nanosekunden-Timeouts auszuführen (`-1` blockiert
unbegrenzt, `0` ist nicht-blockierend; ungültige Handles, Deskriptoren, Puffer
oder negative Timeouts geben `-1` zurück, während ein Lese- oder Schreibvorgang
der Länge null `0` liefert):

| Methode | Signatur | Verhalten |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Bindet Socket-Operationen an `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Wartet auf eine eingehende Verbindung auf `listen_fd`; liefert den akzeptierten `fd` oder `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Wartet auf Lesebereitschaft und liest bis zu `len` Bytes in die Rohpufferadresse `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Wartet auf Schreibbereitschaft und schreibt bis zu `len` Bytes ab der Rohpufferadresse `buf`. |

---

## Hilfstypen (in `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // immer 0 Bytes; implementiert Read und AsyncRead
type ByteRepeat is { byte: Byte };   // liefert endlos das angegebene Byte; implementiert Read, AsyncRead und byte(&self) -> Byte
type Sink is ();                     // Writer, der jede Eingabe verwirft; implementiert Write und AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` und `ByteRepeat` implementieren `AsyncRead` (und `Sink` implementiert `AsyncWrite`) in `core.async.io_protocols`, sodass sie direkt an `read_async`, `write_async` und `flush_async` übergeben werden können. `ByteRepeat.byte(&self) -> Byte` liest das konfigurierte Byte, ohne das private Feld offenzulegen.

Das speicherinterne `Cursor<T>` ist kanonisch in `core.io.buffer` als
`public type Cursor<T> is BufferCursor<T>;` definiert (aus `core.io.buffer`
einbinden).

### Adapter-Reader {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // zuerst T vollständig, dann U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteratoren {#iterators}

Jeder I/O-Iterator in `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` und `PathIter` —
implementiert sowohl `Iterator` als auch `IntoIterator`, sodass jeder direkt in
einer `for`-Schleife durchlaufen werden kann (`for anc in path.ancestors() { ... }`,
`for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Bekannte Einschränkungen {#open-defects}

In `core.io` gelten die folgenden Einschränkungen:

| Bereich | Einschränkung |
|---|---|
| Protokoll-Methodendispatsch | Überdeckung durch unqualifizierte Namen kann `Read`/`Write`/`Seek`/`BufRead`-Methoden auf in `protocols.vr` definierten Adaptern (`EmptyReader`, `Sink`) fehlleiten. |
| `Path.file_name` | Abschließende Pfadtrennzeichen erfordern besondere Sorgfalt an Zeichen-/Byte-Grenzen. |
| Standard-Stream-Locks | `Stdin.lock`, `Stdout.lock` und `Stderr.lock` fungieren als Marker-Wrapper ohne wechselseitige Ausschließung. |
| `FileType` | Stellt vier Varianten (`File`, `Dir`, `Symlink`, `Unknown`) statt spezieller POSIX-Dateitypen (Geräte, FIFO, Sockets) bereit. |
| `Command` / `Output` | `Command.{spawn, output, status}` und `run` geben `Result<_, Text>` statt `IoResult<T>` zurück, und `Output.stdout`/`stderr` liefern `Text` statt Rohbytes (die Felder `stdout_bytes`/`stderr_bytes` halten die Rohbytes). |
| `ExitStatus` (Windows) | Speichert den rohen Windows-Prozess-Exit-Code direkt (`is_exited()` ist stets `true`; `is_signaled()` ist stets `false`, `signal()` ist `0`). |
| `IoEngine` | Plattformübergreifendes asynchrones I/O-Multiplexing (`io_uring` / `kqueue` / IOCP) bleibt teilweise. |

:::caution{title="Laufzeitabdeckung für Windows-File-I/O"}

`core/io/file.vr` bindet Windows-Dateioperationen (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`
und `truncate`) über `core.sys.windows.kernel32` und `core.sys.common` ein,
und `core/io/fs.vr` bindet Windows-Operationen für Verzeichnisse,
Metadaten, Löschen, Umbenennen, Hardlinks, Kanonisierung, aktuelles
Verzeichnis und `ReadDir` ein. Die End-to-End-Laufzeitkonformität für
`File` und `fs` läuft derzeit jedoch auf **Linux und macOS**; die
Windows-Laufzeitausführung bleibt auf CI-Runnern unverifiziert.

:::

---

## Querverweise {#cross-references}

- **[net](/de/docs/stdlib/net)** — TCP-/UDP-Sockets implementieren `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/de/docs/stdlib/async)** — der Executor, der asynchrones I/O antreibt.
- **[text](/de/docs/stdlib/text)** — Parsen / Formatieren von Text, der aus Dateien gelesen wurde.
- **[sys](/de/docs/stdlib/sys)** — V-LLSI-Syscalls, die `fs.*` zugrunde liegen.
