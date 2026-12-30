---
sidebar_position: 2
title: Penggayaan & tema
description: Warna, pengubah (modifier), tema, dan penurunan sampel perseptual untuk terminal 16 warna.
locale: "id"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/id/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Panduan core.term.style; core-tests/term/style/color lulus di bawah interpreter (partial), sedangkan suite modifier, theme, dan profile serta paritas AOT native memerlukan validasi terpisah."
---

# Penggayaan & tema {#styling-themes}

Setiap piksel yang terlihat di TUI Verum membawa sebuah `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` berarti "gunakan gaya sel di sekitarnya". Ini memungkinkan widget
mewarisi gaya dengan luwes dan memungkinkan bingkai `Block` menggunakan satu
gaya sementara area dalamnya menggunakan gaya lain.

## Mulai cepat {#quick-start}

Urai warna heksadesimal 24-bit dengan `Rgb.from_hex` dan bangun nilai atribut bergaya:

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

## Warna {#colors}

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
    | FromHsl(Hsl);             // dikonversi ke Rgb saat render
```

Keenam belas warna ANSI adalah **varian**, bukan indeks `Base16(Int)` —
`Color.DarkRed` adalah konstruktor, bukan konstanta yang mewakili suatu indeks.
Tidak ada cabang `Lab` juga: `Lab` adalah tipe terpisah yang dicapai melalui
`Rgb.to_lab()` untuk pemrosesan perseptual, bukan warna yang diminta untuk
dirender oleh terminal.

### Mengurai heksadesimal {#parsing-hex}

```verum
// from_hex mengembalikan Maybe<Rgb>, jadi unwrap atau match — ini bukan Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // eksplisit
style.fg(hex("1e90ff"))                            // pintasan prelude
```

### Gradien {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 berjarak merata
```

## Pengubah (Modifier) {#modifiers}

Bitset atribut terminal:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| dua cara penulisan | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | bentuk ringkas |
| `Style.new().bold().underlined()` | tidak ada bentuk lain: `add_modifier` adalah FIELD dari `Style`, bukan metode |

`add_modifier` menentukan apa yang diaktifkan, `sub_modifier` apa yang secara
eksplisit dinonaktifkan saat digabungkan dengan gaya sekitar — berguna saat
menonaktifkan cetak tebal sementara di dalam blok yang sudah bercetak tebal.

## Penurunan sampel perseptual {#perceptual-downsampling}

`ColorProfile` terminal dideteksi dari `TermCapabilities` sekali saat startup
dan diekspos melalui `Terminal.color_profile()`. Apa pun yang Anda minta —
bahkan RGB 24-bit — diturunkan ke profil tersebut oleh `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Kecocokan palet terdekat"]
    N --> Out["Base16 / Ansi256 / passthrough"]
```

Langkah CIELAB penting karena jarak Euclidean-RGB menghasilkan pencarian warna
yang sangat keliru pada masukan yang sangat gelap atau sangat jenuh (dua warna
yang secara visual identik bisa berjauhan di ruang RGB; dua warna yang berbeda
bisa berdekatan). CIELAB dirancang agar mendekati keseragaman perseptual.

:::caution{title="Profil tidak dapat dipaksakan"}

`Terminal.new()` mendeteksi `color_profile` secara otomatis dari `detect_capabilities(...)`
(`core/term/render/frame.vr`) dan hanya mengekspos getter —
`t.color_profile() -> ColorProfile`. Tidak ada setter `set_color_profile`,
sehingga program dapat memeriksa profil mana yang terdeteksi, tetapi tidak
dapat menimpanya pada instans `Terminal`.

Untuk pengembangan/pengujian, turunkan kualitas di titik penggunaan: baca
`t.color_profile()` dan pilih palet Anda sendiri darinya, atau render melalui
`Style` yang Anda bangun untuk kedalaman target. Memaksa terminal masuk ke
Base16 belum tersedia saat ini.

:::

## Tema {#themes}

Sebuah `Theme` menetapkan warna ke peran semantik:

```verum
// Setiap peran adalah `Style` penuh, bukan `Color`: sebuah peran membawa
// warna latar depan, latar belakang, warna garis bawah, dan modifier sekaligus,
// sehingga tema dapat menyatakan "teks redup adalah abu-abu redup miring" dalam satu field.
public type Theme is {
    // Permukaan
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interaktif
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semantik
    error: Style, warning: Style, success: Style, info: Style,
    // Bingkai
    border: Style, border_focused: Style, divider: Style,
    // Penekanan teks
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seleksi
    selection: Style, cursor: Style,
};
```

Tidak ada `surface_alt`, `muted`, atau `accent`. Nama terdekat adalah
`surface_dim`, `text_muted`, dan `primary`, dan peran `on_*` menyatakan apa
yang digambar DI ATAS latar belakang berwarna — pasangan yang tidak dapat
dinyatakan oleh palet tiga nama.

Dua tema bawaan: `Theme.dark()` dan `Theme.light()`. Seluruh 20 field peran pada
`Theme` bersifat privat dan `Theme` tidak mengimplementasikan `PartialEq` — lacak
polaritas aktif di dalam model Anda dan periksa peran melalui `t.role(&name) -> Maybe<Style>`:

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

Karena field peran pada `Theme` bersifat privat (belum ada konstruktor struct-literal publik
atau wither yang diekspos), bangun palet kustom sebagai tipe rekaman Anda sendiri yang berisi
nilai `Style` menggunakan `Color.TrueColor(Rgb.new(...))`:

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

## DSL pembangun teks {#the-text-builder-dsl}

Untuk rentang teks bergaya sebaris, lewati boilerplate `Line.styled(...)`:

Konstruktornya adalah `Line.from(spans)` — tidak ada `Line.new` — dan tipe
rentangnya adalah `TextSpan`, bukan `Span`.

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

Pembantu `bold` / `green` / `italic` mengembalikan nilai `TextSpan` pada Tingkat 0.
[DSL pembangun teks](/id/docs/stdlib/term/reference/api-style) mencatat kontrol
untuk pengubah dan warna latar depan yang dihasilkan.

## Tautan hiper (Hyperlinks) {#hyperlinks}

Tautan hiper dilampirkan ke nilai `TextSpan` melalui `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), menghasilkan `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Menggunakan OSC 8 di balik layar. Terminal yang tidak mendukung OSC 8 akan
mengabaikannya dan merender teks tanpa perubahan.
