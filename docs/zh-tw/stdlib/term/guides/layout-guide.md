---
sidebar_position: 3
title: 版面配置範本
description: 使用 TermLayout、FlexLayout 與 GridLayout 解決常見的版面配置模式。
locale: "zh-tw"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/zh-tw/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "core.term.layout 實用配置指南；core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已於直譯器下通過（partial），同時 core-tests/term/layout/constraint 具備部分涵蓋，而原生 AOT 一致性仍另行追蹤。"
---

# 版面配置範本 {#layout-recipes}

十個您會一再使用的常見版面配置。

## 快速開始 {#quick-start}

使用 `TermLayout` 將 80×24 的終端機矩形切分為頁首、主體與頁尾，再使用 `FlexLayout` 與 `GridLayout` 細分主體區域：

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

## 頁首 / 主體 / 頁尾 {#header-body-footer}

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

捷徑函式：`header_body_footer(area, 3, 1)`。

## 側邊欄 + 主內容區 {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

捷徑函式：`sidebar_main(area, 25)`。若需要**可調整大小**的側邊欄，請使用 [`Split`](../widgets/overview.md)（`TermSplit`）小工具。

## 等寬欄位 {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

捷徑函式：`equal_columns(area, 4)`（使用 `Fill(1)` 並帶有 1 個儲存格的間距；若希望完全無間隙，請改用 `LayoutConstraint.Ratio(1, 4)` 或省略 `.spacing(1)`）。

## 置中區塊 {#centered-box}

```verum
let pop = centered(area, 60, 20);       // 在 area 中置中的 60×20 視窗
```

使用 `FlexLayout` 手動水平置中的等效寫法（搭配垂直方向的 `FlexLayout.column()` 亦可同時限制高度）：

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## 含彈性中間區域的工具列 {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 左側按鈕
    FlexItem.new().grow(1.0),              // 中間區域 — 自動延展
    FlexItem.new().fixed(15),              // 右側狀態列
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## 自動換行卡片 {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

當主軸空間溢位時，卡片會自動換行至下一列。

## 含標籤欄位的表單 {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## 儀表板（頁首 + 2×2 卡片） {#dashboard-header-2-2-cards}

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

// grid[0][0]、grid[0][1]、grid[1][0]、grid[1][1] 即為四張卡片
```

## 響應式三欄配置 {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // 寬度小於 120 欄 — 垂直堆疊
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 欄以上 — 並排顯示
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## 可調整大小的分割窗格 {#resizable-split-panes}

```verum
// 在 Widget.render(&self, area: Rect, buf: &mut Buffer) 內部：
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// 在 `Model.handle_event(&self, event: Event) -> Maybe<Msg>` 中轉換事件：
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// 在 `Model.update(&mut self, msg: Msg) -> Command<Msg>` 中更動 `self.split_state`：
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

## 外距與內距 {#margins-and-padding}

`Rect.inner(margin)` 會從四邊向內縮減，而 `Block.padding(margin)` 則會在邊框內部套用內距：

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 水平 2 欄、垂直 1 列
```

`Block.inner` 會扣除每個有邊框的側邊各一個儲存格以及任何設定的 `Block.padding`；再呼叫 `body.inner(...)` 則會額外套用一層外距。
