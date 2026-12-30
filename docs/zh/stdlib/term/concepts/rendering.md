---
sidebar_position: 4
title: "渲染"
description: "单元格、缓冲区、差分算法、同步输出——一帧如何变成终端字节流。"
locale: "zh"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/zh/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "core.term.render 的概念指南；core-tests/term/render/viewport 与无头 Buffer 组件渲染已在解释器下通过（partial），而 core-tests/term/render/{diff, graphics} 仍为 unverified。"
---

# 渲染 {#rendering}

`Frame` 是指向 `Buffer` 的只写视图。`Buffer` 是一个按 `y * width + x` 索引的一维扁平 `List<RenderCell>`（`core.term.render` 将 `RenderCell` 重导出为 `Cell`）。每个单元格存储一个扩展字素簇（UTF-8 文本）及其 `Style`。

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 扩展字素簇，例如 "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // 宽字符簇的第二个占位单元格
};
```

## 快速开始 {#quick-start}

分配一个无头 `Buffer`，在指定单元格坐标写入带样式文本，并验证边界范围：

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## 双缓冲 {#double-buffering}

`Terminal` 持有两个缓冲区：

```mermaid
flowchart LR
    V[model.view] -->|写入| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["终端字节流"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` 填充 `next` 缓冲区。
* `flush_diff` 逐单元格遍历 `prev` 与 `next`，生成最少的转义序列，将实际终端从 `prev` 过渡到 `next`。
* 交换两个缓冲区；旧的 `next` 成为新的 `prev`。

对于直接进行绘制的模型，请调用 `terminal.begin_frame()?` 以清空绘制缓冲区并捕获终端尺寸调整；将 `terminal.frame_mut()` 传给视图函数，随后调用 `terminal.present()?` 写出变更并应用所请求的光标位置。`terminal.draw(callback)` 会一次性完成上述三个步骤。

在调用 `terminal.init()?` 之后，请调用 `terminal.restore()` 来恢复光标、退出备用屏幕并还原原始输入设置。恢复过程会依次尝试已获取的每一步操作，并在遇到首个 I/O 错误时返回；出错后可安全重试。重复调用已成功完成的恢复操作不会产生任何终端输出。

## 差分算法 {#diff-algorithm}

`flush_diff` 包含三条快速路径：

| 快速路径 | 触发条件 | 输出字节 |
|---|---|---|
| **整行跳过** | 整行在 `prev` 与 `next` 中完全一致 | 0 |
| **自然前进** | 下一个单元格恰好位于 `(cursor_x + 1, cursor_y)` | 0（仅输出单元格内容） |
| **单条 CUF/CUB** | 在同一行内水平移动 | `ESC [ n C` 或 `ESC [ n D` |
| 回退路径 | 其他任何移动 | 绝对定位 `CUP (y;x)` |

样式切换会被合并处理：具有相同样式的连续单元格共用一条 SGR 序列。当某个修饰符被*清除*（例如从粗体变为非粗体）时，算法会先发出 `CSI 0 m` 进行重置，再重新建立目标样式——因为大多数终端并不支持单字节的“取消粗体”SGR。

## 同步输出（Mode 2026） {#synchronized-output-mode-2026}

整帧输出会被如下包裹：

```
ESC [ ? 2026 h   (开始同步更新)
 … 所有差分序列 …
ESC [ ? 2026 l   (结束)
```

遵循该规范的终端会缓冲整段序列，要么原子性地提交整帧，要么停留在旧帧——从而彻底消除画面撕裂。不支持该模式的终端会忽略该 DECSET/DECRST 私有模式序列（`?2026h` / `?2026l`）并按常规方式渲染，仿佛它不存在一样。

## 单元格宽度（Unicode） {#cell-widths-unicode}

`RenderCell.width()`（也可通过 `Cell.width()` 调用）由 `grapheme_width()` 计算，该函数近似实现 UAX #11 + UTS #51：

* **0 列**——组合标记（多数书写系统的 Mn/Me）、零宽连字（ZWJ）、变体选择符、双向格式控制符、软连字符。
* **2 列**——东亚宽字符 / 全角字符（East Asian Wide / Fullwidth）、中日韩统一表意文字、韩文音节、Extended_Pictographic。
* **Emoji 呈现方式覆盖**——象形基字符 + `U+FE0F`（VS16）会被强制设为 2 列；象形基字符 + `U+FE0E`（VS15）则会回落为 1 列。
* **旗帜**——簇中相邻的两个区域指示符号（Regional Indicator Symbols）合起来渲染为 2 列。

宽字素簇占用两个相邻单元格；第二个单元格会被标记为 `skip`，以便差分渲染器不会输出孤立的半个字形。

## 视口模式 {#viewport-modes}

```verum
// 由 `core.term.render` 重导出为 `Viewport`（`RenderViewport` 的别名）
public type Viewport is
    | Fullscreen                       // 接管整个终端
    | Inline { public height: Int }    // 占用末尾 `height` 行，上方保留回滚历史
    | Fixed { public area: Rect };     // 显式矩形区域，用于嵌入场景
```

`core.term.render.viewport` 定义了 `Viewport`（`RenderViewport`），用于建模全屏、内联以及固定区域的渲染几何布局。目前，`Terminal.new()` 始终初始化为 `Fullscreen`，且 `Terminal.enter()` 会无条件进入备用屏幕；内联与固定区域会话必须直接在 `RawTerminal` 和 `Buffer` / `flush_diff` 之上进行管理。

## 图形协议 {#graphics-protocols}

所在模块：`core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` 会按以下顺序自动选择：

1. **Kitty 图形协议**（base64 APC，优先使用）
2. **Sixel** 仅接受 RGB24 像素格式。传入其他格式时，会在渲染器写入任何控制序列之前直接返回 `IoErrorKind.Unsupported`。
3. **iTerm2 内联图像**（OSC 1337）
4. **盲文点阵回退**（Braille，U+2800..U+28FF，可在任何终端工作）

## 性能调优要点 {#performance-knobs}

* **内存分配。** `Buffer.new(w, h)` 只分配一个长度为 `w * h` 的 `List<RenderCell>`；尺寸变更很少发生。避免每帧构建临时 `Buffer`——请原地修改当前帧的缓冲区。
* **样式修补顺序。** `buf.set_style(rect, style)` 会遍历修补区域内的每个单元格；优先将目标样式直接传给 `Buffer.set_string` 和 `RenderCell.set_char`，以省去第二次遍历。
* **整行跳过敏感性。** 如果你的应用每一帧重绘的内容完全相同，行级快速路径能确保零字节输出，从而让事件循环在整个帧预算期间休眠于 `poll` 中。
