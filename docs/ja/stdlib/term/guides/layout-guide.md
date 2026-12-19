---
sidebar_position: 3
title: レイアウトレシピ
description: Constraint、Flex、Grid で解決する一般的なレイアウトパターン。
locale: "ja"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/ja/docs/stdlib/term/guides/layout-guide"
---

# レイアウトレシピ {#layout-recipes}

繰り返し使うことになる 10 個のレイアウトパターンです。

## ヘッダ / ボディ / フッタ {#header-body-footer}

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

ショートカット：`header_body_footer(area, 3, 1)`。

## サイドバー + メイン {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

ショートカット：`sidebar_main(area, 25)`。**リサイズ可能な**サイドバーには [`Split`](../widgets/overview.md) ウィジェットを使用してください。

## 均等な列 {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

ショートカット：`equal_columns(area, 4)`。

## 中央配置のボックス {#centered-box}

```verum
let pop = centered(area, 60, 20);       // area の中央に 60×20 のウィンドウ
```

`Flex` を使った同等の手動レイアウト：

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## 中央が伸縮するツールバー {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 左側のボタン
    FlexItem.new().grow(1.0),              // 中央 — 伸縮する
    FlexItem.new().fixed(15),              // 右側のステータス
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## 折り返しカード {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

主軸がオーバーフローすると、カードは次の行に折り返されます。

## ラベル列付きフォーム {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## ダッシュボード（ヘッダ + 2×2 カード） {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] が 4 枚のカード
```

## レスポンシブ 3 カラム {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // 縦に積む
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // 横に並べる
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## リサイズ可能な分割ペイン {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// handle_event 内:
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## マージンとパディング {#margins-and-padding}

`Rect.inner(margin)` は四辺すべてを内側に縮小します：

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // 縦 1 行、横 2 列のパディング
```

`Block` の枠線はすでに各辺から 1 セルを差し引いています。追加のパディングはそのさらに内側に適用されます。
