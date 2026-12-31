---
sidebar_position: 1
title: io
description: "Arquivos, caminhos, stdio, processos, protocolos Read/Write, E/S com buffer."
status: partial
status_detail: "A conformidade do interpretador cobre caminhos apenas de dados e de construção nos submódulos de E/S. Leitura, escrita e posicionamento em Reader, Writer, Cursor e File continuam limitados pelo despacho de métodos sensível ao escopo de mount. E/S ativa e execução de processos exigem cobertura de fixtures separada."
status_defects:
  - area: "io.protocols"
    summary: "O despacho padrão dos adaptadores Read/Write e as regressões de alias de Cursor passam sob o interpretador; a paridade nativa de Nível 1 permanece aguardando verificação completa"
  - area: "io.file"
    summary: "Chamadas de sistema File no Windows vinculam wrappers kernel32/common no nível do código-fonte; a execução nativa em tempo de execução em runners Windows permanece não verificada"
  - area: "io.fs"
    summary: "FileType expõe 4 variantes (File, Dir, Symlink, Unknown) em vez de todos os tipos de arquivos especiais POSIX"
  - area: "io.process"
    summary: "Command.{spawn,output,status} retornam Result<_, Text> em vez de IoResult<T>; Output.stdout retorna Text em vez de bytes brutos"
  - area: "io.engine"
    summary: "Polling de E/S assíncrona via IoEngine.poll permanece parcial entre plataformas"
locale: "pt-br"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/pt-br/docs/stdlib/io"
---

# `core.io` — Arquivos, caminhos, fluxos, processos {#core-io-files-paths-streams-processes}

