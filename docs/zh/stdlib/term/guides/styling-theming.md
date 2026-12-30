---
sidebar_position: 2
title: "样式与主题"
description: "颜色、修饰符、主题，以及面向 16 色终端的感知降采样。"
locale: "zh"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/zh/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "core.term.style 使用指南；core-tests/term/style/color 已在解释器下通过（partial），而 modifier、theme、profile 套件以及原生 AOT 对等性需要单独验证。"
---

# 样式与主题 {#styling-themes}

Verum TUI 中的每一个可见单元格都携带一个 `Style`：

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` 表示“沿用周围单元格的样式”。这使得小部件能够自然继承外层样式，也让 `Block` 的边框可以使用一种样式，而内部区域使用另一种样式。

## 快速开始 {#quick-start}

使用 `Rgb.from_hex` 解析 24 位十六进制颜色，并构建带修饰属性的样式值：

```verum
mount core.term.style.{Color, Rgb, Style};

fn main() {
    let rgb = Rgb.from_hex(&"#1e90ff").unwrap();
    let style = Style.new().bold().italic().fg(Color.TrueColor(rgb));
    assert_eq(rgb.r, 30);
    assert_eq(rgb.g, 144);
    assert_eq(rgb.b, 255);
    let _s = style;
    print(f"term style ok: rgb({rgb.r},{rgb.g},{rgb.b})");
}
```

## 颜色 {#colors}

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
    | FromHsl(Hsl);             // 渲染时转换为 Rgb
```

十六种 ANSI 颜色是**变体**，而不是 `Base16(Int)` 索引——`Color.DarkRed` 是一个构造器，而非代表索引号的常量。同时也不存在 `Lab` 分支：`Lab` 是一个通过 `Rgb.to_lab()` 获得的独立类型，用于感知色彩空间计算，绝不会作为终端直接渲染的颜色传入。

### 解析十六进制颜色 {#parsing-hex}

```verum
// from_hex 返回 Maybe<Rgb>，因此请使用 unwrap 或模式匹配——它不是 Result。
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // 显式写法
style.fg(hex("1e90ff"))                                // prelude 快捷函数
```

### 渐变色 {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>，均匀分布的 8 个色阶
```

## 修饰符 {#modifiers}

终端属性位掩码集合：

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| 两种写法 | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | 链式简写 |
| `Style.new().bold().underlined()` | 不存在其他形式：`add_modifier` 是 `Style` 的字段（FIELD），而非方法 |

`add_modifier` 指定要开启的属性，而 `sub_modifier` 指定在与环境样式合并时要显式关闭的属性——例如在已经加粗的区块内部临时取消粗体时非常有用。

## 感知降采样 {#perceptual-downsampling}

终端的 `ColorProfile` 会在启动时根据 `TermCapabilities` 检测一次，并通过 `Terminal.color_profile()` 对外暴露。你指定的任何颜色——即便是 24 位 RGB——都会由 `adapt_color` 降采样至该色彩配置：

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["最近调色板匹配"]
    N --> Out["Base16 / Ansi256 / 直通"]
```

CIELAB 转换步骤十分重要，因为对于极暗或高饱和度的输入，RGB 欧氏距离会给出明显失真的颜色匹配（视觉上几乎相同的两种颜色在 RGB 空间可能相距甚远，而两种截然不同的颜色在 RGB 空间反而很近）。CIELAB 的设计目标正是近似感知均匀性。

:::caution{title="无法强制指定色彩配置"}

`Terminal.new()` 会通过 `detect_capabilities(...)`（`core/term/render/frame.vr`）自动检测 `color_profile`，并且仅暴露了一个只读访问器（getter）——`t.color_profile() -> ColorProfile`。不存在 `set_color_profile` 设置器，因此程序只能查询检测到的色彩配置，而无法在 `Terminal` 实例上覆盖它。

在开发或测试降级效果时，请在消费端自行处理降级：读取 `t.color_profile()` 并据此挑选自己的调色板，或使用针对目标色深构建的 `Style` 进行渲染。目前尚不支持强制终端进入 Base16 模式。

:::

## 主题 {#themes}

`Theme` 为语义角色分配颜色：

```verum
// 每个角色都是完整的 `Style`，而非单纯的 `Color`：一个角色可以同时携带
// 前景色、背景色、下划线颜色及修饰符，从而让主题能用单个字段表达
// “静默文本为暗灰斜体”。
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

这里没有 `surface_alt`、`muted` 或 `accent`。最接近的名称分别是 `surface_dim`、`text_muted` 与 `primary`，而 `on_*` 角色则用于规定在彩色背景*之上*应如何绘制内容——这种搭配是三名调色板无法表达的。

内置了两套主题：`Theme.dark()` 与 `Theme.light()`。`Theme` 上的全部 20 个角色字段均为私有，且 `Theme` 未实现 `PartialEq`——请在模型中跟踪当前亮暗极性，并通过 `t.role(&name) -> Maybe<Style>` 查询角色样式：

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.is_dark = !self.is_dark;
            self.theme = if self.is_dark { Theme.dark() } else { Theme.light() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    let surface = t.role(&"surface").unwrap_or(Style.new());
    let border = t.role(&"border").unwrap_or(Style.new());
    let block = Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(surface)
        .border_style(border);
    f.render_widget(&block, f.size());
}
```

由于 `Theme` 的角色字段为私有（目前尚未暴露公开的结构体字面量构造器或 `with_*` 构造器），请使用 `Color.TrueColor(Rgb.new(...))` 将自定义调色板构建为你自己的 `Style` 记录类型：

```verum
type BrandPalette is {
    public surface: Style,
    public primary: Style,
    public text: Style,
};

let corporate = BrandPalette {
    surface: Style.new().bg(Color.TrueColor(Rgb.new(18, 18, 24))),
    primary: Style.new().fg(Color.TrueColor(Rgb.new(0, 180, 216))),
    text:    Style.new().fg(Color.TrueColor(Rgb.new(230, 230, 240))),
};
```

## 文本构建器 DSL {#the-text-builder-dsl}

对于行内带样式的文本片段，可以省去编写 `Line.styled(...)` 的样板代码：

构造函数是 `Line.from(spans)`——不存在 `Line.new`——且片段类型为 `TextSpan`，而非 `Span`。

```verum
mount core.term.style.text_builder.*;
mount core.term.widget.paragraph.{Line, TextSpan};

let line = Line.from([
    bold("Status: "),
    green("online"),
    TextSpan.raw(" ("),
    italic("3 peers"),
    TextSpan.raw(")"),
]);
```

`bold` / `green` / `italic` 等辅助函数返回 Tier 0 下的 `TextSpan` 值。[文本构建器 DSL](/zh/docs/stdlib/term/reference/api-style) 中记录了它们所生成的修饰符和前景色控制项。

## 超链接 {#hyperlinks}

超链接通过 `TextSpan.hyperlink(uri)`（`core.term.style.hyperlink`）附加到 `TextSpan` 值上，返回一个 `HyperlinkSpan`：

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

底层使用 OSC 8 转义序列。不支持 OSC 8 的终端会忽略它并原样渲染文本。
