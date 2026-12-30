---
sidebar_position: 1
title: Kiến trúc
description: Kiến trúc bảy tầng của khung TUI Verum và lý do thiết kế theo cấu trúc đó.
locale: "vi"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/vi/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Hướng dẫn khái niệm kiến trúc cho core.term; 30 trong số 33 bộ kiểm thử trên các Tầng 0–6 vượt qua dưới trình thông dịch (raw/capabilities và app/accessibility complete, app/command stable, 18 trong số 19 widget partial), trong khi render/{diff, graphics} và widget/canvas vẫn chưa được xác minh."
---

# Kiến trúc {#architecture}

`core.term` được tách thành bảy tầng. Mỗi tầng đảm nhiệm một trách nhiệm duy nhất và chỉ phụ thuộc vào các tầng bên dưới nó, nhờ vậy bạn có thể sử dụng đúng mức trừu tượng mà chương trình của mình cần.

```mermaid
flowchart TB
    subgraph L6["Tầng 6 — Khung ứng dụng"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Tầng 5 — Widget"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Tầng 4 — Bố cục"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Tầng 3 — Kết xuất"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Tầng 2 — Kiểu dáng"]
      Color --> Style --> Theme
    end
    subgraph L1["Tầng 1 — Sự kiện"]
      Parser["Máy trạng thái InputParser"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Tầng 0 — I/O thô"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Khởi động nhanh {#quick-start}

Kết hợp trực tiếp các Tầng 2, 3 và 4 (`Style`, `Buffer` và `Rect`) mà không cần khởi chạy vòng lặp sự kiện Tầng 6:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Nguyên tắc thiết kế {#design-principles}

1. **Vật thể hóa thay vì phép màu.** Các tác dụng phụ là những giá trị (`Command`, `Subscription`) được runtime diễn giải — `update` luôn giữ tính thuần túy.
2. **Tận dụng ngôn ngữ.** Khung thư viện được xây dựng trực tiếp trên các giao thức `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` và `AsyncIterator` của `core.async` cùng với bộ hẹn giờ `core.time.Instant` — mà không kéo theo runtime riêng hay các phần tử nguyên thủy của `core.sync`.
3. **Lắp ghép thay vì nguyên khối.** Widget là các kiểu dữ liệu thuần có phương thức `render`; bố cục là các hàm thuần ánh xạ một `Rect` cùng ràng buộc hoặc dải của phần tử con sang `List<Rect>` (hoặc `List<List<Rect>>` đối với `GridLayout`).
4. **Giao thức thay vì kế thừa.** `Widget`, `StatefulWidget`, `Styled`, `Shape` là những giao thức nhỏ gọn; cấu thành (composition) thay thế cho cây phân cấp lớp sâu.
5. **Unicode cấp công nghiệp ở mọi nơi.** Cụm grapheme là đơn vị điều hướng con trỏ và độ rộng hiển thị xuyên suốt, không phải byte UTF-8.

## Tầng 0 — I/O thô {#layer-0-raw-i-o}

Mô-đun: `core.term.raw`

| Tệp | Trách nhiệm |
|---|---|
| `termios.vr` | `PosixTerminal` — lưu/khôi phục trạng thái terminal POSIX qua `core.sys.darwin.libsystem` trên macOS và lời gọi hệ thống `ioctl` (`TCGETS`/`TCSETSF`) trực tiếp trên Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing qua `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — các hàm trợ giúp CSI / OSC / DCS và bộ dựng chuỗi thoát |
| `screen.vr` | Vào/rời màn hình phụ (alternate screen), truy vấn kích thước terminal (`get_terminal_size`) và truy vấn vị trí con trỏ (`query_cursor_position`) |
| `cursor.vr` | Di chuyển, lưu/khôi phục, ẩn/hiện, hình dạng con trỏ (`CursorShape`) và truy vấn vị trí DSR |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, cộng với truy vấn màu nền OSC 11 (`query_background_color`) |
| `clipboard.vr` | Ghi/đọc OSC 52 (`clipboard_set`, `clipboard_get`) |

Cả `core.term.raw` lẫn `core.term.event.source` đều không khai báo libc trực tiếp: trên Linux, việc điều khiển chế độ terminal, đọc, ghi và thăm dò đi qua các lời gọi `core.sys.linux.syscall` trực tiếp (`ioctl`, `read`, `write`, `ppoll`); trên macOS, chúng đi qua ranh giới `core.sys.darwin.libsystem` đã được tài liệu hóa; trên Windows, chúng dùng `core.sys.windows.kernel32`. Xem [ranh giới đích nghiêm ngặt](/vi/docs/architecture/no-libc-architecture) để biết các quy tắc nền tảng chi phối các chương trình AOT được sinh ra.

`RawTerminal` mở rộng `Read + Write`: các backend đệm chuỗi thoát đầu ra và cung cấp thao tác đọc byte thô cùng các hàm trợ giúp phản hồi có giới hạn thời gian (`blocking_read`, `poll_read`, `query_cursor_position`, `query_background_color`), trong khi việc giải mã luồng byte thành sự kiện đầu vào có cấu trúc là nhiệm vụ của Tầng 1.

## Tầng 1 — Sự kiện {#layer-1-events}

Mô-đun: `core.term.event`

