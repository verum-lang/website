---
sidebar_position: 1
title: "io"
description: "ファイル、パス、標準入出力、プロセス、Read/Write プロトコル、バッファ付き I/O。"
status: partial
status_detail: "インタプリタの適合性テストでは、I/O サブモジュール全体におけるデータのみのパスと構築パスをカバーしています。Reader、Writer、Cursor、および File の read/write/seek は、マウントスコープを考慮したメソッドディスパッチの制限を依然として受けています。実 I/O およびプロセス実行には個別のフィクスチャによるカバレッジが必要です。"
status_defects:
  - area: "io.protocols"
    summary: "デフォルトの Read/Write アダプタディスパッチおよび Cursor エイリアスの回帰テストはインタプリタ下で合格。ネイティブ Tier-1 のパリティは完全検証待ち"
  - area: "io.file"
    summary: "Windows の File システムコールはソースレベルで kernel32/common ラッパーをバインド済み。Windows ランナー上でのネイティブ実行時動作は未検証"
  - area: "io.fs"
    summary: "FileType は POSIX 特殊ファイル種別全体ではなく 4 バリアント（File、Dir、Symlink、Unknown）を公開"
  - area: "io.process"
    summary: "Command.{spawn,output,status} は IoResult<T> ではなく Result<_, Text> を返し、Output.stdout は生バイト列ではなく Text を返す"
  - area: "io.engine"
    summary: "IoEngine.poll による非同期 I/O ポーリングはプラットフォーム間で引き続き部分的"
locale: "ja"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/ja/docs/stdlib/io"
---

# `core.io` — ファイル、パス、ストリーム、プロセス {#core-io-files-paths-streams-processes}

ファイル I/O、パス操作、標準ストリーム、子プロセス、バッファ付きストリーム、および `Read`/`Write`/`Seek`/`BufRead` プロトコルファミリーを提供します。`core.io` は **Ring 2（`data`）** に位置し、非同期 I/O プロトコル（`AsyncRead`、`AsyncWrite`、`AsyncBufRead`）は [`core.async.io_protocols`](/ja/docs/stdlib/async)（Ring 3）に配置されています。

### プレリュード（`core.io.prelude`） {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` は以下を再エクスポートします：

- **エラー:** `IoError`、`IoResult`
- **同期プロトコル:** `Read`、`Write`、`BufRead`（`AsyncRead` と `AsyncWrite` は `core.io.prelude` ではなく `core.async.io_protocols` にあります）
- **型:** `File`、`BufReader`、`BufWriter`、`Path`、`PathBuf`
- **関数:** `print`、`println`、`eprint`、`eprintln`、`read_to_string`、`read_line`、`exists`、`is_file`、`is_dir`、および（Linux、macOS、Windows 上で）`read_dir`

`core.io` アンブレラレベルでは、`core.io.copy` は `core.io.buffer` のストリームコピーヘルパーであり（ファイル間のコピーには `core.io.fs.copy` を使用してください）、`Cursor<T>` は `core.io.buffer` からマウントされます。

## I/O 抽象化の選択 {#choosing-an-io-abstraction}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| 汎用的なバイト／行ストリームおよび構造化された I/O エラー分類 | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| 明示的なフラグによる OS ファイルのオープン、作成、読み取り、または書き込み | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| システムコールのオーバーヘッド削減やインメモリバイトバッファ内のシーク | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| パスの操作、ディレクトリの走査、およびパーミッション／メタデータの検査 | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| 標準コンソールストリームまたは外部 OS 子プロセスの起動 | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| ノンブロッキング非同期ストリームまたはプラットフォームのイベント多重化（kqueue / epoll / IOCP） | [`core.async.io_protocols`](/ja/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## クイックスタート {#quick-start}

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

## よくある I/O レシピ {#common-io-recipes}

