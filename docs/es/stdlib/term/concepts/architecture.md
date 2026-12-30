---
sidebar_position: 1
title: Arquitectura
description: "La arquitectura de siete capas del framework TUI de Verum y por qué está organizada así."
locale: "es"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/es/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Guía conceptual de arquitectura para core.term; 30 de 33 suites de las Capas 0–6 pasan bajo el intérprete (raw/capabilities y app/accessibility complete, app/command stable, 18 de 19 widgets partial), mientras que render/{diff, graphics} y widget/canvas permanecen unverified."
---

# Arquitectura {#architecture}

`core.term` se descompone en siete capas. Cada capa tiene una única
responsabilidad y depende solo de las capas situadas debajo, de modo que puede
entrar exactamente en el nivel de abstracción que necesita su programa.

```mermaid
flowchart TB
    subgraph L6["Capa 6 — Framework de aplicaciones"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Capa 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Capa 4 — Disposición"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Capa 3 — Renderizado"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Capa 2 — Estilo"]
      Color --> Style --> Theme
    end
    subgraph L1["Capa 1 — Eventos"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Capa 0 — E/S en bruto"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Inicio rápido {#quick-start}

Componga directamente las Capas 2, 3 y 4 (`Style`, `Buffer` y `Rect`) sin iniciar el bucle de eventos de la Capa 6:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Principios de diseño {#design-principles}

1. **Reificación frente a magia.** Los efectos secundarios son valores (`Command`, `Subscription`) interpretados por el entorno de ejecución — `update` permanece puro.
2. **Usar el lenguaje.** El framework se apoya directamente en los protocolos `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` y `AsyncIterator` de `core.async` junto con los temporizadores de `core.time.Instant` — sin incorporar un entorno de ejecución separado ni primitivas de `core.sync`.
3. **Componible, no monolítico.** Los widgets son tipos simples con un método `render`; los diseños son funciones puras que transforman un `Rect` y restricciones o pistas hijas en `List<Rect>` (o `List<List<Rect>>` en `GridLayout`).
4. **Protocolos frente a herencia.** `Widget`, `StatefulWidget`, `Styled` y `Shape` son protocolos pequeños; la composición sustituye a jerarquías profundas de clases.
5. **Unicode de grado industrial siempre.** Los grupos de grafemas son la unidad para la navegación del cursor y el ancho visual en todas partes, no los bytes UTF-8.

## Capa 0 — E/S en bruto {#layer-0-raw-i-o}

Módulo: `core.term.raw`

| Archivo | Responsabilidad |
|---|---|
| `termios.vr` | `PosixTerminal` — guardado y restauración del estado de terminal POSIX mediante `core.sys.darwin.libsystem` en macOS y llamadas directas `ioctl` (`TCGETS`/`TCSETSF`) en Linux |
| `wincon.vr` | `WindowsTerminal` — API de consola de Windows / Virtual Terminal Processing mediante `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — utilidades y constructores de secuencias CSI / OSC / DCS |
| `screen.vr` | Entrada y salida de pantalla alternativa, consultas de tamaño de terminal (`get_terminal_size`) y consulta de posición del cursor (`query_cursor_position`) |
| `cursor.vr` | Movimiento del cursor, guardado/restauración, visibilidad, forma (`CursorShape`) y consulta de posición DSR |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, además de consulta de fondo OSC 11 (`query_background_color`) |
| `clipboard.vr` | Lectura y escritura del portapapeles OSC 52 (`clipboard_set`, `clipboard_get`) |

Ni `core.term.raw` ni `core.term.event.source` declaran libc directamente: en
Linux, el control de modo de terminal, las lecturas, escrituras y el sondeo
pasan por llamadas directas de `core.sys.linux.syscall` (`ioctl`, `read`,
`write`, `ppoll`); en macOS pasan por la frontera documentada
`core.sys.darwin.libsystem`; en Windows emplean `core.sys.windows.kernel32`.
Consulte la [frontera estricta de destino](/es/docs/architecture/no-libc-architecture)
para conocer las reglas de plataforma que rigen los programas AOT generados.

`RawTerminal` extiende `Read + Write`: los backends almacenan en búfer las
secuencias de escape salientes y ofrecen lecturas de bytes en bruto y
asistentes de respuesta con tiempo límite (`blocking_read`, `poll_read`,
`query_cursor_position`, `query_background_color`), mientras que decodificar
flujos de bytes en eventos estructurados corresponde a la capa 1.

## Capa 1 — Eventos {#layer-1-events}

Módulo: `core.term.event`

Un analizador de entrada basado en máquina de estados finitos (`InputParser`)
traduce flujos de bytes en eventos estructurados (`Event.Key`, `Event.Mouse`,
`Event.Resize`, `Event.Paste`, `Event.FocusGained`, `Event.FocusLost`).
Existen dos interfaces:

