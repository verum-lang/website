---
sidebar_position: 1
title: Przegląd
description: Framework TUI języka Verum — siedem warstw od surowego terminala po środowisko uruchomieniowe aplikacji.
locale: "pl"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/pl/docs/stdlib/term/overview"
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą w core-tests/term: raw/capabilities i app/accessibility mają status complete, app/command ma status stable, a raw/{clipboard, escape, mod}, wszystkie podmoduły style/*, wszystkie podmoduły event/* (keys, mouse, parser, source, stream, types), wszystkie podmoduły layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} oraz zestawy widżetów (w tym częściowe pokrycie widget/canvas) mają pokrycie częściowe (partial); render/{diff, graphics} pozostają niezweryfikowane."
---

# `core.term` — Framework terminala / TUI {#core-term-terminal-tui-framework}

Framework TUI języka Verum stanowi siedmiowarstwowy stos. Każda warstwa jest samowystarczalna:
użyj trybu surowego do budowy powłoki, silnika renderowania do wyjścia generowanego skryptem lub
pełnego frameworku aplikacji do programu interaktywnego.

```mermaid
flowchart TB
    L6["Warstwa 6 — Framework aplikacji<br/>Model · Update · View · Subskrypcje · Polecenia"]
    L5["Warstwa 5 — Biblioteka widżetów<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Warstwa 4 — Silnik układu<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Warstwa 3 — Silnik renderowania<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Warstwa 2 — Style i kolory<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Warstwa 1 — System zdarzeń<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Warstwa 0 — Surowe I/O terminala<br/>termios / WinCon · sekwencje ucieczki · możliwości terminala"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Co czyni go gotowym do produkcji {#what-makes-it-production-grade}

| Obszar | Verum `core.term` |
|---|---|
| **Asynchroniczność** | `Command.Async(Heap<dyn AppFuture<Msg>>)` oraz `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) działają kooperacyjnie w pętli aplikacji równolegle z wejściem terminala. |
| **Anulowanie** | Po `Command.Quit` lub `Ctrl+C` aktywne plany poleceń i subskrypcji przestają być odpytywane, uruchamia się `model.on_quit()`, `Terminal.restore()` przywraca kursor, ekran alternatywny i tryb surowy, a oczekujące plany są zwalniane po zakończeniu pętli. |
| **Unicode** | Kursor i szerokość oparte na klastrach grafemów (przybliżenie UAX #11 / UAX #29 / UTS #51) — obsługuje szerokie znaki CJK, znaki łączące, sekwencje ZWJ, nadpisania prezentacji VS15/VS16 oraz flagi wskaźników regionalnych. |
| **Układ** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) i CSS Grid Level 1 (`GridLayout`), a także skróty oraz punkty przerwania szerokości. |
| **Style** | Percepcyjne skalowanie kolorów w dół w przestrzeni CIELAB; TrueColor → 256 → 16 bez zauważalnego dryfu barw. |
| **Grafika** | Kitty, Sixel, iTerm2 oraz tryb zapasowy Braille'a — wykrywane automatycznie na podstawie `TermCapabilities`. |
| **Renderowanie różnicowe** | Podwójne buforowanie, szybkie pomijanie na poziomie wierszy, minimalizacja ruchów kursora, wyjście zsynchronizowane (tryb 2026). |
| **Mysz / wklejanie / fokus** | Rozszerzona mysz SGR, zdarzenia fokusu (tryb 1004), dekodowanie wklejania OSC 52 oraz `RawTerminal.set_bracketed_paste(Bool)` (przełącznik trybu 2004; ramkowanie CSI `200~`/`201~` nie jest jeszcze parsowane przez `InputParser`). |
| **Schowek** | Odczyt i zapis OSC 52, wbudowany w `core.term.raw.clipboard`. |
| **Dostępność** | Strefy semantyczne OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Wybór warstwy terminala {#choosing-a-terminal-layer}

| Potrzeba | Warstwa i moduł | Główne API |
| --- | --- | --- |
| Pełna interaktywna aplikacja TUI z pętlą stanu w stylu Elm i poleceniami asynchronicznymi | Warstwa 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Wielokrotnego użytku komponenty UI (ramki, akapity, tabele, listy, drzewa, zakładki) | Warstwa 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Responsywny podział obszarów: pudełkowy, Flexbox i Grid | Warstwa 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Bufory komórek headless / pozaekranowe i renderowanie różnicowe | Warstwa 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Percepcyjne skalowanie kolorów w dół, motywy i zabezpieczenia hiperłączy OSC-8 | Warstwa 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Parsowanie zdarzeń klawiatury, myszy SGR, fokusu i wklejania | Warstwa 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Surowa kontrola TTY, konstruktory sekwencji ucieczki ANSI/OSC, schowek, sondy możliwości | Warstwa 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Szybki start {#quick-start}

### Czyste pozaekranowe renderowanie widżetów (uruchamiane bez TTY) {#pure-term-render}

Wyrenderuj obramowany widżet `Block` do bufora `Buffer` w pamięci bez żadnego I/O terminala:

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

### Interaktywna aplikacja w architekturze Elm {#interactive-term-app}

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

## Mapa lektury {#reading-map}

* **Koncepcje** — [architektura](./concepts/architecture.md), [wzorzec Elm](./concepts/elm-pattern.md), [pętla zdarzeń](./concepts/event-loop.md), [renderowanie](./concepts/rendering.md), [układ](./concepts/layout-system.md).
* **Widżety** — [spis wszystkich wbudowanych widżetów](./widgets/overview.md) z minimalnymi przykładami.
* **Przewodniki** — [polecenia asynchroniczne i subskrypcje](./guides/async-commands.md), [stylowanie i motywy](./guides/styling-theming.md), [wzorce układu](./guides/layout-guide.md).
* **Przykłady** — [licznik](./examples/counter.md), [aplikacja TODO](./examples/todo-app.md), [panel](./examples/dashboard.md).
* **Dokumentacja API** — pełna powierzchnia API uporządkowana według warstw w [sekcji referencyjnej](./reference/api-widgets.md).
* **Porównania** — [jak `core.term` wypada na tle Ratatui, Textual, Ink i Bubble Tea](./comparisons.md).
