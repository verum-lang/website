---
sidebar_position: 2
title: Styles et thèmes
description: "Couleurs, modificateurs, thèmes et sous-échantillonnage perceptuel pour les terminaux 16 couleurs."
locale: "fr"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/fr/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Guide de core.term.style ; core-tests/term/style/color réussit sous l'interpréteur (partial), tandis que les suites modifier, theme et profile ainsi que la parité AOT native nécessitent une validation distincte."
---

# Styles et thèmes {#styling-themes}

Chaque pixel visible dans une TUI Verum porte un `Style` :

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` signifie « utiliser le style de la cellule environnante ». Cela permet aux widgets d'hériter
élégamment et permet aux bordures d'un `Block` d'utiliser un style tandis que la zone interne
en utilise un autre.

## Démarrage rapide {#quick-start}

Analysez une couleur hexadécimale 24 bits avec `Rgb.from_hex` et construisez une valeur de style avec attributs :

```verum
mount core.term.style.{Color, Rgb, Style};

fn main() {
    let rgb = Rgb.from_hex(&"#1e90ff").unwrap();
    let style = Style.new().bold().italic().fg(Color.TrueColor(rgb));
    assert_eq(rgb.r, 30);
    assert_eq(rgb.g, 144);
    assert_eq(rgb.b, 255);
    let _s = style;
    print(f"term style ok: rgb({rgb.r},{rgb.g},{rgb.b})");
}
```

## Couleurs {#colors}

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
    | FromHsl(Hsl);             // converti en Rgb au rendu
```

Les seize couleurs ANSI sont des **variantes**, et non un index `Base16(Int)` —
`Color.DarkRed` est un constructeur, pas une constante représentant un index.
Il n'y a pas non plus de branche `Lab` : `Lab` est un type distinct accessible via
`Rgb.to_lab()` pour les calculs perceptuels, jamais une couleur qu'on demande à un terminal
d'afficher.

### Analyse hexadécimale {#parsing-hex}

```verum
// from_hex retourne Maybe<Rgb>, donc utilisez unwrap ou match — ce n'est pas un Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // explicite
style.fg(hex("1e90ff"))                            // raccourci du prélude
```

### Dégradés {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 valeurs espacées uniformément
```

## Modificateurs {#modifiers}

Champ de bits des attributs du terminal :

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| les deux écritures | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | la forme abrégée |
| `Style.new().bold().underlined()` | il n'y a pas d'autre forme : `add_modifier` est un CHAMP de `Style`, pas une méthode |

`add_modifier` indique ce qu'il faut activer, `sub_modifier` ce qu'il faut explicitement
désactiver lors de la fusion avec le style ambiant — utile pour retirer temporairement
le gras à l'intérieur d'un bloc déjà en gras.

## Sous-échantillonnage perceptuel {#perceptual-downsampling}

Le `ColorProfile` du terminal est détecté à partir de `TermCapabilities` une fois au
démarrage et exposé via `Terminal.color_profile()`. Tout ce que vous
demandez — même du RGB 24 bits — est ramené à ce profil par `adapt_color` :

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N[Correspondance palette la plus proche]
    N --> Out[Base16 / Ansi256 / sans conversion]
```

L'étape CIELAB est importante car la distance euclidienne RGB donne des résultats
étonnamment faux sur les entrées très sombres ou très saturées (deux couleurs visuellement
identiques peuvent être éloignées en RGB ; deux couleurs différentes peuvent être
proches). CIELAB est conçu pour être approximativement uniforme sur le plan perceptuel.

:::caution{title="Le profil ne peut pas être forcé"}

`Terminal.new()` détecte automatiquement `color_profile` via `detect_capabilities(...)`
(`core/term/render/frame.vr`) et expose uniquement un accesseur en lecture —
`t.color_profile() -> ColorProfile`. Il n'existe pas de modificateur `set_color_profile` :
un programme peut donc inspecter quel profil a été détecté, mais ne peut pas le remplacer
sur une instance `Terminal`.

