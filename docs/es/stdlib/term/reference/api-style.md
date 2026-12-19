---
sidebar_position: 4
title: Referencia de API — estilo
description: "Referencia de Color, Rgb, Hsl, Style, Modifier, Theme y ColorProfile."
locale: "es"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/es/docs/stdlib/term/reference/api-style"
---

# Referencia de API — estilo y color {#api-reference-style-color}

Todos los tipos residen en `core.term.style`. Tratamiento guiado: [estilos y
temas](../guides/styling-theming.md).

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
    | FromHsl(Hsl);             // convertido a Rgb al renderizar
```

Los dieciséis colores ANSI son **variantes**, no un índice `Base16(Int)`:
`Color.DarkRed` es un constructor, no una constante que representa un índice.
Tampoco existe una rama `Lab`: `Lab` es un tipo independiente al que se accede
mediante `Rgb.to_lab()` para trabajo perceptual, nunca un color que se pida
renderizar a un terminal.

| | |
|---|---|
| `// Constantes comunes` |  |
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
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" o "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h en [0,360], s/l en [0,1]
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

La superficie de la API:

```text
Style.DEFAULT                                 // todo None / vacío
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // conjunto sub_modifier
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // fusionar; prevalece `other`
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
// Cada rol es un `Style` completo, no un `Color`: un rol porta primer plano,
// fondo, color de subrayado y modificadores juntos, de modo que un tema puede
// expresar "el texto atenuado es gris tenue en cursiva" en un único campo.
public type Theme is {
    // Superficies
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interactivos
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semánticos
    error: Style, warning: Style, success: Style, info: Style,
    // Bordes
    border: Style, border_focused: Style, divider: Style,
    // Énfasis de texto
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Selección
    selection: Style, cursor: Style,
};
```

No existen `surface_alt`, `muted` ni `accent`. Los nombres más cercanos son
`surface_dim`, `text_muted` y `primary`, y los roles `on_*` indican qué dibujar
SOBRE un fondo coloreado, un emparejamiento que la paleta de tres nombres no
podía expresar.

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` utiliza la distancia perceptual CIELAB para encontrar el color
representable más cercano en el perfil de destino: la elección adecuada para
respaldos de 16 colores sobre entradas que de otro modo serían *truecolor*.

## DSL de construcción de texto {#text-builder-dsl}

El tipo de fragmento es **`TextSpan`** (`core/term/widget/paragraph.vr`). Un
`Span` sin calificar es un tipo completamente distinto —el *span* de higiene
de macros de `core.meta`—, y escribirlo aquí no es una abreviatura.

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

:::note{title="Controles de estilo del intérprete"}
Los controles registrados distinguen entre cambios de modificadores, color de
primer plano y un fragmento sin estilo:

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

Un ayudante que se resolviera sin hacer nada daría a los tres el mismo estilo.
`bold` establece exactamente `Modifier.BOLD` y ningún color, `green` establece
un color y ningún modificador, y `raw` no establece ninguno.
:::

## Utilidades de color {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // pánico en error de análisis
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
