---
sidebar_position: 3
title: "事件迴圈"
description: "事件如何從 termios 一路傳遞至 update，以及非同步命令如何往返傳回。"
locale: "zh-tw"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/zh-tw/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "core.term 事件迴圈的概念指南；core-tests/term/app/command 為 stable，core-tests/term/app/accessibility 為 complete，core-tests/term/event/{keys, types} 與 app/prompt 已於直譯器下通過（partial），而完整的即時 TTY 迴圈執行需另行驗證。"
---

# 事件迴圈 {#the-event-loop}

理解執行時期的迴圈，是推論 TUI 應用程式效能、順序性與並行行為的關鍵。本頁將端對端走過一次迴圈 tick 的完整流程。

## 快速開始 {#quick-start}

建構 `Event.Key` 與 `Event.Resize` 輸入，並檢查其分類輔助方法：

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## 單次 Tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as 使用者
    participant K as 核心 (tty)
    participant S as EventStream
    participant L as 主迴圈
    participant Q as AppPlan 佇列
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: 步進作用中計畫（每個計畫最多 64 步，noop_context）
    Q-->>L: 就緒的 Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: 將 AppPlan 加入佇列
    U->>K: 按鍵
    K->>S: 位元組串流
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: 將 AppPlan 加入佇列
    L->>L: 下一個 tick
```

每次 tick 都會執行 **繪製 → 推進作用中計畫 → 輪詢**。在無負載的情況下，`run_loop` 會在 `events.poll_result(frame_budget)` 中阻塞最多一個影格（16 ms），隨後在收到事件或逾時時解除阻塞——即使在閒置時也能維持穩定的約 60 FPS 節奏，讓 `Subscription.Interval` 與 `Once` 計時器能準時觸發。

## 影格預算 {#frame-budget}

在 `run` 與 `run_async` 內部，影格預算固定為 16 ms（約 60 FPS）。需要不同輪詢逾時時間的應用程式，可直接驅動 `Terminal` 與 `EventStream.poll_result`。

## 訊息優先順序 {#message-priority}

在單一 tick 內，作用中的命令與訂閱計畫會在事件輪詢**之前**推進。因此，由 `Command.Async`、計時器或串流產生的訊息，會在處理下一次按鍵之前先行更新模型狀態。每個計畫在每次 tick 最多推進 64 步，以免忙碌的生產者使終端機輸入陷入飢餓。

## 非同步命令 — 往返流程 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan 佇列"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` 包裝了一個 `Heap<dyn AppFuture<Msg>>`（透過 `core.term.app.command` 中的 `task(fut)` 建構），在 `run_loop` 內於每次 tick 以 `noop_context()` 協作式地進行輪詢。
* 當 `poll_msg` 回傳 `Poll.Ready(msg)` 時，該訊息會直接送入 `model.update(msg)`，而產生的任何命令則會進入作用中計畫佇列。
* 收到 `Command.Quit` 或 `Ctrl+C` 時，`run_loop` 會跳出 tick 迴圈、呼叫 `model.on_quit()`，並透過 `terminal.restore()` 還原終端機。

## 訂閱 — 往返流程 {#subscriptions-round-trip}

`model.subscriptions()` 會在啟動時註冊為一個作用中的 `AppPlan`：

| 變體 | 執行時期行為 |
|---|---|
| `Interval(d, f)` | 每次 tick 輪詢單調時鐘 `Instant.now()`，每經過 `d` 即發出 `f()` |
| `Every(d, f)` | 與 `Interval` 相同，並將 tick 當下的 `Instant` 傳入 `f(now)` |
| `Once(d, f)` | 在經過 `d` 後觸發一次 `f()` 並完成 |
| `StreamSub(s)` | 透過 `poll_msg_next` 輪詢 `Heap<dyn AppStream<Msg>>`，持續發出項目直到回傳 `Maybe.None` |
| `Batch([s…])` | 將子訂閱展開為計畫內的並行工作節點 |

當 `Command.Quit` 或 `Ctrl+C` 結束迴圈時，會停止輪詢作用中的計畫，執行 `model.on_quit()` 與 `terminal.restore()`，並在迴圈返回時卸除剩餘的計畫。

## 順序保證 {#ordering-guarantees}

* 單次 `update` 呼叫產生的命令，會依 `Batch`/`Sequence` 內所寫的順序排入佇列。
* `Sequence(a, b)` 保證 `a` 完成後 `b` 才會開始。
* `Batch(a, b)` 會將子命令扇出執行，不保證嚴格的完成順序。
* 在單一 tick 內，就緒的節點會依先進先出（FIFO）順序汲取，直到達到每個計畫 64 步的上限。

## 全域快捷鍵 {#global-hotkeys}

無論 `handle_event` 如何實作，執行時期都會攔截以下按鍵：

* `Ctrl+C` → 優雅結束（跳出迴圈、呼叫 `model.on_quit()` 並還原終端機）。
* 配合 `SIGTSTP`/`SIGCONT` 的 `Ctrl+Z` 暫停／恢復機制尚未實作。

`Ctrl+C` 檢查會在 `handle_event` **之前**執行且為無條件攔截，因此 `handle_event` 無法抑制它。

## 背壓控制 {#backpressure}

由於每個作用中的計畫在每次 tick 最多可推進 64 次，高速串流可能會飽和其單次 tick 的預算。請使用來自 `core.async.stream.StreamExt` 的 `throttle`/`debounce` 包裝高頻率的生產者：

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` 接收一個擁有所有權的 `Heap<dyn AppStream<Msg>>`。請傳入已經具備此特徵物件型別的串流。例如，對來自 `stream_once(7)` 的節流串流套用 `Heap.new` 會產生一個包含其具體型別的 heap；將該值直接傳給 `sub_from_stream` 會引發 `E400`。
