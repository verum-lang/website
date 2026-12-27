---
title: 파일 I/O
description: 동기 및 비동기 방식으로 파일을 읽고 쓰고 스트리밍하며 메타데이터를 검사하고 순회합니다.
locale: "ko"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/ko/docs/cookbook/file-io"
---

# 파일 I/O {#file-i-o}

Verum은 파일 연산을 `core.io` 아래의 두 보완 모듈로 나누어 제공합니다:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile`, 그리고 `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` 등의 편의 함수)은 경로를 `&Text`로 받습니다.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`, `set_permissions`)는 경로를 `&Path`로 받습니다.

전체 API 레퍼런스는 [`stdlib/io`](/ko/docs/stdlib/io)를 참고하십시오.

## 빠른 시작 {#quick-start}

`core.io.file.write`로 UTF-8 텍스트를 기록하고 `read_to_string`으로 다시 읽어 내용을 검증한 다음 `core.io.fs.remove_file`로 임시 파일을 삭제합니다:

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## 파일을 줄 단위로 읽기 {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="알려진 제한 사항 — AOT 환경에서의 BufReader.lines()"}
인터프리터는 모든 줄을 정상적으로 읽지만, AOT 바이너리는 `reader.lines()`를 순회할 때 첫 번째 반복에서 `BufReader.read_until` 내부의 오류(fault)가 발생합니다. 줄 단위 `BufReader.lines()` 순회는 현재 인터프리터에서만 지원됩니다. `fs.read_to_string` 후 `Text.lines()`를 호출하는 방식은 두 티어 모두에서 동작하며, `reader.next_line()`은 `BufRead.read_until` 슬라이스 순회 경로를 우회합니다.
:::

`BufReader.new(file)`는 기본적으로 8 KiB 버퍼로 리더를 감쌉니다. 대용량 순차 작업에서는 더 큰 버퍼를 할당하십시오:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## 파일 전체를 한 번에 읽기 {#read-the-whole-file-at-once}

파일이 메모리에 무리 없이 들어가는 크기라면 `core.io.fs`(`&Path` 인자) 또는 `core.io.file`(`&Text` 인자)의 일괄(one-shot) 헬퍼를 사용하십시오:

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // 바이트:
    let _bytes: List<Byte> = fs.read(path)?;

    // 텍스트 (UTF-8 검증 — 유효하지 않으면 InvalidData 반환):
    let text: Text = fs.read_to_string(path)?;

    // 줄 목록 — 즉시 구체화(eagerly materialized):
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

사용 가능한 메모리보다 큰 파일의 경우 전체를 메모리에 로드하지 말고 `BufReader`로 청크 단위로 스트리밍하십시오.

## 파일 쓰기 {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // 명시적으로 플러시
    Result.Ok(())
}
```

### 원자적 쓰기 {#atomic-writes}

`File.create`와 `flush` 사이에 크래시가 발생하면 불완전한 파일이 남습니다. 중요한 데이터는 형제 임시 파일에 쓰고 플러시한 뒤 디스크에 동기화(sync)하고 제자리에 이름 바꾸기(rename)를 수행하십시오. POSIX는 같은 파일시스템 내에서의 rename이 원자적(atomic)임을 보장합니다:

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // 버퍼 -> File
        w.get_ref().sync_data()?;                       // File -> 디스크
    }
    fs.rename(&tmp.as_path(), path)?;                   // 원자적 교체
    Result.Ok(())
}
```

`sync_data`는 OS에 파일 데이터를 안정적인 저장 장치로 플러시하도록 요청합니다. 이 호출이 없으면 `flush`가 반환된 후에도 바이트가 OS 페이지 캐시에만 남아 있을 수 있습니다.

## 파일에 이어 쓰기 {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## 주의사항 — flush 누락 {#pitfall-forgetting-to-flush}

`BufWriter`의 `Drop` 구현은 최선 노력(best-effort) 플러시를 수행하면서 모든 I/O 오류를 무시합니다(`let _ = self.flush_buf()`). 중요한 쓰기 작업에서는 오류가 전파될 수 있도록 라이터가 스코프를 벗어나기 전에 항상 `.flush()?`를 호출하십시오:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // 오류 전파
    Result.Ok(())
}
```

## 복사, 이름 바꾸기, 삭제 {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // 파일시스템 내 원자적 이동
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // 비어 있지 않으면 실패
    fs.remove_dir_all(dir)?;                            // 재귀적 삭제
    Result.Ok(())
}
```

## 디렉터리 나열 {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir`은 `List`를 즉시 구체화하지 않고 스트리밍 `ReadDir` 이터레이터를 반환합니다. `Path`를 얻으려면 `entry.path()`, `&Text`를 얻으려면 `entry.file_name()`, `FileType`은 `entry.file_type()`, `Metadata`는 `entry.metadata()?`를 호출하십시오.

### 재귀 순회 {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()`은 `IoResult`가 아니라 `FileType`을 직접 반환합니다.

