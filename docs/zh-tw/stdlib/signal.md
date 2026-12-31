---
sidebar_position: 3
title: "signal"
description: "Linux 與 macOS 上的非同步合併訊號串流、程序處置方式與作用域訊號守衛。"
status: partial
status_detail: "core-tests/signal 在 Signal 變體與 POSIX 訊號編號上具備部分直譯器涵蓋率；非同步訊號串流與程序守衛已在語言一致性測試套件中測試。"
locale: "zh-tw"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/zh-tw/docs/stdlib/signal"
---

# `core.signal` — 作業系統訊號處理 {#core-signal-os-signal-handling}

Verum 中的程序訊號處理分成三個層級，橫跨 Ring 3（`core.sys.signal` 與 `core.signal`）以及 Ring 5（`core.shell.signal`）。在 Linux 與 macOS（`@cfg(any(target_os = "linux", target_os = "macos"))`）上，`core.signal` 提供由程序擁有的核心監看器所支援的非同步、合併式訊號訂閱，而 `core.sys.signal` 則公開訊號識別字、同步回呼與原始處置方式（dispositions）。

| 層級 | 模組 | Ring | 平台 | 主要使用情境 |
|---|---|---|---|---|
| **處置方式與回呼** | `core.sys.signal` | Ring 3 | Linux、macOS（`Signal` 編號亦映射於 Windows） | `Signal` ADT、`SignalFlag`、原始處置方式（`ignore_signal`、`reset_signal`、`raise_signal`）、自動無擷取回呼（`on_signal`）以及具作用域的擷取註冊（`SignalRegistration`）。 |
| **非同步合併串流** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | 單次非同步等待函式（`ctrl_c`、`terminate`、`hup`、`shutdown_signals`、`wait_for`）與多訊號 `SignalStream`（`AsyncIterator`）。 |
| **Shell RAII 守衛** | `core.shell.signal` | Ring 5 | Linux、macOS | CLI 與指令碼包裝器：`SignalGuard`（`@must_consume` `affine`）、`trap`、`with_trap`、`cleanup_on_exit`。 |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## 選擇訊號處理 API {#choosing-a-signal-api}

| 需求 | API | 平台／生命週期 |
| --- | --- | --- |
| 在非同步伺服器中協調優雅關閉或重新載入（`select`、`CancellationToken`） | `core.signal`（`shutdown_signals`、`ctrl_c`、`signal_stream`、`SignalStream`） | Linux 與 macOS；由核心監看支援的合併式非同步串流 |
| 在指定執行緒上確定性派送的擷取型處理常式 | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux 與 macOS；搭配明確輪詢的作用域註冊 |
| 全程序無擷取旗標或輕量級回呼 | `core.sys.signal.on_signal` + `SignalFlag` | 極低開銷；於訊號上下文中設定原子旗標 |
| 忽略或恢復預設核心訊號處置方式（`SIGPIPE`、`SIGINT`） | `ignore_signal`、`reset_signal`、`raise_signal`（`core.sys.signal`） | 直接控制程序處置方式 |
| 離開作用域時自動恢復的具作用域 CLI／指令碼 trap | `core.shell.signal`（`SignalGuard`、`trap`、`with_trap`、`cleanup_on_exit`） | Linux 與 macOS；`@must_consume` `affine` RAII 守衛 |

---

## 快速開始 {#quick-start}

### 純訊號中繼資料與 `SignalFlag` 狀態（不需作業系統訊號即可執行） {#pure-signal-helpers}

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

### 透過 `select` 與 `CancellationToken` 優雅關閉伺服器 {#graceful-server-shutdown-with-select-and-cancellationtoken}

結合 `shutdown_signals()` 與來自 `core.async.cancellation` 的 `CancellationTokenSource`，使 `SIGINT`、`SIGTERM` 或 `SIGHUP` 能跨活躍工作任務觸發協調一致的排空關閉：

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // 接受連線或處理工作單元直到被取消。
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // 忽略 SIGPIPE，使斷線的通訊端回傳錯誤而非終止程序。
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

### 收到 `SIGHUP` 時即時重新載入組態 {#live-configuration-reload-on-sighup}

在多次訊號傳遞之間保持持續開啟的 `SignalStream`，以便在不重啟程序的情況下重新載入組態：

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

## `Signal` 識別字（`core.sys.signal`） {#signal-identifiers-core-sys-signal}

