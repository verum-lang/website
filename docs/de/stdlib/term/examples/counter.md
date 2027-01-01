---
sidebar_position: 1
title: Zähler
description: "Das „Hello World“ von TEA — ein interaktiver hochzählender Zähler."
locale: "de"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "349d0b996d3e499c"
slug: "/de/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Praxisbeispiel mit core.term.app und core.term.widget; core-tests/term/app/command ist stable und 18 von 19 Widget-Suiten bestehen unter dem Interpreter, während die Ausführung der Live-TTY-Ereignisschleife eine gesonderte Validierung erfordert."
---

# Zähler {#counter}

## Schnellstart {#quick-start}

Prüfen Sie die reinen Zustandsübergänge des Zählers sowie das Headless-Rendering von `Block` + `Paragraph` in einen `Buffer`, ohne ein Live-TTY zu benötigen:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.widget.block.{Alignment, Block, Borders, BorderType};
mount core.term.widget.paragraph.{Line, Paragraph};
mount core.term.widget.protocol.Widget;

type CounterState is { count: Int };
type StepMsg is Increment | Decrement | Reset;

implement CounterState {
    fn apply(&mut self, msg: StepMsg) {
        match msg {
            StepMsg.Increment => { self.count = self.count + 1; }
            StepMsg.Decrement => { self.count = self.count - 1; }
            StepMsg.Reset     => { self.count = 0; }
        }
    }
}

fn main() {
    let mut state = CounterState { count: 0 };
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Decrement);
    assert_eq(state.count, 1);

    let area = Rect.new(0, 0, 40, 5);
    let mut buf = Buffer.new(40, 5);
    let block = Block.new()
        .title(f" Counter: {state.count} ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded);
    block.render(area, &mut buf);
    let hint = Paragraph.new()
        .text([Line.raw("up/down/r/q")])
        .alignment(Alignment.Center);
    hint.render(block.inner(area), &mut buf);
    assert_eq(buf.width(), 40);
    print(f"counter headless ok: count={state.count}\n");
}
```

## Vollständiges interaktives Programm {#full-interactive-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## Worauf zu achten ist {#what-to-notice}

* **`run(model)`** umfasst die gesamte Startsequenz — Terminal-Initialisierung,
  die Render-/Command-/Event-Schleife mit einem 16-ms-Frame-Budget, `on_quit()`
  und die Wiederherstellung des Terminals beim Beenden.
* **`update` ist rein.** Das Aktualisieren eines Felds und die Rückgabe von
  `none()` halten jeden Übergang isoliert testbar.
* **`Esc` und `q` beenden beide das Programm**, da `handle_event` sie auf
  `Msg.Quit` abbildet, was `quit()` (`Command.Quit`) zurückgibt und sauber
  aufräumt. `Ctrl+C` wird außerdem bedingungslos von der Laufzeit abgefangen.
* **Größenänderungs-sicher.** `view` liest bei jedem Frame `f.size()`; beim
  Ändern der Terminalgröße wird die Hinweiszeile automatisch neu zentriert.

## Persistenz hinzufügen {#adding-persistence}

Verwenden Sie `core.io.file.{read_to_string, write}`, um den gespeicherten
Zählerstand in `init` (über `Command.Async` mit einer `AppFuture<Msg>`) zu
laden und in `on_quit` zurückzuschreiben:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// Innerhalb von implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Fügen Sie `Loaded(Int)` zu `Msg` hinzu und weisen Sie `self.count = n` in
`update` zu.
