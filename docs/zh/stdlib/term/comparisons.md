---
sidebar_position: 6
title: "对比"
description: "core.term 与 Ratatui、Textual、Ink 及 Bubble Tea 的对比。"
status: partial
status_detail: "core.term 架构的横向对比概览；core-tests/term 中全部 33 个套件有 30 个已在解释器下通过（raw/capabilities 与 app/accessibility 为 complete，app/command 为 stable，19 个组件中的 18 个为 partial），而 render/{diff, graphics} 与 widget/canvas 仍为 unverified。"
locale: "zh"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/zh/docs/stdlib/term/comparisons"
---

# 与其他 TUI 框架的对比 {#comparison-with-other-tui-frameworks}

Verum 的 TUI 技术栈借鉴了成熟的终端框架，同时直接与 Verum 的异步运行时、CBGR 内存模型和协议系统深度集成。

## 快速开始 {#quick-start}

无需连接真实 TTY，即可演练一个最小的 TEA `update` 状态转移并创建无头 `Buffer` 快照：

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## 概览 {#at-a-glance}

| 维度 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| 架构 | TEA — Elm | 即时模式（Immediate） | 响应式 / CSS | React + hooks | TEA — Elm |
| 渲染 | 双缓冲 + 差分 + 行跳过 + 同步输出 | 双缓冲 + 差分 | 差分 + 脏区域 | VDOM 差分 | 双缓冲 + 差分 |
| 布局 | 约束 + **Flex** + **Grid** | 仅约束布局 | CSS Grid / Flex | Yoga flex | Lip Gloss 手动布局 |
| 组件（Widgets） | 19 个内置 | ~20 个 | ~40 个 | 通过 Ink UI 提供 ~15 个 | Bubbles 组件集（~15 个） |
| 异步 | 原生 `task(future)` | 需手动接入 `tokio` | 原生 `async def` | async/await | `tea.Cmd` = `func() Msg` |
| 订阅（Subscriptions） | 一等公民 `Subscription` | 手动管理 | CSS 观察器、响应式 | `useEffect` | `tea.Sub`（已由 `Cmd` 替代） |
| 取消机制 | 结构化、自动 | 手动 | 自动 | 手动 | 手动 |
| Unicode | 字素簇感知；支持 ZWJ 表情、旗帜 | 通过 `unicode-width` | 完整支持 | 完整支持 | `runewidth` |
| 鼠标 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 图形 | Kitty + Sixel + iTerm2 + Braille 回退 | 通过第三方库 | 有限支持 | 不支持 | 不支持 |
| 剪贴板 | 内置 OSC 52 | 通过第三方库 | 通过 `pyperclip` | `clipboardy` | `clipboard-go` |
| 无障碍 | OSC 133 区域 | 不支持 | 部分支持 | 不支持 | 不支持 |
| 色彩配置文件 | 自动检测 + CIELAB 降采样 | 自动检测（RGB） | CSS 变量 | 仅真彩色 | 自动检测 |
| 测试 | 纯函数 `update`、快照 `Buffer` | Mock 终端 | `pytest` 快照 | `ink-testing-library` | Model 测试 |

## Verum 的优势 {#what-verum-does-better}

- **开箱即用的图形支持。** 根据 `TermCapabilities` 自动选择 Kitty + Sixel + iTerm2 + Braille 回退方案。
- **结构化异步。** `task(fut)` 接收在 UI 循环中与 `Subscription` 计划协作步进的 `AppFuture<Msg>` 值；退出时待处理的计划会停止轮询并干净地丢弃。
- **感知色彩适配。** 在 16 色终端下，朴素 RGB 距离会发生偏差，而 CIELAB 色彩距离能给出准确的颜色降级。
- **完整的 Flex + Grid。** 除 `TermLayout` 约束布局外，Verum 还内置了 CSS Flexbox Level 1（`FlexLayout`）以及带有 `Fr` 单位和 `MinMax` 的 CSS Grid Level 1（`GridLayout`）。
- **端到端强类型。** `Command<Msg>` 与 `Subscription<Msg>` 均由应用自身的 `Msg` 类型参数化，而非无类型载荷。

## Textual 的优势 {#what-textual-does-better-today}

- **声明式 CSS。** Textual 的 TCSS 是专用的终端样式语言。Verum 的 `Theme` + `Style` 构建器则在代码中显式实现同样的样式控制——请参阅[主题与样式指南](./guides/styling-theming.md)。
- **更丰富的内置组件库。** Textual 内置 40+ 组件。Verum 内置 19 个组件；其余组合组件（`DataTable`、`Switch`、`Markdown`、`DirectoryTree`）可基于现有的 `Widget` / `StatefulWidget` 原语组合而成。
- **Web 部署。** Textual 应用可通过 `textual serve` 在浏览器中运行。通过 WASM + xterm.js 在浏览器中部署 Verum TUI 尚未实现。

## Ink / React 风格的优势 {#what-ink-react-style-does-better}

- **组件复用。** React hooks 让按组件管理状态的跨组件共享十分轻量。Verum 带有 `State` 关联类型的 `StatefulWidget` 更加显式且静态类型化，但写法相对冗长。

## 迁移指南 {#migration-notes}

- **从 Ratatui 迁移。** 渲染层（`Buffer`、`Frame`、`Widget`）高度对应（`Cell`、`set_string`、`set_style`、`get_mut`），而第 6 层采用 TEA（`Model` / `update` / `view`）而非即时模式事件循环。
- **从 Bubble Tea 迁移。** Elm 架构可直接一一映射：`tea.Cmd` ↔ `Command<Msg>`、`tea.Sub` ↔ `Subscription<Msg>`、`tea.Model.Update` ↔ `Model.update`、`tea.Model.View` ↔ `Model.view`。
- **从 Textual 迁移。** 响应式属性变为 `update` 中的显式 `Msg` 状态转移；CSS 规则变为渲染期的 `Theme` + `Style`；定时器观察器变为来自 `core.term.app` 的自由函数订阅，例如 `interval(period, || Msg.Tick)`。

### Verum 中的最小 TEA 模型 {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
