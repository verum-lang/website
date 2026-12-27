---
sidebar_position: 4
title: Referência da API — estilo
description: "Tipos de estilo e cor: Color, Rgb, Hsl, Style, Modifier, Theme e ColorProfile."
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "9b56c44cd66d4ec4"
slug: "/pt-br/docs/stdlib/term/reference/api-style"
status: regression-only
status_detail: "core-tests/term/style/color conta apenas com cobertura de regressão no interpretador; as suítes modifier, theme e profile permanecem não verificadas."
---

# Referência da API — estilo e cor {#api-reference-style-color}

Todos os tipos residem em `core.term.style`. Tratamento guiado: [estilização e
temas](../guides/styling-theming.md).

## Início rápido {#quick-start}

Analise cores hexadecimais, converta entre RGB e HSL, calcule a luminância perceptual e construa um gradiente de cores:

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
    | FromHsl(Hsl);             // convertido para Rgb na renderização
```

As dezesseis cores ANSI são **variantes**, não um índice `Base16(Int)` —
`Color.DarkRed` é um construtor, não uma constante representando um índice.
Também não há braço `Lab`: `Lab` é um tipo separado alcançado através de
`Rgb.to_lab()` para trabalho perceptual, nunca uma cor que se pede ao terminal
para renderizar.

| Cores ANSI padrão | Variantes claras / brilhantes |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Métodos de `Rgb` e `Hsl` {#rgb-and-hsl-methods}

| Tipo | Método | Assinatura |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` ou `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` em `[0, 360)`, `s`/`l` em `[0, 1]`) |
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

A superfície:

```text
Style.DEFAULT                                  // todos None / vazio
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
    .patch(other: Style) -> Style              // mescla; `other` vence
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implementa `PartialEq`, `Eq` e `Default`. Hiperlinks OSC 8 são anexados a `TextSpan` via `core.term.style.hyperlink`, não
a `Style`; consulte [Hiperlinks](#hyperlinks) abaixo.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implementa `PartialEq` e `Eq`. Constantes: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Método | Assinatura |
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
// Cada papel é um `Style` completo, não uma `Color`: um papel carrega
// primeiro plano, plano de fundo, cor de sublinhado e modificadores juntos, de modo que um
// tema possa dizer "texto esmaecido é cinza fosco em itálico" em um único campo.
public type Theme is {
    // Superfícies
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interativos
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semânticos
    error: Style, warning: Style, success: Style, info: Style,
    // Bordas
    border: Style, border_focused: Style, divider: Style,
    // Ênfase de texto
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seleção
    selection: Style, cursor: Style,
};
```

Não há `surface_alt`, `muted` ou `accent`. Os nomes mais próximos são
`surface_dim`, `text_muted` e `primary`, e os papéis `on_*` dizem o que
desenhar SOBRE um fundo colorido — uma combinação que a paleta de três nomes
não conseguia expressar.

| Método | Assinatura |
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

`adapt_color` usa distância perceptual CIELAB para encontrar a cor representável mais
próxima no perfil de destino — a escolha certa para alternativas de 16 cores
em entradas que, de outro modo, seriam truecolor. `core.term.style.profile` (e
`core.term.style`) também exportam auxiliares autônomos de `Rgb`: `darken`,
`lighten`, `lerp_color` e `gradient`.

## DSL de construção de texto {#text-builder-dsl}

O tipo de span é **`TextSpan`** (`core/term/widget/paragraph.vr`). Um `Span` sem
qualificação é um tipo completamente diferente — o span de higiene de macros de `core.meta` —
e escrevê-lo aqui não é uma abreviação.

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

:::note{title="Inspecionando estilos de span"}
`Style` e `Modifier` mantêm seus campos privados. Inspecione o estilo resolvido
de um span através dos métodos públicos de consulta `has_modifier` e `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` define `Modifier.BOLD` sem cor de primeiro plano, `green` define uma
cor de primeiro plano sem modificador e `TextSpan.raw` não define nenhum dos dois.
:::

## Utilitários de cor {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` aceita `"#RRGGBB"` ou `"RRGGBB"` e recorre a `Color.White` em
entrada inválida (ele não entra em pânico). `hex_gradient` define strings de extremidade
inválidas como branco por padrão e retorna `List<Color>`.

## Hiperlinks {#hyperlinks}

`core.term.style.hyperlink` fornece hiperlinks de terminal OSC 8 e estende
`TextSpan` com `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` valida `uri` com `is_safe_uri_for_osc` e retorna
`IoErrorKind.InvalidInput` se ela contiver qualquer byte de controle C0 (`< 0x20`) ou
DEL (`0x7F`), evitando o encerramento prematuro da sequência OSC 8.
