---
sidebar_position: 1
title: Contatore
description: "L'«hello world» di TEA: un contatore interattivo con incremento."
locale: "it"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/it/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Esempio guidato con core.term.app e core.term.widget; core-tests/term/app/command è stable e 18 suite di widget su 19 passano sotto l'interprete, mentre l'esecuzione del ciclo degli eventi su TTY reale richiede una validazione separata."
---

# Contatore {#counter}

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

## Cosa notare {#what-to-notice}

* **`run(model)`** è l'intera sequenza di avvio — l'inizializzazione del terminale,
  il ciclo di rendering/comandi/eventi con budget di frame di 16 ms, `on_quit()` e il
  ripristino del terminale all'uscita sono tutti inclusi.
* **`update` è puro.** Aggiornare un campo e restituire `none()` mantiene ogni
  transizione testabile in isolamento.
* **Sia `Esc` sia `q` chiudono l'app** perché `handle_event` li mappa su `Msg.Quit`,
  che restituisce `quit()` (`Command.Quit`) e termina in modo pulito. Anche `Ctrl+C` viene
  intercettato incondizionatamente dal runtime.
* **Sicuro al ridimensionamento.** `view` legge `f.size()` a ogni frame; ridimensionare il terminale
  ricentra automaticamente la riga dei suggerimenti.

## Aggiungere la persistenza {#adding-persistence}

Usa `core.io.file.{read_to_string, write}` per caricare il conteggio salvato in `init`
(tramite `Command.Async` con un `AppFuture<Msg>`) e riscriverlo in `on_quit`:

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

// Dentro implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Aggiungi `Loaded(Int)` a `Msg` e assegna `self.count = n` in `update`.
