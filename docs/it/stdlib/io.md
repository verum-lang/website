---
sidebar_position: 1
title: io
description: "File, percorsi, stdio, processi, protocolli Read/Write, I/O bufferizzato."
status: partial
status_detail: "La conformità dell'interprete copre i percorsi solo-dati e di costruzione nei sottomoduli di I/O. Le operazioni di lettura, scrittura e posizionamento su Reader, Writer, Cursor e File restano limitate dal dispatch dei metodi sensibile all'ambito di mount. L'I/O dal vivo e l'esecuzione dei processi richiedono una copertura separata tramite fixture."
status_defects:
  - area: "io.protocols"
    summary: "Il dispatch predefinito degli adattatori Read/Write e le regressioni degli alias Cursor passano sotto l'interprete; la parità nativa di Livello 1 rimane in attesa di verifica completa"
  - area: "io.file"
    summary: "Le syscall Windows di File collegano i wrapper kernel32/common a livello sorgente; l'esecuzione nativa a runtime sui runner Windows rimane non verificata"
  - area: "io.fs"
    summary: "FileType espone 4 varianti (File, Dir, Symlink, Unknown) anziché tutti i tipi di file speciali POSIX"
  - area: "io.process"
    summary: "Command.{spawn,output,status} restituiscono Result<_, Text> anziché IoResult<T>; Output.stdout restituisce Text anziché byte grezzi"
  - area: "io.engine"
    summary: "Il polling di I/O asincrono tramite IoEngine.poll rimane parziale tra le piattaforme"
locale: "it"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/it/docs/stdlib/io"
---

# `core.io` — File, percorsi, stream, processi {#core-io-files-paths-streams-processes}

