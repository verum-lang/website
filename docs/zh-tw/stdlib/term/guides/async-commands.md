---
sidebar_position: 1
title: "非同步命令與訂閱"
description: "以 Verum 方式處理副作用 — 具象化、可取消、非同步。"
locale: "zh-tw"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/zh-tw/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app 中 Command 與 Subscription 的使用指南；core-tests/term/app/command 為 stable，而訂閱與完整事件迴圈執行於 INVENTORY.md 中仍為 unverified。"
---

# 非同步命令與訂閱 {#async-commands-subscriptions}

`Command` / `Subscription` 的對偶設計，讓 TUI 應用程式在維持 `update` 純粹的同時，仍能執行實際工作——網路、磁碟、計時器與串流。本頁為實作指南；關於型別本身的完整定義，請參閱[Elm 模式](../concepts/elm-pattern.md)。

## 重點摘要 {#tl-dr}

| 你的需求… | 使用這個 |
|---|---|
| 執行同步 thunk 並將其回傳值轉為 `Msg` | `perform(thunk)` |
| 啟動非同步 future，並將其結果作為 `Msg` 送達 | `task(future)` |
| 平行執行多個命令 | `batch([c1, c2, c3])` |
| 循序執行多個命令 | `sequence([c1, c2, c3])` |
| 一次性計時器 → 在 `d` 之後送出 Msg | `tick(d, \|\| Msg.Timeout)` |
| 週期性 tick | `interval(d, \|\| Msg.Tick)` |
| 附帶時間戳記的 tick | `every(d, \|t\| Msg.Clock(t))` |
| 從擁有所有權的 `Heap<dyn Stream<Item = Msg>>` 接收資料 | `sub_from_stream(stream)` |
| 離開 | `quit()` |

所有非同步工作都會觀察應用程式的全域 `CancellationToken`——當使用者離開時，每個可用的 future 都會收到通知並乾淨地退出。

## 範例：擷取資料 {#example-fetch-data}

```verum
type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` 啟動首次擷取。
* `update` 在收到 `Load` 時啟動另一次擷取。
* `Loaded(Ok|Err)` 記錄結果。`update` 中沒有任何 `.await`——僅有值的建構。

## 範例：時鐘 {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* 顯示 self.time */ }
}
```

## 範例：結合計時器與串流 {#example-combining-timer-stream}

```verum
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

兩者並行運作；迴圈會以輪詢（round-robin）方式汲取訊息。

## 取消機制 {#cancellation}

從 `Command.Async`、`Command.Tick` 以及每種 `Subscription` 變體產生的所有任務，都會觀察應用程式的 `CancellationToken`。結束時：

1. 迴圈跳出（回傳 `Ok(())` 或發生的任何錯誤）。
2. `cancel_src.cancel()` 翻轉權杖狀態。
3. 每個執行中的任務檢查 `token.is_cancelled()` 並提早返回。
4. 它們所持有的 `Sender<Msg>` 複製體被釋放，進而關閉通道。
5. 執行 `model.on_quit()`；還原終端機。

你很少需要手動撰寫明確的取消處理邏輯；一切都已接線完成。如果你正在做某些特殊操作（例如在 UI 結束後仍維持 TCP 連線開啟），請在 Command 系統之外使用 `core.async.spawn` 自行產生任務。

## 背壓控制 {#backpressure}

訊息通道是無界的。若串流的產生速度快於迴圈執行 `update` 的速度，通道緩衝區將會持續增長直到產生記憶體壓力。有兩種解決辦法：

1. **在來源處進行節流／去抖動（Throttle / debounce）。**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   關於訂閱所接受的串流型別，請參閱[背壓控制](../concepts/event-loop.md#backpressure)。
2. **在 `update` 中捨棄重複訊息。** 如果最新的 Msg 可以取代較舊的訊息，直接忽略過時的狀態轉換即可。

## 測試非同步命令 {#testing-async-commands}

因為 `Command` 是一個*值*而非副作用，你可以直接檢視它：

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

當你想演練完整路徑時，只需轉往使用真實執行時期的整合測試即可。