## 파일 메타데이터 {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs`는 Unix 초를 `Int`로 반환합니다.
    // `permissions()`는 `Permissions`를 반환하며, 숫자 모드 비트를 얻으려면 `.mode()`를 호출합니다.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## 심볼릭 링크 {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // 심볼릭 링크 생성
    let _meta = fs.symlink_metadata(link_path)?;        // 링크를 따라가지 않음
    fs.read_link(link_path)                             // IoResult<PathBuf> 반환
}
```

## 권한 {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // `Permissions.from_mode(mode)`로 `Permissions`를 생성합니다.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // 현재 모드를 읽고 실행 비트를 설정한 뒤 다시 기록합니다:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## 메모리 매핑 파일 {#memory-mapped-files}

:::caution{title="제공되지 않음"}
`core.io`에는 메모리 매핑 모듈이 포함되어 있지 않습니다(`core.io.mmap`, `Mmap`, `MmapMut`는 존재하지 않습니다). 대용량 파일을 한꺼번에 로드하지 않고 스캔하려면 `BufReader`를 통해 고정 크기 청크를 읽으십시오:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // 바이트 서브슬라이스 `&mut chunk[..]`를 `read`에 전달합니다.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## 비동기 I/O {#async-i-o}

`core.io.file`은 전용 핸들 타입인 `AsyncFile`과 함께, 모두 `&Text`를 인자로 받는 네 개의 일괄 비동기 자유 함수(`read_to_string_async`, `read_async`, `write_async`, `write_bytes_async`)를 제공합니다:

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>`는 `File`과 같은 `Read` 핸들을 감싸며
    // `next_line_async()`를 제공합니다.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="AsyncFile 및 next_line_async의 실행 모델"}
`AsyncFile`(`open`, `create`, `open_with_options`, `read`, `write`, `read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) 및 `BufReader.next_line_async`는 동기 `File` 연산을 감싸며 폴링(polling) 스레드에서 실행됩니다. `AsyncFile`은 `Read`를 구현하지 않으므로 `BufReader.new`에는 `File`(또는 `FdReader`)을 전달하십시오. 플랫폼별 논블로킹 I/O 폴링(Linux의 `io_uring`, macOS의 `kqueue`, Windows의 `IOCP`)이 필요하다면 `core.io.engine`을 직접 사용하십시오.
:::

`core.io.file`의 일괄 비동기 자유 함수는 다음과 같습니다:

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## 오류 처리 {#error-handling}

`IoError`는 `StreamError { kind: IoErrorKind, message: Maybe<Text> }`의 타입 별칭입니다. `core.io.IoErrorKind`에 대해 `e.kind()`를 검사하십시오:

| `IoErrorKind` 배리언트 | 일반적인 파일 I/O 원인 |
|---|---|
| `NotFound` | 경로가 존재하지 않음(`ENOENT`). |
| `PermissionDenied` | 읽기, 쓰기 또는 실행 권한이 없음(`EACCES`). |
| `AlreadyExists` | 이미 존재하는 경로에 `create_new(true)` 호출(`EEXIST`). |
| `InvalidInput` | 유효하지 않은 경로, 플래그 또는 인자(`EINVAL`). |
| `InvalidData` | `read_to_string` 또는 `next_line`에서 유효하지 않은 UTF-8 발견. |
| `Interrupted` | 시그널이 시스템 콜을 중단함(`EINTR`). |
| `UnexpectedEof` | 읽기를 완료하기 전에 파일 끝(EOF)에 도달함. |
| `WriteZero` | 쓰기 호출이 0바이트를 기록하고 완료됨. |
| `OutOfMemory` | 할당 또는 커널 메모리 고갈(`ENOMEM`). |
| `Unsupported` | 현재 대상 플랫폼에서 지원되지 않는 연산. |
| `Other` | 분류되지 않은 OS 또는 I/O 오류(`e.message()` 확인). |

`IoError`는 `Display`를 구현하므로 `f"{e}"`로 읽기 쉬운 진단 메시지를 출력할 수 있습니다. 오류 전파 패턴은 [language/error-handling](/ko/docs/language/error-handling)을 참고하십시오.

## 가상 파일시스템으로 테스트하기 {#testing-with-a-virtual-filesystem}

`core.io.fs`와 `core.io.file`은 OS 파일시스템 호출을 직접 실행합니다. 디스크를 건드리지 않고 단위 테스트에서 파일시스템 접근을 격리하려면 `core.context.standard`의 표준 `FileSystem` 컨텍스트(`read_text`, `read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`)를 대상으로 작성하십시오. 표준 라이브러리는 내장 인메모리 프로바이더를 기본 제공하지 않으므로 테스트에서 직접 가벼운 맵 기반 구현을 제공합니다:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

`provide FileSystem = ... in { ... }`로 테스트 구현을 바인딩하면 `using [FileSystem]`으로 타입 지정된 호출자가 호스트 파일시스템 대신 메모리에서 읽게 됩니다.

## 참고 항목 {#see-also}

- **[`stdlib/io`](/ko/docs/stdlib/io)** — `Read`, `Write`, `BufRead`, `BufReader`, `BufWriter` 및 `AsyncFile`.
- **[`stdlib/text`](/ko/docs/stdlib/text)** — `Text.from_utf8`, 줄 순회 및 인코딩 헬퍼.
- **[`stdlib/sys`](/ko/docs/stdlib/sys)** — 경로, 환경 변수 및 파일 디스크립터.
- **[CLI 도구 튜토리얼](/ko/docs/tutorials/cli-tool)** — 파일 I/O를 설정 및 리포팅과 결합한 프로젝트.
