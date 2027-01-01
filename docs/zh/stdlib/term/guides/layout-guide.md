---
sidebar_position: 3
title: 布局食谱
description: 使用 TermLayout、FlexLayout 与 GridLayout 解决常见布局模式。
locale: "zh"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/zh/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "core.term.layout 常用布局方案指南；core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已在解释器下通过（partial），同时 core-tests/term/layout/constraint 具备部分覆盖，而原生 AOT 对等性仍另行跟踪。"
---

# 布局食谱 {#layout-recipes}

十种你会反复用到的经典布局。

## 快速开始 {#quick-start}

使用 `TermLayout` 将一个 80×24 的终端矩形拆分为页眉、主体与页脚，再使用 `FlexLayout` 与 `GridLayout` 细分主体区域：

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

## 页眉 / 主体 / 页脚 {#header-body-footer}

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

快捷函数：`header_body_footer(area, 3, 1)`。

## 侧边栏 + 主区域 {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

快捷函数：`sidebar_main(area, 25)`。若需要**可调整宽度**的侧边栏，请使用 [`Split`](../widgets/overview.md)（`TermSplit`）组件。

## 等宽分栏 {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

快捷函数：`equal_columns(area, 4)`（采用 `Fill(1)` 并带 1 单元格间距；若需零间距，可使用 `LayoutConstraint.Ratio(1, 4)` 或省略 `.spacing(1)`）。

## 居中弹窗 {#centered-box}

```verum
let pop = centered(area, 60, 20);       // 在 area 中居中放置 60×20 窗口
```

使用 `FlexLayout` 手动居中（组合纵向 `FlexLayout.column()` 与横向 `FlexLayout.row()` 同时约束高度与宽度）：

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## 中间弹性伸缩的工具栏 {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 左侧按钮区
    FlexItem.new().grow(1.0),              // 中间——弹性伸展
    FlexItem.new().fixed(15),              // 右侧状态区
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## 自动换行卡片 {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

当主轴空间不足时，卡片会自动折行至新行。

## 带标签列的表单 {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## 仪表盘（页眉 + 2×2 卡片） {#dashboard-header-2-2-cards}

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

// grid[0][0]、grid[0][1]、grid[1][0]、grid[1][1] 为四张卡片区域
```

## 响应式三栏布局 {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // 宽度不足 120 列——纵向堆叠
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 列及以上——横向并排
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## 可调整大小的分隔面板 {#resizable-split-panes}

```verum
// 在 Widget.render(&self, area: Rect, buf: &mut Buffer) 内部：
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// 在 `Model.handle_event(&self, event: Event) -> Maybe<Msg>` 中转换事件：
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// 在 `Model.update(&mut self, msg: Msg) -> Command<Msg>` 中修改 `self.split_state`：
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

## 外边距与内边距 {#margins-and-padding}

`Rect.inner(margin)` 向内缩进四条边，`Block.padding(margin)` 则在边框内侧施加内边距：

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 水平 2 列、垂直 1 行
```

`Block.inner` 会扣除有边框各边的 1 个单元格以及配置的 `Block.padding`；再调用 `body.inner(...)` 即可在其内部叠加额外留白。
