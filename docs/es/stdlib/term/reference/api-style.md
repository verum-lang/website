---
sidebar_position: 4
title: Referencia de API — estilo
description: "Referencia de Color, Rgb, Hsl, Style, Modifier, Theme y ColorProfile."
locale: "es"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "9b56c44cd66d4ec4"
slug: "/es/docs/stdlib/term/reference/api-style"
status: regression-only
status_detail: "core-tests/term/style/color cuenta únicamente con cobertura de regresión bajo el intérprete; las suites de modifier, theme y profile siguen sin verificar."
---

# Referencia de API — estilo y color {#api-reference-style-color}

Todos los tipos residen en `core.term.style`. Tratamiento guiado: [estilos y
temas](../guides/styling-theming.md).

## Inicio rápido {#quick-start}

Analice colores hexadecimales, convierta entre RGB y HSL, calcule la luminancia perceptual y construya un degradado de color:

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
    | FromHsl(Hsl);             // convertido a Rgb al renderizar
```

Los dieciséis colores ANSI son **variantes**, no un índice `Base16(Int)`:
`Color.DarkRed` es un constructor, no una constante que representa un índice.
Tampoco existe una rama `Lab`: `Lab` es un tipo independiente al que se accede
mediante `Rgb.to_lab()` para trabajo perceptual, nunca un color que se pida
renderizar a un terminal.

| Colores ANSI estándar | Variantes brillantes / claras |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Métodos de `Rgb` y `Hsl` {#rgb-and-hsl-methods}

| Tipo | Método | Firma |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` o `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` en `[0, 360)`, `s`/`l` en `[0, 1]`) |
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

La superficie de la API:

```text
Style.DEFAULT                                  // todo None / vacío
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
    .patch(other: Style) -> Style              // fusionar; prevalece `other`
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implementa `PartialEq`, `Eq` y `Default`. Los hipervínculos OSC 8 se adjuntan a `TextSpan` mediante `core.term.style.hyperlink`,
no a `Style`; véase [Hipervínculos](#hyperlinks) más abajo.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implementa `PartialEq` y `Eq`. Constantes: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Método | Firma |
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

| Método | Firma |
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

`adapt_color` utiliza la distancia perceptual CIELAB para encontrar el color
representable más cercano en el perfil de destino: la elección adecuada para
respaldos de 16 colores sobre entradas que de otro modo serían *truecolor*.
`core.term.style.profile` (y `core.term.style`) también exportan funciones
auxiliares independientes de `Rgb`: `darken`, `lighten`, `lerp_color` y `gradient`.

## DSL de construcción de texto {#text-builder-dsl}

El tipo de fragmento es **`TextSpan`** (`core/term/widget/paragraph.vr`). Un
`Span` sin calificar es un tipo completamente distinto —el *span* de higiene
de macros de `core.meta`—, y escribirlo aquí no es una abreviatura.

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

:::note{title="Inspección de estilos de fragmentos"}
`Style` y `Modifier` mantienen sus campos privados. Inspeccione el estilo
resuelto de un fragmento mediante los métodos públicos de consulta
`has_modifier` y `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` establece `Modifier.BOLD` sin color de primer plano, `green` establece
un color de primer plano sin modificador, y `TextSpan.raw` no establece ninguno.
:::

## Utilidades de color {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` acepta `"#RRGGBB"` o `"RRGGBB"` y recurre a `Color.White` ante una
entrada inválida (no provoca pánico). `hex_gradient` usa blanco por defecto
para cadenas de extremos inválidas y devuelve `List<Color>`.

## Hipervínculos {#hyperlinks}

`core.term.style.hyperlink` proporciona hipervínculos de terminal OSC 8 y
extiende `TextSpan` con `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` valida `uri` con `is_safe_uri_for_osc` y devuelve
`IoErrorKind.InvalidInput` si contiene algún byte de control C0 (`< 0x20`) o
DEL (`0x7F`), evitando la terminación prematura de la secuencia OSC 8.