| 作業内容 | API | モジュール |
|---|---|---|
| ファイル全体を読み書きする | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| 繰り返される小さな読み書きをバッファリングする | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| シーク可能なインメモリバイトバッファ | `BufferCursor<T>`（エイリアス `Cursor<T>`） | `core.io.buffer` |
| ファイルシステムパスの構築と検査 | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| ディレクトリの走査とメタデータの検査 | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| 子プロセスを起動する | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| ノンブロッキング非同期ストリーム I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## サブモジュールのステータス {#submodule-status}

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind`（20 バリアント）、`StreamError`、`SeekFrom`、POSIX `errno` マッピング、および `IoResult` をカバー。一部のプロトコルメソッドディスパッチは引き続き bare-name シャドウの制限を受けます。 |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — バッファ容量定数（`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64`）および `FdReader`、`BufferCursor`（`Cursor<T>`）、`BufReader`、`BufWriter` の構築。 |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — `Path` のイミュータブルなサーフェス（`parent`、`file_name`、`file_stem`、`extension`、`starts_with`、`ends_with`、`strip_prefix`）、`Component` バリアント、および `PathBuf` の構築と `push` 変更操作。 |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — ファクトリ関数（`stdin`/`stdout`/`stderr`）、ロックラッパー、および `print`/`println`/`eprint`/`eprintln`。ロックラッパーは相互排他のないマーカーハンドルとして動作します。 |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*` 定数、`OpenOptions` 流暢ビルダー、および `File.options` ファクトリ、ならびにクロスプラットフォームの Linux/macOS/Windows システムコールバインディング（現在、実行時テストは POSIX ホスト上で実行）。 |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType`（4 バリアント）、`Permissions` モードのラウンドトリップ、ならびに POSIX および Windows のディレクトリ・メタデータ・`ReadDir` 操作。 |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio`（3 バリアント）、POSIX `waitpid` エンコーディングに基づく `ExitStatus`、および `Command` 流暢ビルダー。 |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — read、write、flush フューチャーの構築、および所有型 `WriteFuture<W>.await` の保留・部分進捗・空バッファ・`WriteZero`・I/O エラーにわたるポーリング。 |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — 容量定数および `IoEvent` の `Read`/`Write`/`ReadWrite` フラグ則。 |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `StreamError` のエイリアス `IoError`、および `core.io.*` 経由での `IoErrorKind` / `SeekFrom` / `IoResult` / `print` の到達性。 |

| ソースファイル | 内容 |
|---|---|
| `protocols.vr` | `Read`、`Write`、`Seek`、`BufRead` プロトコル。`StreamError`、`IoErrorKind`（20 バリアント）、`IoResult<T>`、`SeekFrom`、`EmptyReader`、`ByteRepeat`、`Sink`、`Chain`、`Take`、`BytesIter`、`LinesIter`、`SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`、`ReadFuture<R>`、`WriteFuture<W>`、`FlushFuture<W>`、`read_async`、`write_async`、`flush_async` |
| `file.vr` | `File`、`OpenOptions`、`AsyncFile`、`AsyncBufReader`、`BufReader`、`BufWriter`、`O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`、`read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async` |
| `stdio.vr` | `Stdin`、`Stdout`、`Stderr`（およびロック）、`print`/`println`/`eprint`/`eprintln`、`read_line`、`read_int`、`read_float` |
| `path.vr` | `Path`、`PathBuf`、`Component`（5 バリアント: Prefix, RootDir, CurDir, ParentDir, Normal）、`MAIN_SEPARATOR`、`normalize`、`join`、`file_name`、`file_stem`、`extension`、`parent` |
| `fs.vr` | `Metadata`、`FileType`（4 バリアント: File, Dir, Symlink, Unknown）、`DirEntry`、`ReadDir`、`WalkDir`、`Permissions`、ファイルシステム操作（metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir） |
| `buffer.vr` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（エイリアス `Cursor<T>`）、`FdReader`、`IntoInnerError<W>`、`copy`、`read_all`、`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`、`Child`、`ExitStatus`、`Output`、`Stdio`（3 バリアント: Inherit, Piped, Null）、`run` |
| `engine.vr` | `IoEngine`、`IoEvent`、`Socket`、`AsyncSocket`、`IO_ENGINE_DEFAULT_CAPACITY=256`、`IO_ENGINE_MAX_CAPACITY=65536`、`IO_ENGINE_MAX_POLL_EVENTS=4096`、プラットフォーム別マルチプレクサ（kqueue / epoll / IOCP） |

---