Một bộ phân tích đầu vào dùng máy trạng thái hữu hạn (`InputParser`) chuyển đổi luồng byte thành các sự kiện có cấu trúc (`Event.Key`, `Event.Mouse`, `Event.Resize`, `Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Có hai giao diện đầu trước:

* `EventStream` — đồng bộ, chặn (`read`) hoặc thăm dò có thời hạn (`poll`, `poll_result`).
* `AsyncEventStream` — triển khai `AsyncIterator` (cho `for await`) và `Stream`, đồng thời cung cấp `next_event()` cho một nhánh `select` trên Linux, macOS và Windows.

Sự kiện chuột được giải mã ở định dạng SGR Extended (Mode 1006, `CSI < ... M/m`) thông qua `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)` bật theo dõi thông thường, theo dõi mọi sự kiện và mã hóa SGR Extended (`?1000h`, `?1003h`, `?1006h`) để terminal báo cáo thao tác chuột theo định dạng SGR.

## Tầng 2 — Kiểu dáng & màu sắc {#layer-2-style-color}

Mô-đun: `core.term.style`

`Color` là một kiểu tổng bao gồm `Reset`, 16 màu cơ bản có tên của ANSI (`Black` đến `White`, cùng `DarkGrey` và `Grey`), `Ansi256(Int)`, `TrueColor(Rgb)` và `FromHsl(Hsl)`. `ColorProfile` của terminal đích được nhận diện lúc khởi động; `adapt_color()` hạ cấp một `Color` về xấp xỉ tốt nhất của terminal bằng khoảng cách tri giác CIELAB (`Lab`, thông qua `Rgb.to_lab()`) thay vì khoảng cách Euclid trên RGB đơn thuần, giúp bảo toàn độ sáng và sắc độ cảm nhận trên shell 16 màu.

Chủ đề (theme) là thực thể hạng nhất: một `Theme` gán các vai trò kiểu dáng ngữ nghĩa (`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`, `info`, `text`, `text_muted`, `selection`, `cursor` và các vai trò viền) thay vì màu thô, nhờ đó ứng dụng có thể chuyển đổi tối↔sáng lúc chạy chỉ bằng cách thay thế chủ đề mà không phải đụng vào từng widget.

## Tầng 3 — Kết xuất {#layer-3-rendering}

Mô-đun: `core.term.render`

Bộ máy kết xuất sử dụng bộ đệm kép. Ở mỗi khung hình:

1. Ứng dụng kết xuất các widget vào `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` phát ra các chuỗi thoát tối thiểu để chuyển terminal từ `prev` sang `next`.
3. Hai bộ đệm hoán đổi cho nhau; `next` trước đó trở thành `prev`.

Thuật toán diff có ba đường dẫn nhanh:

* **Bỏ qua cấp hàng** — một hàng giống hệt nhau ở cả hai bộ đệm sẽ không phát ra byte nào.
* **Tiến tự nhiên** — các ô liên tiếp trên cùng một hàng không cần lệnh di chuyển con trỏ.
* **Gộp CUF/CUB** — mọi bước nhảy con trỏ theo chiều ngang đều trở thành một lệnh duy nhất `ESC [ n C` / `ESC [ n D`.

Toàn bộ khung hình được bọc trong chế độ xuất đồng bộ Mode 2026 (`begin_sync` / `end_sync`) để terminal hiển thị trọn vẹn khung hình mới hoặc giữ nguyên khung hình cũ — không bao giờ xảy ra trạng thái xé hình trung gian.

## Tầng 4 — Bố cục {#layer-4-layout}

Mô-đun: `core.term.layout`

Ba bộ máy bố cục, mỗi bộ phù hợp với một lớp bài toán khác nhau:

* **`TermLayout` (`Layout`)** — bộ giải ràng buộc 5 lượt chia một hình chữ nhật theo `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Nhanh nhất.
* **`FlexLayout`** — CSS Flexbox Level 1, bao gồm xuống dòng nhiều hàng (`FlexWrap`), `grow`, `shrink` và các chế độ căn chỉnh `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 với các biến thể `GridTrack` là `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` và `Auto` (tính kích thước như `Fr(1.0)`), cùng khoảng cách cột và hàng.

`TermLayout.split` và `FlexLayout.compute` trả về `List<Rect>`, trong khi `GridLayout.compute` trả về mảng 2 chiều `List<List<Rect>>` được đánh chỉ số `cells[row][col]` — các widget chỉ tiêu thụ vùng `Rect` thuần túy bất kể bộ máy nào đã tính toán chúng.

## Tầng 5 — Widget {#layer-5-widgets}

Mô-đun: `core.term.widget`

Mười tám trong số mười chín widget tích hợp triển khai `Widget` (không trạng thái — `render(&self, area: Rect, buf: &mut Buffer)`) hoặc `StatefulWidget` (có kiểu liên kết `type State` và `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), trong khi `TermSplit` (`core.term.widget.split`) cung cấp trực tiếp `layout(...)` và `render_divider(...)`. Xem [danh mục widget](../widgets/overview.md) để biết danh sách đầy đủ.

## Tầng 6 — Khung ứng dụng {#layer-6-app-framework}

Mô-đun: `core.term.app`

Kiến trúc Elm: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`, `view(&self, frame: &mut Frame)`, cộng với các phương thức mặc định tùy chọn `init`, `handle_event`, `subscriptions` và `on_quit`), được điều khiển bởi `run` hoặc `run_async`. Runtime diễn giải `Command` và `Subscription` như các giá trị — `update` giữ tính thuần túy trong khi các nút `AppPlan` đang hoạt động chạy từng bước theo lối hợp tác trên vòng lặp UI thông qua `noop_context()`. `core.term.app` cũng cung cấp các lời nhắc tương tác (`confirm`, `select`, `input`, `multi_select`, `password`) và vùng ngữ nghĩa OSC 133 (`SemanticZone`, `write_semantic_zone`).

Xem [Mẫu kiến trúc Elm trong Verum](./elm-pattern.md) để tìm hiểu đầy đủ.
