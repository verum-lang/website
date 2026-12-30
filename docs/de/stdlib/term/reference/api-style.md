---
sidebar_position: 4
title: "API-Referenz – Stil"
description: "API-Referenz für Color, Rgb, Hsl, Style, Modifier, Theme und ColorProfile."
locale: "de"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/de/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color besteht unter dem Interpreter (partial); die Suiten modifier, theme und profile sowie native AOT-Parität erfordern eine gesonderte Validierung."
---

# API-Referenz – Stil & Farbe {#api-reference-style-color}

Alle Typen befinden sich in `core.term.style`. Angeleitete Darstellung: [Styling &
Themes](../guides/styling-theming.md).

## Schnellstart {#quick-start}

Parsen Sie Hex-Farben, konvertieren Sie zwischen RGB und HSL, berechnen Sie die wahrgenommene Luminanz und erzeugen Sie einen Farbverlauf:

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
    | FromHsl(Hsl);             // wird beim Rendern in Rgb umgewandelt
```

Die sechzehn ANSI-Farben sind **Varianten**, kein `Base16(Int)`-Index –
`Color.DarkRed` ist ein Konstruktor, keine Konstante, die für einen Index
steht. Es gibt auch keinen `Lab`-Zweig: `Lab` ist ein eigener Typ, der über
`Rgb.to_lab()` für wahrnehmungsbezogene Berechnungen erreicht wird, niemals
eine Farbe, die ein Terminal direkt rendern soll.

| Standard-ANSI-Farben | Helle Varianten |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Methoden von `Rgb` und `Hsl` {#rgb-and-hsl-methods}

| Typ | Methode | Signatur |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` oder `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` in `[0, 360)`, `s`/`l` in `[0, 1]`) |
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

Die Oberfläche:

```text
Style.DEFAULT                                  // alles None / leer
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
    .patch(other: Style) -> Style              // zusammenführen; `other` gewinnt
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implementiert `PartialEq`, `Eq` und `Default`. OSC-8-Hyperlinks werden über `core.term.style.hyperlink` an `TextSpan` angehängt,
nicht an `Style`; siehe [Hyperlinks](#hyperlinks) unten.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implementiert `PartialEq` und `Eq`. Konstanten: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Methode | Signatur |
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
// Jede Rolle ist ein vollständiger `Style`, keine `Color`: eine Rolle trägt
// Vordergrund, Hintergrund, Unterstreichungsfarbe und Modifikatoren zusammen,
// sodass ein Theme in einem Feld sagen kann „gedämpfter Text ist blassgrau kursiv“.
public type Theme is {
    // Flächen
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interaktiv
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantisch
    error: Style, warning: Style, success: Style, info: Style,
    // Rahmen
    border: Style, border_focused: Style, divider: Style,
    // Textbetonung
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Auswahl
    selection: Style, cursor: Style,
};
```

Es gibt kein `surface_alt`, `muted` oder `accent`. Die nächstliegenden Namen sind
`surface_dim`, `text_muted` und `primary`, und die `on_*`-Rollen geben an, was
AUF einem farbigen Hintergrund gezeichnet werden soll – eine Paarung, die die
Drei-Namen-Palette nicht ausdrücken konnte.

| Methode | Signatur |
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

`adapt_color` verwendet den wahrnehmungsbezogenen CIELAB-Abstand, um die
nächstgelegene darstellbare Farbe im Zielprofil zu finden – die richtige Wahl
für 16-Farben-Fallbacks bei ansonsten TrueColor-Eingaben. `core.term.style.profile`
(und `core.term.style`) exportieren außerdem eigenständige `Rgb`-Hilfsfunktionen:
`darken`, `lighten`, `lerp_color` und `gradient`.

## Text-Builder-DSL {#text-builder-dsl}

Der Span-Typ ist **`TextSpan`** (`core/term/widget/paragraph.vr`). Ein bloßes
`Span` ist ein völlig anderer Typ – der Makrohygiene-Span von `core.meta` –,
und ihn hier zu schreiben ist keine Kurzform.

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

:::note{title="Span-Stile inspizieren"}
`Style` und `Modifier` halten ihre Felder privat. Prüfen Sie den aufgelösten
Stil eines Spans über die öffentlichen Abfragemethoden `has_modifier` und `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` setzt `Modifier.BOLD` ohne Vordergrundfarbe, `green` setzt eine
Vordergrundfarbe ohne Modifikator, und `TextSpan.raw` setzt keines von beiden.
:::

## Farb-Hilfsfunktionen {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` akzeptiert `"#RRGGBB"` oder `"RRGGBB"` und fällt bei ungültiger Eingabe
auf `Color.White` zurück (es löst keine Panic aus). `hex_gradient` verwendet bei
ungültigen Endpunkt-Zeichenketten standardmäßig Weiß und gibt `List<Color>` zurück.

## Hyperlinks {#hyperlinks}

`core.term.style.hyperlink` stellt OSC-8-Terminal-Hyperlinks bereit und erweitert
`TextSpan` um `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` validiert `uri` mit `is_safe_uri_for_osc` und gibt
`IoErrorKind.InvalidInput` zurück, falls ein C0-Steuerbyte (`< 0x20`) oder
DEL (`0x7F`) enthalten ist, um ein vorzeitiges Beenden der OSC-8-Sequenz zu verhindern.
