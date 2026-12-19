---
sidebar_position: 3
title: sys
description: "V-LLSI カーネルブートストラップ — 直接システムコール、I/O エンジン、プラットフォーム抽象化。"
status: partial
locale: "ja"
canonicalId: "stdlib/sys"
canonicalSha256: "5b2d6a541326baec"
slug: "/ja/docs/stdlib/sys"
---

# `core.sys` — V-LLSI カーネルブートストラップ {#core-sys-v-llsi-kernel-bootstrap}

`sys` は、`io`、`net`、`async`、`mem` などの上位モジュールで使用される最下位レベルの OS インターフェースです。

**V-LLSI** = Verum Low-Level System Interface（Verum 低レベルシステムインターフェース）。生成される AOT ランタイム境界は以下のとおりです。

- **Linux**: `syscall6` を介した直接 `syscall` 命令。
- **macOS**: `libSystem.B.dylib`（Mach + Darwin）を介した Apple の安定 ABI。
- **Windows**: `kernel32.dll` + `ntdll.dll`。
- **Embedded** / **no_runtime**: スタックアロケータ、システムコールなし、非同期用スタブ。

これらは生成コードに対する要件であり、現在のすべての AOT パスが適合していることを主張するものではありません。ホストインタプリタは、CLI の移植性と一貫した API セマンティクスを前提として、libc やシステムライブラリを使用する場合があります。[AOT の libc 非依存ステータスとホスト互換性境界](/ja/docs/architecture/no-libc-architecture)を参照してください。

ほとんどのユーザーコードが `sys` を直接インポートすることはありません。このページはランタイム開発者、ドライバ作成者、カーネルエンジニア向けです。

| 領域 | ファイル |
|---|---|
| 共通型 | `common.vr` |
| 生システムコールバインディング | `core/intrinsics/runtime/os.vr`（移行後の正規の配置先。`core/sys/raw.vr` は廃止されました）。 |
| ラップ済み操作 | `file_ops.vr`、`time_ops.vr`、`net_ops.vr`、`process_ops.vr`、`context_ops.vr`（いずれも `core.intrinsics.runtime.os.{...}` から生の組み込み関数をマウントします）。 |
| I/O 抽象化 | `io_engine.vr` |
| 初期化 | `init.vr` |
| シグナル | `signal.vr` |
| ハードウェア制御 | `bitfield.vr`、`mmio.vr`、`interrupt.vr` |
| バイト範囲ファイルロッキング | `locking/mod.vr`（アフィン RAII 型 `LockHandle`） |
| クラッシュセーフな永続化 | `durability.vr`（`full_fsync`、`sync_directory`） |
| 代替ランタイム | `embedded.vr`、`no_runtime.vr` |
| Linux (`@cfg(target_os="linux")`) | `syscall.vr`、`arch.vr`、`errno.vr`、`auxv.vr`、`io.vr`、`mem.vr`、`thread.vr`、`time.vr`、`tls.vr`、`bpf/`（eBPF マップ + プログラムローダ）。x86_64 と aarch64 の両方をサポートします — アーキテクチャ固有のシステムコール番号は `arch.vr` に配置され、`syscall.vr` によって再エクスポートされます。x86_64 専用のレガシーシステムコール（`open`、`stat`、`mkdir`、…）は `@cfg(target_arch="x86_64")` の背後にゲートされており、移植性の高い `*at` バリアント（`openat`、`newfstatat`、`mkdirat`、…）は両方で利用可能です。 |
| macOS (`@cfg(target_os="macos")`) | `libsystem.vr`、`mach.vr`、`io.vr`、`errno.vr`、`thread.vr`、`time.vr`、`tls.vr` |
| Windows (`@cfg(target_os="windows")`) | `kernel32.vr`、`ntdll.vr`、`io.vr`、`errno.vr`、`thread.vr`、`time.vr`、`tls.vr`、`ntstatus.vr`、`winsock2.vr` |

---

## プラットフォーム別カバレッジ {#platform-coverage}

`core.sys` はライブラリ内で最下位のレイヤーであり、オペレーティングシステムに対する薄いラッパーをプラットフォームごとにゲートして提供します。利用できる機能はビルド対象のプラットフォームによって異なり、プラットフォーム間の差はあらかじめ計画しておく必要があるほど大きく開いています。

:::caution{title="モジュールおよびターゲットごとのカバレッジの違い"}

以下の表は記録されたモジュール監査をまとめたものであり、最新のクロスプラットフォーム再検証ではありません。各行はそれぞれのモジュールページおよびリンクされた監査とあわせてお読みください。インタプリタスイートに合格しても、ネイティブ環境や Windows サポートが確立されたことにはなりません。特に以下の点にご注意ください。

* Windows のファイルレイヤーは未完成です。たとえば、`core.io.file` は Windows 用のファイル位置定数を選択しますが、依然として Windows 実装を欠くファイル操作に依存しています。Windows にはディレクトリイテレータとワイドパスバインディングがありますが、Windows 上での実行時動作は未検証のままです。詳細は[ファイル I/O](./io.md)を参照してください。
* いくつかの `core.sys` サーフェスはインタプリタ経由でのみ到達可能です。標準ライブラリのサブモジュールをマウントするプログラムに対する事前コンパイル（AOT）パスについては別の課題であり、このページでは扱いません。

:::

## 共通型 {#common-types}

`OSError` は公開フィールドである `code` と `message` を通じてプラットフォーム固有の生の失敗データを公開します。`OSError.from_code(code)` はネイティブコードからエラーを構築し、`OSError.new(code, message)` は指定された診断メッセージを保持します。`kind()` はコンパイルターゲットに応じた `OSErrorKind` カテゴリを返します。このカテゴリ型は `core.sys.error` と `core.sys.common` から利用できます。

分類には Linux の errno、macOS の errno、または Windows の WinError 定数（Windows ドメインにおける Winsock エラーを含む）が使用されます。異なるシステム間で同じ整数値であっても、同じ失敗を意味するとは限りません。`would_block()` と `interrupted()` はこのターゲット固有の分類を使用します。認識されないコードや分類テーブルが宣言されていないターゲットでは `OSErrorKind.Unknown` が返されますが、元の `Int` コードとメッセージはそのまま利用可能です。診断テキストによってカテゴリが決まることはありません。

| 型 | 意味 |
|------|---------|
| `OSError` | ネイティブの `code: Int` および `message: Text` を持ち、`kind()` による移植性のある分類を提供します。 |
| `FileDesc` | `Int` ファイル記述子をラップする独立した型です。 |
| `IOVec` | ベクタ I/O 用のバイトバッファのアドレスと長さです。 |
| `PageSize` | `USize` のエイリアスです。 |
| `MemProt` | 読み取り・書き込み・実行の権限です。`MemProt` 上で `NONE`、`READ`、`READ_WRITE`、`READ_EXEC`、または `READ_WRITE_EXEC` を使用します。 |
| `MapFlags` | 共有および配置フラグです。`MapFlags.PRIVATE_ANON` はプライベートな匿名マッピングを作成し、`MapFlags.SHARED` はファイルバックのマッピングを共有します。 |

### 定数 {#constants}

```verum
const PAGE_SIZE: Int = 4096;                 // aarch64 では 16384 の場合あり
const PAGE_SHIFT: Int = 12;
const MAX_CONTEXT_SLOTS: Int = 32;
const CONTEXT_STACK_DEPTH: Int = 256;
```

---

## クロスプラットフォームのファイル・乱数ヘルパー — `sys.common` {#cross-platform-file-random-helpers-sys-common}

単一のシグネチャの下で `sys.linux` / `sys.darwin` / `sys.windows` にディスパッチする、プラットフォーム非依存のシステムコールラッパーです。これらは純粋 Verum 標準ライブラリモジュール（`core.database.sqlite`、`core.security.aead`、`core.io.file`）が実際に呼び出す形式です。

```verum
// ファイル I/O — すべて位置指定であり、fd オフセットを変更しない
fn pread(fd: FileDesc, buf: &mut [Byte], offset: Int) -> Result<Int, OSError>
fn pwrite(fd: FileDesc, buf: &[Byte], offset: Int) -> Result<Int, OSError>

// ファイルメタデータ
fn file_size(fd: FileDesc) -> Result<Int, OSError>
fn truncate(fd: FileDesc, length: Int) -> Result<(), OSError>
fn access(path: &[Byte], mode: Int) -> Result<Bool, OSError>   // F_OK / R_OK / W_OK / X_OK

// 永続化
fn full_fsync(fd: FileDesc) -> Result<(), OSError>            // macOS では F_FULLFSYNC、Linux では fdatasync
fn sync_directory(path: &[Byte]) -> Result<(), OSError>

// バイト範囲アドバイザリファイルロック（POSIX fcntl / Win LockFileEx）
fn try_lock_region(fd: FileDesc, kind: FcntlLockKind, start: Int, len: Int) -> Result<(), OSError>
fn unlock_region(fd: FileDesc, start: Int, len: Int) -> Result<(), OSError>

// 暗号学的乱数生成 — getrandom / SecRandomCopyBytes / BCryptGenRandom
fn random_bytes(buf: &mut [Byte]) -> Result<(), OSError>
```

すべてのラッパーは `IntrinsicHint.RequiresPermission` を持ちます。ケイパビリティチェックは呼び出し側の責任です（通常は `sys.permissions` 経由で行います）。エラーは、生の errno とローカライズされたメッセージを含む**型付きの `OSError`** として返されます。

## ページアライメント {#page-alignment}

```verum
fn page_align_up(x: Int) -> Int
fn page_align_down(x: Int) -> Int
fn is_page_aligned(x: Int) -> Bool
```

---

## OS メモリ {#os-memory}

直接の mmap / VirtualAlloc（CBGR（ケイパビリティ付き世代参照）をバイパス）：

```verum
unsafe fn os_alloc(size: Int) -> Int                           // 仮想アドレスを返す
unsafe fn os_free(addr: Int, size: Int)
unsafe fn os_alloc_aligned(size: Int, align: Int) -> Int
unsafe fn os_alloc_huge(size: Int, huge_page_size: Int) -> Int
unsafe fn os_protect(addr: Int, size: Int, prot: MemProt)
unsafe fn os_advise(addr: Int, size: Int, advice: MemAdvice)   // madvise
```

```verum
type MemAdvice is
    | Normal | Random | Sequential
    | WillNeed | DontNeed
    | Free | Remove | DontFork
    | HugePage | NoHugePage;
```

これらは `mem` 内のセグメントアロケータの基盤となります。

---

## スレッド {#threads}

```verum
fn get_thread_id() -> Int                          // OS ネイティブ TID
fn thread_self() -> ThreadHandle
fn thread_yield()                                   // sched_yield / Sleep(0)
fn thread_spawn(entry: fn(*mut Byte), arg: *mut Byte, stack_size: Int) -> Result<ThreadHandle, OSError>
fn thread_join(handle: ThreadHandle) -> Result<(), OSError>
fn thread_detach(handle: ThreadHandle) -> Result<(), OSError>
fn num_online_cpus() -> Int
```

### TLS（スレッドローカルストレージ） {#tls-thread-local-storage}

```verum
unsafe fn tls_get_base() -> *mut Byte              // TCB ベース
unsafe fn tls_slot_get(slot: Int) -> Maybe<Int>
unsafe fn tls_slot_set(slot: Int, value: Int)
unsafe fn tls_slot_clear(slot: Int)
unsafe fn tls_slot_has(slot: Int) -> Bool

unsafe fn tls_frame_push() -> Result<(), ContextError>
unsafe fn tls_frame_pop() -> Result<(), ContextError>

unsafe fn tls_read_ptr<T>(slot: Int) -> *const T
unsafe fn tls_write_ptr<T>(slot: Int, value: *const T)
unsafe fn tls_read_i32(slot: Int) -> Int32
unsafe fn tls_write_i32(slot: Int, value: Int32)
unsafe fn tls_read_usize(slot: Int) -> USize
unsafe fn tls_write_usize(slot: Int, value: USize)
```

---

## コンテキストシステム（V-LLSI ストレージ） {#context-system-v-llsi-storage}

動的な `using` / `provide` システムは、そのスタックを TLS スロットに格納します。

```verum
type ContextError is
    | StackOverflow
    | StackUnderflow
    | SlotOccupied
    | SlotEmpty
    | InvalidSlot;

fn ctx_get(slot: Int) -> Maybe<Int>;
fn ctx_get_mut(slot: Int) -> Maybe<&mut Int>;
fn ctx_set(slot: Int, value: Int);
fn ctx_has(slot: Int) -> Bool;
fn ctx_clear(slot: Int);
fn ctx_push_frame() -> Result<(), ContextError>;
fn ctx_pop_frame() -> Result<(), ContextError>;
```

