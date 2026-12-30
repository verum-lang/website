---
sidebar_position: 4
title: API 參考 — 樣式
description: "樣式與色彩 API 參考：Color、Rgb、Hsl、Style、Modifier、Theme、ColorProfile。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/zh-tw/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color 已於直譯器下通過（partial）；modifier、theme 與 profile 測試套件以及原生 AOT 一致性需另行驗證。"
---

# API 參考 — 樣式與色彩 {#api-reference-style-color}

所有型別皆位於 `core.term.style`。引導式說明請參閱[樣式與佈景主題](../guides/styling-theming.md)。

## 快速開始 {#quick-start}

剖析十六進位色彩、在 RGB 與 HSL 之間轉換、計算感知亮度，並建立色彩漸層：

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
    | FromHsl(Hsl);             // 在算繪時轉換為 Rgb
```

這十六種 ANSI 色彩是**變體**，而非 `Base16(Int)` 索引——`Color.DarkRed` 是一個建構子，而不是代表索引的常數。這裡也沒有 `Lab` 分支：`Lab` 是透過 `Rgb.to_lab()` 取得的獨立型別，專門用於感知運算，絕非要求終端機直接算繪的色彩。

| 標準 ANSI 色彩 | 亮色 / 淺色變體 |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### `Rgb` 與 `Hsl` 方法 {#rgb-and-hsl-methods}

| 型別 | 方法 | 簽章 |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl`（`h` 位於 `[0, 360)`，`s`/`l` 位於 `[0, 1]`） |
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

公開介面：

```text
Style.DEFAULT                                  // 皆為 None / 空值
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
    .patch(other: Style) -> Style              // 合併；以 `other` 為主
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` 實作了 `PartialEq`、`Eq` 與 `Default`。OSC 8 超連結是透過 `core.term.style.hyperlink` 附加到 `TextSpan`，而非附加到 `Style`；請參閱下方的[超連結](#hyperlinks)。

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` 實作了 `PartialEq` 與 `Eq`。常數：`Modifier.NONE`、`Modifier.BOLD`、`Modifier.DIM`、`Modifier.ITALIC`、`Modifier.UNDERLINED`、`Modifier.SLOW_BLINK`、`Modifier.RAPID_BLINK`、`Modifier.REVERSED`、`Modifier.HIDDEN`、`Modifier.CROSSED_OUT`、`Modifier.OVERLINED`、`Modifier.DOUBLE_UNDERLINED`、`Modifier.CURLY_UNDERLINED`。

| 方法 | 簽章 |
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
// 每個角色都是一個完整的 `Style`，而非單純的 `Color`：一個角色會同時攜帶
// 前景、背景、底線色彩與修飾符，因此佈景主題可以在單一欄位中表達
// 「次要文字為暗灰色斜體」。
public type Theme is {
    // 表面 (Surfaces)
    surface: Style, surface_dim: Style, on_surface: Style,
    // 互動元件 (Interactive)
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // 語意 (Semantic)
    error: Style, warning: Style, success: Style, info: Style,
    // 邊框 (Borders)
    border: Style, border_focused: Style, divider: Style,
    // 文字強調 (Text emphasis)
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // 選取 (Selection)
    selection: Style, cursor: Style,
};
```

此處沒有 `surface_alt`、`muted` 或 `accent`。最接近的名稱分別是 `surface_dim`、`text_muted` 與 `primary`，而 `on_*` 角色則定義了在彩色背景**之上**應繪製什麼樣式——這是僅靠三種名稱的調色盤所無法表達的配對關係。

| 方法 | 簽章 |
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

`adapt_color` 使用 CIELAB 感知距離，在目標設定檔中尋找最接近的可表示色彩——對於原本使用真彩色（TrueColor）輸入但需後備降階至 16 色的情境來說，這是正確的選擇。`core.term.style.profile`（以及 `core.term.style`）也匯出了獨立的 `Rgb` 輔助函式：`darken`、`lighten`、`lerp_color` 與 `gradient`。

## 文字建構器 DSL {#text-builder-dsl}

區段型別為 **`TextSpan`**（`core/term/widget/paragraph.vr`）。單純的 `Span` 是完全不同的型別——它是 `core.meta` 的巨集衛生（macro-hygiene）區段——在此處寫成 `Span` 並非簡寫。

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

:::note{title="檢查區段樣式"}
`Style` 與 `Modifier` 的欄位皆為私有。請透過公開查詢方法 `has_modifier` 與 `has_fg` 檢查區段的解析樣式：

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` 設定了 `Modifier.BOLD` 而無前景色彩，`green` 設定了前景色彩而無修飾符，而 `TextSpan.raw` 兩者皆未設定。
:::

## 色彩公用程式 {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` 接受 `"#RRGGBB"` 或 `"RRGGBB"`，並在無效輸入時後備回傳 `Color.White`（不會觸發 panic）。`hex_gradient` 會將無效的端點字串預設為白色，並回傳 `List<Color>`。

## 超連結 {#hyperlinks}

`core.term.style.hyperlink` 提供 OSC 8 終端機超連結，並為 `TextSpan` 擴充了 `fn hyperlink(self, uri: Text) -> HyperlinkSpan` 方法：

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

`write_hyperlink` 會使用 `is_safe_uri_for_osc` 驗證 `uri`，若其中包含任何 C0 控制位元組（`< 0x20`）或 DEL（`0x7F`），便會回傳 `IoErrorKind.InvalidInput`，以防止 OSC 8 序列提前終止。
