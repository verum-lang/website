---
sidebar_position: 4
title: "API-Referenz – Stil"
description: "API-Referenz für Color, Rgb, Hsl, Style, Modifier, Theme und ColorProfile."
locale: "de"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/de/docs/stdlib/term/reference/api-style"
---

# API-Referenz – Stil & Farbe {#api-reference-style-color}

Alle Typen befinden sich in `core.term.style`. Angeleitete Darstellung: [Styling &
Themes](../guides/styling-theming.md).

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

| | |
|---|---|
| `// Häufige Konstanten` |  |
| `Color.Black  Color.DarkRed` |  |
| `Color.DarkGreen  Color.DarkYellow` |  |
| `Color.DarkBlue Color.DarkMagenta Color.DarkCyan  Color.Grey` |  |
| `Color.DarkGrey Color.Red` |  |
| `Color.Green` |  |
| `Color.Yellow` |  |
| `Color.Blue` |  |
| `Color.Magenta  Color.Cyan` |  |
| `Color.White` |  |

```verum
Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" oder "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h in [0,360], s/l in [0,1]
Hsl.to_rgb(&self) -> Rgb
Hsl.lighten(&self, f: Float) -> Hsl
Hsl.darken(&self, f: Float) -> Hsl
```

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
Style.DEFAULT                                 // alles None / leer
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // die sub_modifier-Menge
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // zusammenführen; `other` gewinnt
    .hyperlink(url: &Text) -> Self
```

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

| | |
|---|---|
| `Modifier.NONE` |  |
| `Modifier.BOLD` |  |
| `Modifier.DIM` |  |
| `Modifier.ITALIC` |  |
| `Modifier.UNDERLINED` |  |
| `Modifier.DOUBLE_UNDERLINED Modifier.CURLY_UNDERLINED` |  |
| `Modifier.SLOW_BLINK` |  |
| `Modifier.RAPID_BLINK` |  |
| `Modifier.REVERSED` |  |
| `Modifier.HIDDEN` |  |
| `Modifier.CROSSED_OUT` |  |
| `Modifier.OVERLINED` |  |
| `fn contains(&self, m: Modifier) -> Bool` |  |
| `fn union(&self, m: Modifier)` |  |
| `-> Modifier` |  |
| `fn intersect(&self, m: Modifier) -> Modifier` |  |
| `fn difference(&self, m: Modifier) -> Modifier` |  |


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

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` verwendet den wahrnehmungsbezogenen CIELAB-Abstand, um die
nächstgelegene darstellbare Farbe im Zielprofil zu finden – die richtige Wahl
für 16-Farben-Fallbacks bei ansonsten TrueColor-Eingaben.

## Text-Builder-DSL {#text-builder-dsl}

Der Span-Typ ist **`TextSpan`** (`core/term/widget/paragraph.vr`). Ein bloßes
`Span` ist ein völlig anderer Typ – der Makrohygiene-Span von `core.meta` –,
und ihn hier zu schreiben ist keine Kurzform.

```verum
mount core.term.style.text_builder.*;

bold(t: Text) -> TextSpan
italic(t: Text) -> TextSpan
dim(t: Text) -> TextSpan
underlined(t: Text) -> TextSpan
crossed_out(t: Text) -> TextSpan
reversed(t: Text) -> TextSpan

fg(t: Text, c: Color) -> TextSpan       bg(t: Text, c: Color) -> TextSpan
red(t: Text) -> TextSpan    green(t: Text) -> TextSpan    blue(t: Text) -> TextSpan
yellow(t: Text) -> TextSpan cyan(t: Text) -> TextSpan     magenta(t: Text) -> TextSpan
white(t: Text) -> TextSpan  grey(t: Text) -> TextSpan
```

:::note{title="Stil-Kontrollen im Interpreter"}
Die erfassten Kontrollen unterscheiden zwischen Modifikatoränderungen,
Vordergrundfarbe und einem ungestylten Roh-Span:

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

Ein Hilfsprogramm, das auflöst und nichts tut, würde allen dreien denselben
Stil geben. `bold` setzt genau `Modifier.BOLD` und keine Farbe, `green` setzt
eine Farbe und keinen Modifikator, `raw` setzt keines von beiden.
:::

## Farb-Hilfsfunktionen {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // Panic bei Parse-Fehler
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
