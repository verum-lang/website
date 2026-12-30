---
sidebar_position: 1
title: Tham chiếu API — widget
description: "Tham chiếu đầy đủ chữ ký cho mọi widget trong core.term.widget."
locale: "vi"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/vi/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 trong số 19 widget tích hợp sẵn vượt qua dưới trình thông dịch trong core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas vẫn chưa được xác minh và tính tương đương AOT gốc được theo dõi riêng."
---

# Tham chiếu API — widget {#api-reference-widgets}

Toàn bộ 19 cấu trúc widget và các kiểu trạng thái của chúng đều nằm trong `core.term.widget` và
được tái xuất từ cả `core.term.widget.*` lẫn mô-đun gốc
`core.term.*`. Bốn kiểu sử dụng bí danh ngắn hơn trong các lần tái xuất đó nhưng vẫn
giữ tên đầy đủ trong các mô-đun con lá của chúng: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`), và `TermSplit` (`Split`).
Các kiểu cấu hình đi kèm được tham chiếu bên dưới (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`) được xuất từ `core.term.widget` thay vì `core.term`.
`core.term.app` xuất khung ứng dụng
(`Model`, `Command`, `Subscription`, hộp thoại nhắc lệnh, khả năng truy cập) thay vì
widget. Trang này là tài liệu tham chiếu cô đọng; để xem phần giải thích có hướng dẫn, hãy xem
[danh mục widget](../widgets/overview.md).

## Khởi động nhanh {#quick-start}

