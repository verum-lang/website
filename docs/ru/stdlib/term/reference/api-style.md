---
sidebar_position: 4
title: "Справочник API — стили"
description: "Типы стилей и цветов: Color, Rgb, Hsl, Style, Modifier, Theme, ColorProfile."
locale: "ru"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "861e38a0714faa5c"
slug: "/ru/docs/stdlib/term/reference/api-style"
status: partial
status_detail: "core-tests/term/style/color проходит в интерпретаторе (частичное покрытие); наборы тестов modifier, theme и profile, а также паритет нативного AOT требуют отдельной валидации."
---

# Справочник API — стили и цвета {#api-reference-style-color}

Все типы находятся в модуле `core.term.style`. Подробное руководство: [стили и
темы](../guides/styling-theming.md).

## Быстрый старт {#quick-start}

Разбирайте шестнадцатеричные цвета, преобразуйте их между RGB и HSL, вычисляйте перцептивную яркость и стройте цветовой градиент:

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
    | FromHsl(Hsl);             // преобразуется в Rgb при рендеринге
```

Шестнадцать цветов ANSI являются **вариантами**, а не индексом `Base16(Int)` —
`Color.DarkRed` является конструктором, а не константой, обозначающей индекс.
Варианта `Lab` также нет: `Lab` — это отдельный тип, получаемый через
`Rgb.to_lab()` для перцептивных вычислений, и никогда не цвет, который терминалу
предлагается отобразить.

| Стандартные цвета ANSI | Яркие / светлые варианты |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### Методы `Rgb` и `Hsl` {#rgb-and-hsl-methods}

| Тип | Метод | Сигнатура |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` или `"RRGGBB"`) |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h` в `[0, 360)`, `s`/`l` в `[0, 1]`) |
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

Доступная поверхность:

```text
Style.DEFAULT                                  // все None / пусто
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
    .patch(other: Style) -> Style              // слияние; побеждает `other`
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` реализует `PartialEq`, `Eq` и `Default`. Гиперссылки OSC 8 прикрепляются к `TextSpan` через `core.term.style.hyperlink`,
а не к `Style`; см. [Гиперссылки](#hyperlinks) ниже.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` реализует `PartialEq` и `Eq`. Константы: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`,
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
// Каждая роль — это полный `Style`, а не `Color`: роль содержит
// цвет переднего плана, фон, цвет подчёркивания и модификаторы вместе,
// поэтому тема может описать «приглушённый текст — тусклый серый курсив» в одном поле.
public type Theme is {
    // Поверхности
    surface: Style, surface_dim: Style, on_surface: Style,
    // Интерактивные элементы
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Семантические
    error: Style, warning: Style, success: Style, info: Style,
    // Рамки
    border: Style, border_focused: Style, divider: Style,
    // Выделение текста
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Выделение и курсор
    selection: Style, cursor: Style,
};
```

Полей `surface_alt`, `muted` или `accent` нет. Ближайшие имена —
`surface_dim`, `text_muted` и `primary`, а роли `on_*` определяют, что
рисовать ПОВЕРХ цветного фона — сочетание, которое трёхцветная палитра
выразить не могла.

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

`adapt_color` использует перцептивное расстояние CIELAB для поиска ближайшего
представимого цвета в целевом профиле — верный выбор для отката к 16-цветной
палитре при входных данных в TrueColor. Модуль `core.term.style.profile` (и
`core.term.style`) также экспортируют отдельные вспомогательные функции для
`Rgb`: `darken`, `lighten`, `lerp_color` и `gradient`.

## DSL конструктора текста {#text-builder-dsl}

Типом фрагмента текста является **`TextSpan`** (`core/term/widget/paragraph.vr`).
Голое имя `Span` обозначает совершенно другой тип — span гигиены макросов из
`core.meta` — и использовать его здесь как сокращение нельзя.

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

:::note{title="Инспекция стилей фрагментов"}
Поля `Style` и `Modifier` являются приватными. Проверяйте итоговый стиль
фрагмента через публичные методы запроса `has_modifier` и `has_fg`:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` устанавливает `Modifier.BOLD` без цвета переднего плана, `green`
устанавливает цвет переднего плана без модификатора, а `TextSpan.raw` не
устанавливает ни того, ни другого.
:::

## Утилиты работы с цветом {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` принимает `"#RRGGBB"` или `"RRGGBB"` и при некорректном вводе возвращает
`Color.White` (без паники). `hex_gradient` заменяет некорректные граничные
строки на белый цвет и возвращает `List<Color>`.

## Гиперссылки {#hyperlinks}

`core.term.style.hyperlink` предоставляет терминальные гиперссылки OSC 8 и
расширяет `TextSpan` методом `fn hyperlink(self, uri: Text) -> HyperlinkSpan`:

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

`write_hyperlink` проверяет `uri` с помощью `is_safe_uri_for_osc` и возвращает
`IoErrorKind.InvalidInput`, если строка содержит любой управляющий байт C0
(`< 0x20`) или DEL (`0x7F`), предотвращая преждевременное завершение
последовательности OSC 8.
