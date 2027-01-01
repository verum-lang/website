---
sidebar_position: 1
title: "非同步命令與訂閱"
description: "以 Verum 方式處理副作用 — 具象化、可取消、非同步。"
locale: "zh-tw"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/zh-tw/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app 中 Command 與 Subscription 的使用指南；core-tests/term/app/command 為 stable，且 core-tests/term/app/subscription 具備直譯器 partial 涵蓋率（工廠函式與 AppStream 輪詢），而即時 TTY 事件迴圈執行與原生 AOT 一致性則另行追蹤。"
---

# 非同步命令與訂閱 {#async-commands-subscriptions}

`Command` / `Subscription` 的對偶設計，讓 TUI 應用程式在維持 `update` 純粹的同時，仍能執行實際工作——網路、磁碟、計時器與串流。本頁為實作指南；關於型別本身的完整定義，請參閱[Elm 模式](../concepts/elm-pattern.md)。

## 快速開始 {#quick-start}

將平行（`batch`）與循序（`sequence`）命令與計時器訂閱（`interval`、`once`、`sub_batch`）組合在一起：

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## 重點摘要 {#tl-dr}

| 你的需求… | 使用這個 |
|---|---|
| 執行同步 thunk 並將其回傳值轉為 `Msg` | `perform(thunk)` |
| 啟動 `AppFuture<Msg>` 任務，並將其結果作為 `Msg` 送達 | `task(app_future)` |
| 平行執行多個命令 | `batch([c1, c2, c3])` |
| 循序執行多個命令 | `sequence([c1, c2, c3])` |
| 一次性計時器 → 在 `d` 之後送出 Msg | `tick(d, \|\| Msg.Timeout)` |
| 週期性 tick | `interval(d, \|\| Msg.Tick)` |
| 附帶時間戳記的 tick | `every(d, \|t\| Msg.Clock(t))` |
| 從擁有所有權的 `Heap<dyn AppStream<Msg>>` 接收資料 | `sub_from_stream(stream)` |
| 離開 | `quit()` |

應用程式迴圈（`core.term.app` 中的 `run` 與 `run_async`）會在單一 `AppPlan` 佇列中協作式地執行命令與訂閱，每個影格以 `noop_context()` 輪詢一次（每次 tick 每個計畫最多執行 64 步）。當模型發出 `Command.Quit` 或使用者按下 `Ctrl+C` 時，迴圈便會結束並停止輪詢作用中的計畫、呼叫 `model.on_quit()`、還原終端機，並在迴圈返回時卸除剩餘的 `AppPlan`。

## 範例：擷取資料 {#example-fetch-data}

`task(fut)` 接受任何實作 `AppFuture<Msg>`（`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`）的型別，而非單純的 `async { ... }` 區塊（`Future` 至 `AppFuture` 之間沒有覆蓋實作）：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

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
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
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
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

兩者會在每個影格於作用中的 `AppPlan` 佇列內協作式地步進執行。

## 取消與關閉機制 {#cancellation}

由於 `run` / `run_async` 直接在 UI 迴圈上擁有每個作用中的 `AppPlan`（不產生分離的背景任務或 MPSC 通道），關閉行為具備確定性：

1. `Command.Quit`、`Ctrl+C`、輸入 EOF 或終端機 I/O 錯誤會跳出迴圈並停止輪詢作用中的 `AppPlan`。
2. 執行 `model.on_quit()`。
3. `terminal.restore()` 會離開原始模式並還原螢幕。
4. 剩餘的 `AppPlan`（包含待處理的 `AppFuture`、`Tick` 與 `Subscription` 節點）會在迴圈返回時被卸除。

如果您需要非阻塞的背景 I/O（例如不得使 UI tick 停滯的網路請求），請使用 `core.async.spawn` 自行執行任務，透過有界通道進行通訊，並在 `AppFuture` 或 `AppStream` 配接器內部輪詢 `try_recv()`。

## 背壓控制 {#backpressure}

每個作用中的 `AppPlan` **每個影格最多步進 64 次**，因此高速產生的 `AppStream` 不會使繪製作業或鍵盤輸入飢餓。不過，仍請確保您的 `AppStream` 實作具有界限：

1. **在 `AppStream` 配接器內部進行節流或合併**（或從有界通道讀取），以便在耗盡目前影格預算後讓 `poll_msg_next` 回傳 `Poll.Pending`。
   關於協作式輪詢迴圈的詳細資訊，請參閱[背壓控制](../concepts/event-loop.md#backpressure)。
2. **在 `update` 中捨棄重複訊息。** 如果最新的 `Msg` 可以取代較舊的訊息，直接覆寫待處理狀態即可。

## 測試非同步命令 {#testing-async-commands}

因為 `Command` 是一個*值*而非副作用，你可以直接檢視它：

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

當你想演練完整路徑時，只需轉往使用真實執行時期的整合測試即可。
