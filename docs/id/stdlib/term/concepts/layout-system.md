---
sidebar_position: 5
title: Tata letak
description: "Rect, LayoutConstraint, FlexLayout, GridLayout — tiga mesin tata letak yang saling melengkapi."
locale: "id"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/id/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Panduan konseptual untuk core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} lulus di bawah interpreter (partial) bersama cakupan parsial dalam core-tests/term/layout/constraint, sedangkan paritas AOT native dilacak secara terpisah."
---

# Tata letak {#layout}

`core.term.layout` menyertakan tiga mesin tata letak. Ketiganya bukan alternatif;
masing-masing adalah alat yang tepat untuk bentuk masalah yang berbeda. Ketiganya
menghasilkan area `Rect` (`List<Rect>` dari `TermLayout` dan `FlexLayout`,
`List<List<Rect>>` dari `GridLayout`), sehingga Anda dapat menyarangkan dan
mencampurnya secara bebas di dalam satu tampilan.

## Mulai cepat {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Tata letak baris 1-D dengan bilah samping tetap + panel utama yang bertumbuh.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Kisi 2-D di dalam panel utama.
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

Mesin tata letak menghasilkan persegi panjang dalam sel terminal dan widget merender
di dalamnya. Titik asalnya berada di kiri atas. Menaikkan `x` bergerak ke kanan dan
menaikkan `y` bergerak ke bawah. Tepi kanan dan bawah bersifat eksklusif.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — pemisah linear {#constraint-linear-splitter}

Mesin paling sederhana: membagi satu `Rect` sepanjang satu sumbu berdasarkan daftar
aturan ukuran. `core.term.layout` mendefinisikan `LayoutConstraint` dan `TermLayout`
serta mengekspornya ulang di bawah alias singkat `Constraint` dan `Layout`.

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

Pemecah menyelesaikan batasan dalam lima lintasan rakus sesuai urutan prioritas:
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` mengklaim tepat `n` sel (dibatasi pada ruang yang tersisa).
- `Min(n)` menjamin setidaknya `n` sel dan `Max(n)` membatasi hingga paling banyak `n` sel.
- `Percentage(p)` mengambil `p / 100` dari ruang yang tersedia (dibatasi pada `0..100` dan ruang tersisa).
- `Ratio(num, den)` mengambil `num / den` dari ruang tersisa setelah lintasan sebelumnya.
- `Fill(w)` adalah varian rakus: semua batasan `Fill` berbagi ruang tersisa yang dibobotkan oleh `w`, dengan sisa pembulatan diberikan ke entri `Fill` terakhir.

Gunakan `TermLayout` saat Anda memiliki pemisahan satu dimensi (bilah alat / utama /
baris status) dan tidak memerlukan pembungkusan.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C[Rect Kontainer] --> Items
    Items -->|flex-grow/shrink| G[Pertumbuhan]
    Items -->|flex-basis| B[Basis]
    Items -->|justify-content| J[Perataan utama]
    Items -->|align-items| A[Perataan silang]
    A --> Out["List&lt;Rect&gt;"]
```

CSS Flexbox lengkap:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Pembangun `FlexItem` per item: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Algoritme grow/shrink mengikuti spesifikasi CSS — item yang menyentuh batas
`min_size` atau `max_size` dibekukan, lalu sisa ruang bebas didistribusikan ulang
ke item yang belum dibekukan hingga semuanya beku atau tidak ada lagi ruang yang
tersisa untuk didistribusikan.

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

Gunakan `FlexLayout` untuk bilah alat, baris yang merentang secara horizontal, kisi
kartu yang membungkus, dan tata letak 1-D apa pun yang memerlukan kontrol pertumbuhan per item.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Jalur dua dimensi dengan penentuan ukuran jalur bergaya CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // jumlah sel tepat
    | Fr(Float)             // sisa pecahan
    | MinMax(Int, Int)      // jumlah sel minimum dan maksimum
    | Auto;                 // diperlakukan sebagai Fr(1.0) dalam tata letak

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Gunakan `GridLayout` (dengan `.gap(n)`, `.column_gap(n)`, atau `.row_gap(n)`) untuk
dasbor, formulir dengan kolom label/nilai, dan di mana pun Anda menginginkan
baris *dan* kolom yang konsisten secara bersamaan.

## Pintasan {#shortcuts}

Tata letak yang paling umum sudah disiapkan di `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // kotak 60×20 di tengah
```

`percentage_split(area, &pcts)` dan `percentage_rows(area, &pcts)` juga
disediakan untuk pemisahan berbasis persentase.

## Responsif {#responsive}

`core.term.layout.responsive` mendefinisikan `Breakpoint` sebagai tipe rekaman dengan empat
ambang lebar standar: `MOBILE` (`0..79` kol), `TABLET` (`80..119`
kol), `DESKTOP` (`120..159` kol), dan `WIDE` (`160+` kol).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Gunakan `matches_breakpoint` atau `responsive` di `view()` untuk memilih tata letak
yang berbeda sesuai lebar terminal:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Tanggapi pengubahan ukuran terminal melalui `Event.Resize(ResizeEvent)`, atau gunakan
`Subscription.Interval` (`core.term.app.subscription.interval`) untuk pembaruan berkala.

## Memilih mesin {#choosing-a-layout-engine}

| Masalah | Mesin |
|---|---|
| "Bilah alat + utama + bilah status" | `TermLayout` (`LayoutConstraint`) |
| "Dua kolom, sisi kanan bertumbuh" | `FlexLayout` |
| "Bungkus kartu menjadi N per baris" | `FlexLayout` dengan `FlexWrap.Wrap` |
| "Panel kiri tetap 30 kol, kanan mengisi" | Pintasan `sidebar_main` |
| "Dasbor dengan baris header + kisi kartu" | `TermLayout` + `GridLayout` |
| "Formulir dengan kolom label dan kolom input" | `GridLayout` |
| "Pemisahan dua panel yang dapat diubah ukurannya" | Widget [`Split`](../widgets/overview.md) (`TermSplit`) |
