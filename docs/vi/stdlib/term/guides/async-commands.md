---
sidebar_position: 1
title: Lệnh bất đồng bộ & đăng ký
description: Tác dụng phụ theo cách của Verum — vật thể hóa, hủy được, bất đồng bộ.
locale: "vi"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/vi/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Hướng dẫn sử dụng Command và Subscription trong core.term.app; core-tests/term/app/command ở mức stable, trong khi các subscription và việc thực thi vòng lặp sự kiện đầy đủ vẫn ở trạng thái unverified trong INVENTORY.md."
---

# Lệnh bất đồng bộ & đăng ký {#async-commands-subscriptions}

Cặp đối ngẫu `Command` / `Subscription` là cách một ứng dụng TUI giữ cho `update` thuần túy trong khi vẫn thực hiện được công việc thực tế — mạng, đĩa, bộ hẹn giờ, luồng dữ liệu. Trang này là hướng dẫn thực hành; để xem chi tiết các kiểu dữ liệu, hãy tham khảo [mẫu kiến trúc Elm](../concepts/elm-pattern.md).

## Tóm tắt nhanh {#tl-dr}

| Bạn muốn… | Hãy dùng |
|---|---|
| Chạy một thunk đồng bộ và biến giá trị trả về thành `Msg` | `perform(thunk)` |
| Khởi chạy một future bất đồng bộ, trả kết quả về dưới dạng `Msg` | `task(future)` |
| Chạy nhiều lệnh song song | `batch([c1, c2, c3])` |
| Chạy nhiều lệnh tuần tự | `sequence([c1, c2, c3])` |
| Hẹn giờ một lần → phát `Msg` sau `d` | `tick(d, \|\| Msg.Timeout)` |
| Nhịp định kỳ | `interval(d, \|\| Msg.Tick)` |
| Nhịp định kỳ kèm dấu thời gian | `every(d, \|t\| Msg.Clock(t))` |
| Nhận từ một `Heap<dyn Stream<Item = Msg>>` thuộc quyền sở hữu | `sub_from_stream(stream)` |
| Thoát | `quit()` |

Mọi tác vụ bất đồng bộ đều theo dõi `CancellationToken` toàn cục của ứng dụng — khi người dùng thoát, mọi future đang hoạt động đều nhận được thông báo và dừng lại gọn gàng.

## Ví dụ: nạp dữ liệu {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Cả hai chạy đồng thời; vòng lặp rút thông điệp theo lượt vòng tròn (round-robin).

## Hủy bỏ {#cancellation}

Mọi tác vụ được khởi chạy từ `Command.Async`, `Command.Tick` và mọi biến thể `Subscription` đều theo dõi `CancellationToken` của ứng dụng. Khi thoát:

1. Vòng lặp thoát ra (trả về `Ok(())` hoặc lỗi tương ứng).
2. `cancel_src.cancel()` lật trạng thái của token.
3. Mọi tác vụ đang chạy kiểm tra `token.is_cancelled()` và trả về sớm.
4. Các bản sao `Sender<Msg>` của chúng bị hủy, đóng kênh lại.
5. `model.on_quit()` chạy; terminal được khôi phục.

Bạn hiếm khi cần tự viết mã xử lý hủy bỏ tường minh; mọi thứ đã được nối sẵn. Nếu bạn làm điều gì đặc biệt (chẳng hạn giữ một kết nối TCP mở sau khi giao diện đã thoát), hãy tự khởi chạy tác vụ bằng `core.async.spawn` bên ngoài hệ thống `Command`.

## Điều tiết áp lực ngược {#backpressure}

Kênh thông điệp là không giới hạn. Một luồng phát nhanh hơn tốc độ `update` của vòng lặp sẽ làm bộ đệm kênh phình to cho đến khi gây áp lực bộ nhớ. Có hai cách xử lý:

1. **Tiết lưu / chống dội ngay tại nguồn.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Để xem kiểu luồng được đăng ký chấp nhận, hãy xem [Điều tiết áp lực ngược](../concepts/event-loop.md#backpressure).
2. **Bỏ qua bản trùng lặp trong `update`.** Nếu `Msg` mới nhất thay thế các thông điệp cũ hơn, chỉ cần bỏ qua bước chuyển trạng thái đã lỗi thời.

## Kiểm thử lệnh bất đồng bộ {#testing-async-commands}

Vì `Command` là một *giá trị*, không phải hiệu ứng tức thời, bạn có thể kiểm tra trực tiếp nó:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Hãy chuyển sang bài kiểm thử tích hợp với một runtime thực tế khi bạn muốn kiểm tra toàn bộ đường dẫn thực thi.
