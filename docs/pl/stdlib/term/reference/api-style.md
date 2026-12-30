---
sidebar_position: 4
title: Dokumentacja API — style
description: "Typy Color, Rgb, Hsl, Style, Modifier, Theme i ColorProfile."
locale: "pl"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/pl/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color przechodzi w interpreterze (partial); zestawy modifier, theme i profile oraz parytet natywnego AOT wymagają osobnej walidacji."
---

# Dokumentacja API — style i kolory {#api-reference-style-color}

Wszystkie typy znajdują się w `core.term.style`. Ujęcie przewodnikowe: [stylowanie i
motywy](../guides/styling-theming.md).

## Szybki start {#quick-start}

Parsuj kolory szesnastkowe, konwertuj między RGB i HSL, obliczaj luminancję percepcyjną oraz twórz gradient kolorów:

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
    | FromHsl(Hsl);             // konwertowane do Rgb podczas renderowania
```

Szesnaście kolorów ANSI to **warianty**, a nie indeks `Base16(Int)` —
`Color.DarkRed` jest konstruktorem, a nie stałą reprezentującą indeks.
Nie ma też wariantu `Lab`: `Lab` jest odrębnym typem dostępnym przez
`Rgb.to_lab()` do obliczeń percepcyjnych, nigdy zaś kolorem, który terminal ma
renderować.

| Standardowe kolory ANSI | Jasne warianty |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Metody `Rgb` i `Hsl` {#rgb-and-hsl-methods}

| Typ | Metoda | Sygnatura |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` lub `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` w `[0, 360)`, `s`/`l` w `[0, 1]`) |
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

Powierzchnia API:

```text
Style.DEFAULT                                  // wszystkie pola None / puste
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
    .patch(other: Style) -> Style              // łączenie; `other` ma pierwszeństwo
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implementuje `PartialEq`, `Eq` i `Default`. Hiperłącza OSC 8 dołącza się do `TextSpan` poprzez `core.term.style.hyperlink`, a nie
do `Style`; zobacz [Hiperłącza](#hyperlinks) poniżej.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implementuje `PartialEq` i `Eq`. Stałe: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Metoda | Sygnatura |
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
// Każda rola to pełny `Style`, a nie `Color`: rola przenosi razem
// kolor tekstu, tło, kolor podkreślenia i modyfikatory, dzięki czemu
// motyw może wyrazić „wyciszony tekst to przygaszony szary kursywą” w jednym polu.
public type Theme is {
    // Powierzchnie
    surface: Style, surface_dim: Style, on_surface: Style,
    // Elementy interaktywne
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantyczne
    error: Style, warning: Style, success: Style, info: Style,
    // Obramowania
    border: Style, border_focused: Style, divider: Style,
    // Wyróżnienia tekstu
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Zaznaczenie
    selection: Style, cursor: Style,
};
```

Nie ma pól `surface_alt`, `muted` ani `accent`. Najbliższe nazwy to
`surface_dim`, `text_muted` oraz `primary`, a role `on_*` określają, co
rysować NA kolorowym tle — zestawienia, którego trzyskładnikowa paleta
nie potrafiła wyrazić.

| Metoda | Sygnatura |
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

`adapt_color` wykorzystuje odległość percepcyjną CIELAB do znalezienia najbliższego
reprezentowalnego koloru w docelowym profilu — właściwy wybór dla trybów zapasowych
16-kolorowych przy danych wejściowych truecolor. `core.term.style.profile` (oraz
`core.term.style`) eksportują także samodzielne funkcje pomocnicze `Rgb`: `darken`,
`lighten`, `lerp_color` i `gradient`.

## DSL do budowania tekstu {#text-builder-dsl}

Typem fragmentu jest **`TextSpan`** (`core/term/widget/paragraph.vr`). Goły typ
`Span` to zupełnie inny typ — reprezentuje zakres higieny makr z `core.meta` —
i użycie go w tym miejscu nie jest skrótem.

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

:::note{title="Inspekcja stylów fragmentu"}
`Style` i `Modifier` utrzymują swoje pola jako prywatne. Rozwiązany styl fragmentu
możesz sprawdzić poprzez publiczne metody zapytań `has_modifier` i `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` ustawia `Modifier.BOLD` bez koloru tekstu, `green` ustawia
kolor tekstu bez modyfikatora, a `TextSpan.raw` nie ustawia żadnego z nich.
:::

## Narzędzia kolorów {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` akceptuje `"#RRGGBB"` lub `"RRGGBB"` i dla nieprawidłowego wejścia zwraca
domyślnie `Color.White` (nie wpada w panikę). `hex_gradient` dla nieprawidłowych
napisów krańcowych domyślnie przyjmuje biel i zwraca `List<Color>`.

## Hiperłącza {#hyperlinks}

`core.term.style.hyperlink` udostępnia hiperłącza terminala OSC 8 i rozszerza
`TextSpan` o `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` weryfikuje `uri` za pomocą `is_safe_uri_for_osc` i zwraca
`IoErrorKind.InvalidInput`, jeśli zawiera dowolny bajt sterujący C0 (`< 0x20`) lub
DEL (`0x7F`), zapobiegając przedwczesnemu zakończeniu sekwencji OSC 8.