## エラー型 {#error-types}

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
    | Other;             // 包括的エラー（任意で message フィールドを持つ）

type IoResult<T> is Result<T, StreamError>;

// 公開エイリアス: IoError == StreamError。どちらの名前も同じ値を受け付けます。
type IoError is StreamError;
```

### コンストラクタ {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX 安定コードを固定
StreamError.from_errno(errno: Int) -> StreamError            // from_raw_os_error のエイリアス
StreamError.from_os(err: OSError) -> StreamError             // プラットフォーム OS エラーから変換
```

### アクセサ {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX 安定 errno テーブル {#posix-stable-errno-table}

これらのコードは、すべてのプラットフォームで同一の `IoErrorKind` を生成します。

| errno | コード | kind |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

このテーブル外のコードは、プラットフォームごとに `@cfg` で分岐する `io_error_kind_from_os_code` を通じてディスパッチされます — Linux と macOS は数値的に衝突する形で重複しているため（例: Linux の EAGAIN=11 は macOS の EDEADLK=11 と衝突する）、単一の共有テーブルでは暗黙のうちに誤分類してしまいます。完全なプラットフォーム別ディスパッチャについては [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) を参照してください。

---

## Read / Write / Seek / BufRead プロトコル {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // デフォルト実装
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // デフォルト実装; EINTR をリトライ
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // デフォルト実装
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

連結されたリーダー（chained reader）は、両方の入力リーダーを所有します。空の出力先への読み取りは、どちらのリーダーも呼び出さずに 0 を返します。最初のリーダーがエラーを返した場合、次の非空の読み取りでそのリーダーをリトライします。最初のリーダーが非空の出力先に対して 0 を返すと、それ以降のデータはすべて 2 番目のリーダーから取得されます。

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // デフォルト実装; EINTR をリトライ
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // デフォルト実装
}
```

ライターは `write` または `flush` の間に自身の状態を更新できます。ライターへの借用はメソッドが返るときに終了します。バッファリングを行う実装は、呼び出し後に必要なバイト列を所有します。

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // デフォルト実装
    fn rewind(&mut self) -> IoResult<()>;                             // デフォルト実装
    fn stream_len(&mut self) -> IoResult<Int>;                        // デフォルト実装
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // デフォルト実装
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` は指定されたリストにバイト列を追記し、最初に一致した区切り文字を含めます。追記されたバイト数を返します。区切り文字の後ろにある残りのバイトは、次の読み取りで引き続き利用可能です。入力の終端に達し、1 バイトも追記されなかった場合は 0 を返します。

### 非同期バリアント {#async-variants}

```verum
// core/async/io_protocols.vr — これらのプロトコルは POLL ベースです。
// ユーザーが実装する対象であり、メソッドに `async fn` はありません。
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

フューチャーを作成するには `read_async(reader, input)`、`write_async(writer, bytes)`、および `flush_async(writer)` を使用します。`write_async(writer, bytes)` を await すると、合計バイト数またはライターの I/O エラーが返されます。

`poll_write` の各呼び出しは、未書き込みバイト列を含む所有権付きのリストをライターに渡します。ライターはそのリストを保持できます。`Poll.Pending` を返した場合、進捗は 0 として報告され、次のポーリングでは同じウィンドウが再試行されます。ライターが正の部分カウントを返すと、フューチャーはタスクを起床させ、次のポーリングで残りのサフィックスを送信します。空の入力は 0 で完了します。非空の入力に対して 0 カウントを返した場合は `WriteZero` が発生します。負のカウント、または提示されたウィンドウより大きいカウントを返した場合は `InvalidData` が発生します。

所有型の `WriteFuture<W>`（たとえば `WriteFuture<TcpStream>.await`）を await すると、埋め込み標準ライブラリアーカイブに対してコンパイルされる際に、ジェネリックおよび別名化された型エイリアス越しに `IoResult<Int>` の出力が直接解決されます。ライターやバッファを所有せずローカルのストリームやバッファを借用するフューチャーは、借用検査（`E312`）により拒否されます。

:::caution{title="利便性メソッド名はプロトコルではなく具体的な型に存在します"}

`AsyncRead`、`AsyncWrite`、および `AsyncBufRead` はポーリングベースのプロトコルであり、`read_to_end_async`、`write_all_async`、`shutdown_async`、`read_line_async`、`lines_async`、および `AsyncLines` はこれらのプロトコルには存在しません。非同期の利便性メソッドは具体的な型に定義されています。

| 操作 | メソッド | 型 |
|---|---|---|
| 次の行を非同期に読み取る | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| 残りのバイト列を非同期に読み取る | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| すべてのバイト列を非同期に書き込む | `write_all(&[Byte])` | `AsyncFile` |
| 残りの UTF-8 テキストを非同期に読み取る | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` は `0` で EOF を表すバイト数ではなく、`Maybe.None` で EOF を示す `Maybe<Text>` を返します。行を非同期に反復処理するには明示的なループを記述してください。

