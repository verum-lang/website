---
sidebar_position: 1
title: Lệnh bất đồng bộ & đăng ký
description: Tác dụng phụ theo cách của Verum — vật thể hóa, hủy được, bất đồng bộ.
locale: "vi"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/vi/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Hướng dẫn sử dụng Command và Subscription trong core.term.app; core-tests/term/app/command ở mức stable và core-tests/term/app/subscription có độ bao phủ trình thông dịch ở mức partial (các hàm tạo và thăm dò AppStream), trong khi việc thực thi vòng lặp sự kiện TTY trực tiếp và tính tương đương AOT native được theo dõi riêng."
---

# Lệnh bất đồng bộ & đăng ký {#async-commands-subscriptions}

Cặp đối ngẫu `Command` / `Subscription` là cách một ứng dụng TUI giữ cho `update` thuần túy trong khi vẫn thực hiện được công việc thực tế — mạng, đĩa, bộ hẹn giờ, luồng dữ liệu. Trang này là hướng dẫn thực hành; để xem chi tiết các kiểu dữ liệu, hãy tham khảo [mẫu kiến trúc Elm](../concepts/elm-pattern.md).

## Khởi động nhanh {#quick-start}

Kết hợp các lệnh song song (`batch`) và tuần tự (`sequence`) cùng với các đăng ký hẹn giờ (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Tóm tắt nhanh {#tl-dr}

| Bạn muốn… | Hãy dùng |
|---|---|
| Chạy một thunk đồng bộ và biến giá trị trả về thành `Msg` | `perform(thunk)` |
| Khởi chạy một tác vụ `AppFuture<Msg>`, trả kết quả về dưới dạng `Msg` | `task(app_future)` |
| Chạy nhiều lệnh song song | `batch([c1, c2, c3])` |
| Chạy nhiều lệnh tuần tự | `sequence([c1, c2, c3])` |
| Hẹn giờ một lần → phát `Msg` sau `d` | `tick(d, \|\| Msg.Timeout)` |
| Nhịp định kỳ | `interval(d, \|\| Msg.Tick)` |
| Nhịp định kỳ kèm dấu thời gian | `every(d, \|t\| Msg.Clock(t))` |
| Nhận từ một `Heap<dyn AppStream<Msg>>` thuộc quyền sở hữu | `sub_from_stream(stream)` |
| Thoát | `quit()` |

Vòng lặp ứng dụng (`run` và `run_async` trong `core.term.app`) thực thi các lệnh và đăng ký một cách hợp tác trong một hàng đợi `AppPlan` duy nhất được thăm dò với `noop_context()` trên mỗi khung hình (tối đa 64 bước cho mỗi kế hoạch trên mỗi nhịp). Khi mô hình phát ra `Command.Quit` hoặc người dùng nhấn `Ctrl+C`, vòng lặp thoát ra và ngừng thăm dò các kế hoạch đang hoạt động, gọi `model.on_quit()`, khôi phục terminal, và hủy các `AppPlan` còn lại khi vòng lặp trả về.

## Ví dụ: nạp dữ liệu {#example-fetch-data}

`task(fut)` chấp nhận bất kỳ kiểu nào hiện thực `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), chứ không phải một khối `async { ... }` trần (không có cài đặt phủ mặc định từ `Future` sang `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` kích hoạt lần nạp đầu tiên.
* `update` khi nhận `Load` sẽ khởi chạy một lần nạp khác.
* `Loaded(Ok|Err)` ghi nhận kết quả. Không có `.await` trong `update` — chỉ có việc khởi tạo giá trị.

## Ví dụ: đồng hồ {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* show self.time */ }
}
```

## Ví dụ: kết hợp bộ hẹn giờ + luồng {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Cả hai được điều phối từng bước một cách hợp tác bên trong hàng đợi `AppPlan` đang hoạt động trên mỗi khung hình.

## Hủy bỏ và tắt ứng dụng {#cancellation}

Vì `run` / `run_async` trực tiếp sở hữu mọi `AppPlan` đang hoạt động ngay trên vòng lặp giao diện (không sinh tác vụ nền tách biệt hay kênh MPSC), quá trình tắt diễn ra hoàn toàn tất định:

1. `Command.Quit`, `Ctrl+C`, EOF đầu vào, hoặc lỗi I/O terminal làm ngắt vòng lặp và ngừng thăm dò các `AppPlan` đang hoạt động.
2. `model.on_quit()` chạy.
3. `terminal.restore()` rời chế độ thô và khôi phục màn hình.
4. Các `AppPlan` còn lại — bao gồm các nút `AppFuture`, `Tick`, và `Subscription` đang chờ — bị hủy khi vòng lặp trả về.

Nếu bạn cần I/O nền không chặn (chẳng hạn các yêu cầu mạng không được làm khựng nhịp giao diện), hãy tự khởi chạy tác vụ bằng `core.async.spawn` giao tiếp qua một kênh có giới hạn và thăm dò `try_recv()` bên trong một bộ điều hợp `AppFuture` hoặc `AppStream`.

## Điều tiết áp lực ngược {#backpressure}

Mỗi `AppPlan` đang hoạt động được bước tối đa **64 lần mỗi khung hình** để một `AppStream` phát nhanh không thể làm đói quá trình kết xuất hay nhập liệu bàn phím. Tuy vậy, hãy giữ cho các cài đặt `AppStream` của bạn có giới hạn:

1. **Tiết lưu hoặc gộp ngay bên trong bộ điều hợp `AppStream`** (hoặc đọc từ một kênh có giới hạn) để `poll_msg_next` trả về `Poll.Pending` ngay khi ngân sách của khung hình hiện tại đã dùng hết.
   Để biết chi tiết về vòng lặp thăm dò hợp tác, hãy xem [Điều tiết áp lực ngược](../concepts/event-loop.md#backpressure).
2. **Bỏ qua bản trùng lặp trong `update`.** Nếu `Msg` mới nhất thay thế các thông điệp cũ hơn, hãy ghi đè trực tiếp lên trạng thái đang chờ.

## Kiểm thử lệnh bất đồng bộ {#testing-async-commands}

Vì `Command` là một *giá trị*, không phải hiệu ứng tức thời, bạn có thể kiểm tra trực tiếp nó:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Hãy chuyển sang bài kiểm thử tích hợp với một runtime thực tế khi bạn muốn kiểm tra toàn bộ đường dẫn thực thi.
