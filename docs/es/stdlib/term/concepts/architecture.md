---
sidebar_position: 1
title: Arquitectura
description: "La arquitectura de siete capas del framework TUI de Verum y por qué está organizada así."
locale: "es"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "cc13e5c9a2acb32b"
slug: "/es/docs/stdlib/term/concepts/architecture"
---

# Arquitectura {#architecture}

`core.term` se descompone en siete capas. Cada capa tiene una única
responsabilidad y depende exclusivamente de las capas inferiores, por lo que
puedes intervenir exactamente en el nivel de abstracción que tu programa
necesita.

```mermaid
flowchart TB
    subgraph L6["Capa 6 — Framework de aplicación"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Capa 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["List · Table · Tree"]
      W3["Canvas · Chart"]
      W4["Input · TextArea · Dropdown · Split"]
    end
    subgraph L4["Capa 4 — Disposición"]
      Rect --> Constraint --> Flex --> Grid
    end
    subgraph L3["Capa 3 — Renderizado"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Capa 2 — Estilo"]
      Color --> Style --> Theme
    end
    subgraph L1["Capa 1 — Eventos"]
      Parser["FSM de InputParser"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Capa 0 — E/S en crudo"]
      Termios --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Principios de diseño {#design-principles}

1. **Reificación frente a magia.** Los efectos secundarios son valores (`Command`, `Subscription`) interpretados por el entorno de ejecución — `update` permanece puro.
2. **Usar el lenguaje.** El framework es consumidor de `core.async` (canales, spawn, temporizadores, cancelación) y `core.sync` (atómicos, futex), no una reimplementación.
3. **Componible, no monolítico.** Los widgets son tipos simples con un método `render`; las disposiciones son funciones puras de `Rect` + hijos a `List<Rect>`.
4. **Protocolos frente a herencia.** `Widget`, `StatefulWidget`, `Styled`, `Shape` son protocolos pequeños; la composición sustituye a las jerarquías profundas de clases.
5. **Unicode de grado industrial, siempre.** Los racimos de grafemas son la unidad de navegación del cursor y de anchura de visualización en todas partes, no los bytes UTF-8.

## Capa 0 — E/S en crudo {#layer-0-raw-i-o}

Módulo: `core.term.raw`

| Archivo | Responsabilidad |
|---|---|
| `termios.vr` | Guardado y restauración del estado de terminal POSIX mediante libSystem en macOS e ioctls de terminal directos en Linux |
| `wincon.vr` | Consola de Windows / habilitación VT (`@ffi("kernel32")`) |
| `escape.vr` | `EscapeWriter` — auxiliares CSI / OSC / DCS / SS3 |
| `screen.vr` | Entrada/salida de pantalla alternativa |
| `cursor.vr` | Forma y visibilidad del cursor |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` |
| `clipboard.vr` | Obtención y escritura OSC 52 |

La declaración de libc en `termios.vr` es una dependencia de implementación
actual; `core/term/event/source.vr` también declara `poll` de libc. Los
manejadores del intérprete anfitrión pueden usar libc, pero el código AOT de
terminal generado debe seguir el
[límite estricto de destino](/es/docs/architecture/no-libc-architecture):
llamadas directas al sistema en Linux y puntos de entrada permitidos de
libSystem en macOS. La tabla no es evidencia de que un programa de terminal
generado ya cumpla este requisito.

La capa en crudo nunca asigna memoria ni lee la entrada del terminal — solo
escribe bytes. Leer es tarea de la Capa 1.

## Capa 1 — Eventos {#layer-1-events}

Módulo: `core.term.event`

Un pequeño analizador de entrada basado en una FSM con pila traduce flujos
de bytes en eventos estructurados (`Event.Key`, `Event.Mouse`,
`Event.Resize`, `Event.Paste`, `Event.FocusGained`, `Event.FocusLost`).
Existen dos interfaces principales:

