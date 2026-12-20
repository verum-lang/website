---
sidebar_position: 1
title: io
description: "Archivos, rutas, stdio, procesos, protocolos Read/Write, E/S con búfer."
status: partial
status_detail: "La conformidad del intérprete cubre las rutas de solo datos y construcción en todos los submódulos de E/S. La lectura, escritura y búsqueda en Reader, Writer, Cursor y File siguen limitadas por el despacho de métodos sensible al ámbito de mount. La E/S en vivo y la ejecución de procesos requieren cobertura de pruebas con fixtures independientes."
status_defects:
  - area: "E/S: protocolos"
    summary: "Sink.write / EmptyReader.read / Cursor.read despachan erróneamente a sys_read/sys_write (sombreado por nombre simple)"
  - area: "E/S: protocolos"
    summary: "Cursor<T> definido dos veces (alias en protocols.vr + buffer.vr)"
  - area: "E/S: protocolos"
    summary: 'El operador `?` sobre IoResult<T> pierde StreamError.kind al propagar Err'
  - area: "E/S: rutas"
    summary: "Desviación de igualdad de Text en PathBuf.push mediante campo de registro anidado (corrección puntual aplicada para la longitud; persiste la desviación de eq)"
  - area: "E/S: archivos"
    summary: "La E/S en vivo requiere un arnés de directorio temporal / fixtures"
  - area: "E/S: sistema de archivos"
    summary: "FileType solo tiene 4 variantes (frente a las 8 de POSIX) — dispositivo de bloques/caracteres/fifo/socket no expuestos"
  - area: "E/S: procesos"
    summary: "Command.{spawn,output,status} devuelven Result<_,Text> en lugar de IoResult<T>; Output.stdout devuelve Text y no bytes"
  - area: "E/S: motor"
    summary: "IoEngine.new/destroy necesita un arnés de pruebas en sandbox; la E/S asíncrona real mediante engine.poll sigue en el plan"
locale: "es"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/es/docs/stdlib/io"
---

# `core.io` — Archivos, rutas, flujos y procesos {#core-io-files-paths-streams-processes}

E/S de archivos, manipulación de rutas, flujos estándar, procesos y la
familia de protocolos `Read`/`Write`/`Seek`/`BufRead`. Se proporcionan variantes
tanto síncronas como asíncronas.

