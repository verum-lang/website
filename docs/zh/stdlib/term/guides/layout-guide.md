---
sidebar_position: 3
title: "布局实用配方"
description: "使用 Constraint、Flex 与 Grid 解决常见布局模式。"
locale: "zh"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/zh/docs/stdlib/term/guides/layout-guide"
---

# 布局实用配方 {#layout-recipes}

你会反复用到的十种典型布局。

## 页眉 / 主体 / 页脚 {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Min(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

快捷方式：`header_body_footer(area, 3, 1)`。

## 侧边栏 + 主区域 {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

快捷方式：`sidebar_main(area, 25)`。若需要**可调整大小**的侧边栏，请使用 [`Split`](../widgets/overview.md) 小部件。

## 等宽列 {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

快捷方式：`equal_columns(area, 4)`。

## 居中弹框 {#centered-box}

```verum
let pop = centered(area, 60, 20);       // 在 area 中居中放置 60×20 窗口
```

使用 `Flex` 的等价手动布局：

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## 带自适应中间区域的工具栏 {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 左侧按钮
    FlexItem.new().grow(1.0),              // 中间部分——自动拉伸
    FlexItem.new().fixed(15),              // 右侧状态
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## 自动折行卡片 {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

当主轴空间溢出时，卡片会自动折行到新增的行上。

## 带标签列的表单 {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## 仪表盘（页眉 + 2×2 卡片） {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(page[1]);

// grid[0][0]、grid[0][1]、grid[1][0]、grid[1][1] 即为四张卡片区域
```

## 响应式三栏布局 {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // 垂直堆叠
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // 并排显示
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## 可调整大小的分割窗格 {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// 在 handle_event 中：
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## 外边距与内边距 {#margins-and-padding}

`Rect.inner(margin)` 会向内收缩四个边：

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // 上下各 1 行、左右各 2 列内边距
```

`Block` 的边框本身已经会在每侧减去 1 个单元格；额外的内边距会在其基础上继续向内缩进。
