---
sidebar_position: 5
title: 測試 TUI 應用程式
description: "針對 update 的單元測試、針對 view 的快照測試，以及使用虛擬終端機的整合測試。"
locale: "zh-tw"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/zh-tw/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "測試 core.term 模型與 Buffer 快照的指南；core-tests/term/app/command 為 stable 且 core-tests/term/app/accessibility 為 complete，而 Layer 3 渲染與完整應用程式迴圈測試套件於 INVENTORY.md 中仍為 unverified。"
---

# 測試 TUI 應用程式 {#testing-tui-applications}

由於 Elm 架構將具有副作用的執行期動作具象化為 `Command` 值，且 `view` 是一個純函式，Verum TUI 應用程式非常容易進行測試。以下三個測試層級涵蓋了整個技術堆疊：

## 快速開始 {#quick-start}

不需啟動終端機後端，即可直接在 `main()` 中執行具確定性的模型狀態轉換：

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. 單元測試 `update` {#1-unit-test-update}

下方的兩個模型是**您自己定義的**，而非程式庫提供——TUI 模型可以是任何實作了 `update` 的記錄型別。`CounterModel` 與 `DataModel` 皆在此完整列出，使本頁上的每個測試區塊都能獨立執行：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // 很好 — 我們要求了一個非同步任務
        _ => panic("expected Async"),
    }
}
```

因為 `update` 是純函式，您可以直接傳入一連串的 `Msg` 來驅動整個使用者操作流程，並對最終的模型狀態進行斷言——完全不需要模擬（mock）。

## 2. 快照測試 `view` {#2-snapshot-test-view}

將畫面算繪至固定大小的緩衝區，並比對其字串投影結果：

`Frame` 沒有公開建構子——測試無法直接建立它——因此快照測試會往下一層，針對小工具算繪目標 `Buffer` 進行測試。`Widget.render(area, buf)` 就是這個接縫點：

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` 亦提供 `from_rect`、`get`、`set_string`、`set_style`、`fill`、`merge` 與 `reset`。

:::caution{title="無內建快照輔助函式"}
`snapshot_assert` 與 `core.test.snapshot` 並不存在——程式庫中沒有 `core/test/` 目錄。請如上方範例直接與字面值比對，或自行撰寫檔案；程式庫中並無內建寫檔再比對差異的機制。
:::

## 3. 使用虛擬終端機進行整合測試 {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="無虛擬終端機測試架構"}
`core.term` 提供七個子模組（`raw`、`event`、`style`、`render`、`layout`、`widget` 與 `app`）。它並未隨附 `core.term.testing` 模組、虛擬終端機測試架構（harness），或模擬時鐘非同步執行器。
:::

若要在記憶體中測試多步驟的事件 → `Msg` → 算繪來回流程，請直接使用 `KeyEvent.press` 建構 `Event` 值（或透過 `core.term.event` 的 `InputParser` 解碼原始位元組序列），將其傳入 `handle_event` 與 `update`，並將產生的模型算繪至 `Buffer`：

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### 確定性非同步測試 {#deterministic-async}

由於 `core.term.app` 未提供手動或模擬時鐘的執行器，測試非同步與定時行為時，請對 `update` 回傳的 `Command` 值（`Command.Async`、`Command.Tick`、`Command.Batch`、`Command.Sequence`）進行斷言，並直接測試底層的 `AppFuture<Msg>` 或輔助函式。

## 該測試什麼、該略過什麼 {#what-to-test-what-to-skip}

應測試：

* `update` 中的每個 `Msg` → 狀態轉換（正常路徑與邊界情況）。
* 每種重要模型狀態下的 `view`（空狀態、載入中、錯誤、已填入資料）。
* 命令路由：確認從 `core.term.app.command` 呼叫的 `task(...)`（`Command.Async`）與其他命令建構器是從正確的 `Msg` 回傳。
* 按鍵分派器：透過 `handle_event` 將 `Event` / `KeyEvent` 輸入對應至 `Msg`。

不應測試：

* 執行期自身的事件迴圈（信任框架即可）。
* 確切的跳脫序列位元組輸出（差異演算法日後可能會變更）。
* 依賴真實時鐘的計時行為。請對 `update` 回傳的 `Command`（`Command.Async`、`Command.Tick`）進行斷言，並將實際等待交由執行期處理。這樣的檢查是純粹的，且無須休眠等待即可捕捉錯誤的狀態轉換。

## CI 快照 {#ci-snapshots}

將緩衝區快照納入 git 版控。當算繪結果刻意變更時，請手動重新產生儲存的緩衝區——目前沒有更新快照的旗標——PR 中的 diff 就能讓變更逐行供人審查。