I/O su file, manipolazione dei percorsi, stream standard, processi figli,
stream bufferizzati e la famiglia di protocolli `Read`/`Write`/`Seek`/`BufRead`.
`core.io` risiede nel **Ring 2 (`data`)**; i protocolli di I/O asincrono
(`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) risiedono in
[`core.async.io_protocols`](/it/docs/stdlib/async) (Ring 3).

### Preludio (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` riesporta:

- **Errori:** `IoError`, `IoResult`
- **Protocolli sincroni:** `Read`, `Write`, `BufRead` (`AsyncRead` e `AsyncWrite` risiedono in `core.async.io_protocols`, non in `core.io.prelude`)
- **Tipi:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Funzioni:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` e (su Linux, macOS e Windows) `read_dir`

A livello di modulo ombrello `core.io`, `core.io.copy` è l'helper per la copia di
stream da `core.io.buffer` (usa `core.io.fs.copy` per la copia da file a file) e
`Cursor<T>` è montato da `core.io.buffer`.

## Scegliere un'astrazione di I/O {#choosing-an-io-abstraction}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Stream generici di byte o righe e classificazione strutturata degli errori di I/O | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Aprire, creare, leggere o scrivere file del sistema operativo con flag espliciti | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Ridurre l'overhead delle syscall o effettuare seek all'interno di buffer di byte in memoria | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Manipolare percorsi, attraversare directory e ispezionare permessi/metadati | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Stream standard della console o avvio di processi figli esterni del sistema operativo | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Stream asincroni non bloccanti o multiplexing degli eventi di piattaforma (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/it/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Avvio rapido {#quick-start}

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

## Ricette I/O comuni {#common-io-recipes}

| Attività | API | Modulo |
|---|---|---|
| Leggere o scrivere un intero file | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Bufferizzare letture/scritture brevi ripetute | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Buffer di byte in memoria con seek | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Costruire e ispezionare percorsi del filesystem | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Scorrere directory e ispezionare metadati | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Avviare un processo figlio | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| I/O asincrono non bloccante su stream | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Stato dei sottomoduli {#submodule-status}

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 varianti), `StreamError`, `SeekFrom`, mappatura errno POSIX e `IoResult` sono coperti; alcuni dispatch di metodi di protocollo restano limitati dallo shadowing con nomi non qualificati. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — costanti di capacità del buffer (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) e costruzione di `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — superficie immutabile di `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), varianti `Component`, costruzione di `PathBuf` e mutazione con `push`. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — funzioni factory (`stdin`/`stdout`/`stderr`), wrapper di lock e `print`/`println`/`eprint`/`eprintln`; i wrapper di lock agiscono come handle marcatori senza mutua esclusione. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — costanti `O_*`, builder fluente `OpenOptions`, factory `File.options` e binding di syscall multipiattaforma Linux/macOS/Windows (i test di runtime vengono attualmente eseguiti su host POSIX). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 varianti), round-trip dei modi `Permissions` e operazioni su directory/metadati/`ReadDir` per POSIX e Windows. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 varianti), `ExitStatus` sulla codifica `waitpid` POSIX e builder fluente `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — costruzione di future di lettura, scrittura e flush, più polling di `WriteFuture<W>.await` con proprietà tra stato pending, avanzamento parziale, buffer vuoti, `WriteZero` ed errori di I/O. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — costanti di capacità e leggi sui flag `Read`/`Write`/`ReadWrite` di `IoEvent`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` per `StreamError` e raggiungibilità di `IoErrorKind` / `SeekFrom` / `IoResult` / `print` attraverso `core.io.*`. |

| File sorgente | Contenuto |
|---|---|
| `protocols.vr` | Protocolli `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 varianti), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (e relativi lock); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 varianti: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 varianti: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operazioni su filesystem (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 varianti: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplexer per piattaforma (kqueue / epoll / IOCP) |

---

## Tipi di errore {#error-types}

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
    | Other;             // generico (può includere un campo message opzionale)

type IoResult<T> is Result<T, StreamError>;

// Alias pubblico: IoError == StreamError. Entrambi i nomi accettano lo stesso valore.
type IoError is StreamError;
```

### Costruttori {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // codici stabili POSIX fissati
StreamError.from_errno(errno: Int) -> StreamError            // alias per from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // da un errore OS della piattaforma
```

### Accessor {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Tabella errno stabile POSIX {#posix-stable-errno-table}

Questi codici producono un `IoErrorKind` identico su ogni piattaforma:

| errno | codice | kind |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

I codici al di fuori di questa tabella vengono smistati tramite `io_error_kind_from_os_code`,
che è controllata da `@cfg` per ciascuna piattaforma — Linux e macOS si sovrappongono in
modi numericamente conflittuali (ad es. EAGAIN=11 su Linux collide con EDEADLK=11 su
macOS), quindi un'unica tabella condivisa classificherebbe erroneamente in modo silenzioso. Vedi
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) per il dispatcher completo per piattaforma.

---

## Protocolli Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // predefinito
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // predefinito; ritenta su EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // predefinito
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Un lettore concatenato possiede entrambi i lettori di input. Una lettura in una
destinazione vuota restituisce zero senza chiamare nessuno dei due lettori. Se
il primo lettore restituisce un errore, la successiva lettura non vuota lo ritenta.
Una volta che tale lettore restituisce zero per una destinazione non vuota,
tutti i dati successivi provengono dal secondo lettore.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // predefinito; ritenta su EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // predefinito
}
```

Uno scrittore può aggiornare il proprio stato interno durante `write` o `flush`. Il prestito
dello scrittore termina al rientro del metodo. Un'implementazione con buffering possiede i
byte di cui ha bisogno dopo la chiamata.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // predefinito
    fn rewind(&mut self) -> IoResult<()>;                             // predefinito
    fn stream_len(&mut self) -> IoResult<Int>;                        // predefinito
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // predefinito
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` accoda i byte alla lista fornita e include il primo
delimitatore corrispondente. Restituisce il numero di byte accodati. Eventuali byte
dopo il delimitatore restano disponibili per la lettura successiva. Alla fine dell'input
restituisce zero quando non ha accodato alcun byte.

### Varianti asincrone {#async-variants}

