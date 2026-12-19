---
sidebar_position: 4
title: "Справочник API — стили"
description: "Типы стилей и цветов: Color, Rgb, Hsl, Style, Modifier, Theme, ColorProfile."
locale: "ru"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/ru/docs/stdlib/term/reference/api-style"
---

# Справочник API — стили и цвета {#api-reference-style-color}

Все типы находятся в модуле `core.term.style`. Подробное руководство: [стили и
темы](../guides/styling-theming.md).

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

| | |
|---|---|
| `// Распространённые константы` |  |
| `Color.Black  Color.DarkRed` |  |
| `Color.DarkGreen  Color.DarkYellow` |  |
| `Color.DarkBlue Color.DarkMagenta Color.DarkCyan  Color.Grey` |  |
| `Color.DarkGrey Color.Red` |  |
| `Color.Green` |  |
| `Color.Yellow` |  |
| `Color.Blue` |  |
| `Color.Magenta  Color.Cyan` |  |
| `Color.White` |  |

```verum
Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" или "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h в [0,360], s/l в [0,1]
Hsl.to_rgb(&self) -> Rgb
Hsl.lighten(&self, f: Float) -> Hsl
Hsl.darken(&self, f: Float) -> Hsl
```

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
Style.DEFAULT                                 // все None / пусто
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // набор sub_modifier
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // слияние; побеждает `other`
    .hyperlink(url: &Text) -> Self
```

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

| | |
|---|---|
| `Modifier.NONE` |  |
| `Modifier.BOLD` |  |
| `Modifier.DIM` |  |
| `Modifier.ITALIC` |  |
| `Modifier.UNDERLINED` |  |
| `Modifier.DOUBLE_UNDERLINED Modifier.CURLY_UNDERLINED` |  |
| `Modifier.SLOW_BLINK` |  |
| `Modifier.RAPID_BLINK` |  |
| `Modifier.REVERSED` |  |
| `Modifier.HIDDEN` |  |
| `Modifier.CROSSED_OUT` |  |
| `Modifier.OVERLINED` |  |
| `fn contains(&self, m: Modifier) -> Bool` |  |
| `fn union(&self, m: Modifier)` |  |
| `-> Modifier` |  |
| `fn intersect(&self, m: Modifier) -> Modifier` |  |
| `fn difference(&self, m: Modifier) -> Modifier` |  |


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

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` использует перцептивное расстояние CIELAB для поиска ближайшего
представимого цвета в целевом профиле — верный выбор для отката к 16-цветной
палитре при входных данных в TrueColor.

## DSL конструктора текста {#text-builder-dsl}

Типом фрагмента текста является **`TextSpan`** (`core/term/widget/paragraph.vr`).
Голое имя `Span` обозначает совершенно другой тип — span гигиены макросов из
`core.meta` — и использовать его здесь как сокращение нельзя.

```verum
mount core.term.style.text_builder.*;

bold(t: Text) -> TextSpan
italic(t: Text) -> TextSpan
dim(t: Text) -> TextSpan
underlined(t: Text) -> TextSpan
crossed_out(t: Text) -> TextSpan
reversed(t: Text) -> TextSpan

fg(t: Text, c: Color) -> TextSpan       bg(t: Text, c: Color) -> TextSpan
red(t: Text) -> TextSpan    green(t: Text) -> TextSpan    blue(t: Text) -> TextSpan
yellow(t: Text) -> TextSpan cyan(t: Text) -> TextSpan     magenta(t: Text) -> TextSpan
white(t: Text) -> TextSpan  grey(t: Text) -> TextSpan
```

:::note{title="Контрольные проверки стилей интерпретатора"}
Зафиксированные контрольные проверки различают изменения модификаторов, цвет
переднего плана и нестилизованный сырой фрагмент:

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

Вспомогательная функция, которая разрешалась бы в ничто, дала бы одинаковый
стиль для всех трёх случаев. `bold` задаёт ровно `Modifier.BOLD` без цвета,
`green` задаёт цвет без модификатора, а `raw` не задаёт ни того, ни другого.
:::

## Утилиты работы с цветом {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // паника при ошибке разбора
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
