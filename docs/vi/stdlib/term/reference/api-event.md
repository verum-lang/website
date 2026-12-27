---
sidebar_position: 5
title: "Tham chiếu API — sự kiện"
description: "Các kiểu Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser và Modifiers."
locale: "vi"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/vi/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Các kiểu sự kiện, ANSI InputParser và luồng sự kiện đồng bộ/bất đồng bộ đã được triển khai trong core.term.event; core-tests/term/event/{keys, types} vẫn chưa được xác minh trong INVENTORY.md."
---

# Tham chiếu API — sự kiện {#api-reference-events}

Tất cả các kiểu đều nằm trong `core.term.event`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo sự kiện bàn phím kèm phím bổ trợ, bọc chúng trong `Event`, đồng thời kiểm tra các vị từ và tên phím:

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Phương thức | Chữ ký |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Phương thức | Chữ ký |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // Các phím chức năng F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Phím 5 trên bàn phím số khi tắt NumLock
    | Null;                 // Ctrl+Space hoặc byte NUL
```

| Phương thức | Chữ ký |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Các phím đa phương tiện và phím bổ trợ đứng riêng lẻ do giao thức bàn phím
Kitty báo cáo không được mô hình hóa trong `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Phương thức | Chữ ký |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Hằng số | Bit |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Phương thức | Chữ ký |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Bộ giải mã SGR nhận một mã nút và hai tọa độ dương đánh số từ 1, trả về vị
trí `(column, row)` đánh số từ 0. Nó trả về `Maybe.None` đối với các báo cáo
nút không được hỗ trợ, byte kết thúc không hợp lệ hoặc vị trí không đầy đủ.
Báo cáo di chuyển không kèm nút bấm tạo ra `MouseEventKind.Moved`. Trình phân
tích giữ lại dữ liệu đầu vào chưa hoàn chỉnh giữa các lần gọi `feed`. Xem
[Theo dõi chuột XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Khởi tạo bằng `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, và đọc kích thước thông qua các trường public hoặc `columns(&self) -> Int` và `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` là bộ giải mã đầu vào ANSI dạng máy trạng thái hữu hạn, xử lý
các ký tự UTF-8, phím điều khiển, chuỗi CSI/SS3, tải trọng OSC và báo cáo
chuột SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` xử lý một lát cắt byte và trả về số lượng sự kiện được nhận dạng.
`next_event` lấy ra các sự kiện trong hàng đợi theo thứ tự FIFO. `reset` đưa
máy trạng thái về trạng thái nền, loại bỏ mọi chuỗi đang dở dang.

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

Luồng này cung cấp các sự kiện đã xếp hàng trước khi đọc lại từ bộ mô tả tệp.
Dùng `poll_result(timeout)` để phân biệt hết thời gian chờ
(`Result.Ok(Maybe.None)`), một sự kiện đã giải mã (`Result.Ok(Maybe.Some(event))`),
và một lỗi đầu vào (`Result.Err(error)`). Kết thúc đầu vào báo
`IoErrorKind.UnexpectedEof` sau sự kiện cuối cùng trong hàng đợi. Các phương
thức tiện ích `poll` và `try_read` trả về `Maybe.None` khi hết thời gian chờ
hoặc gặp lỗi đầu vào. Luồng phải là trình đọc duy nhất của bộ mô tả tệp đó.

Một byte ESC đơn lẻ bắt đầu khoảng chờ 30 mili giây cho phím Alt hoặc chuỗi
điều khiển terminal. Nếu khoảng thời gian đó hết hạn, luồng sẽ phát ra một sự
kiện phím Escape. Các lần poll ngắn dùng chung một mốc thời gian. Một byte thứ
hai nhận được kịp thời có thể biến tiền tố đó thành phím mũi tên hoặc phím Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Triển khai giao thức:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Trên Linux và macOS, `events.next_event()` trả về `StreamNext<AsyncEventStream>`
để sử dụng trong `select`. Nó thăm dò bộ mô tả một lần mỗi lượt và giữ lại dữ
liệu đầu vào chưa hoàn chỉnh trong bộ phân tích của luồng. Việc hủy một future
đang chờ vẫn giữ nguyên sự kiện tiếp theo cho bên tiêu thụ kế tiếp. EOF hoặc
lỗi đọc sẽ kết thúc vòng lặp bằng `Maybe.None`.

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

Trình thông dịch VBC hỗ trợ đường dẫn bộ mô tả này trên macOS. Quá trình biên
dịch mã máy gốc trên macOS có thể dừng lại khi chứng minh vùng lưu trữ dùng
cho bộ đệm thăm dò kích thước cố định.

## Các hàm trợ giúp giao thức chuột {#mouse-protocol-helpers}

Được tái xuất từ cả `core.term.event` và `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // bật theo dõi (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // tắt theo dõi theo thứ tự ngược lại
```
