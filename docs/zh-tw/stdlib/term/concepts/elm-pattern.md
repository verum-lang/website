---
sidebar_position: 2
title: "Elm 模式"
description: "Verum 中的 Model / update / view / subscriptions，具備完整的非同步整合。"
locale: "zh-tw"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/zh-tw/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "core.term.app 的 Model / Command / Subscription 架構概念指南；core-tests/term/app/command 為 stable 且 core-tests/term/app/accessibility 為 complete，而完整事件迴圈與提示輸入於 INVENTORY.md 中仍為 unverified。"
---

# Verum 中的 Elm 模式 {#the-elm-pattern-in-verum}

Verum 的 TUI 框架建構於 Elm 架構（TEA）之上：一個純粹的狀態轉換函式、一個純粹的檢視函式，以及對執行時期應執行之具有副作用執行期動作（命令）的具象化描述——與 Verum 的編譯時期計算屬性不同。TEA 不僅是一種風格選擇——它正是讓框架得以免費為你提供結構化並行、確定性測試與安全取消機制的關鍵。

```mermaid
flowchart LR
    subgraph Runtime["執行時期"]
      E["Event<br/>鍵盤 / 滑鼠 / 調整大小"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd["Command"]
      U --> State[("新狀態")]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V["view"]
      V --> F[("Frame")]
      F --> R["繪製"]
    end
```

## `Model` 協定 {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

只有 `update` 與 `view` 是必要的。其餘方法皆有合理的預設實作。

### `init` {#init}

回傳啟動時要分派的第一個 `Command`。可用於載入已持久化的狀態、預熱快取，或註冊一次性的歡迎計時器。

### `update` {#update}

必須為**純函式**。給定一個 `Msg`，更新 `self` 並回傳描述*執行時期接下來應該做什麼*的 `Command`。請勿在此處執行 I/O；應將其具象化為 `Command.Async(future)` 或 `Command.Tick(duration, msg)`。

### `view` {#view}

對於 `self` 必須是**純粹**且**具確定性**的。每個影格最多呼叫一次；不得變更所提供 `Frame` 以外的狀態。

### `handle_event` {#handleevent}

將低階 `Event` 對應為高階 `Msg`。回傳 `None` 即可忽略該事件。此方法也是過濾掉你不關心事件的地方——例如當你的應用程式僅支援鍵盤操作時，可對 `Event.Mouse(_)` 回傳 `None`。

### `subscriptions` {#subscriptions}

宣告式地描述執行時期應為你維持運作的訊息來源：計時器、串流、訊號處理常式。每個回傳的 `Subscription` 都會提升為獨立任務，並觀察全域 `CancellationToken`。

### `on_quit` {#onquit}

在事件迴圈結束後、終端機狀態還原之前呼叫。可用於刷新狀態、寫出最終摘要紀錄等。

## 命令 — 對外執行期動作 {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // 同步 thunk
    | Async(Heap<dyn AppFuture<Msg>>)               // 非同步 future
    | Batch(List<Command<Msg>>)                     // 平行展開
    | Sequence(List<Command<Msg>>)                  // 循序串接
    | Tick(Duration, fn() -> Msg)                   // 延遲 thunk
    | Quit;                                         // 結束執行時期
```

### 建構函式 {#builders}

| 工廠函式 | 範例 |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | 平行觸發兩者 |
| `sequence([a, b])` | `a` 完成後才開始 `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | 一次性觸發 |
| `quit()` | 優雅關閉 |

### 組合子 {#combinators}

`Command` 提供類似應用函子（applicative）風格的 DSL：

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // 平行展開
    .then(perform(|| Msg.Ready));       // 循序執行
```

`and` 會吸收 `Noop` 並將巢狀 `Batch` 攤平；`then` 會將巢狀 `Sequence` 攤平。兩者皆保留順序語意。

## 訂閱 — 對內串流 {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

若要每 60 毫秒觸發一次動畫 tick，請將型別為 `fn() -> Msg` 的回呼傳給 `interval(Duration.from_millis(60), on_tick)`。
若要結合時鐘與檔案系統監聽器，請將監聽器擁有所有權的串流傳給訂閱。

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## 執行模型 {#execution-model}

在內部，`run(model)` 會執行 `block_on(run_async(model))`。非同步版本會建立一個 `CancellationTokenSource`、一個無界的 `Msg` MPSC 通道，在執行時期上產生初始命令，然後進入事件迴圈：

```mermaid
flowchart LR
    R["繪製"] --> D["汲取<br/>try_recv ×N"]
    D --> P["事件輪詢<br/>16ms 預算"]
    P --> R
    P --> U["依 Event→Msg 呼叫 update"]
    U --> Disp["分派 Cmd"]
    Disp --> D
```

每次 tick 的汲取數量皆有上限（預設為 64 則訊息），以防止訊息洪峰使繪製作業飢餓。影格預算預設為 16 ms（約 60 FPS）。

在結束時——無論是因為 `Command.Quit`、`Ctrl+C`，還是 `view` 引發異常——執行時期都會：

1. 取消 `CancellationToken`（所有訂閱與非同步命令皆會甦醒，並在下一次檢查時觀察到取消狀態）；
2. 呼叫 `model.on_quit()`；
3. 還原終端機狀態（離開替代螢幕、關閉原始模式、顯示游標）；
4. 將迴圈的 `IoResult<()>` 回傳給呼叫端。

## 測試 `update` {#testing-update}

因為 `update` 是純函式，撰寫單元測試非常容易：

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

`view` 函式同樣可以針對模擬的 `Frame`/`Buffer` 進行測試。快照測試會將產生的 `Buffer.to_lines()` 與簽入版本庫的預期輸出進行比對——請參閱[測試指南](../guides/testing-tui.md)。
