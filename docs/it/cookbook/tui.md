---
title: Una semplice TUI con il ciclo Elm
description: "Model / update / view — un contatore interattivo con core.term."
locale: "it"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/it/docs/cookbook/tui"
---

# Una TUI minimale {#a-minimal-tui}

Il modulo `core.term` di Verum segue l'architettura Elm: un **Model** mantiene
lo stato, **`update(&mut self, msg)`** aggiorna lo stato e restituisce un
`Command`, e **`view(&self, frame)`** disegna il modello in un `Frame`.

### Il programma completo {#the-whole-program}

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

Esegui:

```bash
$ verum run --release
```

Vedrai:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Premi **Su** / **Giù** (oppure `+` / `-`) per modificare il contatore, **R**
per azzerare, **Q** / **Esc** (oppure **Ctrl+C**) per uscire. Usa
`run_async(model).await` quando avvii una TUI da un punto di ingresso `async`.

### I tre componenti {#the-three-pieces}

**1. Model + `Msg`**. Il record `Counter` e il tipo somma `Msg` enumerano ogni
transizione di stato. `Model` dichiara `type Msg;`.

**2. `update`**. Transizione di stato: muta `self` e restituisce un
`Command<Msg>` che descrive qualsiasi effetto collaterale. `none()` restituisce
`Command.Noop`; `quit()` restituisce `Command.Quit` per uscire in modo pulito.

**3. `view`**. Funzione di rendering pura: stato → `Frame` disegnato. I widget
senza stato vengono renderizzati tramite `f.render_widget(&widget, area)`, e le
aree vengono partizionate con `core.term.layout`.

L'input da terminale (tastiera, mouse, ridimensionamento, incolla, focus) arriva
tramite `handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Le sorgenti
basate sul tempo e sugli stream usano
`subscriptions(&self) -> Subscription<Self.Msg>` con
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(riesportati da `core.term.app` come `interval`, `every`, `once`,
`sub_from_stream` e `sub_batch`).

### Disporre i widget a livelli {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // intestazione
            LayoutConstraint.Fill(1),       // corpo
            LayoutConstraint.Length(1),     // stato
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Lista scorrevole {#scrollable-list}

`SelectableList` implementa `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
e riceve una `List<Line>` posseduta. Poiché il buffer interno di `Frame` è
privato, avvolgi i widget con stato in un adattatore `Widget` il cui metodo
`render` riceve `buf: &mut Buffer`, poi chiama `f.render_widget(&adapter, area)`:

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

Tieni traccia dell'indice selezionato nel tuo modello (oppure pilota
`ListState.previous(total)` / `ListState.next(total)` quando disegni direttamente
su un `Buffer`) e passa l'adattatore a `f.render_widget(&list_view, f.size())`
dentro `Model.view`.

### Comandi asincroni {#async-commands}

Avvia lavoro differito da `update` restituendo `Command.Async` con un tipo che
implementa `AppFuture<Msg>` (interrogato cooperativamente dal ciclo di runtime
tramite `poll_msg`), oppure `Command.Perform(fn)` per una funzione sincrona senza
argomenti:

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

Quando `poll_msg` si risolve in `Poll.Ready(msg)`, il runtime instrada `msg` di
nuovo verso `Model.update`.

### Input di testo {#text-input}

`TextInputState` offre modifica su singola riga in stile Emacs tramite
`handle_key(ke: KeyEvent) -> Bool`, oltre a `select_all()`, `copy()` e
`clear()`. Inoltra gli eventi da tastiera da `handle_event`:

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

Come `SelectableList`, `TextInput` implementa `StatefulWidget` e si disegna con
`TextInput.new().placeholder("type a name").render(area, buf, &mut state)` su un
`&mut Buffer`.

### Temi di colore {#colour-themes}

`Theme` fornisce `Theme.dark()`, `Theme.light()` e
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Interroga gli stili semantici per
nome di ruolo tramite `theme.role(&name)` (`surface`, `surface_dim`,
`on_surface`, `primary`, `on_primary`, `secondary`, `on_secondary`, `error`,
`warning`, `success`, `info`, `border`, `border_focused`, `divider`, `text`,
`text_dim`, `text_muted`, `text_highlight`, `selection`, `cursor`; nomi
sconosciuti producono `Style.new()`).

```verum
let theme = Theme.dark();          // oppure Theme.light()
// oppure segui un colore di sfondo del terminale riportato tramite OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Personalizza i singoli widget modificando o sovrascrivendo lo Style di un ruolo
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

I campi dei ruoli di `Theme` sono privati a `core.term.style.theme`;
personalizza gli stili per singolo widget derivando da `theme.role(&name)` con i
builder di `Style` e `.patch(...)`.

### Vedi anche {#see-also}

- **[term](/it/docs/stdlib/term)** — framework TUI a 7 livelli con tutti i
  widget.
- **[Linguaggio → Asincronia e concorrenza](/it/docs/language/async-concurrency)**
  — future, stream e scheduling cooperativo su cui si basano `Command.Async` e
  `Subscription`.
