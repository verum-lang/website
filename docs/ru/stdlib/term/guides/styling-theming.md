---
sidebar_position: 2
title: Стилизация и темы
description: Цвета, модификаторы, темы и перцептивное понижение палитры для 16-цветных терминалов.
locale: "ru"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/ru/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Руководство по core.term.style; core-tests/term/style/color проходит в интерпретаторе (частичное покрытие), тогда как наборы тестов modifier, theme и profile, а также паритет нативного AOT требуют отдельной валидации."
---

# Стилизация и темы {#styling-themes}

Каждый видимый символ в Verum TUI несёт объект `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` означает «использовать стиль окружающей ячейки». Это позволяет виджетам аккуратно наследовать стили, а рамкам `Block` — использовать один стиль, тогда как внутренняя область использует другой.

## Быстрый старт {#quick-start}

Разберите 24-битный hex-цвет с помощью `Rgb.from_hex` и соберите значение стиля с атрибутами:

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

## Цвета {#colors}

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

Шестнадцать цветов ANSI — это **варианты**, а не индекс `Base16(Int)`: `Color.DarkRed` является конструктором, а не константой-индексом. Варианта `Lab` также нет: `Lab` — это отдельный тип, доступный через `Rgb.to_lab()` для перцептивных вычислений, а не цвет, который передаётся терминалу на отрисовку.

### Разбор hex-цветов {#parsing-hex}

```verum
// from_hex возвращает Maybe<Rgb>, поэтому вызывайте unwrap или match — это не Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // явно
style.fg(hex("1e90ff"))                            // функция прелюдии
```

### Градиенты {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 равномерных шагов
```

## Модификаторы {#modifiers}

Битовый набор атрибутов терминала:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| два способа записи | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | сокращённый способ |
| `Style.new().bold().underlined()` | другой формы нет: `add_modifier` — это ПОЛЕ `Style`, а не метод |

`add_modifier` задаёт атрибуты, которые нужно включить, а `sub_modifier` — те, которые следует явно выключить при слиянии с окружающим стилем; это удобно, например, для временного отключения жирного начертания внутри уже жирного блока.

## Перцептивное понижение палитры {#perceptual-downsampling}

Профиль `ColorProfile` терминала определяется на основе `TermCapabilities` один раз при запуске и доступен через `Terminal.color_profile()`. Любой запрошенный цвет — даже 24-битный RGB — приводится к этому профилю функцией `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Ближайшее совпадение в палитре"]
    N --> Out["Base16 / Ansi256 / сквозная передача"]
```

Шаг с CIELAB важен, поскольку евклидово расстояние в RGB даёт заметные ошибки на очень тёмных или очень насыщенных цветах (два визуально одинаковых цвета могут быть далеко друг от друга в RGB, а два разных — близко). Пространство CIELAB спроектировано как приближённо перцептивно равномерное.

:::caution{title="Профиль нельзя задать принудительно"}

`Terminal.new()` автоматически определяет `color_profile` с помощью `detect_capabilities(...)` (`core/term/render/frame.vr`) и предоставляет только геттер — `t.color_profile() -> ColorProfile`. Сеттера `set_color_profile` не существует, поэтому программа может узнать, какой профиль был обнаружен, но не может переопределить его для экземпляра `Terminal`.

Для разработки и тестирования понижайте палитру на стороне использования: прочитайте `t.color_profile()` и выберите подходящую палитру вручную, либо рендерьте через `Style`, собранный под целевую глубину цвета. Принудительное переключение терминала в режим Base16 сейчас недоступно.

:::

## Темы {#themes}

`Theme` сопоставляет цвета семантическим ролям:

```verum
// Каждая роль — это полноценный `Style`, а не `Color`: роль хранит
// цвет текста, фона, подчёркивания и модификаторы вместе, чтобы тема могла
// задать «приглушённый текст — тускло-серый курсив» в одном поле.
public type Theme is {
    // Поверхности
    surface: Style, surface_dim: Style, on_surface: Style,
    // Интерактивные элементы
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Семантика
    error: Style, warning: Style, success: Style, info: Style,
    // Границы
    border: Style, border_focused: Style, divider: Style,
    // Выделение текста
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Выделение и курсор
    selection: Style, cursor: Style,
};
```

Полей `surface_alt`, `muted` или `accent` здесь нет. Ближайшие соответствия — `surface_dim`, `text_muted` и `primary`, а роли `on_*` определяют, чем рисовать ПОВЕРХ цветного фона — такое сочетание палитра из трёх имён выразить не могла.

Встроены две темы: `Theme.dark()` и `Theme.light()`. Все 20 полей ролей в `Theme` приватны, а `Theme` не реализует `PartialEq` — отслеживайте активную полярность в своей модели и обращайтесь к ролям через `t.role(&name) -> Maybe<Style>`:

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

Поскольку поля ролей в `Theme` приватны (публичный конструктор литерала структуры или wither пока не предоставлены), создавайте пользовательские палитры в виде собственной записи со значениями `Style`, используя `Color.TrueColor(Rgb.new(...))`:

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

## DSL конструктора текста {#the-text-builder-dsl}

Для встроенных стилизованных фрагментов можно избежать шаблонного кода `Line.styled(...)`:

Конструктор называется `Line.from(spans)` — метода `Line.new` нет — а тип фрагмента называется `TextSpan`, а не `Span`.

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

Вспомогательные функции `bold` / `green` / `italic` возвращают значения `TextSpan` на Уровне 0. В [DSL конструктора текста](/ru/docs/stdlib/term/reference/api-style) описаны элементы управления для получаемых модификаторов и цветов текста.

## Гиперссылки {#hyperlinks}

Гиперссылки прикрепляются к значениям `TextSpan` через `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), возвращая `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Под капотом используется OSC 8. Терминалы без поддержки OSC 8 игнорируют эту последовательность и выводят текст без изменений.
