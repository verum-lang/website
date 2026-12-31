---
title: signal
description: "Linux および macOS における非同期合流シグナルストリーム、プロセスディスポジション、およびスコープ付きシグナルガード。"
status: partial
status_detail: "core-tests/signal は Signal バリアントおよび POSIX シグナル番号に対する部分的なインタプリタカバレッジを持ちます。非同期シグナルストリームおよびプロセスガードは言語適合性スイートでテストされています。"
locale: "ja"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/ja/docs/stdlib/signal"
---

# `core.signal` — OS シグナル処理 {#core-signal-os-signal-handling}

Verum におけるプロセスシグナル処理は、Ring 3（`core.sys.signal` および `core.signal`）と Ring 5（`core.shell.signal`）にわたる 3 つの層で構成されています。Linux および macOS（`@cfg(any(target_os = "linux", target_os = "macos"))`）では、`core.signal` がプロセス所有のカーネル監視に裏打ちされた非同期合流シグナル購読を提供し、`core.sys.signal` がシグナル識別子、同期コールバック、および生のディスポジションを公開します。

| 層 | モジュール | Ring | プラットフォーム | 主なユースケース |
|---|---|---|---|---|
| **ディスポジションとコールバック** | `core.sys.signal` | Ring 3 | Linux、macOS（`Signal` 番号は Windows でもマップ済み） | `Signal` ADT、`SignalFlag`、生ディスポジション（`ignore_signal`、`reset_signal`、`raise_signal`）、自動非キャプチャコールバック（`on_signal`）、およびスコープ付きキャプチャ登録（`SignalRegistration`）。 |
| **非同期合流ストリーム** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | ワンショット非同期ウェイター（`ctrl_c`、`terminate`、`hup`、`shutdown_signals`、`wait_for`）およびマルチシグナル `SignalStream`（`AsyncIterator`）。 |
| **シェル RAII ガード** | `core.shell.signal` | Ring 5 | Linux、macOS | CLI およびスクリプト用ラッパー：`SignalGuard`（`@must_consume` `affine`）、`trap`、`with_trap`、`cleanup_on_exit`。 |

