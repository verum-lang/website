---
sidebar_position: 3
title: "Tham chiếu API — bố cục"
description: "Các kiểu bố cục terminal: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout và Responsive."
locale: "vi"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/vi/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} vượt qua dưới trình thông dịch (partial) cùng với độ bao phủ một phần trong core-tests/term/layout/constraint; tính tương đương AOT gốc được theo dõi riêng."
---

# Tham chiếu API — bố cục {#api-reference-layout}

Tất cả các kiểu đều nằm trong `core.term.layout`. Xem [trang khái niệm bố
cục](../concepts/layout-system.md) để biết hướng dẫn sử dụng.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

Một hình chữ nhật bao phủ một khoảng nửa mở các ô terminal. Khởi tạo nó bằng
`Rect.new(x, y, width, height)`. Tọa độ gốc là số có dấu và có thể ghi. Hàm
tạo giới hạn các kích thước âm về 0. Đọc kích thước bằng `width()` và
`height()`. Mô-đun `core.term.layout.rect` cũng cung cấp `Position`
(`{ public x: Int, public y: Int }`) với `Position.new(x, y)`,
`Position.origin()`, và `distance(&other)` cho khoảng cách Manhattan.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| Thao tác | Kết quả |
| --- | --- |
| `left()`, `top()` | Tọa độ của ô đầu tiên |
| `right()`, `bottom()` | Tọa độ kết thúc (không bao gồm) |
| `area()`, `is_empty()` | Số lượng ô và kiểm tra xem có chiều nào bằng 0 hay không |
| `contains(x, y)`, `clamp_position(x, y)` | Kiểm tra điểm có nằm trong hay giới hạn một vị trí vào biên. Trục rỗng sẽ giới hạn về tọa độ gốc của nó. |
| `inner(margin)`, `centered(width, height)` | Thu hẹp biên vào trong hoặc căn giữa một hình chữ nhật có kích thước vừa bên trong |
| `intersection(&other)`, `union(&other)` | Phần giao hoặc hình chữ nhật bao ngoài |
| `split_horizontal(at)`, `split_vertical(at)` | Hai hình chữ nhật được tách tại vị trí bù đã giới hạn từ cạnh trái hoặc cạnh trên |

## `Margin` {#margin}

Các trường có dấu gồm `top`, `right`, `bottom`, và `left`. Dùng `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)`, hoặc
`Margin.symmetric(horizontal, vertical)`. Các phương thức `total_horizontal()`
và `total_vertical()` tính tổng các cạnh tương ứng.

## `LayoutConstraint` {#layoutconstraint}

Dùng `LayoutConstraint` và `TermLayout` cho bố cục terminal. `core.term.layout`
cũng tái xuất các bí danh rút gọn `Constraint` và `Layout`, tuy nhiên các tên
trần `Constraint` và `Layout` cũng tồn tại trong các mô-đun stdlib khác
(`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout`, và `core.math.tensor.Layout`).
Chọn trục chia thông qua hàm tạo (`TermLayout.horizontal()` hoặc
`TermLayout.vertical()`).

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| Phương thức | Tác dụng |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Tạo bố cục ngang chia chiều rộng thành các cột |
| `TermLayout.vertical() -> TermLayout` | Tạo bố cục dọc chia chiều cao thành các hàng |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Thiết lập các ràng buộc kích thước cho từng khung |
| `.margin(m: Margin) -> TermLayout` | Thiết lập lề ngoài thu vào trước khi chia |
| `.flex(f: Flex) -> TermLayout` | Thiết lập chế độ phân phối không gian trống |
| `.spacing(n: Int) -> TermLayout` | Thiết lập khoảng cách theo ô giữa các khung liền kề |
| `.split(&self, area: Rect) -> List<Rect>` | Giải các ràng buộc qua năm lượt ưu tiên và trả về một `Rect` cho mỗi ràng buộc |

## Bố cục Flex {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| Phương thức | Tác dụng |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Tạo bộ chứa flex hướng hàng với căn chỉnh mặc định và không xuống dòng |
| `FlexLayout.column() -> FlexLayout` | Tạo bộ chứa flex hướng cột |
| `.wrap(w: FlexWrap) -> FlexLayout` | Điều khiển một dòng hay xuống dòng cho các dòng flex |
| `.justify(j: JustifyContent) -> FlexLayout` | Phân phối phần không gian còn lại dọc theo trục chính |
| `.align_items(a: AlignItems) -> FlexLayout` | Thiết lập căn chỉnh mặc định theo trục phụ cho các phần tử |
| `.align_content(ac: AlignContent) -> FlexLayout` | Phân phối các dòng đã xuống hàng dọc theo trục phụ |
| `.gap(n: Int) -> FlexLayout` | Thiết lập khoảng cách theo ô giữa các phần tử liền kề |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Tính toán các hình chữ nhật đã định vị cho tất cả phần tử |
| `FlexItem.new() -> FlexItem` | Tạo phần tử mặc định (`basis` là `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Thiết lập trọng số mở rộng (flex-grow) |
| `.shrink(f: Float) -> FlexItem` | Thiết lập trọng số thu nhỏ (flex-shrink) |
| `.fixed(n: Int) -> FlexItem` | Thiết lập `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Thiết lập `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Thiết lập kích thước tối thiểu trên trục chính |
| `.max(n: Int) -> FlexItem` | Thiết lập kích thước tối đa trên trục chính |
| `.align(a: AlignItems) -> FlexItem` | Ghi đè căn chỉnh trên trục phụ cho phần tử này |

## Bố cục lưới (Grid) {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| Phương thức | Tác dụng |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Tạo một lưới từ các rãnh cột và hàng tường minh |
| `.column_gap(gap: Int) -> GridLayout` | Thiết lập khoảng cách theo ô giữa các cột (giới hạn `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Thiết lập khoảng cách theo ô giữa các hàng (giới hạn `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Thiết lập cả khoảng cách cột và hàng (giới hạn `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Giải các rãnh và trả về lưới 2 chiều được đánh chỉ số dạng `[row][column]` |

## Hàm rút gọn {#shortcuts}

Tất cả các hàm trợ giúp tiện ích nằm trong `core.term.layout.shortcuts` và
được tái xuất từ `core.term.layout`. `equal_columns` áp dụng khoảng cách 1 ô
giữa các cột; `equal_rows` dùng khoảng cách bằng 0.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Đáp ứng theo kích thước {#responsive}

`Breakpoint` là một bản ghi mang `public min_width: Int` và `public name: Text` (triển khai `PartialEq`, `Eq`, `Clone`, và `Debug`), còn bốn cấp
tiêu chuẩn là các hằng số mô-đun để ứng dụng có thể định nghĩa các điểm ngắt
tùy chỉnh bên cạnh chúng. `core.term.layout` tái xuất `Breakpoint`, `MOBILE`,
`TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint`, và `responsive`;
`matches_breakpoint` và `responsive4` được nhập từ
`core.term.layout.responsive`.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

Các ngưỡng: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — ranh giới
rộng nhất là 160 cột, và `current_breakpoint` so sánh với `min_width` từ mức
rộng nhất trở xuống.
