---
sidebar_position: 2
title: Stili e temi
description: "Colori, modificatori, temi e riduzione cromatica percettiva per terminali a 16 colori."
locale: "it"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/it/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Guida a core.term.style; core-tests/term/style/color passa sotto l'interprete (partial), mentre le suite modifier, theme e profile e la parità AOT nativa richiedono una validazione separata."
---

# Stili e temi {#styling-themes}

Ogni pixel visibile in una TUI Verum porta con sé uno `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` significa «usa lo stile della cella circostante». Questo consente ai widget di
ereditare in modo elegante e permette ai bordi di `Block` di usare uno stile mentre
l'area interna ne usa un altro.

## Avvio rapido {#quick-start}

Analizza un colore esadecimale a 24 bit con `Rgb.from_hex` e costruisci un valore di attributo con stile:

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

## Colori {#colors}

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

### Analisi di valori esadecimali {#parsing-hex}

```verum
// from_hex restituisce Maybe<Rgb>, quindi usa unwrap o match — non è un Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // esplicito
style.fg(hex("1e90ff"))                            // scorciatoia dal prelude
```

### Sfumature {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 passaggi equispaziati
```

## Modificatori {#modifiers}

Insieme di bit degli attributi del terminale:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| le due grafie | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | la forma abbreviata |
| `Style.new().bold().underlined()` | non esiste un'altra forma: `add_modifier` è un CAMPO di `Style`, non un metodo |

`add_modifier` specifica cosa attivare, `sub_modifier` cosa disattivare
esplicitamente durante la fusione con lo stile ambientale — utile quando si
disattiva temporaneamente il grassetto dentro un blocco già in grassetto.

## Riduzione cromatica percettiva {#perceptual-downsampling}

Il `ColorProfile` del terminale viene rilevato da `TermCapabilities` una
volta all'avvio ed esposto tramite `Terminal.color_profile()`. Tutto ciò che
richiedi — perfino un RGB a 24 bit — viene adattato a quel profilo da
`adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Corrispondenza più vicina nella tavolozza"]
    N --> Out["Base16 / Ansi256 / passthrough"]
```

Il passaggio CIELAB è importante perché la distanza euclidea in RGB sbaglia in modo
evidente la ricerca dei colori su input molto scuri o molto saturi (due colori
visivamente identici possono essere lontani in RGB; due colori diversi possono essere
vicini). CIELAB è progettato per essere approssimativamente uniforme sul piano percettivo.

:::caution{title="Il profilo non può essere forzato"}

`Terminal.new()` rileva automaticamente `color_profile` tramite `detect_capabilities(...)`
(`core/term/render/frame.vr`) ed espone solo un getter —
`t.color_profile() -> ColorProfile`. Non esiste alcun setter `set_color_profile`,
quindi un programma può ispezionare quale profilo è stato rilevato, ma non può forzarlo
su un'istanza `Terminal`.

Per sviluppo o test, degrada nel punto d'uso: leggi
`t.color_profile()` e scegli la tua tavolozza in base a quello, oppure renderizza
tramite uno `Style` costruito per la profondità di colore desiderata. Forzare il
terminale in Base16 oggi non è disponibile.

:::

## Temi {#themes}

Un `Theme` assegna colori a ruoli semantici:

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

Due temi integrati: `Theme.dark()` e `Theme.light()`. Tutti i 20 campi di ruolo
su `Theme` sono privati e `Theme` non implementa `PartialEq` — tieni traccia
della polarità attiva nel tuo modello e ispeziona i ruoli tramite
`t.role(&name) -> Maybe<Style>`:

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

Poiché i campi di ruolo di `Theme` sono privati (al momento non è esposto alcun
costruttore a struct literal né alcun wither pubblico), costruisci tavolozze
personalizzate come un tuo record di valori `Style` usando
`Color.TrueColor(Rgb.new(...))`:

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

## Il DSL per la costruzione di testo {#the-text-builder-dsl}

Per sequenze con stili inline, evita il boilerplate di `Line.styled(...)`:

Il costruttore è `Line.from(spans)` — non esiste `Line.new` — e
il tipo dello span è `TextSpan`, non `Span`.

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

Gli helper `bold` / `green` / `italic` restituiscono valori `TextSpan` al Livello 0.
[DSL per la costruzione di testo](/it/docs/stdlib/term/reference/api-style) documenta
i controlli per i relativi modificatori e colori di primo piano risultanti.

## Collegamenti ipertestuali {#hyperlinks}

I collegamenti ipertestuali vengono associati ai valori `TextSpan` tramite `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), restituendo un `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Usa OSC 8 internamente. I terminali che non supportano OSC 8 lo ignorano e
renderizzano il testo invariato.
