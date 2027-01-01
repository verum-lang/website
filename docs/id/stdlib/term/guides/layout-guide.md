---
sidebar_position: 3
title: Resep tata letak
description: Pola tata letak umum yang diselesaikan dengan TermLayout, FlexLayout, dan GridLayout.
locale: "id"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/id/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Panduan resep core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} lulus di bawah interpreter (partial) di samping cakupan parsial pada core-tests/term/layout/constraint, sedangkan paritas AOT native dilacak secara terpisah."
---

# Resep tata letak {#layout-recipes}

Sepuluh tata letak yang akan sering Anda gunakan berulang kali.

## Mulai cepat {#quick-start}

Pisahkan persegi panjang terminal 80×24 menjadi header, isi, dan footer dengan `TermLayout`, lalu bagi lagi bagian isi menggunakan `FlexLayout` dan `GridLayout`:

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

## Header / isi / footer {#header-body-footer}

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

Pintasan: `header_body_footer(area, 3, 1)`.

## Bilah samping + utama {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Pintasan: `sidebar_main(area, 25)`. Untuk bilah samping yang **ukurannya dapat diubah**,
gunakan widget [`Split`](../widgets/overview.md) (`TermSplit`).

## Kolom sama lebar {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Pintasan: `equal_columns(area, 4)` (menggunakan `Fill(1)` dengan jarak 1 sel;
gunakan `LayoutConstraint.Ratio(1, 4)` atau hilangkan `.spacing(1)` jika Anda
menginginkan jarak nol).

## Kotak terpusat {#centered-box}

```verum
let pop = centered(area, 60, 20);       // jendela 60×20 yang dipusatkan di area
```

Pemusatan horizontal manual yang setara dengan `FlexLayout` (gabungkan dengan
`FlexLayout.column()` vertikal untuk membatasi tinggi juga):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Bilah alat dengan bagian tengah fleksibel {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // tombol kiri
    FlexItem.new().grow(1.0),              // tengah — meluas
    FlexItem.new().fixed(15),              // status kanan
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Kartu yang membungkus baris {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Kartu akan membungkus ke baris tambahan saat sumbu utama meluap.

## Formulir dengan kolom label {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Dasbor (header + kartu 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] adalah keempat kartu
```

## Tiga kolom responsif {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Lebih sempit dari 120 kolom — tumpuk secara vertikal
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120+ kolom — berdampingan
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Panel terbagi yang dapat diubah ukurannya {#resizable-split-panes}

```verum
// Di dalam Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Terjemahkan peristiwa di `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Mutasikan `self.split_state` di `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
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

## Margin dan padding {#margins-and-padding}

`Rect.inner(margin)` menyusutkan keempat sisi, dan `Block.padding(margin)`
menerapkan padding di dalam bingkai:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 kolom horizontal, 1 baris vertikal
```

`Block.inner` mengurangi satu sel per sisi berbingkai dan setiap `Block.padding`
yang dikonfigurasi; memanggil `body.inner(...)` menerapkan margin tambahan di atasnya.
