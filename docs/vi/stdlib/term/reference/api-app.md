---
sidebar_position: 2
title: "Tham chiếu API — khung làm việc ứng dụng"
description: "Các thành phần Model, Command, Subscription, run và run_async."
locale: "vi"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/vi/docs/stdlib/term/reference/api-app"
---

# Tham chiếu API — khung làm việc ứng dụng {#api-reference-application-framework}

Tất cả các ký hiệu đều nằm trong `core.term.app`; phần lớn được tái xuất từ
`core.term.app.*`.

## Giao thức `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// các hàm tạo
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// các bộ tổ hợp
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // phân nhánh song song; hấp thụ Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // tuần tự; làm phẳng Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Điểm vào {#entry-points}

```verum
/// Điểm vào đồng bộ — chặn trên runtime bất đồng bộ bên trong.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Điểm vào bất đồng bộ — tích hợp với các future của người dùng qua select / join.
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

Một lời nhắc tương tác kết xuất một khung hình trước khi đọc sự kiện phím tiếp
theo từ đầu vào chuẩn. Khi thoát, nó cố gắng khôi phục lại terminal. Các lỗi
thiết lập, vẽ và nhập liệu được lan truyền qua `IoResult`. Nếu câu trả lời đã
được chấp nhận hoặc bị hủy, một lỗi khi khôi phục vẫn được trả về cho bên gọi.

Cả hai hàm lựa chọn đều trả về chỉ số đánh số từ 0. Danh sách tùy chọn rỗng trả
về `Maybe.None` hoặc một danh sách rỗng ngay lập tức. Phím Escape trả về các
giá trị tương tự. Trong `confirm`, Enter, Escape và `n` trả lời `false`, trong
khi `y` trả lời `true`. Cả hai chữ cái cũng chấp nhận chữ hoa.

`input` và `password` sử dụng phép xấp xỉ ranh giới cụm ký tự của widget văn
bản. Ví dụ, chúng di chuyển và xóa một chữ cái cùng với dấu kết hợp của nó
cùng lúc, và `password` hiển thị một ký tự che cho cặp đó. Enter trả về văn
bản đã chỉnh sửa và sự kiện Escape trả về văn bản rỗng.

Một terminal có thể gửi cùng một byte mở đầu cho Escape, Alt và các phím mũi
tên. Trình đọc sự kiện chờ tối đa 30 mili giây cho byte tiếp theo. Nhấn riêng
phím Escape sẽ hủy lời nhắc sau khoảng thời gian đó.

## Trợ năng {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Các hàm này phát ra chuỗi OSC 133; các shell tích hợp (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) sử dụng chúng cho ngữ nghĩa bộ đệm cuộn lại (scrollback) và
tích hợp trình đọc màn hình.
