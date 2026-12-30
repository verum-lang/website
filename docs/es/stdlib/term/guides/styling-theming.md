---
sidebar_position: 2
title: Estilos y temas
description: Colores, modificadores, temas y submuestreo perceptual para terminales de 16 colores.
locale: "es"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/es/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Guía de core.term.style; core-tests/term/style/color pasa bajo el intérprete (partial), mientras que las suites de modifier, theme y profile y la paridad nativa AOT requieren validación por separado."
---

# Estilos y temas {#styling-themes}

Cada píxel visible en una TUI de Verum lleva un `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` significa «usar el estilo de la celda circundante». Esto permite que los widgets hereden
con naturalidad y que los bordes de `Block` usen un estilo mientras el área interior
usa otro.

## Inicio rápido {#quick-start}

Analice un color hexadecimal de 24 bits con `Rgb.from_hex` y construya un valor de atributo con estilo:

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

## Colores {#colors}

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
`Color.DarkRed` es un constructor, no una constante que represente un índice.
Tampoco existe una variante `Lab`: `Lab` es un tipo independiente al que se llega mediante
`Rgb.to_lab()` para cálculos perceptuales, nunca un color que se le pida renderizar
a un terminal.

### Análisis de hexadecimales {#parsing-hex}

```verum
// from_hex devuelve Maybe<Rgb>, así que haga unwrap o match — no es un Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // explícito
style.fg(hex("1e90ff"))                            // atajo del preludio
```

### Degradados {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 espaciados uniformemente
```

## Modificadores {#modifiers}

Conjunto de bits de atributos de terminal:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| las dos escrituras | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | la forma abreviada |
| `Style.new().bold().underlined()` | no hay otra forma: `add_modifier` es un CAMPO de `Style`, no un método |

`add_modifier` especifica qué activar y `sub_modifier` qué desactivar
explícitamente al fusionar con el estilo ambiental; es útil para desactivar
temporalmente la negrita dentro de un bloque que ya está en negrita.

## Submuestreo perceptual {#perceptual-downsampling}

El `ColorProfile` del terminal se detecta a partir de `TermCapabilities` una vez al
iniciar y se expone mediante `Terminal.color_profile()`. Todo lo que solicite —
incluso un RGB de 24 bits— se reduce a ese perfil mediante `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N[Coincidencia más cercana en paleta]
    N --> Out[Base16 / Ansi256 / directo]
```

El paso por CIELAB es importante porque la distancia euclidiana en RGB produce búsquedas de color
notoriamente erróneas en entradas muy oscuras o muy saturadas (dos colores visualmente
idénticos pueden estar lejos en RGB; dos colores distintos pueden estar
cerca). CIELAB está diseñado para ser aproximadamente uniforme desde el punto de vista perceptual.

:::caution{title="El perfil no puede forzarse"}

`Terminal.new()` detecta automáticamente `color_profile` a partir de `detect_capabilities(...)`
(`core/term/render/frame.vr`) y expone únicamente un getter:
`t.color_profile() -> ColorProfile`. No existe ningún setter `set_color_profile`,
por lo que un programa puede inspeccionar qué perfil se detectó, pero no puede
sobrescribirlo en una instancia de `Terminal`.

Para desarrollo o pruebas, degrade en el punto de uso: lea
`t.color_profile()` y elija su propia paleta a partir de él, o renderice
mediante un `Style` construido para la profundidad objetivo. Forzar al terminal
a usar Base16 no está disponible actualmente.

:::

## Temas {#themes}

Un `Theme` asigna colores a roles semánticos:

```verum
// Cada rol es un `Style` completo, no un `Color`: un rol transporta
// primer plano, fondo, color de subrayado y modificadores juntos, de modo que un
// tema puede expresar «texto atenuado en gris tenue en cursiva» en un solo campo.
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
`surface_dim`, `text_muted` y `primary`, y los roles `on_*` indican qué
dibujar SOBRE un fondo coloreado —un emparejamiento que la paleta de tres nombres
no podía expresar.

Dos integrados: `Theme.dark()` y `Theme.light()`. Los 20 campos de rol en
`Theme` son privados y `Theme` no implementa `PartialEq` — registre la
polaridad activa en su modelo e inspeccione los roles mediante `t.role(&name) -> Maybe<Style>`:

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

Como los campos de rol de `Theme` son privados (aún no se expone ningún constructor
literal de registro ni método `with_*`), construya paletas personalizadas como su propio registro de valores `Style`
usando `Color.TrueColor(Rgb.new(...))`:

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

## El DSL constructor de texto {#the-text-builder-dsl}

Para fragmentos con estilo en línea, omita el código repetitivo de `Line.styled(...)`:

El constructor es `Line.from(spans)` —no existe `Line.new`— y
el tipo de segmento es `TextSpan`, no `Span`.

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

Los ayudantes `bold` / `green` / `italic` devuelven valores `TextSpan` en el Nivel 0.
[DSL constructor de texto](/es/docs/stdlib/term/reference/api-style) registra controles
para sus modificadores resultantes y colores de primer plano.

## Hipervínculos {#hyperlinks}

Los hipervínculos se adjuntan a valores `TextSpan` mediante `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), que devuelve un `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Utiliza OSC 8 internamente. Los terminales que no admiten OSC 8 lo ignoran y
renderizan el texto sin alteraciones.
