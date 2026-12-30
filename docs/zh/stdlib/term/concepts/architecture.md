---
sidebar_position: 1
title: 架构
description: "Verum TUI 框架的七层架构及其设计原因。"
locale: "zh"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/zh/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "core.term 的架构概念指南；第 0–6 层全部 33 个套件中有 30 个已在解释器下通过（raw/capabilities 与 app/accessibility 为 complete，app/command 为 stable，19 个组件中的 18 个为 partial），而 render/{diff, graphics} 与 widget/canvas 仍为 unverified。"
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
    subgraph L5["第 5 层 — 控件"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["第 4 层 — 布局"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["第 3 层 — 渲染"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["第 2 层 — 样式"]
      Color --> Style --> Theme
    end
    subgraph L1["第 1 层 — 事件"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["第 0 层 — 原始 I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 快速开始 {#quick-start}

无需启动第 6 层事件循环，即可直接组合第 2、3、4 层（`Style`、`Buffer` 与 `Rect`）：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## 设计原则 {#design-principles}

1. **具象化而非魔法。** 副作用表现为由运行时解释的值（`Command`、`Subscription`）——`update` 保持纯粹。
2. **复用语言能力。** 框架直接构建于 `core.async` 的 `Poll`、`Context`、`noop_context`、`Stream`、`StreamNext` 与 `AsyncIterator` 协议以及 `core.time.Instant` 定时器之上——无需引入独立的运行时或 `core.sync` 原语。
3. **可组合而非单体化。** 控件是带 `render` 方法的普通类型；布局是把 `Rect` 及子项约束或轨道映射为 `List<Rect>`（`GridLayout` 为 `List<List<Rect>>`）的纯函数。
4. **协议优于继承。** `Widget`、`StatefulWidget`、`Styled`、`Shape` 都是小巧的协议；以组合替代深层类继承层次。
5. **始终遵循工业级 Unicode。** 光标导航与显示宽度在各处均以字素簇（grapheme cluster）为单位，而非 UTF-8 字节。

## 第 0 层 — 原始 I/O {#layer-0-raw-i-o}

模块：`core.term.raw`

| 文件 | 职责 |
|---|---|
| `termios.vr` | `PosixTerminal` — 在 macOS 上通过 `core.sys.darwin.libsystem`、在 Linux 上通过直接 `ioctl`（`TCGETS`/`TCSETSF`）系统调用保存和恢复 POSIX 终端状态 |
| `wincon.vr` | `WindowsTerminal` — 通过 `core.sys.windows.kernel32` 访问 Windows Console API / Virtual Terminal Processing |
| `escape.vr` | `EscapeWriter`、`ClearMode` — CSI / OSC / DCS 辅助方法与转义序列构建器 |
| `screen.vr` | 进入/退出备用屏幕、终端尺寸查询（`get_terminal_size`）与光标位置查询（`query_cursor_position`） |
| `cursor.vr` | 光标移动、保存/恢复、可见性、形状（`CursorShape`）与 DSR 位置查询 |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`，以及 OSC 11 背景色查询（`query_background_color`） |
| `clipboard.vr` | OSC 52 写入/读取（`clipboard_set`、`clipboard_get`） |

`core.term.raw` 与 `core.term.event.source` 均不直接声明 libc：在 Linux 上，终端模式控制、读取、写入与轮询均经由直接 `core.sys.linux.syscall` 调用（`ioctl`、`read`、`write`、`ppoll`）；在 macOS 上经由规范的 `core.sys.darwin.libsystem` 边界；在 Windows 上使用 `core.sys.windows.kernel32`。有关生成的 AOT 程序的平台规则，请参阅[严格目标边界](/zh/docs/architecture/no-libc-architecture)。

`RawTerminal` 扩展自 `Read + Write`：后端会缓冲出站转义序列，并公开原始字节读取与带超时的应答辅助方法（`blocking_read`、`poll_read`、`query_cursor_position`、`query_background_color`），而将字节流解码为结构化输入事件则是第 1 层的职责。

## 第 1 层 — 事件 {#layer-1-events}

模块：`core.term.event`

有限状态机输入解析器（`InputParser`）将字节流转换为结构化事件（`Event.Key`、`Event.Mouse`、`Event.Resize`、`Event.Paste`、`Event.FocusGained`、`Event.FocusLost`）。提供两种前端：

* `EventStream` — 同步接口，支持阻塞读取（`read`）或限时轮询（`poll`、`poll_result`）。
* `AsyncEventStream` — 实现 `AsyncIterator`（用于 `for await`）和 `Stream`，并在 Linux、macOS 和 Windows 上为 `select` 分支提供 `next_event()`。

鼠标事件通过 `parse_sgr_mouse` 按 SGR 扩展格式（Mode 1006，`CSI < ... M/m`）解码。`RawTerminal.set_mouse_capture(true)` 会启用常规跟踪、任意事件跟踪以及 SGR 扩展编码（`?1000h`、`?1003h`、`?1006h`），使终端以 SGR 格式上报鼠标输入。

## 第 2 层 — 样式与色彩 {#layer-2-style-color}

模块：`core.term.style`

`Color` 是一个和类型，涵盖 `Reset`、16 种命名 ANSI 基础色（`Black` 至 `White`，外加 `DarkGrey` 和 `Grey`）、`Ansi256(Int)`、`TrueColor(Rgb)` 以及 `FromHsl(Hsl)`。目标终端的 `ColorProfile` 在启动时检测；`adapt_color()` 使用 CIELAB（`Lab`，经由 `Rgb.to_lab()`）感知距离而非朴素的 RGB 欧氏距离将 `Color` 降级为终端的最佳近似色，从而在 16 色终端中保持表观亮度与色相。

主题是一等公民：`Theme` 分配语义样式角色（`surface`、`surface_dim`、`primary`、`secondary`、`error`、`warning`、`success`、`info`、`text`、`text_muted`、`selection`、`cursor` 及边框角色）而非原始颜色，因此应用只需替换主题即可在运行时切换深色/浅色模式，无需改动任何控件。

## 第 3 层 — 渲染 {#layer-3-rendering}

模块：`core.term.render`

渲染引擎采用双缓冲机制。每一帧执行如下步骤：

1. 应用将控件渲染到 `next: Buffer`。
2. `flush_diff(writer, prev, next, profile)` 发出最少量的转义序列，使终端从 `prev` 过渡到 `next`。
3. 交换缓冲区；先前的 `next` 成为新的 `prev`。

差分算法具备三条快速路径：

* **行级跳过** — 两个缓冲区中完全相同的行不输出任何字节。
* **自然推进** — 同一行中连续的单元格无需光标移动指令。
* **CUF/CUB 折叠** — 任意水平光标跳转合并为单条 `ESC [ n C` / `ESC [ n D`。

整帧包裹在 Mode 2026 同步输出（`begin_sync` / `end_sync`）之中，确保终端要么显示完整的新帧，要么显示完整的旧帧——绝不出现撕裂的中间画面。

## 第 4 层 — 布局 {#layer-4-layout}

模块：`core.term.layout`

提供三种布局引擎，各自适用于不同场景：

* **`TermLayout`（`Layout`）** — 5 趟约束求解器，按 `LayoutConstraint`（`Constraint`）拆分矩形：`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill`。速度最快。
* **`FlexLayout`** — CSS Flexbox Level 1，包含多行换行（`FlexWrap`）、`grow`、`shrink` 以及 `JustifyContent` / `AlignItems` / `AlignContent` 对齐模式。
* **`GridLayout`** — CSS Grid Level 1，支持 `GridTrack` 变体 `Fixed(Int)`、`Fr(Float)`、`MinMax(Int, Int)` 与 `Auto`（按 `Fr(1.0)` 计算尺寸），以及列间距和行间距。

`TermLayout.split` 和 `FlexLayout.compute` 返回 `List<Rect>`，而 `GridLayout.compute` 返回按 `cells[row][col]` 索引的二维 `List<List<Rect>>`——无论由哪个引擎计算，控件都直接消费普通的 `Rect` 区域。

## 第 5 层 — 控件 {#layer-5-widgets}

模块：`core.term.widget`

在 19 个内置控件中，有 18 个实现了 `Widget`（无状态 —— `render(&self, area: Rect, buf: &mut Buffer)`）或 `StatefulWidget`（带关联 `type State` 与 `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`），而 `TermSplit`（`core.term.widget.split`）则直接公开 `layout(...)` 和 `render_divider(...)`。完整列表见[控件索引](../widgets/overview.md)。

## 第 6 层 — 应用框架 {#layer-6-app-framework}

模块：`core.term.app`

Elm 架构：`Model`（`type Msg`、`update(&mut self, msg) -> Command<Self.Msg>`、`view(&self, frame: &mut Frame)`，外加可选默认方法 `init`、`handle_event`、`subscriptions` 和 `on_quit`），由 `run` 或 `run_async` 驱动。运行时将 `Command` 和 `Subscription` 作为值进行解释——`update` 保持纯粹，而活跃的 `AppPlan` 节点通过 `noop_context()` 在 UI 循环上协作式步进。`core.term.app` 还提供交互式提示（`confirm`、`select`、`input`、`multi_select`、`password`）以及 OSC 133 语义区域（`SemanticZone`、`write_semantic_zone`）。

完整介绍请参阅 [Verum 中的 Elm 模式](./elm-pattern.md)。
