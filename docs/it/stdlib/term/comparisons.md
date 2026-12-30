---
sidebar_position: 6
title: Confronto
description: Come core.term si confronta con Ratatui, Textual, Ink e Bubble Tea.
status: partial
status_detail: "Panoramica comparativa dell'architettura di core.term; 30 suite su 33 in core-tests/term passano sotto l'interprete (raw/capabilities e app/accessibility complete, app/command stable, 18 widget su 19 partial), mentre render/{diff, graphics} e widget/canvas rimangono non verificate."
locale: "it"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/it/docs/stdlib/term/comparisons"
---

# Confronto con altri framework TUI {#comparison-with-other-tui-frameworks}

Lo stack TUI di Verum attinge a framework per terminale consolidati
integrandosi al contempo direttamente con il runtime asincrono, il modello di
memoria CBGR e il sistema dei protocolli di Verum.

## Avvio rapido {#quick-start}

Esercita una transizione minimale `update` in stile TEA insieme a uno snapshot headless di `Buffer` senza collegare un TTY attivo:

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

## Panoramica {#at-a-glance}

| Aspetto | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Architettura | TEA — Elm | Immediata | Reattiva / CSS | React + hook | TEA — Elm |
| Rendering | Doppio buffer + diff + salto riga + output sincronizzato | Doppio buffer + diff | Diff + regioni sporche | Diff VDOM | Doppio buffer + diff |
| Layout | Constraint + **Flex** + **Grid** | Solo Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manuale |
| Widget | 19 integrati | ~20 | ~40 | ~15 tramite Ink UI | Set Bubbles (~15) |
| Asincronia | `task(future)` nativo | `tokio` cablato manualmente | `async def`, nativo | async/await | `tea.Cmd` = `func() Msg` |
| Sottoscrizioni | `Subscription` di prima classe | Manuale | Osservatori CSS, reattivo | `useEffect` | `tea.Sub` (sostituito da `Cmd`) |
| Cancellazione | Strutturata, automatica | Manuale | Automatica | Manuale | Manuale |
| Unicode | Consapevole dei grafemi; emoji ZWJ, bandiere | Tramite `unicode-width` | Completo | Completo | `runewidth` |
| Mouse | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafica | Kitty + Sixel + iTerm2 + fallback Braille | Tramite terze parti | Limitata | No | No |
| Appunti | OSC 52 integrato | Tramite terze parti | Tramite `pyperclip` | `clipboardy` | `clipboard-go` |
| Accessibilità | Zone OSC 133 | No | Parziale | No | No |
| Profilo colore | Rilevamento automatico + riduzione CIELAB | Rilevamento automatico (RGB) | Variabili CSS | Solo Truecolor | Rilevamento automatico |
| Testing | `update` puro, snapshot `Buffer` | Terminale mock | Snapshot `pytest` | `ink-testing-library` | Testing del modello |

## Dove Verum fa meglio {#what-verum-does-better}

- **Grafica pronta all'uso.** Il fallback Kitty + Sixel + iTerm2 + Braille
  viene selezionato automaticamente da `TermCapabilities`.
- **Asincronia strutturata.** `task(fut)` accetta valori `AppFuture<Msg>` che
  avanzano in modo cooperativo nel ciclo dell'interfaccia insieme ai piani
  `Subscription`; all'uscita il polling dei piani pendenti si interrompe e i
  piani vengono rilasciati in modo ordinato.
- **Adattamento percettivo dei colori.** La distanza CIELAB offre un fallback
  fedele sulle shell a 16 colori dove la distanza RGB ingenua devia.
- **Flex + Grid completi.** Oltre ai vincoli di `TermLayout`, Verum include CSS
  Flexbox Level 1 (`FlexLayout`) e CSS Grid Level 1 (`GridLayout`) con unità
  `Fr` e `MinMax`.
- **Tipizzazione forte end-to-end.** `Command<Msg>` e `Subscription<Msg>` sono
  parametrizzati dal tipo `Msg` della tua applicazione anziché usare payload non
  tipizzati.

## Dove Textual offre di più {#what-textual-does-better-today}

- **CSS dichiarativo.** TCSS di Textual è un linguaggio dedicato allo stile del
  terminale. Il builder `Theme` + `Style` di Verum ottiene lo stesso stile
  esplicitamente nel codice — vedi la [guida ai temi](./guides/styling-theming.md).
- **Catalogo più ampio di widget integrati.** Textual include oltre 40 widget.
  Verum include 19 widget integrati; ulteriori compositi (`DataTable`, `Switch`,
  `Markdown`, `DirectoryTree`) possono essere composti a partire dalle
  primitive esistenti `Widget` / `StatefulWidget`.
- **Deployment web.** Le app Textual possono essere eseguite in un browser
  tramite `textual serve`. Il deployment su browser per le TUI Verum tramite
  WASM + xterm.js non è implementato.

## Dove Ink / lo stile React fa meglio {#what-ink-react-style-does-better}

- **Riutilizzo dei componenti.** Gli hook di React rendono leggera la
  condivisione dello stato per singolo widget tra componenti. `StatefulWidget`
  di Verum con un tipo associato `State` è esplicito e tipizzato staticamente,
  ma più verboso.

## Note di migrazione {#migration-notes}

- **Da Ratatui.** Il livello di rendering (`Buffer`, `Frame`, `Widget`) corrisponde
  strettamente (`Cell`, `set_string`, `set_style`, `get_mut`), mentre il
  Livello 6 usa TEA (`Model` / `update` / `view`) anziché un ciclo di eventi
  immediato.
- **Da Bubble Tea.** L'architettura Elm si mappa direttamente: `tea.Cmd` ↔
  `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔
  `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Da Textual.** Gli attributi reattivi diventano transizioni `Msg` esplicite
  in `update`. Le regole CSS diventano `Theme` + `Style` al momento del
  rendering. Gli osservatori timer diventano sottoscrizioni tramite funzioni
  libere come `interval(period, || Msg.Tick)` da `core.term.app`.

### Modello TEA minimale in Verum {#minimal-tea-model}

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
