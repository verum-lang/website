---
sidebar_position: 1
title: "io"
description: "ファイル、パス、標準入出力、プロセス、Read/Write プロトコル、バッファ付き I/O。"
status: partial
status_detail: "インタプリタの適合性テストでは、I/O サブモジュール全体におけるデータのみのパスと構築パスをカバーしています。Reader、Writer、Cursor、および File の read/write/seek は、マウントスコープを考慮したメソッドディスパッチの制限を依然として受けています。実 I/O およびプロセス実行には個別のフィクスチャによるカバレッジが必要です。"
status_defects:
  - area: "io.protocols"
    summary: "Sink.write / EmptyReader.read / Cursor.read が sys_read/sys_write に誤ディスパッチする（bare-name シャドウ）"
  - area: "io.protocols"
    summary: "Cursor<T> が二重定義されている（protocols.vr + buffer.vr のエイリアス）"
  - area: "io.protocols"
    summary: "IoResult<T> に対する `?` 演算子が Err 伝播時に StreamError.kind を失う"
  - area: "io.path"
    summary: "ネストされた構造体フィールド経由の PathBuf.push で Text 等価性のドリフトが発生する（長さに対する局所修正は適用済み、eq ドリフトは残存）"
  - area: "io.file"
    summary: "実 I/O には一時ディレクトリ / フィクスチャハーネスが必要"
  - area: "io.fs"
    summary: "FileType に 4 バリアントしかない（POSIX 8 種に対してブロック/キャラクタデバイス/FIFO/ソケットが未公開）"
  - area: "io.process"
    summary: "Command.{spawn,output,status} が IoResult<T> ではなく Result<_,Text> を返し、Output.stdout がバイト列ではなく Text を返す"
  - area: "io.engine"
    summary: "IoEngine.new/destroy にはサンドボックス化されたテストハーネスが必要であり、engine.poll による真の非同期 I/O は計画段階のまま"
locale: "ja"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/ja/docs/stdlib/io"
---

# `core.io` — ファイル、パス、ストリーム、プロセス {#core-io-files-paths-streams-processes}

ファイル I/O、パス操作、標準ストリーム、プロセス、および `Read`/`Write`/`Seek`/`BufRead` プロトコルファミリーを提供します。同期版と非同期版の両方が用意されています。

## サブモジュールのステータス {#submodule-status}

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — 60 件以上のテストで IoErrorKind の 20 バリアント、StreamError、SeekFrom、POSIX 安定 errno テーブル、IoResult を固定検証。Reader/Writer/Cursor のメソッドディスパッチ（#io-1）により 11 件が @ignore。 |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — 定数（DEFAULT_BUF_CAPACITY=8192、MIN_BUF_CAPACITY=64）および FdReader、BufferCursor、BufReader、BufWriter の構築をテスト。メソッドサーフェス（#io-1）により 7 件が @ignore。 |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — 40 件以上のテストで Path のイミュータブルなサーフェス（parent、file_name、file_stem、extension、starts_with、ends_with、strip_prefix）、Component の 5 バリアント、PathBuf の構築を固定検証。PathBuf のミュータブルなサーフェス（push/pop/set_extension）は #io-4 により一部制限。 |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — ファクトリ関数（stdin/stdout/stderr）、ロック構築、print/println/eprint/eprintln（実動作、パニックなし）。read/write メソッドは #io-1 により制限。 |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — O_* 定数（POSIX 安定値）、OpenOptions 流暢ビルダー、File.options ファクトリ。ファイル I/O は #io-1 + #io-8（一時ディレクトリハーネス）により制限。 |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — FileType 4 バリアント + 述語、Permissions モードのラウンドトリップ。実ファイルシステム操作は #io-1 + #io-8 により制限。 |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — Stdio 3 バリアント、POSIX waitpid エンコーディングに基づく ExitStatus、Command 流暢ビルダー。実プロセス起動は #io-1 + #io-8 により制限。 |
| `async_protocols.vr` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — read、write、flush フューチャーの構築。書き込みポーリングでは保留、部分進捗、完了、および I/O エラーをカバー。 |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — 容量定数および IoEvent の Read/Write/ReadWrite フラグ則。エンジンのライフサイクルは #io-16（サンドボックス化テストハーネス）により制限。 |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — IoError = StreamError エイリアスを検証済み。`core.io.*` 経由での IoErrorKind / SeekFrom / IoResult / print 関数の到達性を確認。 |

