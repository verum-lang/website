---
sidebar_position: 1
title: "計數器"
description: "TEA 的「hello world」— 一個互動式遞增計數器。"
locale: "zh-tw"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "349d0b996d3e499c"
slug: "/zh-tw/docs/stdlib/term/examples/counter"
status: partial
status_detail: "使用 core.term.app 與 core.term.widget 的步驟教學範例；core-tests/term/app/command 為 stable，且 19 個小工具測試套件中有 18 個已於直譯器下通過，而即時 TTY 事件迴圈執行需另行驗證。"
---

# 計數器 {#counter}

## 快速開始 {#quick-start}

無需即時 TTY，直接驗證計數器的純狀態轉換以及將 `Block` 與 `Paragraph` 無頭繪製至 `Buffer`：

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.widget.block.{Alignment, Block, Borders, BorderType};
mount core.term.widget.paragraph.{Line, Paragraph};
mount core.term.widget.protocol.Widget;

type CounterState is { count: Int };
type StepMsg is Increment | Decrement | Reset;

implement CounterState {
    fn apply(&mut self, msg: StepMsg) {
        match msg {
            StepMsg.Increment => { self.count = self.count + 1; }
            StepMsg.Decrement => { self.count = self.count - 1; }
            StepMsg.Reset     => { self.count = 0; }
        }
    }
}

fn main() {
    let mut state = CounterState { count: 0 };
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Decrement);
    assert_eq(state.count, 1);

    let area = Rect.new(0, 0, 40, 5);
    let mut buf = Buffer.new(40, 5);
    let block = Block.new()
        .title(f" Counter: {state.count} ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded);
    block.render(area, &mut buf);
    let hint = Paragraph.new()
        .text([Line.raw("up/down/r/q")])
        .alignment(Alignment.Center);
    hint.render(block.inner(area), &mut buf);
    assert_eq(buf.width(), 40);
    print(f"counter headless ok: count={state.count}\n");
}
```

## 完整互動式程式 {#full-interactive-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## 重點觀察 {#what-to-notice}

* **`run(model)`** 即是完整的啟動序列——包含終端機初始化、以 16 ms 影格預算運作的繪製／命令／事件迴圈、`on_quit()`，以及結束時的終端機還原。
* **`update` 是純函式。** 只更新欄位並回傳 `none()`，讓每一次狀態轉換都能獨立測試。
* **`Esc` 與 `q` 皆會離開**，因為 `handle_event` 將它們對應到 `Msg.Quit`，進而回傳 `quit()`（`Command.Quit`）並乾淨地結束程式。`Ctrl+C` 也會由執行時期無條件攔截。
* **調整大小安全。** `view` 會在每個影格讀取 `f.size()`；調整終端機視窗大小時，提示列會自動重新置中。

## 加入持久化 {#adding-persistence}

使用 `core.io.file.{read_to_string, write}` 在 `init` 中載入已儲存的計數（透過帶有 `AppFuture<Msg>` 的 `Command.Async`），並在 `on_quit` 中將其寫回：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// 在 implement Model for Counter 內部：
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

將 `Loaded(Int)` 加入 `Msg`，並在 `update` 中指派 `self.count = n`。