`AsyncFile` および `BufReader<FdReader>.next_line_async` はポーリング側スレッド上で同期ファイル I/O を実行します（"sync-under-async"）。

:::

`AsyncFile` はポーリング側スレッド上で同期 `File` 操作をラップします。`core.io.engine.IoEngine.poll` を経由する直接の `io_uring` / `kqueue` / IOCP レディネスルーティングは引き続き部分的です。

---

## ファイル操作 {#file-operations}

### ファイルを開く {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // 読み取り専用
File.create(path: &Text) -> IoResult<File>          // 切り詰め/新規作成して書き込み
File.create_new(path: &Text) -> IoResult<File>      // すでに存在する場合は失敗

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // すでに存在する場合は失敗
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### File メソッド {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Read、Write、Seek、Drop、Clone を実装
```

### 利便性ヘルパー（ファイルレベル） {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

トップレベルの `core.io` アンブレラは、裸の関数名が `Read.read` や `Write.write` のプロトコルメソッドをシャドウしないよう、`file.read` を `read_file` として、`file.write` を `write_file` として再エクスポートしています。

`core.io.file.read_async(&path).await` はファイル全体のバイト列を返します（空ファイルの場合は空のリスト）。存在しないファイルを開くと、`kind` が `IoErrorKind.NotFound` である I/O エラーになります。

`AsyncFile` はその記述子を所有し、スコープを抜けると閉じられます。`get_ref()` と `get_mut()` は基礎となる `File` を借用します。`into_inner()` はラッパーを消費し、開かれた記述子を返却する `File` に移譲します。

### オープンフラグ定数（POSIX 安定） {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

修飾ビット（CREAT/EXCL/TRUNC/APPEND）はそれぞれ単一ビットがセットされており、互いに素（pairwise-disjoint）です — `core-tests/io/file/property_test.vr` の `law_modifier_flags_pairwise_disjoint` によって検証されています。

---

## バッファ付き I/O {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // デフォルト容量 8192
BufReader.with_capacity(capacity: Int, R)           // MIN=64 にクランプ
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // デフォルト容量 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // バッファリング済みバイト数
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // '\n' でフラッシュ

// ヘルパー
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` は EOF まで読み取り、次のブロックを読み取る前に各書き込みを完了させます。コピーされたバイト数を返します。`read_all` はソースの順序でバイト列を返します。どちらのヘルパーも中断された読み取りをリトライし、デフォルトの `write_all` は中断された書き込みをリトライします。リーダーまたはライターが負のカウントや提供されたスライスを超えるバイト数を報告した場合は `InvalidData` となります。バイトが残っているにもかかわらず書き込み数が 0 だった場合は `WriteZero` となります。

部分書き込み（short write）の後にエラーが発生した場合、`BufWriter` は未書き込みのサフィックスを保持します。`flush()` をリトライすると、その先頭バイトから再開されます。`into_inner()` が `IntoInnerError` を返した場合、その `into_inner()` メソッドでバッファ付きライターを回収できます。

`LineWriter.write()` は受け付けた入力バイト数を返します。行の一部を受け付けた後にフラッシュが失敗した場合、次の書き込み、明示的なフラッシュ、または `into_inner()` がそのエラーを報告します。報告されたバイト数からリトライしてください。

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` は `core.io.buffer` における `BufferCursor<T>` の正規エイリアスです。
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Cursor<List<Byte>> 向け: Read + Write + Seek + BufRead を実装。
```