| ソースファイル | 内容 |
|---|---|
| `protocols.vr` | `Read`、`Write`、`Seek`、`BufRead` プロトコル。`StreamError`、`IoErrorKind`（20 バリアント）、`IoResult<T>`、`SeekFrom`、`EmptyReader`、`ByteRepeat`、`Sink`、`Cursor<T>`、`Chain`、`Take`、`BytesIter`、`LinesIter`、`SplitIter` |
| `async_protocols.vr` | `AsyncRead`、`AsyncWrite`、`AsyncBufRead`、`ReadFuture<R>`、`WriteFuture<W>`、`FlushFuture<W>`、`read_async`、`write_async`、`flush_async` |
| `file.vr` | `File`、`OpenOptions`、`BufReader`、`BufWriter`、`O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`、`read`、`read_to_string`、`write`、`write_bytes` |
| `stdio.vr` | `Stdin`、`Stdout`、`Stderr`（およびロック）、`print`/`println`/`eprint`/`eprintln`、`read_line`、`read_int`、`read_float` |
| `path.vr` | `Path`、`PathBuf`、`Component`（5 バリアント: Prefix, RootDir, CurDir, ParentDir, Normal）、`MAIN_SEPARATOR`、`normalize`、`join`、`file_name`、`file_stem`、`extension`、`parent` |
| `fs.vr` | `Metadata`、`FileType`（4 バリアント: File, Dir, Symlink, Unknown）、`DirEntry`、`ReadDir`、`WalkDir`、`Permissions`、ファイルシステム操作（metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir） |
| `buffer.vr` | `BufReader<R>`、`BufWriter<W>`、`LineWriter<W>`、`BufferCursor<T>`（エイリアス `Cursor<T>`）、`FdReader`、`IntoInnerError<W>`、`copy`、`read_all`、`DEFAULT_BUF_CAPACITY=8192`、`MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`、`Child`、`ExitStatus`、`Output`、`Stdio`（3 バリアント: Inherit, Piped, Null）、`run` |
| `engine.vr` | `IoEngine`、`IoEvent`、`IO_ENGINE_DEFAULT_CAPACITY=256`、`IO_ENGINE_MAX_CAPACITY=65536`、`IO_ENGINE_MAX_POLL_EVENTS=4096`、プラットフォーム別マルチプレクサ（kqueue / epoll / IOCP） |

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

:::caution{title="利便性メソッド名はプロトコルではなく具体的な型に存在します"}

`read_to_end_async`、`write_all_async`、`shutdown_async`、`read_line_async`、および `lines_async` は `core/` 内のどこにも存在しませんが、以前は本ブロックでこれら 5 つすべてをプロトコルメソッドとして宣言していました。他の 3 つのページもそれを前提に書かれていたため、本サイトから `reader.read_line_async(&mut line).await` をコピーした場合は、それが原因です。

これらの**機能自体は**存在します — ただし異なる名前で、具体的な型の上に定義されています。

| 期待した名前 | 実際に呼び出すもの | 定義先の型 |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

1 行目の**戻り値の形状**の変化に注意してください。架空の `read_line_async` がバイト数を返し `0` が EOF を意味していたのに対し、`next_line_async` は `Maybe<Text>` を返し `Maybe.None` が EOF となります。名前だけを 1 対 1 で置き換えたコードは無限ループに陥ります。

`lines_async` および `AsyncLines` 型には対応するものが存在しないため、ループを自分で記述してください。また、現在の `AsyncFile` の非同期メソッドは内部的には同期処理（sync-under-async）であり（`next_line_async` は文字通り `self.next_line()` です）、これは下の段落の注意事項と同じです。

:::

現在の非同期 I/O 実装はワーカースレッド上で同期 I/O を実行しています（"sync-under-async"）— `core.io.engine.IoEngine.poll` を経由する真の `io_uring` / `kqueue` / IOCP ルーティングはロードマップ上にあります（タスク #io-15）。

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

