---
sidebar_position: 4
title: "API 参考 —— 样式"
description: "涵盖 Color、Rgb、Hsl、Style、Modifier、Theme 与 ColorProfile。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/zh/docs/stdlib/term/reference/api-style"
---

# API 参考 —— 样式与颜色 {#api-reference-style-color}

所有类型均位于 `core.term.style`。引导式详解请参阅 [样式与主题](../guides/styling-theming.md)。

## `Color` {#color}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)              // 0..255
    | TrueColor(Rgb)
    | FromHsl(Hsl);             // 在渲染时转换为 Rgb
```

这十六种 ANSI 颜色是**变体**，而非 `Base16(Int)` 索引——`Color.DarkRed` 是一个构造器，而不是代表索引的常量。此外也不存在 `Lab` 分支：`Lab` 是一个独立类型，仅通过 `Rgb.to_lab()` 用于感知色彩空间计算，绝不会直接作为颜色让终端渲染。

| | |
|---|---|
| `// 常用常量` |  |
| `Color.Black  Color.DarkRed` |  |
| `Color.DarkGreen  Color.DarkYellow` |  |
| `Color.DarkBlue Color.DarkMagenta Color.DarkCyan  Color.Grey` |  |
| `Color.DarkGrey Color.Red` |  |
| `Color.Green` |  |
| `Color.Yellow` |  |
| `Color.Blue` |  |
| `Color.Magenta  Color.Cyan` |  |
| `Color.White` |  |

```verum
Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" 或 "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h 取值 [0,360]，s/l 取值 [0,1]
Hsl.to_rgb(&self) -> Rgb
Hsl.lighten(&self, f: Float) -> Hsl
Hsl.darken(&self, f: Float) -> Hsl
```

## `Style` {#style}

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

接口如下：

```text
Style.DEFAULT                                 // 全部为 None / 空
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // sub_modifier 集合
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // 合并；`other` 优先
    .hyperlink(url: &Text) -> Self
```

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

| | |
|---|---|
| `Modifier.NONE` |  |
| `Modifier.BOLD` |  |
| `Modifier.DIM` |  |
| `Modifier.ITALIC` |  |
| `Modifier.UNDERLINED` |  |
| `Modifier.DOUBLE_UNDERLINED Modifier.CURLY_UNDERLINED` |  |
| `Modifier.SLOW_BLINK` |  |
| `Modifier.RAPID_BLINK` |  |
| `Modifier.REVERSED` |  |
| `Modifier.HIDDEN` |  |
| `Modifier.CROSSED_OUT` |  |
| `Modifier.OVERLINED` |  |
| `fn contains(&self, m: Modifier) -> Bool` |  |
| `fn union(&self, m: Modifier)` |  |
| `-> Modifier` |  |
| `fn intersect(&self, m: Modifier) -> Modifier` |  |
| `fn difference(&self, m: Modifier) -> Modifier` |  |


## `Theme` {#theme}

```verum
// 每个语义角色都是完整的 `Style`，而非单纯的 `Color`：角色同时携带
// 前景色、背景色、下划线颜色和修饰符，从而让主题能够在单个字段中表达
// “弱化文本为暗灰斜体”之类的配置。
public type Theme is {
    // 表面层
    surface: Style, surface_dim: Style, on_surface: Style,
    // 交互元素
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // 语义状态
    error: Style, warning: Style, success: Style, info: Style,
    // 边框与分隔线
    border: Style, border_focused: Style, divider: Style,
    // 文本强调
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // 选区与光标
    selection: Style, cursor: Style,
};
```

这里不存在 `surface_alt`、`muted` 或 `accent`。最接近的名称分别是 `surface_dim`、`text_muted` 和 `primary`，而 `on_*` 角色用于指定在彩色背景**之上**绘制的文本样式——这是三色名称调色板无法表达的配对关系。

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` 使用 CIELAB 感知色彩距离在目标配置中查找最接近的可表示颜色——这是将原本为真彩色的输入回退到 16 色终端时的正确选择。

## 文本构建器 DSL {#text-builder-dsl}

文本片段类型是 **`TextSpan`**（`core/term/widget/paragraph.vr`）。裸写的 `Span` 是完全不同的类型——即 `core.meta` 的宏卫生 span——在此处不能作为简写使用。

```verum
mount core.term.style.text_builder.*;

bold(t: Text) -> TextSpan
italic(t: Text) -> TextSpan
dim(t: Text) -> TextSpan
underlined(t: Text) -> TextSpan
crossed_out(t: Text) -> TextSpan
reversed(t: Text) -> TextSpan

fg(t: Text, c: Color) -> TextSpan       bg(t: Text, c: Color) -> TextSpan
red(t: Text) -> TextSpan    green(t: Text) -> TextSpan    blue(t: Text) -> TextSpan
yellow(t: Text) -> TextSpan cyan(t: Text) -> TextSpan     magenta(t: Text) -> TextSpan
white(t: Text) -> TextSpan  grey(t: Text) -> TextSpan
```

:::note{title="解释器样式对照项"}
已记录的对照项用于区分修饰符变更、前景色变更以及无样式的原始片段：

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

如果某个辅助函数在解析后未产生任何效果，三者将会得到完全相同的样式。`bold` 精确设置 `Modifier.BOLD` 而不设置颜色，`green` 设置颜色而不设置修饰符，`raw` 两者皆不设置。
:::

## 颜色工具函数 {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // 解析失败时 panic
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
