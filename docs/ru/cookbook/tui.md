---
title: "Простой TUI с циклом Elm"
description: "Model / update / view — интерактивный счётчик за 40 строк."
locale: "ru"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/ru/docs/cookbook/tui"
---

# Минимальный TUI {#a-minimal-tui}

Модуль `term` в Verum следует архитектуре Elm: **Model** хранит состояние, **update(msg)** возвращает новую модель, **view** отрисовывает модель в кадр.

### Программа целиком {#the-whole-program}

```verum
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1;       none() }
            Msg.Decrement => { self.count -= 1;       none() }
            Msg.Reset     => { self.count = 0;        none() }
            Msg.Quit      => Command.exit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        // `new()` не принимает текст — `text(List<Line>)` является шагом строителя.
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // Ввод с терминала приходит через `handle_event`, а не через подписку:
    // `Subscription` несёт таймеры и потоки (`interval`, `every`, `once`,
    // `sub_from_stream`, `sub_batch`) и не имеет варианта для событий.
    // Метод протокола — `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`,
    // а возврат `Maybe.None` означает «не для меня».
    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up    => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down  => Maybe.Some(Msg.Decrement),
                KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter.new()).await.expect("tui");
}
```

Запуск:

```bash
$ verum run --release
```

Вы увидите:

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Нажмите **Вверх** / **Вниз** (или `+` / `-`), чтобы изменить счётчик, **R** для сброса, **Q** / **Esc** для выхода.

### Три составляющие {#the-three-pieces}

**1. Model + Message**. Запись `Counter` и варианты `Msg` перечисляют все возможные переходы.

**2. `update`**. Чистая функция: старое состояние + сообщение → новое состояние + `Command` (побочный эффект). `none()` = без побочного эффекта. `Command.exit()` = выход из приложения.

**3. `view`**. Чистая функция: состояние → отрисованный `Frame`. Виджеты накладываются и компонуются с помощью подмодуля `layout`.

**4. `subscriptions`**. Источники событий, отображаемые в сообщения. Большинство TUI-приложений просто подписываются на события клавиш; также можно подписаться на таймеры (`interval(1.secs(), |_| Msg.Tick)`) или потоки.

### Компоновка виджетов слоями {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // заголовок
            Constraint.Fill,          // основная часть
            LayoutConstraint.Length(1),     // строка состояния
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### Прокручиваемый список {#scrollable-list}

```verum
type AppState is { items: List<Text>, list_state: ListState };

implement Model for AppState {
    type Message = Msg;

    fn view(&self, f: &mut Frame) {
        SelectableList.new(&self.items)
            .block(Block.new().title(&"Files").borders(Borders.All))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(&">> ")
            .render(f.area(), f.buffer, &mut self.list_state.clone());
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Up   => self.list_state.previous(self.items.len()),
            Msg.Down => self.list_state.next(self.items.len()),
            _ => (),
        }
        none()
    }
    // ... подписки ...
}
```

### Асинхронные команды {#async-commands}

Запуск работы из `update`:

```verum
Msg.Load(path) => {
    let path = path.clone();
    task(async move {
        match fs.read_to_string_async(&path).await {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(e.to_string()),
        }
    })
}
```

`task(async { … })` порождает асинхронную работу; когда она завершается, её результат доставляется обратно в `update` в виде сообщения.

### Текстовый ввод {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// Каждое событие передаётся без изменений. `handle_event` — это метод протокола
// для ввода с терминала; `subscriptions` несёт таймеры и потоки
// и возвращает ОДНУ `Subscription`, а не список.
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... отправить self.input.buffer ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### Цветовые темы {#colour-themes}

```verum
let theme = Theme.dark();          // или Theme.light()
// или следовать цвету фона, который сообщает терминал
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// Тема — это запись с полями Style; `role` ищет стиль по имени.
// Роли: surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor. Неизвестное имя возвращает Style.new().
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// Пользовательская тема — это литерал записи: каждая роль указывается явно.
// В Verum нет сокращённого синтаксиса обновления записей: начните со встроенной
// темы и переопределите нужные поля.
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... остальные роли, каждая взята из `base`
};
```

### Смотрите также {#see-also}

- **[term](/ru/docs/stdlib/term)** — 7-слойный TUI-фреймворк со всеми виджетами.
- **[Язык → async и конкурентность](/ru/docs/language/async-concurrency)** — на чём строятся `Command.task` и `Subscription`.
