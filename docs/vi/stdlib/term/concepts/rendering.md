---
sidebar_position: 4
title: Kết xuất
description: "Ô (cell), bộ đệm, diff, xuất đồng bộ — cách một khung hình trở thành byte trên terminal."
locale: "vi"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/vi/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Hướng dẫn khái niệm về core.term.render; core-tests/term/render/viewport và kết xuất widget trên Buffer ở chế độ headless vượt qua dưới trình thông dịch (partial), trong khi core-tests/term/render/{diff, graphics} vẫn chưa được xác minh."
---

# Kết xuất {#rendering}

Một `Frame` là một góc nhìn chỉ-ghi trỏ vào một `Buffer`. Một `Buffer` là một `List<RenderCell>` phẳng được đánh chỉ số theo `y * width + x` (`core.term.render` tái xuất `RenderCell` dưới tên `Cell`). Mỗi ô lưu trữ một cụm grapheme mở rộng (văn bản UTF-8) cùng với `Style` của nó.

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 extended cluster, e.g. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // second cell of a wide cluster
};
```

## Khởi động nhanh {#quick-start}

Cấp phát một `Buffer` không đầu (headless), ghi văn bản có kiểu dáng tại tọa độ ô và kiểm chứng giới hạn biên:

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

## Bộ đệm kép {#double-buffering}

`Terminal` sở hữu hai bộ đệm:

```mermaid
flowchart LR
    V[model.view] -->|ghi| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Byte terminal]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` điền dữ liệu vào `next`.
* `flush_diff` duyệt qua `prev` và `next` theo từng ô và phát ra các chuỗi thoát tối thiểu để chuyển đổi terminal thật từ `prev → next`.
* Hai bộ đệm hoán đổi cho nhau; `next` cũ trở thành `prev` mới.

Với một mô hình vẽ trực tiếp, hãy gọi `terminal.begin_frame()?` để xóa bộ đệm vẽ và cập nhật thay đổi kích thước terminal. Truyền `terminal.frame_mut()` cho hàm hiển thị, rồi gọi `terminal.present()?` để ghi các thay đổi và áp dụng vị trí con trỏ được yêu cầu. `terminal.draw(callback)` thực hiện cùng ba bước đó.

Sau `terminal.init()?`, hãy gọi `terminal.restore()` để khôi phục con trỏ, rời khỏi màn hình phụ và khôi phục các thiết lập đầu vào ban đầu. Quá trình khôi phục thử từng bước đã chiếm giữ và trả về lỗi I/O đầu tiên nếu có. Bạn có thể thử lại sau khi gặp lỗi. Gọi lặp lại sau khi đã khôi phục thành công sẽ không phát ra đầu ra nào tới terminal.

## Thuật toán diff {#diff-algorithm}

`flush_diff` có ba đường dẫn nhanh:

| Đường dẫn nhanh | Điều kiện kích hoạt | Byte phát ra |
|---|---|---|
| **Bỏ qua hàng** | Toàn bộ hàng giống nhau trong `prev` và `next` | 0 |
| **Tiến tự nhiên** | Ô tiếp theo là `(cursor_x + 1, cursor_y)` | 0 (chỉ ghi ô đó) |
| **CUF/CUB đơn lẻ** | Di chuyển theo chiều ngang trong cùng một hàng | `ESC [ n C` hoặc `ESC [ n D` |
| Dự phòng | Mọi di chuyển khác | `CUP (y;x)` tuyệt đối |

Các chuyển đổi kiểu dáng được gộp chung: các ô liên tiếp có cùng kiểu dáng dùng chung một chuỗi SGR. Khi một thuộc tính trang trí bị *xóa* (ví dụ chuyển từ đậm sang không đậm), thuật toán phát ra `CSI 0 m` để đặt lại rồi thiết lập lại kiểu đích — hầu hết các terminal không có chuỗi SGR một byte cho thao tác "bỏ đậm".

## Xuất đồng bộ (Mode 2026) {#synchronized-output-mode-2026}

Toàn bộ khung hình được bọc lại:

```
ESC [ ? 2026 h   (begin synchronized update)
 … all the diff …
ESC [ ? 2026 l   (end)
```

Các terminal tuân thủ chuẩn sẽ đệm toàn bộ chuỗi này và chỉ áp dụng nguyên khối hoặc giữ nguyên khung hình cũ — không bị xé hình. Các terminal không tương thích sẽ bỏ qua chuỗi chế độ riêng DECSET/DECRST (`?2026h` / `?2026l`) và kết xuất như bình thường.

## Độ rộng ô (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (truy cập được qua `Cell.width()`) được tính bởi `grapheme_width()`, xấp xỉ theo UAX #11 + UTS #51:

* **0 cột** — dấu tổ hợp (Mn/Me, nhiều hệ chữ viết), ZWJ, bộ chọn biến thể, ký tự định dạng BiDi, gạch nối mềm.
* **2 cột** — ký tự rộng/đầy đủ Đông Á (East Asian Wide / Fullwidth), chữ Hán thống nhất CJK, âm tiết Hangul, `Extended_Pictographic`.
* **ghi đè hiển thị emoji** — một ký tự tượng hình gốc + `U+FE0F` (VS16) bị ép thành 2 cột; ký tự tượng hình + `U+FE0E` (VS15) hạ xuống còn 1.
* **cờ quốc gia** — hai ký tự Regional Indicator Symbols đứng cạnh nhau trong cùng cụm sẽ kết xuất thành 2 cột cùng nhau.

Các cụm rộng chiếm hai ô liền kề; ô thứ hai được đánh dấu `skip` để bộ kết xuất diff không phát ra nửa ký tự lạc.

## Chế độ khung nhìn {#viewport-modes}

```verum
// Re-exported by `core.term.render` as `Viewport` (alias of `RenderViewport`)
public type Viewport is
    | Fullscreen                       // take over the whole terminal
    | Inline { public height: Int }    // last `height` rows, scrollback above
    | Fixed { public area: Rect };     // explicit rect, for embedding
```

`core.term.render.viewport` định nghĩa `Viewport` (`RenderViewport`) để mô hình hóa hình học kết xuất toàn màn hình, nội tuyến (inline) và vùng cố định. Hiện tại, `Terminal.new()` luôn khởi tạo `Fullscreen` và `Terminal.enter()` đi vào màn hình phụ một cách vô điều kiện; các phiên nội tuyến và vùng cố định phải được quản lý trực tiếp trên `RawTerminal` và `Buffer` / `flush_diff`.

## Giao thức đồ họa {#graphics-protocols}

Mô-đun: `core.term.render.graphics`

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

`create_graphics_renderer` tự động lựa chọn:

1. **Giao thức đồ họa Kitty** (APC mã hóa base64, ưu tiên)
2. **Sixel** chấp nhận pixel RGB24. Các định dạng khác trả về `IoErrorKind.Unsupported` trước khi bộ kết xuất ghi chuỗi điều khiển.
3. **Ảnh nội tuyến iTerm2** (OSC 1337)
4. **Dự phòng Braille** (U+2800..U+28FF, hoạt động ở mọi nơi)

## Tinh chỉnh hiệu năng {#performance-knobs}

* **Cấp phát bộ nhớ.** `Buffer.new(w, h)` cấp phát một `List<RenderCell>` kích thước `w * h`; việc đổi kích thước hiếm khi xảy ra. Tránh tạo các `Buffer` dùng một lần ở mỗi khung hình — hãy sửa đổi trực tiếp bộ đệm của khung hình tại chỗ.
* **Thứ tự áp dụng kiểu dáng.** `buf.set_style(rect, style)` vá lại từng ô một; hãy ưu tiên truyền trực tiếp kiểu đích cho `Buffer.set_string` và `RenderCell.set_char` để bỏ qua lượt duyệt thứ hai.
* **Độ nhạy của bỏ qua hàng.** Nếu ứng dụng của bạn vẽ lại mọi thứ giống hệt nhau ở mỗi khung hình, đường dẫn nhanh cấp hàng đảm bảo không có byte nào được phát ra và vòng lặp sẽ chặn trong `poll` suốt toàn bộ ngân sách khung hình.
