---
sidebar_position: 3
title: "Referensi API — tata letak"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Responsif."
locale: "id"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/id/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} lulus di bawah interpreter (partial) bersama cakupan parsial dalam core-tests/term/layout/constraint; paritas AOT native dilacak secara terpisah."
---

# Referensi API — tata letak {#api-reference-layout}

Semua tipe berada di `core.term.layout`. Lihat [halaman konsep tata
letak](../concepts/layout-system.md) untuk penggunaan terpandu.

## Mulai cepat {#quick-start}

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

Persegi panjang mencakup rentang setengah-terbuka dari sel terminal. Konstruksi
dengan `Rect.new(x, y, width, height)`. Titik asalnya bertanda dan dapat ditulis.
Konstruktor menjepit dimensi negatif menjadi nol. Baca dimensinya dengan
`width()` dan `height()`. `core.term.layout.rect` juga menyediakan `Position`
(`{ public x: Int, public y: Int }`) dengan `Position.new(x, y)`,
`Position.origin()`, dan `distance(&other)` untuk jarak Manhattan.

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

| Operasi | Hasil |
| --- | --- |
| `left()`, `top()` | Koordinat sel pertama |
| `right()`, `bottom()` | Koordinat akhir eksklusif |
| `area()`, `is_empty()` | Jumlah sel dan apakah salah satu dimensi bernilai nol |
| `contains(x, y)`, `clamp_position(x, y)` | Uji keanggotaan atau jepit posisi ke batas. Sumbu yang kosong dijepit ke titik asalnya. |
| `inner(margin)`, `centered(width, height)` | Sisipkan batas ke dalam atau pusatkan persegi panjang yang dimensinya muat di dalamnya |
| `intersection(&other)`, `union(&other)` | Irisan atau persegi panjang pembatas |
| `split_horizontal(at)`, `split_vertical(at)` | Dua persegi panjang yang dibelah pada offset terjepit dari tepi kiri atau atas |

## `Margin` {#margin}

Field bertandanya adalah `top`, `right`, `bottom`, dan `left`. Gunakan
`Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)`,
atau `Margin.symmetric(horizontal, vertical)`. Metode `total_horizontal()` dan
`total_vertical()` menjumlahkan sisi-sisi yang bersesuaian.

## `LayoutConstraint` {#layoutconstraint}

Gunakan `LayoutConstraint` dan `TermLayout` untuk tata letak terminal.
`core.term.layout` juga mengekspor ulang alias ringkas `Constraint` dan `Layout`,
meskipun `Constraint` dan `Layout` polos juga ada di modul stdlib lain
(`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout`, dan `core.math.tensor.Layout`).
Pilih sumbu pembagian melalui konstruktor (`TermLayout.horizontal()` atau
`TermLayout.vertical()`).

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

| Metode | Efek |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Buat tata letak horizontal yang membagi lebar menjadi kolom |
| `TermLayout.vertical() -> TermLayout` | Buat tata letak vertikal yang membagi tinggi menjadi baris |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Tetapkan batasan ukuran per panel |
| `.margin(m: Margin) -> TermLayout` | Tetapkan sisipan margin luar sebelum membagi |
| `.flex(f: Flex) -> TermLayout` | Tetapkan mode distribusi ruang bebas |
| `.spacing(n: Int) -> TermLayout` | Tetapkan celah dalam satuan sel di antara panel yang bersebelahan |
| `.split(&self, area: Rect) -> List<Rect>` | Selesaikan batasan dalam lima lintasan prioritas dan kembalikan satu `Rect` per batasan |

## Tata letak Flex {#flex-layout}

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

| Metode | Efek |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Buat wadah flex berarah baris dengan perataan bawaan dan tanpa pembungkusan |
| `FlexLayout.column() -> FlexLayout` | Buat wadah flex berarah kolom |
| `.wrap(w: FlexWrap) -> FlexLayout` | Kontrol baris flex tunggal vs baris flex yang membungkus |
| `.justify(j: JustifyContent) -> FlexLayout` | Distribusikan ruang tersisa di sepanjang sumbu utama |
| `.align_items(a: AlignItems) -> FlexLayout` | Tetapkan perataan sumbu silang bawaan untuk item |
| `.align_content(ac: AlignContent) -> FlexLayout` | Distribusikan baris yang membungkus di sepanjang sumbu silang |
| `.gap(n: Int) -> FlexLayout` | Tetapkan celah dalam satuan sel di antara item yang bersebelahan |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Hitung persegi panjang terposisi untuk semua item |
| `FlexItem.new() -> FlexItem` | Buat item bawaan (basis `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Tetapkan bobot flex-grow |
| `.shrink(f: Float) -> FlexItem` | Tetapkan bobot flex-shrink |
| `.fixed(n: Int) -> FlexItem` | Tetapkan `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Tetapkan `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Tetapkan ukuran minimum sumbu utama |
| `.max(n: Int) -> FlexItem` | Tetapkan ukuran maksimum sumbu utama |
| `.align(a: AlignItems) -> FlexItem` | Timpa perataan sumbu silang untuk item ini |

## Tata letak Grid {#grid-layout}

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

| Metode | Efek |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Buat grid dari jalur kolom dan baris eksplisit |
| `.column_gap(gap: Int) -> GridLayout` | Tetapkan jarak dalam satuan sel antar kolom (dijepit ke `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Tetapkan jarak dalam satuan sel antar baris (dijepit ke `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Tetapkan celah kolom maupun baris (dijepit ke `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Selesaikan jalur dan kembalikan grid 2D yang diindeks sebagai `[row][column]` |

## Pintasan {#shortcuts}

Semua pembantu praktis berada di `core.term.layout.shortcuts` dan diekspor ulang
dari `core.term.layout`. `equal_columns` menerapkan jarak 1 sel antar kolom;
`equal_rows` menggunakan jarak nol.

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

## Responsif {#responsive}

`Breakpoint` adalah tipe rekaman yang membawa `public min_width: Int` dan `public name: Text` (mengimplementasikan `PartialEq`, `Eq`, `Clone`, dan `Debug`), serta
empat tingkat standar adalah konstanta modul sehingga aplikasi dapat
mendefinisikan titik henti kustom di sampingnya. `core.term.layout` mengekspor
ulang `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint`,
dan `responsive`; `matches_breakpoint` dan `responsive4` diimpor dari
`core.term.layout.responsive`.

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

Ambang batas: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — batas terlebar
adalah 160 kolom, dan `current_breakpoint` membandingkan terhadap `min_width`
dari yang terlebar ke bawah.
