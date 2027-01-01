---
sidebar_position: 5
title: レイアウト
description: Rect、LayoutConstraint、FlexLayout、GridLayout — 相互補完的な 3 つのレイアウトエンジン。
locale: "ja"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/ja/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "core.term.layout の概念ガイドです。core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} はインタプリタ下で通過しており（partial）、core-tests/term/layout/constraint にも部分的なカバレッジがあります。ネイティブ AOT パリティは個別に追跡されています。"
---

# レイアウト {#layout}

`core.term.layout` には 3 つのレイアウトエンジンが含まれています。これらは代替関係にあるのではなく、それぞれ異なる形状の問題に適したツールです。3 つとも `Rect` 領域を出力する（`TermLayout` と `FlexLayout` は `List<Rect>`、`GridLayout` は `List<List<Rect>>`）ため、1 つのビュー内で自由にネストして組み合わせられます。

## クイックスタート {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 固定サイドバー＋伸縮するメインペインの 1 次元行レイアウト。
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // メインペイン内の 2 次元グリッド。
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

レイアウトエンジンは端末セル単位の矩形を生成し、ウィジェットはその内部に描画されます。原点は左上です。`x` が増えると右へ、`y` が増えると下へ移動します。右端と下端は排他的（半開区間）です。

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — 線形スプリッタ {#constraint-linear-splitter}

最も単純なエンジンで、1 つの `Rect` をサイズ規則リストに沿って単一軸で分割します。`core.term.layout` は `LayoutConstraint` と `TermLayout` を定義し、短縮エイリアス `Constraint` と `Layout` としても再エクスポートしています。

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

ソルバーは `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill` の優先順位で 5 回の貪欲パスにより制約を解決します。

- `Length(n)` は厳密に `n` セルを確保します（残余領域でクランプ）。
- `Min(n)` は最低 `n` セルを保証し、`Max(n)` は上限を `n` セルに抑えます。
- `Percentage(p)` は利用可能領域の `p / 100` を取ります（`0..100` および残余領域でクランプ）。
- `Ratio(num, den)` は先行パス後の残余領域から `num / den` を取ります。
- `Fill(w)` は貪欲バリアントです。すべての `Fill` 制約が重み `w` に応じて残余領域を分配し、丸め誤差の余りは最後の `Fill` 項目へ割り当てられます。

折り返し不要な 1 次元分割（ツールバー / 本文 / ステータス行）には `TermLayout` を使います。

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["コンテナの Rect"] --> Items["要素"]
    Items -->|flex-grow/shrink| G["拡大と縮小"]
    Items -->|flex-basis| B["基本サイズ"]
    Items -->|justify-content| J["主軸方向の配置"]
    Items -->|align-items| A["交差軸方向の配置"]
    A --> Out["List&lt;Rect&gt;"]
```

完全な CSS Flexbox を備えています。

* `FlexDirection`：`Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`：`NoWrap | Wrap | WrapReverse`
* `JustifyContent`：`FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`：`Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`：`FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`：`Auto | Fixed(Int) | Percentage(Int)`
* `FlexItem` ごとのビルダー：`.fixed(n)`、`.percentage(p)`、`.grow(g)`、`.shrink(s)`、`.min(n)`、`.max(n)`、`.align(alignment)`。

伸縮アルゴリズムは CSS 仕様に従います。`min_size` または `max_size` の境界に達した要素を凍結し、すべての要素が凍結されるか残余空間がなくなるまで未凍結要素へ空き領域を再配分します。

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

ツールバー、横に引き伸ばす行、折り返しカード配置など、要素ごとの伸長制御が要る 1 次元レイアウトには `FlexLayout` を使います。

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

CSS 風トラックサイズ指定を備えた 2 次元グリッドです。

```verum
public type GridTrack is
    | Fixed(Int)            // 厳密なセル数
    | Fr(Float)             // 残余の比率単位
    | MinMax(Int, Int)      // 最小・最大セル数
    | Auto;                 // レイアウト上は Fr(1.0) として扱う

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

ダッシュボードやラベル列・入力列を持つフォームなど、行*と*列を同時に揃えたい場面では `GridLayout`（`.gap(n)`、`.column_gap(n)`、`.row_gap(n)` をサポート）を使います。

## ショートカット {#shortcuts}

頻出レイアウトは `core.term.layout.shortcuts` に用意されています。

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 中央に 60×20 の箱
```

パーセント分割用に `percentage_split(area, &pcts)` と `percentage_rows(area, &pcts)` も提供されています。

## レスポンシブ {#responsive}

`core.term.layout.responsive` は `Breakpoint` をレコードとして定義し、4 つの標準幅しきい値を用意しています：`MOBILE`（`0..79` 列）、`TABLET`（`80..119` 列）、`DESKTOP`（`120..159` 列）、`WIDE`（`160+` 列）。

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

`view()` 内で `matches_breakpoint` や `responsive` を使い、端末幅に応じてレイアウトを切り替えます。

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

端末リサイズには `Event.Resize(ResizeEvent)` で応答でき、定期更新には `Subscription.Interval`（`core.term.app.subscription.interval`）を使えます。

## エンジンの選び方 {#choosing-a-layout-engine}

| 課題 | エンジン |
|---|---|
| 「ツールバー＋本文＋ステータスバー」 | `TermLayout`（`LayoutConstraint`） |
| 「2 列で右側が伸びる」 | `FlexLayout` |
| 「カードを 1 行 N 枚で折り返す」 | `FlexWrap.Wrap` 付き `FlexLayout` |
| 「左ペイン 30 列固定、右側が埋める」 | `sidebar_main` ショートカット |
| 「ヘッダー行＋カードグリッドのダッシュボード」 | `TermLayout` ＋ `GridLayout` |
| 「ラベル列と入力列のフォーム」 | `GridLayout` |
| 「リサイズ可能な 2 ペイン分割」 | [`Split`](../widgets/overview.md)（`TermSplit`）ウィジェット |
