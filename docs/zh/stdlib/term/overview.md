---
sidebar_position: 1
title: 概览
description: "Verum TUI 框架 —— 从原始终端到应用运行时的七层架构。"
locale: "zh"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/zh/docs/stdlib/term/overview"
status: partial
status_detail: "解释器一致性测试已通过 core-tests/term：raw/capabilities 与 app/accessibility 为 complete，app/command 为 stable，raw/{clipboard, escape, mod}、全部 style/* 子模块、全部 event/* 子模块（keys、mouse、parser、source、stream、types）、全部 layout/* 子模块、render/{buffer, cell, frame, viewport}、app/{prompt, subscription} 以及组件套件（包含 widget/canvas 的 partial 覆盖）具有 partial 覆盖；render/{diff, graphics} 仍为 unverified。"
---

# `core.term` —— 终端 / TUI 框架 {#core-term-terminal-tui-framework}

Verum 的 TUI 框架是一个七层栈。每一层都自包含：可以单独使用原始模式构建 Shell、使用渲染引擎生成脚本输出，或使用完整的应用框架开发交互式程序。

```mermaid
flowchart TB
    L6["第 6 层 —— 应用框架<br/>Model · Update · View · Subscriptions · Commands"]
    L5["第 5 层 —— 组件库<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["第 4 层 —— 布局引擎<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["第 3 层 —— 渲染引擎<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["第 2 层 —— 样式与颜色<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["第 1 层 —— 事件系统<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["第 0 层 —— 原始终端 I/O<br/>termios / WinCon · 转义序列 · 能力检测"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 为什么它达到生产级标准 {#what-makes-it-production-grade}

| 领域 | Verum `core.term` |
|---|---|
| **异步** | `Command.Async(Heap<dyn AppFuture<Msg>>)` 与 `Subscription`（`Interval`、`Every`、`Once`、`StreamSub`、`Batch`）在应用循环中与终端输入协作步进。 |
| **取消与清理** | 收到 `Command.Quit` 或 `Ctrl+C` 时，活动的命令与订阅计划将停止轮询，执行 `model.on_quit()`，由 `Terminal.restore()` 恢复光标、备用屏幕和原始模式，并在循环返回时丢弃待处理的计划。 |
| **Unicode** | 字素簇级光标与显示宽度（UAX #11 / UAX #29 / UTS #51 近似实现）—— 支持 CJK 宽字符、组合附加符号、ZWJ 序列、VS15/VS16 显示切换和区域指示符国旗。 |
| **布局** | `TermLayout`（`LayoutConstraint`）、CSS Flexbox Level 1（`FlexLayout`）与 CSS Grid Level 1（`GridLayout`），以及快捷函数和宽度断点。 |
| **样式** | 基于 CIELAB 感知距离的自适应降色；TrueColor → 256 → 16 无明显色偏。 |
| **图形** | Kitty、Sixel、iTerm2 与盲文回退 —— 通过 `TermCapabilities` 自动检测。 |
| **差分渲染** | 双缓冲、行级快速跳过、光标移动最小化、同步输出（Mode 2026）。 |
| **鼠标 / 粘贴 / 焦点** | SGR 扩展鼠标、焦点事件（Mode 1004）、OSC 52 粘贴解码，以及 `RawTerminal.set_bracketed_paste(Bool)`（Mode 2004 开关；`InputParser` 尚未解析 CSI `200~`/`201~` 帧定界）。 |
| **剪贴板** | 内置于 `core.term.raw.clipboard` 的 OSC 52 读写支持。 |
| **无障碍** | OSC 133 语义区域（`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`）。 |

## 选择终端层级 {#choosing-a-terminal-layer}

| 需求 | 层级与模块 | 核心 API |
| --- | --- | --- |
| 具备 Elm 风格状态循环与异步命令的完整交互式 TUI 应用 | 第 6 层 — `core.term.app` | `Model`、`Command`、`Subscription`、`run`、`none`、`quit` |
| 可复用 UI 组件（边框、段落、表格、列表、树、标签页） | 第 5 层 — `core.term.widget` | `Widget`、`Block`、`Paragraph`、`Table`、`SelectableList`、`Tree` |
| 响应式盒模型、Flexbox 与 Grid 区域拆分 | 第 4 层 — `core.term.layout` | `Rect`、`TermLayout`、`LayoutConstraint`、`FlexLayout`、`GridLayout` |
| 无头 / 离屏单元格缓冲区与差分渲染 | 第 3 层 — `core.term.render` | `Cell`、`Buffer`、`Frame`、`Viewport` |
| 感知降色、主题与 OSC-8 超链接安全守卫 | 第 2 层 — `core.term.style` | `Color`、`Rgb`、`Hsl`、`Style`、`Theme`、`is_safe_uri_for_osc` |
| 键盘、SGR 鼠标、焦点与粘贴事件解析 | 第 1 层 — `core.term.event` | `Event`、`KeyEvent`、`KeyCode`、`MouseEvent`、`InputParser` |
| 原始 TTY 控制、ANSI/OSC 转义序列构建器、剪贴板与能力探测 | 第 0 层 — `core.term.raw` | `RawTerminal`、`EscapeWriter`、`TermCapabilities`、`build_csi`、`build_osc` |

## 快速开始 {#quick-start}

### 纯离屏组件渲染（无需 TTY 即可运行） {#pure-term-render}

零终端 I/O 将带边框的 `Block` 组件渲染到内存中的 `Buffer`：

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### 交互式 Elm 架构应用 {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## 阅读导图 {#reading-map}

* **概念** —— [架构](./concepts/architecture.md)、[Elm 模式](./concepts/elm-pattern.md)、[事件循环](./concepts/event-loop.md)、[渲染](./concepts/rendering.md)、[布局](./concepts/layout-system.md)。
* **组件** —— 附带极简示例的[全部内置组件索引](./widgets/overview.md)。
* **指南** —— [异步命令与订阅](./guides/async-commands.md)、[样式与主题](./guides/styling-theming.md)、[布局配方](./guides/layout-guide.md)。
* **示例** —— [计数器](./examples/counter.md)、[TODO 应用](./examples/todo-app.md)、[仪表盘](./examples/dashboard.md)。
* **参考** —— 按层组织的完整 API 文档见[参考章节](./reference/api-widgets.md)。
* **对比** —— [`core.term` 与 Ratatui、Textual、Ink、Bubble Tea 的对比](./comparisons.md)。
