---
sidebar_position: 5
title: レイアウト
description: Rect、Constraint、Flex、Grid — 相互補完的な 3 つのレイアウトエンジン。
locale: "ja"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/ja/docs/stdlib/term/concepts/layout-system"
---

# レイアウト {#layout}

`core.term.layout` には 3 つのレイアウトエンジンが含まれています。これらは代替関係にあるのではなく、それぞれ異なる形状の問題に適したツールです。3 つすべてが共通の出力である `List<Rect>` を共有しているため、1 つのビュー内で自由に組み合わせることができます。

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

最もシンプルなエンジンです。サイズ指定ルールのリストに従って、1 つの `Rect` を 1 つの軸に沿って分割します。

```verum
public type Constraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(5), LayoutConstraint.Length(1)])
    .split(frame.size());
```

`Fill(n)` は貪欲（greedy）なバリアントで、すべての `Fill` 制約が `n` で重み付けして残りの領域を分け合います。`Min` と `Max` はクランプを行います。`Percentage(p)` は親の `p/100` を取得します。`Ratio(a, b)` は親の `a / (a + b)` を取得します。

折り返しが不要な 1 次元の分割（ツールバー / メイン / ステータス行）がある場合は `Constraint` を使用してください。

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["コンテナ Rect"] --> Items["アイテム"]
    Items -->|flex-grow/shrink| G["伸縮"]
    Items -->|flex-basis| B["基底サイズ"]
    Items -->|justify-content| J["主軸揃え"]
    Items -->|align-items| A["交差軸揃え"]
    A --> Out[List&lt;Rect&gt;]
```

完全な CSS Flexbox：

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`: `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* アイテムごとの指定：`basis`、`grow`、`shrink`、`min_size`、`max_size`、`align_self`。

grow/shrink アルゴリズムは CSS 仕様に厳密に従います。`min_size` または `max_size` の境界に達したアイテムは固定（freeze）され、すべてのアイテムが固定されるか配分すべき空き領域がなくなるまで、残りの空き領域が未固定のアイテム間で再配分されます。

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

ツールバーや水平方向に引き伸ばす行など、アイテムごとの伸縮制御が必要な 1 次元レイアウトには `Flex` を使用してください。

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

完全な CSS 単位語彙を備えた 2 次元トラック：

```verum
public type GridTrack is
    | Fixed(Int)            // 固定サイズ
    | Fr(Float)               // 残余の比率
    | MinMax(Int, Int)      // 下限..上限
    | Auto;                 // コンテンツサイズ（フォールバック 1）

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [row][col]
```

ダッシュボードやラベル列と値列を持つフォームなど、行と列の両方を同時に一貫して揃えたい場所には `Grid` を使用してください。

## ショートカット {#shortcuts}

最も一般的なレイアウトはあらかじめ用意されています：

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 中央に 60×20 のボックス
```

## レスポンシブ {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

`Breakpoint.Mobile`（80 列未満）、`Tablet`（120 未満）、`Desktop`（180 未満）、`Wide`（180 以上）を返します。`view()` 内でこれを使用してサイズごとに異なるレイアウトを選択します：

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

`Subscription.interval` と組み合わせてサイズ変更をポーリングするか、`Event.Resize` に直接フックします。

## エンジンの選び方 {#choosing-an-engine}

| 問題 | エンジン |
|---|---|
| 「ツールバー + メイン + ステータスバー」 | `Constraint` |
| 「2 列、右側が伸縮する」 | `Flex` |
| 「カードを 1 行あたり N 個で折り返す」 | `Wrap` 付きの `Flex` |
| 「左ペインを 30 列固定、右側で残りを埋める」 | `sidebar_main` ショートカット |
| 「ヘッダ行 + カードのグリッドを持つダッシュボード」 | `Constraint` + `Grid` |
| 「ラベル列と入力列を持つフォーム」 | `Grid` |
| 「サイズ変更可能な 2 ペイン分割」 | [`Split`](../widgets/overview.md) ウィジェット |