ユーザーコードは `provide` / `using` を介してこれとやり取りします — [言語 → コンテキストシステム](/ja/docs/language/context-system)を参照してください。

### `core.sys.context_ops` — 生の V-LLSI TLS + DI サーフェス {#core-sys-contextops-raw-v-llsi-tls-di-surface}

`core.sys.context_ops` 内の薄いラッパーは、上記の型付き `ctx_*` API の 1 層下に位置します。生の `Int` キーのスロットまたは type_id を受け取り、基盤となるインタプリタ / AOT 組み込み関数へそのまま渡します。このサーフェスはランタイム実装コードからのみ使用し、ユーザーコードでは代わりに型付きの `ctx_*` ファミリを使用してください。

```verum
public let TLS_SLOT_COUNT: Int = 256;                  // V-LLSI スレッドごとのアリーナ上限

public fn tls_get(slot: Int) -> Int                    // TLS スロットを読み取る
public fn tls_set(slot: Int, value: Int)               // TLS スロットに書き込む

public fn context_provide(type_id: Int, value: Int)    // DI 値をプッシュする
public fn context_get(type_id: Int) -> Int             // type_id に対する最新の provide を取得する
public fn context_end(type_id: Int)                    // 最新の provide をポップする

public fn defer_register(cleanup_fn: fn(Int) -> Int, arg: Int)
public fn defer_execute()                              // 先頭をポップ（Tier-1 ではコールバックを呼び出す）
public fn defer_depth() -> Int
public fn defer_run_to(depth: Int)                     // スタックを depth まで切り詰める
```

#### Tier-0 と Tier-1 の契約 {#tier-0-vs-tier-1-contract}

| 操作 | Tier 0（インタプリタ） | Tier 1（AOT） |
|---|---|---|
| `tls_set` / `tls_get` | `state.context_stack` 経由でラウンドトリップ | スレッドごとの TCB 経由でラウンドトリップ |
| `context_provide` / `context_get` / `context_end` | `state.context_stack` 経由でラウンドトリップ | スレッドごとの TCB 経由でラウンドトリップ |
| `defer_register` / `defer_run_to` / `defer_depth` | `(fn_id, arg)` スタックを保持 — 深さ追跡が正確 | スタック + クリーンアップコールバックのディスパッチを保持 |
| `defer_execute`（コールバック呼び出し） | **呼び出されない** — インタプリタは間接的な `fn(Int) -> Int` ディスパッチを合成できない | コールフレーム機構経由で呼び出される |

インタプリタの配線はこのブランチで完了しました — 修正前は上記のすべての生組み込み関数が定数 0/nil を返し、Tier 0 下の V-LLSI コンテキストアリーナが完全に無反応のままでした。適合性レポートについては `core-tests/sys/context_ops/audit.md` を参照してください。

---

## 値型 — `sys.io_engine` {#value-types-sys-ioengine}

以下の I/O エンジンプロトコルで使用される篩型付き値型です。

```verum
public type Port is UInt16;
public type BoundPort is Port where |p| p > 0;

public type EngineDuration is (UInt64);           // 常に非負
public type NonZeroDuration is EngineDuration where |d| d.0 > 0;

public type TimeSpec is { tv_sec: Int64, tv_nsec: Int64 };

public type Fd is (Int32);
public type ValidFd is Fd where |fd| fd.0 >= 0;
```

### `EngineDuration` のコンストラクタとアクセサ {#engineduration-constructors-and-accessors}

| コンストラクタ | 戻り値 |
|---|---|
| `EngineDuration.from_nanos(n: UInt64)` | `EngineDuration` |
| `EngineDuration.from_micros(n: UInt64)` | `n * 1_000` ns |
| `EngineDuration.from_millis(n: UInt64)` | `n * 1_000_000` ns |
| `EngineDuration.from_secs(n: UInt64)` | `n * 1_000_000_000` ns |
| `EngineDuration.ZERO` | `0` ns |
| `EngineDuration.MAX` | `UInt64.MAX` ns（約 584 年） |
| `MAX_PRACTICAL_DURATION` | `365 * 86400 * 1_000_000_000`（上限 1 年） |

| アクセサ | 戻り値 |
|---|---|
| `d.as_nanos()` | `d.0`（恒等） |
| `d.as_millis()` | `d.0 / 1_000_000` |
| `d.as_secs()` | `d.0 / 1_000_000_000` |
| `d.is_zero()` | `d.0 == 0` |
| `d.saturating_add(other)` | `EngineDuration.MAX` で飽和 |
| `d.saturating_sub(other)` | `EngineDuration.ZERO` を下限とする |
| `d.to_timespec()` | POSIX `timespec` への射影 |

### `Fd` の述語 {#fd-predicates}

| メソッド | セマンティクス |
|---|---|
| `Fd.INVALID` | センチネル値 `Fd(-1)` |
| `f.as_raw()` | `Int32` アクセサ |
| `f.is_valid()` | `f.0 >= 0` |
| `f.try_as_valid()` | `Maybe<ValidFd>` |
| `f.as_valid()` | `ValidFd`（無効な場合はパニック） |

### 標準記述子 {#standard-descriptors}

```verum
public const STDIN_FD: ValidFd = Fd(0) as ValidFd;
public const STDOUT_FD: ValidFd = Fd(1) as ValidFd;
public const STDERR_FD: ValidFd = Fd(2) as ValidFd;
```

---

## I/O エンジン {#i-o-engine}

```verum
type IOEngine is protocol {
    fn submit(&mut self, ops: &mut [(CompletionOp, UInt64)])
        -> Result<Int{>= 0}, EngineIoError>;
    fn submit_one(&mut self, op: CompletionOp, user_data: UInt64)
        -> Result<(), EngineIoError>;
    fn poll(&mut self, results: &mut [CompletionResult])
        -> Result<Int{>= 0}, EngineIoError>;   // `wait` によるデフォルト実装
    fn wait(&mut self, results: &mut [CompletionResult],
            min_complete: UInt32, timeout: Maybe<EngineDuration>)
        -> Result<Int{>= 0}, EngineIoError>;
    fn wake(&self) -> Result<(), EngineIoError>;
    fn flush(&mut self) -> Result<(), EngineIoError>;
    fn shutdown(&mut self) -> Result<(), EngineIoError>;
}

type CompletionOp is
    | Read  { fd: ValidFd, buf: &mut [Byte], offset: Int64{>= -1} }
    | Write { fd: ValidFd, buf: &[Byte], offset: Int64{>= -1} }
    | ReadV { fd: ValidFd, iovecs: &[IOVec] }
    | WriteV { fd: ValidFd, iovecs: &[IOVec] }
    | Accept { fd: ValidFd, addr: &mut RawSocketAddr }
    | Connect { fd: ValidFd, addr: &RawSocketAddr }
    | Recv { fd: ValidFd, buf: &mut [Byte], flags: Int32 }
    | Send { fd: ValidFd, buf: &[Byte], flags: Int32 }
    | RecvMsg { fd: ValidFd, msg: &mut MsgHdr, flags: Int32 }
    | SendMsg { fd: ValidFd, msg: &MsgHdr, flags: Int32 }
    | Close { fd: Fd }              // ValidFd ではなく Fd — すでに閉じられている場合がある
    | Timeout { ts: TimeSpec }
    | Cancel { user_data: UInt64 }
    | Fsync { fd: ValidFd, datasync: Bool }
    | Poll { fd: ValidFd, events: UInt32 };

type CompletionResult is {
    user_data: UInt64,              // 呼び出し側自身のトークンがそのまま返される
    result: Int32,                  // 負の値 = errno
    flags: UInt32,
};

implement CompletionResult {
    pure fn success(user_data: UInt64, bytes: BytesTransferred) -> CompletionResult;
    pure fn error(user_data: UInt64, errno: ErrnoCode) -> CompletionResult;
    pure fn is_success(&self) -> Bool;
    pure fn is_error(&self) -> Bool;
    pure fn user_data(&self) -> UInt64;
}

type BytesTransferred is UInt32;
type ErrnoCode is Int32 { > 0 };    // 篩型: errno は決して 0 以下にならない

fn create_io_engine(sq_entries: UInt32) -> Result<some E: IOEngine, EngineIoError>;
```

ドライバへ 1 つの操作を転送するには `submit_one(op, user_data)` を使用します。バッチ処理には、操作とその完了タグの可変スライスを借用する `submit(ops)` を使用します。`OpBatch.submit_to` には可変バッチが必要です。その `as_slice()` メソッドは検査用の読み取り専用アクセスを提供します。

ドライバはバッチを順番に処理します。成功カウントは受け付けられたプレフィックスを識別します。最初の操作が失敗した場合、ドライバはエラーを返します。受け付けられた各バッファは、操作が完了するかキャンセルが確認されるまで生存させ続ける必要があります。また、書き込み可能バッファはその期間全体を通じて排他的に保持する必要があります。送信時の可変借用だけでは、未完了の操作のライフタイムは強制されません。

`op_timeout(ts)` は 2 フィールドの `TimeSpec` を値渡しで受け取ります。

Darwin では、2 つのノーオペレーション（no-op）に同じ 64 ビットタグを持たせることができます。それぞれが個別の 0 バイト完了を生成し、`user_data()` は元のタグを返します。同じ wait で即時結果とカーネルタイマーイベントの両方を収集できます。汎用の Darwin 読み取り・書き込み完了は依然としてレディネス通知を使用します。転送バイト数が必要な場合は、記述子の読み取り・書き込み API を使用してください。

`create_io_engine` はキュー深度を受け取り、`some E: IOEngine` を返します。

プラットフォームごとの選択は以下のとおりです。

- **Linux**: `IoUringDriver`（フォールバック: `EpollDriver`）
- **macOS**: `KqueueDriver`
- **Windows**: `IocpDriver`

`op_read(fd, buffer, offset)` および `op_write(fd, buffer, offset)` は符号付きバイトオフセットを保持します。現在のファイル位置から進める場合は `-1`、先頭から開始する場合は `0`、位置指定 I/O の場合は正のオフセットを渡します。どちらのコンストラクタも `-1` 未満のオフセットを拒否します。

macOS では、`KqueueDriver.add_read_oneshot(fd, token)` が 1 回のレディネス通知を登録します。`add_timer(id, milliseconds, token, oneshot)` はタイマーを登録します。`poll(0)` は即座に戻り、正のタイムアウトはミリ秒単位で計測され、負のタイムアウトは無期限に待機します。返されたカウント未満のインデックスに対して `get_event(i)` を読み取ります。完了は元の 64 ビットトークンを運びます。`close()` は記述子を解放し、生存しているドライバをドロップした場合も閉じられます。読み取り可能な記述子であっても、バイトを転送するには読み取り操作が必要です。

`create_io_engine` はバックエンドの初期化失敗を `EngineIoError` に変換します。`OSError` には `EngineIoError.from_os(error)` を、コンパイルターゲットのネイティブ `Int` コードには `EngineIoError.from_os_code(code)` を使用してください。どちらの変換もコードを `Int32` に縮小しません。

既知のカテゴリは構造化されたまま維持されます。移植性のあるカテゴリを持たないエラーは、その OS コードと診断メッセージを `Other` に保持します。Linux は io_uring の初期化に失敗すると epoll を試し、そのフォールバックも失敗した場合は epoll のエラーを返します。ファクトリは両方の失敗を保持しません。

これらのコンバータは NTSTATUS 値ではなく errno または WinError コードを解釈します。Windows IOCP の完了パスは、依然として正確な NTSTATUS 変換と全幅の完了バイト数を必要としており、移植性のあるエラー分類のサポートだけではその完了バックエンドの正しさは確立されません。

---

## ファイルシステムウォッチャー — `sys.fs_watch` {#filesystem-watcher-sys-fswatch}

プラットフォームごとのカーネル機能上に構築された、ネイティブなイベント駆動型のファイルシステム監視機能です。

| プラットフォーム | バックエンド |
|---|---|
| macOS | kqueue `EVFILT_VNODE` |
| Linux | inotify（`inotify_init1` + `inotify_add_watch` 直接システムコール） |
| Windows | `ReadDirectoryChangesW`（オーバーラップ I/O + WaitForMultipleObjects） |

サブミリ秒のレイテンシでカーネル駆動により動作し、ポーリングのオーバーヘッドはありません。

