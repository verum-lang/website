---
title: "Una TUI sencilla con el bucle Elm"
description: "Model / update / view: un contador interactivo con core.term."
locale: "es"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/es/docs/cookbook/tui"
---

# Una TUI mínima {#a-minimal-tui}

El módulo `core.term` de Verum sigue la arquitectura Elm: un **Model** mantiene
el estado, **`update(&mut self, msg)`** actualiza el estado y devuelve un
`Command`, y **`view(&self, frame)`** dibuja el modelo en un `Frame`.

### El programa completo {#the-whole-program}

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

Ejecución:

```bash
$ verum run --release
```

Verás:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Pulsa **Arriba** / **Abajo** (o `+` / `-`) para cambiar el contador, **R** para
reiniciar y **Q** / **Esc** (o **Ctrl+C**) para salir. Usa
`run_async(model).await` cuando ejecutes una TUI desde un punto de entrada
`async`.

### Las tres piezas {#the-three-pieces}

**1. Model + `Msg`**. El registro `Counter` y el tipo suma `Msg` enumeran cada
transición de estado. `Model` declara `type Msg;`.

**2. `update`**. Transición de estado: modifica `self` y devuelve un
`Command<Msg>` que describe cualquier efecto secundario. `none()` devuelve
`Command.Noop`; `quit()` devuelve `Command.Quit` para salir limpiamente.

**3. `view`**. Función pura de dibujo: estado → `Frame` dibujado. Los widgets
sin estado se renderizan con `f.render_widget(&widget, area)`, y las áreas se
particionan con `core.term.layout`.

La entrada del terminal (teclado, ratón, cambio de tamaño, pegado, foco) llega
a través de `handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Las fuentes
temporizadas y de flujos usan `subscriptions(&self) -> Subscription<Self.Msg>`
con `core.term.app.subscription.{interval, every, once, from_stream, batch}`
(reexportados desde `core.term.app` como `interval`, `every`, `once`,
`sub_from_stream` y `sub_batch`).

### Composición de widgets por capas {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // cabecera
            LayoutConstraint.Fill(1),       // cuerpo
            LayoutConstraint.Length(1),     // estado
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Lista desplazable {#scrollable-list}

`SelectableList` implementa `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
y recibe una `List<Line>` por valor. Como el búfer interno de `Frame` es
privado, envuelve los widgets con estado en un adaptador `Widget` cuyo `render`
recibe `buf: &mut Buffer`, y luego llama a `f.render_widget(&adapter, area)`:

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

Mantén el índice seleccionado en tu modelo (o usa `ListState.previous(total)` /
`ListState.next(total)` cuando renderices directamente sobre un `Buffer`) y
pasa el adaptador a `f.render_widget(&list_view, f.size())` dentro de
`Model.view`.

### Comandos asíncronos {#async-commands}

Dispara trabajo diferido desde `update` devolviendo `Command.Async` con un tipo
que implemente `AppFuture<Msg>` (sondeado cooperativamente por el bucle de
ejecución mediante `poll_msg`), o `Command.Perform(fn)` para una función
síncrona:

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

Cuando `poll_msg` devuelve `Poll.Ready(msg)`, el entorno de ejecución reenvía
`msg` a `Model.update`.

### Entrada de texto {#text-input}

`TextInputState` ofrece edición de una sola línea al estilo Emacs mediante
`handle_key(ke: KeyEvent) -> Bool`, además de `select_all()`, `copy()` y
`clear()`. Reenvía los eventos de teclado desde `handle_event`:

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

Al igual que `SelectableList`, `TextInput` implementa `StatefulWidget` y se
renderiza con `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
sobre un `&mut Buffer`.

### Temas de color {#colour-themes}

`Theme` ofrece `Theme.dark()`, `Theme.light()` y
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Consulta estilos semánticos por
nombre de rol con `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; un nombre desconocido
devuelve `Style.new()`).

```verum
let theme = Theme.dark();          // o Theme.light()
// o seguir el color de fondo del terminal reportado vía OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Personaliza widgets individuales aplicando cambios sobre el Style de un rol
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Los campos de rol de `Theme` son privados en `core.term.style.theme`;
personaliza el aspecto por widget partiendo de `theme.role(&name)` con los
constructores de `Style` y `.patch(...)`.

### Véase también {#see-also}

- **[term](/es/docs/stdlib/term)** — framework TUI de 7 capas con todos los
  widgets.
- **[Lenguaje → asincronía y concurrencia](/es/docs/language/async-concurrency)**
  — futuros, flujos y planificación cooperativa sobre los que se apoyan
  `Command.Async` y `Subscription`.
