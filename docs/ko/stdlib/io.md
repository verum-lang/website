---
sidebar_position: 1
title: io
description: "파일, 경로, 표준 입출력(stdio), 프로세스, Read/Write 프로토콜, 버퍼링된 I/O입니다."
status: partial
status_detail: "인터프리터 적합성 검증은 I/O 하위 모듈 전반의 데이터 전용 경로 및 생성 경로를 다룹니다. Reader, Writer, Cursor 및 File의 read/write/seek는 마운트 스코프를 인식하는 메서드 디스패치에 의해 여전히 제한됩니다. 실제 I/O 및 프로세스 실행에는 별도의 픽스처 커버리지가 필요합니다."
status_defects:
  - area: "io.protocols (I/O 프로토콜)"
    summary: "기본 Read/Write 어댑터 디스패치 및 Cursor 별칭 회귀 테스트는 인터프리터에서 통과하며, 네이티브 Tier-1 동등성은 전체 검증 대기 중입니다"
  - area: "io.file (파일 I/O)"
    summary: "Windows File 시스템 콜은 소스 수준에서 kernel32/common 래퍼를 바인딩하며, Windows 러너에서의 네이티브 런타임 실행은 아직 검증되지 않았습니다"
  - area: "io.fs (파일시스템)"
    summary: "FileType이 모든 POSIX 특수 파일 타입 대신 4가지 배리언트(File, Dir, Symlink, Unknown)만 노출합니다"
  - area: "io.process (프로세스)"
    summary: "Command.{spawn,output,status}가 IoResult<T> 대신 Result<_, Text>를 반환하며, Output.stdout은 원시 바이트가 아닌 Text를 반환합니다"
  - area: "io.engine (I/O 엔진)"
    summary: "IoEngine.poll을 통한 비동기 I/O 폴링은 여러 플랫폼에서 여전히 부분적으로만 지원됩니다"
locale: "ko"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/ko/docs/stdlib/io"
---

# `core.io` — 파일, 경로, 스트림, 프로세스 {#core-io-files-paths-streams-processes}

파일 I/O, 경로 조작, 표준 스트림, 자식 프로세스, 버퍼링된 스트림 및
`Read`/`Write`/`Seek`/`BufRead` 프로토콜 패밀리입니다. `core.io`는
**Ring 2(`data`)**에 위치하며, 비동기 I/O 프로토콜(`AsyncRead`, `AsyncWrite`,
`AsyncBufRead`)은 [`core.async.io_protocols`](/ko/docs/stdlib/async)(Ring 3)에
위치합니다.

### 프렐류드 (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude`는 다음을 다시 내보냅니다:

