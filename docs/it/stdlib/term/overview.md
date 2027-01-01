---
sidebar_position: 1
title: Panoramica
description: "Il framework TUI di Verum — sette livelli dal terminale grezzo al runtime dell'applicazione."
locale: "it"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/it/docs/stdlib/term/overview"
status: partial
status_detail: "I test di conformità dell'interprete passano su core-tests/term: raw/capabilities e app/accessibility sono complete, app/command è stable, e raw/{clipboard, escape, mod}, tutti i sottomoduli style/*, tutti i sottomoduli event/* (keys, mouse, parser, source, stream, types), tutti i sottomoduli layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} e le suite di widget (inclusa la copertura parziale di widget/canvas) dispongono di copertura partial; render/{diff, graphics} rimangono non verificate."
---

# `core.term` — Framework per terminale / TUI {#core-term-terminal-tui-framework}

Il framework TUI di Verum è uno stack a sette livelli. Ogni livello è autonomo:
usa la modalità raw per una shell, il motore di rendering per output da script
oppure il framework applicativo completo per un'app interattiva.

```mermaid
flowchart TB
    L6["Livello 6 — Framework applicativo<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Livello 5 — Libreria di widget<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Livello 4 — Motore di layout<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Livello 3 — Motore di rendering<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Livello 2 — Stile e colore<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Livello 1 — Sistema di eventi<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Livello 0 — I/O terminale grezzo<br/>termios / WinCon · sequenze di escape · capacità"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Cosa lo rende pronto per la produzione {#what-makes-it-production-grade}

| Area | Verum `core.term` |
|---|---|
| **Asincronia** | `Command.Async(Heap<dyn AppFuture<Msg>>)` e `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) avanzano in modo cooperativo nel ciclo dell'applicazione insieme all'input da terminale. |
| **Cancellazione** | Con `Command.Quit` o `Ctrl+C`, il polling dei piani attivi di comandi e sottoscrizioni viene interrotto, viene eseguito `model.on_quit()`, `Terminal.restore()` ripristina cursore, schermo alternativo e modalità raw, e i piani pendenti vengono rilasciati al ritorno del ciclo. |
| **Unicode** | Cursore e larghezza su cluster di grafemi (approssimazione UAX #11 / UAX #29 / UTS #51) — gestisce caratteri larghi CJK, segni combinanti, sequenze ZWJ, override di presentazione VS15/VS16 e bandiere con indicatori regionali. |
| **Layout** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) e CSS Grid Level 1 (`GridLayout`), oltre a scorciatoie e breakpoint di larghezza. |
| **Stile** | Riduzione adattiva dei colori basata sulla percezione CIELAB; TrueColor → 256 → 16 senza deriva percettibile. |
| **Grafica** | Kitty, Sixel, iTerm2 e fallback Braille — rilevati automaticamente da `TermCapabilities`. |
| **Rendering differenziale** | Doppio buffering, salto rapido a livello di riga, minimizzazione degli spostamenti del cursore, output sincronizzato (Modalità 2026). |
| **Mouse / incollaggio / focus** | Mouse esteso SGR, eventi di focus (Modalità 1004), decodifica dell'incollaggio OSC 52 e `RawTerminal.set_bracketed_paste(Bool)` (interruttore per la Modalità 2004; il framing CSI `200~`/`201~` non è ancora analizzato da `InputParser`). |
| **Appunti** | Lettura e scrittura OSC 52, integrate in `core.term.raw.clipboard`. |
| **Accessibilità** | Zone semantiche OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Scegliere un livello del terminale {#choosing-a-terminal-layer}

| Esigenza | Livello e modulo | API principale |
| --- | --- | --- |
| App TUI interattiva completa con ciclo di stato in stile Elm e comandi asincroni | Livello 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Componenti UI riutilizzabili (bordi, paragrafi, tabelle, elenchi, alberi, schede) | Livello 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Suddivisione responsiva delle aree con box, Flexbox e Grid | Livello 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Buffer di celle headless / off-screen e rendering differenziale | Livello 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Riduzione percettiva dei colori, temi e protezioni per collegamenti ipertestuali OSC-8 | Livello 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Parsing di eventi tastiera, mouse SGR, focus e incollaggio | Livello 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Controllo TTY grezzo, builder di sequenze di escape ANSI/OSC, appunti, sonde delle capacità | Livello 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Avvio rapido {#quick-start}

### Rendering puro dei widget off-screen (eseguibile senza TTY) {#pure-term-render}

Esegui il rendering di un widget `Block` con bordi in un `Buffer` in memoria senza alcun I/O da terminale:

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

### Applicazione interattiva con architettura Elm {#interactive-term-app}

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

## Mappa di lettura {#reading-map}

* **Concetti** — [architettura](./concepts/architecture.md), [pattern Elm](./concepts/elm-pattern.md), [ciclo degli eventi](./concepts/event-loop.md), [rendering](./concepts/rendering.md), [layout](./concepts/layout-system.md).
* **Widget** — [indice di tutti i widget integrati](./widgets/overview.md) con esempi minimi.
* **Guide** — [comandi asincroni e sottoscrizioni](./guides/async-commands.md), [stili e temi](./guides/styling-theming.md), [ricette di layout](./guides/layout-guide.md).
* **Esempi** — [contatore](./examples/counter.md), [app TODO](./examples/todo-app.md), [dashboard](./examples/dashboard.md).
* **Riferimento** — l'intera superficie API organizzata per livello nella [sezione di riferimento](./reference/api-widgets.md).
* **Confronti** — [come si posiziona `core.term` rispetto a Ratatui, Textual, Ink e Bubble Tea](./comparisons.md).
