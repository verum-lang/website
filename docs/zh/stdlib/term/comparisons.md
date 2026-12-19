---
sidebar_position: 6
title: 对比
description: "core.term 与 Ratatui、Textual、Ink 及 Bubble Tea 的对比。"
locale: "zh"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/zh/docs/stdlib/term/comparisons"
---

# 与其他 TUI 框架的对比 {#comparison-with-other-tui-frameworks}

Verum 的 TUI 技术栈是这个成熟领域中的后来者。它广泛借鉴了各大主流方案的优点，同时在一些关键设计上做出了鲜明取舍。

## 概览 {#at-a-glance}

| 维度 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| 架构 | TEA — Elm | 即时模式（Immediate） | 响应式 / CSS | React + hooks | TEA — Elm |
| 渲染 | 双缓冲 + 差分 + 行跳过 + 同步输出 | 双缓冲 + 差分 | 差分 + 脏区域 | VDOM 差分 | 双缓冲 + 差分 |
| 布局 | 约束 + **Flex** + **Grid** | 仅约束布局 | CSS Grid / Flex | Yoga flex | Lip Gloss 手动布局 |
| 组件（Widgets） | 20 个内置 | ~20 个 | ~40 个 | 通过 Ink UI 提供约 15 个 | Bubbles 组件集（~15 个） |
| 异步 | 原生 `task(future)` | 需自行接入 `tokio` | 原生 `async def` | async/await | `tea.Cmd` = `func() Msg` |
| 订阅（Subscriptions） | 一等公民 `Subscription` | 手动管理 | CSS 观察器、响应式 | `useEffect` | `tea.Sub`（已弃用 — 现为 `Cmd`） |
| 取消机制 | 结构化、自动 | 手动 | 自动 | 手动 | 手动 |
| Unicode | 字素簇感知；支持 ZWJ 表情、旗帜 | 通过 `unicode-width` | 完整支持 | 完整支持 | `runewidth` |
| 鼠标 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 图形 | Kitty + Sixel + iTerm2 + Braille 回退 | 通过第三方库 | 有限支持 | 不支持 | 不支持 |
| 剪贴板 | 内置 OSC 52 | 通过第三方库 | 通过 `pyperclip` | `clipboardy` | `clipboard-go` |
| 无障碍 | OSC 133 区域 | 不支持 | 部分支持 | 不支持 | 不支持 |
| 色彩配置文件 | 自动检测 + CIELAB 降采样 | 自动检测（朴素算法） | CSS 变量 | 仅真彩色 | 自动检测 |
| 测试 | 纯函数 `update`、快照 `Buffer` | Mock 终端 | `pytest` 快照 | `ink-testing-library` | Model 测试 |

## Verum 的优势 {#what-verum-does-better}

* **开箱即用的图形支持。** 只需一次函数调用（`create_graphics_renderer(caps, writer)`），即可获得 Kitty + Sixel + iTerm + Braille 回退渲染能力。
* **结构化异步。** `task(future)` 直接生成在支撑 `core.async` 的同一运行时之上；取消逻辑自动关联并生效。
* **感知色彩适配。** 在 16 色终端下，CIELAB 色彩距离能够给出准确的降级配色；而朴素的 RGB 距离（Ratatui、Bubble Tea）无法做到这一点。
* **完整的 Flex + Grid。** Ratatui 仅提供 `Constraint`；Verum 则同时内置了 CSS Flex Level 1 以及带有 `fr` 单位和 `minmax()` 的 CSS Grid Level 1。
* **端到端强类型。** Verum 的 `Command<Msg>` 是参数化类型；而 Bubble Tea 使用的则是带有 `interface{}` 载荷的 `func() tea.Msg`。

## Textual 目前的优势 {#what-textual-does-better-today}

* **声明式 CSS。** Textual 的 TCSS 是目前最具人体工程学体验的终端样式语言。Verum 的 `Theme` + `Style` 构建器在表达能力上与之相当，但在编写静态皮肤时的简洁度尚有差距。该特性已在规划中——参见[样式与主题指南](./guides/styling-theming.md)。
* **40+ 组件。** Textual 拥有业界最庞大的组件库。Verum 内置了 20 个生产级组件；大多数缺失的高级组件（`DataTable`、`Switch`、`TabbedContent`、`Markdown`、`DirectoryTree`）都可以用现有原语在 200 行以内组合实现。
* **Web 部署。** Textual 应用可通过 `textual serve` 在浏览器中运行。Verum 在该方向上的路径是经由 WASM + xterm.js，目前尚未发布。

## Ink / React 风格的优势 {#what-ink-react-style-does-better}

* **组件复用。** React hooks 让组件间共享局部状态变得非常轻松。Verum 采用带有 `State` 关联类型的 `StatefulWidget`，虽然能力等价，但样板代码更多。

## 迁移说明 {#migration-notes}

* **从 Ratatui 迁移。** 渲染层（`Buffer`、`Frame`、`Widget`）几乎是 1:1 对应的——`Cell`、`set_string`、`set_style`、`get_mut`——因此移植组件基本只是语法转换。`app` 层有所不同（TEA 对比即时模式）；但如果你的 Ratatui 应用原本就结合了 `tokio` 与状态机，那么你其实已经离 TEA 很近了。
* **从 Bubble Tea 迁移。** Elm 架构可以直接一一映射：`tea.Cmd` ↔ `Command`；`tea.Sub` ↔ `Subscription`；`tea.Model.Update` ↔ `Model.update`；`tea.Model.View` ↔ `Model.view`。最大的区别在于：Verum 的命令按 `Msg` 强类型化，而非 `interface{}`。
* **从 Textual 迁移。** 响应式属性会转化为 `update` 中显式的 `Msg` 状态转移；CSS 规则转化为渲染期的 `Theme` + `Style`；定时器观察器转化为 `Subscription.interval`。