```verum
public type FsEventKind is
    | Created
    | Modified
    | Deleted
    | Renamed
    | AttribChanged;

public type FsEvent is {
    path: Text,
    kind: FsEventKind,
}

@must_consume
public type FsWatcher is { inner: FsWatcherImpl };

implement FsWatcher {
    /// 新しいウォッチャーを開きます。ネイティブバックエンドが利用できない場合や
    /// 初期化できなかった場合は `Err` を返します。
    public fn new() -> Result<FsWatcher, Text>;

    /// 監視セットにパスを追加します。同じパスを複数回追加することもでき、
    /// イベントは登録ごとに 1 回発火します。
    public fn add(&mut self, path: &Text) -> Result<(), Text>;

    /// 以前に追加した監視を削除します。一度も追加されていないパスを削除しても
    /// `Ok` になります。
    public fn remove(&mut self, path: &Text) -> Result<(), Text>;

    /// 次のイベントを待機します。空のリストはエラーではなくタイムアウト経過を意味します。
    /// タイムアウトはミリ秒単位で、`-1` は無期限にブロックします。
    public fn wait(&mut self, timeout_ms: Int) -> Result<List<FsEvent>, Text>;
}
```

`.watch()`、`.recv()`、`.recv_with_timeout()` はありません — 監視セットは `add`/`remove` で管理し、イベントは `wait` で取り出します。1 回のカーネルウェイクアップで複数のイベントが運ばれることがあるため、`wait` はリストを返します。期限付き待機は `wait(ms)`、ブロッキング待機は `wait(-1)` です。

:::caution{title="Tier 0 ではまだ動作しません"}
`FsWatcher.new()` は、ファイルシステムアクティビティが発生する前にインタプリタ上でパニックします。

```text
Panic: [lenient] stage-5 qualified cross-module fn stub never resolved
```

型自体は問題ありません（`FsEventKind` と `FsEvent` は構築、マッチ、ラウンドトリップが可能）し、周囲の `sys` レイヤーの残りの部分も正常です。そのため、同じプログラム内で `io.file` を通じたファイルの読み書きが動作することから、この失敗は見落とされやすくなっています。上記のシグネチャは `core/` が宣言しているものであり、AOT ビルドがコンパイル対象とするものですが、この注意書きがなくなるまでは実行時動作は未検証として扱ってください。
:::

---

## バイト範囲ファイルロック — `sys.locking` {#byte-range-file-locks-sys-locking}

`sys.common` 内のプラットフォームごとの fcntl / `LockFileEx` プリミティブに対する高水準な型付きラッパーです。ユーザー向けサーフェスは、`.unlock()` 時にレシーバを消費するアフィンな `LockHandle` を通じてライフサイクルを表現します — 明示的にアンロックせずに解放しても安全です（`Drop` によって処理されます）。

```verum
public type FileLockKind is Shared | Exclusive;

public type LockRegion is {
    start: Int,
    length: Int,    // -1 = 「start から EOF まで」
};

public type LockError is
    | Conflict(owner_pid: Maybe<Int>)
    | IoFailure(err: OSError);
```

5 状態の SQLite ロッキングプロトコル（SHARED / RESERVED / PENDING / EXCLUSIVE）は、`core.database.sqlite.native.l0_vfs.locking` 内でこれらのプリミティブの上に構築されています。POSIX ではアドバイザリ、Windows では必須ロックとなり、NFS はサポートされません。

---

## クラッシュセーフな永続化 — `sys.durability` {#crash-safe-persistence-sys-durability}

`sys.common` 内の永続化プリミティブに対する、意図を明示した名前付きの再エクスポートサーフェスです。呼び出し側は、インポート箇所で意図が明確になるよう、汎用的な common 名前空間に直接アクセスするよりも `mount core.sys.durability.{full_fsync, sync_directory}` を好んで使用します。

```verum
public mount core.sys.common.full_fsync;
public mount core.sys.common.data_only_fsync;
public mount core.sys.common.sync_directory;
public mount core.sys.common.pread;
public mount core.sys.common.pwrite;
```

プラットフォームごとのバックエンド：

| プラットフォーム | `full_fsync` | `sync_directory` |
|---|---|---|
| Linux | `fsync(fd)` 直接システムコール | `fsync(dirfd)` |
| macOS | `fcntl(fd, F_FULLFSYNC)`（`fsync` より強力） | `fsync(dirfd)` |
| Windows | `FlushFileBuffers(handle)` | no-op（NTFS がディレクトリ更新をジャーナリング） |

---

## 初期化 {#initialization}

```verum
fn verum_init(cfg: InitConfig) -> Result<(), InitError>;
fn verum_shutdown();
fn is_initialized() -> Bool;

fn init_thread() -> Result<(), InitError>;
fn cleanup_thread();

type InitError is
    | TlsFailed { reason: Text }
    | ContextFailed { reason: Text }
    | AllocatorFailed { reason: Text }
    | PanicHandlerFailed { reason: Text }
    | AlreadyInitialized
    | NotInitialized
    ;

implement InitError { fn message(&self) -> Text; }

// `SysInitPanicInfo` であり、`SourceLocation` ではなく 3 つのプレーンなフィールドとして
// 位置情報を保持します。スレッド ID はありません。
type SysInitPanicInfo is {
    public message: Text,
    public file:    Text,
    public line:    Int,
    public column:  Int,
};

fn panic_impl(message: Text, file: Text, line: Int, column: Int) -> !;
```

エラーアームは起動に失敗したサブシステムをそれぞれ `reason` 付きで示します — `InvalidConfig` や `PlatformError` はありません。関数 `panic_impl` は決して戻りません。

unsafe 関数 `core.sys.init.set_panic_handler` は 1 つのコールバックを受け取ります。このコールバックは `&SysInitPanicInfo` を受け取って `()` を返し、決してパニックしてはなりません。コンパイラは、コールバックが同期的に実行されること、およびキャプチャされたすべての値のドロップがサスペンドせずに完了できることを検査します。

任意の `fn(&SysInitPanicInfo)` を受け取るラッパーは、キャプチャされた値に関する保証を失います。そのパラメータを `set_panic_handler` へ転送することは、`unsafe` ブロック内であっても失敗します。名前付きの同期関数を直接渡すか、コンパイラがキャプチャを検査できるクロージャを登録してください。

---

## 時刻操作 — `sys.time_ops` {#time-operations-sys-timeops}

`core.sys.time_ops` は、[`core.time`](/ja/docs/stdlib/time) がその上に構築されるシステムコールレベルのレイヤーです。2 つのレコード型と小さな自由関数サーフェスが、@intrinsic で修飾された 3 つの生関数（`__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`）にルーティングされます。これらのランタイムは `crates/verum_vbc/src/interpreter/dispatch_table/handlers/calls.rs:1492-1514`（インタプリタ / Tier 0）および `crates/verum_codegen/src/llvm/platform_ir.rs:15605-15732`（AOT / Tier 1）に実装されています。

```verum
type SysTimeOpsInstant is { nanos: Int };
type SysTimeOpsDuration is { nanos: Int };
```

### `SysTimeOpsInstant` {#systimeopsinstant}

| メソッド | 戻り値 | セマンティクス |
|---|---|---|
| `SysTimeOpsInstant.now()` | `SysTimeOpsInstant` | 単調クロックの読み取り — 非負であり、連続する呼び出し間で非減少です。POSIX の `clock_gettime(CLOCK_MONOTONIC)` / 同等機能に対応します。 |
| `t.elapsed()` | `SysTimeOpsDuration` | Duration として表された `now() - t.nanos`。 |
| `t.duration_since(earlier)` | `SysTimeOpsDuration` | `t.nanos - earlier.nanos`。 |

### `SysTimeOpsDuration` {#systimeopsduration}

| コンストラクタ | 戻り値 |
|---|---|
| `SysTimeOpsDuration.from_nanos(n: Int)` | `SysTimeOpsDuration` |
| `SysTimeOpsDuration.from_micros(n: Int)` | `n * 1_000` ns |
| `SysTimeOpsDuration.from_millis(n: Int)` | `n * 1_000_000` ns |
| `SysTimeOpsDuration.from_secs(n: Int)` | `n * 1_000_000_000` ns |
| `SysTimeOpsDuration.zero()` | `0` ns |

| アクセサ | 戻り値 |
|---|---|
| `d.as_nanos()` | `d.nanos`（恒等） |
| `d.as_micros()` | `d.nanos / 1_000`（ゼロ方向への整数切り捨て） |
| `d.as_millis()` | `d.nanos / 1_000_000` |
| `d.as_secs()` | `d.nanos / 1_000_000_000` |

アクセサの連鎖は次の篩関係を形成します：`d.as_secs() <= d.as_millis() / 1000 <= d.as_micros() / 1000 <= d.as_nanos() / 1000`。

### 自由関数 {#free-functions}

```verum
public fn sleep(d: SysTimeOpsDuration)   // d.nanos の間スリープする
public fn sleep_ms(ms: Int)              // ms ミリ秒スリープする
public fn sleep_secs(s: Int)             // s 秒スリープする
public fn wall_clock_ms() -> Int         // Unix エポックからの経過ミリ秒数（ウォールクロック）
```

### 適合性と未解決の不具合 {#conformance-open-defects}

