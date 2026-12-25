---
title: "signal"
description: "在 Linux 與 macOS 上訂閱程序訊號"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/zh-tw/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

在 Linux 與 macOS 上，可使用 `core.signal` 等待程序訊號，或在多次訊號傳遞之間保持訂閱開啟。訊號名稱來自 `core.sys.signal.Signal`。

## 等待單一訊號 {#wait-for-one-signal}

| 函式 | 成功結果 |
| --- | --- |
| `ctrl_c()` | 收到 `Signal.Int` 後傳回 `()` |
| `terminate()` | 收到 `Signal.Term` 後傳回 `()` |
| `hup()` | 收到 `Signal.Hup` 後傳回 `()` |
| `shutdown_signals()` | 最先觀察到的 `Signal.Int`、`Signal.Term` 或 `Signal.Hup` |
| `wait_for(signals)` | 來自所提供切片（slice）中的其中一個訊號 |

每個函式皆為非同步函式，並傳回錯誤型別為 `SignalStreamError` 的 `Result`（`ctrl_c`、`terminate` 與 `hup` 傳回 `Result<(), SignalStreamError>`；`shutdown_signals` 與 `wait_for` 傳回 `Result<Signal, SignalStreamError>`）。若傳入空切片，`wait_for` 會傳回 `SignalStreamError.EmptySubscription`。

## 保持訂閱開啟 {#keep-a-subscription-open}

`signal_stream(signals)` 會註冊所請求的訊號並傳回 `Result<SignalStream, SignalStreamError>`。終端機應用程式可一次性訂閱視窗大小變更，並將該串流與其他輸入來源一同保留。

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` 在有待處理通知時傳回 `Result.Ok(Maybe.Some(signal))`，若無通知則傳回 `Result.Ok(Maybe.None)`。它會取得登錄檔鎖定並立即傳回，不會等待訊號傳遞。
- `stream.next().await` 在收到傳遞時傳回 `Maybe.Some(Result.Ok(signal))`，在輪詢失敗時傳回 `Maybe.Some(Result.Err(error))`。空串流會立即傳回 `Maybe.None`。當無待處理通知時，作用中的串流會在非同步休眠 20 ms 後再次輪詢。
- `SignalStream` 實作了項目型別為 `Result<Signal, SignalStreamError>` 的 `AsyncIterator`。

每次訂閱皆從目前的傳遞狀態開始。兩個重疊的訂閱皆能觀察到後續的訊號傳遞，且輪詢其中一個訂閱時，另一個訂閱的通知仍會保留。在輸入中重複指定同一個訊號僅會對該訊號建立單一訂閱。多次傳遞可能會合併為單一通知。

## 註冊與錯誤 {#registration-and-errors}

程序會在整個生命週期內保留每個核心監看（kernel watch），即使個別串流已被捨棄亦然。若需直接變更同一訊號的處置方式（disposition），請與該擁有者協調。若註冊一組訊號時在中途失敗，已成功註冊的訊號仍由程序持有。

`SignalStreamError.Uncatchable(signal)` 用於標示 `Signal.Kill` 或 `Signal.Stop`。`SignalStreamError.OperatingSystem(signal, error)` 會保留註冊或輪詢監看時發生的平台錯誤。`SignalStreamError.Poisoned` 回報登錄檔鎖定已中毒（poisoned）。`SignalStreamError.SequenceExhausted(signal)` 回報該訊號的通知序列已耗盡。

## 自動回呼 {#automatic-callbacks}

在 macOS 與 Linux 上，`core.sys.signal.on_signal(signal, handler)` 會註冊一個不具擷取（no captures）的同步 `fn()`。執行期背景工作者會接收作業系統通知並呼叫目前的回呼函式。在背景工作者執行之前，程序可能會收到同一個訊號的數個實例；該批次只會執行一次回呼。後續的註冊會替換未來訊號傳遞所使用的回呼。

`raise_signal` 可能會在背景工作者呼叫回呼之前就先傳回。若呼叫端需要觀察回呼是否完成，可等待由處理常式更新的原子計數器或 `core.sys.signal.SignalFlag`（`set()`、`clear()`、`take()`、`is_set()`）。

`core.shell.signal.SignalGuard.install(signal, handler)` 會將回呼關聯至一個防護（guard）。釋放目前的防護會還原先前作業系統的處置方式；釋放較舊的防護則會保留其替代者繼續有效。若回呼有擷取資料，`on_signal` 會傳回 `SignalError.RequiresOwnedRegistration(signal)`。此時請使用作用域註冊來控制這類回呼的執行時機與位置。

## 作用域回呼傳遞 {#scoped-callback-delivery}

在 macOS 與 Linux 上，`core.sys.signal.SignalRegistration.install(signal, handler)` 會取得一個監看並將同步 `fn()` 儲存於 `affine` 註冊物件中。只要在該註冊物件的有效期間內，處理常式即可擷取保持有效的資料。請在應執行處理常式的執行緒上呼叫 `dispatch_pending()`。當存在非空的訊號批次時，它會在執行一次回呼後傳回 `Result.Ok(true)`；當監看處於靜默狀態時則傳回 `Result.Ok(false)`。

`registration.replace(handler)` 會傳回帶著新回呼的註冊物件，新的回呼將接收任何待處理的通知。呼叫 `close()`（或捨棄註冊物件）會還原先前的處置方式。作用域註冊會防止其他監看以及底層的 `ignore_signal` 與 `reset_signal` 操作修改其處置方式。
在沒有作用中監看的情況下，`ignore_signal` 會安裝作業系統的忽略動作，而 `reset_signal` 則會恢復預設動作。兩者皆拒絕 `Signal.Kill` 與 `Signal.Stop`。

若獨立原生（freestanding native）Linux AArch64 應用程式安裝了會擷取資料的處理常式，目前會在連結階段停止，因為其配置與例外路徑參考了記憶體、I/O 函式以及 POSIX 執行緒區域儲存區（TLS）API。
