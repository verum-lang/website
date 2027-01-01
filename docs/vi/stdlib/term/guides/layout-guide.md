---
sidebar_position: 3
title: Công thức bố cục
description: "Các mẫu bố cục phổ biến được giải quyết với TermLayout, FlexLayout và GridLayout."
locale: "vi"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/vi/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Hướng dẫn các mẫu bố cục của core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} vượt qua dưới trình thông dịch (partial) cùng với độ bao phủ một phần ở core-tests/term/layout/constraint, trong khi tính tương đương AOT gốc được theo dõi riêng."
---

# Công thức bố cục {#layout-recipes}

Mười mẫu bố cục bạn sẽ sử dụng lặp đi lặp lại.

## Khởi động nhanh {#quick-start}

Chia một hình chữ nhật terminal 80×24 thành đầu trang, thân và chân trang bằng `TermLayout`, sau đó chia nhỏ phần thân bằng `FlexLayout` và `GridLayout`:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## Đầu trang / thân / chân trang {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Hàm rút gọn: `header_body_footer(area, 3, 1)`.

## Thanh bên + vùng chính {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Hàm rút gọn: `sidebar_main(area, 25)`. Để tạo thanh bên **có thể đổi kích thước**,
hãy dùng widget [`Split`](../widgets/overview.md) (`TermSplit`).

## Các cột bằng nhau {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Hàm rút gọn: `equal_columns(area, 4)` (dùng `Fill(1)` với khoảng cách 1 ô;
dùng `LayoutConstraint.Ratio(1, 4)` hoặc bỏ `.spacing(1)` nếu bạn muốn không
có khoảng trống).

## Hộp căn giữa {#centered-box}

```verum
let pop = centered(area, 60, 20);       // cửa sổ 60×20 căn giữa trong area
```

Cách căn giữa ngang thủ công tương đương bằng `FlexLayout` (kết hợp với
`FlexLayout.column()` theo chiều dọc để ràng buộc cả chiều cao):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Thanh công cụ có phần giữa co giãn {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // các nút bên trái
    FlexItem.new().grow(1.0),              // phần giữa — mở rộng
    FlexItem.new().fixed(15),              // trạng thái bên phải
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Thẻ tự động xuống dòng {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Các thẻ sẽ tự xuống các hàng bổ sung khi trục chính bị tràn.

## Biểu mẫu có cột nhãn {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Bảng điều khiển (đầu trang + lưới thẻ 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] là bốn thẻ
```

## Ba cột đáp ứng theo kích thước {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Hẹp hơn 120 cột — xếp chồng theo chiều dọc
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // Từ 120 cột trở lên — đặt cạnh nhau
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Các khung chia có thể đổi kích thước {#resizable-split-panes}

```verum
// Bên trong Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Chuyển đổi sự kiện trong `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Thay đổi `self.split_state` trong `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## Lề ngoài và khoảng đệm trong {#margins-and-padding}

`Rect.inner(margin)` thu nhỏ cả bốn cạnh, còn `Block.padding(margin)` áp
dụng khoảng đệm bên trong đường viền:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 cột ngang, 1 hàng dọc
```

`Block.inner` trừ đi một ô cho mỗi cạnh có viền cùng bất kỳ `Block.padding` nào
đã cấu hình; gọi thêm `body.inner(...)` sẽ áp dụng phần lề bổ sung lên trên.
