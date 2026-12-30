---
sidebar_position: 4
title: "Referensi API — gaya"
description: "Tipe Color, Rgb, Hsl, Style, Modifier, Theme, dan ColorProfile."
locale: "id"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/id/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color lulus di bawah interpreter (partial); suite modifier, theme, dan profile serta paritas AOT native memerlukan validasi terpisah."
---

# Referensi API — gaya & warna {#api-reference-style-color}

Semua tipe berada di `core.term.style`. Pembahasan terpandu: [penggayaan &
tema](../guides/styling-theming.md).

## Mulai cepat {#quick-start}

Urai warna heksadesimal, konversi antara RGB dan HSL, hitung luminans perseptual, dan bangun gradien warna:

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
    | FromHsl(Hsl);             // dikonversi ke Rgb saat render
```

Keenam belas warna ANSI adalah **varian**, bukan indeks `Base16(Int)` —
`Color.DarkRed` adalah konstruktor, bukan konstanta yang mewakili suatu indeks.
Tidak ada cabang `Lab` juga: `Lab` adalah tipe terpisah yang dicapai melalui
`Rgb.to_lab()` untuk pemrosesan perseptual, bukan warna yang diminta untuk
dirender oleh terminal.

| Warna ANSI standar | Varian terang / cerah |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Metode `Rgb` dan `Hsl` {#rgb-and-hsl-methods}

| Tipe | Metode | Tanda tangan |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` atau `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` dalam `[0, 360)`, `s`/`l` dalam `[0, 1]`) |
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

Permukaannya:

```text
Style.DEFAULT                                  // semua None / kosong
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
    .patch(other: Style) -> Style              // gabung; `other` menang
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` mengimplementasikan `PartialEq`, `Eq`, dan `Default`. Tautan hiper OSC 8 dilampirkan ke `TextSpan` melalui `core.term.style.hyperlink`,
bukan ke `Style`; lihat [Tautan hiper](#hyperlinks) di bawah.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` mengimplementasikan `PartialEq` dan `Eq`. Konstanta: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Metode | Tanda tangan |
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
// Setiap peran adalah `Style` penuh, bukan `Color`: sebuah peran membawa
// warna latar depan, latar belakang, warna garis bawah, dan modifier sekaligus,
// sehingga tema dapat menyatakan "teks redup adalah abu-abu redup miring" dalam satu field.
public type Theme is {
    // Permukaan
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interaktif
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantik
    error: Style, warning: Style, success: Style, info: Style,
    // Bingkai
    border: Style, border_focused: Style, divider: Style,
    // Penekanan teks
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seleksi
    selection: Style, cursor: Style,
};
```

Tidak ada `surface_alt`, `muted`, atau `accent`. Nama terdekat adalah
`surface_dim`, `text_muted`, dan `primary`, dan peran `on_*` menyatakan apa
yang digambar DI ATAS latar belakang berwarna — pasangan yang tidak dapat
dinyatakan oleh palet tiga nama.

| Metode | Tanda tangan |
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

`adapt_color` menggunakan jarak perseptual CIELAB untuk menemukan warna terdekat
yang dapat direpresentasikan dalam profil target — pilihan tepat untuk cadangan
16 warna pada masukan yang sejatinya truecolor. `core.term.style.profile` (dan
`core.term.style`) juga mengekspor pembantu `Rgb` mandiri: `darken`, `lighten`,
`lerp_color`, dan `gradient`.

## DSL pembangun teks {#text-builder-dsl}

Tipe rentangnya adalah **`TextSpan`** (`core/term/widget/paragraph.vr`).
`Span` polos adalah tipe yang sama sekali berbeda — span higienitas makro milik
`core.meta` — dan menuliskannya di sini bukanlah sebuah singkatan.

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

:::note{title="Memeriksa gaya span"}
`Style` dan `Modifier` menjaga field-nya tetap privat. Periksa gaya terselesaikan
dari sebuah span melalui metode kueri publik `has_modifier` dan `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` menetapkan `Modifier.BOLD` tanpa warna latar depan, `green` menetapkan
warna latar depan tanpa modifier, dan `TextSpan.raw` tidak menetapkan keduanya.
:::

## Utilitas warna {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` menerima `"#RRGGBB"` atau `"RRGGBB"` dan beralih ke `Color.White` pada
masukan yang tidak valid (tidak panic). `hex_gradient` menjadikan string titik
akhir yang tidak valid sebagai putih secara bawaan dan mengembalikan `List<Color>`.

## Tautan hiper {#hyperlinks}

`core.term.style.hyperlink` menyediakan tautan hiper terminal OSC 8 dan memperluas
`TextSpan` dengan `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` memvalidasi `uri` dengan `is_safe_uri_for_osc` dan mengembalikan
`IoErrorKind.InvalidInput` jika mengandung byte kontrol C0 (`< 0x20`) atau
DEL (`0x7F`), mencegah penghentian dini urutan OSC 8.