所有権付きバイトリストまたは借用されたバイトスライスにおいて、終端または終端を超えて読み取ると 0 を返し、カーソル位置と出力先バイト列はそのまま保持されます。負の読み取り位置は `InvalidInput` を返します。所有権付きリストの場合、`fill_buf()` は EOF で空のスライスを返し、`consume(n)` は最大でも利用可能なバイト数分だけ進みます。

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // 呼び出し側がクローズ
FdReader.from_owned_fd(fd: Int) -> FdReader         // ドロップ時にクローズ
r.raw_fd() -> Int

// Read を実装。内部で EINTR リトライを尊重するランタイムの
// verum_fd_read_chunk にブリッジします。
```

### イディオマティックな行処理 {#idiomatic-line-processing-post-io-1}

> **既知の制限事項 — インタプリタ専用:** AOT コンパイル下では、`BufReader.read_until` の内部ループ `available.iter().enumerate()` が汎用アダプタ越しに内部イテレータの参照規約を失うため、最初の行でフォールトします。したがって、`BufReader.lines()` による行単位の読み取りはインタプリタ専用です。`read_to_string` と `write` はどちらのティアでも動作します。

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

## 標準ストリーム {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// ロック（マーカーラッパー — 相互排他を提供しません）:
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### 出力関数（フリー関数、IoResult なし） {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### 読み取りヘルパー {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // 改行トリム済み
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path と PathBuf {#path-and-pathbuf}

`Path` は `Text` を保持するイミュータブルな Verum 値であり、`PathBuf` はそのミュータブル版です。どちらも有効な UTF-8 です。

### 構築 {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### 検査 {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: "/" で開始 ; Windows: ドライブレターまたは UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // is_absolute() のエイリアス

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // 拡張子を除いた file_name
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // コンポーネント単位
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // fs にアクセス
p.is_file() -> Bool / p.is_dir() -> Bool           // シンボリックリンクには fs.is_symlink(&p) を使用
```

### 変更（PathBuf） {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // セパレータ付きで追加
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // ルートの場合は false を返す
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows ドライブレター（例: "C:"）または UNC
    | RootDir                   // 先頭の "/" または "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Prefix/Normal は Some、それ以外は None
c.to_text() -> Text             // RootDir → "/"、CurDir → "." など
```

`PathBuf.as_path()` は所有権付きの `Path` を返します。呼び出し側はバッファがスコープを抜けた後もそれを保持できます。バッファを変更しても、返されたパステキストには影響しません。

### 正規化 {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // 構文的な "." / ".." の解決、fs アクセスなし
fs.canonicalize(&path) -> IoResult<PathBuf>   // シンボリックリンクを解決（ディスクにアクセス）
```

構文的な正規化は、各通常パスコンポーネントの UTF-8 バイト列を保持します。`.` を削除し、各 `..` に対して直前のコンポーネントを取り消します。絶対パスはルートで停止します。相対パスは先頭の `..` コンポーネントを保持し、結果が空になる場合は `.` になります。Unix では、バックスラッシュは通常のファイル名文字として扱われます。Windows パスはドライブまたは UNC プレフィックスを使用し、コンポーネント間のセパレータとしてどちらの記号も受け付けます。

### 定数 {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## ファイルシステム操作 {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // シンボリックリンクを辿る
fs.symlink_metadata(&path) -> IoResult<Metadata>     // シンボリックリンクを辿らない
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // mkdir -p 相当
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // 空である必要あり
fs.remove_dir_all(&path) -> IoResult<()>            // 再帰的削除
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // コピーされたバイト数を返す
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // DirEntry のイテレータ
fs.walk_dir(&path) -> IoResult<WalkDir>             // 再帰的走査

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Linux、macOS、および Windows では `core.io.fs`、`core.io`、または `core.io.prelude` から `read_dir` をインポートしてください。FreeBSD ではこのイテレータは利用できません。Windows 実装はワイドパスを使用し、不正な UTF-16 名を拒否します。Windows でのディレクトリ走査とリンク解決にはエンドツーエンドの検証が不足しています。

