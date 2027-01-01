---
sidebar_position: 2
title: "Tham chiếu API — khung làm việc ứng dụng"
description: "Model, Command, Subscription, run, run_async, lời nhắc tương tác và các điểm đánh dấu trợ năng OSC 133."
status: partial
status_detail: "core-tests/term/app/accessibility đã complete và core-tests/term/app/command ở mức stable dưới trình thông dịch; core-tests/term/app/{app, prompt, subscription} có độ bao phủ trình thông dịch ở mức partial, trong khi việc thực thi vòng lặp sự kiện TTY trực tiếp và tính tương đương AOT native được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/vi/docs/stdlib/term/reference/api-app"
---

# Tham chiếu API — khung làm việc ứng dụng {#api-reference-application-framework}

Mọi kiểu và hàm của Tầng 6 đều nằm trong `core.term.app` (được cài đặt xuyên suốt `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Khởi động nhanh {#quick-start}

Khởi tạo và kết hợp các giá trị `Command<Msg>` và `Subscription<Msg>` định kiểu bằng `none()`, `quit()`, `.and(...)`, `interval(...)` và `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Giao thức `Model` {#model-protocol}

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

## `AppMessage<Msg>` {#appmessage}

Phong bì thông điệp nội bộ được chuyển đến vòng lặp runtime (các phần cài đặt `Model`
của người dùng chỉ quan sát `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Các hàm tạo tự do (được tái xuất bởi core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Các bộ tổ hợp
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // phân nhánh song song; hấp thụ Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // tuần tự; làm phẳng Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Các hàm tạo tự do được tái xuất bởi `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Bí danh hàm dựng Subscription trong core.term.app"}
`core.term.app.subscription` định nghĩa `none`, `from_stream`, và `batch`. Mô-đun tổng `core.term.app` tái xuất chúng dưới tên **`sub_none`**, **`sub_from_stream`**, và **`sub_batch`** để tránh xung đột với `core.term.app.command.{none, batch}`.
:::

## Điểm vào {#entry-points}

```verum
/// Điểm vào đồng bộ — chạy vòng lặp thăm dò hợp tác `AppPlan`
/// (`noop_context()`) cùng với đầu vào `EventStream` đồng bộ.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Điểm vào bất đồng bộ — hàm bọc `async fn` ủy thác cho cùng vòng lặp
/// thăm dò đồng bộ đó (hiện chặn luồng gọi mà không nhường quyền).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Lời nhắc tương tác {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Một lời nhắc tương tác kết xuất một khung hình trước khi đọc các sự kiện phím từ đầu vào chuẩn và khôi phục terminal khi thoát. Các lỗi thiết lập, vẽ, nhập liệu và khôi phục terminal được lan truyền qua `IoResult`.

- `select` và `multi_select` trả về các chỉ mục đánh số từ 0; danh sách tùy chọn rỗng trả về `Maybe.None` hoặc danh sách rỗng ngay lập tức mà không mở terminal. Nhấn Escape sẽ hủy với cùng kết quả rỗng đó.
- Trong `confirm`, Enter, Escape, `n`, và `N` trả lời `false`; `y` và `Y` trả lời `true`.
- `input` và `password` sử dụng phép xấp xỉ ranh giới cụm ký tự grapheme (di chuyển và xóa một ký tự cơ sở cùng dấu kết hợp của nó cùng lúc, và hiển thị một ký tự che cho mỗi cụm trong `password`). Enter chấp nhận; Escape trả về văn bản rỗng.
- Vì Escape, tổ hợp phím Alt và chuỗi phím mũi tên dùng chung byte mở đầu `0x1B`, trình đọc lời nhắc chờ tối đa 30 ms cho byte tiếp theo trước khi coi một phím Escape đơn lẻ là lệnh hủy.

## Trợ năng (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` tái xuất `SemanticZone`, `Politeness`, và `write_semantic_zone`. Bốn hàm trợ giúp tiện lợi `mark_*` được mount trực tiếp từ `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Các hàm này phát ra chuỗi OSC 133 được các shell và trình giả lập terminal (iTerm2, WezTerm, Ghostty, Kitty) sử dụng cho việc nhảy giữa các dấu nhắc, chọn vùng đầu ra lệnh và điều hướng bằng trình đọc màn hình.
