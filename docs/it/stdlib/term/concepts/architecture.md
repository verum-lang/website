---
sidebar_position: 1
title: Architettura
description: L'architettura a sette livelli del framework TUI di Verum e il perché di questa organizzazione.
locale: "it"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/it/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Guida concettuale all'architettura di core.term; 30 suite su 33 nei Livelli 0–6 passano sotto l'interprete (raw/capabilities e app/accessibility complete, app/command stable, 18 widget su 19 partial), mentre render/{diff, graphics} e widget/canvas rimangono non verificate."
---

# Architettura {#architecture}

`core.term` è suddiviso in sette livelli. Ogni livello ha una singola
responsabilità e dipende solo dai livelli sottostanti, così puoi integrarti
all'esatto livello di astrazione richiesto dal tuo programma.

```mermaid
flowchart TB
    subgraph L6["Livello 6 — Framework applicativo"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Livello 5 — Widget"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Livello 4 — Layout"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Livello 3 — Rendering"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Livello 2 — Stile"]
      Color --> Style --> Theme
    end
    subgraph L1["Livello 1 — Eventi"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Livello 0 — I/O grezzo"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Avvio rapido {#quick-start}

Componi direttamente i livelli 2, 3 e 4 (`Style`, `Buffer` e `Rect`) senza avviare il ciclo degli eventi del livello 6:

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

## Principi di progettazione {#design-principles}

1. **Reificazione invece di magia.** Gli effetti collaterali sono valori (`Command`, `Subscription`) interpretati dal runtime — `update` rimane puro.
2. **Usare il linguaggio.** Il framework si basa direttamente sui protocolli `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` e `AsyncIterator` di `core.async` insieme ai timer `core.time.Instant` — senza introdurre un runtime separato né primitive di `core.sync`.
3. **Componibile, non monolitico.** I widget sono tipi semplici con un metodo `render`; i layout sono funzioni pure che mappano un `Rect` e vincoli o tracce figlio in `List<Rect>` (o `List<List<Rect>>` per `GridLayout`).
4. **Protocolli invece di ereditarietà.** `Widget`, `StatefulWidget`, `Styled`, `Shape` sono piccoli protocolli; la composizione sostituisce le gerarchie profonde di classi.
5. **Unicode di livello industriale, sempre.** I cluster di grafemi sono ovunque l'unità di navigazione del cursore e di larghezza di visualizzazione, non i byte UTF-8.

## Livello 0 — I/O grezzo {#layer-0-raw-i-o}

Modulo: `core.term.raw`

| File | Responsabilità |
|---|---|
| `termios.vr` | `PosixTerminal` — salvataggio/ripristino dello stato del terminale POSIX tramite `core.sys.darwin.libsystem` su macOS e syscall `ioctl` (`TCGETS`/`TCSETSF`) dirette su Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing tramite `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — helper CSI / OSC / DCS e builder di sequenze di escape |
| `screen.vr` | Ingresso/uscita dallo schermo alternativo, query sulle dimensioni del terminale (`get_terminal_size`) e query sulla posizione del cursore (`query_cursor_position`) |
| `cursor.vr` | Spostamento del cursore, salvataggio/ripristino, visibilità, forma (`CursorShape`) e query DSR di posizione |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, più query sullo sfondo OSC 11 (`query_background_color`) |
| `clipboard.vr` | Lettura/scrittura OSC 52 (`clipboard_set`, `clipboard_get`) |

Né `core.term.raw` né `core.term.event.source` dichiarano libc direttamente:
su Linux, il controllo della modalità del terminale, le letture, le scritture e il polling
passano attraverso chiamate dirette `core.sys.linux.syscall` (`ioctl`, `read`, `write`, `ppoll`);
su macOS, passano attraverso il confine documentato `core.sys.darwin.libsystem`;
su Windows, usano `core.sys.windows.kernel32`. Si veda il
[confine rigoroso di destinazione](/it/docs/architecture/no-libc-architecture) per le
regole di piattaforma che governano i programmi AOT generati.

`RawTerminal` estende `Read + Write`: i backend bufferizzano le sequenze di escape
in uscita ed espongono letture di byte grezzi e helper di risposta temporizzata (`blocking_read`,
`poll_read`, `query_cursor_position`, `query_background_color`), mentre
la decodifica dei flussi di byte in eventi strutturati è compito del Livello 1.

## Livello 1 — Eventi {#layer-1-events}

Modulo: `core.term.event`

