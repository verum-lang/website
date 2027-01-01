---
sidebar_position: 3
title: レイアウトレシピ
description: TermLayout、FlexLayout、GridLayout で解く定番レイアウトパターン。
locale: "ja"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/ja/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "core.term.layout レシピのガイドです。core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} はインタプリタ下で通過している（partial）ほか core-tests/term/layout/constraint にも部分的なカバレッジがあり、ネイティブ AOT パリティは別途追跡されています。"
---

# レイアウトレシピ {#layout-recipes}

繰り返し使うことになる 10 の定番レイアウトです。

## クイックスタート {#quick-start}

80×24 の端末矩形を `TermLayout` でヘッダー、ボディ、フッターに分割し、さらにボディを `FlexLayout` と `GridLayout` で細分化します：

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

## ヘッダー / ボディ / フッター {#header-body-footer}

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

ショートカット：`header_body_footer(area, 3, 1)`。

## サイドバー＋メイン {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

ショートカット：`sidebar_main(area, 25)`。**リサイズ可能**なサイドバーには [`Split`](../widgets/overview.md)（`TermSplit`）ウィジェットを使います。

## 等幅カラム {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

ショートカット：`equal_columns(area, 4)`（1 セル間隔付きの `Fill(1)` を使用します。間隔なしにする場合は `LayoutConstraint.Ratio(1, 4)` を使うか `.spacing(1)` を省きます）。

## 中央配置ボックス {#centered-box}

```verum
let pop = centered(area, 60, 20);       // area の中央に 60×20 ウィンドウ
```

`FlexLayout` で手動配置する場合（縦方向の `FlexLayout.column()` と横方向の `FlexLayout.row()` を組み合わせて高さと幅の両方を中央寄せします）。

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## 中央が伸縮するツールバー {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 左側ボタン群
    FlexItem.new().grow(1.0),              // 中央 — 伸縮
    FlexItem.new().fixed(15),              // 右側ステータス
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

主軸があふれるとカードは次の行へ折り返されます。

## ラベル列付きフォーム {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## ダッシュボード（ヘッダー＋2×2 カード） {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] が 4 枚のカード
```

## レスポンシブ 3 カラム {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // 120 列未満 — 縦積み
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 列以上 — 横並び
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## リサイズ可能な分割ペイン {#resizable-split-panes}

```verum
// Widget.render(&self, area: Rect, buf: &mut Buffer) 内で:
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// `Model.handle_event(&self, event: Event) -> Maybe<Msg>` でイベントを変換:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// `Model.update(&mut self, msg: Msg) -> Command<Msg>` で `self.split_state` を変更:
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

## マージンとパディング {#margins-and-padding}

`Rect.inner(margin)` は四辺を内側に縮め、`Block.padding(margin)` は枠線の内側にパディングを適用します。

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 水平 2 列・垂直 1 行
```

`Block.inner` は枠線のある各辺 1 セルと設定済みの `Block.padding` を差し引き、`body.inner(...)` でさらに余白を加えられます。
