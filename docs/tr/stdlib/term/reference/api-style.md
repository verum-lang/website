---
sidebar_position: 4
title: "API başvurusu — stil"
description: "Color, Rgb, Hsl, Style, Modifier, Theme ve ColorProfile türleri."
locale: "tr"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "9b56c44cd66d4ec4"
slug: "/tr/docs/stdlib/term/reference/api-style"
status: regression-only
status_detail: "core-tests/term/style/color yorumlayıcı altında yalnızca regresyon kapsamı taşımaktadır; modifier, theme ve profile paketleri doğrulanmamış durumdadır."
---

# API başvurusu — stil ve renk {#api-reference-style-color}

Tüm türler `core.term.style` içinde bulunur. Kılavuzlu anlatım: [stil ve
temalar](../guides/styling-theming.md).

## Hızlı başlangıç {#quick-start}

Onaltılık renkleri ayrıştırın, RGB ile HSL arasında dönüşüm yapın, algısal parlaklığı hesaplayın ve bir renk gradyanı oluşturun:

```verum
mount core.term.style.{Color, Hsl, Rgb};

fn main() {
    let brand = Rgb.from_hex(&"#1e88e5").unwrap();
    let hsl: Hsl = brand.to_hsl();
    let back = hsl.to_rgb();
    let grad = Rgb.gradient(brand, Rgb.new(255_u8, 255_u8, 255_u8), 4);
    let _c = Color.TrueColor(back);
    assert_eq(grad.len(), 4);
    assert(brand.luminance() > 0.0);
    print(f"term style ok: ansi256={brand.to_ansi256()}, steps={grad.len()}\n");
}
```

## `Color` {#color}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)              // 0..255
    | TrueColor(Rgb)
    | FromHsl(Hsl);             // işleme sırasında Rgb'ye dönüştürülür
```

On altı ANSI rengi bir `Base16(Int)` dizini değil, **varyantlardır** —
`Color.DarkRed`, bir dizini temsil eden bir sabit değil, bir yapıcıdır.
Bir `Lab` kolu da yoktur: `Lab`, terminale işlemesi söylenecek bir renk
değil, algısal çalışmalar için `Rgb.to_lab()` üzerinden ulaşılan ayrı bir
türdür.

| Standart ANSI renkleri | Parlak / açık varyantlar |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### `Rgb` ve `Hsl` yöntemleri {#rgb-and-hsl-methods}

| Tür | Yöntem | İmza |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` veya `"RRGGBB"`) |
| `Rgb` | `to_lab` | `fn to_lab(&self) -> Lab` |
| `Rgb` | `to_hsl` | `fn to_hsl(&self) -> Hsl` |
| `Rgb` | `lighten` | `fn lighten(&self, factor: Float) -> Rgb` |
| `Rgb` | `darken` | `fn darken(&self, factor: Float) -> Rgb` |
| `Rgb` | `lerp` | `fn lerp(&self, other: &Rgb, t: Float) -> Rgb` |
| `Rgb` | `gradient` | `Rgb.gradient(from: Rgb, to: Rgb, steps: Int) -> List<Rgb>` |
| `Rgb` | `perceptual_distance` | `fn perceptual_distance(&self, other: &Rgb) -> Float` |
| `Rgb` | `to_ansi256` | `fn to_ansi256(&self) -> Int` |
| `Rgb` | `to_base16` | `fn to_base16(&self) -> Color` |
| `Rgb` | `luminance` | `fn luminance(&self) -> Float` |
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` `[0, 360)` aralığında, `s`/`l` `[0, 1]` aralığında) |
| `Hsl` | `to_rgb` | `fn to_rgb(&self) -> Rgb` |
| `Hsl` | `from_rgb` | `Hsl.from_rgb(rgb: &Rgb) -> Hsl` |

## `Style` {#style}

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

Yüzey:

```text
Style.DEFAULT                                  // tümü None / boş
Style.new() -> Style
Style.reset() -> Style                         // fg/bg/underline_color = Some(Color.Reset)
    .fg(color: Color) -> Style
    .bg(color: Color) -> Style
    .underline_color(color: Color) -> Style
    .bold()            .dim()          .italic()
    .underlined()      .slow_blink()   .rapid_blink()
    .reversed()        .hidden()       .crossed_out()
    .overlined()       .double_underlined() .curly_underlined()
    .not_bold()        .not_dim()      .not_italic()    .not_underlined()
    .patch(other: Style) -> Style              // birleştir; `other` kazanır
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style`, `PartialEq`, `Eq` ve `Default` protokollerini uygular. OSC 8 köprüleri `Style` yerine `core.term.style.hyperlink` aracılığıyla
`TextSpan` üzerine eklenir; aşağıdaki [Köprüler](#hyperlinks) bölümüne bakın.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier`, `PartialEq` ve `Eq` protokollerini uygular. Sabitler: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Yöntem | İmza |
| --- | --- |
| `new` | `Modifier.new() -> Modifier` |
| `union` | `fn union(self, other: Modifier) -> Modifier` |
| `intersection` | `fn intersection(self, other: Modifier) -> Modifier` |
| `difference` | `fn difference(self, other: Modifier) -> Modifier` |
| `symmetric_difference` | `fn symmetric_difference(self, other: Modifier) -> Modifier` |
| `insert` | `fn insert(self, other: Modifier) -> Modifier` |
| `remove` | `fn remove(self, other: Modifier) -> Modifier` |
| `contains` | `fn contains(&self, flag: Modifier) -> Bool` |
| `is_empty` | `fn is_empty(&self) -> Bool` |


