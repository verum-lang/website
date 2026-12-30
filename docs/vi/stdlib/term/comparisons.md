---
sidebar_position: 6
title: "So sánh"
description: "Cách core.term so sánh với Ratatui, Textual, Ink và Bubble Tea."
status: partial
status_detail: "Tổng quan so sánh về kiến trúc core.term; 30 trong số 33 bộ kiểm thử trong core-tests/term vượt qua dưới trình thông dịch (raw/capabilities và app/accessibility complete, app/command stable, 18 trong số 19 widget partial), trong khi render/{diff, graphics} và widget/canvas vẫn chưa được xác minh."
locale: "vi"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/vi/docs/stdlib/term/comparisons"
---

# So sánh với các khung TUI khác {#comparison-with-other-tui-frameworks}

Ngăn xếp TUI của Verum kế thừa từ các khung giao diện terminal đã được kiểm chứng, đồng thời tích hợp trực tiếp với runtime bất đồng bộ, mô hình bộ nhớ CBGR và hệ thống giao thức của Verum.

## Khởi động nhanh {#quick-start}

Thực thi một chuyển trạng thái TEA `update` tối giản cùng với ảnh chụp `Buffer` không đầu (headless) mà không cần gắn TTY trực tiếp:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Tổng quan nhanh {#at-a-glance}

| Khía cạnh | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Kiến trúc | TEA — Elm | Immediate | Reactive / CSS | React + hooks | TEA — Elm |
| Kết xuất | Bộ đệm kép + diff + bỏ qua hàng + xuất đồng bộ | Bộ đệm kép + diff | Diff + vùng bẩn | VDOM diff | Bộ đệm kép + diff |
| Bố cục | Constraint + **Flex** + **Grid** | Chỉ Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss thủ công |
| Widget | 19 tích hợp sẵn | ~20 | ~40 | ~15 qua Ink UI | Bộ Bubbles (~15) |
| Bất đồng bộ | `task(future)` gốc | tự ghép `tokio` | `async def`, gốc | async/await | `tea.Cmd` = `func() Msg` |
| Đăng ký (Subscription) | `Subscription` hạng nhất | Thủ công | CSS watchers, reactive | `useEffect` | `tea.Sub` (thay bằng `Cmd`) |
| Hủy bỏ | Có cấu trúc, tự động | Thủ công | Tự động | Thủ công | Thủ công |
| Unicode | Nhận biết grapheme; ZWJ emoji, cờ | Qua `unicode-width` | Đầy đủ | Đầy đủ | `runewidth` |
| Chuột | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Đồ họa | Kitty + Sixel + iTerm2 + dự phòng Braille | Qua bên thứ ba | Hạn chế | Không | Không |
| Bảng nhớ tạm | OSC 52 tích hợp sẵn | Qua bên thứ ba | Qua `pyperclip` | `clipboardy` | `clipboard-go` |
| Trợ năng | Vùng OSC 133 | Không | Một phần | Không | Không |
| Hồ sơ màu | Tự phát hiện + hạ mẫu CIELAB | Tự phát hiện (RGB) | Biến CSS | Chỉ Truecolor | Tự phát hiện |
| Kiểm thử | `update` thuần túy, ảnh chụp `Buffer` | Terminal giả lập | Ảnh chụp `pytest` | `ink-testing-library` | Kiểm thử model |

## Điểm Verum làm tốt hơn {#what-verum-does-better}

- **Đồ họa sẵn dùng ngay.** Tự động chọn Kitty + Sixel + iTerm2 + dự phòng Braille dựa trên `TermCapabilities`.
- **Bất đồng bộ có cấu trúc.** `task(fut)` nhận các giá trị `AppFuture<Msg>` được thực thi từng bước một cách hợp tác bên trong vòng lặp giao diện người dùng song song với các kế hoạch `Subscription`; các kế hoạch đang chờ sẽ ngừng thăm dò và được giải phóng gọn gàng khi thoát.
- **Thích ứng màu theo tri giác.** Khoảng cách CIELAB mang lại khả năng chuyển đổi trung thực trên các shell 16 màu, nơi khoảng cách RGB ngây thơ bị lệch màu.
- **Đầy đủ Flex + Grid.** Bên cạnh các ràng buộc `TermLayout`, Verum cung cấp sẵn CSS Flexbox Cấp 1 (`FlexLayout`) và CSS Grid Cấp 1 (`GridLayout`) với đơn vị `Fr` và `MinMax`.
- **Định kiểu mạnh từ đầu đến cuối.** `Command<Msg>` và `Subscription<Msg>` được tham số hóa theo kiểu `Msg` của chính ứng dụng bạn thay vì tải trọng không định kiểu.

## Điểm Textual cung cấp nhiều hơn {#what-textual-does-better-today}

- **CSS khai báo.** TCSS của Textual là một ngôn ngữ tạo kiểu chuyên biệt cho terminal. `Theme` + trình dựng `Style` của Verum đạt được hiệu ứng tạo kiểu tương tự một cách tường minh trong mã nguồn — xem [hướng dẫn tạo chủ đề](./guides/styling-theming.md).
- **Danh mục widget tích hợp lớn hơn.** Textual đi kèm hơn 40 widget. Verum có 19 widget tích hợp sẵn; các widget ghép thêm (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) có thể được lắp ghép từ các nguyên thủy `Widget` / `StatefulWidget` hiện có.
- **Triển khai web.** Ứng dụng Textual có thể chạy trong trình duyệt qua `textual serve`. Triển khai trình duyệt cho TUI Verum qua WASM + xterm.js hiện chưa được cài đặt.

## Điểm Ink / phong cách React làm tốt hơn {#what-ink-react-style-does-better}

- **Tái sử dụng thành phần.** React hooks giúp việc chia sẻ trạng thái theo từng widget giữa các thành phần trở nên gọn nhẹ. `StatefulWidget` của Verum với kiểu liên kết `State` mang tính tường minh và định kiểu tĩnh nhưng dài dòng hơn.

## Ghi chú chuyển đổi {#migration-notes}

- **Từ Ratatui.** Tầng kết xuất (`Buffer`, `Frame`, `Widget`) ánh xạ rất sát (`Cell`, `set_string`, `set_style`, `get_mut`), trong khi Tầng 6 dùng TEA (`Model` / `update` / `view`) thay cho vòng lặp sự kiện tức thời.
- **Từ Bubble Tea.** Kiến trúc Elm ánh xạ trực tiếp sang: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Từ Textual.** Các thuộc tính phản ứng trở thành các phép chuyển `Msg` tường minh trong `update`. Quy tắc CSS trở thành `Theme` + `Style` tại thời điểm kết xuất. Bộ theo dõi định thời trở thành các đăng ký hàm tự do như `interval(period, || Msg.Tick)` từ `core.term.app`.

### Mô hình TEA tối giản trong Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
