---
sidebar_position: 3
title: Yerleşim tarifleri
description: "TermLayout, FlexLayout ve GridLayout ile çözülen yaygın yerleşim kalıpları."
locale: "tr"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/tr/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "core.term.layout reçeteleri kılavuzu; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} yorumlayıcı altında geçerken (partial) core-tests/term/layout/constraint kısmi kapsama sahiptir; yerel AOT denkliği ise ayrı olarak izlenmektedir."
---

# Yerleşim tarifleri {#layout-recipes}

Tekrar tekrar başvuracağınız on yerleşim düzeni.

## Hızlı başlangıç {#quick-start}

`TermLayout` ile 80×24'lük bir terminal dikdörtgenini üst bilgi, gövde ve alt bilgiye bölün; ardından `FlexLayout` ve `GridLayout` kullanarak gövdeyi alt bölümlere ayırın:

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

## Üst bilgi / gövde / alt bilgi {#header-body-footer}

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

Kısayol: `header_body_footer(area, 3, 1)`.

## Kenar çubuğu + ana alan {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Kısayol: `sidebar_main(area, 25)`. **Yeniden boyutlandırılabilir** bir kenar
çubuğu için [`Split`](../widgets/overview.md) (`TermSplit`) bileşenini
kullanın.

## Eşit sütunlar {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Kısayol: `equal_columns(area, 4)` (1 hücrelik boşlukla `Fill(1)` kullanır;
hiç boşluk istemiyorsanız `LayoutConstraint.Ratio(1, 4)` kullanın veya
`.spacing(1)` çağrısını çıkarın).

## Ortalanmış kutu {#centered-box}

```verum
let pop = centered(area, 60, 20);       // area içinde ortalanmış 60×20 pencere
```

`FlexLayout` ile eşdeğer elle yatay ortalama (yüksekliği de kısıtlamak için
dikey bir `FlexLayout.column()` ile birleştirin):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Esnek orta bölümlü araç çubuğu {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // sol düğmeler
    FlexItem.new().grow(1.0),              // orta — genişler
    FlexItem.new().fixed(15),              // sağ durum
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Alt satıra kayan kartlar {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Ana eksen taştığında kartlar ek satırlara kayar.

## Etiket sütunlu form {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Pano (üst bilgi + 2×2 kart) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] dört karttır
```

## Duyarlı üç sütunlu düzen {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // 120 sütundan dar — dikey olarak yığ
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120+ sütun — yan yana
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Yeniden boyutlandırılabilir bölünmüş paneller {#resizable-split-panes}

```verum
// Widget.render(&self, area: Rect, buf: &mut Buffer) içinde:
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// `Model.handle_event(&self, event: Event) -> Maybe<Msg>` içinde olayları çevirin:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// `Model.update(&mut self, msg: Msg) -> Command<Msg>` içinde `self.split_state` durumunu değiştirin:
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

## Kenar boşlukları ve iç boşluk {#margins-and-padding}

`Rect.inner(margin)` dört kenardan da daraltır ve `Block.padding(margin)`
kenarlığın içine iç boşluk uygular:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // yatayda 2 sütun, dikeyde 1 satır
```

`Block.inner`, kenarlıklı her kenar için bir hücreyi ve yapılandırılmış
`Block.padding` değerini çıkarır; `body.inner(...)` çağrısı bunun üzerine ek
kenar boşluğu uygular.
