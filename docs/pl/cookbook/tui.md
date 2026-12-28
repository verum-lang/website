---
title: Prosty interfejs TUI z pętlą Elm
description: "Model / update / view — interaktywny licznik z core.term."
locale: "pl"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/pl/docs/cookbook/tui"
---

# Minimalny TUI {#a-minimal-tui}

Moduł `core.term` w Verum realizuje architekturę Elm: **Model** przechowuje
stan, **`update(&mut self, msg)`** aktualizuje stan i zwraca `Command`,
a **`view(&self, frame)`** renderuje model do struktury `Frame`.

### Cały program {#the-whole-program}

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

Uruchomienie:

```bash
$ verum run --release
```

Zobaczysz:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Naciśnij **Up** / **Down** (lub `+` / `-`), aby zmienić licznik, **R**,
aby zresetować, oraz **Q** / **Esc** (lub **Ctrl+C**), aby wyjść. Użyj
`run_async(model).await`, gdy uruchamiasz TUI z asynchronicznego punktu
wejścia (`async`).

### Trzy elementy {#the-three-pieces}

**1. Model + `Msg`**. Rekord `Counter` oraz typ sumaryczny `Msg` wyliczają
każde przejście stanu. `Model` deklaruje `type Msg;`.

**2. `update`**. Przejście stanu: modyfikuje `self` i zwraca `Command<Msg>`
opisujące ewentualny efekt uboczny. `none()` zwraca `Command.Noop`; `quit()`
zwraca `Command.Quit`, aby czysto zakończyć program.

**3. `view`**. Czysta funkcja renderująca: stan → narysowany `Frame`.
Bezstanowe widżety renderują się przez `f.render_widget(&widget, area)`,
a obszary dzieli się za pomocą `core.term.layout`.

Zdarzenia wejściowe terminala (klawiatura, mysz, zmiana rozmiaru, wklejanie,
fokus) trafiają przez `handle_event(&self, event: Event) -> Maybe<Self.Msg>`.
Źródła czasowe oraz strumieniowe wykorzystują
`subscriptions(&self) -> Subscription<Self.Msg>` z
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(reeksportowanych z `core.term.app` jako `interval`, `every`, `once`,
`sub_from_stream` oraz `sub_batch`).

### Układanie widżetów warstwowo {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // nagłówek
            LayoutConstraint.Fill(1),       // treść główna
            LayoutConstraint.Length(1),     // pasek stanu
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Przewijana lista {#scrollable-list}

`SelectableList` implementuje `StatefulWidget`
(`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`) i
przyjmuje przekazany na własność `List<Line>`. Ponieważ wewnętrzny bufor
`Frame` jest prywatny, opakuj widżety stanowe w adapter `Widget`, którego
`render` otrzymuje `buf: &mut Buffer`, a następnie wywołaj
`f.render_widget(&adapter, area)`:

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

Śledź wybrany indeks w swoim modelu (lub steruj metodami
`ListState.previous(total)` / `ListState.next(total)` podczas bezpośredniego
renderowania do `Buffer`) i przekaż adapter do
`f.render_widget(&list_view, f.size())` wewnątrz `Model.view`.

### Polecenia asynchroniczne {#async-commands}

Uruchamiaj odroczoną pracę z `update`, zwracając `Command.Async` z typem
implementującym `AppFuture<Msg>` (odpytywanym kooperatywnie przez pętlę
środowiska uruchomieniowego za pomocą `poll_msg`), albo `Command.Perform(fn)`
dla synchronicznej funkcji odroczonej (thunk):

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

Gdy `poll_msg` rozwiąże się do `Poll.Ready(msg)`, środowisko uruchomieniowe
przekazuje `msg` z powrotem do `Model.update`.

### Wprowadzanie tekstu {#text-input}

`TextInputState` udostępnia jednowierszową edycję w stylu Emacs poprzez
`handle_key(ke: KeyEvent) -> Bool`, a także `select_all()`, `copy()` oraz
`clear()`. Przekazuj zdarzenia klawiszy z `handle_event`:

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

Podobnie jak `SelectableList`, `TextInput` implementuje `StatefulWidget` i
renderuje się wywołaniem
`TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
na przekazanym `&mut Buffer`.

### Motywy kolorystyczne {#colour-themes}

`Theme` udostępnia `Theme.dark()`, `Theme.light()` oraz
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Pobieraj semantyczne style po
nazwie roli za pomocą `theme.role(&name)` (`surface`, `surface_dim`,
`on_surface`, `primary`, `on_primary`, `secondary`, `on_secondary`, `error`,
`warning`, `success`, `info`, `border`, `border_focused`, `divider`, `text`,
`text_dim`, `text_muted`, `text_highlight`, `selection`, `cursor`; nieznane
nazwy zwracają `Style.new()`).

```verum
let theme = Theme.dark();          // albo Theme.light()
// albo dostosuj do koloru tła terminala zgłoszonego przez OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Dostosuj pojedyncze widżety, modyfikując lub nadpisując Style roli
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Pola ról w `Theme` są prywatne dla `core.term.style.theme`; dostosowuj
style poszczególnych widżetów, wywodząc je z `theme.role(&name)` za pomocą
konstruktorów `Style` oraz `.patch(...)`.

### Zobacz także {#see-also}

- **[term](/pl/docs/stdlib/term)** — 7-warstwowy framework TUI ze
  wszystkimi widżetami.
- **[Język → asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)**
  — futures, strumienie i kooperatywne szeregowanie, na których opierają
  się `Command.Async` oraz `Subscription`.
