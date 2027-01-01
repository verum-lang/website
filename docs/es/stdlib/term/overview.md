---
sidebar_position: 1
title: Descripción general
description: El marco TUI de Verum — siete capas desde el terminal en bruto hasta el tiempo de ejecución de aplicaciones.
locale: "es"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/es/docs/stdlib/term/overview"
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core-tests/term: raw/capabilities y app/accessibility son complete, app/command es stable, y raw/{clipboard, escape, mod}, todos los submódulos de style/*, todos los submódulos de event/* (keys, mouse, parser, source, stream, types), todos los submódulos de layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} y las suites de widgets (incluyendo cobertura parcial de widget/canvas) cuentan con cobertura partial; render/{diff, graphics} permanecen unverified."
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

El framework TUI de Verum es una pila de siete capas. Cada capa es autónoma:
usa el modo sin procesar para un shell, el motor de renderizado para salida por
scripts o el framework completo para una aplicación interactiva.

```mermaid
flowchart TB
    L6["Capa 6 — Framework de aplicación<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Capa 5 — Biblioteca de widgets<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Capa 4 — Motor de disposición<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Capa 3 — Motor de renderizado<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Capa 2 — Estilo y color<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Capa 1 — Sistema de eventos<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Capa 0 — E/S de terminal en bruto<br/>termios / WinCon · secuencias de escape · capacidades"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Qué lo hace apto para producción {#what-makes-it-production-grade}

| Área | Verum `core.term` |
|---|---|
| **Asincronía** | `Command.Async(Heap<dyn AppFuture<Msg>>)` y `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) avanzan cooperativamente dentro del bucle de aplicación junto con la entrada del terminal. |
| **Cancelación** | Ante `Command.Quit` o `Ctrl+C`, los planes activos de comandos y suscripciones dejan de sondearse, se ejecuta `model.on_quit()`, `Terminal.restore()` restaura el cursor, la pantalla alternativa y el modo sin procesar, y los planes pendientes se descartan cuando el bucle retorna. |
| **Unicode** | Cursor y ancho por clúster de grafema (aproximación a UAX #11 / UAX #29 / UTS #51): gestiona caracteres anchos CJK, marcas combinatorias, secuencias ZWJ, anulaciones de presentación VS15/VS16 y banderas de indicadores regionales. |
| **Disposición** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Nivel 1 (`FlexLayout`) y CSS Grid Nivel 1 (`GridLayout`), además de atajos y puntos de ruptura por ancho. |
| **Estilo** | Reducción adaptativa de color basada en percepción CIELAB; TrueColor → 256 → 16 sin deriva perceptible. |
| **Gráficos** | Kitty, Sixel, iTerm2 y respaldo en Braille, detectados automáticamente mediante `TermCapabilities`. |
| **Renderizado diferencial** | Doble búfer, omisión rápida por filas, minimización de movimiento del cursor y salida sincronizada (Modo 2026). |
| **Ratón / pegado / foco** | Ratón extendido SGR, eventos de foco (Modo 1004), decodificación de pegado OSC 52 y `RawTerminal.set_bracketed_paste(Bool)` (conmutador del Modo 2004; `InputParser` aún no analiza el enmarcado CSI `200~`/`201~`). |
| **Portapapeles** | Lectura y escritura OSC 52, integrada en `core.term.raw.clipboard`. |
| **Accesibilidad** | Zonas semánticas OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Cómo elegir una capa de terminal {#choosing-a-terminal-layer}

| Necesidad | Capa y módulo | API principal |
| --- | --- | --- |
| Aplicación TUI interactiva completa con bucle de estado estilo Elm y comandos asíncronos | Capa 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Componentes de interfaz reutilizables (bordes, párrafos, tablas, listas, árboles, pestañas) | Capa 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| División responsiva de áreas en cajas, Flexbox y Grid | Capa 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Búferes de celdas sin pantalla (*headless*) y renderizado diferencial | Capa 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Reducción perceptual de color, temas y guardas de hipervínculos OSC-8 | Capa 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Análisis de eventos de teclado, ratón SGR, foco y pegado | Capa 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Control TTY en bruto, constructores de secuencias de escape ANSI/OSC, portapapeles y sondeo de capacidades | Capa 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Inicio rápido {#quick-start}

### Renderizado puro de widgets fuera de pantalla (ejecutable sin TTY) {#pure-term-render}

Renderiza un widget `Block` con borde en un `Buffer` en memoria sin ninguna E/S de terminal:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Aplicación interactiva con arquitectura Elm {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Mapa de lectura {#reading-map}

* **Conceptos** — [arquitectura](./concepts/architecture.md), [patrón Elm](./concepts/elm-pattern.md), [bucle de eventos](./concepts/event-loop.md), [renderizado](./concepts/rendering.md), [disposición](./concepts/layout-system.md).
* **Widgets** — [índice de todos los widgets integrados](./widgets/overview.md) con ejemplos mínimos.
* **Guías** — [comandos asíncronos y suscripciones](./guides/async-commands.md), [estilos y temas](./guides/styling-theming.md), [recetas de disposición](./guides/layout-guide.md).
* **Ejemplos** — [contador](./examples/counter.md), [aplicación TODO](./examples/todo-app.md), [panel de métricas](./examples/dashboard.md).
* **Referencia** — toda la superficie de la API organizada por capa en la [sección de referencia](./reference/api-widgets.md).
* **Comparativas** — [cómo se compara `core.term` con Ratatui, Textual, Ink y Bubble Tea](./comparisons.md).
