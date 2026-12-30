---
sidebar_position: 2
title: Stil ve temalar
description: "16 renkli terminaller için renkler, niteleyiciler, temalar ve algısal alt örnekleme."
locale: "tr"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/tr/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "core.term.style kılavuzu; core-tests/term/style/color yorumlayıcı altında geçer (partial), modifier, theme ve profile paketleri ile yerel AOT denkliği ise ayrı doğrulama gerektirir."
---

# Stil ve temalar {#styling-themes}

Verum TUI'deki her görünür piksel bir `Style` taşır:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None`, "çevreleyen hücrenin stilini kullan" anlamına gelir. Bu sayede
bileşenler stili sorunsuzca miras alabilir ve `Block` kenarlıkları bir stil
kullanırken iç alan başka bir stil kullanabilir.

## Hızlı başlangıç {#quick-start}

`Rgb.from_hex` ile 24 bit onaltılık (hex) bir rengi ayrıştırın ve stilli bir öznitelik değeri oluşturun:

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

## Renkler {#colors}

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
    | FromHsl(Hsl);             // işleme sırasında Rgb'ye dönüştürülür
```

On altı ANSI rengi bir `Base16(Int)` dizini değil, **varyantlardır** —
`Color.DarkRed`, bir dizini temsil eden bir sabit değil, bir yapıcıdır.
Bir `Lab` kolu da yoktur: `Lab`, terminale işlemesi söylenecek bir renk
değil, algısal çalışmalar için `Rgb.to_lab()` üzerinden ulaşılan ayrı bir
türdür.

### Onaltılık (hex) ayrıştırma {#parsing-hex}

```verum
// from_hex Maybe<Rgb> döndürür, bu yüzden unwrap veya match kullanın — bir Result değildir.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // açık kullanım
style.fg(hex("1e90ff"))                            // prelude kısayolu
```

### Gradyanlar {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, eşit aralıklı 8 durak
```

## Niteleyiciler {#modifiers}

Terminal özniteliklerinin bit kümesi:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| iki yazım biçimi | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | kısa biçim |
| `Style.new().bold().underlined()` | başka biçim yoktur: `add_modifier` bir yöntem değil, `Style` içinde bir ALANDIR |

`add_modifier` nelerin açılacağını, `sub_modifier` ise çevreleyen stille
birleştirilirken nelerin açıkça kapatılacağını belirtir — zaten kalın (bold)
olan bir blok içinde kalınlığı geçici olarak kapatmak için kullanışlıdır.

## Algısal alt örnekleme {#perceptual-downsampling}

Terminalin `ColorProfile` değeri başlangıçta `TermCapabilities` üzerinden bir
kez algılanır ve `Terminal.color_profile()` aracılığıyla sunulur. İstediğiniz
her şey — 24 bitlik bir RGB bile — `adapt_color` tarafından o profile
indirgenir:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["En yakın palet eşleşmesi"]
    N --> Out["Base16 / Ansi256 / doğrudan geçiş"]
```

CIELAB adımı önemlidir çünkü RGB-Öklid uzaklığı çok koyu veya çok doygun
girdilerde renk aramalarını şaşırtıcı biçimde yanlış yapar (görsel olarak
aynı iki renk RGB uzayında birbirinden çok uzak olabilir; iki farklı renk ise
yakın olabilir). CIELAB yaklaşık olarak algısal düzeyde tekdüze olacak
şekilde tasarlanmıştır.

:::caution{title="Profil zorlanamaz"}

`Terminal.new()`, `color_profile` değerini `detect_capabilities(...)` (`core/term/render/frame.vr`) üzerinden otomatik algılar ve yalnızca bir okuyucu (getter) sunar — `t.color_profile() -> ColorProfile`. Bir `set_color_profile` ayarlayıcısı yoktur; bu nedenle bir program hangi profilin algılandığını inceleyebilir, ancak bir `Terminal` örneği üzerinde bunu geçersiz kılamaz.

Geliştirme/test için indirgemeyi kullanım noktasında yapın: `t.color_profile()`
değerini okuyup buna göre kendi paletinizi seçin veya hedef derinlik için
oluşturduğunuz bir `Style` üzerinden işleyin. Terminali Base16 kipine zorlamak
bugün mümkün değildir.

:::

## Temalar {#themes}

Bir `Theme`, anlamsal rollere renkler atar:

```verum
// Her rol bir `Color` değil, eksiksiz bir `Style`'dır: bir rol ön planı,
// arka planı, alt çizgi rengini ve niteleyicileri birlikte taşır; böylece
// bir tema tek bir alanda "soluk metin kısık gri italiktir" diyebilir.
public type Theme is {
    // Yüzeyler
    surface: Style, surface_dim: Style, on_surface: Style,
    // Etkileşimli
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Anlamsal
    error: Style, warning: Style, success: Style, info: Style,
    // Kenarlıklar
    border: Style, border_focused: Style, divider: Style,
    // Metin vurgusu
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seçim
    selection: Style, cursor: Style,
};
```

`surface_alt`, `muted` veya `accent` yoktur. En yakın adlar `surface_dim`,
`text_muted` ve `primary` olup, `on_*` rolleri renkli bir arka planın
ÜZERİNE ne çizileceğini belirtir — üç adlık paletin ifade edemediği bir
eşleştirme.

İki yerleşik tema vardır: `Theme.dark()` ve `Theme.light()`. `Theme` üzerindeki
tüm 20 rol alanı özeldir (private) ve `Theme`, `PartialEq` uygulamaz — etkin
polariteyi modelinizde takip edin ve rolleri `t.role(&name) -> Maybe<Style>`
aracılığıyla inceleyin:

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

`Theme` rol alanları özel olduğundan (henüz genel bir kayıt değişmezi
yapıcısı veya `with_*` yöntemi sunulmadığından), özel paletleri
`Color.TrueColor(Rgb.new(...))` kullanarak kendi `Style` değerleri kaydınız
olarak oluşturun:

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

## Metin oluşturucu DSL {#the-text-builder-dsl}

Satır içi stillendirilmiş metin parçaları için `Line.styled(...)` kalıp
kodunu atlayın:

Yapıcı `Line.from(spans)` şeklindedir — `Line.new` yoktur — ve aralık
(span) türü `Span` değil `TextSpan`'dır.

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

`bold` / `green` / `italic` yardımcıları Katman 0'da `TextSpan` değerleri
döndürür. [Metin oluşturucu DSL](/tr/docs/stdlib/term/reference/api-style),
bunların ürettiği niteleyiciler ve ön plan renkleri için denetimleri kaydeder.

## Köprüler {#hyperlinks}

Köprüler `TextSpan` değerlerine `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`) aracılığıyla eklenir ve bir `HyperlinkSpan` döndürür:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Arka planda OSC 8 kullanır. OSC 8'i desteklemeyen terminaller bunu yoksayar
ve metni dokunulmamış biçimde işler.
