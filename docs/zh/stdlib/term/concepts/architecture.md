---
sidebar_position: 1
title: 架构
description: "Verum TUI 框架的七层架构及其设计原因。"
locale: "zh"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "cc13e5c9a2acb32b"
slug: "/zh/docs/stdlib/term/concepts/architecture"
---

# 架构 {#architecture}

`core.term` 被划分为七个层次。每一层职责单一，且仅依赖其下方的层次，因此你可以精准切入程序所需的抽象层级。

```mermaid
flowchart TB
    subgraph L6["第 6 层 — 应用框架"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["第 5 层 — 组件"]
      W1["Block · Paragraph"]
      W2["List · Table · Tree"]
      W3["Canvas · Chart"]
      W4["Input · TextArea · Dropdown · Split"]
    end
    subgraph L4["第 4 层 — 布局"]
      Rect --> Constraint --> Flex --> Grid
    end
    subgraph L3["第 3 层 — 渲染"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["第 2 层 — 样式"]
      Color --> Style --> Theme
    end
    subgraph L1["第 1 层 — 事件"]
      Parser["InputParser 状态机"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["第 0 层 — 原始 I/O"]
      Termios --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 设计原则 {#design-principles}

1. **具象化而非魔法。** 副作用表现为由运行时解释的值（`Command`、`Subscription`）——`update` 保持纯粹。
2. **复用语言生态。** 该框架直接作为 `core.async`（通道、spawn、定时器、取消）和 `core.sync`（原子操作、futex）的使用方构建，而非重新实现一遍。
3. **可组合，而非单体。** 组件只是带有 `render` 方法的普通类型；布局则是从 `Rect` 和子元素映射到 `List<Rect>` 的纯函数。
4. **协议优于继承。** `Widget`、`StatefulWidget`、`Styled`、`Shape` 都是小巧的协议；通过组合替代深层的类继承体系。
5. **始终采用工业级 Unicode。** 光标导航与显示宽度在各处均以字素簇（grapheme cluster）为单位，而非 UTF-8 字节。

## 第 0 层 — 原始 I/O {#layer-0-raw-i-o}

模块：`core.term.raw`

| 文件 | 职责 |
|---|---|
| `termios.vr` | 在 macOS 上通过 libSystem、在 Linux 上通过直接终端 ioctl 保存和恢复 POSIX 终端状态 |
| `wincon.vr` | 启用 Windows 控制台宿主 / VT（`@ffi("kernel32")`） |
| `escape.vr` | `EscapeWriter` — CSI / OSC / DCS / SS3 辅助工具 |
| `screen.vr` | 进入/退出备用屏幕 |
| `cursor.vr` | 光标形状与可见性 |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` |
| `clipboard.vr` | OSC 52 剪贴板读写 |

`termios.vr` 中的 libc 声明是当前实现中的一项依赖；`core/term/event/source.vr` 也声明了 libc 的 `poll`。宿主解释器的处理器可以使用 libc，但生成的 AOT 终端代码必须遵循[严格目标边界](/zh/docs/architecture/no-libc-architecture)：在 Linux 上使用直接系统调用，在 macOS 上仅使用允许的 libSystem 入口点。此表并不证明生成的终端程序已完全符合该边界。

原始层从不分配内存，也从不读取终端输入——它只负责写入字节。读取输入是第 1 层的职责。

## 第 1 层 — 事件 {#layer-1-events}

模块：`core.term.event`

一个精简的下推有限状态机（pushdown-FSM）输入解析器会将字节流转换为结构化事件（`Event.Key`、`Event.Mouse`、`Event.Resize`、`Event.Paste`、`Event.FocusGained`、`Event.FocusLost`）。它提供两个前端接口：

* `EventStream` — 同步接口，支持阻塞或带超时的轮询。
* `AsyncEventStream` 实现了 `AsyncIterator`，可用于 `for await`。在 Linux 和 macOS 上，它还提供可用于 `select` 分支的 `next_event()`。

默认情况下，鼠标事件按 SGR Extended (1006) 格式解析。解析器同样能够识别 X10、Xterm 普通格式以及 urxvt 编码。

## 第 2 层 — 样式与色彩 {#layer-2-style-color}

模块：`core.term.style`

`Color` 是由 `Base16 | Ansi256 | Rgb | Hsl | Lab` 构成的和类型。目标终端的 `ColorProfile` 会在启动时检测一次；`adapt_color()` 使用 CIELAB 感知距离而非朴素的 RGB 欧氏距离将 `Color` 降级为终端最接近的近似色，从而在 16 色终端上保留视觉亮度与色相。

主题是一等公民：`Theme` 分配的是语义角色（`surface`、`primary`、`accent`、`error`、`success`、`muted`），而不是原始颜色值，因此应用可以在运行时通过替换主题在深色和浅色模式之间切换，而无需逐个修改组件。

## 第 3 层 — 渲染 {#layer-3-rendering}

模块：`core.term.render`

渲染引擎采用双缓冲机制。每一帧的流程如下：

1. 应用程序将组件渲染到 `next: Buffer` 中。
2. `flush_diff(prev, next)` 发出将终端从 `prev` 过渡到 `next` 所需的最小转义序列。
3. 交换缓冲区；之前的 `next` 变为新的 `prev`。

差分算法包含三条快速路径：

* **行级跳过** — 两个缓冲区中完全相同的行不会输出任何字节。
* **自然推进** — 同一行中的连续单元格无需移动光标。
* **CUF/CUB 折叠** — 任意水平光标跳转都会合并为单条 `ESC [ n C` / `ESC [ n D`。

整帧内容会包裹在 Mode 2026 同步输出中，使终端要么显示完整的新帧，要么显示完整的上一帧——绝不会出现撕裂的中间状态。

## 第 4 层 — 布局 {#layer-4-layout}

模块：`core.term.layout`

提供三种布局引擎，各自适用于不同场景：

* **`Constraint`** — 线性求解器，按 `Length`、`Percentage`、`Ratio`、`Min`、`Max`、`Fill` 切分矩形区域。速度最快。
* **`Flex`** — 完整的 CSS Flexbox Level 1，包括多行换行、`flex-grow`、`flex-shrink`，以及所有 `justify-content` / `align-items` / `align-content` 变体。
* **`Grid`** — 支持 `fr` 单位、`minmax()` 和自动轨道的 CSS Grid Level 1。

三者均返回 `List<Rect>`——具体选用哪种引擎属于实现细节，不会泄露到组件层。

## 第 5 层 — 组件 {#layer-5-widgets}

模块：`core.term.widget`

每个组件都实现 `Widget`（无状态——关于 `(self, Rect, Buffer)` 的纯函数）或 `StatefulWidget`（带有 `State` 关联类型）。目前标准库内置了二十个组件；完整列表参见[组件索引](../widgets/overview.md)。

## 第 6 层 — 应用框架 {#layer-6-app-framework}

模块：`core.term.app`

即 Elm 架构：`Model`、`update(msg) -> Command`、`view(frame)`、`subscriptions() -> Subscription`。运行时将 `Command` 和 `Subscription` 作为值进行解释——`update` 保持纯粹，所有副作用都被具象化并在带有结构化取消机制的异步运行时上启动执行。

完整介绍参见 [Verum 中的 Elm 模式](./elm-pattern.md)。
