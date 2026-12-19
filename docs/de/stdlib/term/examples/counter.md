---
sidebar_position: 1
title: Zähler
description: "Das „Hello World“ von TEA — ein hochzählender Zähler in 40 Zeilen."
locale: "de"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/de/docs/stdlib/term/examples/counter"
---

# Zähler {#counter}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.count = self.count + 1; none() }
            Decrement => { self.count = self.count - 1; none() }
            Reset     => { self.count = 0;               none() }
            Quit      => quit(),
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

        block.render(area, f.buffer);
        hint.render(block.inner(area), f.buffer);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up    | KeyCode.Char('+') => Some(Msg.Increment),
                KeyCode.Down  | KeyCode.Char('-') => Some(Msg.Decrement),
                KeyCode.Char('r')                 => Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { count: 0 })
}
```

## Worauf zu achten ist {#what-to-notice}

* **`run(model)`** ist die gesamte Startsequenz — Terminal-Initialisierung,
  Event-Loop, Async-Laufzeit und Wiederherstellung beim Beenden sind alle
  enthalten.
* **`update` ist rein (pure).** Das Inkrementieren eines Feldes und die
  Rückgabe von `none()` hält jeden Zustandsübergang isoliert testbar.
* **`Esc` und `q` beenden beide das Programm**, da `handle_event` die
  Nachricht `Quit` zurückgibt, die auf `quit()` abgebildet wird und sauber
  abbaut.
* **Sicher bei Größenänderungen.** `view` liest bei jedem Frame `f.size()`;
  eine Größenänderung des Terminals hat keine unerwünschten Nebeneffekte,
  außer dass die Hinweiszeile neu zentriert wird.

## Persistenz hinzufügen {#adding-persistence}

```verum
fn init(&self) -> Command<Msg> {
    perform(|| match fs.read_text("counter.txt") {
        Ok(t) => Msg.Loaded(t.parse<Int>().unwrap_or(0)),
        Err(_) => Msg.Loaded(0),
    })
}

fn on_quit(&mut self) {
    let _ = fs.write_text("counter.txt", &f"{self.count}");
}
```

Fügen Sie `Loaded(Int)` zu `Msg` hinzu und behandeln Sie es in `update`.
