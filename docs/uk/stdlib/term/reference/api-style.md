---
sidebar_position: 4
title: "Довідник API — стиль"
description: "Типи Color, Rgb, Hsl, Style, Modifier, Theme та ColorProfile."
locale: "uk"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/uk/docs/stdlib/term/reference/api-style"
---

# Довідник API — стиль і колір {#api-reference-style-color}

Усі типи містяться в `core.term.style`. Покроковий розбір див. у посібнику
[стилізація та теми](../guides/styling-theming.md).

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

| | |
|---|---|
| `// Поширені константи` |  |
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
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" або "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h у [0,360], s/l у [0,1]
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

Поверхня API:

```text
Style.DEFAULT                                 // усе None / порожнє
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // набір sub_modifier
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // злиття; перемагає `other`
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

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` використовує перцептивну відстань CIELAB, щоб знайти
найближчий представний колір у цільовому профілі — правильний вибір для
16-колірного резерву на вхідних даних TrueColor.

## DSL побудови тексту {#text-builder-dsl}

Тип фрагмента — **`TextSpan`** (`core/term/widget/paragraph.vr`).
Некваліфікований `Span` — це зовсім інший тип, а саме макрогігієнічний
діапазон із `core.meta`, і використовувати його тут як скорочення не можна.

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

:::note{title="Контрольні тести стилів в інтерпретаторі"}
Зафіксовані контрольні значення розрізняють зміни модифікаторів, колір
тексту та нестилізований сирий фрагмент:

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

Допоміжна функція, яка нічого не робила б, дала б усім трьом однаковий
стиль. `bold` задає рівно `Modifier.BOLD` без кольору, `green` задає
колір без модифікатора, а `raw` не задає жодного з них.
:::

## Утиліти роботи з кольором {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // панікує при помилці розбору
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
