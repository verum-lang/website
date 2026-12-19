---
sidebar_position: 4
title: "Référence API — style"
description: "Référence des types Color, Rgb, Hsl, Style, Modifier, Theme et ColorProfile."
locale: "fr"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/fr/docs/stdlib/term/reference/api-style"
---

# Référence API — style et couleur {#api-reference-style-color}

Tous les types vivent dans `core.term.style`. Traitement guidé : [styles et
thèmes](../guides/styling-theming.md).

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
    | FromHsl(Hsl);             // converti en Rgb lors du rendu
```

Les seize couleurs ANSI sont des **variantes**, et non un indice `Base16(Int)` —
`Color.DarkRed` est un constructeur, pas une constante représentant un indice.
Il n’existe pas non plus de branche `Lab` : `Lab` est un type distinct obtenu via
`Rgb.to_lab()` pour les calculs perceptuels, jamais une couleur qu’un terminal est invité
à afficher.

| | |
|---|---|
| `// Constantes courantes` |  |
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
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" ou "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h dans [0,360], s/l dans [0,1]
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

La surface d’API :

```text
Style.DEFAULT                                 // tout à None / vide
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // l’ensemble sub_modifier
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // fusion ; `other` l’emporte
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
// Chaque rôle est un `Style` complet, et non une `Color` : un rôle porte
// ensemble premier plan, arrière-plan, couleur de soulignement et modificateurs, afin qu’un
// thème puisse exprimer « le texte atténué est gris atténué en italique » en un seul champ.
public type Theme is {
    // Surfaces
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interactif
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Sémantique
    error: Style, warning: Style, success: Style, info: Style,
    // Bordures
    border: Style, border_focused: Style, divider: Style,
    // Emphase du texte
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Sélection
    selection: Style, cursor: Style,
};
```

Il n’y a ni `surface_alt`, ni `muted`, ni `accent`. Les noms les plus proches sont
`surface_dim`, `text_muted` et `primary`, et les rôles `on_*` indiquent quoi
dessiner SUR un arrière-plan coloré — un appariement que la palette à trois noms
ne pouvait pas exprimer.

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` utilise la distance perceptuelle CIELAB pour trouver la couleur
représentable la plus proche dans le profil cible — le bon choix pour les replis
16 couleurs sur des entrées initialement en truecolor.

## DSL de construction de texte {#text-builder-dsl}

Le type d’empan est **`TextSpan`** (`core/term/widget/paragraph.vr`). Un `Span`
nu est un tout autre type — l’empan d’hygiène de macro de `core.meta` —
et l’écrire ici ne constitue pas un raccourci.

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

:::note{title="Contrôles de style de l’interpréteur"}
Les contrôles enregistrés distinguent les changements de modificateur, la couleur de premier plan
et un empan brut non stylé :

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

Un assistant qui se résoudrait sans rien faire donnerait aux trois le même
style. `bold` définit exactement `Modifier.BOLD` et aucune couleur, `green` définit une
couleur et aucun modificateur, `raw` ne définit ni l’un ni l’autre.
:::

## Utilitaires de couleur {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // panique en cas d’erreur d’analyse
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
