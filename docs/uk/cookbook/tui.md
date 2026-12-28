---
title: Простий TUI із циклом Elm
description: "Model / update / view — інтерактивний лічильник на core.term."
locale: "uk"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/uk/docs/cookbook/tui"
---

# Мінімальний TUI {#a-minimal-tui}

Модуль `core.term` у Verum дотримується архітектури Elm: **Model** зберігає
стан, **`update(&mut self, msg)`** оновлює стан і повертає `Command`, а
**`view(&self, frame)`** відмальовує модель у `Frame`.

### Уся програма {#the-whole-program}

```verum
mount core.io.IoResult;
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
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Запуск:

```bash
$ verum run --release
```

Результат:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Натискайте **Вгору** / **Вниз** (або `+` / `-`), щоб змінювати лічильник, **R**
для скидання та **Q** / **Esc** (або **Ctrl+C**) для виходу. Щоб запускати TUI
з асинхронної точки входу, використовуйте `run_async(model).await`.

### Три складові {#the-three-pieces}

**1. Model + `Msg`**. Запис `Counter` і тип-сума `Msg` перелічують усі можливі
переходи стану. Протокол `Model` оголошує `type Msg;`.

**2. `update`**. Перехід стану: змінює `self` і повертає `Command<Msg>`, що
описує побічний ефект. `none()` повертає `Command.Noop`; `quit()` повертає
`Command.Quit` для коректного завершення.

**3. `view`**. Чиста функція відображення: стан → кадр `Frame`. Віджети без
стану рендеряться через `f.render_widget(&widget, area)`, а області екрана
поділяються за допомогою `core.term.layout`.

Ввід термінала (клавіатура, миша, зміна розміру, вставка, фокус) надходить у
`handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Джерела за таймером і
потоками підключаються через `subscriptions(&self) -> Subscription<Self.Msg>`
за допомогою `core.term.app.subscription.{interval, every, once, from_stream, batch}`
(реекспортованих із `core.term.app` як `interval`, `every`, `once`,
`sub_from_stream` і `sub_batch`).

### Компонування віджетів {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // заголовок
            LayoutConstraint.Fill(1),       // основна частина
            LayoutConstraint.Length(1),     // рядок стану
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Прокручуваний список {#scrollable-list}

`SelectableList` реалізує `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
і приймає володіємий `List<Line>`. Оскільки внутрішній буфер `Frame` приватний,
обгорніть віджет зі станом в адаптер `Widget`, чий метод `render` отримує
`buf: &mut Buffer`, і викличте `f.render_widget(&adapter, area)`:

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Відстежуйте вибраний індекс у моделі (або використовуйте
`ListState.previous(total)` / `ListState.next(total)` під час прямого
рендерингу в `Buffer`) і передавайте адаптер у
`f.render_widget(&list_view, f.size())` всередині `Model.view`.

### Асинхронні команди {#async-commands}

Запускайте відкладену роботу з `update`, повертаючи `Command.Async` із типом,
що реалізує `AppFuture<Msg>` (цикл середовища виконання кооперативно опитує
його через `poll_msg`), або `Command.Perform(fn)` для синхронної функції:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

Коли `poll_msg` повертає `Poll.Ready(msg)`, середовище виконання передає `msg`
назад у `Model.update`.

### Введення тексту {#text-input}

`TextInputState` забезпечує однорядкове редагування в стилі Emacs через
`handle_key(ke: KeyEvent) -> Bool`, а також `select_all()`, `copy()` і
`clear()`. Пересилайте події клавіатури з `handle_event`:

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

Як і `SelectableList`, `TextInput` реалізує `StatefulWidget` і рендериться
викликом `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
у `&mut Buffer`.

### Кольорові теми {#colour-themes}

`Theme` надає `Theme.dark()`, `Theme.light()` і
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Отримуйте семантичні стилі за назвою
ролі через `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; невідома назва повертає
`Style.new()`).

```verum
let theme = Theme.dark();          // або Theme.light()
// або вибір за кольором тла термінала, отриманим через OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Налаштування окремого віджета зміною Style обраної ролі
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Поля ролей `Theme` приватні в `core.term.style.theme`; налаштовуйте оформлення
окремих віджетів, змінюючи стиль із `theme.role(&name)` за допомогою методів
`Style` і `.patch(...)`.

### Див. також {#see-also}

- **[term](/uk/docs/stdlib/term)** — семишаровий TUI-фреймворк з усіма
  віджетами.
- **[Мова → асинхронність і конкурентність](/uk/docs/language/async-concurrency)**
  — футури, потоки та кооперативне планування, на яких побудовані
  `Command.Async` і `Subscription`.
