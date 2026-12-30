---
sidebar_position: 3
title: Vòng lặp sự kiện
description: "Cách sự kiện đi từ termios lên update, và cách các lệnh bất đồng bộ quay vòng trở lại."
locale: "vi"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/vi/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Hướng dẫn khái niệm về vòng lặp sự kiện của core.term; core-tests/term/app/command ở mức stable, core-tests/term/app/accessibility ở mức complete, và core-tests/term/event/{keys, types} cùng app/prompt vượt qua dưới trình thông dịch (partial), trong khi việc thực thi vòng lặp TTY trực tiếp đầy đủ cần xác thực riêng biệt."
---

# Vòng lặp sự kiện {#the-event-loop}

Hiểu rõ vòng lặp của runtime là chìa khóa để suy luận về hiệu năng, thứ tự xử lý và tính đồng thời trong một ứng dụng TUI. Trang này lần lượt đi qua toàn bộ một nhịp của vòng lặp từ đầu đến cuối.

## Khởi động nhanh {#quick-start}

Khởi tạo các đầu vào `Event.Key` và `Event.Resize` và kiểm tra các hàm trợ giúp phân loại của chúng:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Nhịp vòng lặp {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Người dùng
    participant K as Nhân (tty)
    participant S as EventStream
    participant L as Vòng lặp chính
    participant Q as Hàng đợi AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: chạy bước kế hoạch đang hoạt động (tối đa 64 bước / kế hoạch, noop_context)
    Q-->>L: Msg sẵn sàng
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: đưa AppPlan vào hàng đợi
    U->>K: nhấn phím
    K->>S: luồng byte
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: đưa AppPlan vào hàng đợi
    L->>L: nhịp tiếp theo
```

Mỗi nhịp thực hiện **kết xuất → chạy bước kế hoạch đang hoạt động → thăm dò**. Khi không có tải, `run_loop` chặn tại `events.poll_result(frame_budget)` tối đa một khung hình (16 ms), rồi mở chặn khi có sự kiện hoặc hết thời gian chờ — tạo ra nhịp ổn định ~60 FPS ngay cả khi rảnh, nhờ đó các bộ hẹn giờ `Subscription.Interval` và `Once` kích hoạt đúng lịch.

## Ngân sách khung hình {#frame-budget}

Ngân sách khung hình được cố định ở mức 16 ms (~60 FPS) bên trong `run` và `run_async`. Các ứng dụng cần thời gian chờ thăm dò khác sẽ điều khiển trực tiếp `Terminal` và `EventStream.poll_result`.

## Độ ưu tiên thông điệp {#message-priority}

Bên trong một nhịp đơn lẻ, các kế hoạch lệnh và đăng ký đang hoạt động chạy bước **trước** thao tác thăm dò sự kiện. Do đó, các thông điệp do `Command.Async`, bộ hẹn giờ hoặc luồng tạo ra sẽ cập nhật trạng thái mô hình trước khi phím nhấn tiếp theo được xử lý. Mỗi kế hoạch bị giới hạn ở 64 bước mỗi nhịp để một nguồn phát bận rộn không thể làm đói đầu vào terminal.

## Lệnh bất đồng bộ — chu trình khép kín {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P[Hàng đợi AppPlan]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` bọc một `Heap<dyn AppFuture<Msg>>` (được tạo qua `task(fut)` từ `core.term.app.command`), được thăm dò theo lối hợp tác ở mỗi nhịp bên trong `run_loop` với `noop_context()`.
* Khi `poll_msg` trả về `Poll.Ready(msg)`, thông điệp đi thẳng vào `model.update(msg)` và mọi lệnh sinh ra sẽ đi vào hàng đợi kế hoạch đang hoạt động.
* Khi gặp `Command.Quit` hoặc `Ctrl+C`, `run_loop` thoát khỏi vòng lặp nhịp, gọi `model.on_quit()` và khôi phục terminal bằng `terminal.restore()`.

## Đăng ký — chu trình khép kín {#subscriptions-round-trip}

`model.subscriptions()` được đăng ký như một `AppPlan` đang hoạt động ngay lúc khởi động:

| Biến thể | Hành vi runtime |
|---|---|
| `Interval(d, f)` | Kiểm tra `Instant.now()` đơn điệu ở mỗi nhịp và phát `f()` mỗi khi trôi qua khoảng `d` |
| `Every(d, f)` | Giống `Interval`, truyền `Instant` của nhịp vào `f(now)` |
| `Once(d, f)` | Kích hoạt `f()` một lần sau khi trôi qua `d` và hoàn tất |
| `StreamSub(s)` | Thăm dò `Heap<dyn AppStream<Msg>>` qua `poll_msg_next`, phát từng phần tử cho tới `Maybe.None` |
| `Batch([s…])` | Mở rộng các đăng ký con thành các nút công việc đồng thời bên trong kế hoạch |

Khi `Command.Quit` hoặc `Ctrl+C` thoát vòng lặp, các kế hoạch đang hoạt động sẽ ngừng được thăm dò, `model.on_quit()` và `terminal.restore()` chạy, và các kế hoạch còn lại được hủy khi vòng lặp trả về.

## Đảm bảo thứ tự {#ordering-guarantees}

* Các lệnh tạo ra từ một lần gọi `update` được xếp hàng theo đúng thứ tự viết bên trong `Batch`/`Sequence`.
* `Sequence(a, b)` đảm bảo `a` hoàn tất trước khi `b` bắt đầu.
* `Batch(a, b)` phân tán các lệnh con mà không áp đặt thứ tự hoàn tất chặt chẽ.
* Trong một nhịp, các nút đã sẵn sàng được rút theo thứ tự FIFO tối đa tới ngưỡng 64 bước cho mỗi kế hoạch.

## Phím nóng toàn cục {#global-hotkeys}

Bất kể `handle_event` xử lý thế nào, runtime luôn chặn bắt:

* `Ctrl+C` → thoát êm đẹp (thoát vòng lặp, gọi `model.on_quit()` và khôi phục terminal).
* Tạm dừng / tiếp tục `Ctrl+Z` phối hợp với `SIGTSTP`/`SIGCONT` hiện chưa được triển khai.

Kiểm tra `Ctrl+C` chạy *trước* `handle_event` và là vô điều kiện, nên `handle_event` không thể chặn nó.

## Điều tiết áp lực ngược {#backpressure}

Vì mỗi kế hoạch đang hoạt động chạy tối đa 64 bước mỗi nhịp, các luồng phát nhanh có thể làm bão hòa ngân sách theo nhịp của chúng. Hãy bọc các nguồn phát tần suất cao bằng `throttle`/`debounce` từ `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` nhận một `Heap<dyn AppStream<Msg>>` thuộc quyền sở hữu. Hãy truyền vào một luồng đã mang sẵn kiểu đối tượng trait này. Chẳng hạn, áp dụng `Heap.new` lên luồng đã tiết lưu từ `stream_once(7)` sẽ tạo ra một heap chứa kiểu cụ thể của nó; truyền trực tiếp giá trị đó vào `sub_from_stream` sẽ báo lỗi `E400`.
