---
sidebar_position: 4
title: "Riferimento API — stile"
description: "Tipi Color, Rgb, Hsl, Style, Modifier, Theme e ColorProfile."
locale: "it"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/it/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color passa sotto l'interprete (partial); le suite modifier, theme e profile e la parità AOT nativa richiedono una validazione separata."
---

# Riferimento API — stile e colore {#api-reference-style-color}

Tutti i tipi risiedono in `core.term.style`. Trattazione guidata: [stili e
temi](../guides/styling-theming.md).

## Avvio rapido {#quick-start}

Analizza colori esadecimali, converti tra RGB e HSL, calcola la luminanza percettiva e costruisci un gradiente di colore:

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
    | FromHsl(Hsl);             // convertito in Rgb in fase di rendering
```

I sedici colori ANSI sono **varianti**, non un indice `Base16(Int)` —
`Color.DarkRed` è un costruttore, non una costante che rappresenta un indice.
Non esiste nemmeno un ramo `Lab`: `Lab` è un tipo separato raggiungibile tramite
`Rgb.to_lab()` per elaborazioni percettive, mai un colore che si chiede a un
terminale di renderizzare.

| Colori ANSI standard | Varianti brillanti / chiare |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Metodi di `Rgb` e `Hsl` {#rgb-and-hsl-methods}

| Tipo | Metodo | Firma |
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

La superficie:

```text
Style.DEFAULT                                  // tutto None / vuoto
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
    .patch(other: Style) -> Style              // fonde; `other` prevale
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implementa `PartialEq`, `Eq` e `Default`. I collegamenti ipertestuali OSC 8 sono associati a `TextSpan` tramite `core.term.style.hyperlink`,
non a `Style`; vedi [Collegamenti ipertestuali](#hyperlinks) qui sotto.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implementa `PartialEq` ed `Eq`. Costanti: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Metodo | Firma |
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
// Ogni ruolo è uno `Style` completo, non un `Color`: un ruolo porta con sé
// primo piano, sfondo, colore di sottolineatura e modificatori insieme, così un
// tema può esprimere «testo attenuato è grigio tenue corsivo» in un solo campo.
public type Theme is {
    // Superfici
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interattivi
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantici
    error: Style, warning: Style, success: Style, info: Style,
    // Bordi
    border: Style, border_focused: Style, divider: Style,
    // Enfasi del testo
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Selezione
    selection: Style, cursor: Style,
};
```

Non esistono `surface_alt`, `muted` o `accent`. I nomi più vicini sono
`surface_dim`, `text_muted` e `primary`, e i ruoli `on_*` indicano cosa
disegnare SU uno sfondo colorato — un abbinamento che la tavolozza a tre nomi
non poteva esprimere.

| Metodo | Firma |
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

`adapt_color` usa la distanza percettiva CIELAB per trovare il colore
rappresentabile più vicino nel profilo di destinazione — la scelta giusta per
il fallback a 16 colori su input altrimenti truecolor. `core.term.style.profile` (e
`core.term.style`) esportano anche helper autonomi per `Rgb`: `darken`,
`lighten`, `lerp_color` e `gradient`.

## DSL per la costruzione di testo {#text-builder-dsl}

Il tipo dello span è **`TextSpan`** (`core/term/widget/paragraph.vr`). Un semplice
`Span` è un tipo completamente diverso — lo span di igiene delle macro di `core.meta` —
e usarlo qui non è una scorciatoia.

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

:::note{title="Ispezionare gli stili degli span"}
`Style` e `Modifier` mantengono privati i propri campi. Ispeziona lo stile
risolto di uno span tramite i metodi pubblici di interrogazione `has_modifier` e `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` imposta `Modifier.BOLD` senza colore di primo piano, `green` imposta un
colore di primo piano senza modificatori e `TextSpan.raw` non imposta né l'uno né l'altro.
:::

## Utilità per i colori {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` accetta `"#RRGGBB"` o `"RRGGBB"` e ricade su `Color.White` in caso di
input non valido (non va in panic). `hex_gradient` usa il bianco come valore predefinito
per stringhe di estremi non valide e restituisce `List<Color>`.

## Collegamenti ipertestuali {#hyperlinks}

`core.term.style.hyperlink` fornisce collegamenti ipertestuali da terminale OSC 8 ed estende
`TextSpan` con `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` convalida `uri` con `is_safe_uri_for_osc` e restituisce
`IoErrorKind.InvalidInput` se contiene un byte di controllo C0 (`< 0x20`) o
DEL (`0x7F`), impedendo la terminazione anticipata della sequenza OSC 8.
