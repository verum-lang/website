---
sidebar_position: 6
title: Comparación
description: "Cómo se compara core.term frente a Ratatui, Textual, Ink y Bubble Tea."
locale: "es"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/es/docs/stdlib/term/comparisons"
---

# Comparación con otros frameworks TUI {#comparison-with-other-tui-frameworks}

La pila TUI de Verum llega más tarde a una industria que ya cuenta con
opciones maduras. Toma ideas libremente de todas ellas y se diferencia en
algunos aspectos con criterio propio.

## De un vistazo {#at-a-glance}

| Aspecto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Arquitectura | TEA — Elm | Inmediata | Reactiva / CSS | React + hooks | TEA — Elm |
| Renderizado | Doble búfer + diff + omisión de filas + salida sincronizada | Doble búfer + diff | Diff + regiones sucias | Diff de VDOM | Doble búfer + diff |
| Disposición | Restricciones + **Flex** + **Grid** | Solo restricciones | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widgets | 20 integrados | ~20 | ~40 | ~15 mediante Ink UI | Conjunto Bubbles (~15) |
| Asíncrono | `task(future)` nativo | `tokio` conectado manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Suscripciones | `Subscription` de primera clase | Manual | Observadores CSS, reactivo | `useEffect` | `tea.Sub` (obsoleto — ahora `Cmd`) |
| Cancelación | Estructurada, automática | Manual | Automática | Manual | Manual |
| Unicode | Consciente de grafemas; emojis ZWJ, banderas | Mediante `unicode-width` | Completo | Completo | `runewidth` |
| Ratón | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Gráficos | Kitty + Sixel + iTerm2 + respaldo Braille | Mediante terceros | Limitado | No | No |
| Portapapeles | OSC 52 integrado | Mediante terceros | Mediante `pyperclip` | `clipboardy` | `clipboard-go` |
| Accesibilidad | Zonas OSC 133 | No | Parcial | No | No |
| Perfil de color | Autodetección + submuestreo CIELAB | Autodetección (ingenua) | Variables CSS | Solo Truecolor | Autodetección |
| Pruebas | `update` puro, instantáneas de `Buffer` | Terminal simulado | Instantáneas `pytest` | `ink-testing-library` | Pruebas de modelo |

## Qué hace mejor Verum {#what-verum-does-better}

* **Gráficos listos para usar.** Kitty + Sixel + iTerm + respaldo Braille en
  una sola llamada a función (`create_graphics_renderer(caps, writer)`).
* **Asíncrono estructurado.** `task(future)` se lanza en el mismo entorno de
  ejecución que respalda a `core.async`; la cancelación está conectada de
  forma automática.
* **Adaptación perceptual del color.** La distancia CIELAB ofrece la mejor
  aproximación en terminales de 16 colores; la distancia RGB ingenua
  (Ratatui, Bubble Tea) no lo logra.
* **Flex + Grid completos.** Ratatui solo incluye `Constraint`; Verum cuenta
  con CSS Flex Nivel 1 más CSS Grid Nivel 1 con unidades `fr` y `minmax()`.
* **Tipado fuerte de extremo a extremo.** `Command<Msg>` de Verum está
  parametrizado; el de Bubble Tea es `func() tea.Msg` con cargas útiles
  `interface{}`.

## Qué hace mejor Textual (hoy) {#what-textual-does-better-today}

* **CSS declarativo.** TCSS de Textual es el lenguaje de estilos para
  terminal más ergonómico. El constructor `Theme` + `Style` de Verum es
  equivalente en poder expresivo, pero no en concisión para apariencias
  estáticas. Esto está en la hoja de ruta — consulta la [guía de temas y
  estilos](./guides/styling-theming.md).
* **Más de 40 widgets.** La biblioteca de widgets de Textual es la mayor de
  la industria. Verum incluye 20 widgets de nivel de producción; la mayoría
  de los que faltan (`DataTable`, `Switch`, `TabbedContent`, `Markdown`,
  `DirectoryTree`) pueden ensamblarse a partir de primitivas existentes en
  menos de 200 líneas.
* **Despliegue web.** Las aplicaciones de Textual pueden ejecutarse en un
  navegador mediante `textual serve`. El camino de Verum aquí pasa por
  WASM + xterm.js; aún no se ha publicado.

## Qué hace mejor Ink / estilo React {#what-ink-react-style-does-better}

* **Reutilización de componentes.** Los hooks de React facilitan compartir
  estado por widget entre componentes. `StatefulWidget` de Verum con un
  tipo asociado `State` es equivalente, pero exige más código repetitivo.

## Notas de migración {#migration-notes}

* **Desde Ratatui.** La capa de renderizado (`Buffer`, `Frame`, `Widget`) es
  casi 1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — por lo que
  portar widgets es sobre todo un ejercicio de sintaxis. La capa `app` es
  distinta (TEA frente a modo inmediato); pero si tu aplicación Ratatui ya
  usaba `tokio` + una máquina de estados, ya estás a medio camino de TEA.
* **Desde Bubble Tea.** La arquitectura Elm se corresponde directamente.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. La mayor diferencia:
  los comandos de Verum están tipados por `Msg`, no por `interface{}`.
* **Desde Textual.** Los atributos reactivos pasan a ser transiciones
  explícitas de `Msg` en `update`. Las reglas CSS pasan a ser `Theme` +
  `Style` en tiempo de renderizado. Los observadores de temporizador pasan a
  ser `Subscription.interval`.
