---
sidebar_position: 1
title: 概览
description: "Verum TUI 框架 —— 从原始终端到应用运行时的七层架构。"
locale: "zh"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/zh/docs/stdlib/term/overview"
---

# `core.term` —— 终端 / TUI 框架 {#core-term-terminal-tui-framework}

Verum 的 TUI 框架采用七层架构栈。每一层都独立自洽：你可以仅使用原始模式（raw mode）实现交互式 Shell，仅使用渲染引擎输出脚本化界面，或使用完整的应用框架构建交互式终端应用。

```mermaid
flowchart TB
    L6["第 6 层 —— 应用框架<br/>Model · Update · View · Subscriptions · Commands"]
    L5["第 5 层 —— 组件库<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["第 4 层 —— 布局引擎<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["第 3 层 —— 渲染引擎<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["第 2 层 —— 样式与颜色<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["第 1 层 —— 事件系统<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["第 0 层 —— 原始终端 I/O<br/>termios · 转义序列 · 能力探测"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 为何具备生产级能力 {#what-makes-it-production-grade}

| 领域 | Verum `core.term` |
|---|---|
| **异步** | 一等公民支持：`Command.Async(Future)` 通过 `core.async` 直接调度至运行时。Subscription 作为独立任务运行。 |
| **取消机制** | 每个派生任务都会监听 `CancellationToken`；触发 `Quit` 时自动执行清理。 |
| **Unicode** | 基于字素簇（grapheme-cluster）的光标与宽度计算（UAX #29 + UTS #51 近似）—— ZWJ 绘文字、肤色修饰符与国旗符号均可正确渲染。 |
| **布局** | 支持 CSS Flexbox Level 1（`flex-grow`/`shrink`/`basis`）与 CSS Grid Level 1，而不只是 `Constraint`。 |
| **样式** | 基于 CIELAB 感知色彩空间的自适应颜色降级；TrueColor → 256 → 16 色平滑过渡且无明显色差漂移。 |
| **图形** | 支持 Kitty、Sixel、iTerm2 与盲文点阵（Braille）回退——根据 `TermCapabilities` 自动检测。 |
| **差异渲染** | 双缓冲机制、行级快速跳过路径、光标移动最小化以及同步输出（Mode 2026）。 |
| **鼠标 / 粘贴 / 焦点** | SGR 扩展鼠标协议、括号粘贴模式（Mode 2004）以及焦点事件（Mode 1004）。 |
| **剪贴板** | 内置于 `raw.clipboard` 的 OSC 52 读写支持。 |
| **无障碍** | OSC 133 语义区域标记（Prompt / CommandInput / CommandOutput / CommandEnd / Live 区域）。 |

## 快速开始 {#quick-start}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is {
    counter: Int,
};

type Msg is Increment | Decrement;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.counter = self.counter + 1; none() }
            Decrement => { self.counter = self.counter - 1; none() }
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up   => Some(Increment),
                KeyCode.Down => Some(Decrement),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { counter: 0 })
}
```

## 阅读导图 {#reading-map}

* **核心概念** —— [架构设计](./concepts/architecture.md)、[Elm 模式](./concepts/elm-pattern.md)、[事件循环](./concepts/event-loop.md)、[渲染机制](./concepts/rendering.md)、[布局系统](./concepts/layout-system.md)。
* **组件库** —— [所有内置组件索引](./widgets/overview.md)及最小化示例。
* **开发指南** —— [异步命令与订阅](./guides/async-commands.md)、[样式与主题](./guides/styling-theming.md)、[布局实用技巧](./guides/layout-guide.md)。
* **示例** —— [计数器](./examples/counter.md)、[TODO 应用](./examples/todo-app.md)、[仪表盘](./examples/dashboard.md)。
* **API 参考** —— 按层次组织的完整 API 接口，见 [参考文档章节](./reference/api-widgets.md)。
* **横向对比** —— [`core.term` 与 Ratatui、Textual、Ink 和 Bubble Tea 的对比](./comparisons.md)。