Pour le développement et les tests, dégradez au point d'utilisation : lisez
`t.color_profile()` et choisissez votre propre palette en conséquence, ou effectuez le rendu
à travers un `Style` que vous construisez pour la profondeur cible. Forcer le terminal
en Base16 n'est pas disponible aujourd'hui.

:::

## Thèmes {#themes}

Un `Theme` associe des couleurs à des rôles sémantiques :

```verum
// Chaque rôle est un `Style` complet, et non une `Color` : un rôle transporte
// ensemble premier plan, arrière-plan, couleur de soulignement et modificateurs, afin qu'un
// thème puisse exprimer « le texte atténué est gris pâle en italique » en un seul champ.
public type Theme is {
    // Surfaces
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interactif
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Sémantique
    error: Style, warning: Style, success: Style, info: Style,
    // Bordures
    border: Style, border_focused: Style, divider: Style,
    // Mise en valeur du texte
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Sélection
    selection: Style, cursor: Style,
};
```

Il n'existe pas de `surface_alt`, `muted` ou `accent`. Les noms les plus proches sont
`surface_dim`, `text_muted` et `primary`, et les rôles `on_*` indiquent quoi
dessiner SUR un fond coloré — une association que la palette à trois noms ne pouvait
pas exprimer.

Deux thèmes intégrés : `Theme.dark()` et `Theme.light()`. Les 20 champs de rôle de
`Theme` sont privés et `Theme` n'implémente pas `PartialEq` — suivez la polarité
active dans votre modèle et inspectez les rôles via `t.role(&name) -> Maybe<Style>` :

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.is_dark = !self.is_dark;
            self.theme = if self.is_dark { Theme.dark() } else { Theme.light() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    let surface = t.role(&"surface").unwrap_or(Style.new());
    let border = t.role(&"border").unwrap_or(Style.new());
    let block = Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(surface)
        .border_style(border);
    f.render_widget(&block, f.size());
}
```

Comme les champs de rôle de `Theme` sont privés (aucun constructeur par littéral
de structure ni méthode modificatrice n'est encore exposé), construisez des
palettes personnalisées sous la forme de votre propre enregistrement de valeurs `Style`
en utilisant `Color.TrueColor(Rgb.new(...))` :

```verum
type BrandPalette is {
    public surface: Style,
    public primary: Style,
    public text: Style,
};

let corporate = BrandPalette {
    surface: Style.new().bg(Color.TrueColor(Rgb.new(18, 18, 24))),
    primary: Style.new().fg(Color.TrueColor(Rgb.new(0, 180, 216))),
    text:    Style.new().fg(Color.TrueColor(Rgb.new(230, 230, 240))),
};
```

## Le DSL de construction de texte {#the-text-builder-dsl}

Pour les segments stylisés en ligne, évitez le code répétitif de `Line.styled(...)` :

Le constructeur est `Line.from(spans)` — il n'existe pas de `Line.new` — et
le type de segment est `TextSpan`, et non `Span`.

```verum
mount core.term.style.text_builder.*;
mount core.term.widget.paragraph.{Line, TextSpan};

let line = Line.from([
    bold("Status: "),
    green("online"),
    TextSpan.raw(" ("),
    italic("3 peers"),
    TextSpan.raw(")"),
]);
```

Les fonctions d'aide `bold` / `green` / `italic` retournent des valeurs `TextSpan` au Niveau 0.
[DSL de construction de texte](/fr/docs/stdlib/term/reference/api-style) documente les contrôles
pour les modificateurs et couleurs de premier plan qui en résultent.

## Hyperliens {#hyperlinks}

Les hyperliens sont attachés aux valeurs `TextSpan` via `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), retournant un `HyperlinkSpan` :

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Utilise OSC 8 sous le capot. Les terminaux qui ne prennent pas en charge OSC 8 l'ignorent et
affichent le texte tel quel.
