---
sidebar_position: 2
title: "Kiểu dáng & chủ đề"
description: "Màu sắc, thuộc tính bổ trợ, chủ đề và giảm mẫu theo nhận thức thị giác cho terminal 16 màu."
locale: "vi"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "9e9f2bf835d7c00d"
slug: "/vi/docs/stdlib/term/guides/styling-theming"
status: unverified
status_detail: "Hướng dẫn về core.term.style; core-tests/term/style/color chỉ có độ bao phủ hồi quy, trong khi các bộ kiểm thử modifier, theme và profile vẫn chưa được xác minh."
---

# Kiểu dáng & chủ đề {#styling-themes}

Mọi điểm ảnh hiển thị trong một TUI Verum đều mang một `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` có nghĩa là "sử dụng kiểu dáng của ô xung quanh". Điều này giúp các
widget kế thừa một cách tự nhiên và cho phép đường viền `Block` dùng một kiểu
dáng trong khi vùng bên trong dùng một kiểu dáng khác.

## Màu sắc {#colors}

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

### Phân tích mã hex {#parsing-hex}

```verum
// from_hex trả về Maybe<Rgb>, vì vậy hãy unwrap hoặc match — nó không phải Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // tường minh
style.fg(hex("1e90ff"))                            // hàm rút gọn trong prelude
```

### Dải chuyển màu {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Rgb>, 8 điểm cách đều nhau
```

## Thuộc tính bổ trợ {#modifiers}

Tập bit của các thuộc tính terminal:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| hai cách viết | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | cách viết rút gọn |
| `Style.new().bold().underlined()` | không có dạng nào khác: `add_modifier` là một TRƯỜNG của `Style`, không phải phương thức |

`add_modifier` chỉ định những gì cần bật, `sub_modifier` chỉ định những gì cần
tắt một cách tường minh khi gộp với kiểu dáng bao quanh — hữu ích khi tạm thời
bỏ in đậm bên trong một khối vốn đã được in đậm.

## Giảm mẫu theo nhận thức thị giác {#perceptual-downsampling}

`TermCapabilities.color_profile` được phát hiện một lần khi khởi động. Bất kỳ
màu nào bạn yêu cầu — kể cả RGB 24-bit — đều được `adapt_color` hạ xuống hồ sơ
màu đó:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Khớp bảng màu gần nhất"]
    N --> Out["Base16 / Ansi256 / truyền thẳng"]
```

Bước CIELAB rất quan trọng vì khoảng cách Euclid trong không gian RGB cho kết
quả tra cứu màu sai lệch đáng kể đối với các đầu vào rất tối hoặc rất bão hòa
(hai màu giống hệt nhau về mặt thị giác có thể cách xa nhau trong RGB; hai màu
khác nhau có thể lại gần nhau). CIELAB được thiết kế để đồng nhất xấp xỉ theo
nhận thức thị giác.

:::caution{title="Không thể ép buộc hồ sơ màu"}

Không có `set_color_profile`. `Terminal` cố định
`color_profile: ColorProfile.TrueColor` khi được khởi tạo
(`core/term/render/frame.vr:81`) và chỉ cung cấp một GETTER —
`t.color_profile() -> ColorProfile` tại dòng :154. Do đó một chương trình có thể
hỏi mình đang kết xuất dưới hồ sơ màu nào, nhưng không thể tự chọn hồ sơ.

Khi phát triển/kiểm thử, hãy hạ cấp tại nơi sử dụng: đọc `t.color_profile()` và
tự chọn bảng màu của bạn từ đó, hoặc kết xuất thông qua một `Style` mà bạn xây
dựng cho độ sâu màu mục tiêu. Hiện tại chưa hỗ trợ ép terminal chuyển sang
Base16.

:::

## Chủ đề {#themes}

Một `Theme` gán màu sắc cho các vai trò ngữ nghĩa:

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

Có hai chủ đề tích hợp sẵn: `Theme.dark()` và `Theme.light()`. Một ứng dụng
điển hình chuyển đổi qua lại giữa chúng:

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.theme = if self.theme == Theme.dark() { Theme.light() } else { Theme.dark() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(Style.new().fg(t.border).bg(t.surface))
        .render(f.size(), f.buffer);
}
```

Để tạo chủ đề của riêng bạn:

```verum
let corporate = Theme {
    surface: Color.TrueColor(Rgb.new(18, 18, 24)),
    primary: Color.TrueColor(Rgb.new(230, 230, 240)),
    accent:  hex("00b4d8"),
    ..Theme.dark()
};
```

## DSL trình tạo văn bản {#the-text-builder-dsl}

Đối với các đoạn văn bản có kiểu dáng nội tuyến, hãy bỏ qua mã soạn sẵn
`Line.styled(...)`:

Hàm tạo là `Line.from(spans)` — không có `Line.new` — và kiểu của đoạn văn bản
là `TextSpan`, không phải `Span`.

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

Các hàm trợ giúp `bold` / `green` / `italic` trả về các giá trị `TextSpan` ở
Tầng 0. Trang [DSL trình tạo văn bản](/vi/docs/stdlib/term/reference/api-style)
ghi lại các quy tắc đối với thuộc tính bổ trợ và màu chữ kết quả của chúng.

## Siêu liên kết {#hyperlinks}

```verum
style.hyperlink("https://verum-lang.org")
```

Sử dụng OSC 8 ở tầng dưới. Các terminal không hỗ trợ OSC 8 sẽ bỏ qua nó và kết
xuất văn bản nguyên vẹn.