* `EventStream` — síncrono, bloqueante (`read`) o sondeo con tiempo límite (`poll`, `poll_result`).
* `AsyncEventStream` — implementa `AsyncIterator` (para `for await`) y `Stream`, y proporciona `next_event()` para una rama `select` en Linux, macOS y Windows.

Los eventos de ratón se decodifican en formato SGR Extended (Modo 1006,
`CSI < ... M/m`) mediante `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)`
habilita seguimiento normal, seguimiento de cualquier evento y codificación SGR
Extended (`?1000h`, `?1003h`, `?1006h`) para que los terminales informen la
entrada de ratón en formato SGR.

## Capa 2 — Estilo y color {#layer-2-style-color}

Módulo: `core.term.style`

`Color` es un tipo suma que abarca `Reset`, los 16 colores base ANSI con nombre
(`Black` a `White`, más `DarkGrey` y `Grey`), `Ansi256(Int)`, `TrueColor(Rgb)`
y `FromHsl(Hsl)`. El `ColorProfile` del terminal destino se detecta al inicio;
`adapt_color()` reduce un `Color` a la mejor aproximación del terminal mediante
distancia perceptual CIELAB (`Lab`, vía `Rgb.to_lab()`) en lugar de distancia
euclídea RGB ingenua, preservando el brillo aparente y el tono en consolas de
16 colores.

Los temas son ciudadanos de primera clase: un `Theme` asigna roles semánticos
de estilo (`surface`, `surface_dim`, `primary`, `secondary`, `error`,
`warning`, `success`, `info`, `text`, `text_muted`, `selection`, `cursor` y
roles de borde) en lugar de colores directos, de modo que una aplicación puede
alternar entre tema oscuro y claro en tiempo de ejecución sustituyendo el tema
sin modificar cada widget.

## Capa 3 — Renderizado {#layer-3-rendering}

Módulo: `core.term.render`

El motor de renderizado usa doble búfer. En cada fotograma:

1. La aplicación renderiza los widgets en `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` emite las secuencias de escape
   mínimas para pasar el terminal de `prev` a `next`.
3. Los búferes se intercambian; el `next` anterior pasa a ser `prev`.

El algoritmo de diferencias tiene tres rutas rápidas:

* **Salto por fila** — una fila idéntica en ambos búferes no emite bytes.
* **Avance natural** — celdas consecutivas de la misma fila no requieren movimiento de cursor.
* **Colapso CUF/CUB** — cualquier salto horizontal del cursor se convierte en un único `ESC [ n C` / `ESC [ n D`.

Todo el fotograma se envuelve en salida sincronizada Modo 2026 (`begin_sync` /
`end_sync`) para que el terminal muestre el nuevo fotograma completo o el
anterior completo, nunca un estado intermedio desgarrado.

## Capa 4 — Disposición {#layer-4-layout}

Módulo: `core.term.layout`

Tres motores de disposición, cada uno adecuado a un problema distinto:

* **`TermLayout` (`Layout`)** — solucionador de restricciones de 5 pasadas que divide un rectángulo mediante `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. El más rápido.
* **`FlexLayout`** — CSS Flexbox Nivel 1, incluidos salto multilínea (`FlexWrap`), `grow`, `shrink` y los modos de alineación `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Nivel 1 con las variantes `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` y `Auto` (dimensionado como `Fr(1.0)`), además de separaciones entre columnas y filas.

`TermLayout.split` y `FlexLayout.compute` devuelven `List<Rect>`, mientras que
`GridLayout.compute` devuelve una matriz 2D `List<List<Rect>>` indexada como
`cells[row][col]` — los widgets consumen áreas `Rect` simples con
independencia del motor que las haya calculado.

## Capa 5 — Widgets {#layer-5-widgets}

Módulo: `core.term.widget`

Dieciocho de los diecinueve widgets integrados implementan `Widget` (sin estado —
`render(&self, area: Rect, buf: &mut Buffer)`) o `StatefulWidget` (con un tipo
asociado `type State` y
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), mientras
que `TermSplit` (`core.term.widget.split`) expone `layout(...)` y
`render_divider(...)` directamente. Consulte el
[índice de widgets](../widgets/overview.md) para ver la lista completa.

## Capa 6 — Framework de aplicaciones {#layer-6-app-framework}

Módulo: `core.term.app`

La arquitectura Elm: `Model` (`type Msg`,
`update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, más los métodos opcionales por defecto
`init`, `handle_event`, `subscriptions` y `on_quit`), ejecutado con `run` o
`run_async`. El entorno interpreta `Command` y `Subscription` como valores —
`update` sigue siendo puro mientras los nodos `AppPlan` activos avanzan de
forma cooperativa en el bucle de interfaz de usuario mediante `noop_context()`.
`core.term.app` también ofrece
diálogos interactivos (`confirm`, `select`, `input`, `multi_select`,
`password`) y zonas semánticas OSC 133 (`SemanticZone`,
`write_semantic_zone`).

Consulte [El patrón Elm en Verum](./elm-pattern.md) para una exposición completa.
