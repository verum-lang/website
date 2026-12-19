---
title: Eine einfache TUI mit der Elm-Schleife
description: Model / Update / View — ein interaktiver Zähler in 40 Zeilen.
locale: "de"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/de/docs/cookbook/tui"
---

# Eine minimale TUI {#a-minimal-tui}

Verums `term`-Modul folgt der Elm-Architektur: Ein **Model** hält den
Zustand, **update(msg)** liefert ein neues Model, **view** rendert das Model
als Frame.

### Das gesamte Programm {#the-whole-program}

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

        // `new()` nimmt keinen Text entgegen — `text(List<Line>)` ist der Builder-Schritt.
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // Terminaleingaben treffen über `handle_event` ein, nicht über eine
    // Subscription: `Subscription` trägt Timer und Streams
    // (`interval`, `every`, `once`, `sub_from_stream`, `sub_batch`) und
    // hat keine Event-Variante. Die Protokollmethode lautet
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`, und die
    // Rückgabe von `Maybe.None` bedeutet „nicht für mich“.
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

Ausführen:

```bash
$ verum run --release
```

Sie sehen:

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Drücken Sie **Hoch** / **Runter** (oder `+` / `-`), um den Zähler zu ändern,
**R** zum Zurücksetzen, **Q** / **Esc** zum Beenden.

### Die drei Teile {#the-three-pieces}

**1. Model + Message**. Der `Counter`-Record + die `Msg`-Varianten zählen
jeden möglichen Übergang auf.

**2. `update`**. Reine Funktion: alter Zustand + Nachricht → neuer Zustand +
`Command` (Seiteneffekt). `none()` = kein Seiteneffekt.
`Command.exit()` = App beenden.

**3. `view`**. Reine Funktion: Zustand → gezeichnetes `Frame`. Widgets werden
mithilfe des Untermoduls `layout` gestapelt und angeordnet.

**4. `subscriptions`**. Ereignisquellen, die auf Nachrichten abgebildet
werden. Die meisten TUIs abonnieren nur Tastenereignisse; Sie können auch
Timer (`interval(1.secs(), |_| Msg.Tick)`) oder Streams abonnieren.

### Widgets schichten {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // Kopfzeile
            Constraint.Fill,                // Hauptbereich
            LayoutConstraint.Length(1),     // Statuszeile
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### Scrollbare Liste {#scrollable-list}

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
    // ... subscriptions ...
}
```

### Asynchrone Commands {#async-commands}

Arbeit aus `update` anstoßen:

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

`task(async { … })` spawnt die asynchrone Arbeit; sobald sie abgeschlossen
ist, wird ihr Ergebnis als Nachricht zurück an `update` geliefert.

### Texteingabe {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// Jedes Ereignis, unverändert weitergeleitet. `handle_event` ist die
// Protokollmethode für Terminaleingaben; `subscriptions` trägt Timer und
// Streams und gibt EIN `Subscription` zurück, keine Liste.
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... self.input.buffer absenden ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### Farbthemes {#colour-themes}

```verum
let theme = Theme.dark();          // oder Theme.light()
// oder der vom Terminal gemeldeten Hintergrundfarbe folgen
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// Ein Theme ist ein Record aus Style-Feldern; `role` schlägt eines per Namen nach.
// Rollen: surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor. Ein unbekannter Name liefert Style.new().
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// Ein eigenes Theme ist ein Record-Literal — jede Rolle wird explizit benannt.
// Verum hat keine Kurzform für Record-Updates: Starten Sie von einem eingebauten
// Theme und binden Sie die Felder neu, die Sie ändern möchten.
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... die übrigen Rollen, jeweils aus `base` übernommen
};
```

### Siehe auch {#see-also}

- **[term](/de/docs/stdlib/term)** — 7-Schichten-TUI-Framework mit jedem
  Widget.
- **[Sprache → Async & Nebenläufigkeit](/de/docs/language/async-concurrency)**
  — worauf `Command.task` und `Subscription` aufbauen.
