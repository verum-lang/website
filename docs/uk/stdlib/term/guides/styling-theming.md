---
sidebar_position: 2
title: "Стилізація та теми"
description: "Кольори, модифікатори, теми та перцептивне зменшення палітри для 16-колірних терміналів."
locale: "uk"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/uk/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Посібник із core.term.style; core-tests/term/style/color проходить в інтерпретаторі (partial), тоді як набори тестів modifier, theme і profile та паритет нативного AOT потребують окремої валідації."
---

# Стилізація та теми {#styling-themes}

Кожен видимий піксель у Verum TUI несе із собою `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` означає «використати стиль навколишньої клітинки». Це дає віджетам змогу коректно успадковувати оформлення, а рамкам `Block` — використовувати один стиль, тоді як внутрішня область використовує інший.

## Швидкий старт {#quick-start}

Розберіть 24-бітний шістнадцятковий колір через `Rgb.from_hex` і побудуйте значення стилізованого атрибута:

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

## Кольори {#colors}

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
    | FromHsl(Hsl);             // перетворюється на Rgb під час рендерингу
```

Шістнадцять кольорів ANSI є **варіантами**, а не індексом `Base16(Int)` — `Color.DarkRed` є конструктором, а не константою, що позначає індекс. Варіанта `Lab` також немає: `Lab` — це окремий тип, який отримується через `Rgb.to_lab()` для перцептивних обчислень, а не колір, який терміналу пропонується відрендерити.

### Розбір шістнадцяткових кольорів {#parsing-hex}

```verum
// from_hex повертає Maybe<Rgb>, тож викликайте unwrap або match — це не Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // явно
style.fg(hex("1e90ff"))                            // скорочення з прелюду
```

### Градієнти {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 рівномірних кроків
```

## Модифікатори {#modifiers}

Бітовий набір атрибутів термінала:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| два способи запису | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | скорочений запис |
| `Style.new().bold().underlined()` | іншої форми немає: `add_modifier` є ПОЛЕМ `Style`, а не методом |

`add_modifier` задає те, що потрібно увімкнути, а `sub_modifier` — те, що потрібно явно вимкнути під час злиття з фоновим стилем; це зручно, коли потрібно тимчасово зняти жирність усередині вже жирного блоку.

## Перцептивне зменшення палітри {#perceptual-downsampling}

`ColorProfile` термінала визначається з `TermCapabilities` один раз під час
запуску й надається через `Terminal.color_profile()`. Будь-який запитаний
колір — навіть 24-бітний RGB — знижується до цього профілю функцією `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Найближчий збіг у палітрі"]
    N --> Out["Base16 / Ansi256 / без перетворення"]
```

Етап CIELAB важливий тим, що евклідова відстань в RGB дає разюче хибні результати на дуже темних або дуже насичених кольорах (два візуально ідентичні кольори можуть бути далеко один від одного в RGB; два різні кольори можуть виявитися поруч). Простір CIELAB спроєктовано так, щоб бути наближено перцептивно рівномірним.

:::caution{title="Профіль неможливо задати примусово"}

`Terminal.new()` автоматично визначає `color_profile` за допомогою `detect_capabilities(...)` (`core/term/render/frame.vr`) і надає лише геттер — `t.color_profile() -> ColorProfile`. Сеттера `set_color_profile` немає, тому програма може дізнатися, який профіль було виявлено, але не може перевизначити його на екземплярі `Terminal`.

Для розробки й тестування виконуйте деградацію палітри на місці використання: зчитуйте `t.color_profile()` та добирайте власну палітру відповідно до нього або рендерьте через `Style`, зібраний під цільову глибину кольору. Примусово перевести термінал у режим Base16 наразі неможливо.

:::

## Теми {#themes}

`Theme` призначає кольори семантичним ролям:

```verum
// Кожна роль — це повний `Style`, а не `Color`: роль містить
// колір тексту, фон, колір підкреслення та модифікатори разом, тож
// тема може описати «приглушений текст — тьмяно-сірий курсив» в одному полі.
public type Theme is {
    // Поверхні
    surface: Style, surface_dim: Style, on_surface: Style,
    // Інтерактивні елементи
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Семантичні ролі
    error: Style, warning: Style, success: Style, info: Style,
    // Рамки та розділювачі
    border: Style, border_focused: Style, divider: Style,
    // Акценти тексту
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Виділення
    selection: Style, cursor: Style,
};
```

Полів `surface_alt`, `muted` чи `accent` немає. Найближчі назви — `surface_dim`, `text_muted` та `primary`, а ролі `on_*` визначають, що малювати НА кольоровому фоні — поєднання, яке палітра з трьох назв не могла б виразити.

Дві вбудовані теми: `Theme.dark()` і `Theme.light()`. Усі 20 полів ролей у
`Theme` є приватними, і `Theme` не реалізує `PartialEq` — відстежуйте
активну полярність у своїй моделі та перевіряйте ролі через `t.role(&name) -> Maybe<Style>`:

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

Оскільки поля ролей у `Theme` є приватними (публічний конструктор літерала запису
або wither-метод наразі не відкрито), створюйте власні палітри як власний запис
значень `Style` з використанням `Color.TrueColor(Rgb.new(...))`:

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

## DSL конструктора тексту {#the-text-builder-dsl}

Для рядкових стилізованих фрагментів пропустіть шаблонний код `Line.styled(...)`:

Конструктор називається `Line.from(spans)` — методу `Line.new` немає — а тип фрагмента називається `TextSpan`, а не `Span`.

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

Допоміжні функції `bold` / `green` / `italic` повертають значення `TextSpan` на Рівні 0. [DSL конструктора тексту](/uk/docs/stdlib/term/reference/api-style) фіксує обмеження для результуючих модифікаторів і кольорів переднього плану.

## Гіперпосилання {#hyperlinks}

Гіперпосилання прикріплюються до значень `TextSpan` через `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), повертаючи `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Під капотом використовує OSC 8. Термінали, які не підтримують OSC 8, ігнорують цю послідовність і рендерять текст без змін.
