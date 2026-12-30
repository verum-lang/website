---
sidebar_position: 4
title: "Référence API — style"
description: "Référence des types Color, Rgb, Hsl, Style, Modifier, Theme et ColorProfile."
locale: "fr"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/fr/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color réussit sous l'interpréteur (partial) ; les suites modifier, theme et profile ainsi que la parité AOT native nécessitent une validation distincte."
---

# Référence API — style et couleur {#api-reference-style-color}

Tous les types vivent dans `core.term.style`. Traitement guidé : [styles et
thèmes](../guides/styling-theming.md).

## Démarrage rapide {#quick-start}

Analysez des couleurs hexadécimales, convertissez entre RGB et HSL, calculez la luminance perceptuelle et construisez un dégradé de couleurs :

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
    | FromHsl(Hsl);             // converti en Rgb lors du rendu
```

Les seize couleurs ANSI sont des **variantes**, et non un indice `Base16(Int)` —
`Color.DarkRed` est un constructeur, pas une constante représentant un indice.
Il n’existe pas non plus de branche `Lab` : `Lab` est un type distinct obtenu via
`Rgb.to_lab()` pour les calculs perceptuels, jamais une couleur qu’un terminal est invité
à afficher.

| Couleurs ANSI standard | Variantes vives / claires |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Méthodes de `Rgb` et `Hsl` {#rgb-and-hsl-methods}

| Type | Méthode | Signature |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` dans `[0, 360)`, `s`/`l` dans `[0, 1]`) |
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

La surface d’API :

```text
Style.DEFAULT                                  // tout à None / vide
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
    .patch(other: Style) -> Style              // fusion ; `other` l’emporte
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` implémente `PartialEq`, `Eq` et `Default`. Les hyperliens OSC 8 sont attachés à `TextSpan` via `core.term.style.hyperlink`,
et non à `Style` ; voir [Hyperliens](#hyperlinks) ci-dessous.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` implémente `PartialEq` et `Eq`. Constantes : `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Méthode | Signature |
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

| Méthode | Signature |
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

`adapt_color` utilise la distance perceptuelle CIELAB pour trouver la couleur
représentable la plus proche dans le profil cible — le bon choix pour les replis
16 couleurs sur des entrées initialement en truecolor. `core.term.style.profile`
(et `core.term.style`) exportent également des fonctions auxiliaires autonomes
sur `Rgb` : `darken`, `lighten`, `lerp_color` et `gradient`.

## DSL de construction de texte {#text-builder-dsl}

Le type d’empan est **`TextSpan`** (`core/term/widget/paragraph.vr`). Un `Span`
nu est un tout autre type — l’empan d’hygiène de macro de `core.meta` —
et l’écrire ici ne constitue pas un raccourci.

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

:::note{title="Inspecter les styles d’un empan"}
`Style` et `Modifier` gardent leurs champs privés. Inspectez le style résolu
d’un empan à l’aide des méthodes de requête publiques `has_modifier` et `has_fg` :

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` définit `Modifier.BOLD` sans couleur de premier plan, `green` définit une
couleur de premier plan sans modificateur, et `TextSpan.raw` ne définit ni l’un
ni l’autre.
:::

## Utilitaires de couleur {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` accepte `"#RRGGBB"` ou `"RRGGBB"` et se replie sur `Color.White` en cas
d’entrée invalide (il ne provoque pas de panique). `hex_gradient` utilise le
blanc par défaut pour les bornes invalides et retourne `List<Color>`.

## Hyperliens {#hyperlinks}

`core.term.style.hyperlink` fournit les hyperliens de terminal OSC 8 et étend
`TextSpan` avec `fn hyperlink(self, uri: Text) -> HyperlinkSpan` :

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

`write_hyperlink` valide `uri` avec `is_safe_uri_for_osc` et renvoie
`IoErrorKind.InvalidInput` s’il contient un octet de contrôle C0 (`< 0x20`) ou
DEL (`0x7F`), empêchant une terminaison prématurée de la séquence OSC 8.