// Read、Write、Seek、AsyncRead、AsyncWrite を実装
```

### 利便性ヘルパー（ファイルレベル） {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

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

修飾ビット（CREAT/EXCL/TRUNC/APPEND）はそれぞれ単一ビットがセットされており、互いに素（pairwise-disjoint）です — `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint` によって検証されています。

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
bw.buffer_len() -> Int                              // 現在バッファリングされているバイト数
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
// `Cursor<T>` は `BufferCursor<T>` のエイリアスです（未解決欠陥 §1 参照 — protocols.vr の Cursor とのエイリアス衝突）。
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

### イディオマティックな行処理（#io-1 以降） {#idiomatic-line-processing-post-io-1}

> **未解決欠陥 — このパターンは AOT 下でクラッシュします。**
> `docs/by-example/19-file-io` で確認された動作です。インタプリタはすべての行を出力し、AOT バイナリもファイルの読み書き自体は正しく行いますが、最初の反復で `BufReader.read_until` の内部でフォールトします。フォールトアドレスはデータそのものです — `line one…` で始まるファイルでは `0x6c`（`'l'`）で、`Zebra…` で始まるファイルでは `0x5a`（`'Z'`）で、どちらも同じ命令においてフォールトします — すなわち、ループは参照を期待する箇所で要素の**値（VALUE）**を参照外ししています。原因は 1 層下にあります。`read_until` は `available.iter().enumerate()` を走査しますが、汎用イテレータアダプタが内部プロデューサの使用した参照規約を消去してしまいます。この問題が解消されるまで、行単位の読み取りはインタプリタ専用です。`read_to_string` と `write` はどちらのティアでも影響を受けません。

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

## 標準ストリーム {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// ロック（現在は no-op マーカー — 実際の相互排他はありません、タスク #io-7 参照）:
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
Path.from_str(s: &str) -> Path                     // 生文字列リテラル

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **未解決欠陥** (#io-4): 相対コンポーネントの `PathBuf.push` では、セパレータ+サフィックス連結後に Text 等価性のドリフトが発生します。バイト内容自体は正しく（`/home/user` + `docs` で長さ 15）、しかし push で構築した形式とリテラルで構築した形式との間で直接 `Text.eq` を行うと失敗します — おそらくネストされた構造体フィールドアクセスを経由する push/push_str チェーンにおいて、Text の不変条件（スモールストリングインライン状態またはハッシュキャッシュ）が保持されていないことが原因です。長さに対する局所修正は適用済みであり（以前は 28 → 現在は 15）、等価性ドリフトは [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr) で固定されています。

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

Linux、macOS、および Windows では `core.io.fs`、`core.io`、または `core.io.prelude` から `read_dir` をインポートしてください。FreeBSD ではこのイテレータは利用できません。Windows 実装はワイドパスを使用し、不正な UTF-16 名を拒否します。Windows でのディレクトリ走査とリンク解決には、まだテストが必要です。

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |

> **注記** (#io-10): 4 バリアントの FileType は、POSIX の 8 種類（ブロック/キャラクタデバイス/FIFO/ソケットは Unknown に集約）を統合しています。完全なセットを必要とするコンシューマは、低レベル stat インターフェースを通じてプラットフォームのファイルモードビットを検査する必要があります。POSIX の `S_IS*` テストはビット分類を記述するものであり、それ自体は libc のリンクを必要としません。

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // PERM_MASK でビットマスク済み
p.readonly() -> Bool                     // 書き込みビットが一切セットされていない
p.set_readonly(readonly: Bool)
```