E/S de arquivos, manipulação de caminhos, fluxos padrão, processos filhos,
fluxos com buffer e a família de protocolos `Read`/`Write`/`Seek`/`BufRead`.
`core.io` situa-se no **Anel 2 (`data`)**; os protocolos de E/S assíncrona
(`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) residem em
[`core.async.io_protocols`](/pt-br/docs/stdlib/async) (Anel 3).

### Prelúdio (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` reexporta:

- **Erros:** `IoError`, `IoResult`
- **Protocolos síncronos:** `Read`, `Write`, `BufRead` (`AsyncRead` e `AsyncWrite` residem em `core.async.io_protocols`, não em `core.io.prelude`)
- **Tipos:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Funções:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` e (no Linux, macOS e Windows) `read_dir`

No nível guarda-chuva de `core.io`, `core.io.copy` é o auxiliar de cópia de fluxo
de `core.io.buffer` (use `core.io.fs.copy` para cópia arquivo a arquivo), e
`Cursor<T>` é montado a partir de `core.io.buffer`.

## Escolhendo uma abstração de E/S {#choosing-an-io-abstraction}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Fluxos genéricos de bytes ou linhas e classificação estruturada de erros de E/S | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Abrir, criar, ler ou escrever arquivos do sistema operacional com flags explícitas | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Reduzir sobrecarga de chamadas de sistema ou posicionar dentro de buffers de bytes em memória | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Manipular caminhos, percorrer diretórios e inspecionar permissões/metadados | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Fluxos padrão de console ou criação de processos filhos externos do sistema operacional | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Fluxos assíncronos não bloqueantes ou multiplexação de eventos da plataforma (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/pt-br/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Início rápido {#quick-start}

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

## Receitas comuns de E/S {#common-io-recipes}

| Tarefa | API | Módulo |
|---|---|---|
| Ler ou escrever um arquivo inteiro | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Usar buffer em leituras/escritas pequenas repetidas | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Buffer de bytes em memória com posicionamento (seek) | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Construir e inspecionar caminhos do sistema de arquivos | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Percorrer diretórios e inspecionar metadados | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Iniciar um processo filho | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| E/S de fluxo assíncrona não bloqueante | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Status dos submódulos {#submodule-status}

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 variantes), `StreamError`, `SeekFrom`, mapeamento de errno POSIX e `IoResult` estão cobertos; alguns despachos de métodos de protocolo permanecem limitados pelo sombreamento de nomes simples. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — constantes de capacidade de buffer (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) e construção de `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — superfície imutável de `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), variantes de `Component`, e construção e mutação `push` de `PathBuf`. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — funções de fábrica (`stdin`/`stdout`/`stderr`), wrappers de trava e `print`/`println`/`eprint`/`eprintln`; os wrappers de trava atuam como identificadores marcadores sem exclusão mútua. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — constantes `O_*`, construtor fluente `OpenOptions`, fábrica `File.options` e vinculações de chamadas de sistema multiplataforma para Linux/macOS/Windows (testes em tempo de execução executam atualmente em hosts POSIX). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 variantes), ida e volta de modo de `Permissions`, e operações de diretório/metadados/`ReadDir` em POSIX mais Windows. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 variantes), `ExitStatus` sobre codificação `waitpid` POSIX e construtor fluente `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Construção de futuros de leitura, escrita e descarga (`flush`), além de polling de `WriteFuture<W>.await` com posse através de pendência, progresso parcial, buffers vazios, `WriteZero` e erros de E/S. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — constantes de capacidade e leis das flags `Read`/`Write`/`ReadWrite` de `IoEvent`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` para `StreamError` e acessibilidade de `IoErrorKind` / `SeekFrom` / `IoResult` / `print` através de `core.io.*`. |

| Arquivo fonte | O que há nele |
|---|---|
| `protocols.vr` | Protocolos `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 variantes), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (e travas); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variantes: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variantes: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operações de sistema de arquivos (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variantes: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplexador por plataforma (kqueue / epoll / IOCP) |

---

## Tipos de erro {#error-types}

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
    | Other;             // genérico (carrega campo opcional message)

type IoResult<T> is Result<T, StreamError>;

// Alias público: IoError == StreamError. Ambos os nomes aceitam o mesmo valor.
type IoError is StreamError;
```

### Construtores {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // códigos estáveis POSIX fixados
StreamError.from_errno(errno: Int) -> StreamError            // alias para from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // a partir de um erro de SO da plataforma
```

### Acessadores {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Tabela de errno estável POSIX {#posix-stable-errno-table}

Estes códigos produzem `IoErrorKind` idêntico em todas as plataformas:

| errno | código | tipo |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Códigos fora desta tabela despacham através de `io_error_kind_from_os_code`,
que é controlado por `@cfg` por plataforma — Linux e macOS se sobrepõem de
maneiras numericamente conflitantes (por exemplo, Linux EAGAIN=11 colide com macOS
EDEADLK=11), portanto uma única tabela compartilhada classificaria incorretamente em silêncio. Veja
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) para o despachante completo por plataforma.

---

## Protocolos Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // padrão
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // padrão; tenta novamente em EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // padrão
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Um leitor encadeado possui ambos os leitores de entrada. Uma leitura para um destino
vazio retorna zero sem chamar nenhum dos leitores. Se o primeiro leitor retornar um
erro, a próxima leitura não vazia tenta novamente. Assim que esse leitor retornar zero para um destino
não vazio, todos os dados subsequentes vêm do segundo leitor.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // padrão; tenta novamente em EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // padrão
}
```

Um escritor pode atualizar seu próprio estado durante `write` ou `flush`. O empréstimo
do escritor termina quando o método retorna. Uma implementação com buffer possui os
bytes de que precisa após a chamada.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // padrão
    fn rewind(&mut self) -> IoResult<()>;                             // padrão
    fn stream_len(&mut self) -> IoResult<Int>;                        // padrão
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // padrão
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` anexa bytes à lista fornecida e inclui o primeiro
delimitador correspondente. Retorna o número de bytes anexados. Quaisquer bytes
após o delimitador permanecem disponíveis para a próxima leitura. No fim da entrada,
retorna zero quando não tiver anexado nenhum byte.

### Variantes assíncronas {#async-variants}

