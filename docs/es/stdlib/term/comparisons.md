---
sidebar_position: 6
title: Comparación
description: "Cómo se compara core.term frente a Ratatui, Textual, Ink y Bubble Tea."
status: partial
status_detail: "Visión comparativa de la arquitectura de core.term; 30 de 33 suites en core-tests/term pasan bajo el intérprete (raw/capabilities y app/accessibility complete, app/command stable, 18 de 19 widgets partial), mientras que render/{diff, graphics} y widget/canvas permanecen unverified."
locale: "es"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/es/docs/stdlib/term/comparisons"
---

# Comparación con otros frameworks TUI {#comparison-with-other-tui-frameworks}

La pila TUI de Verum parte de los marcos de terminal consolidados integrándose directamente con el entorno de ejecución asíncrono de Verum, el modelo de memoria CBGR y el sistema de protocolos.

## Inicio rápido {#quick-start}

Ejercite una transición mínima `update` de TEA junto con una instantánea de `Buffer` sin terminal sin conectar un TTY activo:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## De un vistazo {#at-a-glance}

| Aspecto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Arquitectura | TEA — Elm | Inmediata | Reactiva / CSS | React + hooks | TEA — Elm |
| Renderizado | Doble búfer + diff + omisión de filas + salida sincronizada | Doble búfer + diff | Diff + regiones sucias | Diff de VDOM | Doble búfer + diff |
| Disposición | Restricciones + **Flex** + **Grid** | Solo restricciones | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widgets | 19 integrados | ~20 | ~40 | ~15 mediante Ink UI | Conjunto Bubbles (~15) |
| Asíncrono | `task(future)` nativo | `tokio` conectado manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Suscripciones | `Subscription` de primera clase | Manual | Observadores CSS, reactivo | `useEffect` | `tea.Sub` (reemplazado por `Cmd`) |
| Cancelación | Estructurada, automática | Manual | Automática | Manual | Manual |
| Unicode | Consciente de grafemas; emojis ZWJ, banderas | Mediante `unicode-width` | Completo | Completo | `runewidth` |
| Ratón | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Gráficos | Kitty + Sixel + iTerm2 + respaldo Braille | Mediante terceros | Limitado | No | No |
| Portapapeles | OSC 52 integrado | Mediante terceros | Mediante `pyperclip` | `clipboardy` | `clipboard-go` |
| Accesibilidad | Zonas OSC 133 | No | Parcial | No | No |
| Perfil de color | Autodetección + submuestreo CIELAB | Autodetección (RGB) | Variables CSS | Solo Truecolor | Autodetección |
| Pruebas | `update` puro, instantánea `Buffer` | Terminal simulada | Instantáneas `pytest` | `ink-testing-library` | Pruebas de modelo |

## Lo que Verum hace mejor {#what-verum-does-better}

- **Gráficos de fábrica.** Kitty + Sixel + iTerm2 + respaldo Braille se selecciona automáticamente a partir de `TermCapabilities`.
- **Asíncrono estructurado.** `task(fut)` acepta valores `AppFuture<Msg>` que avanzan cooperativamente dentro del bucle de interfaz junto con los planes `Subscription`; los planes pendientes dejan de sondearse y se descartan limpiamente al salir.
- **Adaptación perceptual de color.** La distancia CIELAB ofrece un respaldo fiel en shells de 16 colores donde la distancia RGB ingenua se desvía.
- **Flex + Grid completos.** Junto con las restricciones de `TermLayout`, Verum incluye CSS Flexbox Nivel 1 (`FlexLayout`) y CSS Grid Nivel 1 (`GridLayout`) con unidades `Fr` y `MinMax`.
- **Tipado fuerte de extremo a extremo.** `Command<Msg>` y `Subscription<Msg>` están parametrizados por el tipo `Msg` de su aplicación en lugar de cargas sin tipo.

## Donde Textual ofrece más {#what-textual-does-better-today}

- **CSS declarativo.** TCSS de Textual es un lenguaje dedicado de estilos para terminal. El constructor `Theme` + `Style` de Verum logra el mismo estilizado explícitamente en código — consulte la [guía de temas](./guides/styling-theming.md).
- **Catálogo integrado de widgets más amplio.** Textual incluye más de 40 widgets. Verum incluye 19 widgets integrados; los compuestos adicionales (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) pueden componerse a partir de primitivas `Widget` / `StatefulWidget` existentes.
- **Despliegue web.** Las aplicaciones Textual pueden ejecutarse en un navegador mediante `textual serve`. El despliegue en navegador para TUIs de Verum mediante WASM + xterm.js no está implementado.

## Lo que Ink / estilo React hacen mejor {#what-ink-react-style-does-better}

- **Reutilización de componentes.** Los hooks de React hacen que el estado por widget sea ligero de compartir entre componentes. El `StatefulWidget` de Verum con un tipo asociado `State` es explícito y tipado estáticamente, pero más verboso.

## Notas de migración {#migration-notes}

- **Desde Ratatui.** La capa de renderizado (`Buffer`, `Frame`, `Widget`) se corresponde estrechamente (`Cell`, `set_string`, `set_style`, `get_mut`), mientras que la Capa 6 usa TEA (`Model` / `update` / `view`) en lugar de un bucle de eventos inmediato.
- **Desde Bubble Tea.** La arquitectura Elm se corresponde directamente: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Desde Textual.** Los atributos reactivos se convierten en transiciones explícitas de `Msg` en `update`. Las reglas CSS se convierten en `Theme` + `Style` en tiempo de renderizado. Los observadores de temporizador se convierten en suscripciones de función libre como `interval(period, || Msg.Tick)` desde `core.term.app`.

### Modelo TEA mínimo en Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