現在の合格テスト数とゲーティング中の不具合については、[下記のモジュールステータステーブル](#module-status)を参照してください。算術 API サーフェス（`SysTimeOpsDuration.from_*` / `as_*` / `zero`）はインタプリタと AOT の両方で安定しています。クロックに触れるすべての API（`SysTimeOpsInstant.now`、`sleep_*`、`wall_clock_ms`）は現在、このモジュールのスイートで表面化した組み込みマウント伝播の不具合によってゲートされており、`core-tests/sys/time_ops/audit.md` で監査されています。

---

## ファイル操作 — `sys.file_ops` {#file-operations-sys-fileops}

正規 POSIX ファイルシステムコールに対する Verum 側の薄いシムです。`OpenMode` ニュータイプは正規の `O_*` フラグビットパターンをパックするため、呼び出し側がプラットフォーム固有の定数を直接インポートする必要はありません。

```verum
public type OpenMode is { flags: Int };

implement OpenMode {
    public fn read() -> OpenMode        // O_RDONLY = 0
    public fn write() -> OpenMode       // O_WRONLY | O_CREAT | O_TRUNC = 0x301
    public fn read_write() -> OpenMode  // O_RDWR = 2
    public fn append() -> OpenMode      // O_WRONLY | O_CREAT | O_APPEND = 0x409
    public fn create() -> OpenMode      // O_WRONLY | O_CREAT | O_EXCL = 0x241
}

public fn read_file(path: Text) -> Maybe<Text>           // ENOENT の場合は None
public fn write_file(path: Text, content: Text) -> Bool  // 成功時は true
public fn append_file(path: Text, content: Text) -> Bool
public fn delete_file(path: Text) -> Bool                // 存在しない場合は false
public fn file_exists(path: Text) -> Bool
public fn file_size(path: Text) -> Int                   // -1 センチネル
```

このレイヤーでのエラー契約は意図的に簡易化されており、呼び出し側は `Maybe` または `Bool` を受け取り、構造化されたエラー伝播が必要な場合は別途 `errno` を参照することが想定されています。`Result<T, OSError>` を通じてエラーを伝える高水準な形は `core.io.fs` です。

---

## プロセス操作 — `sys.process_ops` {#process-operations-sys-processops}

```verum
public type ProcessExitStatus is { code: Int };
implement ProcessExitStatus {
    public fn success(&self) -> Bool   // code == 0
    public fn code(&self) -> Int
}

public type Child is { pid: Int, stdout_fd: Int, stderr_fd: Int };
implement Child {
    public fn wait(&self) -> ProcessExitStatus
    public fn read_stdout(&self) -> Text  // stdout_fd < 0 の場合は ""
}

public fn spawn(program: Text, args: List<Text>) -> Maybe<Child>
public fn run(program: Text, args: List<Text>) -> ProcessExitStatus
public fn args() -> List<Text>
public fn arg_count() -> Int
public fn arg_unchecked(index: Int) -> Text
```

`args()` と `arg_count()` は `core.base.env` と同じ呼び出し情報を公開します。オプショナルなインデックスアクセスには `core.base.env.arg(i)` を使用してください。呼び出し側で `0 <= i < arg_count()` を保証できている場合は `arg_unchecked(i)` を使用してください。範囲外のインデックスを指定すると実行が停止します。

`core.sys.common` 内の低レベルな `init_process_args(argc, argv)` エントリおよび `core.base.env` の転送 API は unsafe です。これはマネージド参照ではなく、OS が所有する `*const *const Byte` 引数テーブルを受け取ります。呼び出し側は他のスレッドを開始する前に一度だけ初期化し、プロセスのライフタイム全体にわたってテーブルとその NUL 終端文字列を生きた状態に保つ必要があります。生の引数および環境ゲッターはその所有権契約を保持し、ローカルバッファのライフタイムを延長することはありません。macOS では、`core.sys.darwin.libsystem.process_environment()` がプロセス環境テーブルを読み取ります。呼び出し側はその環境への変更とアクセスを同期させる必要があります。

---

## 生の TCP / UDP — `sys.net_ops` {#raw-tcp-udp-sys-netops}

FFI 専用のフォールバックソケット型です。ユーザー向けのリッチ API は [`core.net.tcp` / `core.net.udp`](/ja/docs/stdlib/net) にあります — ここにある `RawTcpStream`、`RawTcpListener`、`RawUdpSocket` は、IoEngine 非同期境界を明示的に回避する場合（低レベルテストハーネスなど）を除き、ユーザーコードから直接呼び出すべきではない生の型です。

```verum
public type RawTcpStream is { fd: Int };
implement RawTcpStream {
    public fn connect(host: Text, port: Int) -> Maybe<RawTcpStream>;
    public fn send(&self, data: Text) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawTcpListener is { fd: Int };
implement RawTcpListener {
    public fn bind(port: Int) -> Maybe<RawTcpListener>;
    public fn accept(&self) -> Maybe<RawTcpStream>;
    public fn close(&self);
    public fn raw_fd(&self) -> Int;
}

public type RawUdpSocket is { fd: Int };
implement RawUdpSocket {
    public fn bind(port: Int) -> Maybe<RawUdpSocket>;
    public fn send_to(&self, data: Text, host: Text, port: Int) -> Int;
    public fn recv(&self, max_len: Int) -> Text;
    public fn close(&self);
}
```

`Raw*` 名前プレフィックスは必須です — リネーム前は、素の `TcpStream` / `TcpListener` / `UdpSocket` という名前がリッチな `core.net.*` API を暗黙的にシャドウイングし、`addr.port()` のメソッドルックアップを壊していました。

---

## モジュールステータス {#module-status}

各 `core.sys.*` モジュールには明示的な適合性ステータスが付与されており、現時点で信頼して利用できる機能と依然として開発中の機能を把握できます。このステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタプリタ）および `verum test --aot`（Tier 2 LLVM AOT）の両方の下で `core-tests/sys/<module>/` によって検証されたモジュールの API サーフェスに関する真理値表です。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての要件に加えて、適合性インベントリがその最高評価のために設定するカバレッジ基準（プロパティテストによる代数則の固定、クロス標準ライブラリ統合の検証、およびモジュール監査の指摘事項の解決またはルーティング）を満たしています。これらが完了すると **stable** モジュールは **complete** に昇格します — 両者は同義ではありません。 |
| **stable** | すべての公開メソッドが適合性テスト済みです。網羅的または大規模ドメインのプロパティテストによって代数則が固定されています。クロス標準ライブラリ統合が検証済みです。すべてのテストでインタプリタと AOT の結果が一致します。本番環境で安全に依存できます。 |
| **partial** | 公開 API の一部が適合性テスト済みです。残りの部分は `regression_test.vr` 内の `@ignore` 付き（または回避策スタイル）テストによって、カバレッジを妨げている特定の不具合を固定する形で検証されています。無視されていない API サーフェスは安全であり、それ以外はモジュールごとに「未解決の不具合」として文書化されています。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの不具合によってモジュールがゲートされています。公開 API テストはまだ通過せず、バグの形状を固定するための `@ignore` 付きリグレッションテストのみが存在します。昇格されるまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンス内のドキュメントは規範的ですが、モジュールはまだ `core-tests/` 適合性スイートを通過していません。現在のページはソースに基づく最善のスナップショットであり、実行時の動作と乖離している可能性があります。 |
| **unverified** | このモジュールに対して適合性スイートがまだ実行されていないため、その行の内容はいずれも実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` にルーティングされていますが、記録を要求するようになった生存性チェック以降、結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `common.vr`        | **partial** | [core-tests/sys/common](https://github.com/verum-lang/verum/tree/main/core-tests/sys/common) — 型レベルのサーフェスがカバーされています：`PAGE_SIZE`、ページアライメントヘルパー、`OSError`、`FileDesc`、`IOVec`、`MemProt`、`MapFlags`、`SysContextError`、`FcntlLockKind`、および `ACCESS_*` / `SEEK_*` / `F_*LCK` 定数ファミリ、さらにコンテキストスロット上限を含みます。 |
| `cabi.vr`          | **complete** | [core-tests/sys/cabi](https://github.com/verum-lang/verum/tree/main/core-tests/sys/cabi) — 22 個のユニット + 9 個のプロパティ + 5 個のリグレッションテストがすべて合格しています。すべてのエイリアス（CInt / CUInt / CLong / CULong / CSize / CSSize / COff / CMode / CPid / CUid / CGid / CClockId / CSockLen / CFd）がタプルニュータイプ構築を通じてラウンドトリップし、CFD_STDIN / CFD_STDOUT / CFD_STDERR の 3 つ組センチネルが固定されています。`archive_ctx_loader.rs` Pass 5 における透過ラッパーニュータイプコンストラクタ登録の修正により、すべての CFD_* / 直接 CFd 構築テストが完了しました。 |
| `bitfield.vr`      | **partial** | [core-tests/sys/bitfield](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield) — ユニット、プロパティ、統合、およびリグレッションスイートがすべてカバーされています。プロパティスイートは単一ビット、マスク、フィールドマスク、および extract-insert のラウンドトリップを網羅します。ここではモジュール境界を越えた自由関数の呼び出しが実際の値を返しますが、以前はそうなっていませんでした。 |
| `mmio.vr`          | **partial** | [core-tests/sys/mmio](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mmio) — `BarrierKind` の 5 つのバリアントとそのディスパッチ、`compiler_barrier`/`dmb`、`MemoryFlags` のビットフィールド則（単一ビットの 2 のべき乗、ペアごとの素性、OR による和集合への結合、自己 OR の冪等性）、および開始位置・中間・除外される終了位置・開始前に対する `MemoryRegion.end`/`.contains` が `--interp` 下ですべて合格しています。`BarrierKind` の半分は最近まで暗黙的に誤って動作していましたが、その誤り方は知っておく価値があります：どのアームにもマッチしない `match` が最後の（LAST）アームにフォールスルーしていたため、1 つのバリアントしか構築しないチェックは通過してしまっていました。現在このピンはペア（同じ値を最初のアームと最後のアームに対してテストする）をアサートしており、このペアだけが実際のタグマッチとフォールスルーを区別できます。`MemoryFlags` 定数とそれを消費する `MemoryRegion` ヘルパーは、`FileDesc.STDIN` が直面しているのと同じ `TypeName.CONST.0` 型チェッカーのギャップによって引き続きゲートされています。`MmioRegister<T, MODE>` と `VerifiedRegister` ゴースト状態は実際のメモリマップドフィクスチャが必要なため先送りされています。 |
| `interrupt.vr` | **partial** | `InterruptCell<T>` はノンブロッキングな状態更新、排他借用、および更新失敗の検出をサポートします。ホスト環境の `CriticalSection` はハードウェア割り込みマスクを OS の制御下に残します。[Interrupt 適合性スイート](https://github.com/verum-lang/verum/tree/main/core-tests/sys/interrupt) |
| `time_ops.vr`      | **partial** | [core-tests/sys/time_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/time_ops) — 算術 API（`SysTimeOpsDuration.from_*`、`as_*`、`zero`）はインタプリタおよび事前コンパイル（AOT）の両方で合格しており、クロック API（`SysTimeOpsInstant.now`、`elapsed`、`duration_since`）も、ハードコードされた依存関係を実際の伝播に置き換える修正の後に合格しています。 |
| `file_ops.vr`      | **partial** | [core-tests/sys/file_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/file_ops) — OpenMode のビットパターン（read=0 / write=0x301 / append=0x409 / create=0x241 / read_write=2）およびエラーセンチネルパス（存在しないパス → None / -1 / false）がエンドツーエンドで固定されています。古い `mount super.raw.*`（移行後に削除された `core/sys/raw.vr` を指していた）を正規の `mount core.intrinsics.runtime.os.{__file_*_raw}` に置き換えました。修正前はすべての `__file_*_raw` 呼び出しが暗黙的に lenient パニックスタブへコンパイルされていました。正常系のラウンドトリップ（同じ内容の書き込み→読み取り）は tmpdir フィクスチャを伴う統合スイートへ先送りされています。 |
| `net_ops.vr`       | **partial** | [core-tests/sys/net_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/net_ops) — Raw\* 正規名（RawTcpStream / RawTcpListener / RawUdpSocket、#75 シャドウイング解消）+ fd ラウンドトリップ + ルーティング不能ポートでの connect→None スイープが固定されています。file_ops と同じアーキテクチャ修正を実施済みです。ライブソケットのラウンドトリップは先送りされています（フィクスチャのペアが必要です）。 |
| `process_ops.vr`   | **unverified** | [core-tests/sys/process_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_ops) — ProcessExitStatus.success ↔ code==0 + Child 無効 fd 短絡評価 + args/arg_count の整合性が固定されています。同じアーキテクチャ修正を実施済みです。spawn / run の正常系は先送りされています（CI で移植可能なフィクスチャが必要です）。 |
| `process_native.vr`| **partial** | [core-tests/sys/process_native](https://github.com/verum-lang/verum/tree/main/core-tests/sys/process_native) — ユニット、プロパティ、統合、およびリグレッションスイート。SpawnResult レコードの構築 + 8 通りのキャプチャ構成（2^3 Bool 3 つ組）にわたる全フィールド射影の恒等性、-1 fd センチネルと有効 fd の非重複性、カスタム ForkOutcome ADT を介した fork(2) pid 三分法、SpawnResult × List<SpawnResult> フリート反復 + Result<SpawnResult, Text> エラーファネル + 4 バリアント CaptureMode ディスパッチ + Maybe<SpawnResult> リフトをカバーしています。ライブシステムコールサーフェス（native_spawn / native_kill / native_fd_write_all / native_fd_read_chunk）+ Windows パスは先送りされています。 |
| `context_ops.vr`   | **partial** | [core-tests/sys/context_ops](https://github.com/verum-lang/verum/tree/main/core-tests/sys/context_ops) — `TLS_SLOT_COUNT`、`tls_set`/`tls_get` ラウンドトリップ、`context_provide`/`context_get`/`context_end` の DI 3 つ組、および `defer_depth` 追跡がエンドツーエンドで固定され、`--interp` 下で合格しています。ラウンドトリップは両極性でチェックされます：ラッパーを通じて書き込んだスロットは値を読み戻せ、何も書き込んでいないスロットは依然として不在と読み取られます。この後半部分が重要なのは、以前はサーフェス全体が呼び出し側にとってノーオペレーションだったためです — 値はユーザーが呼び出しを書いたスコープではなく、組み込み関数を呼び出した標準ライブラリラッパーのスタックフレームに対して記録されていたため、`tls_set` から戻ると破棄されていました。このサーフェスを通じて書き込まれたコンテキストは明示的に終了または上書きされるまで生存するようになり、関数から戻ってもスロットがクリアされない AOT 下のプラットフォーム TLS スロットテーブルと同じ動作になりました。`defer_execute` コールバック呼び出しは引き続き Tier-1 へ先送りされています：インタプリタでは任意の `fn(Int) -> Int` ポインタに対する間接ディスパッチを合成する必要があるためです。 |
| `signal.vr`        | **partial** | macOS インタプリタはプロセスのコールバックおよびスコープ付き登録へ実際のシグナルを配信します。ネイティブ macOS 実行ファイルでは、無視およびデフォルトのディスポジションもサポートしています。[シグナル処理](./signal.md) |
| `fs_watch.vr`      | **partial** | [core-tests/sys/fs_watch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/fs_watch) — FsEventKind の 5 バリアント（Created/Modified/Deleted/Renamed/AttribChanged）+ Clone 実装 + FsEvent レコードのラウンドトリップが固定されています。統合スイートには網羅的な 5 バリアントディスパッチ + `is_content_mutation` 述語（Created/Modified/Deleted 対 Renamed/AttribChanged）+ List<FsEvent> 上の `events.iter().filter(content_mutation).count()` リダクション + バリアントパターンのラウンドトリップ恒等性が追加されています。FsWatcher.new() / add / remove / wait はカバーされていませんが、その理由はフィクスチャの欠如ではありません：`FsWatcher.new()` はファイルシステムアクティビティに到達する前に、未解決のモジュール間スタブによってインタプリタ上でパニックします。これは実測済みであり、上記の caution ボックスを参照してください。 |
| `io_engine.vr`     | **partial** | [core-tests/sys/io_engine](https://github.com/verum-lang/verum/tree/main/core-tests/sys/io_engine) — EngineDuration 環代数（from/as スケーリング、飽和加算/減算、恒等則）+ Fd 分割（valid ↔ raw >= 0）+ Fd.INVALID = -1 + TimeSpec レコードがエンドツーエンドで固定されています。統合スイートには MAX クランプでの saturating_add + 複合サブ秒値にわたる EngineDuration ↔ TimeSpec ラウンドトリップ + Fd × Maybe open(2) ファネル + List 上の fold パターンによる EngineDuration 最大値 + Maybe パターンマッチによる TimeSpec リフトが追加されています。IOEngine プロトコルのラウンドトリップ + CompletionOp 18 バリアント + Port/BoundPort 篩型検証 + RawSocketAddr V4/V6 は先送りされています。 |
| `init.vr`          | **partial** | [core-tests/sys/init](https://github.com/verum-lang/verum/tree/main/core-tests/sys/init) — InitError の 6 バリアント（TlsFailed/ContextFailed/AllocatorFailed/PanicHandlerFailed/AlreadyInitialized/NotInitialized）+ Eq 則（反射律 / 対称律 / ペイロード考慮）+ .message 内容が固定されています。`verum_init` / `verum_shutdown` / `panic_impl` は先送りされています（ブートストラップ時および終了時の処理であり、プロセス内テストの範囲外です）。 |
| `durability.vr`    | **partial** | [core-tests/sys/durability](https://github.com/verum-lang/verum/tree/main/core-tests/sys/durability) — 意図を明示した再エクスポート（`full_fsync` / `data_only_fsync` / `sync_directory` / `pread` / `pwrite`）が `public mount core.sys.common.X` チェーン経由で解決されます。エラーファネル（無効な fd に対する `Result<(), OSError>`）が、無効 fd スイープとともに full_fsync + data_only_fsync 全体で固定されています。正常系ラウンドトリップ + pread/pwrite/sync_directory の CBGR バイトスライスは先送りされています。 |
| `locking/mod.vr` | **partial** | [core-tests/sys/locking](https://github.com/verum-lang/verum/tree/main/core-tests/sys/locking) — `FileLockKind`、`LockRegion`、および `LockError` のデータ契約がカバーされています。リージョン則には反射律、対称律、非重複性、隣接性、1 バイトの重複、および `-1` EOF センチネルが含まれます。ライブの `try_lock`/`unlock` ラウンドトリップには fd フィクスチャが必要です。 |
| **`darwin/errno`** | **complete** | [core-tests/sys/darwin/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/errno) — 38 個のユニット + 11 個のプロパティ + 6 個の統合 + 4 個のリグレッション。正規 BSD errno 値（EAGAIN=35、EWOULDBLOCK はエイリアス、ENOENT=2 は共通）、述語の非重複性を備えた 6 つの分類述語、Int 全体にわたる網羅スイープをカバーしています。 |
| **`darwin/libsystem`** | **partial** | [core-tests/sys/darwin/libsystem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/libsystem) — 27u + 9p + 8i + 4r。POSIX/BSD 定数（O_*、PROT_*、MAP_*、SEEK_*、MADV_*、CLOCK_*）、PROT_* の 2 のべき乗代数、{0,1,2} の SEEK 分割、Darwin 固有の O_CREAT=0x200・MAP_ANON=0x1000・O_CLOEXEC=0x1000000。ライブ FFI は先送りされています。 |
| **`darwin/mach`** | **partial** | [core-tests/sys/darwin/mach](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mach) — 17u + 7p + 3r。KERN_* 0..=14 + KERN_ABORTED=14、VM_PROT_* 3 ビットの 2 のべき乗（DEFAULT=READ\|WRITE=3、ALL=7）、KernReturn(Int32) のビット幅固定（T0.4.2 Phase 3 からのリグレッションクラス）。ライブ Mach FFI は先送りされています。 |
| **`darwin/thread`** | **partial** | ネイティブ macOS 上では、`DarwinThread.spawn` は独自の TLS を持つ新しい pthread 上で同期コールバックを実行します。呼び出し側はワーカーが使用する間、不透明な引数を生存させ続ける必要があります。`join()` はワーカーの結果を返し、2 回目の join は `DarwinThreadError.AlreadyJoined` を返します。キャプチャを持つコールバックはスレッド作成前に `DarwinThreadError.CapturedCallback` を返します。インタプリタは分離された pthread 実行がサポートされていないことを報告します。[適合性スイート](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/thread) |
| **`darwin/time`** | **partial** | [core-tests/sys/darwin/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/time) — 6u + 3p + 2r。CLOCK_*_ID 定数（MONOTONIC=6 であり Linux の 1 ではない）、ペアごとの相異性、カーネル範囲境界。ライブクロック読み取りは先送りされています。 |
| **`darwin/tls`** | **partial** | [core-tests/sys/darwin/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/tls) — 各 pthread は 1 つの保護されたネイティブページが先行する制御ブロックを所有します。`guard_page_size()` は libSystem によって報告されるページサイズを返します。作成とルックアップは、クリーンアップまたはスレッド終了まで呼び出し元スレッド上で有効な生ポインタを公開します。`get_tid_fast()` はそのマッピングからキャッシュされたカーネルスレッド ID を読み取り、初期化前およびクリーンアップ後は `None` を返します。コンテキストスロットのゼロ値は空のバインディングを表します。適合性スイートはページサイズ、スロットおよび深さの上限、および `SysTlsError` の 8 つのバリアントをカバーしています。 |
| **`darwin/io`** | **partial** | [core-tests/sys/darwin/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/io) — 30u + 5p + 4r。DarwinIoDriverError の 13 バリアント ADT + DarwinIoOpKind の 9 バリアント + from_errno マッパー + is_retryable 分類器 + MAX_EVENTS=256/DEFAULT_TIMEOUT_NS=1e9。実際のパイプ、ワンショットタイマー、および拒否された登録を用いてレディネスが検査されています。 |
| **`darwin/mod`** | **partial** | [core-tests/sys/darwin/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/darwin/mod) — 23u + 11p + 7i + 5r。アンブレラパス等価性：libsystem/mach/errno/tls/io/thread/time 全体で、すべてのアンブレラ値 ↔ 直接サブモジュール値が保存されています。 |
| **`linux/errno`** | **complete** | [core-tests/sys/linux/errno](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/errno) — 25u + 8p + 4r。EAGAIN=11 であり Darwin の 35 ではない、EWOULDBLOCK≡EAGAIN、30 要素の低位 POSIX 1..=30 のペアごとの相異性 + 連続シーケンス、述語の非重複性をカバーしています。 |
| **`linux/mem`** | **complete** | [core-tests/sys/linux/mem](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mem) — 17u + 6p + 3r。PROT_* 共通（1/2/4）、MAP_* Linux 固有（MAP_ANON=0x20 であり Darwin の 0x1000 ではない、MAP_ANONYMOUS≡MAP_ANON）、MAP_* ペアごとの相異性スイープをカバーしています。 |
| **`linux/time`** | **partial** | [core-tests/sys/linux/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/time) — 13u + 3p + 4r。11 個の Linux クロック ID（REALTIME=0、MONOTONIC=1 であり Darwin の 6 ではない、BOOTTIME=7、TAI=11）、ペアごとの相異性をカバーしています。 |
| **`linux/auxv`** | **complete** | [core-tests/sys/linux/auxv](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/auxv) — 15u + 3p + 4r。AT_* auxv 定数（NULL=0 終端子、PAGESZ=6、RANDOM=25、SYSINFO_EHDR=33 vDSO）、UID/EUID/GID/EGID の連続する 4 つ組をカバーしています。 |
| **`linux/thread`** | **partial** | [core-tests/sys/linux/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/thread) — 16u + 3p + 4r。CLONE_* フラグ（VM=0x100 .. NEWPID=0x20000000）、SIGCHLD=17 であり Darwin の 20 ではない、ペアごとの非重複性 + 2 のべき乗をカバーしています。ライブ clone(2) は先送りされています。 |
| **`linux/tls`** | **partial** | [core-tests/sys/linux/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/tls) — 10u + 7p + 2r。arch_prctl 操作（SET_GS=0x1001..GET_GS=0x1004 連続）、TLS_ALIGN=64 の 2 のべき乗、STACK_GUARD_MAGIC=0xDEAD_BEEF_CAFE_BABE、Darwin と共通のクロスプラットフォーム不変条件 MAX_CONTEXT_SLOTS=256 をカバーしています。ライブ TCB は先送りされています。 |
| **`linux/io`** | **partial** | [core-tests/sys/linux/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/io) — 18u + 4p + 4r。io_uring SETUP/ENTER/REGISTER 定数、SETUP ビット 0..=7 の連続性、ENTER フラグの 2 のべき乗、REGISTER オペコードシーケンスをカバーしています。ライブ io_uring リングは先送りされています。 |
| **`linux/syscall`** | **partial** | [core-tests/sys/linux/syscall](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/syscall) — 23u + 5p + 5r。アーキテクチャ非依存 ABI 定数：termios ioctl（TIOCGWINSZ=0x5413）、fcntl 操作（F_GETFD..F_SETFL=1..=4 連続）、FD_CLOEXEC=1、O_NONBLOCK=0o4000、wait フラグ（2 のべき乗）、futex 操作（PRIVATE = base \| 128）。SYS_* 番号 + 生の syscall6 は先送りされています。 |
| **`linux/arch`** | **partial** | [core-tests/sys/linux/arch](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/arch) — 15u + 4p + 3r。aarch64 SYS_* 番号（READ=63 であり x86_64 の 0 ではない、WRITE=64 であり 1 ではない、CLOSE=57、OPENAT2=437 は共通）、連続する read/write ブロック 62..=67、SYS_FSYNC+1=SYS_FDATASYNC。x86_64 値はゲートされています。 |
| **`linux/mod`** | **partial** | [core-tests/sys/linux/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/mod) — **7u + プロパティ/統合/リグレッション 3 つ組**。PROT_*/MAP_* 単一ビット非重複性 + MAP_ANON≡MAP_ANONYMOUS + errno 相異・正値性 + CLOCK_* 相異列挙、mmap フラグ合成 + errno 分類、クロスプラットフォーム差異ピン（EAGAIN=11 であり Darwin の 35 ではない、MAP_ANON=0x20、CLOCK_MONOTONIC=1、CLOCK_BOOTTIME=7 は Linux 専用）をカバーしています。AOT 検証には Linux ターゲット（`@cfg(target_os="linux")`）が必要であり、Linux ランナーへ先送りされています。 |
| **`linux/bpf/error`** | **partial** | [core-tests/sys/linux/bpf/error](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/error) — 20u + 22p + 1r + 12i。BpfError の 8 バリアント ADT（OsError / VerifierRejected / InvalidAttachType / FeatureNotSupported / MapTypeMismatch / SizeMismatch / NotFound / UnsupportedHelper）、Display のテキスト安定性、Eq の反射律 + 対称律 + ペイロード感度 + バリアント間不等性、Result<T, BpfError> + List<BpfError> 集約ファネル、errno を考慮した分類を持つエラークラスディスパッチテーブル（Permission/Resource/Verifier/Compat/NotFound/Helper/Other）をカバーしています。 |
| **`linux/bpf/map`** | **partial** | [core-tests/sys/linux/bpf/map](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/map) — `MapType` 判別子の単射性とワイヤタグ、`MapConfig` 境界、記述子フィールド、および結果/値バッファ形状がカバーされています。`bpf()` システムコール CRUD には Linux ランナーが必要です。 |
| **`linux/bpf/program`** | **partial** | [core-tests/sys/linux/bpf/program](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/program) — `ProgramType` と `AttachType` の判別子、バイトコードと記述子のラウンドトリップ、相異なる link/program fd、ライセンスフィールド、およびベリファイア/エラー結果形状がカバーされています。ライブでのロードとアタッチには Linux ランナーが必要です。 |
| **`linux/bpf/mod`** | **partial** | [core-tests/sys/linux/bpf/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/linux/bpf/mod) — アンブレラ再エクスポートのデータ契約と XDP プログラム/マップ/リンクの組み立てがカバーされています。ライブの `load_program`、アタッチ、およびマップ操作には Linux ランナーが必要です。 |
| **`windows/ntstatus`** | **unverified** | [core-tests/sys/windows/ntstatus](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntstatus) — 50u + 11p + 12r + 15i。4 つの重大度ドメインすべてにまたがる 50 以上の NTSTATUS 定数（STATUS_SUCCESS / PENDING / TIMEOUT / INVALID_HANDLE / ACCESS_DENIED / NO_MEMORY / OBJECT_NAME_NOT_FOUND / …）、重大度ビットディスパッチ（`is_success` / `is_information` / `is_warning` / `is_error`）、ビットフィールドアクセサ（`code` / `facility` / `status_code`）、`to_win32_error` ラウンドトリップ、文書化されたすべてのアーム上の `name()` ルックアップテーブル、分類ヘルパー（STATUS_PENDING 用の `is_retryable` / 4 アームの not-found セット用の `is_not_found` / `is_access_denied`）、文書化されたアームセット全体にわたる重大度ディスパッチのペアごとの非重複性をカバーしています。**根本修正完了**: `compile_cast` パススルーアームにおける VBC `UInt32 → Int32` キャスト符号性のドリフトを回避するため、標準ライブラリの `is_success` を符号付き `self.0 >= 0` ではなく NT_SUCCESS ビット 31 形式 `((self.0 as UInt32) >> 31) == 0` を使うように書き換えました。この不具合（および先送りされた VBC コード生成修正）は完全な分離チェーンとともに `regression_test.vr` §A に固定されています — 詳細は audit.md を参照してください。 |
| **`windows/kernel32`** | **unverified** | [core-tests/sys/windows/kernel32](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/kernel32) — 75u + 17p + 9r + 27i。150 以上の Win32 定数（MEM_* / PAGE_* / FILE_ATTRIBUTE_* / FILE_FLAG_* / CREATE_* / OPEN_* / TRUNCATE_* / ERROR_* / WAIT_* / INFINITE / FILE_NOTIFY_CHANGE_* / FILE_ACTION_* / FILE_BEGIN/CURRENT/END / LOCKFILE_* / STARTF_USESTDHANDLES / CREATE_NO_WINDOW / HANDLE_FLAG_INHERIT / STILL_ACTIVE / CREATE_SUSPENDED / TLS_OUT_OF_INDEXES）、ビットマスク安全性契約の固定（MEM_* / PAGE_* / FILE_FLAG_* / FILE_NOTIFY_CHANGE_* が 2 のべき乗かつペアごとに相異なること）、文書化された 2 の補数負数としての標準ハンドル（STD_INPUT=-10/STD_OUTPUT=-11/STD_ERROR=-12 を UInt32 0xFFFFFFF6/0xFFFFFFF5/0xFFFFFFF4 として）、WAIT_FAILED ≡ INFINITE ともに 0xFFFFFFFF（呼び出しコンテキストで曖昧性解消）。FFI バインディング（CreateFileW / ReadFile / WaitForSingleObject / …）は Windows ランナーへ先送りされています。 |
| **`windows/ntdll`** | **unverified** | [core-tests/sys/windows/ntdll](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/ntdll) — 32u。Handle ニュータイプ（NULL.raw()==0、INVALID.raw()==-1、NULL/INVALID/任意値に対する is_valid、raw ラウンドトリップ）、OBJ_* オブジェクト属性フラグ（OBJ_VALID_ATTRIBUTES=0x7F2 ビット和集合を含む 8 定数）、標準権限（GENERIC_READ/WRITE/EXECUTE/ALL + DELETE/READ_CONTROL/WRITE_DAC/WRITE_OWNER/SYNCHRONIZE）、13 個の FILE_* アクセスマスク定数（FILE_READ_DATA/WRITE_DATA/APPEND_DATA/READ_EA/WRITE_EA/EXECUTE/DELETE_CHILD/READ_ATTRIBUTES/WRITE_ATTRIBUTES + FILE_ALL_ACCESS/FILE_GENERIC_READ/WRITE/EXECUTE 合成定数）、NtCreateFile ディスポジションコード（FILE_SUPERSEDE/OPEN/CREATE/OPEN_IF）。Nt* FFI バインディングは Windows ランナーへ先送りされています。 |
| **`windows/tls`** | **unverified** | [core-tests/sys/windows/tls](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/tls) — 15u。MAX_CONTEXT_SLOTS=256 + CONTEXT_STACK_DEPTH=8（Linux/Darwin と一致するクロスプラットフォーム不変条件）、TCB_MAGIC=0x5645_5255_4D5F_5443（"VERUM_TC"、16 進 16 桁 / 64 ビット）、DEFAULT_STACK_SIZE=1 MiB、GUARD_PAGE_SIZE=4 KiB、WindowsTlsError の 8 バリアント ADT（NotInitialized / AlreadyInitialized / AllocationFailed{code,size} / InvalidSlot{slot} / StackOverflow{slot} / StackUnderflow{slot} / InvalidTcb / TlsIndexExhausted）のペイロードラウンドトリップ + Display テキスト安定性。TCB 割り当て / TlsAlloc / ctx_push / ctx_pop / ctx_get / ctx_set は Windows ランナーへ先送りされています。 |
| **`windows/time`** | **unverified** | [core-tests/sys/windows/time](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/time) — 27u。スケールラダー定数（NANOS_PER_SEC=10^9、NANOS_PER_MILLI=10^6、NANOS_PER_MICRO=10^3、MILLIS_PER_SEC=10^3、MICROS_PER_SEC=10^6、FILETIME_UNITS_PER_SEC=10^7、WINDOWS_EPOCH_OFFSET=116444736000000000）+ 単位間等価則（NANOS_PER_SEC == NANOS_PER_MILLI × MILLIS_PER_SEC、NANOS_PER_MILLI == NANOS_PER_MICRO × 1000）、WindowsDuration ニュータイプ — from_nanos/micros/millis/secs + as_* ラウンドトリップ + zero/is_zero + add/sub（ゼロで飽和）/ mul / div + 整数秒・小数入力に対する subsec_nanos / subsec_millis + 1s/1ms/1µs スケール間等価性。WindowsInstant（QueryPerformanceCounter）+ sleep + system_time は Windows ランナーへ先送りされています。 |
| **`windows/thread`** | **unverified** | [core-tests/sys/windows/thread](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/thread) — 19u。DEFAULT_THREAD_STACK_SIZE=1 MiB、Once ステートマシン定数（ONCE_INIT=0、ONCE_RUNNING=1、ONCE_COMPLETE=2 — 3 状態 CAS パターン用のペアごとに相異なるセンチネル）、WindowsThreadError の 11 バリアント ADT（CreateFailed/JoinFailed/SuspendFailed/ResumeFailed/MutexInitFailed/MutexLockFailed/CondInitFailed/CondWaitFailed の各 code:UInt32 付き + TlsInitFailed/AlreadyJoined/AlreadyDetached）のペイロードラウンドトリップ + ユニットペイロードバリアントに対する `message()` テキスト安定性。spawn/join/Mutex/Condvar/SpinLock/Once/futex_wait/wake は Windows ランナーへ先送りされています。 |
| **`windows/winsock2`** | **unverified** | [core-tests/sys/windows/winsock2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/winsock2) — 22u。固定されたクロスプラットフォーム差異カタログ付きの POSIX 互換ソケット定数：AF_INET=2（POSIX）/ AF_INET6=**23**（Windows 固有、Linux の 10 ではない）、SOCK_STREAM=1 / SOCK_DGRAM=2（POSIX）、SOCK_NONBLOCK=**0** / SOCK_CLOEXEC=**0**（Windows は socket() タイプフラグではなく ioctlsocket(FIONBIO) + SetHandleInformation を使用）、IPPROTO_TCP=6 / IPPROTO_UDP=17（IANA）、SOL_SOCKET=**0xFFFF**（Windows 固有、Linux の 1 ではない）、SO_ERROR=**0x1007**（Windows 固有）、SHUT_RD/WR/RDWR=0/1/2（POSIX）、MSG_PEEK=2（POSIX）、MSG_DONTWAIT=**0**（Windows には MSG_DONTWAIT がない）、SOCKET_ERROR=-1（POSIX 互換）、INVALID_SOCKET=**0xFFFFFFFFFFFFFFFF_u64**（Windows 固有、SOCKET は符号なし UINT_PTR）、16 バイト IPv6 アドレスバッファを持つ WindowsSockaddrIn / WindowsSockaddrIn6 レコード形状ラウンドトリップ。ws2_32.dll FFI バインディングは Windows ランナーへ先送りされています。 |
| **`windows/io`** | **unverified** | [core-tests/sys/windows/io](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/io) — 7u。MAX_EVENTS=256（IOCP デキュー上限）、DEFAULT_TIMEOUT_MS=1000 / DEFAULT_TIMEOUT_NS=10^9（単位間等価性 `NS / 10^6 == MS`）、0 および 0xFF..FF センチネルによる WindowsIoToken ニュータイプラウンドトリップ。IocpDriver / async_read / async_write / IocpEventIter は Windows ランナーへ先送りされています。 |
| **`windows/mod`** | **unverified** | [core-tests/sys/windows/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/windows/mod) — 21u。8 つの windows サブモジュール全体でのアンブレラ到達可能性 + 値保存 — 文書化されたすべての再エクスポート（NtStatus + STATUS_* / kernel32 Handle 定数 + GENERIC_/CREATE_/INFINITE/WAIT_/STD_*/INVALID_HANDLE_VALUE / TLS 定数 / 時刻スケールラダー / winsock POSIX 互換差異カタログ）がコンパイル時に解決され、実行時に期待値を生成します。 |
| `embedded.vr`      | **partial** | [core-tests/sys/embedded](https://github.com/verum-lang/verum/tree/main/core-tests/sys/embedded) — ユニット、プロパティ、統合、およびリグレッションスイート。StackAllocator バンプ算術（アライメント丸め、順次アロケーション、OOM センチネルが 0 を返す、リセットセマンティクス）+ `used() + remaining() == capacity()` 不変条件 + remaining の単調非増加 + バッファベースに対する相対アライメント契約 + OOM でオフセットが進まない不具合クラスのピン。正およびゼロ容量に対する RingBuffer の empty/full/len 不変条件。PanicAction の 3 バリアント網羅ディスパッチ。統合テスト：Maybe<Int> OOM ファネル + ブートローダ構造体テーブルパターン + 2 つの独立したアロケータの共存 + 昇順 List<Int> ポインタ収集。Volatile MMIO push/pop + @cfg(runtime="embedded") ゲートパス（set_panic_action / embedded_panic / Custom ハンドラ）は vcs/specs/L0-critical/embedded/ へ先送りされています。 |
| `no_runtime.vr`    | **partial** | [core-tests/sys/no_runtime](https://github.com/verum-lang/verum/tree/main/core-tests/sys/no_runtime) — ユニット、プロパティ、統合、およびリグレッションスイート。Int/Text/Bool/Int.max/Int.min 境界にわたる block_on 恒等性、3 つの関数形状にわたる spawn_sync インライン実行恒等性、SyncChannel<T> の 2 状態ライフサイクル（Empty → Full(T) → Empty）+ Full 時の send が既存値を保持（不具合クラスピン）+ Empty 時の recv が None + N サイクル交互実行で Empty に戻る、Int ドメインにわたる NoOpMutex<T> ペイロード恒等性スイープ + lock/unlock による値保持。統合テスト：List<Int> をアキュムレータに排出し受信値を List に収集する SyncChannel プロデューサ/コンシューマパイプライン + 8 サイクル再送パターン、NoOpMutex<IntPair> カスタムレコードペイロード。@cfg(runtime="none") ビルドモードゲート検証 + コンパイル時 select!/channels 拒否は vcs/specs/L0-critical/ へ先送りされています。 |
| `mod.vr` (umbrella)| **complete** | [core-tests/sys/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sys/mod) — ユニット、プロパティ、統合、およびリグレッションスイート。パス等価則：PAGE_SIZE ↔ common.PAGE_SIZE / MAX_CONTEXT_SLOTS ↔ common.MAX_CONTEXT_SLOTS / CONTEXT_STACK_DEPTH ↔ common.CONTEXT_STACK_DEPTH / USIZE_BITS ↔ bitfield.USIZE_BITS。定数不変条件（PAGE_SIZE が正・2 のべき乗・≥ 4096、MAX_CONTEXT_SLOTS が正・2 のべき乗、USIZE_BITS がバイト倍数・≥ 32）。OSError、Fd、MemoryRegion、BarrierKind、MemoryFlags、InitError、TimeSpec、SysContextError、MemProt、MemoryOrdering、MapFlags に対するアンブレラパス + 直接サブモジュールパス間の型同一性保持。プラットフォーム条件付き再エクスポート（linux/darwin/windows）+ @cfg(runtime=*) アンブレラマウントはプラットフォームごとの vcs スペックへ先送りされています。 |

---

## ビットフィールドと MMIO {#bitfields-and-mmio}

### `core.sys.bitfield` — ビット操作プリミティブ {#core-sys-bitfield-bit-manipulation-primitives}

> **ステータス: regression-only**。
>
> 8 つの自由関数に加え、`field_mask` と `USIZE_BITS` が `core/sys/bitfield.vr` に実装されており、`core/sys/mod.vr` の `bitfield.{...}` 再エクスポート経由でルーティングされます。実装は `pure` かつ `@inline(always)` で、文書化された `width == 0` / `width >= USIZE_BITS` の境界を除き分岐なしです — 単相化の下で各呼び出しは 1〜2 個の CPU 命令に折り畳まれ、引数がコンパイル時定数の場合は定数畳み込みの対象となります。
>
> 適合性スイートは **complete** です — モジュール間の自由関数ディスパッチの不具合は解消されています（[core-tests/sys/bitfield/audit.md §3.2](https://github.com/verum-lang/verum/tree/main/core-tests/sys/bitfield/audit.md) を参照）。ユニット、プロパティ、統合、およびリグレッションスイートは `--interp` 下ですべて合格しています。
>
> **AOT:** `verum test --aot` 下で bitfield モジュールをブロックしていた 2 つの AOT 固有コンパイラ不具合が解消されました — **D1**（`AOT-UMBRELLA-REEXPORT-1`）：bitfield 自由関数が `core.sys` アンブレラ経由で再エクスポートされており、厳格（AOT）コンパイルが `mount core.sys.{extract_bits}` の解決に失敗していました（`E100 unbound variable`）。また **D7**（`AOT-NOT-USIZE-1`）：`USize` に対するビット否定 `!mask` が型チェッカーによって拒否されていました。どちらも `verum_types` 内で修正済みです（`verum` リポジトリの `docs/architecture/defect-class-catalogue.md`、defect-class-catalogue §21/§22 を参照）。AOT 失敗ヒストグラムは約 2000 件の `unbound` + 147 件の `NOT` エラーからそれらのクラスがゼロになり、安定したビルド環境での完全な継続的 AOT 合格実行が待機中です。

#### 正規 API サーフェス {#canonical-api-surface}

すべての操作は `USize` 上で動作します — これは `BitfieldElement` プロトコルの `to_bits / from_bits` 共通語と対になるプラットフォームネイティブのビットフィールドワードです。任意の 64 ビットターゲットでは LLVM ローワリングが `UInt64` とビット単位で同一になり、32 ビット組み込みターゲットでは `USize` が 32 ビットに狭まり、操作もそれに追従します。

```verum
mount core.sys.bitfield;

// --- ビット幅定数 ----------------------------------------------
public const USIZE_BITS: USize = USize.bits;

// --- 単一ビット操作 --------------------------------------------
public pure fn test_bit(value: USize, n: USize) -> Bool;
public pure fn set_bit(value: USize, n: USize) -> USize;
public pure fn clear_bit(value: USize, n: USize) -> USize;
public pure fn toggle_bit(value: USize, n: USize) -> USize;

// --- マスク操作 ------------------------------------------------
public pure fn set_bits(value: USize, mask: USize) -> USize;
public pure fn clear_bits(value: USize, mask: USize) -> USize;

// --- フィールド操作 --------------------------------------------
public pure fn field_mask(offset: USize, width: USize) -> USize;
public pure fn extract_bits(value: USize, offset: USize, width: USize) -> USize;
public pure fn insert_bits(value: USize, bits: USize, offset: USize, width: USize) -> USize;
```

#### 境界テーブル {#boundary-table}

`N = USIZE_BITS` とします。すべてのフィールド操作は境界ケースをホットパスから分離しているため、ホスト命令セットの癖にかかわらず `0..=N` 全体で全域関数となります。

| `width` | `extract_bits(v, o, w)` | `insert_bits(v, b, o, w)` | `field_mask(o, w)` |
|---|---|---|---|
| `0` | `0` | `value`（フィールドなし、変更なし） | `0` |
| `1..N-1` | `(v >> o) & ((1 << w) - 1)` | `(v & !field) \| ((b & low_mask) << o)` | `((1 << w) - 1) << o` |
| `N`（全幅） | `value`（全幅スルー読み取り） | `bits`（全幅上書き） | `!0`（全ビット 1） |

`width >= USIZE_BITS` の分離が存在するのは、`N >= bit_width` のとき LLVM が `shl ?, N` を poison と定義しているためです。さらに x86_64 のシリコン上ではシフトカウントを `N-1` でマスクするため、「全ビット 1」ではなく `1 << 0 = 1` が生成されてしまいます。この分離がなければホットパス式は境界で未定義動作（UB）を引き起こしますが、この分離によりすべての呼び出しが定義済みとなります。

#### 代数則 {#algebraic-laws}

すべての操作は次の代数契約を伴います。

| 操作 | 法則 |
|---|---|
| `set_bit / clear_bit / set_bits / clear_bits` | **冪等性**: 同じマスク/インデックスで 2 回適用しても 1 回適用した場合と同じです。 |
| `toggle_bit` | **自己逆元**: `toggle_bit(toggle_bit(v, n), n) == v`。 |
| `extract_bits ∘ insert_bits` | **ラウンドトリップ**: `o + w ≤ USIZE_BITS` を満たす任意の値に対して `extract_bits(insert_bits(v, b, o, w), o, w) == b & field_mask(0, w)`。 |
| `field_mask` | **非重複和集合**: `o + w + k ≤ USIZE_BITS` のとき `field_mask(o, w) \| field_mask(o + w, k) == field_mask(o, w + k)`。 |
| `insert_bits` | **隣接フィールド独立性**: `[o, o + w)` の外側にあるすべてのビットを未変更のまま残します。 |
| `test_bit` ↔ `extract_bits` | すべての `n < USIZE_BITS` に対して `test_bit(v, n) == (extract_bits(v, n, 1) == 1)`。 |
| `set_bit` ↔ `set_bits` | `set_bit(v, n) == set_bits(v, 1 << n)`（単一ビット形式は単位マスクに特殊化したマスク形式です）。`clear_bit` ↔ `clear_bits` も同様です。 |

#### 呼び出し側の契約（実行時検証なし） {#caller-contracts-not-runtime-enforced}

```
n < USIZE_BITS                  *_bit 操作用
offset + width <= USIZE_BITS    *_bits / extract / insert 用
width <= USIZE_BITS             field_mask / extract / insert 用
```

これらに違反すると、基盤となるシフトの LLVM-poison 値が黙って返され、後続の計算は定義済みではあるものの無意味な値のまま続行されます。ビットフィールドのコード生成呼び出し箇所は周囲の `@bits(N)` アノテーションからこれらの不変条件を証明するため、実行時チェックは純粋なオーバーヘッドにしかなりません。

#### 例 — パックされたセンサーサンプル {#example-packed-sensor-sample}

```verum
mount core.sys.bitfield;

// 16 ビットパック済みサンプル: 4 ビットチャネル | 12 ビット値
fn pack_sample(channel: USize, value: USize) -> USize {
    let raw = bitfield.insert_bits(0 as USize, channel, 0 as USize, 4 as USize);
    bitfield.insert_bits(raw, value, 4 as USize, 12 as USize)
}

fn unpack_sample(raw: USize) -> (USize, USize) {
    let channel = bitfield.extract_bits(raw, 0 as USize, 4 as USize);
    let value   = bitfield.extract_bits(raw, 4 as USize, 12 as USize);
    (channel, value)
}
```

#### `BitfieldElement` および `Bitfield` プロトコル {#bitfieldelement-and-bitfield-protocols}

これらのプロトコルは、コンパイラが生成する `@bitfield` 型（下記の `@bitfield` 属性を参照）の基盤となります。

```verum
public type BitfieldElement is protocol {
    const BIT_WIDTH: USize;
    fn from_bits(bits: USize) -> Self;
    fn to_bits(self) -> USize;
};

implement BitfieldElement for Bool   { const BIT_WIDTH: USize = 1;  ... }
implement BitfieldElement for UInt8  { const BIT_WIDTH: USize = 8;  ... }
implement BitfieldElement for UInt16 { const BIT_WIDTH: USize = 16; ... }
implement BitfieldElement for UInt32 { const BIT_WIDTH: USize = 32; ... }
implement BitfieldElement for UInt64 { const BIT_WIDTH: USize = 64; ... }

public type Bitfield is protocol {
    const SIZE_BYTES: USize;
    const SIZE_BITS:  USize;
    fn zero() -> Self;
    fn as_bytes(&self)        -> &[UInt8];
    fn as_bytes_mut(&mut self) -> &mut [UInt8];
};
```

コンパイラは `@bitfield` でアノテーションされた任意の型に対して `Bitfield` を自動導出します。ビットフィールドのフィールドには絶対的な制限が 1 つあります：アドレスを取得することはできません（`&field` は禁止されています）。合計ビット数はバイト境界にアラインされている必要があります（または明示的な `@padding` を使用してください）。

#### `@bitfield` 属性と導出型 {#bitfield-attribute-and-derived-types}

```verum
@repr(C)
@bitfield
@endian(little)
public type TcpFlags is {
    @bits(1) fin: Bool,
    @bits(1) syn: Bool,
    @bits(1) rst: Bool,
    @bits(1) psh: Bool,
    @bits(1) ack: Bool,
    @bits(1) urg: Bool,
    @bits(2) reserved: UInt8,
};

let flags = TcpFlags { fin: true, syn: true, ..TcpFlags.zero() };
assert(flags.fin);
assert(flags.syn);
```

コンパイル時検証ヘルパー（`@bitfield` ローワリングで使用されます）：

```verum
@const public fn verify_byte_alignment<TOTAL_BITS: meta USize>() -> Bool
    where TOTAL_BITS % 8 == 0;

@const public fn verify_field_width<FIELD_BITS: meta USize, TYPE_BITS: meta USize>() -> Bool
    where FIELD_BITS <= TYPE_BITS;

@const public fn verify_enum_fits<MAX_VARIANT: meta USize, BITS: meta USize>() -> Bool
    where MAX_VARIANT < (1 << BITS);
```

#### 未解決の不具合 {#open-defects}

`core-tests/sys/bitfield/` 配下の適合性スイートは、実行時にスイートが合格するのを妨げている 3 つの言語レベルの不具合を固定しています。それぞれに言語実装トラック上の独自タスクがあります。

| # | 不具合 | ステータス |
|---|---|---|
| 1 | モジュール間の自由関数ディスパッチが、インタプリタ下での実行時に暗黙的に `Unit`/nil を返していました — すべての `mount X.{free_fn}` および `module.fn(args)` 呼び出し箇所に影響していました。 | **解消済み** |
| 2 | `mount X.{public_const}` がコード生成用に名前を登録しないため、`public const` のモジュール間インポートが未定義変数エラーを報告します。回避策：`mount X; X.CONST`。 | 部分的 — ベアマウント形式は動作しますが、選択形式は動作しません |
| 3 | `core.math.bits` 内の並列 UInt64 実装により、以前は単相化時のコード生成が誤った実装へディスパッチしていました。単一の正規の配置先（`core.sys.bitfield`）へ統合することで**解消**し、再発防止のため `regression_test.vr` に固定されています。 | 解消済み |
| 4 | AOT コンパイルにおいて、`core/database/sqlite/native/vfs_xcurrenttime_api/clock.vr` の `resolution_for` などの標準ライブラリ return 式内のベアバリアントに対して `undefined variable: <VariantName>` が報告される場合があります。バリアントを修飾すること（`Resolution.RsSeconds`）が文書化された回避策です。 | 未解決：宣言の戻り値型が式位置のバリアントルックアップに到達する必要があります。 |

これらの不具合は `core.sys.bitfield` 固有のものではなく、モジュール間の自由関数呼び出しを行うあらゆるモジュールへ波及する基盤的な言語レベルのギャップです。いずれかを解消すれば、多くの下流モジュールで一斉にカバレッジが解放されます。

### MMIO — メモリマップド I/O {#mmio-memory-mapped-i-o}

```verum
// モードはアクセスがどのように順序付けられるかではなく、ハードウェアが何を許可するかを
// 示します — すべての MMIO アクセスは構造上 volatile です。
type AccessMode is
    ReadOnly | WriteOnly | ReadWrite | ReadWriteOnce
    | WriteOneToClear | WriteOneToSet;

// モードを保持するのではなくモードでパラメータ化され、
// コンパイル時にアドレスから構築される `MmioRegister`。
type MmioRegister<T: Copy, MODE> is { addr: *volatile mut T };

implement<T: Copy, MODE> MmioRegister<T, MODE> {
    @const fn at(addr: USize) -> MmioRegister<T, MODE>;
}

type MemoryRegion is { start: USize, size: USize, flags: MemoryFlags };
type MemoryFlags  is (UInt32);          // READ | WRITE | EXEC | DMA

implement MemoryRegion { fn contains(&self, addr: USize) -> Bool; }

// core.intrinsics.lowlevel.mmio より、ここで再エクスポートされます。
fn volatile_load<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);
fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;
fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