Tính toán hình chữ nhật bên trong của một `Block` và kết xuất một `Paragraph` có khung viền vào một `Buffer` ngoài màn hình:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Các giao thức {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` triển khai `Widget` và `Styled`. Các phương thức dựng (builder) tiêu thụ `self` theo
giá trị và trả về `Block`; `inner` mượn `&self`.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Phương thức | Tác dụng |
| --- | --- |
| `Block.new() -> Block` | Tạo một khối với `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` và `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Đặt tiêu đề ở viền trên |
| `.title_alignment(self, align: Alignment) -> Block` | Căn lề tiêu đề (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Chọn các cạnh viền (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, hoặc `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Chọn ký tự đường viền (`None`, `Plain`, `Rounded`, `Double`, `Thick`, hoặc `Custom`) |
| `.border_style(self, style: Style) -> Block` | Đặt kiểu hiển thị áp dụng cho ký tự viền và tiêu đề |
| `.style(self, style: Style) -> Block` | Đặt kiểu tô nền/nội dung (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Thụt lề nội dung bên trong theo `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Tính vùng bên trong còn lại sau khi trừ viền và phần đệm |

## `Paragraph` {#paragraph}

`Paragraph` triển khai `Widget` và `Styled`. `TextSpan` được tái xuất dưới tên
`Span` từ `core.term.widget` và `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Phương thức | Tác dụng |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Tạo đoạn văn bản trống (`Wrap.NoWrap`, `Alignment.Left`, cuộn `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Đặt các dòng được hiển thị |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Chọn chế độ ngắt dòng (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Đặt căn lề ngang cho dòng |
| `.block(self, block: Block) -> Paragraph` | Bọc đoạn văn bản trong một `Block` |
| `.style(self, style: Style) -> Paragraph` | Đặt kiểu nền tảng (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Đặt `(horizontal_offset, vertical_offset)` theo đơn vị ô/dòng |

Tạo một dòng từ các đoạn văn bản có kiểu bằng `Line.from(spans)`, `Line.raw(text)`, hoặc
`Line.styled(text, style)`, hoặc nối tiếp hai giá trị `TextSpan` bằng
`first.then(second)`. Dùng các phương thức sau để kiểm tra đoạn văn bản (span) và dòng (line):

| Phương thức | Kết quả |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Tạo một đoạn văn bản không có kiểu |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Tạo một đoạn văn bản có kiểu |
| `span.content(&self) -> &Text` | Tham chiếu chia sẻ tới `Text` của đoạn |
| `span.style(&self) -> Style` | Bản sao `Style` của đoạn |
| `span.width(&self) -> Int` | Độ rộng hiển thị tính theo số cột terminal |
| `line.spans(&self) -> &[TextSpan]` | Lát cắt chỉ đọc gồm các đoạn theo thứ tự hiển thị |
| `line.width(&self) -> Int` | Tổng độ rộng hiển thị trên tất cả các đoạn |

## `SelectableList` {#selectablelist}

`SelectableList` triển khai `Styled` và `StatefulWidget` với
`type State = ListState`. Cả `new` và `highlight_symbol` đều nhận giá trị sở hữu
(`List<Line>` và `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Phương thức | Tác dụng |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Tạo danh sách từ các mục `Line` sở hữu (ký hiệu mặc định `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Bọc danh sách trong một `Block` |
| `.style(self, style: Style) -> SelectableList` | Đặt kiểu cơ sở (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Đặt kiểu cho hàng đang được chọn |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Đặt tiền tố được vẽ trước hàng đang chọn |
| `ListState.new() -> ListState` | Tạo trạng thái chưa chọn ở vị trí lệch `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Tạo trạng thái với mục `idx` được chọn |
| `state.next(&mut self, total: Int)` | Di chuyển lựa chọn xuống một mục, quay vòng từ `total - 1` về `0` |
| `state.previous(&mut self, total: Int)` | Di chuyển lựa chọn lên một mục, quay vòng từ `0` về `total - 1` |
| `state.unselect(&mut self)` | Đặt lại `selected` thành `Maybe.None` |

## `Table` {#table}

Độ rộng cột là một đối số của hàm tạo — không có phương thức dựng `.widths(...)`.
`TableRow` được tái xuất dưới tên `Row` từ `core.term.widget` và `core.term`;
`TableRow.new` nhận các giá trị `Text` của ô, và `TableCell` biểu diễn một
ô được tạo kiểu riêng lẻ. `Table` triển khai `StatefulWidget` với
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Phương thức | Tác dụng |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Tạo bảng với danh sách hàng và các ràng buộc cột |
| `.header(self, row: TableRow) -> Table` | Đặt hàng tiêu đề tùy chọn |
| `.footer(self, row: TableRow) -> Table` | Đặt hàng chân bảng tùy chọn |
| `.block(self, block: Block) -> Table` | Bọc bảng trong một `Block` |
| `.style(self, style: Style) -> Table` | Đặt kiểu cơ sở của bảng |
| `.highlight_style(self, style: Style) -> Table` | Đặt kiểu áp dụng cho hàng đang chọn |
| `.highlight_symbol(self, sym: Text) -> Table` | Đặt tiền tố cho hàng đang chọn |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Điều khiển việc dành chỗ cho cột tô sáng |
| `.column_spacing(self, spacing: Int) -> Table` | Đặt khoảng cách giữa các cột (mặc định `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Tạo một hàng chưa tạo kiểu từ các chuỗi văn bản |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Tạo một hàng được tạo kiểu đồng nhất |
| `row.height(self, h: Int) -> TableRow` | Đặt chiều cao hàng theo số dòng (mặc định `1`) |
| `row.style(self, s: Style) -> TableRow` | Đặt kiểu cho hàng |
| `row.bottom_margin(self, m: Int) -> TableRow` | Đặt khoảng trống bên dưới hàng (mặc định `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Tạo một ô văn bản thuần |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Tạo một ô có kiểu |
| `TableCell.from_line(line: Line) -> TableCell` | Tạo một ô từ `Line` có sẵn |
| `TableState.new() -> TableState` | Tạo trạng thái bảng chưa chọn |
| `TableState.with_selected(idx: Int) -> TableState` | Tạo trạng thái bảng với hàng `idx` được chọn |
| `state.select(&mut self, index: Maybe<Int>)` | Đặt hoặc xóa hàng đang chọn |
| `state.next(&mut self, total: Int)` | Di chuyển xuống, kẹp giới hạn tại `total - 1` |
| `state.previous(&mut self)` | Di chuyển lên, kẹp giới hạn tại `0` |
| `state.first(&mut self)` | Nhảy tới hàng `0` |
| `state.last(&mut self, total: Int)` | Nhảy tới hàng `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` triển khai `Styled` và `StatefulWidget` với
`type State = TextInputState`. Cả `TextInputState.new()` và
`TextInputState.with_value(value)` đều là các hàm tạo liên kết.

| Phương thức | Tác dụng |
| --- | --- |
| `TextInput.new() -> TextInput` | Tạo ô nhập văn bản một dòng |
| `.block(self, block: Block) -> TextInput` | Bọc ô nhập trong một `Block` |
| `.style(self, style: Style) -> TextInput` | Đặt kiểu cơ sở (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Đặt văn bản hiển thị khi giá trị đang trống |
| `.placeholder_style(self, style: Style) -> TextInput` | Đặt kiểu cho văn bản gợi ý (placeholder) |
| `.cursor_style(self, style: Style) -> TextInput` | Đặt kiểu cho ô con trỏ |
| `.selection_style(self, style: Style) -> TextInput` | Đặt kiểu tô sáng vùng chọn |
| `.mask(self, ch: Char) -> TextInput` | Che mỗi cụm ký tự (grapheme) bằng `ch` (ví dụ: cho mật khẩu) |
| `TextInputState.new() -> TextInputState` | Tạo trạng thái trình soạn thảo trống (giới hạn hoàn tác mặc định `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Tạo trạng thái khởi tạo với `value`, con trỏ ở cuối |
| `state.history_cap(self, cap: Int) -> TextInputState` | Đặt số ảnh chụp hoàn tác tối đa được lưu (kẹp về `>= 1`) |
| `state.has_selection(&self) -> Bool` | Trả về `true` khi điểm neo khác với vị trí con trỏ |
| `state.selection_range(&self) -> (Int, Int)` | Trả về cặp độ lệch byte đã sắp thứ tự `(start, end)` |
| `state.selected_text(&self) -> Text` | Trả về chuỗi con đang được chọn (rỗng nếu không có) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Chọn toàn bộ văn bản hoặc thu gọn vùng chọn về con trỏ |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Lùi hoặc tiến một bước trong lịch sử chỉnh sửa |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Chèn tại con trỏ (thay thế mọi vùng chọn đang hoạt động) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Xóa một cụm ký tự (grapheme) trước hoặc sau con trỏ (hoặc vùng chọn) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Xóa từ trước hoặc sau con trỏ |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Cắt từ con trỏ đến cuối hoặc đầu dòng |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Xóa vùng chọn hoặc xóa toàn bộ bộ đệm |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Di chuyển con trỏ; mở rộng vùng chọn khi `extend_selection` là `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Các hàm trợ giúp bảng tạm (clipboard) ở cấp widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Điều phối các phím tắt Emacs/readline chuẩn; trả về `true` nếu đã xử lý |

Phím tắt mặc định (qua `handle_key`):

| Phím | Hành động |
|---|---|
| Ctrl+A / Home | Đầu dòng |
| Ctrl+E / End | Cuối dòng |
| Ctrl+B / ← | Sang trái một cụm ký tự |
| Ctrl+F / → | Sang phải một cụm ký tự |
| Alt+B / Ctrl+← | Sang trái một từ |
| Alt+F / Ctrl+→ | Sang phải một từ |
| Ctrl+K | Cắt đến cuối dòng |
| Ctrl+U | Cắt về đầu dòng |
| Ctrl+W / Ctrl+Backspace | Xóa từ phía trước |
| Alt+D / Ctrl+Delete | Xóa từ phía sau |
| Ctrl+H / Backspace | Xóa lùi |
| Ctrl+D / Delete | Xóa tới |
| Ctrl+Z | Hoàn tác |
| Ctrl+Y | Làm lại |
| Shift+arrow | Mở rộng vùng chọn |

## `TextArea` {#textarea}

`TextArea` triển khai `Styled` và `StatefulWidget` với
`type State = TextAreaState`. `TextAreaState.new()` và
`TextAreaState.from_text(text)` là các hàm tạo liên kết.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Phương thức: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Phương thức | Tác dụng |
| --- | --- |
| `TextArea.new() -> TextArea` | Tạo trình soạn thảo nhiều dòng (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Bọc trình soạn thảo trong một `Block` |
| `.style(self, st: Style) -> TextArea` | Đặt kiểu cơ sở (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Đặt kiểu cho ô con trỏ |
| `.selection_style(self, s: Style) -> TextArea` | Đặt kiểu tô sáng vùng chọn |
| `.line_numbers(self, on: Bool) -> TextArea` | Bật/tắt rãnh hiển thị số dòng |
| `.line_number_style(self, s: Style) -> TextArea` | Đặt kiểu cho rãnh số dòng |
| `.wrap(self, w: WrapMode) -> TextArea` | Đặt chế độ ngắt dòng hiển thị |
| `.tab_width(self, n: Int) -> TextArea` | Đặt số khoảng trắng hiển thị cho mỗi ký tự tab (kẹp về `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Tạo trạng thái một dòng trống |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Tách `text` theo `'\n'` và đặt con trỏ ở cuối |
| `state.to_text(&self) -> Text` | Ghép các dòng bằng `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Truy vấn trạng thái chọn và các vị trí `(start, end)` đã sắp thứ tự |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Chọn toàn bộ tài liệu hoặc thu gọn vùng chọn |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Đi theo lịch sử chỉnh sửa (giới hạn `64` ảnh chụp) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Chèn văn bản hoặc ngắt dòng tại con trỏ |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Xóa cụm ký tự, ghép dòng, hoặc xóa vùng chọn |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Di chuyển con trỏ kèm tùy chọn mở rộng vùng chọn |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Các hàm trợ giúp bảng tạm trên một hoặc nhiều dòng |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Xử lý điều hướng, chỉnh sửa, Enter, Tab, Ctrl+A/E/Z/Y và Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` triển khai `Styled` và `StatefulWidget` với
`type State = DropdownState`. `DropdownState.new()` và
`DropdownState.with_selected(idx)` là các hàm tạo liên kết.

| Phương thức | Tác dụng |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Tạo widget chọn từ danh sách mục và hàm định dạng nhãn |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Đặt văn bản hiển thị khi chưa có mục nào được chọn (mặc định `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Đặt `Block` tùy chọn bao quanh phần đầu khi đóng |
| `.open_block(self, b: Block) -> Dropdown<T>` | Đặt `Block` bao quanh danh sách bật lên khi mở |
| `.style(self, st: Style) -> Dropdown<T>` | Đặt kiểu cơ sở (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Đặt kiểu cho mục đang được tô sáng trong danh sách bật lên |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Đặt kiểu cho chỉ báo mũi tên mở/đóng |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Đặt kiểu cho văn bản gợi ý (placeholder) |
| `.search_style(self, s: Style) -> Dropdown<T>` | Đặt kiểu cho dấu nhắc tìm kiếm gia tăng |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Đặt số hàng bật lên hiển thị tối đa (mặc định `8`, kẹp về `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Bật/tắt lọc chuỗi con không phân biệt hoa thường |
| `DropdownState.new() -> DropdownState` | Tạo trạng thái danh sách thả xuống đang đóng và chưa chọn |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Tạo trạng thái đang đóng với mục `idx` được chọn sẵn |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Mở hoặc đóng danh sách bật lên (đóng sẽ xóa văn bản tìm kiếm) |
| `state.selected_index(&self) -> Maybe<Int>` | Trả về chỉ số của mục đang chọn trong `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Xử lý Enter/Space/Escape/các phím mũi tên/PageUp/PageDown/Home/End và nhập liệu tìm kiếm |

## `TermSplit` {#termsplit}

`TermSplit` được tái xuất dưới tên `Split` từ `core.term.widget` và `core.term`.
Thay vì triển khai trực tiếp `Widget`, nó tính toán các hình chữ nhật khung bằng
`layout` và vẽ thanh phân cách bằng `render_divider`. Kích thước khung nằm trên
`SplitState` (`SplitState.ratio` hoặc `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Phương thức | Tác dụng |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Khung trái/phải ngăn cách bởi đường chia dọc (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Khung trên/dưới ngăn cách bởi đường chia ngang |
| `.divider_style(self, s: Style) -> TermSplit` | Đặt kiểu thanh phân cách khi nhàn rỗi |
| `.dragging_style(self, s: Style) -> TermSplit` | Đặt kiểu thanh phân cách khi đang kéo |
| `.show_divider(self, on: Bool) -> TermSplit` | Hiện hoặc ẩn thanh phân cách |
| `.divider_width(self, w: Int) -> TermSplit` | Đặt độ dày thanh phân cách theo số ô (mặc định `1`, kẹp về `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Đặt kích thước tối thiểu của khung thứ nhất |
| `.min_second(self, n: Int) -> TermSplit` | Đặt kích thước tối thiểu của khung thứ hai |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Tính các hình chữ nhật `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Vẽ thanh phân cách vào hình chữ nhật của nó |
| `SplitState.ratio(r: Float) -> SplitState` | Khởi tạo tỷ lệ khung thứ nhất, kẹp trong `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Khởi tạo số ô cố định cho khung thứ nhất (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Điều chỉnh vị trí thanh phân cách thêm `delta` ô trong giới hạn |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Chuyển đổi chế độ định cỡ và giá trị |
| `state.focus_next(&mut self)` | Chuyển đổi `focused_pane` giữa `0` và `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Xử lý thay đổi kích thước bằng `Ctrl+Arrow` dọc theo trục chia |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Theo dõi thao tác kéo bằng nút chuột trái trên thanh phân cách |

## Các widget khác {#other-widgets}

Các widget còn lại được tài liệu hóa kèm ví dụ trong
[danh mục widget](../widgets/overview.md). Mỗi widget triển khai `Widget` hoặc
`StatefulWidget`; các hàm tạo và phương thức cấu hình chính của chúng gồm:

| Widget | Giao thức | Hàm tạo & ghi chú |
| --- | --- | --- |
| `TermGauge` (tái xuất là `Gauge`) | `Widget` | `TermGauge.new()` — nối chuỗi `.ratio(Float)` hoặc `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` hoặc `Tabs.from_lines(titles: List<Line>)` — nối chuỗi `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` hoặc `Scrollbar.horizontal()` (không có `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — nối chuỗi `.mode(CanvasMode)` (chế độ điều phối được `render` sử dụng), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (lưu ý: `.marker(Marker)` được lưu lại nhưng hiện tại bị `render` bỏ qua) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` hoặc `Sparkline.empty()` — nối chuỗi `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` hoặc `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` hoặc `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` hoặc `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` hoặc `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` hoặc các hàm rút gọn `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (không có `Notification.new`) |