```verum
// core/async/io_protocols.vr — i protocolli sono basati su POLL. Sono ciò che
// IMPLEMENTI, e nessuno dei loro metodi è un `async fn`.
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

Usa `read_async(reader, input)`, `write_async(writer, bytes)` e
`flush_async(writer)` per creare future. L'await di `write_async(writer, bytes)`
restituisce il conteggio totale dei byte oppure l'errore di I/O dello scrittore.

Ogni chiamata a `poll_write` consegna allo scrittore una lista posseduta contenente i
byte non ancora scritti. Lo scrittore può trattenere tale lista. Quando restituisce
`Poll.Pending`, segnala avanzamento nullo. Il poll successivo ritenta la stessa finestra.
Quando lo scrittore segnala un conteggio parziale positivo, la future risveglia il task
e invia il suffisso rimanente al poll successivo. Un input vuoto si completa
con zero. Per input non vuoti, un conteggio nullo produce `WriteZero`. Un conteggio
negativo o maggiore della finestra offerta produce `InvalidData`.

Attendere un `WriteFuture<W>` posseduto — come `WriteFuture<TcpStream>.await` —
risolve direttamente il suo output `IoResult<Int>` attraverso alias di tipo generici e
rinominati quando compilato rispetto all'archivio incorporato della libreria standard. Le
future che prendono in prestito uno stream o un buffer locale invece di possedere il proprio
scrittore e buffer vengono rifiutate dal controllo dei prestiti (`E312`).

:::caution{title="I nomi di comodità risiedono sui tipi concreti, non sui protocolli"}

`AsyncRead`, `AsyncWrite` e `AsyncBufRead` sono protocolli basati su poll;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` e `AsyncLines` non esistono su tali
protocolli. I metodi asincroni di comodità risiedono sui tipi concreti:

| Operazione | Metodo | Tipo |
|---|---|---|
| Leggere la riga successiva in modo asincrono | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Leggere i byte rimanenti in modo asincrono | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Scrivere tutti i byte in modo asincrono | `write_all(&[Byte])` | `AsyncFile` |
| Leggere il testo UTF-8 rimanente in modo asincrono | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` restituisce `Maybe<Text>` con `Maybe.None` a segnalare EOF,
anziché un conteggio di byte in cui `0` segnala EOF. Scrivi un ciclo esplicito per
iterare le righe in modo asincrono.

`AsyncFile` e `BufReader<FdReader>.next_line_async` eseguono I/O sincrono
su file sul thread di polling ("sync-under-async").

:::

`AsyncFile` incapsula operazioni sincrone su `File` nel thread di polling; il routing
diretto di readiness `io_uring` / `kqueue` / IOCP attraverso
`core.io.engine.IoEngine.poll` rimane parziale.

---

## Operazioni su file {#file-operations}

### Apertura {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // sola lettura
File.create(path: &Text) -> IoResult<File>          // tronca/crea per scrittura
File.create_new(path: &Text) -> IoResult<File>      // fallisce se esiste

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // fallisce se esiste
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Metodi di File {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implementa Read, Write, Seek, Drop, Clone
```

### Helper di comodità (a livello di file) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Il modulo ombrello di livello superiore `core.io` riesporta `file.read` come `read_file` e
`file.write` come `write_file` affinché i nomi di funzione non qualificati non oscurino i metodi
dei protocolli `Read.read` o `Write.write`.

`core.io.file.read_async(&path).await` restituisce la sequenza completa di byte,
inclusa una lista vuota per un file vuoto. L'apertura di un file mancante produce un
errore di I/O il cui kind è `IoErrorKind.NotFound`.

`AsyncFile` possiede il proprio descrittore. L'uscita dall'ambito lo chiude. `get_ref()` e
`get_mut()` prendono in prestito il `File` sottostante. `into_inner()` consuma il wrapper
e trasferisce il descrittore aperto al `File` restituito.

### Costanti dei flag di apertura (stabili POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

I bit modificatori (CREAT/EXCL/TRUNC/APPEND) sono ciascuno a singolo bit e
a due a due disgiunti — verificato da `law_modifier_flags_pairwise_disjoint` in `core-tests/io/file/property_test.vr`.

---

## I/O bufferizzato {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // capacità predefinita 8192
BufReader.with_capacity(capacity: Int, R)           // limitata al minimo MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // capacità predefinita 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // numero di byte nel buffer
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // svuota su '\n'