Un parser di input a macchina a stati finiti (`InputParser`) traduce i flussi di byte
in eventi strutturati (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Esistono due front-end:

* `EventStream` — sincrono, bloccante (`read`) o polling temporizzato (`poll`, `poll_result`).
* `AsyncEventStream` — implementa `AsyncIterator` (per `for await`) e `Stream`, e fornisce `next_event()` per un ramo `select` su Linux, macOS e Windows.

Gli eventi del mouse vengono decodificati in formato SGR Extended (Mode 1006, `CSI < ... M/m`)
tramite `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)` abilita il tracciamento
normale, il tracciamento di qualsiasi evento e la codifica SGR Extended (`?1000h`, `?1003h`,
`?1006h`) affinché i terminali segnalino l'input del mouse in formato SGR.

## Livello 2 — Stile e colore {#layer-2-style-color}

Modulo: `core.term.style`

`Color` è un tipo somma che copre `Reset`, i 16 colori base ANSI con nome
(`Black` fino a `White`, più `DarkGrey` e `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` e `FromHsl(Hsl)`. Il `ColorProfile` del terminale di
destinazione viene rilevato all'avvio; `adapt_color()` riduce un `Color` alla
migliore approssimazione del terminale usando la distanza percettiva CIELAB (`Lab`, tramite `Rgb.to_lab()`)
anziché l'ingenua distanza euclidea RGB, preservando
luminosità apparente e tonalità sulle shell a 16 colori.

I temi sono cittadini di prima classe: un `Theme` assegna ruoli di stile semantici (`surface`,
`surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`, `info`,
`text`, `text_muted`, `selection`, `cursor` e ruoli per i bordi) anziché colori
grezzi, così un'applicazione può cambiare da scuro a chiaro a runtime sostituendo il
tema invece di modificare ogni singolo widget.

## Livello 3 — Rendering {#layer-3-rendering}

Modulo: `core.term.render`

Il motore di rendering è a doppio buffer. A ogni frame:

1. L'applicazione renderizza i widget in `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` emette le sequenze di escape minime
   per far passare il terminale da `prev` a `next`.
3. I buffer si scambiano; il precedente `next` diventa `prev`.

L'algoritmo di diff ha tre percorsi rapidi:

* **Salto a livello di riga** — una riga identica in entrambi i buffer non emette byte.
* **Avanzamento naturale** — celle consecutive sulla stessa riga non richiedono movimento del cursore.
* **Compressione CUF/CUB** — qualsiasi salto orizzontale del cursore diventa un singolo `ESC [ n C` / `ESC [ n D`.

L'intero frame è racchiuso nell'output sincronizzato Mode 2026 (`begin_sync` /
`end_sync`), in modo che il terminale mostri o il nuovo frame completo o il
precedente completo — mai uno stato intermedio strappato.

## Livello 4 — Layout {#layer-4-layout}

Modulo: `core.term.layout`

Tre motori di layout, ciascuno adatto a un problema diverso:

* **`TermLayout` (`Layout`)** — risolutore di vincoli a 5 passaggi che divide un rettangolo tramite `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Il più veloce.
* **`FlexLayout`** — CSS Flexbox Level 1, incluso a capo multi-riga (`FlexWrap`), `grow`, `shrink` e modalità di allineamento `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 con varianti `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` e `Auto` (dimensionato come `Fr(1.0)`), oltre a spaziature tra colonne e righe.

`TermLayout.split` e `FlexLayout.compute` restituiscono `List<Rect>`, mentre
`GridLayout.compute` restituisce un `List<List<Rect>>` 2D indicizzato come
`cells[row][col]` — i widget consumano semplici aree `Rect` indipendentemente da quale
motore le abbia calcolate.

## Livello 5 — Widget {#layer-5-widgets}

Modulo: `core.term.widget`

Diciotto dei diciannove widget integrati implementano `Widget` (senza stato —
`render(&self, area: Rect, buf: &mut Buffer)`) oppure `StatefulWidget` (con un
`type State` associato e
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), mentre
`TermSplit` (`core.term.widget.split`) espone direttamente `layout(...)` e
`render_divider(...)`. Si veda l'[indice dei widget](../widgets/overview.md)
per l'elenco completo.

## Livello 6 — Framework applicativo {#layer-6-app-framework}

Modulo: `core.term.app`

L'architettura Elm: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, più i metodi predefiniti opzionali `init`,
`handle_event`, `subscriptions` e `on_quit`), guidato da `run` o
`run_async`. Il runtime interpreta `Command` e `Subscription` come valori —
`update` rimane puro mentre i nodi `AppPlan` attivi avanzano cooperativamente sul ciclo
UI tramite `noop_context()`. `core.term.app` fornisce anche prompt interattivi
(`confirm`, `select`, `input`, `multi_select`, `password`) e zone semantiche OSC 133
(`SemanticZone`, `write_semantic_zone`).

Si veda [Il pattern Elm in Verum](./elm-pattern.md) per una trattazione completa.
