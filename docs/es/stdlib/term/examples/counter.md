---
sidebar_position: 1
title: Contador
description: "El «hola mundo» de TEA — un contador interactivo incremental."
locale: "es"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/es/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Ejemplo guiado con core.term.app y core.term.widget; core-tests/term/app/command es stable y 18 de 19 suites de widgets pasan bajo el intérprete, mientras que la ejecución del bucle de eventos en un TTY real requiere validación por separado."
---

# Contador {#counter}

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

## Qué destacar {#what-to-notice}

* **`run(model)`** es toda la secuencia de arranque: inicialización del
  terminal, bucle de renderizado/comandos/eventos con presupuesto de fotograma
  de 16 ms, `on_quit()` y restauración del terminal al salir.
* **`update` es puro.** Actualizar un campo y devolver `none()` mantiene cada
  transición comprobable de forma aislada.
* **Tanto `Esc` como `q` salen** porque `handle_event` los traduce a
  `Msg.Quit`, que devuelve `quit()` (`Command.Quit`) y cierra limpiamente. El
  entorno de ejecución también intercepta `Ctrl+C` de forma incondicional.
* **Seguro ante redimensionado.** `view` lee `f.size()` en cada fotograma; al
  cambiar el tamaño del terminal, la línea de ayuda se vuelve a centrar
  automáticamente.

## Añadir persistencia {#adding-persistence}

Usa `core.io.file.{read_to_string, write}` para cargar el valor guardado en
`init` (mediante `Command.Async` con un `AppFuture<Msg>`) y volverlo a escribir
en `on_quit`:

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

// Dentro de implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Añade `Loaded(Int)` a `Msg` y asigna `self.count = n` en `update`.
