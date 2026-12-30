---
sidebar_position: 4
title: "API 参考 —— 样式"
description: "涵盖 Color、Rgb、Hsl、Style、Modifier、Theme 与 ColorProfile。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/zh/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color 已在解释器下通过（partial）；modifier、theme、profile 套件以及原生 AOT 对等性需要单独验证。"
---

# API 参考 —— 样式与颜色 {#api-reference-style-color}

所有类型均位于 `core.term.style`。引导式详解请参阅 [样式与主题](../guides/styling-theming.md)。

## 快速开始 {#quick-start}

解析十六进制颜色、在 RGB 与 HSL 之间转换、计算感知亮度并构建颜色渐变：

```verum
mount core.term.style.{Color, Hsl, Rgb};

fn main() {
    let brand = Rgb.from_hex(&"#1e88e5").unwrap();
    let hsl: Hsl = brand.to_hsl();
    let back = hsl.to_rgb();
    let grad = Rgb.gradient(brand, Rgb.new(255_u8, 255_u8, 255_u8), 4);
    let _c = Color.TrueColor(back);
    assert_eq(grad.len(), 4);
    assert(brand.luminance() > 0.0);
    print(f"term style ok: ansi256={brand.to_ansi256()}, steps={grad.len()}\n");
}
```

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

| 标准 ANSI 颜色 | 亮色变体 |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### `Rgb` 与 `Hsl` 方法 {#rgb-and-hsl-methods}

| 类型 | 方法 | 签名 |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`（`"#RRGGBB"` 或 `"RRGGBB"`） |
| `Rgb` | `to_lab` | `fn to_lab(&self) -> Lab` |
| `Rgb` | `to_hsl` | `fn to_hsl(&self) -> Hsl` |
| `Rgb` | `lighten` | `fn lighten(&self, factor: Float) -> Rgb` |
| `Rgb` | `darken` | `fn darken(&self, factor: Float) -> Rgb` |
| `Rgb` | `lerp` | `fn lerp(&self, other: &Rgb, t: Float) -> Rgb` |
| `Rgb` | `gradient` | `Rgb.gradient(from: Rgb, to: Rgb, steps: Int) -> List<Rgb>` |
| `Rgb` | `perceptual_distance` | `fn perceptual_distance(&self, other: &Rgb) -> Float` |
| `Rgb` | `to_ansi256` | `fn to_ansi256(&self) -> Int` |
| `Rgb` | `to_base16` | `fn to_base16(&self) -> Color` |
| `Rgb` | `luminance` | `fn luminance(&self) -> Float` |
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl`（`h` 取值 `[0, 360)`，`s`/`l` 取值 `[0, 1]`） |
| `Hsl` | `to_rgb` | `fn to_rgb(&self) -> Rgb` |
| `Hsl` | `from_rgb` | `Hsl.from_rgb(rgb: &Rgb) -> Hsl` |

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
Style.DEFAULT                                  // 全部为 None / 空
Style.new() -> Style
Style.reset() -> Style                         // fg/bg/underline_color = Some(Color.Reset)
    .fg(color: Color) -> Style
    .bg(color: Color) -> Style
    .underline_color(color: Color) -> Style
    .bold()            .dim()          .italic()
    .underlined()      .slow_blink()   .rapid_blink()
    .reversed()        .hidden()       .crossed_out()
    .overlined()       .double_underlined() .curly_underlined()
    .not_bold()        .not_dim()      .not_italic()    .not_underlined()
    .patch(other: Style) -> Style              // 合并；`other` 优先
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` 实现了 `PartialEq`、`Eq` 和 `Default`。OSC 8 超链接通过 `core.term.style.hyperlink` 附加在 `TextSpan` 上，而非 `Style` 上；请参阅下方的[超链接](#hyperlinks)。

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` 实现了 `PartialEq` 和 `Eq`。常量：`Modifier.NONE`、`Modifier.BOLD`、`Modifier.DIM`、`Modifier.ITALIC`、`Modifier.UNDERLINED`、`Modifier.SLOW_BLINK`、`Modifier.RAPID_BLINK`、`Modifier.REVERSED`、`Modifier.HIDDEN`、`Modifier.CROSSED_OUT`、`Modifier.OVERLINED`、`Modifier.DOUBLE_UNDERLINED`、`Modifier.CURLY_UNDERLINED`。