```verum
// core/async/io_protocols.vr — os protocolos são baseados em POLL. Eles são
// o que você IMPLEMENTA, e nenhum de seus métodos é uma `async fn`.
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

Use `read_async(reader, input)`, `write_async(writer, bytes)` e
`flush_async(writer)` para criar futuros. Aguardar `write_async(writer, bytes)`
retorna a contagem total de bytes ou o erro de E/S do escritor.

Cada chamada a `poll_write` entrega ao escritor uma lista própria contendo os
bytes não escritos. O escritor pode manter essa lista. Quando retorna
`Poll.Pending`, reporta progresso zero. O próximo poll tenta novamente a mesma janela.
Quando o escritor reporta uma contagem parcial positiva, o futuro acorda a tarefa
e envia o sufixo restante em seu próximo poll. Uma entrada vazia conclui
com zero. Para entrada não vazia, uma contagem zero produz `WriteZero`. Uma contagem
negativa ou maior que a janela oferecida produz `InvalidData`.

Aguardar um `WriteFuture<W>` próprio — como `WriteFuture<TcpStream>.await` —
resolve sua saída `IoResult<Int>` diretamente através de aliases de tipos genéricos e
renomeados quando compilado contra o arquivo embutido da biblioteca padrão. Futuros
que emprestam um fluxo ou buffer local em vez de possuir seu escritor e buffer
são rejeitados pela verificação de empréstimo (`E312`).

:::caution{title="Os nomes de conveniência ficam nos tipos concretos, não nos protocolos"}

`AsyncRead`, `AsyncWrite` e `AsyncBufRead` são protocolos baseados em poll;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` e `AsyncLines` não existem nesses
protocolos. Os métodos de conveniência assíncronos residem nos tipos concretos:

| Operação | Método | Tipo |
|---|---|---|
| Ler próxima linha assincronamente | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Ler bytes restantes assincronamente | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Escrever todos os bytes assincronamente | `write_all(&[Byte])` | `AsyncFile` |
| Ler texto UTF-8 restante assincronamente | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` retorna `Maybe<Text>` com `Maybe.None` sinalizando EOF,
em vez de uma contagem de bytes onde `0` sinaliza EOF. Escreva um laço explícito para
iterar linhas assincronamente.

`AsyncFile` e `BufReader<FdReader>.next_line_async` executam E/S de arquivo
síncrona na thread de polling ("síncrono sob assíncrono").

:::

`AsyncFile` envolve operações síncronas de `File` na thread de polling; o roteamento
direto de prontidão de `io_uring` / `kqueue` / IOCP através de
`core.io.engine.IoEngine.poll` permanece parcial.

---

## Operações de arquivo {#file-operations}

### Abertura {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // somente leitura
File.create(path: &Text) -> IoResult<File>          // truncar/criar escrita
File.create_new(path: &Text) -> IoResult<File>      // falhar se existir

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // falhar se existir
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

### Auxiliares de conveniência (nível de arquivo) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

O módulo guarda-chuva de nível superior `core.io` reexporta `file.read` como `read_file` e
`file.write` como `write_file` para que nomes de função simples não sombreiem métodos dos
protocolos `Read.read` ou `Write.write`.

`core.io.file.read_async(&path).await` retorna a sequência completa de bytes,
incluindo uma lista vazia para um arquivo vazio. Abrir um arquivo ausente produz um
erro de E/S cujo tipo é `IoErrorKind.NotFound`.

`AsyncFile` possui seu descritor. A saída de escopo o fecha. `get_ref()` e
`get_mut()` emprestam o `File` subjacente. `into_inner()` consome o wrapper
e transfere o descritor aberto para o `File` retornado.

### Constantes de flags de abertura (estáveis POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Bits modificadores (CREAT/EXCL/TRUNC/APPEND) têm cada um um único bit definido e são
disjuntos dois a dois — verificado por `law_modifier_flags_pairwise_disjoint` em `core-tests/io/file/property_test.vr`.

---

## E/S com buffer {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // cap padrão 8192
BufReader.with_capacity(capacity: Int, R)           // limitado a MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // cap padrão 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // contagem de bytes em buffer
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // descarrega em '\n'

// Auxiliares
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` lê até EOF e conclui cada escrita antes de ler o próximo bloco.
Retorna o número de bytes copiados. `read_all` retorna os bytes na ordem
da fonte. Ambos os auxiliares tentam novamente leituras interrompidas, e o `write_all` padrão
tenta novamente escritas interrompidas. Um leitor ou escritor que reporta uma contagem negativa
ou mais bytes que sua fatia fornecida causa `InvalidData`. Uma escrita zero
enquanto restam bytes causa `WriteZero`.

