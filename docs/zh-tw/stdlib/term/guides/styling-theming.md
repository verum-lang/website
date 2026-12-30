---
sidebar_position: 2
title: 樣式與佈景主題
description: 色彩、修飾符、佈景主題，以及針對 16 色終端機的感知降採樣。
locale: "zh-tw"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/zh-tw/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "core.term.style 的使用指南；core-tests/term/style/color 已於直譯器下通過（partial），而 modifier、theme 與 profile 測試套件以及原生 AOT 一致性需另行驗證。"
---

# 樣式與佈景主題 {#styling-themes}

Verum TUI 中的每個可見像素都帶有一個 `Style`：

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` 代表「使用周圍儲存格的樣式」。這讓小工具可以優雅地繼承樣式，並允許 `Block` 邊框使用一種樣式，而內部區域使用另一種樣式。

## 快速開始 {#quick-start}

使用 `Rgb.from_hex` 解析 24 位元十六進位色碼，並建立帶樣式的屬性值：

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

## 色彩 {#colors}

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

### 解析十六進位色碼 {#parsing-hex}

```verum
// from_hex 回傳 Maybe<Rgb>，因此請進行 unwrap 或模式比對 — 它不是 Result。
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // 明確寫法
style.fg(hex("1e90ff"))                            // prelude 捷徑
```

### 漸層 {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>，均勻分佈的 8 個色階
```

## 修飾符 {#modifiers}

終端機屬性的位元集合（Bitset）：

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| 兩種寫法 | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | 簡寫鏈式呼叫 |
| `Style.new().bold().underlined()` | 沒有其他形式：`add_modifier` 是 `Style` 的欄位（FIELD），而非方法 |

`add_modifier` 指定要開啟的屬性，`sub_modifier` 則指定在與環境樣式合併時要明確關閉的屬性——在已套用粗體的區塊中暫時取消粗體時特別實用。

## 感知降採樣 {#perceptual-downsampling}

終端機的 `ColorProfile` 會在啟動時從 `TermCapabilities` 偵測一次，並透過 `Terminal.color_profile()` 公開。您所請求的任何色彩——即使是 24-bit RGB——都會由 `adapt_color` 降階至該色彩設定檔：

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["最接近的調色盤匹配"]
    N --> Out["Base16 / Ansi256 / 直接透傳"]
```

CIELAB 步驟之所以重要，是因為在非常暗或高飽和度的輸入下，RGB 歐幾里得距離會得出令人尷尬的錯誤色彩查找結果（視覺上完全相同的兩種顏色在 RGB 空間可能相距甚遠，而兩種不同的顏色反而可能很接近）。CIELAB 的設計目標即是達到近似的感知均勻性。

:::caution{title="無法強制指定色彩設定檔"}

`Terminal.new()` 會從 `detect_capabilities(...)`（`core/term/render/frame.vr`）自動偵測 `color_profile`，且僅公開讀取方法（getter）——`t.color_profile() -> ColorProfile`。系統中沒有 `set_color_profile` 設定函式，因此程式可以檢視偵測到哪種設定檔，但無法在 `Terminal` 執行個體上覆寫它。

若要進行開發或測試，請在使用點進行降階：讀取 `t.color_profile()` 並據此挑選自己的調色盤，或是透過針對目標色深建構的 `Style` 來算繪。目前尚未提供強制將終端機切換至 Base16 的功能。

:::

## 佈景主題 {#themes}

`Theme` 將色彩指派給語意角色：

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

內建兩種佈景主題：`Theme.dark()` 與 `Theme.light()`。`Theme` 上的所有 20 個角色欄位皆為私有的，且 `Theme` 並未實作 `PartialEq`——請在您的模型中追蹤目前的極性（明暗狀態），並透過 `t.role(&name) -> Maybe<Style>` 讀取角色樣式：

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

由於 `Theme` 的角色欄位皆為私有的（目前尚未公開結構字面值建構子或 wither 方法），請使用 `Color.TrueColor(Rgb.new(...))` 建立您自己的 `Style` 值記錄型別來建構自訂調色盤：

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

## 文字建構器 DSL {#the-text-builder-dsl}

針對行內樣式區段，可省去撰寫 `Line.styled(...)` 的樣板程式碼：

建構子為 `Line.from(spans)`——並沒有 `Line.new`——且區段型別為 `TextSpan`，而非 `Span`。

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

`bold` / `green` / `italic` 輔助函式會回傳 Tier 0 的 `TextSpan` 值。[文字建構器 DSL](/zh-tw/docs/stdlib/term/reference/api-style) 頁面記錄了其產生的修飾符與前景色彩的檢查方式。

## 超連結 {#hyperlinks}

超連結透過 `TextSpan.hyperlink(uri)`（`core.term.style.hyperlink`）附加至 `TextSpan` 值，並回傳一個 `HyperlinkSpan`：

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

底層使用 OSC 8 序列。不支援 OSC 8 的終端機將會忽略該序列並原封不動地算繪文字。
