---
sidebar_position: 1
title: Bộ đếm
description: "\"Hello world\" của TEA — một bộ đếm tăng giảm tương tác."
locale: "vi"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "701bedc38b91b734"
slug: "/vi/docs/stdlib/term/examples/counter"
status: unverified
status_detail: "Ví dụ hướng dẫn từng bước sử dụng core.term.app và core.term.widget; core-tests/term/app/command ở mức stable trong khi các bộ kiểm thử widget Layer 5 và vòng lặp sự kiện Layer 6 vẫn ở trạng thái unverified trong INVENTORY.md."
---

# Bộ đếm {#counter}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## Điểm cần lưu ý {#what-to-notice}

* **`run(model)`** là toàn bộ trình tự khởi chạy — khởi tạo terminal, vòng lặp kết xuất/lệnh/sự kiện theo ngân sách khung hình 16 ms, gọi `on_quit()` và khôi phục terminal khi thoát đều được tích hợp sẵn.
* **`update` thuần túy.** Việc chỉ cập nhật một trường và trả về `none()` giúp mọi phép chuyển trạng thái đều có thể kiểm thử độc lập.
* **Cả `Esc` và `q` đều thoát** vì `handle_event` ánh xạ chúng sang `Msg.Quit`, từ đó trả về `quit()` (`Command.Quit`) và dọn dẹp gọn gàng. `Ctrl+C` cũng được runtime chặn bắt vô điều kiện.
* **An toàn khi đổi kích thước.** `view` đọc `f.size()` ở mỗi khung hình; thay đổi kích thước terminal sẽ tự động căn giữa lại dòng gợi ý.

## Thêm lưu trữ bền vững {#adding-persistence}

Sử dụng `core.io.file.{read_to_string, write}` để nạp giá trị đếm đã lưu trong `init` (thông qua `Command.Async` với một `AppFuture<Msg>`) và ghi lại nó trong `on_quit`:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// Inside implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Thêm biến thể `Loaded(Int)` vào `Msg` và gán `self.count = n` trong `update`.