// Helper
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` legge fino a EOF e completa ciascuna scrittura prima di leggere il blocco successivo.
Restituisce il numero di byte copiati. `read_all` restituisce i byte nell'ordine
sorgente. Entrambi gli helper ritentano le letture interrotte, e l'implementazione predefinita di `write_all`
ritenta le scritture interrotte. Un lettore o uno scrittore che segnala un conteggio negativo
o più byte rispetto alla slice fornita provoca `InvalidData`. Una scrittura nulla
mentre restano byte provoca `WriteZero`.

Dopo una scrittura parziale seguita da un errore, `BufWriter` conserva il suffisso
non scritto. Ritentare `flush()` riprende dal suo primo byte. Se `into_inner()`
restituisce un `IntoInnerError`, il suo metodo `into_inner()` recupera lo scrittore bufferizzato.

`LineWriter.write()` restituisce il numero di byte di input accettati. Se uno
svuotamento fallisce dopo aver accettato parte di una riga, la scrittura successiva, uno svuotamento esplicito
o `into_inner()` segnalano l'errore. Riprova a partire dal conteggio di byte riportato.

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` è l'alias canonico per `BufferCursor<T>` in `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Per Cursor<List<Byte>>: implementa Read + Write + Seek + BufRead.
```

Per una lista di byte posseduta o una slice di byte presa in prestito, leggere alla fine o oltre restituisce zero e preserva la posizione del cursore e i byte di destinazione. Una posizione di lettura negativa restituisce `InvalidInput`. Per una lista posseduta, `fill_buf()` restituisce una slice vuota a EOF e `consume(n)` avanza al più del numero di byte disponibili.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // chiude il chiamante
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop chiude
r.raw_fd() -> Int

// Implementa Read. Collega a `verum_fd_read_chunk` del runtime
// che rispetta internamente i tentativi ripetuti su EINTR.
```

### Elaborazione idiomatica delle righe {#idiomatic-line-processing-post-io-1}

> **Limitazione nota — solo interprete:** Sotto compilazione AOT,
> `BufReader.read_until` va in fault alla prima riga perché il suo ciclo interno
> `available.iter().enumerate()` perde la convenzione di riferimento dell'iteratore
> interno attraverso l'adattatore generico. La lettura orientata alle righe tramite
> `BufReader.lines()` è quindi solo per l'interprete; `read_to_string` e
> `write` funzionano su entrambi i livelli.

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

