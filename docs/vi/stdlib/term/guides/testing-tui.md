---
sidebar_position: 5
title: Kiểm thử ứng dụng TUI
description: "Kiểm thử đơn vị cho update, kiểm thử ảnh chụp cho view, và kiểm thử tích hợp với terminal ảo."
locale: "vi"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/vi/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Hướng dẫn kiểm thử các mô hình core.term và ảnh chụp nhanh Buffer; core-tests/term/app/command ở mức stable và core-tests/term/app/accessibility đã complete, trong khi các bộ kiểm thử kết xuất Layer 3 và vòng lặp ứng dụng đầy đủ vẫn ở trạng thái unverified trong INVENTORY.md."
---

# Kiểm thử ứng dụng TUI {#testing-tui-applications}

Vì kiến trúc Elm cụ thể hóa các hành động runtime có tác dụng phụ thành các giá trị `Command` và
`view` là một hàm thuần túy, các ứng dụng TUI Verum đặc biệt dễ kiểm thử. Ba
tầng kiểm thử bao phủ toàn bộ ngăn xếp:

## Khởi động nhanh {#quick-start}

Chạy một phép chuyển đổi mô hình tất định trực tiếp trong `main()` mà không cần khởi chạy backend terminal:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Kiểm thử đơn vị `update` {#1-unit-test-update}

Hai mô hình dưới đây là CỦA BẠN, không phải của thư viện — một mô hình TUI là
bất kỳ bản ghi nào mà `update` được triển khai trên đó. Cả `CounterModel`
lẫn `DataModel` đều được viết đầy đủ ở đây để mọi khối kiểm thử trên trang
này có thể đứng độc lập:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // tốt — chúng ta đã yêu cầu một tác vụ
        _ => panic("expected Async"),
    }
}
```

Vì `update` thuần túy, bạn có thể điều khiển toàn bộ hành trình người dùng
bằng một danh sách các `Msg` và khẳng định trạng thái mô hình cuối cùng — không
cần giả lập (mock).

## 2. Kiểm thử ảnh chụp `view` {#2-snapshot-test-view}

Kết xuất vào một bộ đệm có kích thước cố định và so sánh hình chiếu chuỗi của nó:

`Frame` không có hàm tạo công khai — bài kiểm thử không thể tạo ra một `Frame`
— nên kiểm thử ảnh chụp đi xuống một cấp, tới `Buffer` nơi widget kết xuất
vào. `Widget.render(area, buf)` chính là điểm nối:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` cũng cung cấp `from_rect`, `get`, `set_string`, `set_style`, `fill`,
`merge` và `reset`.

:::caution{title="Không có hàm trợ giúp ảnh chụp"}
`snapshot_assert` và `core.test.snapshot` không tồn tại — không có thư mục
`core/test/`. Hãy so sánh với các hằng chuỗi như trên, hoặc tự viết tệp so
sánh; không có thành phần nào trong thư viện tự động thực hiện quy trình
ghi-rồi-đối-chiếu.
:::

## 3. Kiểm thử tích hợp với terminal ảo {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Không có bộ khung terminal ảo"}
`core.term` cung cấp bảy mô-đun con (`raw`, `event`, `style`, `render`,
`layout`, `widget`, và `app`). Thư viện không đi kèm mô-đun `core.term.testing`,
bộ khung terminal ảo, hay bộ thực thi bất đồng bộ dùng đồng hồ giả.
:::

Để kiểm thử chu trình nhiều bước sự kiện → `Msg` → kết xuất ngay trong bộ nhớ,
hãy tạo trực tiếp các giá trị `Event` bằng `KeyEvent.press` (hoặc giải mã các
chuỗi byte thô qua `InputParser` từ `core.term.event`), truyền chúng vào
`handle_event` và `update`, rồi kết xuất mô hình kết quả vào một `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Bất đồng bộ tất định {#deterministic-async}

Vì `core.term.app` không cung cấp bộ thực thi thủ công hay đồng hồ giả, hãy
kiểm thử hành vi bất đồng bộ và định thời bằng cách khẳng định trên các giá trị
`Command` mà `update` trả về (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) và kiểm thử trực tiếp `AppFuture<Msg>` nền hoặc các hàm
trợ giúp.

## Nên kiểm thử gì, nên bỏ qua gì {#what-to-test-what-to-skip}

Nên kiểm thử:

* Mọi chuyển đổi `Msg` → trạng thái trong `update` (luồng chuẩn + trường hợp biên).
* `view` cho từng hình thái quan trọng của mô hình (trống, đang tải, lỗi, có dữ liệu).
* Định tuyến lệnh: đảm bảo `task(...)` (`Command.Async`) và các hàm tạo lệnh
  khác từ `core.term.app.command` được trả về từ đúng các `Msg`.
* Bộ điều phối phím: ánh xạ các đầu vào `Event` / `KeyEvent` sang `Msg` thông
  qua `handle_event`.

Không nên kiểm thử:

* Bản thân vòng lặp sự kiện của runtime (hãy tin tưởng khung làm việc).
* Đầu ra byte chuỗi thoát chính xác (thuật toán diff có thể thay đổi).
* Hành vi phụ thuộc thời gian với đồng hồ thực. Hãy khẳng định trên `Command`
  mà `update` trả về (`Command.Async`, `Command.Tick`) và để phần chờ đợi cho
  runtime. Kiểm tra đó thuần túy, và nó bắt được lỗi chuyển trạng thái mà
  không cần ngủ chờ.

## Ảnh chụp trong CI {#ci-snapshots}

Đưa các ảnh chụp bộ đệm vào git. Khi việc kết xuất thay đổi có chủ đích, hãy
tạo lại bộ đệm lưu trữ một cách thủ công — hiện tại chưa có cờ cập nhật ảnh
chụp — và phần diff trong PR giúp việc xem xét thay đổi từng dòng trở nên rõ ràng.
