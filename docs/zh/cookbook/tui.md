---
title: 基于 Elm 循环的简易 TUI
description: Model / update / view —— 40 行代码实现交互式计数器。
locale: "zh"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/zh/docs/cookbook/tui"
---

# 极简 TUI {#a-minimal-tui}

Verum 的 `term` 模块遵循 Elm 架构：**Model** 保存状态，**update(msg)** 返回新模型，**view** 将模型渲染为一帧画面。

### 完整程序 {#the-whole-program}

```verum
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
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1;       none() }
            Msg.Decrement => { self.count -= 1;       none() }
            Msg.Reset     => { self.count = 0;        none() }
            Msg.Quit      => Command.exit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        // `new()` 不接受文本参数——`text(List<Line>)` 才是构建器步骤。
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // 终端输入通过 `handle_event` 到达，而非通过订阅（subscription）：
    // `Subscription` 承载定时器和流（`interval`、`every`、`once`、
    // `sub_from_stream`、`sub_batch`），且没有事件变体。协议方法为
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`，
    // 返回 `Maybe.None` 表示“该事件不由我处理”。
    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up    => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down  => Maybe.Some(Msg.Decrement),
                KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter.new()).await.expect("tui");
}
```

运行：

```bash
$ verum run --release
```

你会看到：

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

按 **Up** / **Down**（或 `+` / `-`）增减计数，按 **R** 重置，按 **Q** / **Esc** 退出。

### 三个核心组成部分 {#the-three-pieces}

**1. Model + Message**。`Counter` 记录类型与 `Msg` 变体枚举了所有可能的状态转换。

**2. `update`**。纯函数：旧状态 + 消息 → 新状态 + `Command`（副作用）。`none()` 表示无副作用。`Command.exit()` 表示退出应用。

**3. `view`**。纯函数：状态 → 绘制好的 `Frame`。组件使用 `layout` 子模块进行堆叠与排布。

**4. `subscriptions`**。映射为消息的事件源。大多数 TUI 只需订阅按键事件；你也可以订阅定时器（`interval(1.secs(), |_| Msg.Tick)`）或数据流。

### 组件分层布局 {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // 页眉
            Constraint.Fill,          // 主体
            LayoutConstraint.Length(1),     // 状态栏
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### 可滚动列表 {#scrollable-list}

```verum
type AppState is { items: List<Text>, list_state: ListState };

implement Model for AppState {
    type Message = Msg;

    fn view(&self, f: &mut Frame) {
        SelectableList.new(&self.items)
            .block(Block.new().title(&"Files").borders(Borders.All))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(&">> ")
            .render(f.area(), f.buffer, &mut self.list_state.clone());
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Up   => self.list_state.previous(self.items.len()),
            Msg.Down => self.list_state.next(self.items.len()),
            _ => (),
        }
        none()
    }
    // ... subscriptions ...
}
```

### 异步命令 {#async-commands}

在 `update` 中触发异步工作：

```verum
Msg.Load(path) => {
    let path = path.clone();
    task(async move {
        match fs.read_to_string_async(&path).await {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(e.to_string()),
        }
    })
}
```

`task(async { … })` 会派生异步任务；当任务完成时，其结果会作为消息投递回 `update`。

### 文本输入 {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// 逐字转发每个事件。`handle_event` 是处理终端输入的协议方法；
// `subscriptions` 承载定时器与流，且返回单个 `Subscription` 而非列表。
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... 提交 self.input.buffer ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### 配色主题 {#colour-themes}

```verum
let theme = Theme.dark();          // 或 Theme.light()
// 或跟随终端上报的背景色
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// 主题是一个包含 Style 字段的记录；`role` 按名称查找对应样式。
// 可用角色：surface、surface_dim、on_surface、primary、on_primary、
// secondary、on_secondary、error、warning、success、info、border、
// border_focused、divider、text、text_dim、text_muted、
// text_highlight、selection、cursor。未知名称将返回 Style.new()。
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// 自定义主题是一个记录字面量——每个角色都必须显式命名。
// Verum 没有记录更新语法糖：请从内置主题出发，重新绑定你希望修改的字段。
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... 其余角色，均取自 `base`
};
```

### 延伸阅读 {#see-also}

- **[term](/zh/docs/stdlib/term)** — 包含全部组件的 7 层 TUI 框架。
- **[语言 → 异步与并发](/zh/docs/language/async-concurrency)** — `Command.task` 与 `Subscription` 所依托的底层机制。
