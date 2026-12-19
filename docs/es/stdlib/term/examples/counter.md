---
sidebar_position: 1
title: Contador
description: El «hola mundo» de TEA — un contador incremental en 40 líneas.
locale: "es"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/es/docs/stdlib/term/examples/counter"
---

# Contador {#counter}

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

## Qué observar {#what-to-notice}

* **`run(model)`** es toda la secuencia de arranque: inicialización del terminal, bucle de eventos,
  runtime asíncrono y restauración al salir están todos incluidos.
* **`update` es puro.** Incrementar un campo y devolver `none()`
  mantiene cada transición comprobable de forma aislada.
* **`Esc`/`q` ambos salen** porque `handle_event` devuelve `Quit`, que se asigna
  a `quit()` y realiza el cierre de forma ordenada.
* **Seguro ante cambios de tamaño.** `view` lee `f.size()` en cada fotograma; redimensionar el terminal
  no produce ningún efecto indeseado más allá de volver a centrar la línea de ayuda.

## Cómo añadir persistencia {#adding-persistence}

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

Añada `Loaded(Int)` a `Msg` y gestiónelo en `update`.