- **오류:** `IoError`, `IoResult`
- **동기 프로토콜:** `Read`, `Write`, `BufRead` (`AsyncRead`와 `AsyncWrite`는 `core.io.prelude`가 아닌 `core.async.io_protocols`에 위치)
- **타입:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **함수:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir`, 그리고 (Linux, macOS, Windows에서) `read_dir`

`core.io` 엄브렐러 수준에서 `core.io.copy`는 `core.io.buffer`의 스트림 복사
도우미이며(파일 간 복사는 `core.io.fs.copy` 사용), `Cursor<T>`는
`core.io.buffer`에서 마운트됩니다.

## I/O 추상화 선택하기 {#choosing-an-io-abstraction}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 범용 바이트 또는 행 스트림과 구조화된 I/O 오류 분류 | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| 명시적 플래그로 OS 파일 열기, 생성, 읽기 또는 쓰기 | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| 시스템 콜 오버헤드 절감 또는 인메모리 바이트 버퍼 내 탐색(seek) | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| 경로 조작, 디렉터리 순회 및 권한/메타데이터 조회 | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| 표준 콘솔 스트림 또는 외부 OS 자식 프로세스 생성 | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| 논블로킹 비동기 스트림 또는 플랫폼 이벤트 다중화(kqueue / epoll / IOCP) | [`core.async.io_protocols`](/ko/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## 빠른 시작 {#quick-start}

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

## 자주 쓰는 I/O 레시피 {#common-io-recipes}

| 작업 | API | 모듈 |
|---|---|---|
| 파일 전체 읽기 또는 쓰기 | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| 반복적인 작은 읽기/쓰기 버퍼링 | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| 탐색(seek) 가능한 인메모리 바이트 버퍼 | `BufferCursor<T>` (별칭 `Cursor<T>`) | `core.io.buffer` |
| 파일시스템 경로 생성 및 검사 | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| 디렉터리 순회 및 메타데이터 검사 | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| 자식 프로세스 생성 | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| 논블로킹 비동기 스트림 I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## 하위 모듈 상태 {#submodule-status}

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind`(20개 배리언트), `StreamError`, `SeekFrom`, POSIX errno 매핑 및 `IoResult`를 다룹니다. 일부 프로토콜 메서드 디스패치는 단순 이름 가림으로 인해 여전히 제한됩니다. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — 버퍼 용량 상수(`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`)와 `FdReader`, `BufferCursor`(`Cursor<T>`), `BufReader`, `BufWriter` 생성을 다룹니다. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — `Path` 불변 인터페이스(`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), `Component` 배리언트, 그리고 `PathBuf` 생성 및 `push` 변경을 다룹니다. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — 팩토리 함수(`stdin`/`stdout`/`stderr`), 잠금 래퍼 및 `print`/`println`/`eprint`/`eprintln`을 다룹니다. 잠금 래퍼는 상호 배제 없이 마커 핸들로 동작합니다. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*` 상수, `OpenOptions` 플루언트 빌더, `File.options` 팩토리, 그리고 크로스 플랫폼 Linux/macOS/Windows 시스템 콜 바인딩을 다룹니다(런타임 테스트는 현재 POSIX 호스트에서 실행됨). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType`(4개 배리언트), `Permissions` 모드 왕복 변환, 그리고 POSIX 및 Windows 디렉터리/메타데이터/`ReadDir` 연산을 다룹니다. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio`(3개 배리언트), POSIX `waitpid` 인코딩 기반 `ExitStatus` 및 `Command` 플루언트 빌더를 다룹니다. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — 읽기, 쓰기 및 플러시 퓨처 생성과, 대기(pending), 부분 진행, 빈 버퍼, `WriteZero` 및 I/O 오류 전반에 걸친 소유된 `WriteFuture<W>.await` 폴링을 다룹니다. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — 용량 상수 및 `IoEvent`의 `Read`/`Write`/`ReadWrite` 플래그 법칙을 다룹니다. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `StreamError`에 대한 `IoError` 별칭 및 `core.io.*`를 통한 `IoErrorKind` / `SeekFrom` / `IoResult` / `print` 접근 가능성을 다룹니다. |

| 소스 파일 | 포함 내용 |
|---|---|
| `protocols.vr` | `Read`, `Write`, `Seek`, `BufRead` 프로토콜; `StreamError`, `IoErrorKind`(20개 배리언트), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (및 잠금); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component`(5개 배리언트: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType`(4개 배리언트: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; 파일시스템 연산(metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>`(별칭 `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio`(3개 배리언트: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; 플랫폼별 멀티플렉서(kqueue / epoll / IOCP) |

---

## 오류 타입 {#error-types}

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
    | Other;             // 포괄 오류 (선택적 message 필드 포함)

type IoResult<T> is Result<T, StreamError>;

// 공개 별칭: IoError == StreamError. 두 이름 모두 동일한 값을 받습니다.
type IoError is StreamError;
```

### 생성자 {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX 고정 코드 고정 매핑
StreamError.from_errno(errno: Int) -> StreamError            // from_raw_os_error의 별칭
StreamError.from_os(err: OSError) -> StreamError             // 플랫폼 OS 오류로부터 생성
```

### 접근자 {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX 고정 errno 테이블 {#posix-stable-errno-table}

다음 코드들은 모든 플랫폼에서 동일한 `IoErrorKind`를 생성합니다:

| errno | 코드 | 종류 |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

이 표에 없는 코드는 플랫폼별로 `@cfg` 게이트가 적용된 `io_error_kind_from_os_code`를 통해 디스패치됩니다 — Linux와 macOS는 수치적으로 충돌하는 방식으로 겹치기 때문에(예: Linux EAGAIN=11이 macOS EDEADLK=11과 충돌), 단일 공유 테이블을 사용하면 조용히 잘못 분류될 수 있습니다. 전체 플랫폼별 디스패처는 [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213)을 참조하십시오.

---

## Read / Write / Seek / BufRead 프로토콜 {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // 기본 구현
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // 기본 구현; EINTR 재시도
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // 기본 구현
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

연결된(chained) 리더는 두 입력 리더를 모두 소유합니다. 빈 대상 버퍼로의 읽기는 두 리더를 모두 호출하지 않고 0을 반환합니다. 첫 번째 리더가 오류를 반환하면, 다음의 비어 있지 않은 읽기에서 해당 리더를 다시 시도합니다. 그 리더가 비어 있지 않은 대상에 대해 0을 반환하면 이후의 모든 데이터는 두 번째 리더에서 가져옵니다.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // 기본 구현; EINTR 재시도
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // 기본 구현
}
```

라이터는 `write` 또는 `flush` 도중 자체 상태를 업데이트할 수 있습니다. 라이터에 대한 빌림은 메서드가 반환될 때 끝납니다. 버퍼링 구현은 호출 이후에 필요한 바이트를 소유합니다.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // 기본 구현
    fn rewind(&mut self) -> IoResult<()>;                             // 기본 구현
    fn stream_len(&mut self) -> IoResult<Int>;                        // 기본 구현
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // 기본 구현
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until`은 제공된 리스트에 바이트를 추가하며 첫 번째로 일치하는 구분자(delimiter)를 포함합니다. 추가된 바이트 수를 반환합니다. 구분자 이후의 모든 바이트는 다음 읽기에서 계속 사용할 수 있습니다. 입력의 끝에서는 바이트를 추가하지 않았을 때 0을 반환합니다.

### 비동기 배리언트 {#async-variants}

```verum
// core/async/io_protocols.vr — 이 프로토콜들은 폴링(POLL) 기반입니다.
// 여러분이 직접 구현(IMPLEMENT)하는 대상이며, 어떤 메서드도 `async fn`이 아닙니다.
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

퓨처를 생성하려면 `read_async(reader, input)`, `write_async(writer, bytes)` 및 `flush_async(writer)`를 사용하십시오. `write_async(writer, bytes)`를 await하면 총 바이트 수 또는 라이터의 I/O 오류가 반환됩니다.

`poll_write`를 호출할 때마다 라이터에게 아직 쓰여지지 않은 바이트를 담은 소유된 리스트가 전달됩니다. 라이터는 해당 리스트를 보유할 수 있습니다. `Poll.Pending`을 반환하면 진행량 0으로 보고되며, 다음 폴링에서 동일한 윈도우를 재시도합니다. 라이터가 양수의 부분 카운트를 보고하면 퓨처는 태스크를 깨우고 다음 폴링에서 남은 접미사를 전송합니다. 빈 입력은 0으로 완료됩니다. 비어 있지 않은 입력에 대해 0 카운트를 반환하면 `WriteZero`가 발생합니다. 음수 카운트이거나 제공된 윈도우보다 큰 카운트는 `InvalidData`를 생성합니다.

`WriteFuture<TcpStream>.await`와 같이 소유된 `WriteFuture<W>`를 await하면 내장된 표준 라이브러리 아카이브를 대상으로 컴파일할 때 제네릭 및 이름이 변경된 타입 별칭 전반에 걸쳐 `IoResult<Int>` 출력을 직접 해석합니다. 라이터와 버퍼를 소유하는 대신 로컬 스트림이나 버퍼를 빌리는 퓨처는 대여 검사(`E312`)에 의해 거부됩니다.

:::caution{title="편의 메서드는 프로토콜이 아닌 구체 타입에 정의되어 있습니다"}

`AsyncRead`, `AsyncWrite` 및 `AsyncBufRead`는 폴링 기반 프로토콜입니다. `read_to_end_async`, `write_all_async`, `shutdown_async`, `read_line_async`, `lines_async` 및 `AsyncLines`는 이러한 프로토콜에 존재하지 않습니다. 비동기 편의 메서드는 구체 타입에 정의되어 있습니다:

| 연산 | 메서드 | 타입 |
|---|---|---|
| 다음 줄을 비동기로 읽기 | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| 남은 바이트를 비동기로 읽기 | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| 모든 바이트를 비동기로 쓰기 | `write_all(&[Byte])` | `AsyncFile` |
| 남은 UTF-8 텍스트를 비동기로 읽기 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()`는 `0`으로 EOF를 알리는 바이트 카운트 대신 `Maybe.None`으로 EOF를 알리는 `Maybe<Text>`를 반환합니다. 비동기적으로 줄을 순회하려면 명시적 루프를 작성하십시오.

`AsyncFile`과 `BufReader<FdReader>.next_line_async`는 폴링 스레드에서 동기식 파일 I/O를 실행합니다("sync-under-async").

:::

`AsyncFile`은 폴링 스레드에서 동기식 `File` 연산을 감쌉니다. `core.io.engine.IoEngine.poll`을 통한 직접적인 `io_uring` / `kqueue` / IOCP 준비 상태 라우팅은 여전히 부분적으로만 지원됩니다.

---

## 파일 연산 {#file-operations}

### 열기 {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // 읽기 전용
File.create(path: &Text) -> IoResult<File>          // 잘라내기/생성 쓰기
File.create_new(path: &Text) -> IoResult<File>      // 이미 존재하면 실패

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // 이미 존재하면 실패
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### 파일 메서드 {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Read, Write, Seek, Drop, Clone 구현
```

### 편의 도우미 (파일 수준) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

최상위 `core.io` 통합 모듈은 단순 함수 이름이 `Read.read` 또는 `Write.write` 프로토콜 메서드를 가리지 않도록 `file.read`를 `read_file`로, `file.write`를 `write_file`로 재내보냅니다.

`core.io.file.read_async(&path).await`는 빈 파일에 대한 빈 리스트를 포함하여 전체 바이트 시퀀스를 반환합니다. 존재하지 않는 파일을 열면 종류가 `IoErrorKind.NotFound`인 I/O 오류가 발생합니다.

`AsyncFile`은 자신의 디스크립터를 소유합니다. 스코프를 벗어나면 닫힙니다. `get_ref()`와 `get_mut()`는 기반 `File`을 빌립니다. `into_inner()`는 래퍼를 소비하고 열린 디스크립터를 반환되는 `File`로 이전합니다.

### 열기 플래그 상수 (POSIX 고정) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

수정자 비트(CREAT/EXCL/TRUNC/APPEND)는 각각 단일 비트로 설정되며 쌍마다 서로소(pairwise-disjoint)입니다 — 이는 `core-tests/io/file/property_test.vr`의 `law_modifier_flags_pairwise_disjoint`에 의해 검증됩니다.

---

## 버퍼링된 I/O {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // 기본 용량 8192
BufReader.with_capacity(capacity: Int, R)           // MIN=64로 하한 보정
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // 기본 용량 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // 버퍼링된 바이트 수
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // '\n'에서 플러시

// 도우미
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy`는 EOF까지 읽으며 다음 블록을 읽기 전에 각 쓰기를 완료합니다. 복사된 바이트 수를 반환합니다. `read_all`은 소스 순서대로 바이트를 반환합니다. 두 도우미 모두 중단된 읽기를 재시도하며, 기본 `write_all`은 중단된 쓰기를 재시도합니다. 리더나 라이터가 음수 카운트나 제공된 슬라이스보다 많은 바이트를 보고하면 `InvalidData`가 발생합니다. 바이트가 남아 있는 상태에서 0 바이트 쓰기가 발생하면 `WriteZero`가 발생합니다.

짧은 쓰기 후 오류가 발생하면 `BufWriter`는 쓰이지 않은 접미사를 유지합니다. `flush()`를 재시도하면 그 첫 번째 바이트부터 재개합니다. `into_inner()`가 `IntoInnerError`를 반환하면, 해당 오류의 `into_inner()` 메서드로 버퍼링된 라이터를 복구할 수 있습니다.

`LineWriter.write()`는 수락한 입력 바이트 수를 반환합니다. 줄의 일부를 수락한 후 플러시가 실패하면, 다음 쓰기, 명시적 플러시 또는 `into_inner()`가 오류를 보고합니다. 보고된 바이트 수부터 재시도하십시오.

### 커서 {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>`는 `core.io.buffer`에서 `BufferCursor<T>`의 표준 별칭입니다.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Cursor<List<Byte>>의 경우: Read + Write + Seek + BufRead를 구현합니다.
```

소유된 바이트 리스트나 빌린 바이트 슬라이스의 경우, 끝 또는 그 이후 위치에서 읽으면 0을 반환하며 커서 위치와 대상 버퍼의 바이트를 그대로 유지합니다. 음수 읽기 위치는 `InvalidInput`을 반환합니다. 소유된 리스트의 경우, `fill_buf()`는 EOF에서 빈 슬라이스를 반환하고 `consume(n)`는 사용 가능한 바이트 수 이하만큼만 전진합니다.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // 호출자가 닫음
FdReader.from_owned_fd(fd: Int) -> FdReader         // 드롭 시 닫힘
r.raw_fd() -> Int

// Read 구현. 내부적으로 EINTR 재시도를 준수하는 런타임의
// verum_fd_read_chunk로 연결됩니다.
```

### 관용적인 줄 단위 처리 {#idiomatic-line-processing-post-io-1}

> **알려진 제한 사항 — 인터프리터 전용:** AOT 컴파일에서는 `BufReader.read_until`의 내부 `available.iter().enumerate()` 루프가 제네릭 어댑터를 통과하면서 내부 이터레이터의 참조 규약을 잃어버리기 때문에 첫 번째 줄에서 오류가 발생합니다. 따라서 `BufReader.lines()`를 통한 줄 단위 읽기는 인터프리터 전용이며, `read_to_string`과 `write`는 두 계층 모두에서 동작합니다.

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

## 표준 스트림 {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// 잠금 (마커 래퍼 — 상호 배제를 제공하지 않음):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### 출력 함수 (자유 함수, IoResult 없음) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### 읽기 도우미 {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // 개행 문자 제거됨
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path와 PathBuf {#path-and-pathbuf}

`Path`는 `Text`를 보유하는 불변 Verum 값이며, `PathBuf`는 그 가변 대응 타입입니다. 둘 다 유효한 UTF-8입니다.

### 생성 {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### 조회 {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: '/'로 시작  ; Windows: 드라이브 문자 또는 UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // is_absolute()의 별칭

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // 확장자를 제외한 file_name
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // 구성 요소 단위
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // 파일시스템 접근
p.is_file() -> Bool / p.is_dir() -> Bool           // 심볼릭 링크는 fs.is_symlink(&p) 사용
```

### 변경 (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // 구분자와 함께 추가
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // 루트에 있으면 false 반환
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows 드라이브 문자 (예: "C:") 또는 UNC
    | RootDir                   // 선행 "/" 또는 "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Prefix/Normal은 Some, 나머지는 None
c.to_text() -> Text             // RootDir → "/", CurDir → ".", 등
```

`PathBuf.as_path()`는 소유된 `Path`를 반환합니다. 호출자는 버퍼가 스코프를 벗어난 뒤에도 이를 유지할 수 있습니다. 버퍼를 변경해도 반환된 경로 텍스트는 그대로 유지됩니다.

### 정규화 {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // 어휘적 "." / ".." 해석, 파일시스템 접근 없음
fs.canonicalize(&path) -> IoResult<PathBuf>   // 심볼릭 링크 해석 (디스크 접근)
```

어휘적 정규화는 각 일반 경로 구성 요소의 UTF-8 바이트를 보존합니다. `.`을 제거하고 각 `..`에 대해 앞선 구성 요소를 상쇄합니다. 절대 경로는 루트에서 멈춥니다. 상대 경로는 선행 `..` 구성 요소를 유지하며, 빈 결과는 `.`이 됩니다. Unix에서 백슬래시는 일반 파일 이름 문자입니다. Windows 경로는 드라이브 또는 UNC 접두사를 사용하며 구성 요소 사이에 두 구분자 중 어느 것이든 허용합니다.

### 상수 {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## 파일시스템 연산 {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // 심볼릭 링크를 따라감
fs.symlink_metadata(&path) -> IoResult<Metadata>     // 심볼릭 링크를 따라가지 않음
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // mkdir -p와 동일
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // 비어 있어야 함
fs.remove_dir_all(&path) -> IoResult<()>            // 재귀적 삭제
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // 복사된 바이트 수 반환
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // DirEntry 이터레이터
fs.walk_dir(&path) -> IoResult<WalkDir>             // 재귀적 순회

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Linux, macOS 및 Windows에서는 `core.io.fs`, `core.io` 또는 `core.io.prelude`에서 `read_dir`을 임포트할 수 있습니다. FreeBSD에서는 이 이터레이터를 사용할 수 없습니다. Windows 구현은 와이드 경로(wide path)를 사용하며 잘못된 형식의 UTF-16 이름을 거부합니다. Windows에서의 디렉터리 순회 및 링크 해석은 종단 간 검증이 아직 부족합니다.

끊어진(dangling) 심볼릭 링크도 자체 메타데이터를 가집니다. 이에 대해 `symlink_metadata`를 호출하면 `is_symlink()`가 설정된 값을 반환합니다. `metadata`를 호출하면 존재하지 않는 대상을 조회하려다 발생한 오류를 반환합니다.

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

| 메서드 | 반환 타입 |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **참고:** 4-배리언트 `FileType`은 POSIX의 8가지 타입을 축약합니다(블록 / 문자 장치 / FIFO / 소켓은 `Unknown`으로 합쳐집니다). 전체 집합이 필요한 소비자는 저수준 stat 인터페이스를 통해 플랫폼의 파일 모드 비트를 직접 검사해야 합니다. POSIX `S_IS*` 검사는 비트 분류를 기술하는 것이며, 그 자체로 libc 링크를 필요로 하지는 않습니다.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // PERM_MASK(0o7777)로 비트 마스킹됨
p.readonly() -> Bool                     // 소유자 쓰기 비트(S_IWUSR)가 해제됨
p.set_readonly(readonly: Bool)
```

> **참고:** `@cfg(unix)` 아래에 정의되어 있으며, Windows용 대응 타입은 제공되지 않습니다.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

재귀적 디렉터리 순회는 `IoResult<DirEntry>`를 산출합니다.

---

## 프로세스 {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // 코드 0으로 정상 종료
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 시그널로 종료되지 않았으면 0
es.code() -> Int                 // WEXITSTATUS, is_exited()가 참일 때만 유효

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // 플루언트 빌더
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

> **알려진 제한 사항:** `Command` 메서드와 `run`은 `IoResult<_>` 대신 `Result<_, Text>`를 반환하므로, `core.io`의 나머지 부분에서 전달하는 구조화된 `IoErrorKind` 값을 잃어버립니다.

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

### 실행 편의 함수 {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## I/O 엔진 (`core.io.engine`) {#i-o-engine-core-io-engine}

`kqueue`(macOS/BSD), `epoll`(Linux) 또는 IOCP(Windows)를 통한 플랫폼 네이티브 비동기 I/O 멀티플렉싱으로, 저수준 소켓 구성(`Socket`) 및 엔진 기반 비동기 소켓 연산(`AsyncSocket`)과 함께 동작합니다. `core.net.*` 및 논블로킹 I/O 라우팅 경로에서 내부적으로 사용됩니다.

### `IoEngine` 및 `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // [default, MAX_CAPACITY] 범위로 고정

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 블로킹, 0 논블로킹
e.is_ready(fd: Int, event: IoEvent) -> Bool         // 비소비(non-consuming) 준비 상태 프로브
e.take_ready(fd: Int, event: IoEvent) -> Bool       // 소비(consuming) 준비 상태 프로브
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — 소켓 옵션 도우미 {#socket-socket-option-helpers}

파일 디스크립터에서 원시 소켓 옵션 인트린직을 감싸는 유닛 네임스페이스 정적 메서드입니다:

| 메서드 | 시그니처 | 동작 |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | `fd`에서 논블로킹 모드를 활성화합니다. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | 블로킹 모드를 복원합니다. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | `SO_REUSEADDR`를 활성화합니다. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | `TCP_NODELAY`를 활성화합니다(Nagle 알고리즘 비활성화). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | `SO_KEEPALIVE`를 활성화합니다. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | 대기 중인 소켓 오류(`SO_ERROR`)를 읽습니다. |

### `AsyncSocket` — 엔진 기반 소켓 연산 {#asyncsocket-engine-backed-socket-operations}

공유 `IoEngine` 핸들을 감싸 나노초 타임아웃(`-1`은 무기한 대기, `0`은 논블로킹; 유효하지 않은 핸들, 디스크립터, 버퍼 또는 음수 타임아웃은 `-1`을 반환하며 길이 0인 읽기 또는 쓰기는 `0`을 반환)으로 준비 상태 기반의 accept, read, write 연산을 수행합니다:

| 메서드 | 시그니처 | 동작 |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | 소켓 연산을 `engine`에 바인딩합니다. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | `listen_fd`에서 들어오는 연결을 대기하고 수락된 fd 또는 `-1`을 반환합니다. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 읽기 가능 상태를 대기하고 최대 `len`바이트를 원시 버퍼 주소 `buf`로 읽습니다. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 쓰기 가능 상태를 대기하고 원시 버퍼 주소 `buf`에서 최대 `len`바이트를 씁니다. |

---

## 유틸리티 타입 (`protocols.vr` 정의) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 항상 0바이트; Read와 AsyncRead를 구현
type ByteRepeat is { byte: Byte };   // 지정된 바이트를 무한히 반환; Read, AsyncRead, 및 byte(&self) -> Byte를 구현
type Sink is ();                     // 모든 입력을 버리는 라이터; Write와 AsyncWrite를 구현

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader`와 `ByteRepeat`는 `core.async.io_protocols`에서 `AsyncRead`를 구현하며(`Sink`는 `AsyncWrite`를 구현), 따라서 `read_async`, `write_async`, `flush_async`에 직접 전달할 수 있습니다. `ByteRepeat.byte(&self) -> Byte`는 비공개 필드를 노출하지 않고 설정된 바이트를 읽습니다.

메모리 내 `Cursor<T>`는 `core.io.buffer`에 `public type Cursor<T> is BufferCursor<T>;`로 표준 정의되어 있습니다(`core.io.buffer`에서 마운트하십시오).

### 어댑터 리더 {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T를 끝까지 읽은 후 U를 읽음
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### 이터레이터 {#iterators}

`core.io`의 모든 I/O 이터레이터(`BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components`, `PathIter`)는
`Iterator`와 `IntoIterator`를 모두 구현하므로, 각 이터레이터를 `for` 루프에서
직접 구동할 수 있습니다(`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## 알려진 제한 사항 {#open-defects}

`core.io` 전반에 걸쳐 다음 제한 사항이 적용됩니다:

| 영역 | 제한 사항 |
|---|---|
| 프로토콜 메서드 디스패치 | 단순 이름 가림(bare-name shadowing)으로 인해 `protocols.vr`에 정의된 어댑터(`EmptyReader`, `Sink`)의 `Read`/`Write`/`Seek`/`BufRead` 메서드가 잘못 디스패치될 수 있습니다. |
| `Path.file_name` | 후행 경로 구분자는 문자/바이트 경계 주변에서 주의 깊은 처리가 필요합니다. |
| 표준 스트림 잠금 | `Stdin.lock`, `Stdout.lock` 및 `Stderr.lock`은 상호 배제 없이 마커 래퍼로 동작합니다. |
| `FileType` | POSIX 장치/FIFO/소켓 파일 타입 대신 4가지 배리언트(`File`, `Dir`, `Symlink`, `Unknown`)만 노출합니다. |
| `Command` / `Output` | `Command.{spawn, output, status}` 및 `run`은 `IoResult<T>` 대신 `Result<_, Text>`를 반환하며, `Output.stdout`/`stderr`는 원시 바이트 대신 `Text`를 반환합니다(`stdout_bytes`/`stderr_bytes` 필드가 원시 바이트를 보관합니다). |
| `ExitStatus` (Windows) | 원시 Windows 프로세스 종료 코드를 직접 저장합니다(`is_exited()`는 항상 `true`, `is_signaled()`는 항상 `false`, `signal()`은 `0`). |
| `IoEngine` | 크로스 플랫폼 비동기 I/O 멀티플렉싱(`io_uring` / `kqueue` / IOCP)은 여전히 부분적으로만 지원됩니다. |

:::caution{title="Windows File I/O 런타임 커버리지"}

`core/io/file.vr`은 `core.sys.windows.kernel32` 및 `core.sys.common`을 통해 Windows 파일 연산(`windows_open_file`, `windows_close_file`, `read_descriptor`, `write_descriptor`, `windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`, `truncate`)을 바인딩하며, `core/io/fs.vr`은 Windows 디렉터리, 메타데이터, 삭제, 이름 변경, 하드 링크, 정규화(`canonicalize`), 현재 디렉터리 및 `ReadDir` 연산을 바인딩합니다.
그러나 `File`과 `fs`에 대한 실제 종단 간 런타임 적합성 테스트는 현재 **Linux와 macOS**에서 실행되며, Windows 런타임 실행은 CI 러너에서 아직 검증되지 않았습니다.

:::

---

## 관련 문서 {#cross-references}

- **[net](/ko/docs/stdlib/net)** — TCP/UDP 소켓은 `Read`/`Write`/`AsyncRead`/`AsyncWrite`를 구현합니다.
- **[async](/ko/docs/stdlib/async)** — 비동기 I/O를 구동하는 실행기(executor)입니다.
- **[text](/ko/docs/stdlib/text)** — 파일에서 읽은 텍스트를 파싱 / 포맷팅합니다.
- **[sys](/ko/docs/stdlib/sys)** — `fs.*`의 기반이 되는 V-LLSI 시스템 콜입니다.
