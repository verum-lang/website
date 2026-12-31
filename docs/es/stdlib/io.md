---
sidebar_position: 1
title: io
description: "Archivos, rutas, stdio, procesos, protocolos Read/Write, E/S con búfer."
status: partial
status_detail: "La conformidad del intérprete cubre las rutas de solo datos y construcción en todos los submódulos de E/S. La lectura, escritura y búsqueda en Reader, Writer, Cursor y File siguen limitadas por el despacho de métodos sensible al ámbito de mount. La E/S en vivo y la ejecución de procesos requieren cobertura de pruebas con fixtures independientes."
status_defects:
  - area: "E/S: protocolos"
    summary: "El despacho por defecto de adaptadores Read/Write y las regresiones de alias de Cursor pasan bajo el intérprete; la paridad nativa de Nivel 1 sigue pendiente de verificación completa"
  - area: "E/S: archivos"
    summary: "Las llamadas al sistema File de Windows enlazan envoltorios de kernel32/common a nivel de código fuente; la ejecución nativa en tiempo de ejecución en ejecutores de Windows sigue sin verificarse"
  - area: "E/S: sistema de archivos"
    summary: "FileType expone 4 variantes (File, Dir, Symlink, Unknown) en lugar de todos los tipos de archivo especiales de POSIX"
  - area: "E/S: procesos"
    summary: "Command.{spawn,output,status} devuelven Result<_, Text> en lugar de IoResult<T>; Output.stdout devuelve Text en lugar de bytes sin procesar"
  - area: "E/S: motor"
    summary: "El sondeo de E/S asíncrona mediante IoEngine.poll sigue siendo parcial entre plataformas"
locale: "es"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/es/docs/stdlib/io"
---

# `core.io` — Archivos, rutas, flujos y procesos {#core-io-files-paths-streams-processes}

