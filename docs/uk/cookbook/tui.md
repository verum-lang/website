---
title: Простий TUI із циклом Elm
description: Model / update / view — інтерактивний лічильник у 40 рядків.
locale: "uk"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/uk/docs/cookbook/tui"
---

# Мінімальний TUI {#a-minimal-tui}

Модуль `term` у Verum дотримується архітектури Elm: **Model**
зберігає стан, **update(msg)** повертає оновлену модель, **view** рендерить
модель як кадр.

### Повна програма {#the-whole-program}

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

        // `new()` не приймає тексту — `text(List<Line>)` є кроком будівельника.
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // Введення з термінала надходить через `handle_event`, а не через
    // підписку: `Subscription` несе таймери й потоки
    // (`interval`, `every`, `once`, `sub_from_stream`, `sub_batch`) і
    // не має варіанта події. Метод протоколу —
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`, і
    // повернення `Maybe.None` означає «не для мене».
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

Запустіть:

```bash
$ verum run --release
```

Ви побачите:

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Натискайте **Up** / **Down** (або `+` / `-`), щоб змінювати лічильник, **R** —
щоб скинути, **Q** / **Esc** — щоб вийти.

### Три складові {#the-three-pieces}

**1. Model + Message**. Запис `Counter` + варіанти `Msg`
перелічують кожен можливий перехід.

**2. `update`**. Чиста функція: старий стан + повідомлення → новий стан +
`Command` (побічна дія). `none()` = без побічної дії.
`Command.exit()` = вихід із програми.

**3. `view`**. Чиста функція: стан → відмальований `Frame`. Віджети
компонуються та розміщуються за допомогою підмодуля `layout`.

**4. `subscriptions`**. Джерела подій, відображені у повідомлення. Більшість TUI
лише підписуються на клавіші; ви також можете підписатися на таймери
(`interval(1.secs(), |_| Msg.Tick)`) або потоки.

### Розміщення віджетів шарами {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // заголовок
            Constraint.Fill,          // основна область
            LayoutConstraint.Length(1),     // рядок стану
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### Прокручуваний список {#scrollable-list}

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
    // ... підписки ...
}
```

### Асинхронні команди {#async-commands}

Запускайте роботу з `update`:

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

`task(async { … })` породжує асинхронну роботу; коли вона
завершується, її результат доставляється назад до `update` як повідомлення.

### Текстове введення {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// Кожна подія передається без змін. `handle_event` — метод протоколу
// для введення з термінала; `subscriptions` переносить таймери й
// потоки та повертає ОДНУ `Subscription`, а не список.
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... надіслати self.input.buffer ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### Колірні теми {#colour-themes}

```verum
let theme = Theme.dark();          // або Theme.light()
// або дотримуватися кольору фону, про який повідомив термінал
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// Тема — це запис полів Style; `role` знаходить одне за назвою.
// Ролі: surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor. Невідома назва повертає Style.new().
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// Власна тема — це літерал запису: кожна роль називається явно.
// Verum не має скорочення оновлення запису: почніть із вбудованої теми та
// перевизначте поля, які хочете змінити.
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... решта ролей, кожна взята з `base`
};
```

### Дивіться також {#see-also}

- **[term](/uk/docs/stdlib/term)** — 7-рівневий TUI-фреймворк з усіма
  віджетами.
- **[Мова → async і конкурентність](/uk/docs/language/async-concurrency)**
  — поверх чого компонуються `Command.task` і `Subscription`.
