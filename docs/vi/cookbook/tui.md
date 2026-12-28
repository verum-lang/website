---
title: TUI đơn giản với vòng lặp Elm
description: "Model / update / view — bộ đếm tương tác với core.term."
locale: "vi"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/vi/docs/cookbook/tui"
---

# Một TUI tối giản {#a-minimal-tui}

Mô-đun `core.term` của Verum tuân theo kiến trúc Elm: một **Model** lưu giữ trạng thái, **`update(&mut self, msg)`** cập nhật trạng thái và trả về một `Command`, và **`view(&self, frame)`** kết xuất model vào một `Frame`.

### Toàn bộ chương trình {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Chạy chương trình:

```bash
$ verum run --release
```

Bạn sẽ thấy:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Nhấn **Up** / **Down** (hoặc `+` / `-`) để thay đổi bộ đếm, **R** để đặt lại, **Q** / **Esc** (hoặc **Ctrl+C**) để thoát. Dùng `run_async(model).await` khi điều khiển một TUI từ điểm vào `async`.

### Ba thành phần {#the-three-pieces}

**1. Model + `Msg`**. Kiểu bản ghi `Counter` và kiểu tổng `Msg` liệt kê mọi chuyển đổi trạng thái. `Model` khai báo `type Msg;`.

**2. `update`**. Chuyển đổi trạng thái: biến đổi `self` và trả về một `Command<Msg>` mô tả bất kỳ tác dụng phụ nào. `none()` trả về `Command.Noop`; `quit()` trả về `Command.Quit` để thoát gọn gàng.

**3. `view`**. Hàm kết xuất thuần túy: trạng thái → `Frame` được vẽ. Các widget không trạng thái được kết xuất thông qua `f.render_widget(&widget, area)`, và các vùng hiển thị được phân chia bằng `core.term.layout`.

Đầu vào từ terminal (bàn phím, chuột, thay đổi kích thước, dán, tiêu điểm) đi qua `handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Các nguồn dựa trên thời gian và luồng sử dụng `subscriptions(&self) -> Subscription<Self.Msg>` với `core.term.app.subscription.{interval, every, once, from_stream, batch}` (được tái xuất từ `core.term.app` dưới tên `interval`, `every`, `once`, `sub_from_stream` và `sub_batch`).

### Phân lớp các widget {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // đầu trang
            LayoutConstraint.Fill(1),       // phần thân
            LayoutConstraint.Length(1),     // thanh trạng thái
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Danh sách có thể cuộn {#scrollable-list}

`SelectableList` triển khai `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`) và nhận một `List<Line>` được sở hữu. Vì bộ đệm nội bộ của `Frame` là riêng tư, hãy bọc các widget có trạng thái trong một bộ điều hợp `Widget` có phương thức `render` nhận `buf: &mut Buffer`, rồi gọi `f.render_widget(&adapter, area)`:

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Theo dõi chỉ mục đang được chọn trong model của bạn (hoặc điều khiển `ListState.previous(total)` / `ListState.next(total)` khi kết xuất trực tiếp ra một `Buffer`) và truyền bộ điều hợp vào `f.render_widget(&list_view, f.size())` bên trong `Model.view`.

### Lệnh bất đồng bộ {#async-commands}

Kích hoạt tác vụ trì hoãn từ `update` bằng cách trả về `Command.Async` với một kiểu triển khai `AppFuture<Msg>` (được vòng lặp thời gian chạy thăm dò cộng tác thông qua `poll_msg`), hoặc `Command.Perform(fn)` cho một hàm đồng bộ không tham số:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

Khi `poll_msg` phân giải thành `Poll.Ready(msg)`, thời gian chạy sẽ định tuyến `msg` quay trở lại `Model.update`.

### Ô nhập văn bản {#text-input}

`TextInputState` cung cấp khả năng chỉnh sửa một dòng theo kiểu Emacs thông qua `handle_key(ke: KeyEvent) -> Bool`, cùng với `select_all()`, `copy()` và `clear()`. Chuyển tiếp các sự kiện phím từ `handle_event`:

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

Giống như `SelectableList`, `TextInput` triển khai `StatefulWidget` và kết xuất bằng `TextInput.new().placeholder("type a name").render(area, buf, &mut state)` lên một `&mut Buffer`.

### Chủ đề màu sắc {#colour-themes}

`Theme` cung cấp `Theme.dark()`, `Theme.light()` và `Theme.auto_detect(bg_color: Maybe<Rgb>)`. Truy vấn các kiểu ngữ nghĩa theo tên vai trò thông qua `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`, `primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`, `success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`, `text_muted`, `text_highlight`, `selection`, `cursor`; tên không xác định sẽ trả về `Style.new()`).

```verum
let theme = Theme.dark();          // hoặc Theme.light()
// hoặc theo màu nền terminal được báo cáo qua OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Tùy chỉnh từng widget riêng lẻ bằng cách vá (patch) hoặc ghi đè Style của một vai trò
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Các trường vai trò của `Theme` là riêng tư đối với `core.term.style.theme`; hãy tùy chỉnh kiểu cho từng widget bằng cách dẫn xuất từ `theme.role(&name)` cùng các trình dựng `Style` và `.patch(...)`.

### Xem thêm {#see-also}

- **[term](/vi/docs/stdlib/term)** — khung TUI 7 tầng với đầy đủ mọi widget.
- **[Ngôn ngữ → Bất đồng bộ & đồng thời](/vi/docs/language/async-concurrency)** — future, luồng (stream) và lập lịch cộng tác mà `Command.Async` và `Subscription` xây dựng trên đó.
