---
sidebar_position: 1
title: "计数器"
description: "TEA 的“Hello World”——用 40 行代码实现一个可增减的计数器。"
locale: "zh"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/zh/docs/stdlib/term/examples/counter"
---

# 计数器 {#counter}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.count = self.count + 1; none() }
            Decrement => { self.count = self.count - 1; none() }
            Reset     => { self.count = 0;               none() }
            Quit      => quit(),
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

        block.render(area, f.buffer);
        hint.render(block.inner(area), f.buffer);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up    | KeyCode.Char('+') => Some(Msg.Increment),
                KeyCode.Down  | KeyCode.Char('-') => Some(Msg.Decrement),
                KeyCode.Char('r')                 => Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { count: 0 })
}
```

## 设计要点 {#what-to-notice}

* **`run(model)`** 囊括了完整的启动序列——终端初始化、事件循环、异步运行时以及退出时状态恢复全部包含其中。
* **`update` 是纯函数。** 仅递增字段并返回 `none()`，使每次状态转换都可以独立进行单元测试。
* **`Esc` 与 `q` 均可退出**，因为 `handle_event` 会返回 `Quit`，进而映射为 `quit()` 并干净地拆除运行时。
* **安全响应尺寸调整。** `view` 在每一帧都会读取 `f.size()`；调整终端窗口大小时除了自动重新居中提示行之外，不会产生任何异常视觉变化。

## 添加持久化 {#adding-persistence}

```verum
fn init(&self) -> Command<Msg> {
    perform(|| match fs.read_text("counter.txt") {
        Ok(t) => Msg.Loaded(t.parse<Int>().unwrap_or(0)),
        Err(_) => Msg.Loaded(0),
    })
}

fn on_quit(&mut self) {
    let _ = fs.write_text("counter.txt", &f"{self.count}");
}
```

将 `Loaded(Int)` 添加到 `Msg` 中，并在 `update` 中处理它即可。
