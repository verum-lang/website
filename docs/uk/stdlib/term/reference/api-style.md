---
sidebar_position: 4
title: "Довідник API — стиль"
description: "Типи Color, Rgb, Hsl, Style, Modifier, Theme та ColorProfile."
locale: "uk"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/uk/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color проходить в інтерпретаторі (partial); набори тестів modifier, theme і profile та паритет нативного AOT потребують окремої валідації."
---

# Довідник API — стиль і колір {#api-reference-style-color}

Усі типи містяться в `core.term.style`. Покроковий розбір див. у посібнику
[стилізація та теми](../guides/styling-theming.md).

## Швидкий старт {#quick-start}

Розбирайте шістнадцяткові кольори, конвертуйте між RGB та HSL, обчислюйте перцептивну яскравість і будуйте градієнт кольорів:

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
    | FromHsl(Hsl);             // перетворюється в Rgb під час рендерингу
```

Шістнадцять кольорів ANSI — це **варіанти**, а не індекс `Base16(Int)`:
`Color.DarkRed` є конструктором, а не константою, що позначає індекс.
Варіанта `Lab` тут також немає: `Lab` — це окремий тип, до якого
звертаються через `Rgb.to_lab()` для перцептивних обчислень, а не колір,
який термінал просять відмалювати.

| Стандартні кольори ANSI | Яскраві / світлі варіанти |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Методи `Rgb` та `Hsl` {#rgb-and-hsl-methods}

| Тип | Метод | Сигнатура |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` або `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` у `[0, 360)`, `s`/`l` у `[0, 1]`) |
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

Поверхня API:

```text
Style.DEFAULT                                  // усе None / порожнє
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
    .patch(other: Style) -> Style              // злиття; перемагає `other`
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` реалізує `PartialEq`, `Eq` та `Default`. Гіперпосилання OSC 8 прикріплюються до `TextSpan` через `core.term.style.hyperlink`,
а не до `Style`; див. [Гіперпосилання](#hyperlinks) нижче.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` реалізує `PartialEq` та `Eq`. Константи: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
`Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`,
`Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`,
`Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| Метод | Сигнатура |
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
// Кожна роль — це повноцінний `Style`, а не `Color`: роль поєднує колір
// тексту, фон, колір підкреслення та модифікатори, тому тема може
// визначити «приглушений текст — це тьмяний сірий курсив» в одному полі.
public type Theme is {
    // Поверхні
    surface: Style, surface_dim: Style, on_surface: Style,
    // Інтерактивні елементи
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Семантичні ролі
    error: Style, warning: Style, success: Style, info: Style,
    // Межі
    border: Style, border_focused: Style, divider: Style,
    // Виділення тексту
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Вибір і курсор
    selection: Style, cursor: Style,
};
```

Полів `surface_alt`, `muted` або `accent` немає. Найближчі назви —
`surface_dim`, `text_muted` і `primary`, а ролі `on_*` визначають, що
малювати НА кольоровому тлі — поєднання, яке трикомпонентна палітра не
могла б виразити.

| Метод | Сигнатура |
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

`adapt_color` використовує перцептивну відстань CIELAB, щоб знайти
найближчий представний колір у цільовому профілі — правильний вибір для
16-колірного резерву на вхідних даних TrueColor. Модуль
`core.term.style.profile` (та `core.term.style`) також експортують окремі
допоміжні функції для `Rgb`: `darken`, `lighten`, `lerp_color` та `gradient`.

## DSL побудови тексту {#text-builder-dsl}

Тип фрагмента — **`TextSpan`** (`core/term/widget/paragraph.vr`).
Некваліфікований `Span` — це зовсім інший тип, а саме макрогігієнічний
діапазон із `core.meta`, і використовувати його тут як скорочення не можна.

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

:::note{title="Інспекція стилів фрагментів"}
Поля `Style` та `Modifier` є приватними. Перевіряйте обчислений стиль
фрагмента через публічні методи запиту `has_modifier` і `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` задає `Modifier.BOLD` без кольору переднього плану, `green` задає
колір переднього плану без модифікатора, а `TextSpan.raw` не задає жодного
з них.
:::

## Утиліти роботи з кольором {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` приймає `"#RRGGBB"` або `"RRGGBB"` і за некоректного вводу повертає
`Color.White` (без паніки). `hex_gradient` підставляє білий колір для
некоректних граничних рядків і повертає `List<Color>`.

## Гіперпосилання {#hyperlinks}

`core.term.style.hyperlink` надає термінальні гіперпосилання OSC 8 і розширює
`TextSpan` методом `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` перевіряє `uri` за допомогою `is_safe_uri_for_osc` і повертає
`IoErrorKind.InvalidInput`, якщо рядок містить будь-який керівний байт C0
(`< 0x20`) або DEL (`0x7F`), запобігаючи передчасному завершенню послідовності
OSC 8.