> **注記** (#io-11): Windows 相当の実装はまだありません。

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

type Output is { ... };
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

> **未解決欠陥** (#io-13): `Command` は `IoResult<_>` ではなく `Result<_, Text>` を返します — `core.io` の他の部分が保持している構造化された `IoErrorKind` 情報が失われます。将来のリリースで `IoResult<T>` へ移行予定です。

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

### 簡易実行 {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## I/O エンジン（非同期マルチプレクサ） {#i-o-engine-async-multiplexer}

`kqueue`（macOS/BSD）、`epoll`（Linux）、または IOCP（Windows）を介したプラットフォームネイティブの非同期 I/O です。内部的に `core.net.*` および長期的な非同期 I/O ルーティングパスで使用されます。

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

## ユーティリティ型（`protocols.vr` 内） {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // 常に 0 バイト
type ByteRepeat is { byte: Byte };   // 指定されたバイトを永遠に返す
type Sink is ();                     // すべての入力を破棄するライター
type Cursor<T> is { inner: T, pos: Int };  // メモリ上の Read/Write/Seek

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **未解決欠陥** (#io-2): `Cursor<T>` は `buffer.vr` 内でもエイリアス `Cursor<T> = BufferCursor<T>` として定義されています。マウント箇所における先勝ち解決（first-wins resolution）により、一方の定義が他方を黙って上書き選択します。回避策として、特定の 1 つのパスから直接インポートしてください。

### アダプタリーダー {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T を完全に読んだ後、U を読む
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### イテレータ {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## 未解決の欠陥 {#open-defects}

以下の欠陥クラスは `core-tests/io/<sub>/audit.md` で追跡されています。

| タグ | タイトル | スコープ |
|---|---|---|
| #io-1 | メソッドディスパッチ向けのマウントスコープを考慮した `lookup_function` | VBC（Verum バイトコード）コード生成 3–5 日。protocols.vr 定義型上の Read/Write/Seek/BufRead メソッドディスパッチをブロック |
| #io-2 | protocols.vr と buffer.vr 間の `Cursor<T>` 重複解消 | #io-1 後の標準ライブラリリファクタ 0.5 日 |
| #io-4 | ネストされた構造体フィールド経由の `PathBuf.push` における Text 等価性ドリフト | 部分的な局所修正は適用済み。より深い VBC（Verum バイトコード）コード生成作業 2–3 日 |
| #io-5 | `Path.file_name` 末尾セパレータの文字・バイト混同リスク | 標準ライブラリ 0.5 日 |
| #io-7 | `Stdin.lock` / `Stdout.lock` / `Stderr.lock` への真の排他ロック実装 | 標準ライブラリ 1–2 日 |
| #io-8 | core-tests における一時ディレクトリ / フィクスチャハーネス | インフラ 1 日 |
| #io-9 | Windows オープンフラグマッピング（O_BINARY など） | 標準ライブラリ 0.5 日 |
| #io-10 | POSIX 8 種類 FileType 拡張の設計決定 | API 設計 |
| #io-11 | Windows 向け Permissions 実装 | 標準ライブラリ 1–2 日 |
| #io-12 | `Output.stdout_bytes` / `stderr_bytes` 生アクセサ | 標準ライブラリ 0.5 日 |
| #io-13 | `Command.{spawn,output,status}` の `IoResult<T>` への移行 | 標準ライブラリ 1 日 |
| #io-14 | `ExitStatus` における完全な 32 ビット Windows 終了コード対応 | 標準ライブラリ 0.5 日 |
| #io-15 | io_uring / kqueue / IOCP を用いた真の非同期 I/O | core.io.engine 1–2 週間 |
| #io-16 | サンドボックス化された `IoEngine` テストハーネス | インフラ 1 日 |

:::danger{title="Windows ファイル I/O は未実装です"}

上の Windows 関連の 2 行（#io-9 オープンフラグマッピング、#io-11 パーミッション）は、動作する移植の最後の仕上げのように見えます。しかしそうではありません。**Windows のファイル層はまったく存在せず**、その数値は簡単に確認できます。`core/sys/windows/kernel32.vr` は合計で**3 つ**の `public fn safe_*` ラッパーしか宣言しておらず、そのうちファイル操作は正確に 1 つ（`safe_close`）だけです。`open`、`read`、`write`、`lseek`、`fstat`、`fsync`、`ftruncate`、および `dup` には呼び出すためのラッパーが存在せず、`core/io/file.vr` も `core/io/fs.vr` もそれらをバインドできません。`file.vr` の `@cfg(target_os = "windows")` マウントブロックは `safe_close`、`Stat`、およびフラグ定数のみをバインドしており、それ以外は何もありません。`fs.vr` のブロックは `GetFileAttributesW` という 1 つの名前（本体のない生の extern 宣言）だけをバインドしていますが、実際には一度も呼び出していないため、Windows ファイルシステムサーフェス全体が、どこからも到達されない 1 つの関数の 1 つのマウントだけという状態になっています。

したがって、このページでファイル、ディレクトリ、およびパスについて記述されている内容はすべて **Linux および macOS** 向けです。パスのパース（`Path`、`PathBuf`、`Prefix`、`MAIN_SEPARATOR`）は純粋なテキスト操作であるためどこでも動作し、上記の Windows 向け表記が実在するのもそのためです。しかし、ファイルを開くことはできません。

ギャップ表から推測させるのではなく、#io-9 の「0.5 日」という見積もりを頼りに Windows へ出荷した読者が実行時に初めて気付くことがないよう、ここに明記しています。

:::

---

## 相互参照 {#cross-references}

- **[net](/ja/docs/stdlib/net)** — TCP/UDP ソケットは `Read`/`Write`/`AsyncRead`/`AsyncWrite` を実装しています。
- **[async](/ja/docs/stdlib/async)** — 非同期 I/O を駆動するエグゼキュータ。
- **[text](/ja/docs/stdlib/text)** — ファイルから読み取ったテキストのパース / フォーマット。
- **[sys](/ja/docs/stdlib/sys)** — `fs.*` の基盤となる V-LLSI システムコール。
