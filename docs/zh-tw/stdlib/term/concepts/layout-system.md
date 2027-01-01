---
sidebar_position: 5
title: "佈局"
description: "Rect、LayoutConstraint、FlexLayout、GridLayout — 三種互補的佈局引擎。"
locale: "zh-tw"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/zh-tw/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "core.term.layout 的概念指南；core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已於直譯器下通過（partial），同時 core-tests/term/layout/constraint 具部分涵蓋率，而原生 AOT 一致性另行追蹤。"
---

# 佈局 {#layout}

`core.term.layout` 隨附三種佈局引擎。它們並非彼此互斥的替代方案，而是分別針對不同形態問題的合適工具。這三種引擎皆輸出 `Rect` 區域（`TermLayout` 與 `FlexLayout` 輸出 `List<Rect>`，`GridLayout` 輸出 `List<List<Rect>>`），因此你可以在單一檢視中自由巢狀與混用它們。

## 快速開始 {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 一維列佈局：固定側邊欄 + 可延伸的主窗格。
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // 主窗格內的二維格線。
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

佈局引擎會在終端機儲存格座標系中產生矩形，元件則在這些矩形內進行繪製。原點位於左上角。增加 `x` 向右移動，增加 `y` 向下移動。右邊界與下邊界皆為不包含（exclusive）。

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — 線性分割器 {#constraint-linear-splitter}

最簡單的引擎：依據一組尺寸規則沿單一軸線分割一個 `Rect`。`core.term.layout` 定義了 `LayoutConstraint` 與 `TermLayout`，同時也以簡寫別名 `Constraint` 與 `Layout` 重新匯出它們。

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

求解器會依優先順序執行五階段貪婪運算來解析條件：
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`。

- `Length(n)` 取得確切的 `n` 個儲存格（受限於剩餘空間）。
- `Min(n)` 保證至少 `n` 個儲存格，而 `Max(n)` 則將上限設為 `n` 個儲存格。
- `Percentage(p)` 取得可用空間的 `p / 100`（受限於 `0..100` 與剩餘空間）。
- `Ratio(num, den)` 取得先前述階段之後剩餘空間的 `num / den`。
- `Fill(w)` 是貪婪變體：所有 `Fill` 條件會依權重 `w` 分配剩餘空間，任何捨入餘數都會指派給最後一個 `Fill` 項目。

當你需要一維分割（工具列／主區域／狀態列）且不需要換行時，請使用 `TermLayout`。

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["容器 Rect"] --> Items
    Items -->|flex-grow/shrink| G["擴展／收縮"]
    Items -->|flex-basis| B["基準尺寸"]
    Items -->|justify-content| J["主軸對齊"]
    Items -->|align-items| A["交錯軸對齊"]
    A --> Out["List&lt;Rect&gt;"]
```

完整的 CSS Flexbox：

* `FlexDirection`：`Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`：`NoWrap | Wrap | WrapReverse`
* `JustifyContent`：`FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`：`Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`：`FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`：`Auto | Fixed(Int) | Percentage(Int)`
* 個別項目 `FlexItem` 建構器：`.fixed(n)`、`.percentage(p)`、`.grow(g)`、`.shrink(s)`、`.min(n)`、`.max(n)`、`.align(alignment)`。

擴展／收縮（grow/shrink）演算法遵循 CSS 規範——觸及 `min_size` 或 `max_size` 上下限的項目會被凍結，隨後剩餘的自由空間會重新分配給未凍結的項目，直到所有項目都被凍結或沒有更多空間可分配為止。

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

需要工具列、水平拉伸的列、自動換行的卡片格線，以及任何需要個別項目成長控制的一維佈局時，請使用 `FlexLayout`。

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

具備 CSS 風格軌道尺寸設定的二維軌道：

```verum
public type GridTrack is
    | Fixed(Int)            // 確切的儲存格數量
    | Fr(Float)             // 剩餘空間的比例份額
    | MinMax(Int, Int)      // 最小與最大儲存格數量
    | Auto;                 // 在佈局中視為 Fr(1.0)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

需要儀表板、具有標籤／數值欄位的表單，以及任何想同時維持一致列*與*欄的位置時，請使用 `GridLayout`（搭配 `.gap(n)`、`.column_gap(n)` 或 `.row_gap(n)`）。

## 快捷函式 {#shortcuts}

`core.term.layout.shortcuts` 中已預先封裝好最常見的佈局：

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 置中的 60×20 方框
```

同時也提供 `percentage_split(area, &pcts)` 與 `percentage_rows(area, &pcts)` 用於依百分比分割。

## 響應式設計 {#responsive}

`core.term.layout.responsive` 將 `Breakpoint` 定義為一個包含四種標準寬度門檻的記錄：`MOBILE`（`0..79` 欄）、`TABLET`（`80..119` 欄）、`DESKTOP`（`120..159` 欄）與 `WIDE`（`160+` 欄）。

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

在 `view()` 中使用 `matches_breakpoint` 或 `responsive`，即可依據終端機寬度挑選不同的佈局：

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

透過 `Event.Resize(ResizeEvent)` 回應終端機大小變更，或使用 `Subscription.Interval`（`core.term.app.subscription.interval`）進行週期性更新。

## 選擇佈局引擎 {#choosing-a-layout-engine}

| 問題 | 引擎 |
|---|---|
| 「工具列 + 主區域 + 狀態列」 | `TermLayout`（`LayoutConstraint`） |
| 「兩欄，右側自動延伸」 | `FlexLayout` |
| 「每列自動換行排列 N 張卡片」 | 搭配 `FlexWrap.Wrap` 的 `FlexLayout` |
| 「左側窗格固定 30 欄，右側填滿」 | `sidebar_main` 快捷函式 |
| 「含標題列 + 卡片格線的儀表板」 | `TermLayout` + `GridLayout` |
| 「含標籤欄與輸入欄的表單」 | `GridLayout` |
| 「可調整大小的雙窗格分割」 | [`Split`](../widgets/overview.md)（`TermSplit`）元件 |
