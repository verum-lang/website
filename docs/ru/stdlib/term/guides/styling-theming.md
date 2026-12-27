---
sidebar_position: 2
title: Стилизация и темы
description: Цвета, модификаторы, темы и перцептивное понижение палитры для 16-цветных терминалов.
locale: "ru"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "631153b8df14e792"
slug: "/ru/docs/stdlib/term/guides/styling-theming"
status: unverified
status_detail: "Руководство по core.term.style; core-tests/term/style/color покрыт только регрессионными тестами, тогда как наборы тестов modifier, theme и profile остаются непроверенными."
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

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Rgb>, 8 равномерных шагов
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

`TermCapabilities.color_profile` определяется один раз при запуске. Любой запрошенный цвет — даже 24-битный RGB — приводится к этому профилю функцией `adapt_color`:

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

Встроены две темы: `Theme.dark()` и `Theme.light()`. Типичное приложение переключается между ними:

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.theme = if self.theme == Theme.dark() { Theme.light() } else { Theme.dark() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    let block = Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(t.surface)
        .border_style(t.border);
    f.render_widget(&block, f.size());
}
```

Для создания собственной темы (каждое поле роли имеет тип `Style`, а не голый `Color`):

```verum
let corporate = Theme {
    surface: Style.new().bg(Color.Rgb(Rgb.new(18, 18, 24))),
    primary: Style.new().fg(Color.Rgb(Rgb.new(0, 180, 216))),
    text:    Style.new().fg(Color.Rgb(Rgb.new(230, 230, 240))),
    ..Theme.dark()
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
