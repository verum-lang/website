---
sidebar_position: 3
title: API 參考 — 版面配置
description: "Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout 與響應式設計。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/zh-tw/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已於直譯器下通過（partial），同時 core-tests/term/layout/constraint 具部分涵蓋率；原生 AOT 一致性另行追蹤。"
---

# API 參考 — 版面配置 {#api-reference-layout}

所有型別皆位於 `core.term.layout`。引導式用法請參閱[版面配置概念頁面](../concepts/layout-system.md)。

## 快速開始 {#quick-start}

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

矩形涵蓋終端機儲存格的半開區間。使用 `Rect.new(x, y, width, height)` 建構。原點座標為有號整數且可寫入。建構子會將負的尺寸鉗制為零。使用 `width()` 與 `height()` 讀取尺寸。`core.term.layout.rect` 亦提供 `Position`（`{ public x: Int, public y: Int }`），包含 `Position.new(x, y)`、`Position.origin()` 與用於計算曼哈頓距離的 `distance(&other)`。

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

| 操作 | 結果 |
| --- | --- |
| `left()`, `top()` | 第一個儲存格的座標 |
| `right()`, `bottom()` | 不含端點的結束座標 |
| `area()`, `is_empty()` | 儲存格總數，以及任一維度是否為零 |
| `contains(x, y)`, `clamp_position(x, y)` | 測試座標是否位於範圍內，或將位置鉗制至邊界。空軸會鉗制至其原點。 |
| `inner(margin)`, `centered(width, height)` | 向內縮減邊界，或在範圍內置中一個可容納的矩形 |
| `intersection(&other)`, `union(&other)` | 重疊區域或外接矩形 |
| `split_horizontal(at)`, `split_vertical(at)` | 從左緣或上緣依鉗制後的偏移量分割為兩個矩形 |

## `Margin` {#margin}

有號欄位為 `top`、`right`、`bottom` 與 `left`。可使用 `Margin.ZERO`、`Margin.uniform(n)`、`Margin.horizontal(n)`、`Margin.vertical(n)` 或 `Margin.symmetric(horizontal, vertical)`。方法 `total_horizontal()` 與 `total_vertical()` 會分別加總對應方向的邊距。

## `LayoutConstraint` {#layoutconstraint}

終端機版面配置請使用 `LayoutConstraint` 與 `TermLayout`。`core.term.layout` 亦重新匯出簡寫別名 `Constraint` 與 `Layout`，不過單純的 `Constraint` 與 `Layout` 名稱也存在於其他標準程式庫模組中（`core.database.sqlite.native.vtabs.protocol.Constraint`、`core.mem.Layout` 與 `core.math.tensor.Layout`）。請透過建構子選擇分割軸向（`TermLayout.horizontal()` 或 `TermLayout.vertical()`）。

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

| 方法 | 效果 |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | 建立水平版面配置，將寬度分割為多個欄位 |
| `TermLayout.vertical() -> TermLayout` | 建立垂直版面配置，將高度分割為多個列 |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | 設定各窗格的大小約束條件 |
| `.margin(m: Margin) -> TermLayout` | 設定分割前向內縮減的外邊距 |
| `.flex(f: Flex) -> TermLayout` | 設定剩餘空間的分配模式 |
| `.spacing(n: Int) -> TermLayout` | 設定相鄰窗格之間的儲存格間距 |
| `.split(&self, area: Rect) -> List<Rect>` | 透過五個優先權階段求解約束條件，並為每個約束條件回傳一個 `Rect` |

## Flex 版面配置 {#flex-layout}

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

| 方法 | 效果 |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | 建立列方向的彈性容器，採預設對齊且不換行 |
| `FlexLayout.column() -> FlexLayout` | 建立欄方向的彈性容器 |
| `.wrap(w: FlexWrap) -> FlexLayout` | 控制單行或換行的彈性列 |
| `.justify(j: JustifyContent) -> FlexLayout` | 沿主軸分配剩餘空間 |
| `.align_items(a: AlignItems) -> FlexLayout` | 設定項目的預設交錯軸對齊方式 |
| `.align_content(ac: AlignContent) -> FlexLayout` | 沿交錯軸分配換行後的各行空間 |
| `.gap(n: Int) -> FlexLayout` | 設定相鄰項目之間的儲存格間距 |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | 計算所有項目的定位矩形 |
| `FlexItem.new() -> FlexItem` | 建立預設項目（`Auto` 基準、`grow: 0.0`、`shrink: 1.0`） |
| `.grow(f: Float) -> FlexItem` | 設定 flex-grow 權重 |
| `.shrink(f: Float) -> FlexItem` | 設定 flex-shrink 權重 |
| `.fixed(n: Int) -> FlexItem` | 設定 `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | 設定 `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | 設定主軸最小尺寸 |
| `.max(n: Int) -> FlexItem` | 設定主軸最大尺寸 |
| `.align(a: AlignItems) -> FlexItem` | 覆寫此項目的交錯軸對齊方式 |

## Grid 版面配置 {#grid-layout}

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

| 方法 | 效果 |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | 由明確的欄與列軌道建立格線配置 |
| `.column_gap(gap: Int) -> GridLayout` | 設定欄與欄之間的儲存格間距（鉗制為 `>= 0`） |
| `.row_gap(gap: Int) -> GridLayout` | 設定列與列之間的儲存格間距（鉗制為 `>= 0`） |
| `.gap(gap: Int) -> GridLayout` | 同時設定欄與列的間距（鉗制為 `>= 0`） |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | 解析軌道並回傳以 `[row][column]` 索引的二維格線 |

## 捷徑函式 {#shortcuts}

所有便利輔助函式皆位於 `core.term.layout.shortcuts`，並從 `core.term.layout` 重新匯出。`equal_columns` 會在欄位之間套用 1 個儲存格的間距；`equal_rows` 則使用零間距。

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

## 響應式設計 {#responsive}

`Breakpoint` 是一個帶有 `public min_width: Int` 與 `public name: Text` 的記錄型別（實作了 `PartialEq`、`Eq`、`Clone` 與 `Debug`），而四個標準層級則是模組常數，讓應用程式可以在旁定義自訂斷點。`core.term.layout` 重新匯出了 `Breakpoint`、`MOBILE`、`TABLET`、`DESKTOP`、`WIDE`、`current_breakpoint` 與 `responsive`；`matches_breakpoint` 與 `responsive4` 則從 `core.term.layout.responsive` 匯入。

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

門檻值為 `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide`——最寬的邊界為 160 欄，而 `current_breakpoint` 會從最寬的層級往下與 `min_width` 進行比較。