## Stream standard {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Locking (wrapper marcatori — non forniscono mutua esclusione):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Funzioni di stampa (libere, senza IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Helper di lettura {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // senza carattere di fine riga
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path e PathBuf {#path-and-pathbuf}

`Path` è un valore Verum immutabile che contiene un `Text`; `PathBuf` è la sua
controparte mutabile. Entrambi sono UTF-8 valido.

### Costruzione {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Ispezione {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: inizia con /  ; Windows: lettera di unità o UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias per is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name senza estensione
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // per singolo componente
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // accede al fs
p.is_file() -> Bool / p.is_dir() -> Bool           // usa fs.is_symlink(&p) per i collegamenti simbolici
```

### Mutazione (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // accoda con separatore
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // restituisce false se alla radice
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Lettera di unità Windows (es. "C:") o UNC
    | RootDir                   // "/" o "\\" iniziale
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some per Prefix/Normal, None per gli altri
c.to_text() -> Text             // RootDir → "/", CurDir → ".", ecc.
```

`PathBuf.as_path()` restituisce un `Path` posseduto. Il chiamante può conservarlo dopo
che il buffer esce dall'ambito. La modifica del buffer lascia intatto il testo del
percorso restituito.

### Canonicalizzazione {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // risoluzione lessicale "." / "..", nessun accesso al fs
fs.canonicalize(&path) -> IoResult<PathBuf>   // risolve i collegamenti simbolici (accede al disco)
```

La normalizzazione lessicale preserva i byte UTF-8 di ciascun componente di percorso ordinario. Rimuove `.` e annulla un componente precedente per ogni `..`. Un percorso assoluto si ferma alla propria radice. Un percorso relativo mantiene i componenti `..` iniziali e un risultato vuoto diventa `.`. Su Unix, la barra rovesciata è un carattere ordinario del nome file. I percorsi Windows usano prefissi di unità o UNC e accettano entrambi i separatori tra i componenti.

### Costanti {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Operazioni sul filesystem {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // segue i collegamenti simbolici
fs.symlink_metadata(&path) -> IoResult<Metadata>     // non segue i collegamenti simbolici
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // come mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // deve essere vuota
fs.remove_dir_all(&path) -> IoResult<()>            // ricorsiva
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // restituisce i byte copiati
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iteratore di DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // ricorsivo

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Importa `read_dir` da `core.io.fs`, `core.io` o `core.io.prelude` su Linux,
macOS e Windows. Su FreeBSD l'iteratore non è disponibile. L'implementazione Windows
usa percorsi wide e rifiuta nomi UTF-16 malformati.
L'attraversamento delle directory e la risoluzione dei collegamenti su Windows non dispongono di validazione end-to-end.

Un collegamento pendente ha i propri metadati. Chiamare `symlink_metadata` su di esso
restituisce un valore con `is_symlink()` impostato. Chiamare `metadata` restituisce
l'errore derivante dalla ricerca della sua destinazione mancante.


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

| Metodo | Restituisce |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Nota:** Il tipo `FileType` a 4 varianti comprime gli 8 tipi di POSIX
> (dispositivo a blocchi / a caratteri / FIFO / socket confluiscono in `Unknown`). I consumatori
> che necessitano dell'insieme completo devono ispezionare i bit di modo del file della piattaforma attraverso
> la sua interfaccia stat a basso livello. I test POSIX `S_IS*` descrivono classificazioni di bit;
> non richiedono di per sé il collegamento a libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // mascherato bit a bit con PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit di scrittura del proprietario (S_IWUSR) non impostato
p.set_readonly(readonly: Bool)
```

> **Nota:** Definito sotto `@cfg(unix)`; non è fornito alcun equivalente Windows.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

L'attraversamento ricorsivo delle directory produce `IoResult<DirEntry>`.

---

## Processi {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // terminato normalmente con codice 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 se non terminato da segnale
es.code() -> Int                 // WEXITSTATUS, significativo solo se is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // builder fluente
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

> **Limitazione nota:** I metodi di `Command` e `run` restituiscono `Result<_, Text>`
> anziché `IoResult<_>`, il che fa perdere i valori strutturati `IoErrorKind`
> trasportati dal resto di `core.io`.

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

### Comodità di esecuzione {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Motore di I/O (`core.io.engine`) {#i-o-engine-core-io-engine}

Multiplexing di I/O asincrono nativo della piattaforma tramite `kqueue` (macOS/BSD),
`epoll` (Linux) o IOCP (Windows), abbinato alla configurazione dei socket a basso livello
(`Socket`) e alle operazioni asincrone su socket supportate dal motore (`AsyncSocket`).
Usato internamente da `core.net.*` e dal percorso di instradamento I/O non bloccante.

### `IoEngine` e `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // limitato a [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 bloccante, 0 non bloccante
e.is_ready(fd: Int, event: IoEvent) -> Bool         // sonda di disponibilità senza consumo
e.take_ready(fd: Int, event: IoEvent) -> Bool       // sonda di disponibilità con consumo
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — helper per le opzioni dei socket {#socket-socket-option-helpers}

Metodi statici su namespace unitario che incapsulano gli intrinseci grezzi delle opzioni di socket su un descrittore di file:

| Metodo | Firma | Comportamento |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Abilita la modalità non bloccante su `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Ripristina la modalità bloccante su `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Abilita `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Abilita `TCP_NODELAY` (disabilita l'algoritmo di Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Abilita `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Legge l'errore di socket in sospeso (`SO_ERROR`). |

### `AsyncSocket` — operazioni su socket supportate dal motore {#asyncsocket-engine-backed-socket-operations}

Incapsula un handle `IoEngine` condiviso per eseguire operazioni guidate dalla disponibilità di accept, read e write con timeout in nanosecondi (`-1` blocca indefinitamente, `0` è non bloccante; handle, descrittori, buffer non validi o timeout negativi restituiscono `-1`, mentre una lettura o scrittura di lunghezza zero restituisce `0`):

| Metodo | Firma | Comportamento |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Associa le operazioni su socket a `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Attende una connessione in ingresso su `listen_fd`; restituisce il descrittore accettato o `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Attende la disponibilità in lettura e legge fino a `len` byte nell'indirizzo del buffer grezzo `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Attende la disponibilità in scrittura e scrive fino a `len` byte dall'indirizzo del buffer grezzo `buf`. |

---

## Tipi di utilità (in `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // sempre 0 byte; implementa Read e AsyncRead
type ByteRepeat is { byte: Byte };   // restituisce all'infinito il byte dato; implementa Read, AsyncRead e byte(&self) -> Byte
type Sink is ();                     // scrittore che scarta tutto l'input; implementa Write e AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` e `ByteRepeat` implementano `AsyncRead` (e `Sink` implementa `AsyncWrite`) in `core.async.io_protocols`, quindi possono essere passati direttamente a `read_async`, `write_async` e `flush_async`. `ByteRepeat.byte(&self) -> Byte` legge il byte configurato senza esporre il campo privato.

Il tipo in memoria `Cursor<T>` è definito canonicamente in `core.io.buffer` come
`public type Cursor<T> is BufferCursor<T>;` (da montare da `core.io.buffer`).

### Lettori adattatori {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // Prima tutto T, poi U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteratori {#iterators}

Ogni iteratore di I/O in `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` e `PathIter` —
implementa sia `Iterator` sia `IntoIterator`, quindi ciascuno può essere usato
direttamente in un ciclo `for` (`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Limitazioni note {#open-defects}

Le seguenti limitazioni si applicano in tutto `core.io`:

| Area | Limitazione |
|---|---|
| Dispatch dei metodi di protocollo | Lo shadowing con nomi non qualificati può instradare erroneamente i metodi `Read`/`Write`/`Seek`/`BufRead` sugli adattatori definiti in `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | I separatori di percorso finali richiedono una gestione accurata ai confini tra caratteri e byte. |
| Lock degli stream standard | `Stdin.lock`, `Stdout.lock` e `Stderr.lock` agiscono come wrapper marcatori senza mutua esclusione. |
| `FileType` | Espone quattro varianti (`File`, `Dir`, `Symlink`, `Unknown`) anziché i tipi di file POSIX per dispositivi/FIFO/socket. |
| `Command` / `Output` | `Command.{spawn, output, status}` e `run` restituiscono `Result<_, Text>` anziché `IoResult<T>`, e `Output.stdout`/`stderr` restituiscono `Text` anziché byte grezzi (i campi `stdout_bytes`/`stderr_bytes` contengono i byte grezzi). |
| `ExitStatus` (Windows) | Memorizza direttamente il codice di uscita grezzo del processo Windows (`is_exited()` è sempre `true`; `is_signaled()` è sempre `false`, `signal()` è `0`). |
| `IoEngine` | Il multiplexing I/O asincrono multipiattaforma (`io_uring` / `kqueue` / IOCP) rimane parziale. |

:::caution{title="Copertura runtime per l'I/O su File su Windows"}

`core/io/file.vr` collega le operazioni Windows sui file (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`
e `truncate`) tramite `core.sys.windows.kernel32` e `core.sys.common`,
mentre `core/io/fs.vr` collega le operazioni Windows per directory, metadati,
eliminazione, rinomina, hard-link, canonicalizzazione, directory corrente e
`ReadDir`. Tuttavia, la conformità runtime end-to-end dal vivo per `File` e
`fs` viene attualmente eseguita su **Linux e macOS**; l'esecuzione runtime su
Windows rimane non verificata sui runner CI.

:::

---

## Riferimenti incrociati {#cross-references}

- **[net](/it/docs/stdlib/net)** — i socket TCP/UDP implementano `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/it/docs/stdlib/async)** — l'esecutore che guida l'I/O asincrono.
- **[text](/it/docs/stdlib/text)** — parsing / formattazione del testo letto dai file.
- **[sys](/it/docs/stdlib/sys)** — syscall V-LLSI sottostanti a `fs.*`.