Após uma escrita curta seguida de um erro, `BufWriter` mantém o sufixo não
escrito. Tentar `flush()` novamente retoma a partir de seu primeiro byte. Se `into_inner()`
retornar um `IntoInnerError`, seu método `into_inner()` recupera o escritor com buffer.

`LineWriter.write()` retorna o número de bytes de entrada que aceitou. Se uma
descarga falhar após aceitar parte de uma linha, a próxima escrita, descarga explícita
ou `into_inner()` reporta o erro. Tente novamente a partir da contagem de bytes reportada.

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` é o alias canônico para `BufferCursor<T>` em `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Para Cursor<List<Byte>>: implementa Read + Write + Seek + BufRead.
```

Para uma lista de bytes própria ou uma fatia de bytes emprestada, ler no fim ou além dele retorna zero e preserva a posição do cursor e os bytes de destino. Uma posição de leitura negativa retorna `InvalidInput`. Para uma lista própria, `fill_buf()` retorna uma fatia vazia em EOF, e `consume(n)` avança no máximo pelo número de bytes disponíveis.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // chamador fecha
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop fecha
r.raw_fd() -> Int

// Implementa Read. Faz ponte para verum_fd_read_chunk do runtime
// que honra novas tentativas em EINTR internamente.
```

### Processamento idiomático de linhas {#idiomatic-line-processing-post-io-1}

> **Limitação conhecida — somente interpretador:** Sob compilação AOT,
> `BufReader.read_until` falha na primeira linha porque seu laço interno
> `available.iter().enumerate()` perde a convenção de referência do iterador interno
> através do adaptador genérico. A leitura orientada a linhas via
> `BufReader.lines()` é, portanto, exclusiva do interpretador; `read_to_string` e
> `write` funcionam em ambos os níveis.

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

