---
sidebar_position: 5
title: Yerleşim
description: "Rect, LayoutConstraint, FlexLayout, GridLayout — üç tamamlayıcı yerleşim motoru."
locale: "tr"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/tr/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "core.term.layout için kavramsal kılavuz; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} yorumlayıcı altında geçer (partial) ve buna core-tests/term/layout/constraint içindeki kısmi kapsam eşlik eder; yerel AOT denkliği ise ayrı olarak izlenmektedir."
---

# Yerleşim {#layout}

`core.term.layout` üç yerleşim (layout) motoru sunar. Bunlar birbirinin
alternatifi değildir; her biri farklı bir sorun biçimi için doğru araçtır.
Üçü de `Rect` alanları üretir (`TermLayout` ve `FlexLayout`'tan `List<Rect>`,
`GridLayout`'tan `List<List<Rect>>`); bu sayede tek bir görünüm içinde
bunları serbestçe iç içe geçirebilir ve bir arada kullanabilirsiniz.

## Hızlı başlangıç {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Sabit kenar çubuğu + büyüyen ana bölme ile 1-B satır yerleşimi.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Ana bölme içinde 2-B ızgara.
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

Yerleşim motorları terminal hücreleri cinsinden dikdörtgenler üretir ve
bileşenler (widgets) bunların içine çizilir. Başlangıç noktası (orijin) sol
üsttedir. Artan `x` sağa, artan `y` aşağı hareket eder. Sağ ve alt kenarlar
hariç tutulur (exclusive).

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — doğrusal bölücü {#constraint-linear-splitter}

En basit motor: tek bir `Rect` alanını bir eksen boyunca boyutlandırma
kuralları listesine göre böler. `core.term.layout`, `LayoutConstraint` ve
`TermLayout` türlerini tanımlar ve bunları `Constraint` ve `Layout` kısa
takma adlarıyla da dışa aktarır.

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

Çözücü, kısıtları öncelik sırasına göre beş açgözlü geçişte çözer:
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` tam olarak `n` hücre talep eder (kalan alana göre kırpılır).
- `Min(n)` en az `n` hücre garanti eder ve `Max(n)` en fazla `n` hücre ile sınırlar.
- `Percentage(p)` kullanılabilir alanın `p / 100` kadarını alır (`0..100` aralığına ve kalan alana göre kırpılır).
- `Ratio(num, den)` önceki geçişlerden sonra kalan alanın `num / den` kadarını alır.
- `Fill(w)` açgözlü varyanttır: tüm `Fill` kısıtları kalan alanı `w` ağırlığına göre paylaşır; yuvarlama artığı son `Fill` girdisine atanır.

Tek boyutlu bir bölünmeye (araç çubuğu / ana alan / durum satırı) sahipseniz
ve satır sarmaya ihtiyacınız yoksa `TermLayout` kullanın.

## `Flex` — CSS Flexbox Seviye 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Kapsayıcı Rect"] --> Items["Öğeler"]
    Items -->|flex-grow/shrink| G["Büyütme"]
    Items -->|flex-basis| B["Temel"]
    Items -->|justify-content| J["Ana eksen hizalama"]
    Items -->|align-items| A["Çapraz hizalama"]
    A --> Out["List&lt;Rect&gt;"]
```

Tam CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Öğe başına `FlexItem` oluşturucuları: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Büyütme/küçültme algoritması CSS belirtimini izler — bir `min_size` veya
`max_size` sınırına ulaşan öğeler dondurulur, ardından kalan boş alan herkes
donuncaya veya dağıtılacak alan kalmayıncaya dek donmamış öğeler arasında
yeniden dağıtılır.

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

Araç çubukları, yatay olarak esneyen satırlar, sarmalı kart ızgaraları ve öğe
başına büyüme denetimi gerektiren her türlü 1-B yerleşim için `FlexLayout`
kullanın.

## `Grid` — CSS Grid Seviye 1 {#grid-css-grid-level-1}

CSS tarzı iz boyutlandırmasına sahip iki boyutlu izler:

```verum
public type GridTrack is
    | Fixed(Int)            // kesin hücre sayısı
    | Fr(Float)             // kesirli kalan pay
    | MinMax(Int, Int)      // en az ve en fazla hücre sayısı
    | Auto;                 // yerleşimde Fr(1.0) olarak ele alınır

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Gösterge panelleri, etiket/değer sütunlu formlar ve aynı anda hem tutarlı
satırlar *hem de* tutarlı sütunlar istediğiniz her yer için `GridLayout`
(`.gap(n)`, `.column_gap(n)` veya `.row_gap(n)` ile) kullanın.

## Kısayollar {#shortcuts}

En yaygın yerleşimler `core.term.layout.shortcuts` içinde hazır sunulur:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // ortada 60×20 kutu
```

Yüzde tabanlı bölmeler için `percentage_split(area, &pcts)` ve
`percentage_rows(area, &pcts)` işlevleri de sağlanmıştır.

## Duyarlı (Responsive) {#responsive}

`core.term.layout.responsive`, `Breakpoint` türünü dört standart genişlik
eşiğiyle bir kayıt türü olarak tanımlar: `MOBILE` (`0..79` sütun), `TABLET`
(`80..119` sütun), `DESKTOP` (`120..159` sütun) ve `WIDE` (`160+` sütun).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Terminal genişliğine göre farklı bir yerleşim seçmek için `view()` içinde
`matches_breakpoint` veya `responsive` kullanın:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Terminal yeniden boyutlandırmalarına `Event.Resize(ResizeEvent)` üzerinden
yanıt verin veya periyodik güncellemeler için `Subscription.Interval`
(`core.term.app.subscription.interval`) kullanın.

## Motor seçimi {#choosing-a-layout-engine}

| Sorun | Motor |
|---|---|
| "Araç çubuğu + ana alan + durum çubuğu" | `TermLayout` (`LayoutConstraint`) |
| "İki sütun, sağ taraf büyür" | `FlexLayout` |
| "Kartları satır başına N olacak şekilde sar" | `FlexWrap.Wrap` ile `FlexLayout` |
| "Sol bölme sabit 30 sütun, sağ kalan alanı doldurur" | `sidebar_main` kısayolu |
| "Başlık satırı + kart ızgaralı gösterge paneli" | `TermLayout` + `GridLayout` |
| "Etiket sütunu ve girdi sütunlu form" | `GridLayout` |
| "Yeniden boyutlandırılabilir iki bölmeli ayrım" | [`Split`](../widgets/overview.md) (`TermSplit`) bileşeni |