```mermaid
flowchart LR
    K["カーネル監視<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## シグナル処理 API の選択 {#choosing-a-signal-api}

| 用途 | API | プラットフォーム／ライフサイクル |
| --- | --- | --- |
| 非同期サーバーにおけるグレースフルシャットダウンや再読み込みの調整（`select`、`CancellationToken`） | `core.signal`（`shutdown_signals`、`ctrl_c`、`signal_stream`、`SignalStream`） | Linux および macOS；カーネル監視に裏打ちされた合流非同期ストリーム |
| 選択したスレッド上で決定論的にディスパッチされるキャプチャ付きハンドラ | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux および macOS；明示的なポーリングを伴うスコープ付き登録 |
| プロセス全体の非キャプチャフラグまたは軽量コールバック | `core.sys.signal.on_signal` + `SignalFlag` | 最小限のオーバーヘッド；シグナルコンテキストから設定されるアトミックフラグ |
| カーネル既定のシグナルディスポジションの無視または復元（`SIGPIPE`、`SIGINT`） | `ignore_signal`、`reset_signal`、`raise_signal`（`core.sys.signal`） | 直接的なプロセスディスポジション制御 |
| スコープ終了時の自動復元を備えた CLI／スクリプト用トラップ | `core.shell.signal`（`SignalGuard`、`trap`、`with_trap`、`cleanup_on_exit`） | Linux および macOS；`@must_consume` `affine` RAII ガード |

---

## クイックスタート {#quick-start}

### 純粋なシグナルメタデータと `SignalFlag` の状態（OS シグナルなしで実行可能） {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### `select` と `CancellationToken` によるグレースフルサーバーシャットダウン {#graceful-server-shutdown-with-select-and-cancellationtoken}

`shutdown_signals()` を `core.async.cancellation` の `CancellationTokenSource` と組み合わせることで、`SIGINT`、`SIGTERM`、または `SIGHUP` がアクティブなワーカー全体の協調的なドレインを開始するようにします。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // キャンセルされるまで接続を受け入れるか作業単位を処理する。
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // 切断されたソケットがプロセスを終了させる代わりにエラーを返すよう SIGPIPE を無視する。
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### `SIGHUP` による設定のライブ再読み込み {#live-configuration-reload-on-sighup}

プロセスを再起動せずに設定を再読み込みするため、繰り返される配送にわたって永続的な `SignalStream` を開いたまま保持します。

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## `Signal` 識別子（`core.sys.signal`） {#signal-identifiers-core-sys-signal}

`Signal` は標準的な POSIX シグナルを表現します（Windows 上の `to_raw` および `from_raw` 用のコンソール制御イベントマッピングを含みます）。`Debug`、`Display`、`PartialEq`、`Eq`、`Clone`、および `Copy` を実装します。

### バリアントとプラットフォーム番号 {#variants-and-platform-numbers}

| バリアント | POSIX 名 | Linux | macOS | Windows `to_raw()` | 捕捉可能 | 意味 |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | はい | 端末ハングアップまたは設定再読み込み |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | はい | 対話的割り込み（`Ctrl+C`） |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | はい | キーボードからの終了（`Ctrl+\`） |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | はい | 不正命令 |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | はい | プロセスアボート |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | はい | 浮動小数点例外 |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **いいえ** | 無条件プロセス終了 |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | はい | 無効なメモリ参照 |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | はい | 読み手のないパイプまたはソケットへの書き込み |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | はい | アラームタイマー満了 |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | はい | グレースフル終了要求 |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | はい | ユーザー定義シグナル 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | はい | ユーザー定義シグナル 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | はい | 子プロセスの停止または終了 |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | はい | 停止中プロセスの再開 |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **いいえ** | 無条件プロセス停止 |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | はい | 端末停止（`Ctrl+Z`） |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | はい | 端末ウィンドウサイズ変更 |

### `Signal` メソッド {#signal-methods}

| メソッド | シグネチャ | 挙動 |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | ターゲットプラットフォームの生シグナル番号を返します（Windows 上の未サポートシグナルでは `-1`）。 |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | ターゲットプラットフォームのシグナル番号を `Signal` に変換し、未認識の場合は `Maybe.None` を返します（Windows では `0`、`2`、および `6` が `Int`、`Term`、および `Abort` にマップされます）。 |
| `name` | `pure fn name(&self) -> Text` | 正規 POSIX 名（`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`）を返します。`Display` と `Debug` でも使用されます。 |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | `Signal.Kill` と `Signal.Stop` に対しては `false`、その他のすべてのバリアントに対しては `true` を返します。 |

---

## 非同期待機とストリーミング（`core.signal`） {#asynchronous-waiting-and-streaming-core-signal}

`core.signal` 内のすべての項目は `@cfg(any(target_os = "linux", target_os = "macos"))` が成り立つ場合にのみコンパイルされます。

### ワンショット非同期関数 {#one-shot-async-functions}

| 関数 | シグネチャ | 完了条件 |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | 購読後の最初の `Signal.Int` 配送 |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | 購読後の最初の `Signal.Term` 配送 |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | 購読後の最初の `Signal.Hup` 配送 |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | 最初の `Signal.Int`、`Signal.Term`、または `Signal.Hup` 配送 |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | `signals` 内のいずれかのシグナルに一致する最初の配送。空スライスに対しては `SignalStreamError.EmptySubscription` を返す |

### 永続購読（`SignalStream`） {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` はカーネル監視をインストールする前に要求されたすべてのシグナルを検証し、重複エントリを排除し、各監視を更新して購読者の開始エポックを記録したうえで `SignalStream` を返します。

