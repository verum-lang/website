---
sidebar_position: 6
title: "Tham chiếu API — terminal thô"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, bảng tạm."
locale: "vi"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/vi/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities đã complete và core-tests/term/raw/{clipboard, cursor, escape, mod} có độ bao phủ trình thông dịch ở mức partial; các backend TTY POSIX/Windows trực tiếp và tính tương đương AOT native được theo dõi riêng."
---

# Tham chiếu API — terminal thô {#api-reference-raw-terminal}

Tất cả các kiểu đều nằm trong `core.term.raw`. Đây là tầng thấp nhất: nếu bạn
cần các bảo đảm của khung làm việc (khôi phục khi thoát, Mode 2026, phát hiện
khả năng hỗ trợ) nhưng không cần vòng lặp Elm của nó, đây chính là cấp độ
dành cho bạn.

## Khởi động nhanh {#quick-start}

Khởi tạo các giá trị `TerminalSize`, `CursorShape`, `ClearMode` và `ColorSupportLevel` từ `core.term.raw`:

```verum
mount core.term.raw.{ClearMode, CursorShape, TerminalSize};
mount core.term.raw.capabilities.ColorSupportLevel;

fn main() {
    let size = TerminalSize {
        columns: 120,
        rows: 40,
        pixel_width: Maybe.None,
        pixel_height: Maybe.None,
    };
    let shape = CursorShape.SteadyBar;
    let mode = ClearMode.All;
    let color = ColorSupportLevel.TrueColor;
    assert_eq(size.columns, 120);
    assert_eq(size.rows, 40);
    assert(shape is CursorShape.SteadyBar);
    assert(mode is ClearMode.All);
    assert(color is ColorSupportLevel.TrueColor);
    print(f"term raw ok: {size.columns}x{size.rows}\n");
}
```

## `RawTerminal` {#rawterminal}

`TerminalMode` lưu giữ chế độ đã lưu được các backend terminal thô sử dụng.
Các trường của nó bị giới hạn phạm vi trong `core.term.raw`. Ứng dụng thay đổi
chế độ thông qua các phương thức của `RawTerminal`. `TerminalSize` là dữ liệu
công khai do `size()` trả về; bên gọi có thể đọc lưới ô và kích thước điểm
ảnh tùy chọn của nó.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Mỗi hình dạng là một cặp BLINKING/STEADY; cặp thứ ba là `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Một hàm thiết lập cho mỗi chế độ nhận một giá trị Bool — không có cặp
// enable_/disable_ cho bắt sự kiện chuột, dán đóng ngoặc hoặc sự kiện tiêu điểm.
public type RawTerminal is protocol extends Read + Write {
    fn enable_raw_mode(&mut self) -> IoResult<()>;
    fn disable_raw_mode(&mut self) -> IoResult<()>;
    fn enter_alternate_screen(&mut self) -> IoResult<()>;
    fn leave_alternate_screen(&mut self) -> IoResult<()>;
    fn size(&self) -> IoResult<TerminalSize>;
    fn is_tty(&self) -> Bool;
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>;
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>;
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>;
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>;
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>;
};
```

## `PosixTerminal` {#posixterminal}

```text
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>
PosixTerminal.flush(&mut self)      -> IoResult<()>
PosixTerminal.write_bytes(&mut self, data: &[Byte]) -> IoResult<Int>
PosixTerminal.write_str(&mut self, s: &Text)        -> IoResult<()>

// Triển khai giao thức: RawTerminal, EscapeWriter, Read, Write, Drop
```

Trên macOS và Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` lưu lại các thuộc tính hiện tại của đầu vào chuẩn
(`fd 0`). `PosixTerminal.from_fd(fd)` lưu lại các thuộc tính của bộ mô tả tệp
được cung cấp. Cả hai hàm tạo đều trả về lỗi I/O đối với bộ mô tả không hợp
lệ hoặc không phải terminal. `enable_raw_mode()` tắt chế độ nhập chuẩn hóa
(canonical input), phản hồi ký tự (echo), xử lý tín hiệu và hậu xử lý đầu ra
để một thao tác đọc chặn có thể trả về một byte đơn lẻ. `disable_raw_mode()`
khôi phục các thuộc tính đã lưu. Việc hủy (drop) một terminal vẫn đang bật màn
hình thay thế hoặc chế độ thô cũng cố gắng khôi phục lại. Hãy gọi tường minh
`disable_raw_mode()` khi bên gọi cần quan sát lỗi khôi phục.

Trên Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` triển khai cùng bề mặt `RawTerminal`,
`EscapeWriter`, `Read`, `Write`, và `Drop` thông qua Windows Console API với
Virtual Terminal Processing được bật.