## `Theme` {#theme}

```verum
// Her rol bir `Color` değil, eksiksiz bir `Style`'dır: bir rol ön planı,
// arka planı, alt çizgi rengini ve niteleyicileri birlikte taşır; böylece
// bir tema tek bir alanda "soluk metin kısık gri italiktir" diyebilir.
public type Theme is {
    // Yüzeyler
    surface: Style, surface_dim: Style, on_surface: Style,
    // Etkileşimli
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Anlamsal
    error: Style, warning: Style, success: Style, info: Style,
    // Kenarlıklar
    border: Style, border_focused: Style, divider: Style,
    // Metin vurgusu
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seçim
    selection: Style, cursor: Style,
};
```

`surface_alt`, `muted` veya `accent` yoktur. En yakın adlar `surface_dim`,
`text_muted` ve `primary` olup, `on_*` rolleri renkli bir arka planın
ÜZERİNE ne çizileceğini belirtir — üç adlık paletin ifade edemediği bir
eşleştirme.

| Yöntem | İmza |
| --- | --- |
| `dark` | `Theme.dark() -> Theme` |
| `light` | `Theme.light() -> Theme` |
| `auto_detect` | `Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme` |
| `role` | `fn role(&self, name: &Text) -> Style` |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(color: Color, profile: ColorProfile) -> Color;
```

`adapt_color`, hedef profilde temsil edilebilen en yakın rengi bulmak için
CIELAB algısal uzaklığını kullanır — truecolor girdiler için 16 renkli geri
dönüşlerde doğru seçimdir. `core.term.style.profile` (ve `core.term.style`)
ayrıca bağımsız `Rgb` yardımcılarını da dışa aktarır: `darken`, `lighten`,
`lerp_color` ve `gradient`.

## Metin oluşturucu DSL {#text-builder-dsl}

Aralık (span) türü **`TextSpan`**'dır (`core/term/widget/paragraph.vr`).
Yalın bir `Span` tamamen farklı bir türdür — `core.meta`'nın makro hijyeni
aralığıdır — ve burada onu yazmak bir kısaltma değildir.

```verum
mount core.term.style.text_builder.*;

public fn bold(text: Text) -> TextSpan;
public fn italic(text: Text) -> TextSpan;
public fn dim(text: Text) -> TextSpan;
public fn underlined(text: Text) -> TextSpan;
public fn crossed_out(text: Text) -> TextSpan;
public fn reversed(text: Text) -> TextSpan;

public fn fg(text: Text, color: Color) -> TextSpan;
public fn bg(text: Text, color: Color) -> TextSpan;
public fn red(text: Text) -> TextSpan;
public fn green(text: Text) -> TextSpan;
public fn blue(text: Text) -> TextSpan;
public fn yellow(text: Text) -> TextSpan;
public fn cyan(text: Text) -> TextSpan;
public fn magenta(text: Text) -> TextSpan;
public fn white(text: Text) -> TextSpan;
public fn grey(text: Text) -> TextSpan;
```

:::note{title="Aralık stillerini inceleme"}
`Style` ve `Modifier` alanlarını özel tutar. Bir aralığın çözümlenmiş
stilini genel sorgu yöntemleri `has_modifier` ve `has_fg` üzerinden inceleyin:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold`, ön plan rengi olmadan `Modifier.BOLD` ayarlar; `green`, niteleyici
olmadan bir ön plan rengi ayarlar; `TextSpan.raw` ise ikisini de ayarlamaz.
:::

## Renk yardımcıları {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex`, `"#RRGGBB"` veya `"RRGGBB"` biçimini kabul eder ve geçersiz girdide
`Color.White` değerine geri döner (paniklemez). `hex_gradient`, geçersiz uç
nokta dizgelerini varsayılan olarak beyaza çevirir ve `List<Color>` döndürür.

## Köprüler {#hyperlinks}

`core.term.style.hyperlink`, OSC 8 terminal köprüleri sağlar ve `TextSpan`
türünü `fn hyperlink(self, uri: Text) -> HyperlinkSpan` ile genişletir:

```verum
public type HyperlinkSpan is {
    span: TextSpan,
    uri: Text,
};

public fn is_safe_uri_for_osc(uri: &Text) -> Bool;
public fn write_hyperlink(
    writer: &mut (dyn EscapeWriter),
    uri: &Text,
    text: &Text,
) -> IoResult<()>;
```

`write_hyperlink`, `uri` değerini `is_safe_uri_for_osc` ile doğrular ve
OSC 8 dizisinin erken sonlanmasını önlemek için herhangi bir C0 denetim
baytı (`< 0x20`) veya DEL (`0x7F`) içeriyorsa `IoErrorKind.InvalidInput`
döndürür.
