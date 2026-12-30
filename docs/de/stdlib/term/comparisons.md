---
sidebar_position: 6
title: Vergleich
description: "Wie core.term im Vergleich zu Ratatui, Textual, Ink und Bubble Tea abschneidet."
status: partial
status_detail: "Vergleichender Überblick über die core.term-Architektur; 30 von 33 Suiten in core-tests/term bestehen unter dem Interpreter (raw/capabilities und app/accessibility complete, app/command stable, 18 von 19 Widgets partial), während render/{diff, graphics} und widget/canvas unverifiziert bleiben."
locale: "de"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/de/docs/stdlib/term/comparisons"
---

# Vergleich mit anderen TUI-Frameworks {#comparison-with-other-tui-frameworks}

Verums TUI-Stack baut auf etablierten Terminal-Frameworks auf und integriert
sich zugleich direkt in Verums asynchrone Laufzeit, das CBGR-Speichermodell und
das Protokollsystem.

## Schnellstart {#quick-start}

Führen Sie einen minimalen TEA-`update`-Übergang zusammen mit einem Headless-`Buffer`-Snapshot aus, ohne ein aktives TTY anzubinden:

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

## Auf einen Blick {#at-a-glance}

| Aspekt | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Architektur | TEA — Elm | Immediate | Reaktiv / CSS | React + Hooks | TEA — Elm |
| Rendering | Double-Buffer + Diff + Zeilen-Skip + Sync-Output | Double-Buffer + Diff | Diff + Dirty-Regionen | VDOM-Diff | Double-Buffer + Diff |
| Layout | Constraint + **Flex** + **Grid** | Nur Constraint | CSS Grid / Flex | Yoga Flex | Lip Gloss manuell |
| Widgets | 19 integriert | ~20 | ~40 | ~15 über Ink UI | Bubbles-Set (~15) |
| Async | `task(future)` nativ | `tokio` manuell verdrahtet | `async def`, nativ | async/await | `tea.Cmd` = `func() Msg` |
| Subscriptions | Erstklassiges `Subscription` | Manuell | CSS-Watcher, reaktiv | `useEffect` | `tea.Sub` (ersetzt durch `Cmd`) |
| Abbruch (Cancellation) | Strukturiert, automatisch | Manuell | Automatisch | Manuell | Manuell |
| Unicode | Graphem-bewusst; ZWJ-Emojis, Flaggen | Über `unicode-width` | Vollständig | Vollständig | `runewidth` |
| Maus | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafik | Kitty + Sixel + iTerm2 + Braille-Fallback | Über Drittanbieter | Eingeschränkt | Nein | Nein |
| Zwischenablage | OSC 52 integriert | Über Drittanbieter | Über `pyperclip` | `clipboardy` | `clipboard-go` |
| Barrierefreiheit | OSC-133-Zonen | Nein | Teilweise | Nein | Nein |
| Farbprofil | Automatische Erkennung + CIELAB-Downsampling | Automatische Erkennung (RGB) | CSS-Variablen | Nur Truecolor | Automatische Erkennung |
| Testen | Reines `update`, Snapshot-`Buffer` | Mock-Terminal | `pytest`-Snapshots | `ink-testing-library` | Model-Tests |

## Was Verum besser macht {#what-verum-does-better}

- **Grafik out of the box.** Kitty + Sixel + iTerm2 + Braille-Fallback wird automatisch anhand von `TermCapabilities` gewählt.
- **Strukturiertes Async.** `task(fut)` akzeptiert `AppFuture<Msg>`-Werte, die innerhalb der UI-Schleife kooperativ neben `Subscription`-Plänen fortgeschaltet werden; ausstehende Pläne beenden das Polling und werden beim Beenden sauber verworfen.
- **Wahrnehmungsorientierte Farbanpassung.** Der CIELAB-Abstand liefert ein originalgetreues Fallback auf 16-Farben-Shells, wo ein naiver RGB-Abstand abdriftet.
- **Vollständiges Flex + Grid.** Neben `TermLayout`-Constraints liefert Verum CSS Flexbox Level 1 (`FlexLayout`) und CSS Grid Level 1 (`GridLayout`) mit `Fr`-Einheiten und `MinMax`.
- **Durchgängig starke Typisierung.** `Command<Msg>` und `Subscription<Msg>` sind über den `Msg`-Typ Ihrer Anwendung parametrisiert statt über untypisierte Nutzdaten.

## Wo Textual mehr bietet {#what-textual-does-better-today}

- **Deklaratives CSS.** Textuals TCSS ist eine eigene Terminal-Styling-Sprache. Verums `Theme`- + `Style`-Builder erreicht dasselbe Styling explizit im Code — siehe den [Theming-Leitfaden](./guides/styling-theming.md).
- **Größerer integrierter Widget-Katalog.** Textual liefert über 40 Widgets. Verum liefert 19 integrierte Widgets; weitere Komposite (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) lassen sich aus bestehenden `Widget`- / `StatefulWidget`-Primitiven zusammensetzen.
- **Web-Deployment.** Textual-Apps können über `textual serve` im Browser laufen. Ein Browser-Deployment für Verum-TUIs über WASM + xterm.js ist nicht implementiert.

## Was Ink / der React-Stil besser macht {#what-ink-react-style-does-better}

- **Komponenten-Wiederverwendung.** React-Hooks machen das Teilen von Zustand pro Widget zwischen Komponenten leichtgewichtig. Verums `StatefulWidget` mit zugehörigem `State`-Typ ist explizit und statisch typisiert, aber ausführlicher.

## Migrationshinweise {#migration-notes}

- **Von Ratatui.** Die Rendering-Schicht (`Buffer`, `Frame`, `Widget`) lässt sich direkt abbilden (`Cell`, `set_string`, `set_style`, `get_mut`), während Schicht 6 TEA (`Model` / `update` / `view`) statt einer Immediate-Ereignisschleife verwendet.
- **Von Bubble Tea.** Die Elm-Architektur bildet sich 1:1 ab: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Von Textual.** Reaktive Attribute werden zu expliziten `Msg`-Übergängen in `update`. CSS-Regeln werden zur Renderzeit zu `Theme` + `Style`. Timer-Watcher werden zu freien Subscription-Funktionen wie `interval(period, || Msg.Tick)` aus `core.term.app`.

### Minimales TEA-Modell in Verum {#minimal-tea-model}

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