## `EscapeWriter` {#escapewriter}

Dùng `write_sequence` cho một chuỗi điều khiển UTF-8 hoàn chỉnh. Dùng các
phương thức định kiểu cho các tham số CSI hoặc tải trọng OSC và DCS. Mỗi lần
gọi sẽ chuyển quyền sở hữu cho backend, nơi có thể đệm dữ liệu. Phương thức
kế thừa `Write.write_all` nhận một lát cắt byte được mượn.

```verum
public type EscapeWriter is protocol extends Write {
    fn write_sequence(&mut self, sequence: Text) -> IoResult<()>;
    fn write_csi(&mut self, params: List<Int>, final_byte: Byte) -> IoResult<()>;
    fn write_osc(&mut self, code: Int, data: Text) -> IoResult<()>;
    fn write_dcs(&mut self, data: Text) -> IoResult<()>;
    fn move_to(&mut self, col: Int, row: Int) -> IoResult<()>;
    fn clear(&mut self, mode: ClearMode) -> IoResult<()>;
    fn begin_sync(&mut self) -> IoResult<()>;
    fn end_sync(&mut self) -> IoResult<()>;
};
```

`core.term.raw` cũng tái xuất các hàm trợ giúp độc lập cho màn hình thay thế,
kích thước, điều khiển con trỏ và đọc bộ mô tả (`enter_alternate_screen`,
`leave_alternate_screen`, `get_terminal_size`, `save_position`,
`restore_position`, `move_to`, `move_up`, `move_down`, `move_right`,
`move_left`, `set_shape`, `query_position`, `poll_read`, `blocking_read`).

## `TermCapabilities` {#termcapabilities}

```verum
public type TermCapabilities is {
    color_profile: ColorSupportLevel,
    unicode_support: UnicodeSupport,
    mouse_protocol: MouseProtocol,
    has_alternate_screen: Bool,
    has_synchronized_output: Bool,
    has_bracketed_paste: Bool,
    has_focus_events: Bool,
    has_kitty_keyboard: Bool,
    has_kitty_graphics: Bool,
    has_sixel: Bool,
    has_iterm_images: Bool,
    has_hyperlinks: Bool,
    has_osc52_clipboard: Bool,
    has_cursor_shape: Bool,
    term_name: Text,
    term_program: Maybe<Text>,
    is_tmux: Bool,
    is_screen: Bool,
};

public type QueryRgb is {
    public r: UInt8,
    public g: UInt8,
    public b: UInt8,
};
```

```text
detect_capabilities(fd: FileDesc)    -> TermCapabilities
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // truy vấn OSC 11 có chặn, thời gian chờ 100 ms
```

`core.term.raw` tái xuất `TermCapabilities`, `ColorSupportLevel as
ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities`, và
`query_background_color` (`QueryRgb` và `ColorSupportLevel` nằm trong
`core.term.raw.capabilities` để Tầng 0 không phụ thuộc vào
`core.term.style.color.Rgb` của Tầng 2).

Được xây dựng từ các phỏng đoán trên `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`,
`$TMUX`, `$STY`, `$NO_COLOR`, `$LANG`, và danh sách các terminal đáng tin cậy đã
biết (`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`,
`ghostty`, `foot`, `contour`, `warp`, `vscode`).

## Bảng tạm (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` mã hóa base64 cho `text` và phát ra `OSC 52 ; c ; <base64> ST`.
`clipboard_get` phát ra `OSC 52 ; c ; ? ST`; phản hồi đến dưới dạng một sự
kiện đầu vào để `InputParser` phân tích. Hầu hết các terminal hiện đại đều hỗ
trợ tính năng này với quyền theo từng ứng dụng (Kitty, iTerm2, foot, WezTerm).
