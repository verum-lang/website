---
sidebar_position: 1
title: Licznik
description: „Hello world” architektury TEA — interaktywny licznik zwiększający i zmniejszający wartość.
locale: "pl"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "349d0b996d3e499c"
slug: "/pl/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Szczegółowy przykład wykorzystujący core.term.app i core.term.widget; core-tests/term/app/command ma status stable, a 18 z 19 zestawów widżetów przechodzi w interpreterze, podczas gdy wykonywanie pętli zdarzeń na żywym TTY wymaga osobnej walidacji."
---

# Licznik {#counter}

## Szybki start {#quick-start}

Zweryfikuj czyste przejścia stanu licznika oraz renderowanie `Block` + `Paragraph` w trybie headless do `Buffer` bez wymagania żywego TTY:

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

## Pełny program interaktywny {#full-interactive-program}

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

## Na co zwrócić uwagę {#what-to-notice}

* **`run(model)`** stanowi kompletną sekwencję startową — obejmuje inicjalizację
  terminala, pętlę renderowania/poleceń/zdarzeń z budżetem klatki 16 ms, wywołanie `on_quit()` oraz
  przywrócenie stanu terminala przy wyjściu.
* **`update` jest czyste.** Aktualizacja pola i zwrócenie `none()` sprawia, że każde
  przejście stanu można testować w izolacji.
* **Zarówno `Esc`, jak i `q` zamykają aplikację**, ponieważ `handle_event` mapuje je na `Msg.Quit`,
  który zwraca `quit()` (`Command.Quit`) i zamyka program w uporządkowany sposób. Kombinacja `Ctrl+C` jest
  dodatkowo przechwytywana bezwarunkowo przez środowisko uruchomieniowe.
* **Odporność na zmianę rozmiaru.** Funkcja `view` odczytuje `f.size()` w każdej klatce; zmiana rozmiaru terminala
  automatycznie ponownie wyśrodkowuje wiersz podpowiedzi.

## Dodawanie trwałości stanu {#adding-persistence}

Użyj `core.io.file.{read_to_string, write}`, aby wczytać zapisany stan licznika w `init`
(przez `Command.Async` z `AppFuture<Msg>`) i zapisać go z powrotem w `on_quit`:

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

// Inside implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Dodaj `Loaded(Int)` do `Msg` i przypisz `self.count = n` w `update`.
