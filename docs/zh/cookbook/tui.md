---
title: 基于 Elm 循环的简易 TUI
description: "Model / update / view —— 使用 core.term 构建交互式计数器。"
locale: "zh"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/zh/docs/cookbook/tui"
---

# 极简 TUI {#a-minimal-tui}

Verum 的 `core.term` 模块遵循 Elm 架构：**Model** 保存状态，**`update(&mut self, msg)`** 更新状态并返回 `Command`，**`view(&self, frame)`** 将模型渲染到 `Frame` 中。

### 完整程序 {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

运行：

```bash
$ verum run --release
```

你会看到：

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

按 **上** / **下**（或 `+` / `-`）增减计数，按 **R** 重置，按 **Q** / **Esc**（或 **Ctrl+C**）退出。若需在 `async` 入口中驱动 TUI，请使用 `run_async(model).await`。

### 三个核心部分 {#the-three-pieces}

**1. Model + `Msg`**。`Counter` 记录与 `Msg` 和类型枚举出每一种状态迁移。`Model` 协议声明关联类型 `type Msg;`。

**2. `update`**。状态迁移函数：修改 `self` 并返回描述副作用的 `Command<Msg>`。`none()` 返回 `Command.Noop`；`quit()` 返回 `Command.Quit` 以干净退出。

**3. `view`**。纯渲染函数：状态 → 绘制好的 `Frame`。无状态组件通过 `f.render_widget(&widget, area)` 渲染，区域划分使用 `core.term.layout`。

终端输入（键盘、鼠标、窗口尺寸变化、粘贴、焦点）通过 `handle_event(&self, event: Event) -> Maybe<Self.Msg>` 传入。定时与流事件源通过 `subscriptions(&self) -> Subscription<Self.Msg>` 声明，配合 `core.term.app.subscription.{interval, every, once, from_stream, batch}`（在 `core.term.app` 中重导出为 `interval`、`every`、`once`、`sub_from_stream` 与 `sub_batch`）使用。

### 分层布局组件 {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // 页眉
            LayoutConstraint.Fill(1),       // 主体
            LayoutConstraint.Length(1),     // 状态栏
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### 可滚动列表 {#scrollable-list}

`SelectableList` 实现了 `StatefulWidget`（`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`），并接收拥有所有权的 `List<Line>`。由于 `Frame` 的内部缓冲区是私有的，请用 `Widget` 适配器包装有状态组件，在其 `render` 方法中接收 `buf: &mut Buffer`，再通过 `f.render_widget(&adapter, area)` 绘制：

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

在模型中维护选中索引（或在直接绘制到 `Buffer` 时调用 `ListState.previous(total)` / `ListState.next(total)`），并在 `Model.view` 中将适配器传入 `f.render_widget(&list_view, f.size())`。

### 异步命令 {#async-commands}

在 `update` 中触发延迟任务时，可返回包装了 `AppFuture<Msg>` 实现类型的 `Command.Async`（运行时循环通过 `poll_msg` 协作轮询），或使用 `Command.Perform(fn)` 执行同步函数：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

当 `poll_msg` 返回 `Poll.Ready(msg)` 时，运行时会将 `msg` 路由回 `Model.update`。

### 文本输入 {#text-input}

`TextInputState` 通过 `handle_key(ke: KeyEvent) -> Bool` 提供 Emacs 风格的单行编辑，并提供 `select_all()`、`copy()` 和 `clear()`。在 `handle_event` 中转发键盘事件：

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

与 `SelectableList` 一样，`TextInput` 也实现了 `StatefulWidget`，可通过 `TextInput.new().placeholder("type a name").render(area, buf, &mut state)` 渲染到 `&mut Buffer`。

### 配色主题 {#colour-themes}

`Theme` 提供 `Theme.dark()`、`Theme.light()` 和 `Theme.auto_detect(bg_color: Maybe<Rgb>)`。通过 `theme.role(&name)` 按语义角色名查询样式（`surface`、`surface_dim`、`on_surface`、`primary`、`on_primary`、`secondary`、`on_secondary`、`error`、`warning`、`success`、`info`、`border`、`border_focused`、`divider`、`text`、`text_dim`、`text_muted`、`text_highlight`、`selection`、`cursor`；未知名称返回 `Style.new()`）。

```verum
let theme = Theme.dark();          // 或 Theme.light()
// 或根据终端通过 OSC 11 报告的背景色自动选择
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// 通过覆盖或叠加角色的 Style 自定义单个组件
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme` 的角色字段对 `core.term.style.theme` 私有；如需自定义组件外观，请基于 `theme.role(&name)` 使用 `Style` 构建器与 `.patch(...)` 派生样式。

### 另请参阅 {#see-also}

- **[term](/zh/docs/stdlib/term)** —— 包含全部内置组件的 7 层 TUI 框架。
- **[语言 → 异步与并发](/zh/docs/language/async-concurrency)** —— `Command.Async` 与 `Subscription` 所基于的 Future、流和协作调度机制。
