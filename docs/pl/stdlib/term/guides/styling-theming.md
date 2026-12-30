---
sidebar_position: 2
title: Stylowanie i motywy
description: Kolory, modyfikatory, motywy oraz percepcyjne próbkowanie w dół dla terminali 16-kolorowych.
locale: "pl"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/pl/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Przewodnik po core.term.style; core-tests/term/style/color przechodzi w interpreterze (partial), podczas gdy zestawy modifier, theme i profile oraz parytet natywnego AOT wymagają osobnej walidacji."
---

# Stylowanie i motywy {#styling-themes}

Każdy widoczny piksel w aplikacji TUI języka Verum niesie ze sobą wartość `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` oznacza „użyj stylu otaczającej komórki”. Pozwala to widżetom elegancko
dziedziczyć styl, a obramowaniom `Block` korzystać z jednego stylu, podczas gdy obszar wewnętrzny
używa innego.

## Szybki start {#quick-start}

Przeanalizuj 24-bitowy kolor szesnastkowy za pomocą `Rgb.from_hex` i zbuduj wartość atrybutu stylu:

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

## Kolory {#colors}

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
    | FromHsl(Hsl);             // konwertowane do Rgb podczas renderowania
```

Szesnaście kolorów ANSI to **warianty**, a nie indeks `Base16(Int)` —
`Color.DarkRed` jest konstruktorem, a nie stałą reprezentującą indeks.
Nie ma też wariantu `Lab`: `Lab` jest odrębnym typem dostępnym przez
`Rgb.to_lab()` do obliczeń percepcyjnych, nigdy zaś kolorem, który terminal ma
renderować.

### Parsowanie wartości szesnastkowych {#parsing-hex}

```verum
// from_hex zwraca Maybe<Rgb>, więc użyj unwrap lub match — to nie jest Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // jawnie
style.fg(hex("1e90ff"))                            // skrót z preludium
```

### Gradienty {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 równo rozłożonych punktów
```

## Modyfikatory {#modifiers}

Zbiór bitowy atrybutów terminala:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| oba zapisy | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | zapis skrócony |
| `Style.new().bold().underlined()` | nie ma innej postaci: `add_modifier` to POLE w `Style`, a nie metoda |

`add_modifier` określa, co włączyć, a `sub_modifier` — co jawnie
wyłączyć podczas łączenia z otaczającym stylem — przydatne przy tymczasowym
wyłączaniu pogrubienia wewnątrz już pogrubionego bloku.

## Percepcyjne próbkowanie w dół {#perceptual-downsampling}

Profil `ColorProfile` terminala jest wykrywany z `TermCapabilities` jednorazowo przy
uruchomieniu i udostępniany przez `Terminal.color_profile()`. Wszystko, czego zażądasz —
nawet 24-bitowe RGB — jest redukowane do tego profilu przez `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Najbliższe dopasowanie z palety"]
    N --> Out["Base16 / Ansi256 / przekazanie bezpośrednie"]
```

Krok CIELAB ma znaczenie, ponieważ odległość euklidesowa w przestrzeni RGB daje zawstydzająco
błędne dopasowania kolorów dla bardzo ciemnych lub bardzo nasyconych wartości wejściowych (dwa wizualnie
identyczne kolory mogą być daleko od siebie w RGB, a dwa różne kolory —
blisko). Przestrzeń CIELAB została zaprojektowana tak, aby była w przybliżeniu jednorodna percepcyjnie.

:::caution{title="Profilu nie można wymusić"}

`Terminal.new()` automatycznie wykrywa `color_profile` za pomocą `detect_capabilities(...)`
(`core/term/render/frame.vr`) i udostępnia wyłącznie getter —
`t.color_profile() -> ColorProfile`. Nie istnieje metoda ustawiająca `set_color_profile`,
więc program może sprawdzić, jaki profil został wykryty, ale nie może go nadpisać
w instancji `Terminal`.

Na potrzeby programowania i testów degradację należy przeprowadzić w miejscu użycia: odczytać
`t.color_profile()` i na tej podstawie dobrać własną paletę albo renderować
poprzez `Style` zbudowany dla docelowej głębi. Wymuszenie trybu Base16 w terminalu
nie jest obecnie dostępne.

:::

## Motywy {#themes}

`Theme` przypisuje kolory do ról semantycznych:

```verum
// Każda rola to pełny `Style`, a nie `Color`: rola przenosi razem
// kolor tekstu, tło, kolor podkreślenia i modyfikatory, dzięki czemu
// motyw może wyrazić „wyciszony tekst to przygaszony szary kursywą” w jednym polu.
public type Theme is {
    // Powierzchnie
    surface: Style, surface_dim: Style, on_surface: Style,
    // Elementy interaktywne
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantyczne
    error: Style, warning: Style, success: Style, info: Style,
    // Obramowania
    border: Style, border_focused: Style, divider: Style,
    // Wyróżnienia tekstu
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Zaznaczenie
    selection: Style, cursor: Style,
};
```

Nie ma pól `surface_alt`, `muted` ani `accent`. Najbliższe nazwy to
`surface_dim`, `text_muted` oraz `primary`, a role `on_*` określają, co
rysować NA kolorowym tle — zestawienia, którego trzyskładnikowa paleta
nie potrafiła wyrazić.

Dwa wbudowane motywy: `Theme.dark()` i `Theme.light()`. Wszystkie 20 pól ról w
`Theme` jest prywatnych, a `Theme` nie implementuje `PartialEq` — śledź
aktywny tryb (jasny/ciemny) w swoim modelu i odczytuj role za pomocą `t.role(&name) -> Maybe<Style>`:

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

Ponieważ pola ról w `Theme` są prywatne (nie udostępniono jeszcze publicznego
konstruktora literału struktury ani metod typu wither), własne palety buduj jako własny rekord
wartości `Style` z użyciem `Color.TrueColor(Rgb.new(...))`:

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

## DSL do budowania tekstu {#the-text-builder-dsl}

Aby uniknąć powtarzalnego zapisu `Line.styled(...)` dla stylowanych fragmentów w linii:

Konstruktor to `Line.from(spans)` — nie istnieje `Line.new` — a
typem fragmentu jest `TextSpan`, a nie `Span`.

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

Funkcje pomocnicze `bold` / `green` / `italic` zwracają wartości `TextSpan` na Poziomie 0.
[DSL do budowania tekstu](/pl/docs/stdlib/term/reference/api-style) dokumentuje procedury kontrolne
dla wynikowych modyfikatorów i kolorów tekstu.

## Hiperłącza {#hyperlinks}

Hiperłącza dołącza się do wartości `TextSpan` za pomocą `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), co zwraca `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Pod spodem używa sekwencji OSC 8. Terminale nieobsługujące OSC 8 ignorują ją i
renderują tekst bez zmian.
