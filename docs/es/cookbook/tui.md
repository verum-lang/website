---
title: "Una TUI sencilla con el bucle Elm"
description: "Model / update / view: un contador interactivo en 40 líneas."
locale: "es"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/es/docs/cookbook/tui"
---

# Una TUI minimalista {#a-minimal-tui}

El módulo `term` de Verum sigue la arquitectura Elm: un **Model** guarda el
estado, **update(msg)** devuelve un nuevo modelo y **view** renderiza el
modelo como un fotograma (`Frame`).

### El programa completo {#the-whole-program}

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

        // `new()` no toma texto — `text(List<Line>)` es el paso constructor.
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // La entrada de terminal llega mediante `handle_event`, no mediante una
    // suscripción: `Subscription` transporta temporizadores y flujos
    // (`interval`, `every`, `once`, `sub_from_stream`, `sub_batch`) y no
    // tiene variante de evento. El método del protocolo es
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`, y
    // devolver `Maybe.None` significa «no es para mí».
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

Ejecuta:

```bash
$ verum run --release
```

Verás:

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Pulsa **Arriba** / **Abajo** (o `+` / `-`) para cambiar el contador, **R**
para reiniciar y **Q** / **Esc** para salir.

### Las piezas principales {#the-three-pieces}

**1. Model + Message**. El registro `Counter` + las variantes de `Msg` enumeran
cada transición posible.

**2. `update`**. Función pura: estado anterior + mensaje → nuevo estado +
`Command` (efecto secundario). `none()` = sin efecto secundario.
`Command.exit()` = salir de la aplicación.

**3. `view`**. Función pura: estado → `Frame` dibujado. Los widgets se apilan
y distribuyen usando el submódulo `layout`.

**4. `subscriptions`**. Fuentes de eventos mapeadas a mensajes. La mayoría de
las TUI simplemente se suscriben a eventos de teclado; también puedes
suscribirte a temporizadores (`interval(1.secs(), |_| Msg.Tick)`) o flujos.

### Superposición y disposición de widgets {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // cabecera
            Constraint.Fill,          // cuerpo
            LayoutConstraint.Length(1),     // estado
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### Lista desplazable {#scrollable-list}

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

### Comandos asíncronos {#async-commands}

Lanza trabajo desde `update`:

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

`task(async { … })` lanza el trabajo asíncrono; cuando termina, su resultado se
entrega de vuelta a `update` como un mensaje.

### Entrada de texto {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// Cada evento se reenvía tal cual. `handle_event` es el método del protocolo
// para entrada de terminal; `subscriptions` transporta temporizadores y
// flujos y devuelve UNA `Subscription`, no una lista.
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... enviar self.input.buffer ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### Temas de color {#colour-themes}

```verum
let theme = Theme.dark();          // o Theme.light()
// o seguir el color de fondo informado por el terminal
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// Un tema es un registro de campos Style; `role` busca uno por nombre.
// Roles: surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor. Un nombre desconocido devuelve Style.new().
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// Un tema personalizado es un literal de registro — cada rol se nombra explícitamente.
// Verum no tiene abreviatura de actualización de registros: parte de un tema
// integrado y reasigna los campos que quieras cambiar.
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... los roles restantes, cada uno tomado de `base`
};
```

### Véase también {#see-also}

- **[term](/es/docs/stdlib/term)** — marco TUI de 7 capas con todos los
  widgets.
- **[Lenguaje → asincronía y concurrencia](/es/docs/language/async-concurrency)**
  — aquello sobre lo que componen `Command.task` y `Subscription`.
