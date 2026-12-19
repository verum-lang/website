---
sidebar_position: 1
title: Descripción general
description: El marco TUI de Verum — siete capas desde el terminal en bruto hasta el tiempo de ejecución de aplicaciones.
locale: "es"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/es/docs/stdlib/term/overview"
---

# `core.term` — Marco de terminal / TUI {#core-term-terminal-tui-framework}

El marco TUI de Verum es una pila de siete capas. Cada capa es autocontenida:
utilice el modo en bruto para un shell, el motor de renderizado para una salida
por script o el marco completo de aplicaciones para una aplicación interactiva.

```mermaid
flowchart TB
    L6["Capa 6 — Marco de aplicaciones<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Capa 5 — Biblioteca de widgets<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["Capa 4 — Motor de disposición<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Capa 3 — Motor de renderizado<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Capa 2 — Estilo y color<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Capa 1 — Sistema de eventos<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Capa 0 — E/S de terminal en bruto<br/>termios · secuencias de escape · capacidades"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Qué lo hace apto para producción {#what-makes-it-production-grade}

| Área | `core.term` de Verum |
|---|---|
| **Asincronía** | De primera clase: `Command.Async(Future)` llega directamente al tiempo de ejecución mediante `core.async`. Las suscripciones se ejecutan como tareas independientes. |
| **Cancelación** | Cada tarea generada observa un `CancellationToken`; la limpieza al ejecutar `Quit` es automática. |
| **Unicode** | Cursor y ancho por clústeres de grafemas (aproximación de UAX #29 + UTS #51): los emojis ZWJ, los tonos de piel y las banderas se renderizan correctamente. |
| **Disposición** | CSS Flexbox Nivel 1 (`flex-grow`/`shrink`/`basis`) y CSS Grid Nivel 1, no solo `Constraint`. |
| **Estilo** | Reducción de escala cromática adaptativa y perceptual en CIELAB; TrueColor → 256 → 16 sin deriva perceptible. |
| **Gráficos** | Kitty, Sixel, iTerm2 y respaldo Braille, detectados automáticamente desde `TermCapabilities`. |
| **Renderizado diferencial** | Doble búfer, omisión rápida por fila, minimización de movimiento del cursor y salida sincronizada (Modo 2026). |
| **Ratón / pegado / foco** | Ratón extendido SGR, pegado entre corchetes (Modo 2004) y eventos de foco (Modo 1004). |
| **Portapapeles** | Lectura y escritura OSC 52, integradas en `raw.clipboard`. |
| **Accesibilidad** | Zonas semánticas OSC 133 (Prompt / CommandInput / CommandOutput / CommandEnd / regiones Live). |

## Inicio rápido {#quick-start}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is {
    counter: Int,
};

type Msg is Increment | Decrement;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.counter = self.counter + 1; none() }
            Decrement => { self.counter = self.counter - 1; none() }
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up   => Some(Increment),
                KeyCode.Down => Some(Decrement),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { counter: 0 })
}
```

## Mapa de lectura {#reading-map}

* **Conceptos** — [arquitectura](./concepts/architecture.md), [patrón Elm](./concepts/elm-pattern.md), [bucle de eventos](./concepts/event-loop.md), [renderizado](./concepts/rendering.md), [disposición](./concepts/layout-system.md).
* **Widgets** — [índice de todos los widgets integrados](./widgets/overview.md) con ejemplos mínimos.
* **Guías** — [comandos asíncronos y suscripciones](./guides/async-commands.md), [estilos y temas](./guides/styling-theming.md), [recetas de disposición](./guides/layout-guide.md).
* **Ejemplos** — [contador](./examples/counter.md), [aplicación de tareas](./examples/todo-app.md), [panel de control](./examples/dashboard.md).
* **Referencia** — la superficie completa de la API organizada por capas en la [sección de referencia](./reference/api-widgets.md).
* **Comparativas** — [cómo se compara `core.term` frente a Ratatui, Textual, Ink y Bubble Tea](./comparisons.md).