## Fluxos padrão {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Travamento (wrappers marcadores — não fornecem exclusão mútua):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Funções de impressão (livres, sem IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Auxiliares de leitura {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // sem quebra de linha ao final
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path e PathBuf {#path-and-pathbuf}

`Path` é um valor Verum imutável que guarda um `Text`; `PathBuf` é sua
contraparte mutável. Ambos são UTF-8 válidos.

### Construção {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspeção {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: começa com /  ; Windows: letra de unidade ou UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias para is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name sem extensão
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // componente a componente
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // acessa o sistema de arquivos
p.is_file() -> Bool / p.is_dir() -> Bool           // use fs.is_symlink(&p) para links simbólicos
```

### Mutação (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // anexa com separador
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // retorna false se estiver na raiz
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // letra de unidade no Windows (ex.: "C:") ou UNC
    | RootDir                   // "/" ou "\\" inicial
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some para Prefix/Normal, None para os demais
c.to_text() -> Text             // RootDir → "/", CurDir → ".", etc.
```

`PathBuf.as_path()` retorna um `Path` próprio. O chamador pode mantê-lo após
o buffer sair de escopo. Alterar o buffer mantém intacto o texto do
caminho retornado.

### Canonicalização {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // resolução léxica de "." / "..", sem acesso ao fs
fs.canonicalize(&path) -> IoResult<PathBuf>   // resolve symlinks (acessa o disco)
```

A normalização léxica preserva os bytes UTF-8 de cada componente de caminho comum. Ela remove `.` e cancela um componente anterior para cada `..`. Um caminho absoluto para em sua raiz. Um caminho relativo retém componentes `..` iniciais, e um resultado vazio torna-se `.`. No Unix, uma barra invertida é um caractere comum de nome de arquivo. Caminhos do Windows usam prefixos de unidade ou UNC e aceitam qualquer um dos separadores entre componentes.

### Constantes {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Operações de sistema de arquivos {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // segue links simbólicos
fs.symlink_metadata(&path) -> IoResult<Metadata>     // não segue links simbólicos
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // como mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // deve estar vazio
fs.remove_dir_all(&path) -> IoResult<()>            // recursivo
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // retorna bytes copiados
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

Importe `read_dir` de `core.io.fs`, `core.io` ou `core.io.prelude` no Linux,
macOS e Windows. No FreeBSD o iterador está indisponível. A implementação no Windows
usa caminhos largos e rejeita nomes UTF-16 malformados.
A travessia de diretórios e a resolução de links no Windows carecem de
validação de ponta a ponta.

Um link pendente tem seus próprios metadados. Chamar `symlink_metadata` nele
retorna um valor com `is_symlink()` definido. Chamar `metadata` retorna o
erro decorrente da busca de seu alvo ausente.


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

| Método | Retorna |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Nota:** O `FileType` de 4 variantes agrupa os 8 tipos do POSIX
> (dispositivo de bloco / caractere / fifo / socket caem em `Unknown`). Consumidores
> que precisam do conjunto completo devem inspecionar os bits de modo de arquivo da plataforma através
> de sua interface `stat` de baixo nível. Os testes `S_IS*` do POSIX descrevem classificações
> de bits; eles próprios não exigem vinculação com libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // mascarado bit a bit com PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit de escrita do proprietário (S_IWUSR) desmarcado
p.set_readonly(readonly: Bool)
```

> **Nota:** Definido sob `@cfg(unix)`; nenhum equivalente para Windows é fornecido.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

A travessia recursiva de diretórios produz `IoResult<DirEntry>`.

---

## Processos {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // encerrou normalmente com código 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 se não encerrado por sinal
es.code() -> Int                 // WEXITSTATUS, significativo apenas se is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // construtor fluente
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

> **Limitação conhecida:** Os métodos de `Command` e `run` retornam `Result<_, Text>`
> em vez de `IoResult<_>`, o que descarta os valores estruturados de `IoErrorKind`
> transportados pelo restante de `core.io`.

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

### Conveniência de execução {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Motor de E/S (`core.io.engine`) {#i-o-engine-core-io-engine}

Multiplexação de E/S assíncrona nativa da plataforma via `kqueue` (macOS/BSD),
`epoll` (Linux) ou IOCP (Windows), pareada com configuração de socket de baixo
nível (`Socket`) e operações de socket assíncronas apoiadas pelo motor
(`AsyncSocket`). Usado internamente por `core.net.*` e pelo caminho de
roteamento de E/S não bloqueante.

### `IoEngine` e `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // limitado a [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 bloqueia, 0 não bloqueante
e.is_ready(fd: Int, event: IoEvent) -> Bool         // sondagem de prontidão não consumidora
e.take_ready(fd: Int, event: IoEvent) -> Bool       // sondagem de prontidão consumidora
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — auxiliares de opções de socket {#socket-socket-option-helpers}

Métodos estáticos em namespace unitário que encapsulam intrínsecos brutos de
opções de socket em um descritor de arquivo:

| Método | Assinatura | Comportamento |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Habilita o modo não bloqueante em `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Restaura o modo bloqueante em `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Habilita `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Habilita `TCP_NODELAY` (desabilita o algoritmo de Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Habilita `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Lê o erro pendente do socket (`SO_ERROR`). |

### `AsyncSocket` — operações de socket apoiadas pelo motor {#asyncsocket-engine-backed-socket-operations}

Encapsula um handle `IoEngine` compartilhado para realizar operações de aceite,
leitura e escrita guiadas por prontidão com timeouts em nanossegundos (`-1`
bloqueia indefinidamente, `0` é não bloqueante; handles, descritores, buffers
inválidos ou timeouts negativos retornam `-1`, enquanto uma leitura ou escrita
de comprimento zero retorna `0`):

| Método | Assinatura | Comportamento |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Vincula operações de socket a `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Aguarda uma conexão recebida em `listen_fd`; retorna o fd aceito ou `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Aguarda legibilidade e lê até `len` bytes no endereço bruto de buffer `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Aguarda gravabilidade e escreve até `len` bytes a partir do endereço bruto de buffer `buf`. |

---

## Tipos utilitários (em `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // sempre 0 bytes; implementa Read e AsyncRead
type ByteRepeat is { byte: Byte };   // retorna o byte fornecido para sempre; implementa Read, AsyncRead e byte(&self) -> Byte
type Sink is ();                     // escritor que descarta toda a entrada; implementa Write e AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` e `ByteRepeat` implementam `AsyncRead` (e `Sink` implementa `AsyncWrite`) em `core.async.io_protocols`, portanto podem ser passados diretamente para `read_async`, `write_async` e `flush_async`. `ByteRepeat.byte(&self) -> Byte` lê o byte configurado sem expor o campo privado.

`Cursor<T>` em memória é definido canonicamente em `core.io.buffer` como
`public type Cursor<T> is BufferCursor<T>;` (monte a partir de `core.io.buffer`).

### Leitores adaptadores {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T por completo, depois U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteradores {#iterators}

Todo iterador de E/S em `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` e `PathIter` —
implementa tanto `Iterator` quanto `IntoIterator`, de modo que cada um pode ser
conduzido diretamente em um laço `for` (`for anc in path.ancestors() { ... }`,
`for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Limitações conhecidas {#open-defects}

As seguintes limitações se aplicam em `core.io`:

| Área | Limitação |
|---|---|
| Despacho de métodos de protocolo | O sombreamento de nomes simples pode despachar incorretamente métodos `Read`/`Write`/`Seek`/`BufRead` em adaptadores definidos em `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Separadores de caminho à direita exigem tratamento cuidadoso em torno de limites de caracteres/bytes. |
| Travas de fluxos padrão | `Stdin.lock`, `Stdout.lock` e `Stderr.lock` atuam como wrappers marcadores sem exclusão mútua. |
| `FileType` | Expõe quatro variantes (`File`, `Dir`, `Symlink`, `Unknown`) em vez de tipos de arquivos de dispositivo/FIFO/socket POSIX. |
| `Command` / `Output` | `Command.{spawn, output, status}` e `run` retornam `Result<_, Text>` em vez de `IoResult<T>`, e `Output.stdout`/`stderr` retornam `Text` em vez de bytes brutos (os campos `stdout_bytes`/`stderr_bytes` contêm os bytes brutos). |
| `ExitStatus` (Windows) | Armazena diretamente o código de saída bruto do processo no Windows (`is_exited()` é sempre `true`; `is_signaled()` é sempre `false`, `signal()` é `0`). |
| `IoEngine` | A multiplexação de E/S assíncrona multiplataforma (`io_uring` / `kqueue` / IOCP) permanece parcial. |

:::caution{title="Cobertura em tempo de execução da E/S de File no Windows"}

`core/io/file.vr` vincula operações de arquivo no Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`
e `truncate`) por meio de `core.sys.windows.kernel32` e `core.sys.common`,
e `core/io/fs.vr` vincula operações de diretório, metadados, exclusão,
renomeação, hard-link, canonicalização, diretório atual e `ReadDir` no Windows.
Contudo, a conformidade completa de ponta a ponta em tempo de execução para
`File` e `fs` executa atualmente em **Linux e macOS**; a execução em tempo de
execução no Windows permanece não verificada nos runners de CI.

:::

---

## Referências cruzadas {#cross-references}

- **[net](/pt-br/docs/stdlib/net)** — sockets TCP/UDP implementam `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/pt-br/docs/stdlib/async)** — o executor que conduz a E/S assíncrona.
- **[text](/pt-br/docs/stdlib/text)** — parsing / formatação de texto lido de arquivos.
- **[sys](/pt-br/docs/stdlib/sys)** — syscalls V-LLSI subjacentes a `fs.*`.