## Estado de los submódulos {#submodule-status}

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `protocols.vr` | **parcial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — más de 60 pruebas fijan IoErrorKind de 20 variantes, StreamError, SeekFrom, tabla errno estable en POSIX, IoResult. 11 con @ignore por despacho de métodos en Reader/Writer/Cursor (#io-1). |
| `buffer.vr` | **parcial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — constantes (DEFAULT_BUF_CAPACITY=8192, MIN_BUF_CAPACITY=64) + construcción de FdReader, BufferCursor, BufReader, BufWriter. 7 con @ignore en superficie de métodos (#io-1). |
| `path.vr` | **parcial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — más de 40 pruebas fijan la superficie inmutable de Path (parent, file_name, file_stem, extension, starts_with, ends_with, strip_prefix), Component de 5 variantes, construcción de PathBuf. Superficie mutable de PathBuf (push/pop/set_extension) parcialmente bloqueada por #io-4. |
| `stdio.vr` | **parcial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — funciones de fábrica (stdin/stdout/stderr), construcción de bloqueos, print/println/eprint/eprintln (en vivo, sin panic). Métodos de lectura/escritura bloqueados por #io-1. |
| `file.vr` | **parcial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — constantes O_* (valores estables en POSIX), constructor fluido OpenOptions, fábrica File.options. E/S de archivos bloqueada por #io-1 + #io-8 (arnés de directorio temporal). |
| `fs.vr` | **parcial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — FileType de 4 variantes + predicados, ida y vuelta de modo Permissions. Operaciones de sistema de archivos en vivo bloqueadas por #io-1 + #io-8. |
| `process.vr` | **parcial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — Stdio de 3 variantes, ExitStatus sobre codificación waitpid de POSIX, constructor fluido Command. Lanzamiento en vivo bloqueado por #io-1 + #io-8. |
| `async_protocols.vr` | **parcial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — construcción de futuros de lectura, escritura y vaciado. El sondeo de escritura cubre estado pendiente, progreso parcial, finalización y errores de E/S. |
| `engine.vr` | **parcial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — constantes de capacidad + leyes de banderas Read/Write/ReadWrite de IoEvent. Ciclo de vida del motor bloqueado por #io-16 (arnés de pruebas en sandbox). |
| `mod.vr` | **parcial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias IoError = StreamError verificado; alcanzabilidad de IoErrorKind / SeekFrom / IoResult / función print a través de `core.io.*`. |

| Archivo fuente | Contenido |
|---|---|
| `protocols.vr` | Protocolos `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 variantes), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Cursor<T>`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `async_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (y bloqueos); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variantes: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variantes: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operaciones de sistema de archivos (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variantes: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplexor por plataforma (kqueue / epoll / IOCP) |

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

:::caution{title="Los nombres de conveniencia están en los TIPOS, no en los protocolos"}

`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async` y `lines_async` no aparecen en ninguna parte de `core/`, y este
bloque solía declarar los cinco como métodos de protocolo. Otras tres páginas
se escribieron tomando esto como referencia, así que si copiaste
`reader.read_line_async(&mut line).await` de este sitio, de ahí
provenía.

Las CAPACIDADES existen — con otros nombres, sobre tipos concretos:

| lo que querías | qué llamar | en |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Observa el cambio de FORMA en la primera fila: `next_line_async` responde
`Maybe<Text>` — `Maybe.None` es EOF — mientras que el ficticio
`read_line_async` respondía un recuento de bytes y `0` significaba EOF. El código
traducido nombre por nombre quedará en un bucle infinito.

`lines_async` y el tipo `AsyncLines` no tienen equivalente: escribe el
bucle. Y los métodos asíncronos de `AsyncFile` son hoy síncronos bajo asíncrono
(`next_line_async` es literalmente `self.next_line()`), lo cual es la misma
advertencia que en el párrafo siguiente.

:::

La implementación actual de E/S asíncrona ejecuta E/S síncrona en un hilo de trabajo
(«síncrono bajo asíncrono») — el enrutamiento real de `io_uring` / `kqueue` / IOCP a través de
`core.io.engine.IoEngine.poll` está en la hoja de ruta (tarea #io-15).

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

// Implementa Read, Write, Seek, AsyncRead, AsyncWrite
```

### Auxiliares de conveniencia (a nivel de archivo) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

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
disjunto por pares — verificado por `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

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
bw.buffer_len() -> Int                              // actualmente en búfer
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
// `Cursor<T>` es un alias de `BufferCursor<T>` (véase defecto abierto §1 — colisión de alias con Cursor de protocols.vr).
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

### Procesamiento idiomático de líneas (post-#io-1) {#idiomatic-line-processing-post-io-1}

> **Defecto abierto — este patrón falla bajo AOT.** Comprobado
> en `docs/by-example/19-file-io`: el intérprete imprime cada línea y
> el binario AOT escribe y lee el archivo correctamente, luego falla dentro de
> `BufReader.read_until` en la primera iteración. La dirección del fallo ES
> el dato — un archivo que empieza por `line one…` falla en `0x6c` (`'l'`), uno
> que empieza por `Zebra…` en `0x5a` (`'Z'`), la misma instrucción ambas veces — por lo que
> el bucle desreferencia el VALOR del elemento donde espera una referencia.
> La causa está una capa más abajo: `read_until` recorre
> `available.iter().enumerate()`, y un adaptador genérico de iterador borra
> qué convención de referencia utilizó su productor interno. Hasta que eso se resuelva,
> la lectura orientada a líneas es solo para el intérprete; `read_to_string` y `write` no se ven afectados en ninguno de los dos
> niveles.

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


## Flujos estándar {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Bloqueo (actualmente un marcador sin efecto — sin exclusión mutua real, véase la tarea #io-7):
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
Path.from_str(s: &str) -> Path                     // literal de cadena cruda

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **Defecto abierto** (#io-4): `PathBuf.push` de un componente relativo tiene
> una desviación de igualdad de `Text` tras la concatenación de separador+sufijo. El
> contenido en bytes es correcto (longitud 15 para `/home/user` + `docs`), pero
> `Text.eq` directo entre la forma construida con push y la forma construida con literal
> falla — probablemente un invariante de `Text` (estado de cadena pequeña en línea o
> caché de hash) que no se preserva a través de la cadena push/push_str mediante acceso
> a campo de registro anidado. Se aplicó una corrección puntual para la longitud (era 28 →
> ahora 15); la desviación de igualdad queda fijada en
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr).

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
El recorrido de directorios y la resolución de enlaces aún necesitan pruebas en Windows.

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **Nota** (#io-10): El `FileType` de 4 variantes colapsa los 8 tipos de POSIX
> (dispositivo de bloques / caracteres / fifo / socket quedan en Unknown). Los consumidores
> que necesiten el conjunto completo deben inspeccionar los bits de modo de archivo de la plataforma mediante
> su interfaz stat de bajo nivel. Las pruebas `S_IS*` de POSIX describen clasificaciones
> de bits; no requieren por sí mismas enlazar libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // enmascarado bit a bit con PERM_MASK
p.readonly() -> Bool                     // sin bits de escritura activos
p.set_readonly(readonly: Bool)
```

> **Nota** (#io-11): Todavía no hay equivalente en Windows.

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

type Output is { ... };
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

> **Defecto abierto** (#io-13): `Command` devuelve `Result<_, Text>` y no
> `IoResult<_>` — descarta la información estructurada de `IoErrorKind` que
> transporta el resto de `core.io`. Se migrará a `IoResult<T>` en una versión
> futura.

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

### Auxiliar run {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## Motor de E/S (multiplexor asíncrono) {#i-o-engine-async-multiplexer}

E/S asíncrona nativa de plataforma mediante `kqueue` (macOS/BSD), `epoll` (Linux)
o IOCP (Windows). Usada internamente por `core.net.*` y por la ruta de
enrutamiento de E/S asíncrona a largo plazo.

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

## Tipos utilitarios (en `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // siempre 0 bytes
type ByteRepeat is { byte: Byte };   // devuelve indefinidamente el byte dado
type Sink is ();                     // escritor que descarta toda entrada
type Cursor<T> is { inner: T, pos: Int };  // Read/Write/Seek en memoria

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **Defecto abierto** (#io-2): `Cursor<T>` también se define en `buffer.vr`
> mediante el alias `Cursor<T> = BufferCursor<T>`. La resolución por primera coincidencia
> en el punto de `mount` elige silenciosamente una definición sobre la otra.
> Solución táctica: importar directamente desde una ruta específica.

### Lectores adaptadores {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // primero T completo, luego U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteradores {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Defectos abiertos {#open-defects}

Las siguientes clases de defectos se registran en `core-tests/io/<sub>/audit.md`:

| Etiqueta | Título | Alcance |
|---|---|---|
| #io-1 | `lookup_function` sensible al ámbito de mount para despacho de métodos | Generación de código VBC 3-5 días; bloquea despacho de métodos Read/Write/Seek/BufRead sobre tipos definidos en protocols.vr |
| #io-2 | Desduplicar `Cursor<T>` entre protocols.vr y buffer.vr | refactorización de stdlib 0,5 días después de #io-1 |
| #io-4 | Desviación de igualdad de `Text` en `PathBuf.push` mediante campo de registro anidado | corrección puntual parcial aplicada; trabajo más profundo en generación de código VBC 2-3 días |
| #io-5 | Peligro de carácter-byte por separador final en `Path.file_name` | stdlib 0,5 días |
| #io-7 | Bloqueo exclusivo real para `Stdin.lock` / `Stdout.lock` / `Stderr.lock` | stdlib 1-2 días |
| #io-8 | Arnés de directorio temporal / fixtures en core-tests | infraestructura 1 día |
| #io-9 | Mapeo de banderas de apertura en Windows (O_BINARY, etc.) | stdlib 0,5 días |
| #io-10 | Decidir la expansión de FileType a los 8 tipos POSIX | diseño de API |
| #io-11 | Implementación de Permissions para Windows | stdlib 1-2 días |
| #io-12 | Accesores sin procesar `Output.stdout_bytes` / `stderr_bytes` | stdlib 0,5 días |
| #io-13 | Migrar `Command.{spawn,output,status}` a `IoResult<T>` | stdlib 1 día |
| #io-14 | Código de salida completo de 32 bits en Windows en `ExitStatus` | stdlib 0,5 días |
| #io-15 | E/S asíncrona real mediante io_uring / kqueue / IOCP | core.io.engine 1-2 semanas |
| #io-16 | Arnés de pruebas de `IoEngine` en sandbox | infraestructura 1 día |

:::danger{title="La E/S de archivos en Windows no está implementada"}

Las dos filas de Windows anteriores (#io-9 mapeo de banderas de apertura, #io-11 permisos)
se leen como últimos retoques sobre un port funcional. No lo son. **No existe
ninguna capa de archivos para Windows en absoluto**, y la cifra es fácil de comprobar:
`core/sys/windows/kernel32.vr` declara **tres** envoltorios `public fn safe_*`
en total, de los cuales exactamente uno — `safe_close` — es una operación de
archivo. `open`, `read`, `write`, `lseek`, `fstat`, `fsync`,
`ftruncate` y `dup` no tienen ningún envoltorio al que llamar, y ni `core/io/file.vr`
ni `core/io/fs.vr` pueden enlazarlos. El bloque `mount` con
`@cfg(target_os = "windows")` de `file.vr` enlaza `safe_close`, `Stat` y
las constantes de banderas, y nada más. El de `fs.vr` enlaza un único nombre,
`GetFileAttributesW` — una declaración externa sin cuerpo — y luego
nunca la llama, de modo que toda la superficie del sistema de archivos en Windows es un único `mount` de
una función a la que nada alcanza.

Por lo tanto, todo lo que en esta página describe archivos, directorios y rutas aplica a
**Linux y macOS**. El análisis de rutas — `Path`, `PathBuf`,
`Prefix`, `MAIN_SEPARATOR` — es pura manipulación de texto y funciona en todas
partes, razón por la cual las grafías de Windows anteriores son reales. Abrir un
archivo no lo es.

Se indica aquí en lugar de dejar que se infiera de la tabla de carencias,
porque un lector que distribuya para Windows confiando en la estimación de
«0,5 días» de #io-9 lo descubrirá en tiempo de ejecución.

:::

---

## Referencias cruzadas {#cross-references}

- **[net](/es/docs/stdlib/net)** — los sockets TCP/UDP implementan `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/es/docs/stdlib/async)** — el ejecutor que impulsa la E/S asíncrona.
- **[text](/es/docs/stdlib/text)** — análisis / formateo de texto leído desde archivos.
- **[sys](/es/docs/stdlib/sys)** — llamadas al sistema V-LLSI subyacentes a `fs.*`.
