---
sidebar_position: 2
title: Mẫu kiến trúc Elm
description: "Model / update / view / subscriptions trong Verum, với tích hợp bất đồng bộ đầy đủ."
locale: "vi"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/vi/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Hướng dẫn khái niệm về kiến trúc Model / Command / Subscription của core.term.app; core-tests/term/app/command ở mức stable và core-tests/term/app/accessibility đã complete, trong khi vòng lặp sự kiện đầy đủ và prompts vẫn ở trạng thái unverified trong INVENTORY.md."
---

# Mẫu kiến trúc Elm trong Verum {#the-elm-pattern-in-verum}

Khung TUI của Verum được xây dựng xoay quanh Kiến trúc Elm (TEA): một hàm chuyển trạng thái thuần túy, một hàm hiển thị thuần túy và bản mô tả được vật thể hóa của các hành động runtime có tác dụng phụ (các lệnh) mà runtime cần thực hiện
— tách biệt với các thuộc tính tính toán tại thời điểm biên dịch của Verum. TEA không chỉ là lựa chọn về phong cách — chính nó cho phép khung thư viện cung cấp đồng thời tính đồng thời có cấu trúc, khả năng kiểm thử tất định và cơ chế hủy bỏ an toàn.

```mermaid
flowchart LR
    subgraph Runtime
      E["Sự kiện<br/>Bàn phím / Chuột / Đổi kích thước"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Trạng thái mới)]
      Cmd --> Disp["điều phối<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Kết xuất]
    end
```

## Khởi động nhanh {#quick-start}

Điều khiển trực tiếp một máy trạng thái TEA `update` thuần túy trong `main()` và kiểm chứng các giá trị `Command` phát ra:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## Giao thức `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Chỉ `update` và `view` là bắt buộc. Các phương thức còn lại đều có giá trị mặc định hợp lý.

### `init` {#init}

Trả về `Command` đầu tiên cần điều phối lúc khởi động. Dùng nó để nạp trạng thái đã lưu, mồi bộ nhớ đệm hoặc đăng ký một nhịp chào mừng chạy một lần.

### `update` {#update}

Phải **thuần túy**. Khi nhận một `Msg`, cập nhật `self` và trả về một `Command` mô tả *việc runtime cần làm tiếp theo*. Không thực hiện I/O trực tiếp tại đây; hãy vật thể hóa nó thành `Command.Async(future)` hoặc `Command.Tick(duration, thunk)`.

### `view` {#view}

Phải **thuần túy** và **tất định** theo `self`. Được gọi tối đa một lần mỗi khung hình; không được thay đổi trạng thái nào ngoài `Frame` được truyền vào.

### `handle_event` {#handleevent}

Ánh xạ một `Event` mức thấp thành một `Msg` mức cao. Trả về `None` để bỏ qua sự kiện. Phương thức này cũng là nơi lọc bỏ các sự kiện không quan tâm — ví dụ trả về `None` cho `Event.Mouse(_)` khi ứng dụng chỉ dùng bàn phím.

### `subscriptions` {#subscriptions}

Mô tả theo lối khai báo các nguồn thông điệp mà runtime cần thăm dò trên mỗi khung hình: bộ hẹn giờ (`interval`, `every`, `once`) và các bộ điều hợp `AppStream<Msg>` tùy chỉnh (`sub_from_stream`). Vòng lặp theo dõi các đăng ký đang hoạt động bên trong hàng đợi `AppPlan` hợp tác của nó và tự động hủy chúng khi thoát.

### `on_quit` {#onquit}

Được gọi sau khi vòng lặp sự kiện thoát ra và trước khi terminal được khôi phục. Dùng nó để xả bộ đệm trạng thái, ghi bản tóm tắt cuối cùng, v.v.

## Lệnh — các hành động runtime đầu ra {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // sync thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // async future
    | Batch(List<Command<Msg>>)                     // parallel fan-out
    | Sequence(List<Command<Msg>>)                  // serial chain
    | Tick(Duration, fn() -> Msg)                   // delayed thunk
    | Quit;                                         // exit runtime
```

### Hàm khởi tạo {#builders}

| Hàm tạo | Ví dụ |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | kích hoạt cả hai song song |
| `sequence([a, b])` | `a` hoàn tất trước khi `b` bắt đầu |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | chạy một lần |
| `quit()` | tắt êm đẹp |

### Bộ tổ hợp {#combinators}

`Command` cung cấp một DSL theo phong cách applicative:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // serial
```

`and` hấp thụ `Noop` và làm phẳng các `Batch` lồng nhau; `then` làm phẳng các `Sequence` lồng nhau. Cả hai đều bảo toàn ngữ nghĩa thứ tự.

## Đăng ký — các luồng đầu vào {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Để có nhịp hoạt ảnh mỗi 60 ms, hãy truyền một hàm gọi lại kiểu `fn() -> Msg` cho `interval(Duration.from_millis(60), on_tick)`.
Để kết hợp đồng hồ và bộ theo dõi hệ thống tệp, hãy truyền luồng thuộc quyền sở hữu của bộ theo dõi vào đăng ký.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Mô hình thực thi {#execution-model}

Cả `run(model)` và `run_async(model)` đều điều khiển cùng một `run_loop(model)` hợp tác (`core/term/app/app.vr`). Vòng lặp khởi tạo một hàng đợi `List<AppPlan<M.Msg>>` đang hoạt động với `model.init()` và `model.subscriptions()`, rồi lặp lại:

```mermaid
flowchart LR
    R[Kết xuất khung hình] --> S[Bước AppPlan<br/>≤64 bước / kế hoạch]
    S --> U[model.update → đưa vào AppPlan]
    U --> P[Thăm dò sự kiện<br/>ngân sách 16ms]
    P --> R
    P --> E[handle_event → update]
    E --> S
```

Mỗi `AppPlan` đang hoạt động được thăm dò với `noop_context()` tối đa 64 bước mỗi nhịp (ngăn tình trạng ngập thông điệp làm nghẽn việc kết xuất), và đầu vào terminal được thăm dò với ngân sách khung hình 16 ms (≈ 60 FPS).

Khi thoát — do `Command.Quit`, `Ctrl+C`, EOF đầu vào, hoặc lỗi I/O terminal — runtime thực hiện:

1. thoát vòng lặp nhịp và ngừng thăm dò các nút `AppPlan` đang hoạt động;
2. gọi `model.on_quit()`;
3. khôi phục trạng thái terminal (rời màn hình phụ, tắt chế độ thô, hiện lại con trỏ);
4. hủy các nút `AppPlan` còn lại khi vòng lặp trả về và trao lại `IoResult<()>` cho bên gọi.

## Kiểm thử `update` {#testing-update}

Vì `update` thuần túy nên việc kiểm thử đơn vị rất đơn giản:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Hàm `view` cũng dễ kiểm thử tương tự bằng một `Frame`/`Buffer` giả lập. Kiểm thử ảnh chụp so sánh kết quả `Buffer.to_lines()` với đầu ra kỳ vọng đã lưu sẵn — xem [hướng dẫn kiểm thử](../guides/testing-tui.md).
