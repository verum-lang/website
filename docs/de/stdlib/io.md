---
sidebar_position: 1
title: io
description: "Dateien, Pfade, Stdio, Prozesse, Read-/Write-Protokolle, gepufferte Ein-/Ausgabe."
status: partial
status_detail: "Die Interpreter-Konformität deckt reine Daten- und Konstruktionspfade über die I/O-Submodule hinweg ab. Read, Write und Seek auf Reader, Writer, Cursor und File bleiben durch die Mount-Scope-abhängige Methodendispatsch-Auflösung eingeschränkt. Live-I/O und Prozessausführung erfordern eine eigene Fixture-Abdeckung."
status_defects:
  - area: "io.protocols"
    summary: "Sink.write / EmptyReader.read / Cursor.read dispatchen fälschlich an sys_read/sys_write (Überdeckung durch unqualifizierten Namen)"
  - area: "io.protocols"
    summary: "Cursor<T> doppelt definiert (protocols.vr + Alias in buffer.vr)"
  - area: "io.protocols"
    summary: "Der `?`-Operator auf IoResult<T> verliert StreamError.kind bei der Err-Weitergabe"
  - area: "io.path"
    summary: "Text-Gleichheitsabweichung bei PathBuf.push über verschachteltes Struct-Feld (chirurgischer Fix für Länge gelandet; eq-Abweichung besteht fort)"
  - area: "io.file"
    summary: "Live-I/O erfordert Temp-Dir-/Fixture-Harness"
  - area: "io.fs"
    summary: "FileType hat nur 4 Varianten (gegenüber 8 in POSIX) — Block-/Zeichengerät/FIFO/Socket nicht verfügbar"
  - area: "io.process"
    summary: "Command.{spawn,output,status} geben Result<_,Text> statt IoResult<T> zurück; Output.stdout liefert Text statt Bytes"
  - area: "io.engine"
    summary: "IoEngine.new/destroy benötigt Sandbox-Test-Harness; echtes asynchrones I/O über engine.poll noch in Planung"
locale: "de"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/de/docs/stdlib/io"
---

# `core.io` — Dateien, Pfade, Streams, Prozesse {#core-io-files-paths-streams-processes}

Datei-I/O, Pfadmanipulation, Standard-Streams, Prozesse sowie die
Protokollfamilie `Read`/`Write`/`Seek`/`BufRead`. Sowohl synchrone als auch asynchrone
Varianten werden bereitgestellt.

## Submodul-Status {#submodule-status}

