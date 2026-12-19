---
sidebar_position: 6
title: Vergleich
description: "Wie core.term im Vergleich zu Ratatui, Textual, Ink und Bubble Tea abschneidet."
locale: "de"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/de/docs/stdlib/term/comparisons"
---

# Vergleich mit anderen TUI-Frameworks {#comparison-with-other-tui-frameworks}

Verums TUI-Stack ist ein Spätankömmling in einer Branche mit ausgereiften
Alternativen. Er übernimmt großzügig Konzepte aus allen von ihnen und
unterscheidet sich in einigen bewussten Entwurfsentscheidungen.

## Auf einen Blick {#at-a-glance}

| Aspekt | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Architektur | TEA — Elm | Immediate | Reaktiv / CSS | React + Hooks | TEA — Elm |
| Rendering | Double-Buffer + Diff + Zeilen-Skip + Sync-Output | Double-Buffer + Diff | Diff + Dirty-Regionen | VDOM-Diff | Double-Buffer + Diff |
| Layout | Constraint + **Flex** + **Grid** | Nur Constraint | CSS Grid / Flex | Yoga Flex | Lip Gloss manuell |
| Widgets | 20 integriert | ~20 | ~40 | ~15 über Ink UI | Bubbles-Set (~15) |
| Async | `task(future)` nativ | `tokio` selbst verdrahtet | `async def`, nativ | async/await | `tea.Cmd` = `func() Msg` |
| Subscriptions | Erstklassiges `Subscription` | Manuell | CSS-Watcher, reaktiv | `useEffect` | `tea.Sub` (veraltet — jetzt `Cmd`) |
| Abbruch (Cancellation) | Strukturiert, automatisch | Manuell | Automatisch | Manuell | Manuell |
| Unicode | Graphem-bewusst; ZWJ-Emojis, Flaggen | Über `unicode-width` | Vollständig | Vollständig | `runewidth` |
| Maus | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafik | Kitty + Sixel + iTerm2 + Braille-Fallback | Über Drittanbieter | Eingeschränkt | Nein | Nein |
| Zwischenablage | OSC 52 integriert | Über Drittanbieter | Über `pyperclip` | `clipboardy` | `clipboard-go` |
| Barrierefreiheit | OSC-133-Zonen | Nein | Teilweise | Nein | Nein |
| Farbprofil | Automatische Erkennung + CIELAB-Downsampling | Automatische Erkennung (naiv) | CSS-Variablen | Nur Truecolor | Automatische Erkennung |
| Testen | Reines `update`, Snapshot-`Buffer` | Mock-Terminal | `pytest`-Snapshots | `ink-testing-library` | Model-Tests |

## Was Verum besser macht {#what-verum-does-better}

* **Grafik direkt ab Werk.** Kitty + Sixel + iTerm + Braille-Fallback sind
  ein einziger Funktionsaufruf (`create_graphics_renderer(caps, writer)`).
* **Strukturiertes Async.** `task(future)` wird auf derselben Runtime
  gestartet, die `core.async` trägt; der Abbruch wird automatisch
  verdrahtet.
* **Wahrnehmungsorientierte Farbanpassung.** Der CIELAB-Abstand liefert auf
  16-Farben-Shells den passenden Fallback; der naive RGB-Abstand (Ratatui,
  Bubble Tea) tut dies nicht.
* **Vollständiges Flex + Grid.** Ratatui liefert nur `Constraint`; Verum
  bietet CSS Flex Level 1 sowie CSS Grid Level 1 mit `fr`-Einheiten und
  `minmax()`.
* **Durchgehende starke Typisierung.** Verums `Command<Msg>` ist
  parametrisiert; Bubble Teas Entsprechung ist `func() tea.Msg` mit
  `interface{}`-Nutzdaten.

## Was Textual (heute) besser macht {#what-textual-does-better-today}

* **Deklaratives CSS.** Textuals TCSS ist die ergonomischste
  Terminal-Styling-Sprache. Verums `Theme`- + `Style`-Builder besitzt
  dieselbe Ausdruckskraft, aber bei statischen Skins nicht dieselbe
  Kürze. Dies steht auf der Roadmap — siehe den [Leitfaden zu Styling und
  Themes](./guides/styling-theming.md).
* **40+ Widgets.** Textuals Widget-Bibliothek ist die größte der Branche.
  Verum liefert 20 produktionsreife Widgets aus; die meisten fehlenden
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)
  lassen sich aus vorhandenen Primitiven in < 200 Zeilen zusammensetzen.
* **Web-Deployment.** Textual-Anwendungen können über `textual serve` im
  Browser laufen. Verums Weg hierfür führt über WASM + xterm.js und ist
  noch nicht ausgeliefert.

## Was Ink/React-artige Ansätze besser machen {#what-ink-react-style-does-better}

* **Komponenten-Wiederverwendung.** React-Hooks machen es trivial, Zustand
  pro Widget zwischen Komponenten zu teilen. Verums `StatefulWidget` mit
  einem assoziierten `State`-Typ ist funktional gleichwertig, erfordert aber
  mehr Boilerplate.

## Migrationshinweise {#migration-notes}

* **Von Ratatui.** Die Rendering-Schicht (`Buffer`, `Frame`, `Widget`) ist
  nahezu 1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — sodass das
  Portieren von Widgets meist eine reine Syntaxübung ist. Die `app`-Schicht
  ist anders (TEA statt Immediate); aber wenn Ihre Ratatui-Anwendung
  `tokio` + eine Zustandsmaschine verwendet hat, sind Sie bereits auf
  halbem Weg zu TEA.
* **Von Bubble Tea.** Die Elm-Architektur bildet direkt ab.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. Der größte
  Unterschied: Verum-Befehle sind über `Msg` typisiert, nicht über
  `interface{}`.
* **Von Textual.** Reaktive Attribute werden zu expliziten
  `Msg`-Übergängen in `update`. CSS-Regeln werden zur Renderzeit zu
  `Theme` + `Style`. Timer-Watcher werden zu `Subscription.interval`.
