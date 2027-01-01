---
sidebar_position: 1
title: "Überblick"
description: "Das Verum-TUI-Framework – sieben Schichten vom Raw-Terminal bis zur Anwendungs-Laufzeit."
locale: "de"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/de/docs/stdlib/term/overview"
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über core-tests/term hinweg: raw/capabilities und app/accessibility sind complete, app/command ist stable, und raw/{clipboard, escape, mod}, alle style/*-Submodule, alle event/*-Submodule (keys, mouse, parser, source, stream, types), alle layout/*-Submodule, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} sowie die Widget-Suiten (einschließlich partieller widget/canvas-Abdeckung) weisen partial-Abdeckung auf; render/{diff, graphics} bleiben unverified."
---

# `core.term` – Terminal- / TUI-Framework {#core-term-terminal-tui-framework}

Verums TUI-Framework ist ein siebenschichtiger Stack. Jede Schicht ist
in sich abgeschlossen: Verwenden Sie den Raw-Modus für eine Shell, die
Rendering-Engine für skriptgesteuerte Ausgaben oder das vollständige
Anwendungs-Framework für eine interaktive App.

```mermaid
flowchart TB
    L6["Schicht 6 — App-Framework<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Schicht 5 — Widget-Bibliothek<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Schicht 4 — Layout-Engine<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Schicht 3 — Rendering-Engine<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Schicht 2 — Stil &amp; Farbe<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Schicht 1 — Ereignissystem<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Schicht 0 — Raw-Terminal-E/A<br/>termios / WinCon · Escape-Sequenzen · Fähigkeiten"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Was es produktionstauglich macht {#what-makes-it-production-grade}

| Bereich | Verum `core.term` |
|---|---|
| **Async** | `Command.Async(Heap<dyn AppFuture<Msg>>)` und `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) werden kooperativ in der Anwendungsschleife zusammen mit Terminaleingaben fortgeschaltet. |
| **Abbruch** | Bei `Command.Quit` oder `Ctrl+C` werden aktive Command- und Subscription-Pläne nicht weiter gepollt, `model.on_quit()` läuft ab, `Terminal.restore()` stellt Cursor, Alternativbildschirm und Raw-Modus wieder her, und ausstehende Pläne werden verworfen, sobald die Schleife zurückkehrt. |
| **Unicode** | Graphem-Cluster-Cursor & -Breite (Approximation nach UAX #11 / UAX #29 / UTS #51) — verarbeitet breite CJK-Zeichen, kombinierende Zeichen, ZWJ-Sequenzen, VS15/VS16-Darstellungsüberschreibungen und Regional-Indikator-Flaggen. |
| **Layout** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) und CSS Grid Level 1 (`GridLayout`) sowie Kurzformen und Breiten-Breakpoints. |
| **Stil** | Wahrnehmungsgerechte CIELAB-adaptive Farbskalierung; TrueColor → 256 → 16 ohne wahrnehmbare Farbverschiebung. |
| **Grafik** | Kitty, Sixel, iTerm2 und Braille-Fallback – automatisch über `TermCapabilities` erkannt. |
| **Diff-Rendering** | Doppelt gepuffert, zeilenbasiertes Fast-Path-Überspringen, Minimierung der Cursorbewegung, synchronisierte Ausgabe (Modus 2026). |
| **Maus / Einfügen / Fokus** | Erweiterte SGR-Mausereignisse, Fokus-Ereignisse (Modus 1004), OSC-52-Paste-Dekodierung und `RawTerminal.set_bracketed_paste(Bool)` (Umschalter für Modus 2004; die CSI-`200~`/`201~`-Rahmung wird von `InputParser` noch nicht geparst). |
| **Zwischenablage** | OSC 52 Lesen & Schreiben, integriert in `core.term.raw.clipboard`. |
| **Barrierefreiheit** | Semantische OSC-133-Zonen (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Eine Terminal-Schicht wählen {#choosing-a-terminal-layer}

| Bedarf | Schicht & Modul | Primäre API |
| --- | --- | --- |
| Vollständige interaktive TUI-App mit Elm-Zustandsschleife und asynchronen Commands | Schicht 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Wiederverwendbare UI-Komponenten (Rahmen, Absätze, Tabellen, Listen, Bäume, Tabs) | Schicht 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Responsives Box-, Flexbox- und Grid-Flächenaufteilen | Schicht 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Headless- / Off-Screen-Zellenpuffer und Diff-basiertes Rendering | Schicht 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Wahrnehmungsgerechte Farbskalierung, Themes und OSC-8-Hyperlink-Schutz | Schicht 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Parsen von Tastatur-, SGR-Maus-, Fokus- und Einfügeereignissen | Schicht 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Raw-TTY-Steuerung, ANSI-/OSC-Escape-Builder, Zwischenablage, Fähigkeitsabfragen | Schicht 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Schnellstart {#quick-start}

### Reines Off-Screen-Widget-Rendering (ohne TTY ausführbar) {#pure-term-render}

Rendern Sie ein umrahmtes `Block`-Widget ohne jegliche Terminal-E/A in einen In-Memory-`Buffer`:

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

### Interaktive Anwendung mit Elm-Architektur {#interactive-term-app}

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

## Leseleitfaden {#reading-map}

* **Konzepte** – [Architektur](./concepts/architecture.md), [Elm-Muster](./concepts/elm-pattern.md), [Ereignisschleife](./concepts/event-loop.md), [Rendering](./concepts/rendering.md), [Layout](./concepts/layout-system.md).
* **Widgets** – [Index aller integrierten Widgets](./widgets/overview.md) mit Minimalbeispielen.
* **Leitfäden** – [Asynchrone Commands & Subscriptions](./guides/async-commands.md), [Styling & Themes](./guides/styling-theming.md), [Layout-Rezepte](./guides/layout-guide.md).
* **Beispiele** – [Zähler](./examples/counter.md), [TODO-App](./examples/todo-app.md), [Dashboard](./examples/dashboard.md).
* **Referenz** – die vollständige API-Oberfläche nach Schichten geordnet im [Referenzbereich](./reference/api-widgets.md).
* **Vergleiche** – [wie `core.term` im Vergleich zu Ratatui, Textual, Ink und Bubble Tea abschneidet](./comparisons.md).