fn barrier(kind: BarrierKind);
fn dmb();
fn compiler_barrier();
fn dsb();
fn isb();
```

後続のメモリ操作がレジスタ読み取りの後に続く必要がある場合は `volatile_load_acquire` を使用します。先行する操作がレジスタ書き込みより前に完了する必要がある場合は `volatile_store_release` を使用します。`core.sys.mmio` は `barrier` の呼び出し用に `BarrierKind` もエクスポートします。現在の `barrier` のホスト実装は空の本体を持っています。

### 割り込み {#interrupts}

`core.sys.interrupt.InterruptCell<T>` は 1 つの値を格納します。`try_with` に渡された同期コールバックはその値の所有権を受け取り、`(replacement, result)` を返します。セルは `replacement` を格納し、`Result.Ok(result)` を返します。結果には呼び出し側から独立して提供された値を借用させることができます。

```verum
mount core.sys.interrupt.InterruptCell;

fn increment(value: Int) -> (Int, Int) {
    let next = value + 1;
    (next, next)
}

fn main() {
    let cell: InterruptCell<Int> = InterruptCell.new(40);
    assert(cell.try_with(increment) is Result.Ok(41));
    assert(cell.try_with(increment) is Result.Ok(42));
}
```

再帰呼び出しや、別の呼び出し側が同じセルを更新しようとした場合は即座に `Result.Err(InterruptCellError.Busy)` を受け取ります。コールバックが巻き戻し（unwind）を起こした場合、ガードはセルを解放し、それ以降のアクセスは `InterruptCellError.Poisoned` を返します。セルへの排他アクセス権を持つ呼び出し側は、`get_mut()` を使用して `Result<&mut T, InterruptCellError>` を取得できます。

`with_disabled` は同じ更新を `CriticalSection` 内で適用します。そのガードは、ハードウェア割り込みマスクを実装するターゲット上でローカル割り込みマスクを保存および復元します。ホスト環境プロセスではオペレーティングシステムがそのマスクを制御し、セルのロックが更新を直列化します。

---

## バイト範囲ファイルロッキング — `sys.locking` {#byte-range-file-locking-sys-locking}

型付きかつケイパビリティ安全なアドバイザリバイト範囲ロッキングです。Linux と macOS では `fcntl(F_OFD_SETLK)` を、Windows では `LockFileEx` をラップします。[`core.database`](/ja/docs/stdlib/database) が SQLite の 5 状態ロッキングプロトコルを実装するために使用しています。

```verum
mount core.sys.locking.{LockRegion, FileLockKind, LockHandle, try_lock, unlock};