| 方法 | 签名 |
| --- | --- |
| `new` | `Modifier.new() -> Modifier` |
| `union` | `fn union(self, other: Modifier) -> Modifier` |
| `intersection` | `fn intersection(self, other: Modifier) -> Modifier` |
| `difference` | `fn difference(self, other: Modifier) -> Modifier` |
| `symmetric_difference` | `fn symmetric_difference(self, other: Modifier) -> Modifier` |
| `insert` | `fn insert(self, other: Modifier) -> Modifier` |
| `remove` | `fn remove(self, other: Modifier) -> Modifier` |
| `contains` | `fn contains(&self, flag: Modifier) -> Bool` |
| `is_empty` | `fn is_empty(&self) -> Bool` |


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

| 方法 | 签名 |
| --- | --- |
| `dark` | `Theme.dark() -> Theme` |
| `light` | `Theme.light() -> Theme` |
| `auto_detect` | `Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme` |
| `role` | `fn role(&self, name: &Text) -> Style` |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(color: Color, profile: ColorProfile) -> Color;
```

`adapt_color` 使用 CIELAB 感知色彩距离在目标配置中查找最接近的可表示颜色——这是将原本为真彩色的输入回退到 16 色终端时的正确选择。`core.term.style.profile`（以及 `core.term.style`）还导出了独立的 `Rgb` 辅助函数：`darken`、`lighten`、`lerp_color` 和 `gradient`。

## 文本构建器 DSL {#text-builder-dsl}

文本片段类型是 **`TextSpan`**（`core/term/widget/paragraph.vr`）。裸写的 `Span` 是完全不同的类型——即 `core.meta` 的宏卫生 span——在此处不能作为简写使用。

```verum
mount core.term.style.text_builder.*;

public fn bold(text: Text) -> TextSpan;
public fn italic(text: Text) -> TextSpan;
public fn dim(text: Text) -> TextSpan;
public fn underlined(text: Text) -> TextSpan;
public fn crossed_out(text: Text) -> TextSpan;
public fn reversed(text: Text) -> TextSpan;

public fn fg(text: Text, color: Color) -> TextSpan;
public fn bg(text: Text, color: Color) -> TextSpan;
public fn red(text: Text) -> TextSpan;
public fn green(text: Text) -> TextSpan;
public fn blue(text: Text) -> TextSpan;
public fn yellow(text: Text) -> TextSpan;
public fn cyan(text: Text) -> TextSpan;
public fn magenta(text: Text) -> TextSpan;
public fn white(text: Text) -> TextSpan;
public fn grey(text: Text) -> TextSpan;
```

:::note{title="检查文本片段样式"}
`Style` 和 `Modifier` 的字段为私有字段。请通过公开查询方法 `has_modifier` 和 `has_fg` 检查片段解析后的样式：

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` 仅设置 `Modifier.BOLD` 而不设置前景色，`green` 仅设置前景色而不设置修饰符，`TextSpan.raw` 两者皆不设置。
:::

## 颜色工具函数 {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` 接受 `"#RRGGBB"` 或 `"RRGGBB"`，遇到无效输入时回退为 `Color.White`（不会 panic）。`hex_gradient` 会将无效的端点字符串默认视为白色，并返回 `List<Color>`。

## 超链接 {#hyperlinks}

`core.term.style.hyperlink` 提供 OSC 8 终端超链接，并为 `TextSpan` 扩展了 `fn hyperlink(self, uri: Text) -> HyperlinkSpan`：

```verum
public type HyperlinkSpan is {
    span: TextSpan,
    uri: Text,
};

public fn is_safe_uri_for_osc(uri: &Text) -> Bool;
public fn write_hyperlink(
    writer: &mut (dyn EscapeWriter),
    uri: &Text,
    text: &Text,
) -> IoResult<()>;
```

`write_hyperlink` 会使用 `is_safe_uri_for_osc` 校验 `uri`；若其中包含任何 C0 控制字节（`< 0x20`）或 DEL（`0x7F`），则返回 `IoErrorKind.InvalidInput`，以防止 OSC 8 序列被提前终止。
