---
title: "Простой TUI с циклом Elm"
description: "Model / update / view — интерактивный счётчик на core.term."
locale: "ru"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/ru/docs/cookbook/tui"
---

# Минимальный TUI {#a-minimal-tui}

Модуль `core.term` в Verum следует архитектуре Elm: **Model** хранит состояние,
**`update(&mut self, msg)`** обновляет состояние и возвращает `Command`, а
**`view(&self, frame)`** отрисовывает модель в `Frame`.

### Программа целиком {#the-whole-program}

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

Нажимайте **Вверх** / **Вниз** (или `+` / `-`), чтобы менять счётчик, **R** для
сброса и **Q** / **Esc** (или **Ctrl+C**) для выхода. Для запуска TUI из
асинхронной точки входа используйте `run_async(model).await`.

### Три составляющие {#the-three-pieces}

**1. Model + `Msg`**. Запись `Counter` и тип-сумма `Msg` перечисляют все
возможные переходы состояния. Протокол `Model` объявляет `type Msg;`.

**2. `update`**. Переход состояния: изменяет `self` и возвращает `Command<Msg>`,
описывающую побочный эффект. `none()` возвращает `Command.Noop`; `quit()`
возвращает `Command.Quit` для корректного завершения.

**3. `view`**. Чистая функция отрисовки: состояние → кадр `Frame`. Виджеты без
состояния рисуются через `f.render_widget(&widget, area)`, а области экрана
разделяются с помощью `core.term.layout`.

Ввод терминала (клавиатура, мышь, изменение размера, вставка, фокус) поступает
в `handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Источники по таймеру
и потокам подключаются через `subscriptions(&self) -> Subscription<Self.Msg>` с
помощью `core.term.app.subscription.{interval, every, once, from_stream, batch}`
(реэкспортируемых из `core.term.app` как `interval`, `every`, `once`,
`sub_from_stream` и `sub_batch`).

### Компоновка виджетов {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // заголовок
            LayoutConstraint.Fill(1),       // основная часть
            LayoutConstraint.Length(1),     // строка состояния
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Прокручиваемый список {#scrollable-list}

`SelectableList` реализует `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
и принимает владеемый `List<Line>`. Поскольку внутренний буфер `Frame` приватен,
оберните виджет с состоянием в адаптер `Widget`, чей метод `render` получает
`buf: &mut Buffer`, и вызовите `f.render_widget(&adapter, area)`:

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

Храните выбранный индекс в модели (либо используйте `ListState.previous(total)` /
`ListState.next(total)` при прямой отрисовке в `Buffer`) и передавайте адаптер
в `f.render_widget(&list_view, f.size())` внутри `Model.view`.

### Асинхронные команды {#async-commands}

Запускайте отложенную работу из `update`, возвращая `Command.Async` с типом,
реализующим `AppFuture<Msg>` (цикл среды выполнения кооперативно опрашивает его
через `poll_msg`), или `Command.Perform(fn)` для синхронной функции:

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

Когда `poll_msg` возвращает `Poll.Ready(msg)`, среда выполнения доставляет
`msg` обратно в `Model.update`.

### Ввод текста {#text-input}

`TextInputState` предоставляет однострочное редактирование в стиле Emacs через
`handle_key(ke: KeyEvent) -> Bool`, а также методы `select_all()`, `copy()` и
`clear()`. Передавайте клавиатурные события из `handle_event`:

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

Как и `SelectableList`, виджет `TextInput` реализует `StatefulWidget` и
отрисовывается вызовом `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
в `&mut Buffer`.

### Цветовые темы {#colour-themes}

`Theme` предоставляет `Theme.dark()`, `Theme.light()` и
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Получайте семантические стили по
имени роли через `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; неизвестное имя
возвращает `Style.new()`).

```verum
let theme = Theme.dark();          // или Theme.light()
// или выбор по цвету фона терминала, полученному через OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Настройка отдельного виджета изменением Style выбранной роли
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Поля ролей `Theme` приватны в `core.term.style.theme`; настраивайте оформление
отдельных виджетов, изменяя стиль из `theme.role(&name)` с помощью методов
`Style` и `.patch(...)`.

### Смотрите также {#see-also}

- **[term](/ru/docs/stdlib/term)** — семиуровневый TUI-фреймворк со всеми
  виджетами.
- **[Язык → асинхронность и конкурентность](/ru/docs/language/async-concurrency)**
  — футуры, потоки и кооперативное планирование, на которых основаны
  `Command.Async` и `Subscription`.