ダングリングリンクには独自のメタデータがあります。それに対して `symlink_metadata` を呼び出すと、`is_symlink()` がセットされた値が返されます。`metadata` を呼び出すと、存在しないターゲットの参照によるエラーが返されます。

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

| メソッド | 戻り値 |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |

> **注記:** 4 バリアントの `FileType` は、POSIX の 8 種類（ブロック/キャラクタデバイス/FIFO/ソケットは `Unknown` に集約）を統合しています。完全なセットを必要とするコンシューマは、低レベル stat インターフェースを通じてプラットフォームのファイルモードビットを検査する必要があります。POSIX の `S_IS*` テストはビット分類を記述するものであり、それ自体は libc のリンクを必要としません。

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // PERM_MASK (0o7777) でビットマスク済み
p.readonly() -> Bool                     // 所有者の書き込みビット (S_IWUSR) が未設定
p.set_readonly(readonly: Bool)
```

> **注記:** `@cfg(unix)` 配下で定義されており、Windows 相当の実装は提供されていません。

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

再帰的なディレクトリ走査を行い、`IoResult<DirEntry>` を生成します。

---

## プロセス {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // コード 0 で正常終了
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // シグナル終了でない場合は 0
es.code() -> Int                 // WEXITSTATUS、is_exited() が真のときのみ意味を持つ

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // 流暢ビルダー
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

> **既知の制限事項:** `Command` のメソッドおよび `run` は `IoResult<_>` ではなく `Result<_, Text>` を返すため、`core.io` の他の部分が保持している構造化された `IoErrorKind` 値が失われます。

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

### 簡易実行 {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## I/O エンジン（`core.io.engine`） {#i-o-engine-core-io-engine}

`kqueue`（macOS/BSD）、`epoll`（Linux）、または IOCP（Windows）を介したプラットフォームネイティブの非同期 I/O 多重化であり、低レベルのソケット設定（`Socket`）およびエンジン駆動の非同期ソケット操作（`AsyncSocket`）と組み合わせて提供されます。内部的に `core.net.*` およびノンブロッキング I/O ルーティングパスで使用されます。

### `IoEngine` と `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // [default, MAX_CAPACITY] にクランプ

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 でブロック、0 でノンブロッキング
e.is_ready(fd: Int, event: IoEvent) -> Bool         // 非消費型の準備状態プローブ
e.take_ready(fd: Int, event: IoEvent) -> Bool       // 消費型の準備状態プローブ
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — ソケットオプションヘルパー {#socket-socket-option-helpers}

ファイル記述子上の生ソケットオプション組み込み関数をラップするユニット名前空間の静的メソッド群です：

| メソッド | シグネチャ | 振る舞い |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | `fd` でノンブロッキングモードを有効にします。 |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | `fd` をブロッキングモードに戻します。 |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | `SO_REUSEADDR` を有効にします。 |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | `TCP_NODELAY` を有効にします（Nagle アルゴリズムを無効化）。 |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | `SO_KEEPALIVE` を有効にします。 |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | 保留中のソケットエラー（`SO_ERROR`）を読み取ります。 |

### `AsyncSocket` — エンジン仲介型ソケット操作 {#asyncsocket-engine-backed-socket-operations}

共有 `IoEngine` ハンドルをラップし、ナノ秒単位のタイムアウト（`-1` は無期限ブロック、`0` はノンブロッキング；無効なハンドル、記述子、バッファ、または負のタイムアウトは `-1` を返し、長さ 0 の読み取りまたは書き込みは `0` を返します）を指定して準備状態駆動の accept、read、および write 操作を実行します：

| メソッド | シグネチャ | 振る舞い |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | ソケット操作を `engine` に紐づけます。 |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | `listen_fd` 上の着信接続を待機し、accept された fd または `-1` を返します。 |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 読み取り可能になるまで待機し、生バッファアドレス `buf` へ最大 `len` バイトを読み取ります。 |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | 書き込み可能になるまで待機し、生バッファアドレス `buf` から最大 `len` バイトを書き込みます。 |

---

## ユーティリティ型（`protocols.vr` 内） {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 常に 0 バイト；Read と AsyncRead を実装
type ByteRepeat is { byte: Byte };   // 指定されたバイトを永遠に返す；Read、AsyncRead、および byte(&self) -> Byte を実装
type Sink is ();                     // すべての入力を破棄するライター；Write と AsyncWrite を実装

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` と `ByteRepeat` は `core.async.io_protocols` で `AsyncRead` を実装しており（`Sink` は `AsyncWrite` を実装）、`read_async`、`write_async`、および `flush_async` に直接渡すことができます。`ByteRepeat.byte(&self) -> Byte` はプライベートフィールドを公開せずに設定されたバイトを読み取ります。

メモリ上の `Cursor<T>` は `core.io.buffer` で `public type Cursor<T> is BufferCursor<T>;` として正規定義されています（`core.io.buffer` からマウントしてください）。

### アダプタリーダー {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T を完全に読んだ後、U を読む
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### イテレータ {#iterators}

`core.io` のすべての I/O イテレータ（`BytesIter<R>`、`LinesIter<R>`、`SplitIter<R>`、`StdinLines`、`ReadDir`、`WalkDir`、`Ancestors`、`Components`、`PathIter`）は `Iterator` と `IntoIterator` の両方を実装しているため、いずれも `for` ループで直接駆動できます（`for anc in path.ancestors() { ... }`、`for entry in fs.read_dir(&dir)? { ... }`）。

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## 既知の制限事項 {#open-defects}

`core.io` 全体には以下の制限事項があります。

| 領域 | 制限事項 |
|---|---|
| プロトコルメソッドディスパッチ | bare-name シャドウにより、`protocols.vr` で定義されたアダプタ（`EmptyReader`、`Sink`）上の `Read`/`Write`/`Seek`/`BufRead` メソッドが誤ディスパッチされる場合があります。 |
| `Path.file_name` | 末尾のパスセパレータでは、文字・バイト境界に関する注意深い扱いが必要です。 |
| 標準ストリームのロック | `Stdin.lock`、`Stdout.lock`、`Stderr.lock` は相互排他のないマーカーラッパーとして動作します。 |
| `FileType` | POSIX のデバイス・FIFO・ソケット種別ではなく、4 つのバリアント（`File`、`Dir`、`Symlink`、`Unknown`）を公開しています。 |
| `Command` / `Output` | `Command.{spawn, output, status}` および `run` は `IoResult<T>` ではなく `Result<_, Text>` を返し、`Output.stdout`/`stderr` は生バイト列ではなく `Text` を返します（生バイト列は `stdout_bytes`/`stderr_bytes` フィールドに保持されます）。 |
| `ExitStatus`（Windows） | Windows プロセスの生終了コードを直接格納します（`is_exited()` は常に `true`、`is_signaled()` は常に `false`、`signal()` は `0`）。 |
| `IoEngine` | クロスプラットフォームな非同期 I/O 多重化（`io_uring` / `kqueue` / IOCP）は引き続き部分的です。 |

:::caution{title="Windows 向け File I/O の実行時カバレッジ"}

`core/io/file.vr` は `core.sys.windows.kernel32` および `core.sys.common` を通じて Windows のファイル操作（`windows_open_file`、`windows_close_file`、`read_descriptor`、`write_descriptor`、`windows_seek_file`、`windows_duplicate_file`、`file_size`、`full_fsync`、および `truncate`）をバインドしており、`core/io/fs.vr` は Windows のディレクトリ、メタデータ、削除、リネーム、ハードリンク、正規化、カレントディレクトリ、および `ReadDir` 操作をバインドしています。ただし、`File` と `fs` のライブなエンドツーエンド実行時適合性テストは現在 **Linux および macOS** 上で実行されており、Windows での実行時動作は CI ランナー上で未検証のままです。

:::

---

## 相互参照 {#cross-references}

- **[net](/ja/docs/stdlib/net)** — TCP/UDP ソケットは `Read`/`Write`/`AsyncRead`/`AsyncWrite` を実装しています。
- **[async](/ja/docs/stdlib/async)** — 非同期 I/O を駆動するエグゼキュータ。
- **[text](/ja/docs/stdlib/text)** — ファイルから読み取ったテキストのパース / フォーマット。
- **[sys](/ja/docs/stdlib/sys)** — `fs.*` の基盤となる V-LLSI システムコール。
