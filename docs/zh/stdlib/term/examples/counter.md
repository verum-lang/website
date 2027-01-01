---
sidebar_position: 1
title: "计数器"
description: "TEA 的“Hello World”——一个交互式增减计数器。"
locale: "zh"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "349d0b996d3e499c"
slug: "/zh/docs/stdlib/term/examples/counter"
status: partial
status_detail: "使用 core.term.app 与 core.term.widget 的分步示例；core-tests/term/app/command 为 stable，19 个组件套件中有 18 个已在解释器下通过，而实时 TTY 事件循环执行需要单独验证。"
---

# 计数器 {#counter}

## 快速开始 {#quick-start}

无需实时 TTY，直接验证计数器的纯状态迁移以及将 `Block` 与 `Paragraph` 无头渲染到 `Buffer`：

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

## 完整交互式程序 {#full-interactive-program}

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

## 关注要点 {#what-to-notice}

* **`run(model)`** 涵盖完整启动流程——终端初始化、按 16 ms 帧预算推进的渲染/命令/事件循环、`on_quit()` 回调以及退出时的终端恢复。
* **`update` 保持纯粹。** 仅更新字段并返回 `none()`，使每次状态迁移都能独立进行单元测试。
* **`Esc` 和 `q` 都会退出**，因为 `handle_event` 将它们映射为 `Msg.Quit`，返回 `quit()`（`Command.Quit`）并干净清理。运行时还会无条件拦截 `Ctrl+C`。
* **自动适配尺寸变化。** `view` 每帧读取 `f.size()`，调整终端窗口大小时提示行会自动重新居中。

## 添加持久化 {#adding-persistence}

使用 `core.io.file.{read_to_string, write}` 在 `init` 中（通过包装 `AppFuture<Msg>` 的 `Command.Async`）读取已保存的计数，并在 `on_quit` 中写回：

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

// 在 implement Model for Counter 中：
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

在 `Msg` 中添加 `Loaded(Int)`，并在 `update` 中将 `self.count` 设为 `n`。
