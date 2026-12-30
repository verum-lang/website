---
sidebar_position: 4
title: "Tham chiếu API — kiểu dáng"
description: "Các kiểu màu sắc và kiểu dáng: Color, Rgb, Hsl, Style, Modifier, Theme và ColorProfile."
locale: "vi"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/vi/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color vượt qua dưới trình thông dịch (partial); các bộ kiểm thử modifier, theme, profile và tính tương đương AOT gốc cần xác thực riêng biệt."
---

# Tham chiếu API — kiểu dáng & màu sắc {#api-reference-style-color}

Tất cả các kiểu đều nằm trong `core.term.style`. Tài liệu hướng dẫn chi tiết:
[kiểu dáng & chủ đề](../guides/styling-theming.md).

## Bắt đầu nhanh {#quick-start}

Phân tích mã màu hex, chuyển đổi qua lại giữa RGB và HSL, tính độ chói cảm nhận và tạo dải chuyển sắc:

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
    | FromHsl(Hsl);             // chuyển đổi sang Rgb khi kết xuất
```

Mười sáu màu ANSI là các **biến thể**, không phải chỉ số `Base16(Int)` —
`Color.DarkRed` là một hàm tạo, không phải hằng số đại diện cho một chỉ số.
Cũng không có nhánh `Lab` nào: `Lab` là một kiểu riêng biệt được truy cập thông
qua `Rgb.to_lab()` cho các phép tính theo nhận thức thị giác, không bao giờ là
màu được yêu cầu terminal kết xuất trực tiếp.

| Màu ANSI chuẩn | Biến thể sáng / nhạt |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Các phương thức của `Rgb` và `Hsl` {#rgb-and-hsl-methods}

| Kiểu | Phương thức | Chữ ký |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` hoặc `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` trong `[0, 360)`, `s`/`l` trong `[0, 1]`) |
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

Bề mặt API:

```text
Style.DEFAULT                                  // tất cả là None / rỗng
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
    .patch(other: Style) -> Style              // gộp; `other` thắng
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` cài đặt `PartialEq`, `Eq` và `Default`. Siêu liên kết OSC 8 được gắn vào `TextSpan` thông qua `core.term.style.hyperlink`,
không gắn vào `Style`; xem mục [Siêu liên kết](#hyperlinks) bên dưới.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` cài đặt `PartialEq` và `Eq`. Các hằng số: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Phương thức | Chữ ký |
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
// Mọi vai trò đều là một `Style` đầy đủ, không phải `Color`: một vai trò mang
// cùng lúc màu chữ, màu nền, màu gạch chân và các thuộc tính bổ trợ, nhờ vậy một
// chủ đề có thể diễn đạt "chữ mờ là màu xám nhạt in nghiêng" chỉ trong một trường.
public type Theme is {
    // Bề mặt
    surface: Style, surface_dim: Style, on_surface: Style,
    // Tương tác
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Ngữ nghĩa
    error: Style, warning: Style, success: Style, info: Style,
    // Đường viền
    border: Style, border_focused: Style, divider: Style,
    // Nhấn mạnh văn bản
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Vùng chọn
    selection: Style, cursor: Style,
};
```

Không có `surface_alt`, `muted` hay `accent`. Các tên gần nhất là
`surface_dim`, `text_muted` và `primary`, còn các vai trò `on_*` quy định nội
dung vẽ TRÊN một nền có màu — một sự ghép cặp mà bảng màu ba tên không thể
diễn tả được.

| Phương thức | Chữ ký |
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

`adapt_color` sử dụng khoảng cách nhận thức CIELAB để tìm màu biểu diễn được
gần nhất trong hồ sơ mục tiêu — lựa chọn phù hợp cho dự phòng 16 màu trên các
đầu vào vốn là truecolor. `core.term.style.profile` (và `core.term.style`) cũng
xuất các hàm trợ giúp `Rgb` độc lập: `darken`, `lighten`, `lerp_color`, và
`gradient`.

## DSL trình tạo văn bản {#text-builder-dsl}

Kiểu của đoạn văn bản là **`TextSpan`** (`core/term/widget/paragraph.vr`). Một
`Span` trần là một kiểu hoàn toàn khác — span vệ sinh macro của `core.meta` —
và viết nó ở đây không phải là cách viết rút gọn.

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

:::note{title="Kiểm tra kiểu dáng của đoạn văn bản"}
`Style` và `Modifier` giữ các trường của chúng ở chế độ riêng tư. Kiểm tra
kiểu dáng đã phân giải của một đoạn văn bản thông qua các phương thức truy vấn
công khai `has_modifier` và `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` thiết lập `Modifier.BOLD` mà không có màu chữ, `green` thiết lập màu
chữ mà không có thuộc tính bổ trợ, và `TextSpan.raw` không thiết lập cái nào.
:::

## Tiện ích màu sắc {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` chấp nhận `"#RRGGBB"` hoặc `"RRGGBB"` và dự phòng về `Color.White` khi
đầu vào không hợp lệ (hàm không panic). `hex_gradient` mặc định các chuỗi đầu
cuối không hợp lệ về màu trắng và trả về `List<Color>`.

## Siêu liên kết {#hyperlinks}

`core.term.style.hyperlink` cung cấp các siêu liên kết terminal OSC 8 và mở rộng
`TextSpan` với `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` xác thực `uri` bằng `is_safe_uri_for_osc` và trả về
`IoErrorKind.InvalidInput` nếu nó chứa bất kỳ byte điều khiển C0 (`< 0x20`)
hoặc DEL (`0x7F`) nào, ngăn chặn việc kết thúc sớm chuỗi OSC 8.
