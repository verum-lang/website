---
title: Eine einfache TUI mit der Elm-Schleife
description: "Model / Update / View — ein interaktiver Zähler mit core.term."
locale: "de"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/de/docs/cookbook/tui"
---

# Eine minimale TUI {#a-minimal-tui}

Verums Modul `core.term` folgt der Elm-Architektur: Ein **Model** hält den
Zustand, **`update(&mut self, msg)`** aktualisiert den Zustand und gibt ein
`Command` zurück, und **`view(&self, frame)`** zeichnet das Modell in einen
`Frame`.

### Das gesamte Programm {#the-whole-program}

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

Ausführen:

```bash
$ verum run --release
```

Ausgabe:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Drücken Sie **Up** / **Down** (oder `+` / `-`), um den Zähler zu ändern, **R**
zum Zurücksetzen und **Q** / **Esc** (oder **Ctrl+C**) zum Beenden. Verwenden
Sie `run_async(model).await`, wenn Sie eine TUI aus einem `async`-Einstiegspunkt
heraus betreiben.

### Die drei Teile {#the-three-pieces}

**1. Model + `Msg`**. Der Record `Counter` und der Summentyp `Msg` beschreiben
jeden möglichen Zustandsübergang. `Model` deklariert `type Msg;`.

**2. `update`**. Zustandsübergang: verändert `self` und liefert ein
`Command<Msg>`, das eventuelle Nebeneffekte beschreibt. `none()` liefert
`Command.Noop`; `quit()` liefert `Command.Quit` für ein sauberes Beenden.

**3. `view`**. Reine Zeichenfunktion: Zustand → gezeichneter `Frame`.
Zustandslose Widgets werden über `f.render_widget(&widget, area)` gerendert,
und Bereiche werden mit `core.term.layout` aufgeteilt.

Terminaleingaben (Tastatur, Maus, Größenänderung, Einfügen, Fokus) treffen über
`handle_event(&self, event: Event) -> Maybe<Self.Msg>` ein. Zeit- und
Stream-basierte Quellen nutzen `subscriptions(&self) -> Subscription<Self.Msg>`
mit `core.term.app.subscription.{interval, every, once, from_stream, batch}`
(in `core.term.app` re-exportiert als `interval`, `every`, `once`,
`sub_from_stream` und `sub_batch`).

### Widgets schichten {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // Kopfzeile
            LayoutConstraint.Fill(1),       // Hauptbereich
            LayoutConstraint.Length(1),     // Statuszeile
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Scrollbare Liste {#scrollable-list}

`SelectableList` implementiert `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
und übernimmt eine eigene `List<Line>`. Da der interne Puffer von `Frame`
privat ist, kapseln Sie zustandsbehaftete Widgets in einem `Widget`-Adapter,
dessen `render`-Methode `buf: &mut Buffer` erhält, und rufen dann
`f.render_widget(&adapter, area)` auf:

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

Führen Sie den ausgewählten Index im Modell mit (oder nutzen Sie
`ListState.previous(total)` / `ListState.next(total)` beim direkten Zeichnen
in einen `Buffer`) und übergeben Sie den Adapter in `Model.view` an
`f.render_widget(&list_view, f.size())`.

### Asynchrone Commands {#async-commands}

Lösen Sie verzögerte Arbeit aus `update` aus, indem Sie `Command.Async` mit
einem Typ zurückgeben, der `AppFuture<Msg>` implementiert (kooperativ von der
Laufzeitschleife über `poll_msg` abgefragt), oder `Command.Perform(fn)` für
einen synchronen Thunk:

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

Sobald `poll_msg` den Wert `Poll.Ready(msg)` liefert, leitet die Laufzeit
`msg` zurück an `Model.update`.

### Texteingabe {#text-input}

`TextInputState` bietet einzeiliges Bearbeiten im Emacs-Stil über
`handle_key(ke: KeyEvent) -> Bool` sowie `select_all()`, `copy()` und
`clear()`. Leiten Sie Tastaturereignisse aus `handle_event` weiter:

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

Wie `SelectableList` implementiert `TextInput` das Protokoll `StatefulWidget`
und rendert über `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
in einen `&mut Buffer`.

### Farbthemes {#colour-themes}

`Theme` stellt `Theme.dark()`, `Theme.light()` und
`Theme.auto_detect(bg_color: Maybe<Rgb>)` bereit. Fragen Sie semantische Stile
über `theme.role(&name)` ab (`surface`, `surface_dim`, `on_surface`, `primary`,
`on_primary`, `secondary`, `on_secondary`, `error`, `warning`, `success`,
`info`, `border`, `border_focused`, `divider`, `text`, `text_dim`, `text_muted`,
`text_highlight`, `selection`, `cursor`; unbekannte Namen liefern `Style.new()`).

```verum
let theme = Theme.dark();          // oder Theme.light()
// oder einer per OSC 11 gemeldeten Terminal-Hintergrundfarbe folgen
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Einzelne Widgets durch Patchen oder Überschreiben eines Rollen-Stils anpassen
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Die Rollenfelder von `Theme` sind privat innerhalb von `core.term.style.theme`;
passen Sie Widget-Stile an, indem Sie von `theme.role(&name)` mit
`Style`-Buildern und `.patch(...)` ableiten.

### Siehe auch {#see-also}

- **[term](/de/docs/stdlib/term)** — 7-Schichten-TUI-Framework mit jedem
  Widget.
- **[Sprache → Async & Nebenläufigkeit](/de/docs/language/async-concurrency)**
  — Futures, Streams und kooperative Ablaufplanung, auf denen `Command.Async`
  und `Subscription` aufbauen.
