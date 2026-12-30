---
sidebar_position: 1
title: Danh mục widget
description: Tổng quan nhanh mọi widget tích hợp sẵn, kèm ví dụ tối giản cho từng widget.
locale: "vi"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/vi/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Danh mục 19 widget tích hợp sẵn trong core.term.widget; 18 trong số 19 bộ kiểm thử widget vượt qua dưới trình thông dịch trong core-tests/term/widget/*, trong khi widget/canvas vẫn chưa được xác minh và tính tương đương AOT gốc được theo dõi riêng."
---

# Danh mục widget {#widget-catalogue}

`core.term.widget` cung cấp mười chín widget có thể kết hợp với nhau. Mười tám widget triển khai
`Widget` (phi trạng thái) hoặc `StatefulWidget` (có kiểu `State` liên kết);
`TermSplit` tính toán các hình chữ nhật khung thông qua `layout` và vẽ thanh phân cách thông qua
`render_divider`. Bốn kiểu cũng có các bí danh tái xuất ngắn hơn trong
`core.term.widget` và `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`), và `TermSplit` (`Split`).

## Khởi động nhanh {#quick-start}

Kết hợp một khung `Block` bo góc và một `Paragraph` có kiểu dáng rồi kết xuất chúng vào một `Buffer` không đầu (headless):

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## Bộ chứa & khung viền {#containers-framing}

### `Block` {#block}
Viền + tiêu đề + phần đệm, widget tạo khung phổ dụng.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Để dùng viền tùy chỉnh, truyền `BorderType.Custom { chars }` vào
`border_type`. Khởi tạo `chars` là một bản ghi `BorderChars` có ký tự cho từng
cạnh (`top`, `bottom`, `left`, `right`) và từng góc (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Hai khung với thanh phân cách tương tác (ngang hoặc dọc). Kích thước nằm trên
`SplitState` (`SplitState.ratio` hoặc `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Văn bản {#text}

### `Paragraph` {#paragraph}
Văn bản nhiều dòng có kiểu với `NoWrap`, `CharWrap`, hoặc `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Danh sách & bảng {#lists-tables}

Bên trong `Model.view(&self, frame: &mut Frame)`, kết xuất các widget có trạng thái bằng `frame.render_stateful_widget(widget, area, &mut state)` (hoặc kết xuất trực tiếp vào một `&mut Buffer` độc lập trong kiểm thử đơn vị và pipeline tùy chỉnh, hoặc mượn `frame.buffer_mut()` cho các hàm hỗ trợ như `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Danh sách cuộn chọn đơn. `new` và `highlight_symbol` nhận các giá trị sở hữu
(`List<Line>` và `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Các hàng có cấu trúc với độ rộng `LayoutConstraint` cho từng cột. Các độ rộng là
một đối số của hàm tạo — không có phương thức dựng `.widths(…)` — và kiểu hàng
là `TableRow` (tái xuất dưới tên `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Các mục lồng nhau hỗ trợ mở rộng/thu gọn, đường nối và lựa chọn theo đường dẫn.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Nhập liệu {#input}

### `TextInput` {#textinput}
Trình soạn thảo một dòng có chọn vùng, hoàn tác/làm lại, bảng tạm, con trỏ theo cụm ký tự (grapheme), và
phím tắt Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Trình soạn thảo nhiều dòng lưu trữ dạng mảng dòng, có số dòng và giãn nở tab.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget chọn có tùy chọn tìm kiếm gia tăng.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Trình đơn dọc có trình đơn con, phím tắt, mục bị vô hiệu hóa và đường phân cách.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
Cửa sổ hộp thoại kèm các nút bấm.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Tiến trình & phản hồi {#progress-feedback}

### `Gauge` {#gauge}
Thanh tiến trình mượt (8 mức phân chia trong ô ▏▎▍▌▋▊▉█). `TermGauge` được tái xuất dưới tên
`Gauge` và nhận `.percent(Int)` hoặc `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Hoạt ảnh theo khung hình (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, cùng với
`SpinnerFrames.dots_pulse()` qua `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Thông báo nhanh (toast) kèm mức nghiêm trọng `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Thanh chỉ báo cuộn mảnh (dọc hoặc ngang).

```verum
// Hướng quyết định hàm tạo; không có `Scrollbar.new`, và
// `ScrollbarOrientation` có hai biến thể — Vertical và Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Biểu đồ {#charts}

### `Sparkline` {#sparkline}
Biểu đồ cột gọn sử dụng các khối Unicode 8 mức.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Biểu đồ cột theo nhóm với nhãn và giá trị cho từng cột, theo chiều dọc hoặc ngang.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Một ô Braille chứa 2×4 chấm, một ô nửa khối chứa 1×2 điểm ảnh, và một
ô khối chứa một điểm ảnh. Cả hai đầu mút của mỗi khoảng tọa độ thế giới đều
hiển thị. Giá trị x nhỏ nhất ánh xạ tới điểm ảnh ngoài cùng bên trái và giá trị y nhỏ nhất ánh xạ tới
điểm ảnh dưới cùng. Đường thẳng bao gồm cả hai điểm đầu mút.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Trong trình thông dịch VBC (mã byte Verum), việc giải phóng một canvas đang sở hữu một hình khối có thể báo lỗi
`typed destruction lacks a concrete owned declaration` khi hình khối đó bị
hủy (drop).

## Điều hướng {#navigation}

### `Tabs` {#tabs}
Thanh thẻ một hàng kèm dấu phân cách.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Để xem đầy đủ chữ ký của hàm tạo, phương thức dựng và phương thức trạng thái trên mọi widget,
xem [Tham chiếu API — widget](../reference/api-widgets).