* `EventStream` — síncrono, con bloqueo o sondeo temporizado.
* `AsyncEventStream` implementa `AsyncIterator` para `for await`. En Linux y macOS también proporciona `next_event()` para una rama `select`.

Los eventos de ratón se analizan de forma predeterminada en formato SGR
extendido (1006). El analizador también comprende las codificaciones X10,
Xterm normal y urxvt.

## Capa 2 — Estilo y color {#layer-2-style-color}

Módulo: `core.term.style`

`Color` es una suma de `Base16 | Ansi256 | Rgb | Hsl | Lab`. El
`ColorProfile` del terminal de destino se detecta una vez al inicio;
`adapt_color()` reduce un `Color` a la mejor aproximación del terminal
empleando distancia perceptual CIELAB en lugar de distancia euclidiana RGB
ingenua, lo que preserva el brillo aparente y el matiz en terminales de 16
colores.

Los temas son de primera clase: un `Theme` asigna roles semánticos
(`surface`, `primary`, `accent`, `error`, `success`, `muted`) en lugar de
colores sin procesar, de modo que una aplicación puede alternar entre oscuro
y claro en tiempo de ejecución sustituyendo el tema sin tocar cada widget.

## Capa 3 — Renderizado {#layer-3-rendering}

Módulo: `core.term.render`

El motor de renderizado usa doble búfer. En cada fotograma:

1. La aplicación renderiza los widgets en `next: Buffer`.
2. `flush_diff(prev, next)` emite las secuencias de escape mínimas para
   realizar la transición del terminal desde `prev` hasta `next`.
3. Se intercambian los búferes; el `next` anterior pasa a ser `prev`.

El algoritmo de diferencias tiene tres rutas rápidas:

* **Omisión a nivel de fila** — una fila igual en ambos búferes no emite bytes.
* **Avance natural** — las celdas consecutivas de la misma fila no necesitan movimiento del cursor.
* **Colapso CUF/CUB** — cualquier salto horizontal del cursor se convierte en un único `ESC [ n C` / `ESC [ n D`.

Todo el fotograma se envuelve en salida sincronizada del Modo 2026 para que
el terminal muestre o bien el nuevo fotograma completo o bien el anterior
completo — nunca un estado intermedio partido.

## Capa 4 — Disposición {#layer-4-layout}

Módulo: `core.term.layout`

Tres motores de disposición, cada uno adecuado a un problema diferente:

* **`Constraint`** — solucionador lineal para dividir un rectángulo mediante `Length`, `Percentage`, `Ratio`, `Min`, `Max`, `Fill`. El más rápido.
* **`Flex`** — CSS Flexbox Nivel 1 completo, incluyendo ajuste multilínea, `flex-grow`, `flex-shrink` y todas las variantes de `justify-content` / `align-items` / `align-content`.
* **`Grid`** — CSS Grid Nivel 1 con unidades `fr`, `minmax()` y pistas automáticas.

Los tres devuelven `List<Rect>` — el motor elegido es un detalle de
implementación que no se filtra hacia los widgets.

## Capa 5 — Widgets {#layer-5-widgets}

Módulo: `core.term.widget`

Todo widget implementa `Widget` (sin estado — función pura de
`(self, Rect, Buffer)`) o `StatefulWidget` (con un tipo asociado `State`).
La biblioteca ofrece actualmente veinte widgets; consulta el [índice de
widgets](../widgets/overview.md) para ver la lista completa.

## Capa 6 — Framework de aplicación {#layer-6-app-framework}

Módulo: `core.term.app`

La arquitectura Elm: `Model`, `update(msg) -> Command`, `view(frame)`,
`subscriptions() -> Subscription`. El entorno de ejecución interpreta
`Command` y `Subscription` como valores — `update` es puro, todos los efectos
secundarios se reifican y se ejecutan en el entorno asíncrono con cancelación
estructurada.

Consulta [El patrón Elm en Verum](./elm-pattern.md) para un tratamiento completo.