`Signal` 代表標準 POSIX 訊號（在 Windows 上亦提供 `to_raw` 與 `from_raw` 的主控台控制事件映射）。它實作了 `Debug`、`Display`、`PartialEq`、`Eq`、`Clone` 與 `Copy`。

### 變體與平台編號 {#variants-and-platform-numbers}

| 變體 | POSIX 名稱 | Linux | macOS | Windows `to_raw()` | 可擷取 | 意義 |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | 是 | 終端機掛斷或組態重新載入 |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0`（`CTRL_C_EVENT`） | 是 | 互動式中斷（`Ctrl+C`） |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | 是 | 鍵盤退出（`Ctrl+\`） |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | 是 | 非法指令 |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | 是 | 程序中止 |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | 是 | 浮點數例外 |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **否** | 無條件終止程序 |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | 是 | 無效記憶體參考 |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | 是 | 寫入無讀取者的管道或通訊端 |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | 是 | 鬧鐘計時器到期 |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2`（`CTRL_CLOSE_EVENT`） | 是 | 優雅終止請求 |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | 是 | 使用者定義訊號 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | 是 | 使用者定義訊號 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | 是 | 子程序已停止或終止 |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | 是 | 繼續執行已停止的程序 |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **否** | 無條件停止程序 |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | 是 | 終端機停止（`Ctrl+Z`） |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | 是 | 終端機視窗大小變更 |

### `Signal` 方法 {#signal-methods}

| 方法 | 簽章 | 行為 |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | 回傳目標平台的原始訊號編號（在 Windows 上不支援的訊號回傳 `-1`）。 |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | 將目標平台訊號編號轉換為 `Signal`，若無法辨識則回傳 `Maybe.None`（在 Windows 上 `0`、`2` 與 `6` 分別映射為 `Int`、`Term` 與 `Abort`）。 |
| `name` | `pure fn name(&self) -> Text` | 回傳規範 POSIX 名稱（`"SIGHUP"`、`"SIGINT"`、…、`"SIGWINCH"`）。亦由 `Display` 與 `Debug` 使用。 |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | 對於 `Signal.Kill` 與 `Signal.Stop` 回傳 `false`，所有其他變體皆回傳 `true`。 |

---

## 非同步等待與串流（`core.signal`） {#asynchronous-waiting-and-streaming-core-signal}

`core.signal` 中的所有項目僅在 `@cfg(any(target_os = "linux", target_os = "macos"))` 成立時才會編譯。

### 單次非同步函式 {#one-shot-async-functions}

| 函式 | 簽章 | 完成條件 |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | 訂閱後首次收到 `Signal.Int` |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | 訂閱後首次收到 `Signal.Term` |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | 訂閱後首次收到 `Signal.Hup` |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | 首次收到 `Signal.Int`、`Signal.Term` 或 `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | 首次收到符合 `signals` 中任一訊號的通知；若傳入空切片則回傳 `SignalStreamError.EmptySubscription` |

### 持續訂閱（`SignalStream`） {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` 會在安裝任何核心監看器之前先驗證每個請求的訊號、去除重複項目、重新整理每個監看器以記錄訂閱者的起始世代（epoch），並回傳一個 `SignalStream`。