public type LockKind is Shared | Exclusive;     // Unlock バリアントなし — unlock が消費する
public type LockRegion is { start: Int, length: Int };  // length == -1 ⇒ EOF まで
public type LockError is
      Conflict(owner_pid: Maybe<Int>)           // EAGAIN / EWOULDBLOCK
    | IoFailure(OSError);

public type affine LockHandle is { /* ... */ }; // RAII; 消費が必須
```

### コアサーフェス {#core-surface}

```verum
public fn try_lock(fd: FileDesc, region: LockRegion, kind: LockKind)
    -> Result<LockHandle, LockError>;

public fn unlock(handle: LockHandle) -> Result<(), LockError>;

// 単一バイトロック用の簡易関数（SQLite PENDING_BYTE / RESERVED_BYTE）
public fn try_lock_byte_exclusive(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
public fn try_lock_byte_shared(fd: FileDesc, offset: Int)
    -> Result<LockHandle, LockError>;
```

`LockHandle` 上の **affine** アノテーションが安全性サーフェスです：ハンドルはムーブできますがコピーはできず、`unlock` を呼ばずにドロップするとコンパイルエラーになります。基盤となる fd 上でロックがリークすることはありません。

POSIX ではアドバイザリ、Windows では必須ロックとなります。NFS はサポートされていません — NFS 上の fd に対する `try_lock` は黙って「成功」を返すのではなく `IoError(OSError)` として表面化します。

## クラッシュセーフな永続化 — `sys.durability` {#crash-safe-persistence-sys-durability-1}

`sys.common` 内の永続化プリミティブの名前付き再エクスポートです。専用モジュールにより、呼び出し側はインポート箇所でその意図を宣言できます。

```verum
mount core.sys.durability.{full_fsync, sync_directory};
```

| 関数 | 動作 |
|----------|-----------|
| `full_fsync(fd)` | Linux: `fsync(fd)`。macOS: `fcntl(fd, F_FULLFSYNC)`。Windows: `FlushFileBuffers(handle)`。OS のページキャッシュだけでなく、データが安定ストレージに書き込まれた後にのみ戻ります。 |
| `sync_directory(path)` | ディレクトリを読み取り専用で開き、`fsync` して閉じます。POSIX では、電源喪失後も名前の変更が生存するために `rename`/`unlink`/`creat` の後に必要です。Windows では no-op です（NTFS がディレクトリ更新を同期的にジャーナリングするため）。 |

[`core.database`](/ja/docs/stdlib/database) が WAL フレームのフラッシュとチェックポイントの間で使用し、[`core.io.atomic_write`](/ja/docs/stdlib/io) が書き込み後リネームパターンで使用し、あらゆるファイルバックキャッシュで使用されます。macOS では `F_FULLFSYNC` の区別が重要です — Darwin における通常の `fsync()` はディスクの書き込みキャッシュをフラッシュ**しません**。

---

## 権限ゲーティング（`#12` / P3.2） {#permission-gating-12-p3-2}

すべての生システムコール組み込み関数（`syscall0..=syscall6`、`IntrinsicCategory.Syscall`）は、`IntrinsicHint.RequiresPermission` マーカー付きで登録されます。コード生成はこのマーカーを参照し、組み込み関数の本体の前に `__permission_check(scope, target) -> Result<(), PermissionDenied>` ゲートを挿入することで、拒否リスト化されたコンテキスト（サンドボックス化されたスクリプト、ケイパビリティが減衰されたサブルーチン）が暗黙的に OS リソースへアクセスするのではなく、型付きの拒否を受け取るようにします。

このマーカーは組み込み関数レジストリレベルで 2 つのピンチェックによって強制されます。

- すべての `Syscall` カテゴリ組み込み関数がこのヒントを持ちます。これを持たずに新しく追加されたものはレジストリビルド時に明示的に失敗します。
- たまたま `IoEffect` を持つ `Time`、`Platform`、`Logging` 組み込み関数は `RequiresPermission` を持っては**なりません**。それらをゲートすると、セキュリティ上の利点がない（呼び出し側制御のリソースターゲットを持たない）にもかかわらず、すべての `print()` と `monotonic_nanos()` が権限ルーターを通過することになってしまいます。

コード生成側のチェック挿入（ウォーム時オーバーヘッド ≤2 ns のための `(scope, target)` ごとのキャッシュ付き）は後続フェーズとなります。

## プラットフォーム固有モジュール {#platform-specific-modules}

### Linux（`@cfg(target_os = "linux")`） {#linux-cfg-targetos-linux}

```verum
mount sys.linux;

// 直接システムコール（ゲート済み — 7 つすべてが IntrinsicHint.RequiresPermission を持つ）
unsafe fn syscall_raw(num: Int, a0..a5: Int) -> Int
unsafe fn syscall6(num: Int, a0..a5: Int) -> Int

// 共通ラッパー
unsafe fn read(fd: Int, buf: *mut Byte, count: Int) -> Int
unsafe fn write(fd: Int, buf: *const Byte, count: Int) -> Int
unsafe fn close(fd: Int) -> Int
fn mmap(addr: Int, len: Int, prot: MemProt, flags: MapFlags, fd: FileDesc, offset: Int) -> Result<&unsafe Byte, OSError>
fn munmap(addr: &unsafe Byte, len: Int) -> Result<(), OSError>
fn mprotect(addr: &unsafe Byte, len: USize, prot: Int32) -> Result<(), OSError>

// プロセス
fn getpid() -> Int           fn gettid() -> Int
fn exit(code: Int) -> !      fn exit_group(code: Int) -> !

// 同期
unsafe fn futex_wait(uaddr: *mut Int32, expected: Int32, timeout: *const Timespec) -> Int
unsafe fn futex_wake(uaddr: *mut Int32, n: Int) -> Int

// 時刻
fn clock_gettime(clk_id: Int) -> Timespec
type Timespec is { tv_sec: Int64, tv_nsec: Int64 };

// I/O ドライバ
type IoUringDriver is { ... };
type EpollDriver   is { ... };

// 同期プリミティブ（futex ベース）
type Thread  is { ... };
type Mutex   is { ... };
type Condvar is { ... };
type SpinLock is { ... };
```

### macOS（`@cfg(target_os = "macos")`） {#macos-cfg-targetos-macos}

```verum
mount sys.darwin;

// libSystem.B FFI
@extern("C") fn malloc(size: Int) -> *mut Byte
@extern("C") fn free(ptr: *mut Byte)
@extern("C") fn read(fd: Int, buf: *mut Byte, n: Int) -> Int

// Mach
type mach_port_t = UInt32;
fn mach_task_self() -> mach_port_t
fn mach_vm_allocate(task, addr, size, flags) -> KernReturn
fn mach_vm_deallocate(task, addr, size) -> KernReturn
```

### Windows（`@cfg(target_os = "windows")`） {#windows-cfg-targetos-windows}

Windows の標準ストリームは `GetStdHandle` を用いて `FileDesc.STDIN`、`FileDesc.STDOUT`、`FileDesc.STDERR` を解決します。その他のファイル記述子は既存の Win32 ハンドルを保持します。同期的な読み取りと書き込みはバイトバッファを `ReadFile` または `WriteFile` に渡し、Windows が返したバイト数を報告します。ファイルの終端（EOF）または壊れたパイプに遭遇した読み取りは 0 バイトを返します。

`core.sys.windows.kernel32` はシステム呼び出し規約で `kernel32.dll` から `GetStdHandle`、`GetLastError`、`ReadFile`、`WriteFile` をインポートします。また、`CreateFileW`、`VirtualAlloc`、`VirtualFree` などのファイルおよび仮想メモリ API も宣言しています。`NtCreateFile` などのネイティブファイル API は `core.sys.windows.ntdll` で宣言されています。Windows I/O 完了ポートドライバは `core.sys.windows.IocpDriver` として利用できます。

---

## 代替ランタイム {#alternative-runtimes}

### 組み込み（`@cfg(runtime = "embedded")`） {#embedded-cfg-runtime-embedded}

```verum
mount sys.embedded;

// スタックアロケータ（ヒープなし）
fn stack_alloc(size: Int, align: Int) -> Maybe<*mut Byte>
fn stack_reset()                                // マーク位置までリセット

// 非同期スタブ（同期シム）
// async {...}.await   はブロッキング実行へコンパイルされる
```

### `no_runtime`（`@cfg(runtime = "no_runtime")`） {#noruntime-cfg-runtime-noruntime}

```verum
mount sys.no_runtime;

// すべてのヒープ操作は None / エラーを返す
// 非同期はコンパイル時に除去される
// カーネル起動、ブートローダ向けに使用される
```

---

## 相互参照 {#cross-references}

- **[mem](/ja/docs/stdlib/mem)** — `os_alloc` がセグメントアロケータへメモリを供給します。
- **[io](/ja/docs/stdlib/io)** — ファイル操作は `sys.file_ops` 経由で呼び出されます。
- **[net](/ja/docs/stdlib/net)** — TCP/UDP は `sys.net_ops` と IO エンジンを使用します。
- **[async](/ja/docs/stdlib/async)** — エグゼキュータはレディネス検出に IO エンジンを使用します。
- **[intrinsics → runtime](/ja/docs/stdlib/intrinsics)** — 低レベルな時刻、TLS、システムコール組み込み関数です。
