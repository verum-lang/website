---
sidebar_position: 3
title: "API başvurusu — yerleşim"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Duyarlı yerleşim."
locale: "tr"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/tr/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} yorumlayıcı altında geçer (partial) ve buna core-tests/term/layout/constraint içindeki kısmi kapsam eşlik eder; yerel AOT denkliği ayrı olarak izlenmektedir."
---

# API başvurusu — yerleşim {#api-reference-layout}

Tüm türler `core.term.layout` içinde bulunur. Kılavuzlu kullanım için
[yerleşim kavramı sayfasına](../concepts/layout-system.md) bakın.

## Hızlı başlangıç {#quick-start}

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

Bir dikdörtgen, terminal hücrelerinin yarı açık bir aralığını kapsar.
`Rect.new(x, y, width, height)` ile oluşturun. Başlangıç noktası işaretlidir
ve yazılabilirdir. Yapıcı negatif boyutları sıfıra kırpar. Boyutları
`width()` ve `height()` ile okuyun. `core.term.layout.rect` ayrıca
Manhattan uzaklığı için `Position.new(x, y)`, `Position.origin()` ve
`distance(&other)` ile `Position` (`{ public x: Int, public y: Int }`)
sağlar.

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

| İşlem | Sonuç |
| --- | --- |
| `left()`, `top()` | İlk hücrenin koordinatları |
| `right()`, `bottom()` | Dışlayıcı bitiş koordinatları |
| `area()`, `is_empty()` | Hücre sayısı ve herhangi bir boyutun sıfır olup olmadığı |
| `contains(x, y)`, `clamp_position(x, y)` | Üyeliği sına veya bir konumu sınırlara kırp. Boş bir eksen başlangıç noktasına kırpılır. |
| `inner(margin)`, `centered(width, height)` | Sınırları içeri doğru daralt veya boyutları içine sığan bir dikdörtgeni ortala |
| `intersection(&other)`, `union(&other)` | Örtüşme veya çevreleyen dikdörtgen |
| `split_horizontal(at)`, `split_vertical(at)` | Sol veya üst kenardan kırpılmış bir uzaklıkta bölünmüş iki dikdörtgen |

## `Margin` {#margin}

İşaretli alanlar `top`, `right`, `bottom` ve `left` şeklindedir.
`Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`,
`Margin.vertical(n)` veya `Margin.symmetric(horizontal, vertical)` kullanın.
`total_horizontal()` ve `total_vertical()` yöntemleri karşılık gelen kenarları
toplar.

## `LayoutConstraint` {#layoutconstraint}

Terminal yerleşimi için `LayoutConstraint` ve `TermLayout` kullanın.
`core.term.layout` ayrıca kısa takma adlar olarak `Constraint` ve `Layout`
adlarını yeniden dışa aktarır; ancak yalın `Constraint` ve `Layout` diğer
standart kütüphane modüllerinde de (`core.database.sqlite.native.vtabs.protocol.Constraint`,
`core.mem.Layout` ve `core.math.tensor.Layout`) mevcuttur. Bölme eksenini
yapıcı üzerinden seçin (`TermLayout.horizontal()` veya `TermLayout.vertical()`).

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

| Yöntem | Etki |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Genişliği sütunlara bölen yatay bir yerleşim oluşturur |
| `TermLayout.vertical() -> TermLayout` | Yüksekliği satırlara bölen dikey bir yerleşim oluşturur |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Panel başına boyutlandırma kısıtlamalarını ayarlar |
| `.margin(m: Margin) -> TermLayout` | Bölmeden önce dış kenar boşluğu girintisini ayarlar |
| `.flex(f: Flex) -> TermLayout` | Boş alan dağıtım kipini ayarlar |
| `.spacing(n: Int) -> TermLayout` | Bitişik paneller arasındaki hücre cinsinden boşluğu ayarlar |
| `.split(&self, area: Rect) -> List<Rect>` | Kısıtlamaları beş öncelik geçişinde çözer ve kısıtlama başına bir `Rect` döndürür |