| Modul | Status | Konformitätssuite |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — über 60 Tests fixieren das 20-variantige IoErrorKind, StreamError, SeekFrom, die POSIX-stabile errno-Tabelle und IoResult. 11 mit @ignore markiert wegen Methoden-Dispatch auf Reader/Writer/Cursor (#io-1). |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — Konstanten (DEFAULT_BUF_CAPACITY=8192, MIN_BUF_CAPACITY=64) + Konstruktion von FdReader, BufferCursor, BufReader, BufWriter. 7 mit @ignore markiert auf der Methodenoberfläche (#io-1). |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — über 40 Tests fixieren die unveränderliche Oberfläche von Path (parent, file_name, file_stem, extension, starts_with, ends_with, strip_prefix), das 5-variantige Component und die Konstruktion von PathBuf. Die veränderliche Oberfläche von PathBuf (push/pop/set_extension) ist teilweise durch #io-4 blockiert. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — Factory-Funktionen (stdin/stdout/stderr), Lock-Konstruktion, print/println/eprint/eprintln (live, ohne Panic). Read-/Write-Methoden durch #io-1 blockiert. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — O_*-Konstanten (POSIX-stabile Werte), Fluent-Builder OpenOptions, Factory File.options. Datei-I/O durch #io-1 + #io-8 (Temp-Dir-Harness) blockiert. |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — 4-variantiges FileType + Prädikate, Modus-Roundtrip für Permissions. Live-Dateisystemoperationen durch #io-1 + #io-8 blockiert. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — 3-variantiges Stdio, ExitStatus über POSIX-waitpid-Kodierung, Fluent-Builder Command. Live-Spawn durch #io-1 + #io-8 blockiert. |
| `async_protocols.vr` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Konstruktion von Read-, Write- und Flush-Futures. Write-Polling deckt Pending, Teilfortschritt, Abschluss und I/O-Fehler ab. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — Kapazitätskonstanten + Flag-Gesetze für IoEvent Read/Write/ReadWrite. Engine-Lebenszyklus durch #io-16 (Sandbox-Test-Harness) blockiert. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — Alias IoError = StreamError verifiziert; Erreichbarkeit von IoErrorKind / SeekFrom / IoResult / print-Funktionen über `core.io.*`. |

| Quelldatei | Inhalt |
|---|---|
| `protocols.vr` | Protokolle `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 Varianten), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Cursor<T>`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `async_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (und Locks); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 Varianten: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 Varianten: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; Dateisystemoperationen (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (Alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 Varianten: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; plattformspezifischer Multiplexer (kqueue / epoll / IOCP) |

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
noch nicht geschriebenen Bytes. Der Writer kann diese Liste behalten. Wenn er
`Poll.Pending` zurückgibt, meldet er keinen Fortschritt. Der nächste Poll versucht dasselbe Fenster erneut.
Wenn der Writer eine positive Teilanzahl meldet, weckt das Future den Task
und sendet beim nächsten Poll das verbleibende Suffix. Eine leere Eingabe schließt
mit null ab. Bei nicht-leerer Eingabe führt eine Anzahl von null zu `WriteZero`. Eine negative
Anzahl oder eine Anzahl größer als das angebotene Fenster führt zu `InvalidData`.

:::caution{title="Die Komfort-Namen liegen auf den TYPEN, nicht auf den Protokollen"}

`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async` und `lines_async` kommen nirgendwo in `core/` vor, und dieser
Block hat früher alle fünf als Protokollmethoden deklariert. Drei andere Seiten
wurden dagegen geschrieben; wenn Sie also
`reader.read_line_async(&mut line).await` von dieser Website kopiert haben, stammt es genau
daher.

Die FÄHIGKEITEN existieren — unter anderen Namen, auf konkreten Typen:

| was Sie wollten | was aufzurufen ist | auf |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Beachten Sie die FORMENÄNDERUNG in der ersten Zeile: `next_line_async` liefert
`Maybe<Text>` — `Maybe.None` steht für EOF — während das fiktive
`read_line_async` eine Byte-Anzahl lieferte und `0` EOF bedeutete. Code, der
Name für Name übersetzt wird, läuft in eine Endlosschleife.

`lines_async` und der Typ `AsyncLines` haben kein Gegenstück: Schreiben Sie die
Schleife selbst. Und die asynchronen Methoden von `AsyncFile` sind heute Sync-under-Async
(`next_line_async` ist buchstäblich `self.next_line()`), was derselbe
Vorbehalt ist wie im Absatz unten.

:::

Die aktuelle Implementierung für asynchrones I/O führt synchrones I/O auf einem Worker-Thread aus
(„Sync-under-Async“) — echtes `io_uring`- / `kqueue`- / IOCP-Routing über
`core.io.engine.IoEngine.poll` steht auf der Roadmap (Task #io-15).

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

// Implementiert Read, Write, Seek, AsyncRead, AsyncWrite
```

### Komfort-Hilfsfunktionen (auf Dateiebene) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```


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
paarweise disjunkt — verifiziert durch `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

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
bw.buffer_len() -> Int                              // aktuell gepuffert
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
// `Cursor<T>` ist ein Alias für `BufferCursor<T>` (siehe offener Defekt §1 — Alias-Kollision mit protocols.vr Cursor).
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

### Idiomatische Zeilenverarbeitung (nach #io-1) {#idiomatic-line-processing-post-io-1}

> **Offener Defekt — dieses Muster stürzt unter AOT ab.** Geprüft
> an `docs/by-example/19-file-io`: Der Interpreter gibt jede Zeile aus und
> das AOT-Binary schreibt und liest die Datei korrekt, stürzt dann aber in
> `BufReader.read_until` bei der ersten Iteration mit einem Speicherzugriffsfehler ab. Die Fehleradresse IST
> das Datum selbst — eine Datei, die mit `line one…` beginnt, stürzt bei `0x6c` (`'l'`) ab, eine
> mit `Zebra…` bei `0x5a` (`'Z'`), beide Male bei derselben Instruktion — die
> Schleife dereferenziert also den Element-WERT dort, wo sie eine Referenz erwartet.
> Die Ursache liegt eine Schicht tiefer: `read_until` durchläuft
> `available.iter().enumerate()`, und ein generischer Iterator-Adapter löscht die Information darüber,
> welche Referenzkonvention sein innerer Erzeuger verwendet hat. Bis das behoben ist,
> funktioniert zeilenweises Lesen nur im Interpreter; `read_to_string` und `write` sind auf beiden
> Stufen nicht betroffen.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Ok(count)
}
```

---

## Standard-Streams {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Sperren (derzeit ein No-Op-Marker — keine echte wechselseitige Ausschließung, siehe Task #io-7):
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
Path.from_str(s: &str) -> Path                     // rohes String-Literal

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **Offener Defekt** (#io-4): `PathBuf.push` einer relativen Komponente weist
> nach der Verkettung von Trennzeichen+Suffix eine Text-Gleichheitsabweichung auf. Der
> Byte-Inhalt ist korrekt (Länge 15 für `/home/user` + `docs`), aber der
> direkte Vergleich `Text.eq` zwischen der per `push` gebauten Form und der als Literal gebauten
> Form schlägt fehl — wahrscheinlich eine Text-Invariante (Small-String-Inline-Zustand oder
> Hash-Cache), die über die `push`/`push_str`-Kette beim Zugriff auf ein verschachteltes
> Struct-Feld nicht erhalten bleibt. Ein chirurgischer Fix für die Länge ist gelandet (war 28 →
> jetzt 15); die Gleichheitsabweichung ist in
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr) dokumentiert.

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
Verzeichnisdurchlauf und Link-Auflösung müssen unter Windows noch getestet werden.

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **Hinweis** (#io-10): Das 4-variantige FileType fasst die 8 POSIX-Typen zusammen
> (Block-/Zeichengerät/FIFO/Socket fallen unter Unknown). Konsumenten,
> die den vollständigen Satz benötigen, müssen die Dateimodus-Bits der Plattform über
> ihre Low-Level-Stat-Schnittstelle prüfen. Die POSIX-Tests `S_IS*` beschreiben Bit-Klassifikationen;
> sie erfordern selbst kein Linken von libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // bitweise mit PERM_MASK maskiert
p.readonly() -> Bool                     // keine Schreib-Bits gesetzt
p.set_readonly(readonly: Bool)
```

> **Hinweis** (#io-11): Noch kein Windows-Gegenstück.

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

type Output is { ... };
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

> **Offener Defekt** (#io-13): `Command` gibt `Result<_, Text>` zurück und nicht
> `IoResult<_>` — dadurch gehen strukturierte `IoErrorKind`-Informationen verloren, die der
> Rest von `core.io` trägt. Migration auf `IoResult<T>` in einer zukünftigen
> Version.

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin() -> &mut Self
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL
child.terminate() -> Result<(), Text>      // SIGTERM
```

### Komfortfunktion run {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## I/O-Engine (asynchroner Multiplexer) {#i-o-engine-async-multiplexer}

Plattformnatives asynchrones I/O über `kqueue` (macOS/BSD), `epoll` (Linux)
oder IOCP (Windows). Wird intern von `core.net.*` und dem langfristigen
Pfad für asynchrones I/O-Routing verwendet.

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine

IoEvent.Read() -> IoEvent           // flags = 1
IoEvent.Write() -> IoEvent          // flags = 2
IoEvent.ReadWrite() -> IoEvent      // flags = 3 = Read | Write

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int
e.is_ready(fd: Int, event: IoEvent) -> Bool
e.take_ready(fd: Int, event: IoEvent) -> Bool
e.destroy()
e.is_valid() -> Bool
```

---

## Hilfstypen (in `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // immer 0 Bytes
type ByteRepeat is { byte: Byte };   // liefert endlos das angegebene Byte
type Sink is ();                     // Writer, der jede Eingabe verwirft
type Cursor<T> is { inner: T, pos: Int };  // Read/Write/Seek im Speicher

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **Offener Defekt** (#io-2): `Cursor<T>` ist auch in `buffer.vr`
> über den Alias `Cursor<T> = BufferCursor<T>` definiert. Die First-Wins-Auflösung
> an der Mount-Stelle wählt stillschweigend eine Definition gegenüber der anderen.
> Taktische Abhilfe: direkt über einen konkreten Pfad importieren.

### Adapter-Reader {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // zuerst T vollständig, dann U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteratoren {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Offene Defekte {#open-defects}

Die folgenden Defektklassen werden in `core-tests/io/<sub>/audit.md` verfolgt:

| Tag | Titel | Umfang |
|---|---|---|
| #io-1 | Mount-Scope-abhängiges `lookup_function` für Methodendispatsch | VBC-Codegen 3–5 Tage; blockiert Read/Write/Seek/BufRead-Methodendispatsch auf Typen aus protocols.vr |
| #io-2 | `Cursor<T>` zwischen protocols.vr und buffer.vr deduplizieren | Stdlib-Refactoring 0,5 Tage nach #io-1 |
| #io-4 | Text-Gleichheitsabweichung bei `PathBuf.push` über verschachteltes Struct-Feld | partieller chirurgischer Fix gelandet; tiefere VBC-Codegen-Arbeit 2–3 Tage |
| #io-5 | `Path.file_name`-Gefahr bei abschließendem Trennzeichen (Char/Byte) | Stdlib 0,5 Tage |
| #io-7 | Echtes exklusives Sperren für `Stdin.lock` / `Stdout.lock` / `Stderr.lock` | Stdlib 1–2 Tage |
| #io-8 | Temp-Dir-/Fixture-Harness in core-tests | Infrastruktur 1 Tag |
| #io-9 | Windows-Open-Flag-Abbildung (`O_BINARY` usw.) | Stdlib 0,5 Tage |
| #io-10 | Über POSIX-8-Typen-Erweiterung für FileType entscheiden | API-Design |
| #io-11 | Permissions-Implementierung für Windows | Stdlib 1–2 Tage |
| #io-12 | Rohe Akzessoren `Output.stdout_bytes` / `stderr_bytes` | Stdlib 0,5 Tage |
| #io-13 | `Command.{spawn,output,status}` auf `IoResult<T>` migrieren | Stdlib 1 Tag |
| #io-14 | Vollständiger 32-Bit-Windows-Exit-Code in `ExitStatus` | Stdlib 0,5 Tage |
| #io-15 | Echtes asynchrones I/O über io_uring / kqueue / IOCP | core.io.engine 1–2 Wochen |
| #io-16 | Sandbox-Test-Harness für `IoEngine` | Infrastruktur 1 Tag |

:::danger{title="Windows-Datei-I/O ist nicht implementiert"}

Die beiden Windows-Zeilen oben (#io-9 Open-Flag-Abbildung, #io-11 Permissions)
lesen sich wie der Feinschliff an einer funktionierenden Portierung. Das sind sie nicht. **Es existiert
überhaupt keine Windows-Dateischicht**, und die Zahl lässt sich leicht überprüfen:
`core/sys/windows/kernel32.vr` deklariert insgesamt **drei** `public fn safe_*`-Wrapper,
von denen genau einer — `safe_close` — eine Dateioperation ist. `open`, `read`,
`write`, `lseek`, `fstat`, `fsync`, `ftruncate` und `dup` haben keinen aufrufbaren Wrapper,
und weder `core/io/file.vr` noch `core/io/fs.vr` können sie einbinden. Der
`@cfg(target_os = "windows")`-Mount-Block von `file.vr` bindet `safe_close`, `Stat` und
die Flag-Konstanten, und sonst nichts. Derjenige von `fs.vr` bindet genau einen Namen,
`GetFileAttributesW` — eine rohe Extern-Deklaration ohne Rumpf — und
ruft sie dann niemals auf; damit besteht die gesamte Windows-Dateisystemoberfläche aus einem Mount
einer einzigen Funktion, die nichts erreicht.

Alles auf dieser Seite, das Dateien, Verzeichnisse und Pfade beschreibt, gilt daher
für **Linux und macOS**. Pfad-Parsing — `Path`, `PathBuf`, `Prefix`,
`MAIN_SEPARATOR` — ist reine Textmanipulation und funktioniert tatsächlich überall,
weshalb die obigen Windows-Schreibweisen real sind. Das Öffnen einer Datei ist es nicht.

Dies wird hier ausdrücklich festgehalten, statt es aus der Lückentabelle ableiten zu lassen,
denn wer auf Basis der Schätzung „0,5 Tage“ bei #io-9 für Windows ausliefert,
wird es zur Laufzeit erfahren.

:::

---

## Querverweise {#cross-references}

- **[net](/de/docs/stdlib/net)** — TCP-/UDP-Sockets implementieren `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/de/docs/stdlib/async)** — der Executor, der asynchrones I/O antreibt.
- **[text](/de/docs/stdlib/text)** — Parsen / Formatieren von Text, der aus Dateien gelesen wurde.
- **[sys](/de/docs/stdlib/sys)** — V-LLSI-Syscalls, die `fs.*` zugrunde liegen.