| 方法／實作 | 簽章 | 行為 |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | 建立涵蓋程序擁有之核心監看器的獨立訂閱游標。 |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | 非阻塞輪詢。取得程序登錄表互斥鎖、依循環輪詢（round-robin）游標順序排空核心監看器，並回傳 `Maybe.Some(signal)` 或 `Maybe.None`。 |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | 非同步輪詢。空串流會立即回傳 `Maybe.None`；否則輪詢 `try_next()`，並在無訊號時非同步休眠 20 ms。 |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | 實作 `core.async.async_iterator.AsyncIterator`，委派給 `SignalStream.next()`。 |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` 實作了 `Display` 與 `Debug`。輪詢與註冊失敗絕不會合成假的訊號傳遞。

| 變體 | 原因 |
|---|---|
| `Uncatchable(Signal)` | 訂閱請求了 `Signal.Kill` 或 `Signal.Stop`。在安裝任何監看器前即會事先驗證。 |
| `OperatingSystem(Signal, OSError)` | 安裝或排空平台 `SignalWatch` 時因作業系統錯誤而失敗。 |
| `Poisoned` | 程序全域訊號登錄表互斥鎖在鎖定期間因發生 panic 而毒化。 |
| `SequenceExhausted(Signal)` | `Signal` 的 64 位元傳遞世代計數器溢位；待處理的通知仍會在此錯誤浮現前先行傳遞。 |
| `EmptySubscription` | 以空訊號切片呼叫了 `wait_for(&[])`。 |

### 傳遞與擁有權語意 {#delivery-and-ownership-semantics}

- **合併通知：** 兩次輪詢之間的多次作業系統傳遞，在每次非空核心排空時僅會將世代推進一次。`SignalStream` 是通知串流，而非個別 `kill(2)` 呼叫的無損計數器。
- **獨立游標：** 訂閱同一訊號的兩個重疊 `SignalStream` 值各自追蹤其已觀察到的世代。輪詢其中一個會推進共用世代，而不會消耗另一個的待處理通知。
- **不重播先前的傳遞：** 建立串流時會將其基準線設為目前世代，因此在 `signal_stream(...)` 之前傳遞的訊號不會被重播。
- **循環輪詢公平性：** 每次 `try_next()` 呼叫都會輪轉其起始游標，使單一頻繁觸發的訊號不會餓死同一訂閱中的其他訊號。
- **程序生命週期監看器：** 透過 `core.signal` 安裝的監看器存在於程序全域登錄表中，即使個別 `SignalStream` 值被卸除後仍會保持安裝狀態。若多訊號請求在核心安裝中途失敗，已安裝的監看器仍歸該登錄表所有。任何直接呼叫 `ignore_signal`、`reset_signal` 或 `SignalRegistration.install` 的操作都應與此擁有者協調。

---

## 處置方式與同步回呼（`core.sys.signal`） {#dispositions-and-synchronous-callbacks-core-sys-signal}

當你需要原始處置方式控制、訊號安全原子旗標、自動程序回呼，或可擷取區域狀態的作用域回呼時，請直接使用 `core.sys.signal`。

### 獨立函式 {#free-functions}

| 函式 | 簽章 | 平台與行為 |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 在 Linux/macOS 上安裝無環境變數擷取的程序回呼。背景非同步工作任務（`dispatch_async_worker`）每 10 ms 輪詢一次監看器，並在每個合併批次中執行一次處理常式。重新註冊會替換先前的回呼。會擷取環境的閉包將回傳 `SignalError.RequiresOwnedRegistration(sig)`。 |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | 在 Linux/macOS 上安裝 `SIG_IGN`（或更新活躍的自動監看器）。拒絕 `Kill` 與 `Stop`。常用於 `Signal.Pipe`。 |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | 在 Linux/macOS 上恢復 `SIG_DFL`（或更新活躍的自動監看器）。拒絕 `Kill` 與 `Stop`。 |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | 透過 `kill(getpid(), signum)` 向目前程序傳送 `sig`。可能會在自動工作任務完成呼叫回呼之前即返回。 |

### `SignalFlag` — 原子訊號安全旗標 {#signalflag-atomic-signal-safe-flag}

由於 `raise_signal` 可能會在背景訊號工作任務執行 `on_signal` 回呼之前返回，請透過 `SignalFlag`（底層為具備 `Acquire`/`Release`/`AcqRel` 記憶體序的 `AtomicBool`；實作 `Debug` 與 `Display`）將完成狀態從處理常式傳達給主迴圈：

| 方法 | 簽章 | 記憶體序與行為 |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | 建立未設定的旗標（`false`）。可安全用於 `static` 繫結。 |
| `set` | `fn set(&self)` | 設定旗標（`Release`）。 |
| `clear` | `fn clear(&self)` | 清除旗標（`Release`）。 |
| `take` | `fn take(&self) -> Bool` | 原子性讀取先前的數值並重設為 `false`（`AcqRel`）。 |
| `is_set` | `fn is_set(&self) -> Bool` | 讀取目前的旗標狀態（`Acquire`）。 |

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

### `SignalRegistration` — 作用域擷取回呼 {#signalregistration-scoped-capturing-callbacks}

在 Linux 與 macOS 上，`SignalRegistration` 是同時擁有作業系統處置監看器與一個同步 `fn()` 回呼（**可擷取**在註冊生命週期內有效的區域資料）的 `affine` 資源：

| 方法 | 簽章 | 行為 |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | 為 `sig` 獨佔保留作業系統處置方式並繫結 `handler`。 |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | 換入新的回呼；任何已經在等待的通知將會呼叫替換後的回呼。 |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | 在**呼叫端執行緒**上排空監看器。針對非空批次呼叫一次 `handler` 後回傳 `Result.Ok(true)`，安靜時則回傳 `Result.Ok(false)`。 |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | 明確恢復安裝前活躍的作業系統處置方式。 |
| `Drop` | `fn drop(&mut self)` | 當註冊被卸除時自動恢復先前的處置方式。 |

當 `SignalRegistration` 處於活躍狀態時，它持有該訊號之作業系統處置方式的獨佔擁有權：在 `close()` 或卸除恢復處置方式之前，其他監看器、`ignore_signal` 與 `reset_signal` 皆無法覆寫它。

### `SignalError` {#signalerror}

`SignalError` 實作了 `Debug`、`Display`、`Describable`、`PartialEq` 與 `Eq`。

| 變體 | 原因 |
|---|---|
| `Uncatchable(Signal)` | 嘗試處理、忽略或重設 `Signal.Kill` 或 `Signal.Stop`。 |
| `InvalidSignal(Int)` | 無法辨識的平台訊號編號。 |
| `RequiresOwnedRegistration(Signal)` | 將會擷取環境的閉包傳入 `on_signal` 或 `SignalGuard.install`；請改用 `SignalRegistration.install`。 |
| `RegistrationFailed(Int)` | 核心監看器或 `sigaction` 安裝／恢復失敗，或該處置方式已被獨佔保留。 |
| `RaiseFailed(Signal, Int)` | `kill(2)` 失敗並攜帶作業系統 `errno` 代碼。 |
| `Unsupported(Signal)` | 該操作在目標平台上沒有後端實作（例如 Windows）。 |

---

## Shell RAII 守衛（`core.shell.signal`） {#shell-raii-guards-core-shell-signal}

對於 CLI 公用程式與指令碼，`core.shell.signal`（Ring 5）在 `core.sys.signal` 之上疊加了具備世代追蹤功能的 RAII 守衛：

| 項目 | 簽章 | 行為 |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | 持有一個訊號註冊世代；包含 `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(mut self)` 與 `Drop`。釋放目前的守衛會恢復先前的作業系統處置方式；釋放已被取代的守衛則會讓較新的處理常式繼續維持活躍。 |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 安裝無擷取的程序處理常式（`on_signal` 的別名）。 |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | 為 `Signal.Int` 安裝處理常式。 |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | 為 `Signal.Term` 安裝處理常式。 |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | 為 `Signal.Int`、`Signal.Term` 與 `Signal.Hup` 安裝 `handler`。 |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | 透過 `SignalGuard` 在 `body()` 執行期間安裝 `handler`，接著釋放守衛（若安裝失敗則觸發 panic）。 |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | 特化用於 `Signal.Int` 的 `with_trap`。 |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | 在 `body()` 期間忽略 `sig`，之後恢復 `SIG_DFL`。 |

---

## 目前限制與狀態 {#current-limitations-and-status}

:::warning{title="獨立（Freestanding）Linux AArch64 擷取處理常式"}
安裝擷取式 `SignalRegistration` 處理常式的獨立原生 Linux AArch64 二進位檔目前會在連結時期失敗，因為其閉包配置與例外路徑參考了記憶體、I/O 與 POSIX 執行緒區域儲存區符號。無擷取處理常式與託管建置不受影響。
:::

- **Windows 覆蓋範圍：** `Signal.to_raw` 與 `Signal.from_raw` 在 Windows 上映射了 `Int`、`Term` 與 `Abort`，但 `core.signal` 與 `core.sys.signal` 中的回呼／處置 API 僅在 Linux 與 macOS 上具有後端實作（其他目標平台將回傳 `SignalError.Unsupported`）。
- **獨佔處置擁有權：** 同一時間內，僅能有一個核心監看器（`core.signal` 的全域登錄表、`on_signal` 或單一 `SignalRegistration`）保留特定訊號的作業系統處置方式。

| 模組 | 狀態 | 測試套件 |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## 延伸閱讀 {#see-also}

- **[`core.sys`](/zh-tw/docs/stdlib/sys)** —— 平台系統呼叫層、`OSError` 與 `SignalWatch` 內部機制。
- **[`core.async`](/zh-tw/docs/stdlib/async)** —— `select`、`AsyncIterator`、`CancellationToken` 與計時器。
- **[`core.shell`](/zh-tw/docs/stdlib/shell)** —— 指令碼輔助函式與 `core.shell.signal`。
- **[`core.sync`](/zh-tw/docs/stdlib/sync)** —— 支援 `SignalFlag` 與 `DeliveryEpoch` 的原子原語。
- **[`core.runtime`](/zh-tw/docs/stdlib/runtime)** —— 驅動自動訊號回呼的工作執行緒池。