| メソッド / 実装 | シグネチャ | 挙動 |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | プロセス所有のカーネル監視上に独立した購読カーソルを作成します。 |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | ノンブロッキングポーリング。プロセスレジストリミューテックスを取得し、ラウンドロビンカーソル順でカーネル監視をドレインし、`Maybe.Some(signal)` または `Maybe.None` を返します。 |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | 非同期ポーリング。空ストリームに対しては即座に `Maybe.None` を返し、それ以外では `try_next()` をポーリングし、静かな間は 20 ms 非同期スリープします。 |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | `core.async.async_iterator.AsyncIterator` を実装し、`SignalStream.next()` に委譲します。 |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` は `Display` と `Debug` を実装します。ポーリングおよび登録の失敗によってシグナル配送が合成されることは決してありません。

| バリアント | 原因 |
|---|---|
| `Uncatchable(Signal)` | 購読が `Signal.Kill` または `Signal.Stop` を要求した。監視をインストールする前に事前検証される。 |
| `OperatingSystem(Signal, OSError)` | プラットフォーム `SignalWatch` のインストールまたはドレインが OS エラーで失敗した。 |
| `Poisoned` | プロセスグローバルのシグナルレジストリミューテックスがロック中のパニックによりポイズン状態になった。 |
| `SequenceExhausted(Signal)` | `Signal` の 64 ビット配送エポックカウンタがオーバーフローした。このエラーが表面化する前に保留中の通知は依然として配送される。 |
| `EmptySubscription` | `wait_for(&[])` が空のシグナルスライスで呼び出された。 |

### 配送と所有権のセマンティクス {#delivery-and-ownership-semantics}

- **合流通知：** ポーリング間の複数回の OS 配送は、空でないカーネルドレインごとに 1 回エポックを進めます。`SignalStream` は通知ストリームであり、個々の `kill(2)` 呼び出しの無損失カウンタではありません。
- **独立したカーソル：** 同じシグナルを購読する 2 つの重複した `SignalStream` 値は、それぞれ自身が観測したエポックを追跡します。一方をポーリングしても、他方の保留中通知を消費することなく共有エポックが進みます。
- **過去の配送のリプレイなし：** ストリームを作成すると現在のエポックにベースラインが設定されるため、`signal_stream(...)` より前に配送されたシグナルはリプレイされません。
- **ラウンドロビンの公平性：** 各 `try_next()` 呼び出しは開始カーソルを回転させるため、頻繁なシグナルが同じ購読内の他のシグナルを飢餓状態にすることはありません。
- **プロセス寿命の監視：** `core.signal` を通じてインストールされた監視はプロセスグローバルのレジストリに存続し、個々の `SignalStream` 値がドロップされた後もインストールされたまま残ります。マルチシグナル要求がカーネルインストールの途中で失敗した場合、すでにインストールされた監視はレジストリによって所有されたままになります。`ignore_signal`、`reset_signal`、または `SignalRegistration.install` を直接呼び出す場合はこの所有者と調整してください。

---

## ディスポジションと同期コールバック（`core.sys.signal`） {#dispositions-and-synchronous-callbacks-core-sys-signal}

生のディスポジション制御、シグナルセーフなアトミックフラグ、自動プロセスコールバック、またはローカル状態をキャプチャするスコープ付きコールバックが必要な場合は、`core.sys.signal` を直接使用してください。

### 自由関数 {#free-functions}

| 関数 | シグネチャ | プラットフォームと挙動 |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Linux/macOS 上に環境を持たないプロセスコールバックをインストールします。バックグラウンド非同期ワーカー（`dispatch_async_worker`）が 10 ms ごとに監視をポーリングし、合流バッチごとに 1 回ハンドラを実行します。再登録するとコールバックが置き換わります。キャプチャ付きクロージャは `SignalError.RequiresOwnedRegistration(sig)` を返します。 |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS 上で `SIG_IGN` を設定します（またはアクティブな自動監視を更新します）。`Kill` と `Stop` を拒否します。一般に `Signal.Pipe` に使用されます。 |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS 上で `SIG_DFL` を復元します（またはアクティブな自動監視を更新します）。`Kill` と `Stop` を拒否します。 |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | `kill(getpid(), signum)` 経由で現在のプロセスに `sig` を送信します。自動ワーカーがコールバックの呼び出しを完了する前に返ることがあります。 |

### `SignalFlag` — アトミックでシグナルセーフなフラグ {#signalflag-atomic-signal-safe-flag}

`raise_signal` はバックグラウンドのシグナルワーカーが `on_signal` コールバックを実行する前に返る可能性があるため、ハンドラからメインループへの完了通知は `SignalFlag`（`Acquire`/`Release`/`AcqRel` オーダリングを持つ `AtomicBool` により実装；`Debug` および `Display` を実装）を通じて伝達してください。

| メソッド | シグネチャ | オーダリングと挙動 |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | 未設定フラグ（`false`）を作成します。`static` 束縛で安全です。 |
| `set` | `fn set(&self)` | フラグを設定します（`Release`）。 |
| `clear` | `fn clear(&self)` | フラグをクリアします（`Release`）。 |
| `take` | `fn take(&self) -> Bool` | アトミックに以前の値を読み取り、`false` にリセットします（`AcqRel`）。 |
| `is_set` | `fn is_set(&self) -> Bool` | 現在のフラグ状態を読み取ります（`Acquire`）。 |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — スコープ付きキャプチャコールバック {#signalregistration-scoped-capturing-callbacks}

Linux および macOS では、`SignalRegistration` は OS ディスポジション監視と、登録の生存期間中有効な**ローカルデータをキャプチャできる**同期 `fn()` コールバックの双方を所有する `affine` リソースです。

| メソッド | シグネチャ | 挙動 |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | `sig` のために OS ディスポジションを排他的に予約し、`handler` を束縛します。 |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | 新しいコールバックに入れ替えます。すでに保留中の通知があれば置換後のコールバックが呼ばれます。 |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | **呼び出しスレッド**上で監視をドレインします。空でないバッチに対して `handler` を 1 回呼び出した後 `Result.Ok(true)` を返し、静かな場合は `Result.Ok(false)` を返します。 |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | インストール前にアクティブだった OS ディスポジションを明示的に復元します。 |
| `Drop` | `fn drop(&mut self)` | 登録がドロップされると自動的に以前のディスポジションを復元します。 |

`SignalRegistration` がアクティブである間、そのシグナルの OS ディスポジションに対する排他的所有権を保持します。`close()` またはドロップによってディスポジションが復元されるまで、他の監視、`ignore_signal`、および `reset_signal` はそれを上書きできません。

### `SignalError` {#signalerror}

`SignalError` は `Debug`、`Display`、`Describable`、`PartialEq`、および `Eq` を実装します。

| バリアント | 原因 |
|---|---|
| `Uncatchable(Signal)` | `Signal.Kill` または `Signal.Stop` を処理、無視、またはリセットしようとした。 |
| `InvalidSignal(Int)` | 未認識のプラットフォームシグナル番号。 |
| `RequiresOwnedRegistration(Signal)` | キャプチャ付きクロージャを `on_signal` または `SignalGuard.install` に渡した。代わりに `SignalRegistration.install` を使用してください。 |
| `RegistrationFailed(Int)` | カーネル監視または `sigaction` のインストール/復元に失敗したか、ディスポジションがすでに排他的に予約されている。 |
| `RaiseFailed(Signal, Int)` | 保持された OS `errno` コードにより `kill(2)` が失敗した。 |
| `Unsupported(Signal)` | ターゲットプラットフォーム上に操作のバックエンドが存在しない（例：Windows）。 |

---

## シェル RAII ガード（`core.shell.signal`） {#shell-raii-guards-core-shell-signal}

CLI ユーティリティおよびスクリプト向けに、`core.shell.signal`（Ring 5）は `core.sys.signal` の上に世代追跡付き RAII ガードを重ねています。

| 項目 | シグネチャ | 挙動 |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | シグナル登録世代を保持します。`SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(mut self)`、および `Drop`。現在のガードを解放すると以前の OS ディスポジションが復元され、置き換え済みの古いガードを解放しても新しいハンドラはアクティブなまま残ります。 |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 非キャプチャプロセスハンドラをインストールします（`on_signal` のエイリアス）。 |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | `Signal.Int` のハンドラをインストールします。 |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | `Signal.Term` のハンドラをインストールします。 |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | `Signal.Int`、`Signal.Term`、および `Signal.Hup` に `handler` をインストールします。 |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | `body()` の実行期間中 `SignalGuard` 経由で `handler` をインストールし、その後ガードを解放します（インストール失敗時はパニックします）。 |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `Signal.Int` に特化した `with_trap`。 |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | `body()` の実行中 `sig` を無視し、その後 `SIG_DFL` を復元します。 |

---

## 現在の制限事項とステータス {#current-limitations-and-status}

:::warning{title="スタンドアロン Linux AArch64 におけるキャプチャ付きハンドラ"}
キャプチャ付きの `SignalRegistration` ハンドラをインストールするスタンドアロン（freestanding）なネイティブ Linux AArch64 バイナリは、クロージャ割り当てと例外パスがメモリ、I/O、および POSIX スレッドローカルストレージシンボルを参照するため、現在リンク時に失敗します。非キャプチャハンドラおよびホステッドビルドは影響を受けません。
:::

- **Windows カバレッジ：** `Signal.to_raw` と `Signal.from_raw` は Windows 上で `Int`、`Term`、および `Abort` をマップしますが、`core.signal` および `core.sys.signal` のコールバック/ディスポジション API は Linux と macOS のみにバックエンドがあります（他のターゲットでは `SignalError.Unsupported`）。
- **排他的ディスポジション所有権：** 任意の時点で特定のシグナルの OS ディスポジションを予約できるカーネル監視（`core.signal` のグローバルレジストリ、`on_signal`、または `SignalRegistration`）は 1 つだけです。

| モジュール | ステータス | テストスイート |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## 関連項目 {#see-also}

- **[`core.sys`](/ja/docs/stdlib/sys)** — プラットフォームシステムコール層、`OSError`、および `SignalWatch` の内部構造。
- **[`core.async`](/ja/docs/stdlib/async)** — `select`、`AsyncIterator`、`CancellationToken`、およびタイマー。
- **[`core.shell`](/ja/docs/stdlib/shell)** — スクリプト作成ヘルパーおよび `core.shell.signal`。
- **[`core.sync`](/ja/docs/stdlib/sync)** — `SignalFlag` と `DeliveryEpoch` を支えるアトミックプリミティブ。
- **[`core.runtime`](/ja/docs/stdlib/runtime)** — 自動シグナルコールバックを駆動するワーカープール。
