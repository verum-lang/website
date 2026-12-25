---
sidebar_position: 2
title: Styling & Themes
description: "Farben, Modifikatoren, Themes und wahrnehmungsgerechtes Downsampling für 16-Farben-Terminals."
locale: "de"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "9e9f2bf835d7c00d"
slug: "/de/docs/stdlib/term/guides/styling-theming"
status: unverified
status_detail: "Leitfaden zu core.term.style; core-tests/term/style/color besitzt nur eine Regressionsabdeckung, während die Suiten modifier, theme und profile weiterhin unverifiziert sind."
---

# Styling & Themes {#styling-themes}

Jedes sichtbare Pixel in einer Verum-TUI trägt ein `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` bedeutet „den Stil der umgebenden Zelle übernehmen“. Dadurch erben
Widgets sauber und `Block`-Rahmen können einen anderen Stil verwenden als der
Innenbereich.

## Farben {#colors}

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
    | FromHsl(Hsl);             // beim Rendern in Rgb konvertiert
```

Die sechzehn ANSI-Farben sind **Varianten**, kein `Base16(Int)`-Index —
`Color.DarkRed` ist ein Konstruktor, keine Konstante, die für einen Index
steht. Es gibt auch keinen `Lab`-Zweig: `Lab` ist ein eigener Typ, den man über
`Rgb.to_lab()` für wahrnehmungsbezogene Berechnungen erreicht, niemals eine
Farbe, die ein Terminal direkt rendern soll.

### Hex-Werte parsen {#parsing-hex}

```verum
// from_hex liefert Maybe<Rgb>, daher unwrap oder match verwenden — es ist kein Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // explizit
style.fg(hex("1e90ff"))                            // Prelude-Kurzform
```

### Farbverläufe {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Rgb>, 8 gleichmäßige Stufen
```

## Modifikatoren {#modifiers}

Bitset von Terminal-Attributen:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| die beiden Schreibweisen | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | die Kurzschreibweise |
| `Style.new().bold().underlined()` | es gibt keine andere Form: `add_modifier` ist ein FELD von `Style`, keine Methode |

`add_modifier` legt fest, was eingeschaltet wird, `sub_modifier`, was beim
Zusammenführen mit dem umgebenden Stil explizit ausgeschaltet wird — nützlich,
um Fettformatierung innerhalb eines bereits fetten Blocks vorübergehend
aufzuheben.

## Wahrnehmungsgerechtes Downsampling {#perceptual-downsampling}

`TermCapabilities.color_profile` wird einmalig beim Start erkannt. Alles, was
Sie anfordern — selbst 24-Bit-RGB —, wird durch `adapt_color` auf dieses
Profil heruntergerechnet:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Nächster Palettentreffer"]
    N --> Out["Base16 / Ansi256 / Passthrough"]
```

Der CIELAB-Schritt ist wichtig, weil die euklidische Distanz im RGB-Raum bei
sehr dunklen oder stark gesättigten Eingaben peinlich danebenliegt (zwei
visuell identische Farben können im RGB-Raum weit auseinanderliegen; zwei
unterschiedliche Farben können nah beieinander liegen). CIELAB ist darauf
ausgelegt, annähernd wahrnehmungsgleichförmig zu sein.

:::caution{title="Das Profil kann nicht erzwungen werden"}

Es gibt kein `set_color_profile`. `Terminal` legt
`color_profile: ColorProfile.TrueColor` bei der Konstruktion fest
(`core/term/render/frame.vr:81`) und stellt ausschließlich einen GETTER
bereit — `t.color_profile() -> ColorProfile` in Zeile :154. Ein Programm kann
also abfragen, unter welchem Profil es rendert, aber keines auswählen.

Für Entwicklung und Tests sollten Sie am Ort der Verwendung herabstufen:
lesen Sie `t.color_profile()` aus und wählen Sie daraus Ihre eigene Palette,
oder rendern Sie über ein `Style`, das Sie für die Ziel-Farbtiefe erstellen.
Das Erzwingen von Base16 im Terminal ist derzeit nicht verfügbar.

:::

## Themes {#themes}

Ein `Theme` weist semantischen Rollen Farben zu:

```verum
// Jede Rolle ist ein vollständiges `Style`, kein `Color`: eine Rolle trägt
// Vordergrund, Hintergrund, Unterstreichungsfarbe und Modifikatoren zusammen,
// sodass ein Theme „gedämpfter Text ist dunkles Grau kursiv“ in einem Feld
// ausdrücken kann.
public type Theme is {
    // Oberflächen
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interaktiv
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantisch
    error: Style, warning: Style, success: Style, info: Style,
    // Rahmen
    border: Style, border_focused: Style, divider: Style,
    // Texthervorhebung
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Auswahl
    selection: Style, cursor: Style,
};
```

Es gibt kein `surface_alt`, `muted` oder `accent`. Die nächstliegenden Namen
sind `surface_dim`, `text_muted` und `primary`, und die `on_*`-Rollen geben
an, was AUF einem farbigen Hintergrund gezeichnet wird — eine Zuordnung, die
eine Drei-Namen-Palette nicht ausdrücken konnte.

Zwei eingebaute Varianten: `Theme.dark()` und `Theme.light()`. Eine typische
App schaltet zwischen ihnen um:

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.theme = if self.theme == Theme.dark() { Theme.light() } else { Theme.dark() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(Style.new().fg(t.border).bg(t.surface))
        .render(f.size(), f.buffer);
}
```

Für ein eigenes Theme:

```verum
let corporate = Theme {
    surface: Color.TrueColor(Rgb.new(18, 18, 24)),
    primary: Color.TrueColor(Rgb.new(230, 230, 240)),
    accent:  hex("00b4d8"),
    ..Theme.dark()
};
```

## Die Text-Builder-DSL {#the-text-builder-dsl}

Für Inline-gestylte Abschnitte können Sie sich den Boilerplate von
`Line.styled(...)` sparen:

Der Konstruktor ist `Line.from(spans)` — es gibt kein `Line.new` — und der
Span-Typ heißt `TextSpan`, nicht `Span`.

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

Die Hilfsfunktionen `bold` / `green` / `italic` geben `TextSpan`-Werte auf
Stufe 0 zurück. [Text-Builder-DSL](/de/docs/stdlib/term/reference/api-style)
dokumentiert die Funktionen für die resultierenden Modifikatoren und
Vordergrundfarben.

## Hyperlinks {#hyperlinks}

```verum
style.hyperlink("https://verum-lang.org")
```

Nutzt im Hintergrund OSC 8. Terminals, die OSC 8 nicht unterstützen, ignorieren
die Sequenz und rendern den Text unverändert.
