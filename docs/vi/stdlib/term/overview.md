---
sidebar_position: 1
title: Tổng quan
description: "Khung làm việc TUI của Verum — bảy tầng từ terminal thô đến runtime ứng dụng."
locale: "vi"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/vi/docs/stdlib/term/overview"
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên core-tests/term: raw/capabilities và app/accessibility ở trạng thái complete, app/command ở trạng thái stable, còn raw/{clipboard, escape, mod}, toàn bộ các mô-đun con style/*, toàn bộ các mô-đun con event/* (keys, mouse, parser, source, stream, types), toàn bộ các mô-đun con layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} và các bộ kiểm thử widget (bao gồm độ bao phủ một phần của widget/canvas) mang độ bao phủ partial; render/{diff, graphics} vẫn ở trạng thái unverified."
---

# `core.term` — Khung làm việc Terminal / TUI {#core-term-terminal-tui-framework}

Khung làm việc TUI của Verum là một ngăn xếp bảy tầng. Mỗi tầng đều tự hoàn
chỉnh: dùng chế độ thô cho một shell, dùng động cơ kết xuất cho đầu ra theo kịch
bản, hoặc dùng toàn bộ khung làm việc ứng dụng cho một ứng dụng tương tác.

```mermaid
flowchart TB
    L6["Tầng 6 — Khung làm việc ứng dụng<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Tầng 5 — Thư viện widget<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Tầng 4 — Động cơ bố cục<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Tầng 3 — Động cơ kết xuất<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Tầng 2 — Kiểu dáng &amp; màu sắc<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Tầng 1 — Hệ thống sự kiện<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Tầng 0 — I/O terminal thô<br/>termios / WinCon · chuỗi thoát · khả năng hỗ trợ"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Điều gì làm nên chất lượng sản xuất {#what-makes-it-production-grade}

| Lĩnh vực | Verum `core.term` |
|---|---|
| **Bất đồng bộ** | `Command.Async(Heap<dyn AppFuture<Msg>>)` và `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) thực thi từng bước một cách hợp tác bên trong vòng lặp ứng dụng song song với đầu vào terminal. |
| **Hủy bỏ** | Khi gặp `Command.Quit` hoặc `Ctrl+C`, các kế hoạch lệnh và gói đăng ký đang hoạt động sẽ ngừng được thăm dò (poll), `model.on_quit()` chạy, `Terminal.restore()` khôi phục con trỏ, màn hình thay thế và chế độ thô, và các kế hoạch đang chờ sẽ được giải phóng (drop) khi vòng lặp trả về. |
| **Unicode** | Con trỏ & độ rộng theo cụm ký tự (xấp xỉ UAX #11 / UAX #29 / UTS #51) — xử lý ký tự CJK rộng, dấu kết hợp, chuỗi ZWJ, ghi đè hiển thị VS15/VS16 và cờ chỉ báo vùng. |
| **Bố cục** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`), và CSS Grid Level 1 (`GridLayout`), cùng các hàm rút gọn và điểm ngắt độ rộng. |
| **Kiểu dáng** | Hạ cấp màu thích ứng theo nhận thức thị giác CIELAB; TrueColor → 256 → 16 mà không bị lệch màu rõ rệt. |
| **Đồ họa** | Kitty, Sixel, iTerm2 và dự phòng Braille — tự động phát hiện từ `TermCapabilities`. |
| **Kết xuất diff** | Bộ đệm kép, bỏ qua nhanh theo từng hàng, tối thiểu hóa di chuyển con trỏ, đầu ra đồng bộ (Mode 2026). |
| **Chuột / dán / tiêu điểm** | Chuột mở rộng SGR, sự kiện tiêu điểm (Mode 1004), giải mã dán OSC 52, và `RawTerminal.set_bracketed_paste(Bool)` (bật/tắt Mode 2004; phần đóng khung CSI `200~`/`201~` hiện chưa được `InputParser` phân tích cú pháp). |
| **Bảng tạm** | Đọc & ghi OSC 52, tích hợp sẵn trong `core.term.raw.clipboard`. |
| **Trợ năng** | Vùng ngữ nghĩa OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Chọn tầng terminal {#choosing-a-terminal-layer}

| Nhu cầu | Tầng & mô-đun | API chính |
| --- | --- | --- |
| Ứng dụng TUI tương tác đầy đủ với vòng lặp trạng thái kiểu Elm và các lệnh bất đồng bộ | Tầng 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Các thành phần UI tái sử dụng (viền, đoạn văn, bảng, danh sách, cây, thẻ tab) | Tầng 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Chia vùng hộp đáp ứng, Flexbox và Grid | Tầng 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Bộ đệm ô không giao diện / ngoài màn hình và kết xuất dựa trên diff | Tầng 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Hạ cấp màu theo nhận thức thị giác, chủ đề và bộ bảo vệ siêu liên kết OSC-8 | Tầng 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Phân tích cú pháp sự kiện bàn phím, chuột SGR, tiêu điểm và dán | Tầng 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Điều khiển TTY thô, trình tạo chuỗi thoát ANSI/OSC, bảng tạm, thăm dò khả năng hỗ trợ | Tầng 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Bắt đầu nhanh {#quick-start}

### Kết xuất widget ngoài màn hình thuần túy (chạy được không cần TTY) {#pure-term-render}

Kết xuất một widget `Block` có viền vào bộ đệm `Buffer` trong bộ nhớ mà không cần bất kỳ I/O terminal nào:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Ứng dụng kiến trúc Elm tương tác {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Bản đồ đọc tài liệu {#reading-map}

* **Khái niệm** — [kiến trúc](./concepts/architecture.md), [mẫu Elm](./concepts/elm-pattern.md), [vòng lặp sự kiện](./concepts/event-loop.md), [kết xuất](./concepts/rendering.md), [bố cục](./concepts/layout-system.md).
* **Widget** — [danh mục mọi widget tích hợp sẵn](./widgets/overview.md) kèm ví dụ tối giản.
* **Hướng dẫn** — [lệnh bất đồng bộ & đăng ký theo dõi](./guides/async-commands.md), [kiểu dáng & chủ đề](./guides/styling-theming.md), [công thức bố cục](./guides/layout-guide.md).
* **Ví dụ** — [bộ đếm](./examples/counter.md), [ứng dụng TODO](./examples/todo-app.md), [bảng điều khiển](./examples/dashboard.md).
* **Tham chiếu** — toàn bộ bề mặt API được tổ chức theo tầng trong [mục tham chiếu](./reference/api-widgets.md).
* **So sánh** — [cách `core.term` so sánh với Ratatui, Textual, Ink và Bubble Tea](./comparisons.md).