E/S de archivos, manipulación de rutas, flujos estándar, procesos hijo,
flujos con búfer y la familia de protocolos `Read`/`Write`/`Seek`/`BufRead`.
`core.io` se ubica en **Ring 2 (`data`)**; los protocolos de E/S asíncrona
(`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) residen en
[`core.async.io_protocols`](/es/docs/stdlib/async) (Ring 3).

### Preludio (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` reexporta:

- **Errores:** `IoError`, `IoResult`
- **Protocolos síncronos:** `Read`, `Write`, `BufRead` (`AsyncRead` y `AsyncWrite` residen en `core.async.io_protocols`, no en `core.io.prelude`)
- **Tipos:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Funciones:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` y (en Linux, macOS y Windows) `read_dir`

En el nivel paraguas de `core.io`, `core.io.copy` es el auxiliar de copia de
flujos procedente de `core.io.buffer` (use `core.io.fs.copy` para copias de
archivo a archivo), y `Cursor<T>` se monta desde `core.io.buffer`.

## Cómo elegir una abstracción de E/S {#choosing-an-io-abstraction}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Flujos genéricos de bytes o líneas y clasificación estructurada de errores de E/S | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Abrir, crear, leer o escribir archivos del SO con indicadores explícitos | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Reducir la sobrecarga de llamadas al sistema o posicionarse dentro de búferes de bytes en memoria | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Manipular rutas, recorrer directorios e inspeccionar permisos y metadatos | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Flujos estándar de consola o lanzamiento de procesos hijo externos del SO | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Flujos asíncronos no bloqueantes o multiplexación de eventos de plataforma (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/es/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Inicio rápido {#quick-start}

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

## Recetas habituales de E/S {#common-io-recipes}

| Tarea | API | Módulo |
|---|---|---|
| Leer o escribir un archivo completo | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Usar búfer para lecturas o escrituras pequeñas repetidas | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Búfer de bytes en memoria con posicionamiento | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Construir e inspeccionar rutas del sistema de archivos | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Recorrer directorios e inspeccionar metadatos | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Iniciar un proceso hijo | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| E/S de flujos asíncronos no bloqueantes | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Estado de los submódulos {#submodule-status}

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `protocols.vr` | **parcial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — están cubiertos `IoErrorKind` (20 variantes), `StreamError`, `SeekFrom`, la asignación de `errno` de POSIX y `IoResult`; algunos despachos de métodos de protocolo siguen limitados por el sombreado de nombres simples. |
| `buffer.vr` | **parcial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — constantes de capacidad de búfer (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) y construcción de `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **parcial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — superficie inmutable de `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), variantes de `Component`, y construcción y mutación `push` de `PathBuf`. |
| `stdio.vr` | **parcial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — funciones de fábrica (`stdin`/`stdout`/`stderr`), envoltorios de bloqueo y `print`/`println`/`eprint`/`eprintln`; los envoltorios de bloqueo actúan como manejadores marcadores sin exclusión mutua. |
| `file.vr` | **parcial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — constantes `O_*`, constructor fluido `OpenOptions`, fábrica `File.options` y enlaces de llamadas al sistema multiplataforma para Linux/macOS/Windows (las pruebas en tiempo de ejecución se ejecutan actualmente en anfitriones POSIX). |
| `fs.vr` | **parcial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 variantes), conversión de ida y vuelta de modo `Permissions`, y operaciones de directorios, metadatos y `ReadDir` en POSIX y Windows. |
| `process.vr` | **parcial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 variantes), `ExitStatus` sobre la codificación `waitpid` de POSIX y constructor fluido `Command`. |
| `core.async.io_protocols` | **parcial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — construcción de futuros de lectura, escritura y vaciado, junto con el sondeo de `WriteFuture<W>.await` propio sobre estado pendiente, progreso parcial, búferes vacíos, `WriteZero` y errores de E/S. |
| `engine.vr` | **parcial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — constantes de capacidad y leyes de banderas `Read`/`Write`/`ReadWrite` de `IoEvent`. |
| `mod.vr` | **parcial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` para `StreamError` y alcanzabilidad de `IoErrorKind` / `SeekFrom` / `IoResult` / `print` a través de `core.io.*`. |

| Archivo fuente | Contenido |
|---|---|
| `protocols.vr` | Protocolos `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 variantes), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (y bloqueos); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variantes: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variantes: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operaciones de sistema de archivos (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variantes: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplexor por plataforma (kqueue / epoll / IOCP) |

---

## Tipos de error {#error-types}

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
    | Other;             // comodín general (lleva campo opcional message)

type IoResult<T> is Result<T, StreamError>;

// Alias público: IoError == StreamError. Ambos nombres aceptan el mismo valor.
type IoError is StreamError;
```

### Constructores {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // códigos estables en POSIX fijados
StreamError.from_errno(errno: Int) -> StreamError            // alias de from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // a partir de un error del SO de la plataforma
```

### Accesores {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Tabla errno estable en POSIX {#posix-stable-errno-table}

Estos códigos producen un `IoErrorKind` idéntico en todas las plataformas:

| errno | código | tipo |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Los códigos fuera de esta tabla se despachan mediante `io_error_kind_from_os_code`,
que está controlada por `@cfg` por plataforma — Linux y macOS se solapan de
formas numéricamente conflictivas (p. ej., EAGAIN=11 en Linux colisiona con EDEADLK=11 en
macOS), por lo que una sola tabla compartida clasificaría mal en silencio. Consulta
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) para ver el despachador completo por plataforma.

---

## Protocolos Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // predeterminado
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // predeterminado; reintenta EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // predeterminado
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Un lector encadenado posee ambos lectores de entrada. Una lectura en un destino vacío
devuelve cero sin llamar a ninguno de los dos lectores. Si el primer lector devuelve un
error, la siguiente lectura no vacía lo reintenta. Una vez que ese lector devuelve cero para un destino
no vacío, todos los datos posteriores provienen del segundo lector.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // predeterminado; reintenta EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // predeterminado
}
```

Un escritor puede actualizar su propio estado durante `write` o `flush`. El préstamo del
escritor termina cuando el método retorna. Una implementación con búfer posee los
bytes que necesita después de la llamada.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // predeterminado
    fn rewind(&mut self) -> IoResult<()>;                             // predeterminado
    fn stream_len(&mut self) -> IoResult<Int>;                        // predeterminado
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // predeterminado
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` añade bytes a la lista proporcionada e incluye el primer
delimitador coincidente. Devuelve el número de bytes añadidos. Cualquier byte
posterior al delimitador permanece disponible para la siguiente lectura. Al final de la entrada
devuelve cero cuando no ha añadido bytes.

### Variantes asíncronas {#async-variants}

```verum
// core/async/io_protocols.vr — los protocolos se basan en POLL. Son lo que
// tú IMPLEMENTAS, y ninguno de sus métodos es una `async fn`.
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

Usa `read_async(reader, input)`, `write_async(writer, bytes)` y
`flush_async(writer)` para crear futuros. Esperar (`await`) a `write_async(writer, bytes)`
devuelve el recuento total de bytes o el error de E/S del escritor.

Cada llamada a `poll_write` entrega al escritor una lista propia que contiene los
bytes no escritos. El escritor puede conservar esa lista. Cuando devuelve
`Poll.Pending`, informa progreso cero. El siguiente sondeo reintenta la misma ventana.
Cuando el escritor informa un recuento parcial positivo, el futuro despierta la tarea
y envía el sufijo restante en su siguiente sondeo. Una entrada vacía se completa
con cero. Para una entrada no vacía, un recuento cero produce `WriteZero`. Un recuento
negativo o mayor que la ventana ofrecida produce `InvalidData`.

Esperar con `.await` un `WriteFuture<W>` propio — como `WriteFuture<TcpStream>.await` —
resuelve su resultado `IoResult<Int>` directamente a través de alias de tipos genéricos
y renombrados al compilar contra el archivo incrustado de la biblioteca estándar. Los
futuros que toman prestado un flujo o búfer local en lugar de poseer su escritor y búfer
son rechazados por la comprobación de préstamos (`E312`).

:::caution{title="Los nombres de conveniencia están en los tipos concretos, no en los protocolos"}

`AsyncRead`, `AsyncWrite` y `AsyncBufRead` son protocolos basados en sondeo;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` y `AsyncLines` no existen en esos
protocolos. Los métodos asíncronos de conveniencia residen en tipos concretos:

| Operación | Método | Tipo |
|---|---|---|
| Leer la siguiente línea de forma asíncrona | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Leer los bytes restantes de forma asíncrona | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Escribir todos los bytes de forma asíncrona | `write_all(&[Byte])` | `AsyncFile` |
| Leer el texto UTF-8 restante de forma asíncrona | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` devuelve `Maybe<Text>` con `Maybe.None` como señal de EOF,
en lugar de un recuento de bytes donde `0` señala EOF. Escribe un bucle explícito
para iterar líneas de forma asíncrona.

`AsyncFile` y `BufReader<FdReader>.next_line_async` ejecutan E/S de archivos
síncrona en el hilo de sondeo («síncrono bajo asíncrono»).

:::

`AsyncFile` envuelve operaciones síncronas de `File` en el hilo de sondeo; el
enrutamiento directo de disponibilidad mediante `io_uring` / `kqueue` / IOCP a
través de `core.io.engine.IoEngine.poll` sigue siendo parcial.

---

## Operaciones con archivos {#file-operations}

### Apertura {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // solo lectura
File.create(path: &Text) -> IoResult<File>          // truncar/crear para escritura
File.create_new(path: &Text) -> IoResult<File>      // falla si ya existe

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // falla si ya existe
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Métodos de File {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implementa Read, Write, Seek, Drop, Clone
```

### Auxiliares de conveniencia (a nivel de archivo) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

El módulo paraguas de nivel superior `core.io` reexporta `file.read` como
`read_file` y `file.write` como `write_file` para que los nombres de función
simples no sombreen los métodos de protocolo `Read.read` o `Write.write`.

`core.io.file.read_async(&path).await` devuelve la secuencia completa de bytes,
incluida una lista vacía para un archivo vacío. Abrir un archivo inexistente produce un
error de E/S cuyo tipo es `IoErrorKind.NotFound`.

`AsyncFile` posee su descriptor. Al salir del ámbito se cierra. `get_ref()` y
`get_mut()` toman prestado el `File` subyacente. `into_inner()` consume el envoltorio
y transfiere el descriptor abierto al `File` devuelto.

### Constantes de banderas de apertura (estables en POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Cada bit modificador (CREAT/EXCL/TRUNC/APPEND) tiene un único bit activo y es
disjunto por pares — verificado por `law_modifier_flags_pairwise_disjoint` en `core-tests/io/file/property_test.vr`.

---

## E/S con búfer {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // cap. predeterminada 8192
BufReader.with_capacity(capacity: Int, R)           // acotada a MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // cap. predeterminada 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // recuento de bytes en búfer
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // vacía al recibir '\n'

// Auxiliares
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` lee hasta EOF y completa cada escritura antes de leer el siguiente bloque.
Devuelve el número de bytes copiados. `read_all` devuelve los bytes en orden de
origen. Ambos auxiliares reintentan las lecturas interrumpidas, y el `write_all` predeterminado
reintenta las escrituras interrumpidas. Un lector o escritor que informe un recuento negativo
o más bytes que su slice proporcionado provoca `InvalidData`. Una escritura de cero
mientras quedan bytes provoca `WriteZero`.

Tras una escritura corta seguida de un error, `BufWriter` conserva el sufijo no
escrito. Reintentar `flush()` reanuda en su primer byte. Si `into_inner()`
devuelve un `IntoInnerError`, su método `into_inner()` recupera el escritor con búfer.

`LineWriter.write()` devuelve el número de bytes de entrada que aceptó. Si un
vaciado falla tras aceptar parte de una línea, la siguiente escritura, un vaciado explícito
o `into_inner()` informa del error. Reintenta desde el recuento de bytes notificado.

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` es el alias canónico de `BufferCursor<T>` en `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Para Cursor<List<Byte>>: implementa Read + Write + Seek + BufRead.
```

Para una lista de bytes propia o un slice de bytes prestado, leer en el final o más allá devuelve cero y conserva la posición del cursor y los bytes de destino. Una posición de lectura negativa devuelve `InvalidInput`. Para una lista propia, `fill_buf()` devuelve un slice vacío en EOF y `consume(n)` avanza como máximo el número de bytes disponibles.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // el llamador cierra
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop cierra
r.raw_fd() -> Int

// Implementa Read. Enlaza con verum_fd_read_chunk del runtime,
// que respeta los reintentos de EINTR internamente.
```

### Procesamiento idiomático de líneas {#idiomatic-line-processing-post-io-1}

> **Limitación conocida — solo intérprete:** Bajo compilación AOT,
> `BufReader.read_until` falla en la primera línea porque su bucle interno
> `available.iter().enumerate()` pierde la convención de referencia del
> iterador interno a través del adaptador genérico. Por tanto, la lectura
> orientada a líneas mediante `BufReader.lines()` es solo para el intérprete;
> `read_to_string` y `write` funcionan en ambos niveles.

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


## Flujos estándar {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Bloqueo (envoltorios marcadores — no proporcionan exclusión mutua):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Funciones de impresión (libres, sin IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Auxiliares de lectura {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // sin el salto de línea final
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path y PathBuf {#path-and-pathbuf}

`Path` es un valor inmutable de Verum que contiene un `Text`; `PathBuf` es su
contraparte mutable. Ambos son UTF-8 válidos.

### Construcción {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspección {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: empieza por / ; Windows: letra de unidad o UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias de is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name sin extensión
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // por componentes
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // consulta al sistema de archivos
p.is_file() -> Bool / p.is_dir() -> Bool           // use fs.is_symlink(&p) para enlaces simbólicos
```

### Mutación (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // añade con separador
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // devuelve false si está en la raíz
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Letra de unidad de Windows (p. ej. "C:") o UNC
    | RootDir                   // "/" o "\\" inicial
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some para Prefix/Normal, None para el resto
c.to_text() -> Text             // RootDir → "/", CurDir → ".", etc.
```

`PathBuf.as_path()` devuelve un `Path` propio. El llamador puede conservarlo después de que
el búfer salga de ámbito. Modificar el búfer deja intacto el texto de la
ruta devuelta.

### Canonicalización {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // resolución léxica "." / "..", sin acceso al sistema de archivos
fs.canonicalize(&path) -> IoResult<PathBuf>   // resuelve enlaces simbólicos (accede al disco)
```

La normalización léxica conserva los bytes UTF-8 de cada componente ordinario de la ruta. Elimina `.` y cancela un componente precedente por cada `..`. Una ruta absoluta se detiene en su raíz. Una ruta relativa conserva los componentes `..` iniciales, y un resultado vacío se convierte en `.`. En Unix, una barra invertida es un carácter ordinario de nombre de archivo. Las rutas de Windows usan prefijos de unidad o UNC y aceptan cualquiera de los dos separadores entre componentes.

### Constantes {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Operaciones del sistema de archivos {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // sigue enlaces simbólicos
fs.symlink_metadata(&path) -> IoResult<Metadata>     // no sigue enlaces simbólicos
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // como mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // debe estar vacío
fs.remove_dir_all(&path) -> IoResult<()>            // recursivo
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // devuelve bytes copiados
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iterador de DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // recursivo

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Importa `read_dir` desde `core.io.fs`, `core.io` o `core.io.prelude` en Linux,
macOS y Windows. En FreeBSD el iterador no está disponible. La implementación de Windows
usa rutas anchas y rechaza nombres UTF-16 mal formados.
El recorrido de directorios y la resolución de enlaces en Windows carecen de
validación de extremo a extremo.

Un enlace colgante tiene sus propios metadatos. Llamar a `symlink_metadata` sobre él
devuelve un valor con `is_symlink()` activo. Llamar a `metadata` devuelve el
error procedente de buscar su destino inexistente.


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

| Método | Devuelve |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Nota:** El `FileType` de 4 variantes colapsa los 8 tipos de POSIX
> (dispositivo de bloques / caracteres / fifo / socket quedan en Unknown). Los consumidores
> que necesiten el conjunto completo deben inspeccionar los bits de modo de archivo de la plataforma mediante
> su interfaz stat de bajo nivel. Las pruebas `S_IS*` de POSIX describen clasificaciones
> de bits; no requieren por sí mismas enlazar libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // enmascarado bit a bit con PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit de escritura del propietario (S_IWUSR) desactivado
p.set_readonly(readonly: Bool)
```

> **Nota:** Definido bajo `@cfg(unix)`; no se proporciona equivalente en Windows.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

El recorrido recursivo de directorios produce `IoResult<DirEntry>`.

---

## Procesos {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // terminó normalmente con código 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 si no terminó por señal
es.code() -> Int                 // WEXITSTATUS, solo significativo si is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // constructor fluido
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

> **Limitación conocida:** Los métodos de `Command` y `run` devuelven
> `Result<_, Text>` en lugar de `IoResult<_>`, lo que descarta los valores
> estructurados de `IoErrorKind` que transporta el resto de `core.io`.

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

### Auxiliar run {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Motor de E/S (`core.io.engine`) {#i-o-engine-core-io-engine}

Multiplexado de E/S asíncrona nativa de plataforma mediante `kqueue` (macOS/BSD),
`epoll` (Linux) o IOCP (Windows), emparejado con configuración de sockets de bajo
nivel (`Socket`) y operaciones de socket asíncronas respaldadas por el motor
(`AsyncSocket`). Usado internamente por `core.net.*` y por la ruta de
enrutamiento de E/S no bloqueante.

### `IoEngine` e `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // acotado a [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 bloqueante, 0 no bloqueante
e.is_ready(fd: Int, event: IoEvent) -> Bool         // sondeo de disponibilidad sin consumo
e.take_ready(fd: Int, event: IoEvent) -> Bool       // sondeo de disponibilidad con consumo
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — auxiliares de opciones de socket {#socket-socket-option-helpers}

Métodos estáticos en espacio de nombres unitario que envuelven intrínsecos sin procesar de opciones de socket sobre un descriptor de archivo:

| Método | Signatura | Comportamiento |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Activa el modo no bloqueante en `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Restaura el modo bloqueante en `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Activa `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Activa `TCP_NODELAY` (desactiva el algoritmo de Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Activa `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Lee el error de socket pendiente (`SO_ERROR`). |

### `AsyncSocket` — operaciones de socket respaldadas por el motor {#asyncsocket-engine-backed-socket-operations}

Envuelve un manejador `IoEngine` compartido para realizar operaciones `accept`, `read` y `write` guiadas por disponibilidad con tiempos de espera en nanosegundos (`-1` bloquea indefinidamente, `0` no bloquea; manejadores, descriptores o búferes inválidos o tiempos de espera negativos devuelven `-1`, mientras que una lectura o escritura de longitud cero devuelve `0`):

| Método | Signatura | Comportamiento |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Vincula las operaciones de socket a `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Espera una conexión entrante en `listen_fd`; devuelve el fd aceptado o `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Espera legibilidad y lee hasta `len` bytes en la dirección de búfer sin procesar `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Espera capacidad de escritura y escribe hasta `len` bytes desde la dirección de búfer sin procesar `buf`. |

---

## Tipos utilitarios (en `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // siempre 0 bytes; implementa Read y AsyncRead
type ByteRepeat is { byte: Byte };   // devuelve indefinidamente el byte dado; implementa Read, AsyncRead y byte(&self) -> Byte
type Sink is ();                     // escritor que descarta toda entrada; implementa Write y AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` y `ByteRepeat` implementan `AsyncRead` (y `Sink` implementa `AsyncWrite`) en `core.async.io_protocols`, por lo que pueden pasarse directamente a `read_async`, `write_async` y `flush_async`. `ByteRepeat.byte(&self) -> Byte` lee el byte configurado sin exponer el campo privado.

El tipo `Cursor<T>` en memoria está definido canónicamente en `core.io.buffer`
como `public type Cursor<T> is BufferCursor<T>;` (se monta desde `core.io.buffer`).

### Lectores adaptadores {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // primero T completo, luego U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteradores {#iterators}

Todos los iteradores de E/S en `core.io` —`BytesIter<R>`, `LinesIter<R>`,
`SplitIter<R>`, `StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components`
y `PathIter`— implementan tanto `Iterator` como `IntoIterator`, por lo que cada
uno puede recorrerse directamente en un bucle `for`
(`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Limitaciones conocidas {#open-defects}

Se aplican las siguientes limitaciones en `core.io`:

| Área | Limitación |
|---|---|
| Despacho de métodos de protocolos | El sombreado de nombres simples puede despachar erróneamente los métodos `Read`/`Write`/`Seek`/`BufRead` en adaptadores definidos en `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Los separadores de ruta finales requieren un manejo cuidadoso en los límites de caracteres y bytes. |
| Bloqueos de flujos estándar | `Stdin.lock`, `Stdout.lock` y `Stderr.lock` actúan como envoltorios marcadores sin exclusión mutua. |
| `FileType` | Expone cuatro variantes (`File`, `Dir`, `Symlink`, `Unknown`) en lugar de los tipos especiales POSIX (dispositivos, FIFO, sockets). |
| `Command` / `Output` | `Command.{spawn, output, status}` y `run` devuelven `Result<_, Text>` en lugar de `IoResult<T>`, y `Output.stdout`/`stderr` devuelven `Text` en lugar de bytes sin procesar (los campos `stdout_bytes`/`stderr_bytes` contienen los bytes sin procesar). |
| `ExitStatus` (Windows) | Almacena directamente el código de salida sin procesar del proceso de Windows (`is_exited()` es siempre `true`; `is_signaled()` es siempre `false`, `signal()` es `0`). |
| `IoEngine` | El multiplexado de E/S asíncrona multiplataforma (`io_uring` / `kqueue` / IOCP) sigue siendo parcial. |

:::caution{title="Cobertura en tiempo de ejecución de la E/S de File en Windows"}

`core/io/file.vr` enlaza las operaciones de archivos de Windows
(`windows_open_file`, `windows_close_file`, `read_descriptor`,
`write_descriptor`, `windows_seek_file`, `windows_duplicate_file`,
`file_size`, `full_fsync` y `truncate`) a través de
`core.sys.windows.kernel32` y `core.sys.common`, y `core/io/fs.vr` enlaza
operaciones de directorios, metadatos, borrado, renombrado, enlaces duros,
canonización, directorio actual y `ReadDir` en Windows. Sin embargo, la
conformidad en tiempo de ejecución de extremo a extremo en vivo para `File` y
`fs` se ejecuta actualmente en **Linux y macOS**; la ejecución en tiempo de
ejecución en Windows sigue sin verificarse en los ejecutores de CI.

:::

---

## Referencias cruzadas {#cross-references}

- **[net](/es/docs/stdlib/net)** — los sockets TCP/UDP implementan `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/es/docs/stdlib/async)** — el ejecutor que impulsa la E/S asíncrona.
- **[text](/es/docs/stdlib/text)** — análisis / formateo de texto leído desde archivos.
- **[sys](/es/docs/stdlib/sys)** — llamadas al sistema V-LLSI subyacentes a `fs.*`.