## Esnek (Flex) yerleşim {#flex-layout}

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

| Yöntem | Etki |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Varsayılan hizalamaya sahip ve alt satıra kaymayan satır yönlü bir flex kapsayıcısı oluşturur |
| `FlexLayout.column() -> FlexLayout` | Sütun yönlü bir flex kapsayıcısı oluşturur |
| `.wrap(w: FlexWrap) -> FlexLayout` | Tek satır ile alt satıra kayan flex satırları arasında denetim sağlar |
| `.justify(j: JustifyContent) -> FlexLayout` | Kalan alanı ana eksen boyunca dağıtır |
| `.align_items(a: AlignItems) -> FlexLayout` | Öğeler için varsayılan çapraz eksen hizalamasını ayarlar |
| `.align_content(ac: AlignContent) -> FlexLayout` | Kaydırılmış satırları çapraz eksen boyunca dağıtır |
| `.gap(n: Int) -> FlexLayout` | Bitişik öğeler arasındaki hücre cinsinden boşluğu ayarlar |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Tüm öğeler için konumlandırılmış dikdörtgenleri hesaplar |
| `FlexItem.new() -> FlexItem` | Varsayılan bir öğe oluşturur (`Auto` temel, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | flex-grow ağırlığını ayarlar |
| `.shrink(f: Float) -> FlexItem` | flex-shrink ağırlığını ayarlar |
| `.fixed(n: Int) -> FlexItem` | `FlexBasis.Fixed(n)` değerini ayarlar |
| `.percentage(p: Int) -> FlexItem` | `FlexBasis.Percentage(p)` değerini ayarlar |
| `.min(n: Int) -> FlexItem` | En küçük ana eksen boyutunu ayarlar |
| `.max(n: Int) -> FlexItem` | En büyük ana eksen boyutunu ayarlar |
| `.align(a: AlignItems) -> FlexItem` | Bu öğe için çapraz eksen hizalamasını geçersiz kılar |

## Izgara (Grid) yerleşimi {#grid-layout}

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

| Yöntem | Etki |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Açık sütun ve satır izlerinden bir ızgara oluşturur |
| `.column_gap(gap: Int) -> GridLayout` | Sütunlar arasındaki hücre cinsinden boşluğu ayarlar (`>= 0` olarak kırpılır) |
| `.row_gap(gap: Int) -> GridLayout` | Satırlar arasındaki hücre cinsinden boşluğu ayarlar (`>= 0` olarak kırpılır) |
| `.gap(gap: Int) -> GridLayout` | Hem sütun hem de satır boşluklarını ayarlar (`>= 0` olarak kırpılır) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | İzleri çözümler ve `[row][column]` biçiminde dizinlenen 2 boyutlu bir ızgara döndürür |

## Kısayollar {#shortcuts}

Tüm kolaylık yardımcıları `core.term.layout.shortcuts` içinde bulunur ve
`core.term.layout` üzerinden yeniden dışa aktarılır. `equal_columns` sütunlar
arasına 1 hücrelik boşluk uygular; `equal_rows` sıfır boşluk kullanır.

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

## Duyarlı yerleşim {#responsive}

`Breakpoint`, `public min_width: Int` ve `public name: Text` alanlarını taşıyan (`PartialEq`, `Eq`, `Clone` ve `Debug` uygulayan) bir kayıt türüdür; dört
standart katman modül sabitidir, böylece uygulamalar bunların yanında özel
kırılma noktaları tanımlayabilir. `core.term.layout` şunları yeniden dışa
aktarır: `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`, `WIDE`,
`current_breakpoint` ve `responsive`; `matches_breakpoint` ve `responsive4`
ise `core.term.layout.responsive` içinden içe aktarılır.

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

Eşik değerleri: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — en geniş
sınır 160 sütundur ve `current_breakpoint` en genişten aşağıya doğru `min_width`
ile karşılaştırma yapar.
