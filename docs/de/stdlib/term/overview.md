---
sidebar_position: 1
title: "Überblick"
description: "Das Verum-TUI-Framework – sieben Schichten vom Raw-Terminal bis zur Anwendungs-Laufzeit."
locale: "de"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/de/docs/stdlib/term/overview"
---

# `core.term` – Terminal- / TUI-Framework {#core-term-terminal-tui-framework}

Verums TUI-Framework ist ein siebenschichtiger Stack. Jede Schicht ist
in sich abgeschlossen: Verwenden Sie den Raw-Modus für eine Shell, die
Rendering-Engine für skriptgesteuerte Ausgaben oder das vollständige
Anwendungs-Framework für eine interaktive App.

```mermaid
flowchart TB
    L6["Schicht 6 — App-Framework<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Schicht 5 — Widget-Bibliothek<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["Schicht 4 — Layout-Engine<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Schicht 3 — Rendering-Engine<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Schicht 2 — Stil &amp; Farbe<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Schicht 1 — Ereignissystem<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Schicht 0 — Raw-Terminal-E/A<br/>termios · Escape-Sequenzen · Fähigkeiten"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Was es produktionstauglich macht {#what-makes-it-production-grade}

| Bereich | Verum `core.term` |
|---|---|
| **Async** | Erstklassig: `Command.Async(Future)` landet über `core.async` direkt in der Laufzeit. Subscriptions laufen als abgekoppelte Tasks. |
| **Abbruch** | Jeder gestartete Task beobachtet ein `CancellationToken`; die Bereinigung bei `Quit` erfolgt automatisch. |
| **Unicode** | Graphem-Cluster-Cursor & -Breite (UAX #29 + UTS #51-Approximation) – ZWJ-Emojis, Hauttöne und Flaggen werden korrekt gerendert. |
| **Layout** | CSS Flexbox Level 1 (`flex-grow`/`shrink`/`basis`) und CSS Grid Level 1, nicht nur `Constraint`. |
| **Stil** | Wahrnehmungsgerechte CIELAB-adaptive Farbskalierung; TrueColor → 256 → 16 ohne wahrnehmbare Farbverschiebung. |
| **Grafik** | Kitty, Sixel, iTerm2 und Braille-Fallback – automatisch über `TermCapabilities` erkannt. |
| **Diff-Rendering** | Doppelt gepuffert, zeilenbasiertes Fast-Path-Überspringen, Minimierung der Cursorbewegung, synchronisierte Ausgabe (Modus 2026). |
| **Maus / Einfügen / Fokus** | Erweiterte SGR-Mausereignisse, Bracketed Paste (Modus 2004), Fokus-Ereignisse (Modus 1004). |
| **Zwischenablage** | OSC 52 Lesen & Schreiben, integriert in `raw.clipboard`. |
| **Barrierefreiheit** | Semantische OSC-133-Zonen (Prompt / CommandInput / CommandOutput / CommandEnd / Live-Regionen). |

## Schnellstart {#quick-start}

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

## Leseleitfaden {#reading-map}

* **Konzepte** – [Architektur](./concepts/architecture.md), [Elm-Muster](./concepts/elm-pattern.md), [Ereignisschleife](./concepts/event-loop.md), [Rendering](./concepts/rendering.md), [Layout](./concepts/layout-system.md).
* **Widgets** – [Index aller integrierten Widgets](./widgets/overview.md) mit Minimalbeispielen.
* **Leitfäden** – [Asynchrone Commands & Subscriptions](./guides/async-commands.md), [Styling & Themes](./guides/styling-theming.md), [Layout-Rezepte](./guides/layout-guide.md).
* **Beispiele** – [Zähler](./examples/counter.md), [TODO-App](./examples/todo-app.md), [Dashboard](./examples/dashboard.md).
* **Referenz** – die vollständige API-Oberfläche nach Schichten geordnet im [Referenzbereich](./reference/api-widgets.md).
* **Vergleiche** – [wie `core.term` im Vergleich zu Ratatui, Textual, Ink und Bubble Tea abschneidet](./comparisons.md).
