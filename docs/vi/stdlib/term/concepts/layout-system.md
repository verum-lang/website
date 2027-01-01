---
sidebar_position: 5
title: Bố cục
description: "Rect, LayoutConstraint, FlexLayout, GridLayout — ba bộ máy bố cục bổ trợ cho nhau."
locale: "vi"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/vi/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Hướng dẫn khái niệm về core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} vượt qua dưới trình thông dịch (partial) cùng với độ bao phủ một phần trong core-tests/term/layout/constraint, trong khi tính tương đương AOT gốc được theo dõi riêng."
---

# Bố cục {#layout}

`core.term.layout` cung cấp ba bộ máy bố cục. Chúng không phải các phương án thay thế lẫn nhau; mỗi bộ là công cụ đúng đắn cho một dạng bài toán khác nhau. Cả ba đều xuất ra các vùng `Rect` (`List<Rect>` từ `TermLayout` và `FlexLayout`, `List<List<Rect>>` từ `GridLayout`), nên bạn có thể tự do lồng ghép và kết hợp chúng trong cùng một giao diện.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Bố cục hàng 1 chiều với thanh bên cố định + khung chính giãn ra.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Lưới 2 chiều bên trong khung chính.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

Các bộ máy bố cục sinh ra các hình chữ nhật theo đơn vị ô terminal và các widget sẽ kết xuất bên trong chúng. Gốc tọa độ nằm ở góc trên bên trái. Tăng `x` dịch chuyển sang phải và tăng `y` dịch chuyển xuống dưới. Cạnh phải và cạnh dưới mang tính loại trừ (exclusive).

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — bộ chia tuyến tính {#constraint-linear-splitter}

Bộ máy đơn giản nhất: chia một `Rect` dọc theo một trục theo danh sách quy tắc định kích thước. `core.term.layout` định nghĩa `LayoutConstraint` và `TermLayout`, đồng thời tái xuất chúng dưới các bí danh rút gọn `Constraint` và `Layout`.

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());
```

Bộ giải xử lý các ràng buộc qua năm lượt tham lam theo thứ tự ưu tiên: `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` lấy chính xác `n` ô (kẹp theo phần không gian còn lại).
- `Min(n)` đảm bảo tối thiểu `n` ô và `Max(n)` giới hạn tối đa `n` ô.
- `Percentage(p)` lấy `p / 100` phần không gian khả dụng (kẹp trong `0..100` và phần không gian còn lại).
- `Ratio(num, den)` lấy `num / den` phần không gian còn lại sau các lượt trước đó.
- `Fill(w)` là biến thể tham lam: tất cả ràng buộc `Fill` chia sẻ phần không gian còn lại theo trọng số `w`, và phần dư làm tròn được gán cho mục `Fill` cuối cùng.

Hãy dùng `TermLayout` khi bạn cần chia theo một chiều (thanh công cụ / vùng chính / dòng trạng thái) và không cần xuống dòng.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C[Container Rect] --> Items
    Items -->|flex-grow/shrink| G[Co giãn]
    Items -->|flex-basis| B[Cơ sở]
    Items -->|justify-content| J[Căn trục chính]
    Items -->|align-items| A[Căn trục phụ]
    A --> Out["List&lt;Rect&gt;"]
```

Đầy đủ CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Bộ dựng `FlexItem` cho từng phần tử: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Thuật toán co/giãn tuân theo đặc tả CSS — các phần tử chạm ngưỡng `min_size` hoặc `max_size` sẽ bị đóng băng, sau đó phần không gian tự do còn lại được phân bổ lại cho các phần tử chưa đóng băng cho tới khi mọi phần tử đều đóng băng hoặc không còn không gian để phân phối.

```verum
let layout = FlexLayout.row()
    .justify(JustifyContent.SpaceBetween)
    .align_items(AlignItems.Center)
    .gap(1);

let items = [
    FlexItem.new().fixed(10),
    FlexItem.new().grow(1.0),
    FlexItem.new().fixed(15),
];

let rects = layout.compute(frame.size(), &items);
```

Hãy dùng `FlexLayout` cho thanh công cụ, các hàng giãn theo chiều ngang, lưới thẻ có tự xuống dòng và mọi bố cục 1 chiều cần kiểm soát độ giãn cho từng phần tử.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Các dải hai chiều với cách định kích thước dải theo phong cách CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // exact cell count
    | Fr(Float)             // fractional remainder
    | MinMax(Int, Int)      // minimum and maximum cell count
    | Auto;                 // treated as Fr(1.0) in layout

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Hãy dùng `GridLayout` (với `.gap(n)`, `.column_gap(n)`, hoặc `.row_gap(n)`) cho bảng điều khiển, biểu mẫu có cột nhãn/giá trị và bất cứ nơi nào bạn muốn các hàng *và* cột thẳng hàng đồng thời.

## Lối tắt {#shortcuts}

Các bố cục phổ biến nhất được dựng sẵn trong `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 60×20 box in middle
```

`percentage_split(area, &pcts)` và `percentage_rows(area, &pcts)` cũng được cung cấp sẵn cho các phép chia theo phần trăm.

## Đáp ứng kích thước {#responsive}

`core.term.layout.responsive` định nghĩa `Breakpoint` như một bản ghi với bốn ngưỡng độ rộng chuẩn: `MOBILE` (`0..79` cột), `TABLET` (`80..119` cột), `DESKTOP` (`120..159` cột) và `WIDE` (`160+` cột).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Hãy dùng `matches_breakpoint` hoặc `responsive` trong `view()` để chọn bố cục khác nhau theo độ rộng terminal:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Phản hồi sự kiện đổi kích thước terminal thông qua `Event.Resize(ResizeEvent)`, hoặc dùng `Subscription.Interval` (`core.term.app.subscription.interval`) cho các bản cập nhật định kỳ.

## Chọn bộ máy bố cục {#choosing-a-layout-engine}

| Bài toán | Bộ máy |
|---|---|
| "Thanh công cụ + vùng chính + thanh trạng thái" | `TermLayout` (`LayoutConstraint`) |
| "Hai cột, bên phải giãn ra" | `FlexLayout` |
| "Xuống dòng các thẻ thành N thẻ mỗi hàng" | `FlexLayout` với `FlexWrap.Wrap` |
| "Khung trái cố định 30 cột, bên phải lấp đầy" | Lối tắt `sidebar_main` |
| "Bảng điều khiển gồm hàng tiêu đề + lưới thẻ" | `TermLayout` + `GridLayout` |
| "Biểu mẫu gồm cột nhãn và cột nhập liệu" | `GridLayout` |
| "Vùng chia hai khung có thể kéo chỉnh kích thước" | Widget [`Split`](../widgets/overview.md) (`TermSplit`) |
